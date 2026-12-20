# wo-notes · TRIPS L1.5 รอบ a1b (ผู้สร้าง) — ชั้น platform หน้าจองลูกค้าเรือ · ระดับเต็ม

ใบ `ledger/trips-briefs/L1.5-current.md` (a1b) · สัญญาข้อสอบ `ledger/wo-notes/trips-L1.5a1b-oracle.md` · ข้อสอบ `scripts/qc-trips-l1.5a1b.mts` (ไม่แก้) · กิ่ง `wip/trips-l1.5a1b` ฐาน 89e2a0a8e · ไม่มี migration · ไม่มีคีย์ค่าตั้งใหม่ · ไม่มีจอ
คำตัดสินผู้คุมที่ใช้ (รับทางเลือกผู้เขียนข้อสอบ 6 ข้อ): ref ผูกรอบ `${departureId}:${cabinId}` · `input.kind = "liveaboard"` · `CONTACT_SHOP` + ช่อง `"c"` · ปิดบางเตียง ⇒ `CABIN_TAKEN` ที่ platform · `lineVMs` แก้เท่าที่จำเป็น (ไม่ต้องแก้ — บรรทัดเรือเป็น SEAT/EXTRA อยู่แล้ว) · ปลดตัวกรองชนิดสินค้าสามไฟล์ agency

## สิ่งที่ทำ (commit 7aa02d3ba · 5bd3198f6 · a43a1fb9c)
| ที่ | ทำ |
|---|---|
| `modules/trips/public-booking.ts` | `findPublicLiveaboard(ref, slug)` คำสั่งเดียว: ACTIVE + LIVEABOARD + `vesselId` ไม่ว่าง + `currency='THB'` + หน่วยของร้าน + EXISTS รอบที่ `deckPlanVersionId` ไม่ว่าง · `loadBookCabins(ref, dep)` (เคบินของผังที่รอบชี้: ประเภท · จำนวนเตียงหลัก (ไม่ใช่ EXTRA · รวมที่ปิด) · มีเตียงหลักที่ปิดไหม · คำสั่งเดียว) · `loadBookingCabinIds(ref, bookingId)` (เคบินจาก `TripHold.unitIds` ของการจอง · ลิงก์ถือใหม่) · `loadBookDay(…, {berthOnly})` = เงื่อนไข `deckPlanVersionId IS NOT NULL` ในคำสั่งเดิม (ทัวร์ไม่ส่ง ⇒ คำสั่งเดิมทุกบิต) |
| `modules/trips/public.ts` | ส่งออก 3 ตัวใหม่ |
| `platform/trips-public.ts` | union `"cabin"` ใน `bookPublicRef` · `bookVisibleLiveaboard(shop, slug)` (ตัวหาเรืออย่างเดียว) · `findPublicProduct` ไม่แตะ |
| `platform/trips-book-core.ts` | `CABIN_TAKEN` ใน `BOOK_ERROR_CODES` · `"c"` ใน `BOOK_FORM_FIELDS` · `BOOK_CABIN_REF_RE` `BOOK_CABIN_MAX=10` `parseBookCabins` (1–10 ตัว · ไม่ซ้ำ · เรียง) · `BookRehold.kind?: "liveaboard"` · `bookSelectHref`: kind ⇒ path `l/` + `c` + ไม่พา `a` |
| `platform/trips-self-core.ts` `trips-self.ts` | `SELF_BLOCKS` + `CONTACT_SHOP` · `selfManageVMOf({…, productType})`: LIVEABOARD + ปุ่มที่จะเปิด ⇒ `{cancel:null, block:"CONTACT_SHOP"}` (เหตุปิดอื่นคงเดิม) · `manageOf` ของ verify/quote/cancel ส่ง `dep.product.productType` ⇒ NOT_ALLOWED ก่อนแตะเงิน |
| `platform/trips-book.ts` | `openProduct`: `kind` ไม่มี ⇒ `bookVisibleProduct` เดิม · `"liveaboard"` ⇒ `bookVisibleLiveaboard` · ค่าอื่น ⇒ ไม่พบ (bookMiss) · `laCabinsOf` (ด่าน platform: ref ผิดทุกเหตุ/ต่างประเภท ⇒ INVALID[c] · คนที่นับที่ ≠ Σ เตียงหลัก ⇒ INVALID[pax] · ปิดบางเตียง ⇒ CABIN_TAKEN · อ่านอย่างเดียว ก่อนถังถือ) · `laQuoteOf` (GET) · `startBookHold` ทางเรือ (ตัด `a` ก่อนทุกอย่าง · `c` → `wholeCabinIds` · `sel.c` = ref) · `heldBasket` ตัดสินชนิดจาก `dep.product.productType` (ไม่ตรงกับ `sel.c` ⇒ ไม่พบ) + rehold เรือ · `lineOfHeld` ref → เคบิน · `mapService(r, la)`: `BERTH_TAKEN` ⇒ `CABIN_TAKEN` (ไม่มี details) · ทางเรือ X31 ⇒ `retryAfterSec` ปัดขึ้นพหุคูณ 300 ใน [300, 3600] · หน้าการจอง: Q6 + ลิงก์ถือใหม่เรือใน `expiredVMOf` |
| `agency/agent-sell.ts` (1 บรรทัด) `links-vm.ts` (3) `links.ts` (3) | M6: `agentAvailability(+InScope)` กรอง `productType <> 'LIVEABOARD'` ในคำสั่งเดิม (สินค้าเรือ = ไม่มีจริง) · `vm.products` ไม่มีเรือ · `createAgentLink` เรือ ⇒ NOT_FOUND (ก่อนเขียน) |

