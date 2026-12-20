# oracle — TRIPS K1.3 a2 «platform/ticket-buy.ts» (ผู้เขียนข้อสอบรอบ 0 · 19 ธ.ค. 2569)

- ข้อสอบ `scripts/qc-trips-k1.3a2.mts` (52 ข้อ · ผู้สร้างห้ามแก้) · ใบ `ledger/trips-briefs/K1.3-current.md` (รอบ a2) · ใบเต็ม `K1.3.md` §3.6
- รอบ 0 บนฐาน `origin/session/trips` @5f3d8506f: `{"total":52,"passed":9,"notBuilt":[43 ข้อ],"failed":[],"skipped":[]}` — PC 5/5 · G 3/3 · I-1 เขียว · ร้าน/ผู้ใช้/ถังล้างหมด (ตรวจซ้ำ 0/0/0)
- รัน: `bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-k1.3a2.mts` · `K13_ONLY` ใช้ไม่ได้ผ่าน iso.sh (env ไม่ผ่าน) — รันเต็มชุด

## 1. ชื่อ/รูปที่ข้อสอบเรียก (ขาดตัวใด ⇒ NOTBUILT ทั้งชุดนอก PC/G)
| ที่ | ชื่อ | ตรึงอะไร |
|---|---|---|
| `@/lib/platform/ticket-buy` | `loadTicketShop` `loadTicketPick` `startTicketHold` `loadTicketCheckout` `confirmTicketHold` `loadTicketOrder` `loadTicketPay` `releaseTicketHold` `cancelTicketOrder` | `(input, opts?)` · ไม่ throw |
| `@/lib/platform/ticket-buy-core` | `TICKET_COOKIES {device, hold, order}` · `ticketBuyFailOf(r)` · `TICKET_BUY_ERROR_CODES` | ข้อสอบอ่านชื่อคุกกี้จาก core (ใบเสนอ `tk_dev` `tk_hold` `tk_ord` — ข้อสอบไม่ตรึงสตริง) |
| `@/lib/modules/ticket` | `publicEventsOf` `publicOrderOf` `releasePublicHold` `ticketSellable` | ทาง a1 ตรง (G) + หนี้ (E) |
- input ร่วม `{tenantSlug, unitSlug, ip, cookies}` · `opts.now` = เวลาของ nonce/ถัง · `opts.deps.query` = คำสั่ง SQL ของถัง (R-4 ส่งตัวโยน)
- ฟอร์มถือ `{e, d, s, p:"typeRef:qty", nonce}` · ฟอร์มยืนยัน `{name?, phone, nonce, seen}` · order/pay/cancel รับ `code`
- `loadTicketPick({eventRef, from})` คืน sessions ของช่วง 7 วันจาก `from` · ข้อสอบเลือกรอบที่ `startsAt === START.toISOString()`

