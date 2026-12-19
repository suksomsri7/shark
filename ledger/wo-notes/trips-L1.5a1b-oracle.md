# L1.5 a1b — สัญญาที่ข้อสอบรอบ 0 ตรึง (`scripts/qc-trips-l1.5a1b.mts`) · ผู้เขียนข้อสอบ · 19 ธ.ค. 2569

> ฐาน `wip/trips-l1.5a1b` = `session/trips` @aba65d763 (a1a + S1.1 a1 · migration S1.1 ลงฐาน QC เลนแล้ว) · ใบ `ledger/trips-briefs/L1.5-current.md` (a1b) · ผู้สร้างห้ามแก้ข้อสอบ (แย้ง = wo-notes ผู้สร้าง · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบ)
> รัน: `bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-l1.5a1b.mts` (~3 นาที)

## ผลรอบ 0 (โค้ดปัจจุบัน · ยังไม่สร้าง)
`JSON_SUMMARY {"suite":"qc-trips-l1.5a1b","total":64,"passed":24,"notBuilt":[40 ข้อ],"failed":[],"skipped":[]}` · PC 6/6 · V 0/8 · S 5/5 · F 0/13 · H 0/4 · E 1/4 · Q 1/3 · A 1/3 · G 2/5 · K 0/3 · N 5/5 · D 0/2 · I 1/1 · Z 2/2 · ล้างร้าน/ถังหมด (Z-2) · รันซ้ำสองครั้งได้ค่าตรึง SQL เท่ากัน
- "สร้างแล้ว" = `public-booking.findPublicLiveaboard` เป็นฟังก์ชัน (SN-1) · ก่อนนั้นข้อ st2 = NOTBUILT · PREPASS (ผลบนฐานบังเอิญตรง): V-2…V-6 (ไม่พบ — ทุกวันนี้ทางเรือไม่มีอยู่) · D-1 D-2 (ไม่มีผลที่เปิดได้ให้สแกน) — ข้อเหล่านี้มีความหมายเมื่อ V-1 เปิดได้จริง
- การกัดของข้อ st2 บนฐานวันนี้ (เหตุแดงตรงสัญญา ไม่ใช่ฟิกซ์เจอร์): V-1 F-* H-* E-1/3/4 Q-1/2 A-1/2 K-* = ทางเรือได้ NOT_FOUND · V-7 = ทัวร์เปิดได้บนทางเรือ · G-1 = agentAvailability เรือได้รอบ · G-3 = หน้าลิงก์มีสินค้าเรือ · G-4 = สร้างลิงก์เรือได้
- คอลัมน์ที่ SQL ใหม่ของข้อสอบอ่าน ตรวจกับฐานแล้ว (AgentLink.productId · TripRefundRequest.bookingId · TripPaymentDue.seq/kind/amountSatang · SellBasket.publicTokenHash/attribution/status · TripHold.basketId/bookingId/idempotencyKey) · typecheck ไฟล์ข้อสอบ 0 (tsconfig ชั่วคราว · ตัวควบคุมบวกจับ TS2322)