## เบี่ยงจากใบ / ตัดสินเอง
1. **ทางเรือของ `quoteBookSelection` คืน `options` เปลือก** (`pax/extras/zones = []` · `maxSeats` · `left` · `slot`) — ไม่เรียก `optionsOf` (ราคาต่อประเภทคนของทัวร์คิดจากแถวราคาไม่ผูกเคบิน ⇒ สินค้าเรือจริงที่มีแต่ราคาเคบินจะได้ null ⇒ UNAVAILABLE ทั้งหน้า) · ราคาต่อประเภท/ผังเคบิน = a2 (`loadBookLiveaboardVM`) ตามใบ OC-7
2. ทางเรือ `x.*` `z` **ทิ้งเงียบ** (ไม่ INVALID) — ใบเขียน "ไม่รับ" ไม่ระบุผล · รายการบังคับ (อุทยาน) บริการคิดเอง
3. `kind` ค่าอื่นที่ไม่ใช่ `"liveaboard"` และไม่ใช่ undefined ⇒ NOT_FOUND (ไม่ถอยไปทัวร์)
4. ด่าน "ไม่ว่าง" ก่อนบริการตรวจเฉพาะ **เตียงที่ร้านปิด** (จากผัง) · ถือ/ขายแล้ว = บริการตัดสิน (BERTH_TAKEN ⇒ CABIN_TAKEN) — ตั้งใจไม่ตรวจสถานะ TripUnit ก่อน เพราะฟอร์มเดิมส่งซ้ำ (F-12 · เคบินถูกตะกร้าเดียวกันถืออยู่) ต้องได้ผลเดิม · คนที่นับที่เทียบ Σ เตียงหลัก **รวมเตียงที่ปิด** (ไม่งั้นเคบินปิดบางเตียงได้ INVALID pax ซึ่งบอกว่าเตียงไหนปิด)
5. `retryAfterSec` ช่วงกว้างใช้เฉพาะทางเรือ (`mapService(r, la)`) · ทางทัวร์ค่าดิบเดิม (OC-5 ไม่ตรึงทัวร์ · ไม่เสี่ยงข้อเพื่อนบ้าน)
6. การจองเรือที่หมดเวลา: `expired.full = null` เสมอ (ก้อนรอบเต็มพาไปหน้าทัวร์ `/t/` + ทริปอื่นวันเดียวกันที่เป็นทัวร์) · ลิงก์ถือใหม่ไม่พารายการเสริม/โซน (`skipExtras` ทั้งหมด ⇒ partial false) · ไม่มีเคบินจาก hold ⇒ ไม่มีลิงก์
7. `sel` ของทางเรือ = `c` (ref เรียง) · `sel` ที่มี `c` บนสินค้าทัวร์ (หรือไม่มี `c` บนสินค้าเรือ) ⇒ NOT_FOUND
8. Q6 ทับเฉพาะกรณี "ปุ่มจะเปิด" — การจองเรือที่จบแล้ว/ผ่านเอเจนซี่/มีคำขอคืนอยู่ ได้ block เดิม (ENDED/AGENT/REFUND_IN_PROGRESS) · `refund` ของก้อนยังแสดงตามเดิม