## 2. สัญญาที่ข้อสอบตรึง (ข้อ → สิ่งที่ต้องจริง)
- **ชุดคีย์เคร่ง** (K-1 T-1 T-2 M-4): ผล ok ตามตาราง §2 ของใบ ทุกชั้น · `left` ของรอบคีย์ = ref ประเภท · order = 14 คีย์ของ `PublicOrderView` a1 · ผลพลาดคีย์ ⊂ {ok code setCookies fields totalSatang retryAfterSec reason} (`failShapeOk`)
- **คุกกี้** (D-1 T-1 T-2 O-2): `{name value maxAgeSec path httpOnly:true sameSite:"lax" secure:true}` · path = `/s/<tenant.slug>/<unit.slug>/ticket` · tk_dev 30–400 วัน · tk_hold 1..7200 วิ และ ≤ เวลาถือที่เหลือ+120 · tk_ord 1–400 วัน · ลบ = `maxAgeSec 0`
- **รหัสเครื่อง** (D-2..D-7): ถูก ⇒ ไม่ออกซ้ำ · ผิดรูป/ลายเซ็นผิด 7 แบบ ⇒ ok + tk_dev ใหม่ ≠ ค่าที่ส่ง · ปลอมของเหยื่อไม่ปล่อย hold เหยื่อ · สองเครื่อง IP เดียว capKey ต่างกัน · เครื่องเดียวสอง IP capKey เดียว (rehold) · capKey ≠ sha256(`ticket-holdcap:pu:`+IP)
- **ถัง** (R-1..R-6): ถือครั้งที่ 11/ชม./IP/ร้าน ⇒ `RATE_LIMITED reason LIMIT retryAfterSec∈[1,3600]` แม้โถใหม่ · IP อื่นผ่าน · อ่านครั้งที่ 61/นาที/IP ⇒ RATE_LIMITED รวมร้านที่ไม่มีจริง (ถังก่อนร้าน) · `deps.query` โยน ⇒ `LIMITER_DOWN` ทั้ง 5 เส้นขาย · IP เสีย ⇒ `NO_CLIENT` ไม่ออกคุกกี้ · คีย์ `ticket:%` ไม่มี IP ดิบ
- **nonce/กดซ้ำ** (N-1..N-6): ถือซ้ำ nonce เดิม ⇒ hold แถวเดียว · ยืนยันซ้ำ ⇒ code เดิม ออเดอร์เดียว · ยิงพร้อมกัน ⇒ ออเดอร์เดียว ผล ok หรือ BUSY · Set-Cookie สองคำตอบลำดับใดก็เปิดออเดอร์ได้ · nonce ไม่มี/แก้/ร้านอื่น/ผิดวัตถุประสงค์ ⇒ `INVALID ["nonce"]` · อายุ 0 ⇒ `TOO_FAST` · 7201 วิ ⇒ `STALE_FORM` · seen ผิด ⇒ `PRICE_CHANGED totalSatang`
- **ไม่มีของดิบ** (T-1 T-2 K-2): ผลนอก setCookies ไม่มี tenantId unitId eventId sessionId typeId holdId orderId capKeyHash publicTokenHash เบอร์เต็ม requestHash และไม่มีสตริงที่ sha256 = publicTokenHash · tk_hold/tk_ord ไม่มี holdId/orderId ดิบหรือ base64 ของมัน (ถอดทุกท่อนที่คั่น `. ~ : |`)
- **ขโมย/เดา** (X-1..X-4): tk_hold ของเหยื่อในโถคนอื่น = tk_hold มั่ว ทุกไบต์ = `HOLD_EXPIRED` (checkout confirm release) · เหยื่อยืนยันต่อได้ · code ของคนอื่นไม่มีใน tk_ord ⇒ = code มั่ว = NOT_FOUND (order pay cancel) · tk_ord ร้าน A ที่ร้าน B ⇒ NOT_FOUND · ref ร้านอื่น/id ดิบ ⇒ NOT_FOUND · รอบไม่รู้จัก ⇒ `INVALID ["s"]` · ประเภทไม่รู้จัก/p เสีย/จำนวนลบ ⇒ `INVALID ["p"]`
- **ตาราง** (M-1 M-2): `ticketBuyFailOf` คืน `{ok:false, code}` ทุกไบต์ (+`fields:["phone"]` กรณีเดียว) ตามใบ §6 · ไม่ส่ง details/messageTh/retryable ต่อ · ไม่รู้จัก/null/สตริง/getter โยน ⇒ `{ok:false, code:"BUSY"}`
- **ปลายทางจริง** (M-3 M-4): 21 ใบ ⇒ TOO_MANY · โควตา 1 ขอ 2 ⇒ SOLD_OUT · เบอร์ "12" ⇒ INVALID ["phone"] · hold หมดในฐานแล้วยืนยัน ⇒ HOLD_EXPIRED · QR ยอด 70,000 · หลังยกเลิก ⇒ STATE_CHANGED · ร้านไม่มีผู้รับ ⇒ NO_RECEIVER
- **สวิตช์** (W-1..W-3): หน่วยปิด/ร้านไม่มี/หน่วย BOOKING ⇒ 5 เส้นขาย `{ok:false, code:"NOT_FOUND", setCookies:[]}` ทุกไบต์เท่ากัน · ปิดหลังซื้อ ⇒ เส้นขาย NOT_FOUND ไม่มีออเดอร์ใหม่ · order/pay/release/cancel ยัง ok · PRODUCT ปิด ⇒ หายจากรายการ · pick/ถือ ⇒ NOT_FOUND
- **หนี้ a1** (E-1 E-2 · G-3): publicEventsOf กรองชั้น PRODUCT · หน่วยปิด ⇒ NOT_FOUND · จำนวน SQL หน่วย 1 อีเวนต์ = หน่วย 6 อีเวนต์ (วัดหลังอุ่น · ตัวนับ = `pg.Client.prototype.query` · ตัวควบคุม PC-3) · รูปผลเดิม 7 คีย์ (G-3)
- **ไม่มีกุญแจ** (K-3): SESSION_SECRET สั้น ⇒ shop/pick/hold `UNAVAILABLE` setCookies [] ไม่มี hold
- **ต้นทาง** (O-1..O-3): hold.channel WEB · คีย์ `pu:` · source WEB · phoneMasked ลงท้าย 4 ตัว · ปล่อย ⇒ RELEASED `public.release` held 0 + ลบ tk_hold · ปล่อยซ้ำพลาด · ยกเลิก ⇒ CANCELLED SELF · ซ้ำ ⇒ STATE_CHANGED
- **กติกาไฟล์** (S-1 S-2): ดูใบ §1 · S-1 ตัดคอมเมนต์ก่อน grep · ตารางที่อ้างในสตริง `"…"` ขึ้นต้น Ticket/Business/Tenant/Payment/Party/Setting/Chat/Pos ได้เฉพาะ `ChatRateBucket` · S-2 = `git diff --name-only $(git merge-base HEAD origin/session/trips)` ⊂ {ledger/** · ไฟล์ข้อสอบนี้ · ticket-buy(-core).ts · ticket/public-buy.ts · ticket/index.ts}

## 3. ฟิกซ์เจอร์
- ร้าน A (มี PaymentProfile) หน่วย TICKET: `uA` (เปิด) `uOff` (ไม่เคยเปิด) `uW` (สลับใน W-2) `uN1` `uN6` (E-2) + `uBk` (BOOKING) · ร้าน B `uB` (เปิด · ไม่มีผู้รับ) · อีเวนต์ผ่านบริการ (`createEvent` `addTicketType` 35,000 สต. โควตา 50 `publishEvent`) START = +30 วัน
- IP ทดสอบ 198.18.x.y ไม่ซ้ำต่อข้อ · ลบถัง `ticket:%` ที่สร้างหลังเริ่มรัน · กวาดร้าน `trips-k13a2-*` ค้างตอนเริ่ม

## 4. ข้อที่ผู้เขียนตัดสินเอง (ผู้คุมยืนยัน/แก้ได้)
1. สวิตช์ปิด ⇒ ปิดเฉพาะเส้นขาย 5 ตัว · หลังขาย 4 ตัวยังใช้ได้ (ลูกค้าที่จ่าย/ค้างจ่ายต้องเห็นตั๋ว/ยกเลิกได้) — งานสั่ง "สวิตช์ปิดทุกทาง" อ่านเป็น "ทุกทางขาย"
2. platform ห้ามอ่านค่าตั้งเอง ⇒ ตรวจสวิตช์หน่วยผ่าน `publicEventsOf` (หน่วยปิด ⇒ NOT_FOUND) และ si (FORBIDDEN ⇒ NOT_FOUND) — เพิ่มความหมาย "หน่วยปิด ⇒ NOT_FOUND" ให้ publicEventsOf ในหนี้ข้อกรองสวิตช์ (ไม่ชน O-10 ของ a1 ที่รันตอนหน่วยเปิด)
3. ref อีเวนต์ = HMAC (a1 คืน id ดิบให้จอเลือกงาน — ชั้น a2 แปลงเป็น ref)
4. tk_hold ต้องทึบจริง (ถอด base64 แล้วไม่เห็น holdId) ⇒ ผู้สร้างต้องเข้ารหัส (เช่น AES-GCM จากกุญแจ) หรือเทียบเท่า — ลายเซ็นอย่างเดียวบน JSON base64 ไม่ผ่าน T-1
5. HOLD_NOT_FOUND ของบริการ ⇒ HOLD_EXPIRED ให้ลูกค้า (ทำให้ "ขโมย" กับ "หมด/มั่ว" แยกไม่ออก)
6. release/cancel ไม่ต้องมี nonce (SameSite=Lax + คุกกี้ผูกเครื่อง/ token) · ยืนยัน 10/ชม./IP/ร้าน ไม่มีข้อสอบตรงจำนวน
7. ถังอ่านคีย์ต่อ IP ทุกร้าน (ไม่ผูกร้าน เพราะนับก่อนรู้ร้าน)