## สัญญาที่ตรึง
| SN | สัญญา | ข้อ |
|---|---|---|
| 1 | `findPublicLiveaboard(ref, slug)` ใน `public-booking.ts`: ACTIVE + LIVEABOARD + vesselId + THB + หน่วยของร้าน + รอบมีผัง ≥ 1 · `findPublicProduct` ไม่ขยาย | V-1…V-6 S-1…S-4 |
| 2 | `quoteBookSelection`/`startBookHold` + `kind:"liveaboard"` ⇒ ตัวหาเรืออย่างเดียว · ไม่มี kind ⇒ ทัวร์เดิม · ไม่พบ ⇒ `{ok:false, code:"NOT_FOUND"}` ทั้งก้อนเท่ากับ slug ไม่มีจริง · ไม่มีการเขียน | V-2…V-7 S-1 |
| 3 | รอบไม่มีผังของสินค้าที่มองเห็น ⇒ `SLOT_CLOSED` (ไม่อยู่ในรายการรอบ) | V-8 |
| 4 | ref = `bookPublicRef(secret, tenant, "cabin", dep+":"+cabinId)` · `c` คั่น "," · `n.<CODE>` · ref ผิดทุกเหตุ/ผิดรูป/ต่างประเภท ⇒ `INVALID ["c"]` · คน > 10 / ≠ เตียงหลัก ⇒ `INVALID ["pax"]` ไม่มี nBeds/nPax · ไม่มีการเขียน · ไม่กินถังถือ | F-4…F-8 F-13 |
| 5 | ถือได้: 1 ห้อง · 2 ห้องประเภทเดียว 4 คน · มีทารก · hold PAYMENT ACTIVE เดียว `pub:` unitIds = เตียงหลักทั้งหมด · คีย์ผล {ok basketToken sel expiresAt shopSlug lang} · nonce เดิม = ตะกร้าเดิม · sel ไม่มี id | F-1 F-2 F-3 F-12 V-1 |
| 6 | ไม่ว่าง (STAFF ถือ · ขายแล้ว · ร้านปิดบางเตียง + คนเท่าเตียงหลัก) ⇒ `CABIN_TAKEN` คีย์ ⊆ {ok code shopSlug back lang} | F-9 F-10 K-3 |
| 7 | ด่านเดิม: ไม่มี t ⇒ INVALID[t] · seen ผิด ⇒ PRICE_CHANGED {totalSatang} · nonce ขยะ/ออกพร้อมส่ง/เก่า ⇒ INVALID[nonce]/TOO_FAST/STALE_FORM · ถังต่อรอบ 3 ⇒ RATE_LIMITED holdLimited | F-11 K-2 |
| 8 | checkout summary 6,940,000 + nonce · ยืนยัน ⇒ การจอง HOLD · hold ACTIVE ผูกการจอง · เตียง HELD · หน้าการจอง PAY · QR 1,974,000 = tripPaymentIntent · งวด 1,974,000 + 4,966,000 | H-1 H-2 H-3 |
| 9 | rehold/back ของเรือ `{kind:"liveaboard", productSlug, query{m d t c n.*}}` ไม่มี a (checkout · confirm · release) · onExpired ในฟอร์มไม่มีผล · ฟอร์มจาก rehold.query ถือได้หลังกวาด · การจองหมดเวลา: href `/book/<ร้าน>/l/<slug>?…c…n.ADULT=2` ไม่มี a · ไม่ถือให้อัตโนมัติ · บริการ REHOLD PUBLIC ปิด | E-1…E-4 H-4 |
| 10 | Q6: การจองเรือ manage `{cancel null, block CONTACT_SHOP}` · selfVerifyNonce null · verify ⇒ NOT_ALLOWED CONTACT_SHOP · quote/cancel grant ปลอม ⇒ ไม่สำเร็จ · ไม่มีคำขอคืน/เตียงไม่ถูกแตะ · ทัวร์ UNPAID + verify ได้ grant | Q-1 Q-2 Q-3 |
| 11 | Q7: a= ลิงก์ทั้งร้านที่ใช้ได้ (ตัวควบคุม: ทัวร์ผูกได้) บนเรือ ⇒ ถือได้ · ตะกร้าไม่มี linkId · sel ไม่มี ra · ไม่มีส่วนลด/คอมฯ · s= ⇒ staffUserId | A-1 A-2 A-3 |
| 12 | M6: agentAvailability (+InScope) เรือ = ผลของ productId ไม่มีจริงทุกบิต · พอร์ทัลไม่มีเรือ · หน้าลิงก์ไม่มีเรือ · createAgentLink เรือไม่สำเร็จ ไม่มีแถว · ทัวร์เดิม | G-1…G-4 |
| 13 | X31 ทางเรือ ⇒ SLOT_BUSY · retryAfterSec พหุคูณ 300 ใน [300, 3600] (ค่าดิบวันนี้ ~480) · ไม่มีการเขียน · 10 เครื่องเคบินเดียว ⇒ 1 ได้ ที่เหลือ CABIN_TAKEN/SLOT_BUSY | K-1 K-3 |
| 14 | ผลทางเรือ: ไม่มี id ภายในของร้านทดสอบในค่าใด · ไม่มี extraId/ruleId/impacts/เพศ/nBeds/nPax · ผลไม่สำเร็จไม่มีคีย์ details/quote/status/unitIds… ที่ระดับบน · ไม่มี THROW | D-1 D-2 |
| 15 | golden: หน้ารายการ/หน้าสินค้าทัวร์/สด/ทริปอื่นวันเดียวกัน/ฝัง ไม่เห็นเรือ · LIFF/EMBED บริการปิด · ทางทัวร์ quoteBookSelection 52 · startBookHold 86 · confirmBookHold 88 · agentAvailability 20 คำสั่ง (ฐาน @aba65d763) · rehold/back ทัวร์ไม่มี kind/c · href ทัวร์ `/t/` · `c` ในฟอร์มทัวร์ไม่มีผล | S-1…S-5 N-1…N-5 G-2 G-5 |
| 16 | ข้อคงที่ I-1…I-6 (binv) ท้ายทุกข้อที่เขียนรอบเตียง + I-1 ทุกรอบของชุด | ทุกกลุ่ม · I-1 |