## ข้อสอบ — F-1 harness พัง ⇒ ORACLE-EDIT L1.5a1b F-1 (ผู้คุมอนุมัติ 20 ธ.ค. · แก้เฉพาะ `:616`)
- `F-1` ตรวจ `String(h.idempotencyKey).slice(0,4) === "pub:"` จาก `holdsOfTok` → `holdsOfBasket` (`scripts/qc-trips-l1.5a1b.mts:616`) ซึ่ง **SELECT ไม่มีคอลัมน์ `idempotencyKey`** ⇒ ได้ `""` ทุกครั้ง ไม่ว่าโค้ดจะทำอะไร (แดงทุกการสร้าง · ข้อนี้ไม่เคยวิ่งบนฐานเพราะ NOTBUILT รอบ 0)
- ตัวควบคุมบวก (ก่อนอนุมัติ): สำเนาข้อสอบชั่วคราว ต่างจากต้นฉบับ 2 บรรทัด (เส้นทาง import ของ env · เพิ่ม `"idempotencyKey"` ใน SELECT `:616`) ⇒ **64/64** (F-1 ✅) บนโค้ดเดียวกัน · คีย์ `pub:` = `PUBLIC_IDEM_PREFIX` (`capacity-core.ts:124`) ของบริการ (a1a C-3 ตรึงทางเดียวกัน)
- ลงแล้ว: `:616` เพิ่ม `"idempotencyKey"` ใน SELECT + คอมเมนต์ `// ORACLE-EDIT L1.5a1b F-1` (บรรทัดเดียว)

## ผลตรวจ (รันจริง)
- `qc-trips-l1.5a1b` (หลัง ORACLE-EDIT F-1): `JSON_SUMMARY {"total":64,"passed":64,"notBuilt":[],"failed":[],"skipped":[]}` · ก่อน ORACLE-EDIT = 63/64 (F-1 เท่านั้น · ข้างบน)
- typecheck ไฟล์ที่แตะ (tsconfig ชั่วคราว) = 0 · typecheck เต็ม (12000/14000M ผ่าน iso + gate lock · หลัง `prisma generate` เพราะ client เก่าไม่มีคอลัมน์ S1.1) = exit 0
- `pnpm fitness` 73/73 · findings 0 (+ pre-commit fitness ทุก commit)
- เพื่อนบ้าน (รันจริงบน a43a1fb9c): l1.5a1a 68/68 · w1.4 89/89 · w1.4b2 90/90 · w1.2b 72/72 · l1.4a3 66/66 · a2.2a 89/89 · a2.3a 86/86 · a1.2b 64/72 (SKIP 8 = [http] ไม่มี --base ตามที่สั่ง · FAIL 0) · t1.6 125/125 · a1.1 125/125 · a2.1a 114/114 · a1.8a 91/91 · a1.8b 16/22 (SKIP 6 B-* ต้องเซิร์ฟเวอร์ · FAIL 0) · w1.5a 24/40 (SKIP 16 [http] · FAIL 0)
- **แดงจากรายการตายตัว (ORACLE-EDIT ที่เสนอ · ไม่แก้เอง)**:
  - `qc-trips-w1.3` **P-1** 119/120 — `scripts/qc-trips-w1.3.mts:147` `const BLOCKS = [...]` ⇒ เพิ่ม `"CONTACT_SHOP"` (SELF_BLOCKS ใหม่ของ Q6)
  - `qc-trips-w1.2` **S-2** 98/99 — `scripts/qc-trips-w1.2.mts:143` `const ERROR_CODES = [...]` ⇒ เพิ่ม `"CABIN_TAKEN"` (BOOK_ERROR_CODES ใหม่) · BOOK_FORM_FIELDS ไม่มีข้อใดแดง (ไม่มีชุดตรึงรายการนี้ในชุดที่รัน)
- **แดงจากฐาน (ไม่เกี่ยว a1b · อนุมาน)**: `qc-trips-w1.1` 82/84 — **S-5** (ตรวจไฟล์ `src/app/book/**`: ตัวแก้ร้าน/ตราสินค้า/ตัวอ่านสินค้านอก `open*`) · **XR-15** (ตรวจ `src/components/book/BookFlowParts.tsx` ใช้ `l.amountSatang` นอกรูปที่อนุญาต) — ทั้งสองเป็นตัวตรวจข้อความของไฟล์จอ/หน้าซึ่ง a1b ไม่แตะ (`git diff 89e2a0a8e..HEAD -- src/app src/components` ว่าง) · ไม่ได้รัน w1.1 บนฐานเพื่อยืนยัน
- mutant (ใส่ → รันชุด a1b ที่ลง ORACLE-EDIT แล้ว → `git checkout` คืน · src สะอาดหลังจบ):

| mutant | แดง |
|---|---|
| M1 ขยาย `findPublicProduct` ให้เห็นเรือ (`IN ('TOUR','LIVEABOARD')`) | S-1 |
| M2 ref ไม่ผูกรอบ (`cabin` + cabinId) | V-1 V-8 F-1 F-2 F-3 F-6 F-9 F-10 F-11 F-12 F-13 H-1…H-4 E-1 E-3 E-4 Q-1 Q-2 A-1 A-2 K-1 K-2 K-3 (25) |
| M3 ส่งรายละเอียดเคบินไม่ว่างออก (reason/retryAfterSec ใน CABIN_TAKEN) | F-9 F-10 |
| M4 ไม่ซ่อนเรือจาก `agentAvailability` | G-1 |
| M5 เปิดลูกค้ายกเลิกเองบนเรือ | Q-1 Q-2 |
| M6 ไม่ตัด `?a=` | A-1 |
| M7 `retryAfterSec` ดิบทางเรือ | K-1 |
| M8 ไม่ตรวจประเภทเดียว | F-4 F-13 |

## หนี้
- ข้อความลูกค้าของ `CABIN_TAKEN` (`err.CABIN_TAKEN`) · `CONTACT_SHOP` (ก้อนจัดการ) · `field.c` ยังไม่มีใน `src/messages/{th,en}/book.json` (ต้องห้ามรอบนี้ = b2) — จอเดิมแสดงคีย์ดิบถ้าเจอรหัสนี้ (ยังไม่มีจอเรือ)
- หนี้ข้อความ `BERTH_CHANNEL_CLOSED` ของ a1a: `messageTh` ของบริการไม่ถึงลูกค้าแล้ว (`mapService` ส่งแค่รหัส) · ข้อความลูกค้า = b2
- ORACLE-EDIT เพื่อนบ้านที่ใบคาด: w1.3 P-1 (`:147`) · w1.2 S-2 (`:143`) — รอผู้คุม
- `loadBookCabins` เรียกซ้ำใน `lineOfHeld` ทุกครั้งของหน้ายืนยัน/ยืนยัน (คำสั่งอ่านเดียว · ทางเรือไม่มีค่าตรึง SQL)
- LIFF/EMBED บนเรือ: ปิดโดยไม่แตะ (`openBookEmbed` ใช้ตัวหาทัวร์ · บริการ PUBLIC+LIFF/EMBED ปิด BERTH_CHANNEL_CLOSED) — S-5 ตรึง

## สิ่งที่ a2 / b1 ต้องได้จากชั้นนี้
- **ref เคบิน** = `bookPublicRef(SESSION_SECRET, tenantId, "cabin", \`${departureId}:${cabinId}\`)` (ตัวช่วยภายใน `cabinRefOf` ใน trips-book.ts — a2 ทำ `loadBookLiveaboardVM` ใช้สูตรเดียวกัน · ถ้าจะใช้ซ้ำนอกไฟล์ ให้ส่งออกจาก trips-public แทนการคัดลอก)
- `loadBookCabins(ref, dep)` ให้ `{cabinId, cabinTypeId, main, closed}` — a2 ต่อสถานะ FREE/UNAVAILABLE (จาก `berthAvailability` + `sellable`) ได้โดยไม่ต้องคิดเตียงหลักใหม่
- ฟังก์ชันของ b1 (route `/book/[shop]/l/[productSlug]`): `quoteBookSelection({…, kind:"liveaboard", query:{d, t, c, n.*}})` · `startBookHold({…, kind:"liveaboard", form:{d, t, c, n.*, nonce, seen, [s], [lang]}})` · หน้ายืนยัน/ยืนยัน/ปล่อย/หน้าการจอง ไม่รับ kind (ตัดสินจากตะกร้า/การจอง) · `back`/`rehold` ของเรือมี `kind:"liveaboard"` ⇒ ใช้ `bookSelectHref` ได้ตรง (path `l/` · `c`)
- `quoteBookSelection` ทางเรือ: `options.pax` ว่าง (a2 เติม) · `summary` + `nonce` เมื่อมี `c` + คน · ไม่มี `c` ⇒ summary null
- รหัสใหม่ที่จอต้องแปล: `CABIN_TAKEN` (ไม่มีช่องเสริม) · `INVALID fields ["c"]` · `NOT_ALLOWED block CONTACT_SHOP` · `SLOT_BUSY retryAfterSec` (พหุคูณ 300)