## ตัวกลายพันธุ์ที่ตั้งใจจับ (18 · หัวไฟล์ MU-1…MU-18)
ตัวหาไม่กรอง status/currency/รอบมีผัง/vessel/ร้าน · kind ถอยข้ามชนิด (สองทิศ) · ref ไม่ผูกรอบ · ไม่ตรวจประเภทเดียว · ไม่ตรวจคนเท่าเตียง · BERTH_TAKEN → BUSY/รั่ว details · ส่ง a= ต่อ · retryAfterSec ดิบ · ลืมปิดยกเลิกเอง · agentAvailability/links-vm/links ไม่กรอง · rehold ไม่พา c/kind/path l · ทางทัวร์เพิ่มคำสั่ง · sel เก็บ id

## ข้อที่ยังไม่แน่ใจในสัญญา (ผู้คุมตัดสินถ้าแย้ง)
1. **ref ผูกรอบ** (OC-1): ใบเขียน `bookPublicRef(…, "cabin", cabinId)` — ข้อสอบตรึง `dep:cabinId` (กันใช้ ref ข้ามรอบที่ใช้ผังเดียวกัน · F-7 "รอบอื่น" ใช้ผังเดียวกันจึงต่างกันแค่รอบ) · ถ้าผู้คุมเลือกไม่ผูกรอบ = ORACLE-EDIT ที่ `cabRef` + F-7 ข้อเดียว
2. **ทางเข้า `kind: "liveaboard"`** (SN-2) — ใบไม่ระบุว่าแยกด้วยอะไร · ทางเลือกอื่น (ฟังก์ชันแยก `startBookLiveaboardHold`) = ORACLE-EDIT ที่ `laHoldF`/`laQuote`/`nfShape`
3. **ชื่อใหม่**: `CABIN_TAKEN` (ใบ) · `CONTACT_SHOP` (OC-6 · ผู้เขียนตั้ง) · `INVALID fields ["c"]` (ต้องเพิ่ม `"c"` ใน `BOOK_FORM_FIELDS`)
4. **ร้านปิดบางเตียง** (OC-4): ตรึง CABIN_TAKEN เมื่อคน = เตียงหลักทั้งหมด (รวมเตียงที่ปิด) — บริการวันนี้อาจตอบ BERTH_PAX_MISMATCH ก่อน ⇒ platform ต้องตัดสิน "ไม่ว่าง" ก่อน
5. **`quoteBookSelection` ทางเรือ** ตรึงแค่ ok + `summary.totalSatang` + `nonce` (OC-7) · `options` ไม่ตรึง (a2) · `loadBookCheckout`/`openBookReservation` ตรึงยอด/สถานะ/QR — ถ้าผู้สร้างเห็นว่าต้องรอ VM ของ a2 (บรรทัด/เคบิน) ให้แจ้งผู้คุมก่อนแก้ข้อสอบ
6. **retryAfterSec** (OC-5): พหุคูณ 300 · ทางทัวร์ไม่ตรึง (mapService ใช้ร่วม — ปัดตามได้)
7. **ค่าตรึง SQL ทางทัวร์** (52/86/88/20) วัดบนฐาน QC เลน l1 @aba65d763 — ถ้าฐานขยับก่อนด่าน ผู้คุมวัดใหม่บนฐานใหม่ก่อนตัดสิน
8. **links.ts** (G-4): ใบผู้คุมปลดแค่ `agent-sell.ts` + `links-vm.ts` · ใบ L1.5 §2.4 ระบุ `links.ts:199` ด้วย — ใบสรุปรอบนี้ใส่ `links.ts` ในไฟล์ที่แตะได้ (ตัวกรองเท่านั้น) · ถ้าผู้คุมไม่ปลด G-4 = ORACLE-EDIT ถอดข้อ