---
## รอบแก้เดียว r1 (ผลผู้ตรวจโค้ดอิสระ `/root/trips-runs/reviews-L1.5a1b-code.md` · คำตัดสินผู้คุม 20 ธ.ค.)
| ข้อ | คำตัดสิน | ทำ |
|---|---|---|
| m-2 | แก้ | `trips-book.ts:838` `selectionFieldsOf(plainSelection(form, o.la))` ⇒ ทางเรือไม่รายงานช่อง extras/zone |
| m-1 | ไม่แก้ (พฤติกรรมเดียวกับทัวร์) | หนี้ข้างล่าง |
| m-3 | ไม่แก้ (ยังไม่มีทางเกิดจริง) | หนี้ข้างล่าง |

ข้อสอบเพิ่ม (ORACLE-EDIT L1.5a1b r1 · ผู้คุมอนุมัติเฉพาะการเพิ่มข้อ · กลุ่ม R 6 ข้อ): R-1 m-2 · R-2 nonce เดิม c ต่าง ⇒ STALE_FORM · R-3 kind ค่าอื่น ⇒ NOT_FOUND · R-4 ทางเรือทิ้ง x.*/z จริง (ยอดไม่เปลี่ยน) · R-5 `expired.full === null` + การจองเรือจบแล้ว ⇒ ENDED · R-6 Q6 คำขอคืนเปิดอยู่ ⇒ REFUND_IN_PROGRESS (verify + selfManageVMOf) — แก้ตัวช่วยของ R-5/R-6 ที่ผู้สร้างเขียนผิดในข้อที่เพิ่มเอง (commit แยก) · R-6 เดิมเปิดหน้าการจอง HOLD ที่มีคำขอคืน ⇒ BUSY จาก `tripPaymentIntent` (ฟิกซ์เจอร์ไม่สมจริง) จึงเปลี่ยนเป็นตรวจผ่าน verify + ตัวบริสุทธิ์
ผล (รันจริง): `qc-trips-l1.5a1b` **70/70** · mutant ถอด `o.la` บรรทัด m-2 ⇒ แดง R-1 (คืนด้วย git checkout · src สะอาด) · typecheck ไฟล์ที่แตะ (trips-book.ts + ข้อสอบ) = 0

### หนี้ r1 (ส่ง a2 / b1)
- **m-1** เคบินที่ถือ/ขายแล้วกินถังถือของเครื่อง (`hb` + `sb` ต่อรอบ 3/ชม.) ก่อนได้ CABIN_TAKEN จากบริการ (ใบเสนอไม่ดูสถานะเตียง · สถานะตรวจใต้ล็อก) — เหมือนทัวร์ (SOLD_OUT หลังถัง) แต่บนเรือชนง่ายกว่า · ถ้าจะแก้: `laCabinsOf` อ่าน `TripUnit.status` ของเตียงหลักในคำสั่งเดียวกับ `loadBookCabins` ยกเว้น hold ของตะกร้า nonce นี้ (รักษา F-12)
- **m-3** `loadBookingCabinIds` รวมเคบินจากทุก hold ของการจอง — ถ้าวันหนึ่งการจองมีหลาย hold ต่างเคบิน ให้เอา hold ล่าสุดอย่างเดียว
- **เฟรมฝัง**: route `/book/[shop]/l/[productSlug]` ของ b1 ต้องปฏิเสธเมื่อเปิดในเฟรม (บัตรฝังระดับร้านเปิดหน้าใต้ `/book/<ร้าน>/…` ได้ · ชั้นนี้ใช้ channel WEB ตายตัว)
- **`options.left`** (= `slot.publicLeft`) และการแยก "ร้านปิดเตียง" (GET ได้ CABIN_TAKEN) กับ "มีคนถือ" (GET ได้ summary) = a2 ตัดสินใน `loadBookLiveaboardVM`
- **ห้ามปล่อยหน้าเรือจริงก่อน a2** — `options` ของทางเรือยังเป็นเปลือก (pax/extras/zones ว่าง)
