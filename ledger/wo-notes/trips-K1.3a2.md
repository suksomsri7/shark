# wo-notes — TRIPS K1.3 a2 «platform/ticket-buy.ts» (ผู้สร้าง · ระดับเต็ม) · 19 ธ.ค. 2569

- ทรี `/root/projects/shark-trips-l4` · สาขา `wip/trips-k1.3a2` จาก @9cc129c47 · ใบ `ledger/trips-briefs/K1.3-current.md` (รอบ a2) · oracle `wo-notes/trips-K1.3a2-oracle.md` · ข้อสอบ `scripts/qc-trips-k1.3a2.mts` (ไม่แก้)
- ไม่มี migration · ไม่มีตัวแปร env ใหม่ (กุญแจ = `SESSION_SECRET` ตัวเดียวกับชั้นหน้าเว็บทัวร์ · แยกโดเมนด้วย HMAC) · ไม่แตะ `src/app/**` `src/components/**` POS `core/sellable.ts` `src/proxy.ts`

## ไฟล์ที่แตะ
| ไฟล์ | อะไร |
|---|---|
| «`src/lib/platform/ticket-buy-core.ts`» | บริสุทธิ์: `TICKET_COOKIES {device:tk_dev, hold:tk_hold, order:tk_ord}` · `TICKET_BUY_ERROR_CODES` (19) · ชนิด `TicketCookie` `TicketBuyFail` · ค่าคงที่ถัง/nonce/อายุคุกกี้ · `ticketBuyFailOf` (ตาราง §6 · ไม่ส่ง details/messageTh/retryable · เสีย/โยน ⇒ BUSY) |
| «`src/lib/platform/ticket-buy.ts`» | 9 ฟังก์ชัน `(input, opts?)` ไม่ throw · ด่าน 1–8 ตามใบ §3 · คุกกี้ · nonce · ref HMAC · ถัง |
| `src/lib/modules/ticket/public-buy.ts` | เฉพาะ `publicEventsOf`: SQL คงที่ + สวิตช์ (§7 ของใบ) |
| `ticket/index.ts` | ไม่ต้องแตะ (export ที่ใช้มีครบจาก a1) |

## สิ่งที่ทำ (ตามด่าน)
1. **IP** `net.isIP` (≤ 64 ตัว) ไม่ผ่าน ⇒ `RATE_LIMITED NO_CLIENT` ไม่ออกคุกกี้
2. **ถัง** คำสั่งเดียว (`rateBucketCte` ต่อกันแบบ chain — ถังถัดไปนับเมื่อถังก่อนผ่าน ⇒ ไม่นับเกินจริง) · คีย์ `ticket:r:<sha256(ip)>` (อ่าน 60/นาที · ข้ามร้าน) · `ticket:h:<sha(slugร้านที่ขอ)>:<sha(ip)>` (ถือ 10/ชม.) · `ticket:c:…` (ยืนยัน 10/ชม.) · ไม่มี IP ดิบ/คุกกี้ในคีย์ · `deps.query` โยน/ไม่คืนเลข ⇒ `LIMITER_DOWN` (ปิด) · นับก่อนรู้ร้าน (ร้านไม่มีจริงก็นับ)
3. **ร้าน** `resolvePublicUnit(t,u,"TICKET")` · ไม่พบ ⇒ `{ok:false, code:"NOT_FOUND", setCookies:[]}`
4. **สวิตช์** (เส้นขาย 5 ตัว) ผ่าน `publicEventsOf`: หน่วยปิด ⇒ NOT_FOUND รูปเดียวกับร้านไม่มีจริง · shop ใช้ช่วงที่ขอ · pick/hold/checkout ใช้ช่วงกว้าง (วันนี้ไทย..+366) เพื่อหา ref อีเวนต์ (ชั้น PRODUCT ปิด ⇒ ไม่อยู่ในรายการ ⇒ NOT_FOUND) · confirm ใช้ [วันนี้, วันนี้] (สวิตช์หน่วย · ชั้น PRODUCT ให้ si ตัดสิน FORBIDDEN ⇒ NOT_FOUND) · เส้นหลังขาย (order/pay/release/cancel) ไม่ตรวจสวิตช์
5. **กุญแจ** `SESSION_SECRET` ≥ 32 อ่านทุกคำขอ · ไม่มี ⇒ `UNAVAILABLE` ไม่ออกคุกกี้ · ไม่มีกุญแจสำรอง
6. **คุกกี้เครื่อง** `tk_dev = <สุ่ม 16 ไบต์ base64url>.<HMAC22(ticket.public.device.v1:สุ่ม)>` อายุ 365 วัน · ไม่มี/ผิดรูป/ลายเซ็นผิด ⇒ ออกใหม่ · `clientKey = "tkd_"+สุ่ม` (ไม่เกี่ยวกับ IP)
7. **ฟอร์ม/nonce** `<สุ่ม22>.<วินาที>.<HMAC22(ticket.public.nonce.v1:purpose:tenantId:…)>` · อายุ < 1 วิ TOO_FAST · > 7200 STALE_FORM · อื่น INVALID ["nonce"] · โดเมนแยกจาก nonce ทัวร์ (ใช้ข้ามระบบไม่ได้)
8. **บริการ** ผ่าน `@/lib/modules/ticket` เท่านั้น: `publicEventsOf` `sellView` `ticketSellable.quote/hold/confirm` `publicOrderOf` `ticketPaymentIntent` `releasePublicHold` `cancelPublicOrder` · ผลพลาดผ่าน `ticketBuyFailOf`

### คุกกี้ทึบ
- AES-256-GCM กุญแจ = HMAC(`SESSION_SECRET`, `ticket.public.cookie.enc.v1`) · IV สุ่ม 12 · AAD = `<ชื่อคุกกี้>|tenantId|unitId` (ย้ายร้าน/หน่วย ⇒ ถอดไม่ได้) · รูป `v1.<iv|tag|ct base64url>`
- `tk_hold` = `{holdId, quoteId, eventId, sessionId, localDate, startsAt, expiresAt, ยอด, บรรทัด, รหัสเครื่อง}` · ผูกเครื่อง (รหัสเครื่องไม่ตรง ⇒ HOLD_EXPIRED รูปเดียวกับมั่ว/ไม่มี) · อายุ = เวลาถือที่เหลือ (1..7200)
- `tk_ord` = 8 ออเดอร์ล่าสุด `[code, token ดิบ]` · อายุ 180 วัน · ไม่ผูกเครื่อง (ใบไม่สั่ง) · ผูกร้าน+หน่วยด้วย AAD
- **กดยืนยันซ้ำ/พร้อมกัน (N-3)**: บริการคืน `publicToken ""` ตอน replay ⇒ ไม่ส่ง `tk_ord` เลย · คำขอที่ได้ token เขียนรายการใหม่ (ของเดิม + ใหม่) ⇒ ลำดับ Set-Cookie ใดก็เปิดออเดอร์ได้ · ออเดอร์เดียว (บริการกันด้วย CAS hold.orderId)

### หนี้ publicEventsOf (ปิด)
- คำสั่ง SQL: หน่วย 1 · อีเวนต์ 1 · รอบ (`eventId = ANY`) 1 · ประเภท (`ANY`) 1 · ค่าตั้งทุกอีเวนต์ชุดเดียว `resolveSettingsMany([onlineEnabled, cutoffMinutes, openDatedEnabled], [หน่วย, …อีเวนต์])` (ค่าตั้ง 1 + แม่แบบ 1) = 6 คงที่ (อนุมานจากโค้ด · E-2 วัดจริงผ่านทั้งสองรอบ: c1 = c6 > 0 · ข้อสอบไม่พิมพ์ตัวเลขเมื่อผ่าน)
- หน่วย `onlineEnabled ≠ true` ⇒ NOT_FOUND · อีเวนต์ที่ค่าชั้น PRODUCT ≠ true ⇒ ไม่แสดง · รูปผลเดิม 7 คีย์ · ลำดับเดิม (startAt, id) · ไม่มีแคชค่าตั้ง ⇒ ไม่พบปัญหาความนิ่ง

## เบี่ยงจากใบ / ตัดสินเอง
1. **tk_ord เข้ารหัสด้วย** (ใบเขียน "ลงลายเซ็น") — GCM ยืนยันความถูกต้องเท่ากับลายเซ็น และไม่ต้องให้ token ดิบอ่านได้ในเบราว์เซอร์
2. `shop.name` = ชื่อหน่วย (ว่าง ⇒ ชื่อร้าน) — ร้านหนึ่งมีหน่วยตั๋วได้หลายหน่วย
3. ถังถือ/ยืนยัน "ต่อร้าน" ใช้ slug ร้านจากคำขอ (นับก่อนรู้ร้านตามลำดับด่าน) · slug มั่วก็กินถังอ่านของ IP นั้นก่อน (chain) ⇒ ไม่เปิดช่องสร้างแถวไม่จำกัด
4. **tk_hold ไม่ลบหลังยืนยันสำเร็จ** — ยืนยันซ้ำ (N-2) ต้องหา hold เดิมเพื่อได้ผลเดิม · ลบเฉพาะเมื่อปล่อยสำเร็จ · จอ b1 ควรพาไปหน้าออเดอร์หลังยืนยัน
5. checkout: อีเวนต์ไม่อยู่ในรายการขายได้ (ปิดชั้น PRODUCT/ไม่มีรอบ live แล้ว) ⇒ `NOT_FOUND` · ราคาเปลี่ยนตั้งแต่ถือ (quoteId ไม่ตรง) ⇒ `PRICE_CHANGED totalSatang = ยอดใหม่` (ให้จอพากลับไปเลือกใหม่)
6. confirm: `seen` เทียบยอดตอนถือ (เก็บในซอง) ⇒ `PRICE_CHANGED totalSatang = ยอดของ hold` · ชื่อ > 100 ตัว ⇒ INVALID ["name"] · ความถูกต้องของเบอร์ให้บริการตัดสิน (VALIDATION booker.phone ⇒ INVALID ["phone"])
7. ฟอร์มถือ: ลำดับ nonce → e (NOT_FOUND) → d (INVALID ["d"]) → รูป p (INVALID ["p"]) → รวม > 20 (TOO_MANY ก่อนเรียกบริการ) → รอบ (INVALID ["s"]) → ref ประเภท (INVALID ["p"])
8. `serverNow` = เวลาจริงของเซิร์ฟเวอร์ (ไม่ใช่ `opts.now`) · `opts.now` ใช้กับ nonce/ถัง/อายุคุกกี้
9. รายการช่วงกว้าง +366 วัน: อีเวนต์ที่รอบ live ทั้งหมดอยู่ไกลกว่า 1 ปี เปิดหน้าเลือกไม่ได้ (ขอบเขตที่ยอมรับ)
10. ผลที่ไม่คาด (throw ภายใน) ⇒ `BUSY setCookies:[]` · log เฉพาะชื่อฟังก์ชัน + ชนิดข้อผิดพลาด

## หนี้
- `core/sellable.ts:30` คอมเมนต์ "clientKey = แฮช IP+UA" ล้าสมัย (ห้ามแตะรอบนี้) — แก้ในรอบที่ได้แตะไฟล์นั้น
- tk_ord ไม่ผูกเครื่อง: ใครได้คุกกี้ไปก็เปิด/ยกเลิกออเดอร์ได้ (เท่ากับลิงก์ token) — httpOnly+Secure+path จำกัดแล้ว
- เส้นหลังขายไม่มี nonce (คำตัดสินผู้คุม: SameSite=Lax + คุกกี้) · ถังยืนยัน 10/ชม. ไม่มีข้อสอบตรงจำนวน (oracle §4 ข้อ 6)
- ข้อความ/ป้ายภาษาของจอ (TH/EN) เป็นของ b1 · ชั้นนี้คืนรหัสเท่านั้น

## สิ่งที่จอ b1 ต้องได้จากชั้นนี้ — ครบหรือยัง
| ของ | สถานะ |
|---|---|
| `serverNow` | ✅ pick · checkout · pay · order (`order.serverNow` ของ a1) |
| นาฬิกาถือ | ✅ hold/checkout `expiresAt` · หลังยืนยัน `order.holdExpiresAt` (ยืดเป็น +30 นาทีโดยบริการ) |
| `payBy` | ✅ `loadTicketPay.payBy` (= expiresAt − 180 วิ) |
| เหตุของ CANCELLED | ✅ `order.cancelReason` (EXPIRED/SELF/SHOP/EVENT_CANCELLED) จาก a1 ส่งผ่านไม่แปลง |
| ป้ายต้นทาง | ✅ `order.source` (WEB/LIFF/EMBED/STAFF) · ชั้นนี้ใช้ช่องทาง WEB เสมอ (LIFF/EMBED = หนี้ ถ้าจอต้องแยก) |
| ref อีเวนต์/รอบ/ประเภท · ที่ว่างต่อประเภท | ✅ pick `left[typeRef]` `publicLeft` `status` |
| ตั๋วรายใบ (PAID) | ✅ `order.tickets` |
| สลิป | ❌ `order.slip = null` (รอบ c) |
| ข้อความลูกค้า | ❌ ไม่มีโดยตั้งใจ — จอแปลจากรหัส 19 ตัว |

## ผลตรวจ (รันจริง · ฐาน QC trips)
- typecheck ไฟล์ที่แตะ (tsconfig ชั่วคราว `scratchpad/tsconfig.a2.json`) 0 error · typecheck เต็ม rc=0 errors=0
- `qc-trips-k1.3a2` สองรอบติด: 52/52 NOTBUILT 0 ทั้งสองรอบ (R-* E-2 N-3 นิ่ง)
- เพื่อนบ้าน: k1.3a1 71/71 · k1.2h 10/11 (H-6 SKIP เดิม "รอผู้คุม" ไม่ใช่ของรอบนี้) · k1.2a3 55/55 · k1.1 129/129 · qc-ticket-public 24/24 · w1.3 120/120 · fitness 73/73
- ตัวกลายพันธุ์: ดูหัวข้อถัดไป

## ตัวกลายพันธุ์ (ใส่ทีละตัวบน commit 7d40919c1 · รันชุดเต็ม · คืนด้วย git checkout · สคริปต์ `scratchpad/mutate.py`)
| MU | กลายพันธุ์ | ผล | ข้อที่แดง |
|---|---|---|---|
| MU-1 | clientKey = `ipk_`+sha256(IP) | จับได้ | D-3 D-5 D-7 |
| MU-2 | รับ tk_dev ที่รูปถูกโดยไม่ตรวจลายเซ็น | จับได้ | D-3 D-4 |
| MU-8 | tk_hold = JSON base64 + HMAC (ลงลายเซ็นแต่ไม่เข้ารหัส) | จับได้ | T-1 |
| MU-11 | ตารางแปลงส่ง `details`/`messageTh` ต่อ | จับได้ | M-1 |
| MU-12 | confirm ไม่ตรวจสวิตช์หน่วย | จับได้ | W-1 |
| MU-7 | replay (token ว่าง) เขียน tk_ord ทับ | จับได้ | N-2 N-3 |
| MU-5 | nonce ไม่ผูกวัตถุประสงค์ | จับได้ | N-4 |
| MU-15 | ไม่เทียบ seen กับยอด hold | จับได้ | N-6 |
- 8/8 จับได้ · รอบรันแรก (MU-5) ถูกตัดเพราะเวลาของงานเบื้องหลังหมดกลางชุด ⇒ คืนไฟล์แล้วรัน MU-5 MU-15 ใหม่ · แถวถัง `ticket:%` ของรอบที่ถูกตัดอาจค้างในฐาน QC (finally ไม่ได้ทำงาน · ร้านทดสอบรอบถัดไปกวาดแล้ว)

## รอบแก้ r1 (ผู้ตรวจโค้ดอิสระ "ไม่ผ่าน — แก้รอบเดียวผ่านได้" · MAJOR 4 · ผู้คุมสั่ง 19 ธ.ค.)
### ไฟล์ที่แตะเพิ่ม
| ไฟล์ | อะไร |
|---|---|
| `src/lib/platform/ticket-buy.ts` | M-1 M-2 M-3 M-4 m-2 m-4 m-6 m-7 |
| «`src/lib/platform/client-ip.ts`» | ทางเข้าร่วมของตัวอ่าน IP: ส่งออกซ้ำ `canonicalClientIp` `clientIpFromHeaders` `isLoopbackClientIp` `CLIENT_IP_HEADERS` จาก trips-public-core |
| `src/lib/modules/ticket/sellable-impl.ts` | M-3 (ผู้คุมอนุมัติ): `CONFIRM_REQ.publicToken` (PUBLIC เท่านั้น · STAFF ส่งมา ⇒ VALIDATION) · `token = publicToken ?? สุ่มเดิม` · เก็บ hash เหมือนเดิม |
| `src/lib/modules/ticket/public-buy.ts` | m-1 (`publicEventsOf` กรองใน SQL ก่อน LIMIT) · m-9 (`ticketPaymentIntent`: ไม่ PUBLISHED/เก็บถาวร ⇒ EVENT_CLOSED · `orderByToken` +คอลัมน์ `eventArchivedAt`) |
| `scripts/qc-trips-k1.3a2.mts` | ORACLE-EDIT K1.3 a2 r1: S-2 (+2 ไฟล์) · Y-1..Y-8 ใหม่ |
| `ledger/trips-briefs/K1.3.md` | §4.1 เงื่อนไข b1 จากผู้ตรวจ a2 |

### ทำอย่างไร
- **M-1** nonce ยืนยัน = `<สุ่ม>.<วินาที>.<bind16>.<MAC22>` · bind = HMAC(`ticket.public.nonce-hold.v1:` + sha256(holdId)) · MAC อยู่ท้ายและครอบ bind (แก้ไบต์ใด ⇒ INVALID) · confirm: ลายเซ็น/อายุ → tk_hold → bind ≠ hold ปัจจุบัน ⇒ `STALE_FORM` · รูป nonce ถือ (3 ส่วน) ใช้ยืนยันไม่ได้และกลับกัน
- **M-2** ไม่ย้ายตัวจริง: `trips-public-core` ต้อง pure ไม่มี import ค่า (W1.1 S-3) ⇒ ย้ายแล้ว w1.1 แดง · ทำกลับทาง: `platform/client-ip.ts` ส่งออกซ้ำตัวจริงของทัวร์ (ตัวเดียว · ทัวร์ไม่แตะเลย ผลเดิมทุกบิต) · ticket-buy import จาก `./client-ip` (กติกา S-1 ห้าม `./trips-*` ยังจริง)
- **M-3** token = base64url(HMAC(`ticket.public.order.v1:` tenantId : holdId : รหัสเครื่อง)) ส่งเข้า si · ตอบ ok ⇒ ออก tk_ord เสมอ (ครั้งแรก/replay ค่าเดียวกัน) · replay (si คืน token ว่าง) ⇒ ลบ tk_hold · ครั้งแรกคง tk_hold ไว้ (N-2 ยืนยันซ้ำได้ผลเดิม) · หน้ายืนยัน: hold มีออเดอร์แล้ว (publicOrderOf(token) พบ) ⇒ `{ok:true, orderCode}` + tk_ord + ลบ tk_hold (ก่อนตรวจเวลาหมด เพราะ hold ถูกยืด +30 นาทีหลังยืนยัน)
- **M-4** quote ยอด ≤ 0 ⇒ `UNAVAILABLE` ก่อนเรียก hold · ไม่ซ่อนอีเวนต์
- **m-1** เงื่อนไขจำเป็นใน SQL: มีประเภท active · มีรอบ OPEN ในช่วง (OPEN_DATED: localDate ≤ to) และ `COALESCE(cutoffAt, startsAt)` (OPEN_DATED: `cutoffAt, endsAt, startsAt`) > now — K2 ≥ 0 จึงเป็นเงื่อนไขจำเป็น · ตัดสินละเอียดใน JS เดิม · จำนวน SQL ไม่เปลี่ยน (E-2 เขียว)
- **m-2** si คืน hold เดิมที่หมดเวลาแล้ว ⇒ `HOLD_EXPIRED` (ไม่ออก tk_hold)
- **m-4** รายการใน tk_ord = `[code, token, สถานะที่เห็น p|d|x]` · บันทึกสถานะเมื่อเปิดออเดอร์ (เปลี่ยนเท่านั้น ⇒ ออกคุกกี้) และเมื่อยกเลิกสำเร็จ · เต็ม 8 ⇒ ดันออก x เก่าสุด → p เก่าสุด → เก่าสุด (ไม่เรียกบริการเพิ่ม) · 8 รายการ ≈ 1KB (Y-5 ≤ 4KB)
- **m-6** อีเวนต์ไม่อยู่ในรายการขายได้ ⇒ `sellView` วันของ hold: รอบสถานะ ≠ OPEN (CUTOFF/CLOSED/…) ⇒ `SLOT_CLOSED` · อื่น ⇒ NOT_FOUND
- **m-7** กุญแจ = `"ticket-cookie:v1:" + SESSION_SECRET` (แบบ core/signed-link) · ทุก HMAC/กุญแจเข้ารหัสแตกจากตัวนี้ด้วยข้อความโดเมน (คุกกี้/nonce/ref เดิมใช้ไม่ได้หลังเปลี่ยน — ยังไม่ขึ้นจริง)
- **m-9** ตาม MINOR

### ORACLE-EDIT K1.3 a2 r1 (ทุกข้อมีคอมเมนต์ `// ORACLE-EDIT K1.3 a2 r1`)
- **S-2** (ข้อเดิม): ไฟล์ที่อนุญาต + `src/lib/platform/client-ip.ts` + `src/lib/modules/ticket/sellable-impl.ts` — ข้อเดิมข้อเดียวที่ปรับ · N-2 N-3 T-2 K-1 ไม่ต้องปรับ
- **Y-1** (1) ฟอร์มยืนยันของ hold X หลังถือ Y ⇒ STALE_FORM ไม่มีออเดอร์ · ยืนยัน Y ด้วยหน้ายืนยัน Y ได้
- **Y-2** (2) IPv6 สองที่อยู่ใน /64 เดียว = ถังเดียว · `x::/64` นับถังเดียวกัน (ไม่ NO_CLIENT) · `::ffff:a.b.c.d` = `a.b.c.d` · /64 อื่นไม่ติด
- **Y-3** (3) ทิ้งคำตอบยืนยันแรก ⇒ คำตอบที่สองเปิดออเดอร์ได้ · ออเดอร์เดียว · tk_hold ถูกลบ · หน้ายืนยันด้วย tk_hold เดิม ⇒ `orderCode`
- **Y-4** (4) ราคา 0 ⇒ UNAVAILABLE ไม่มี hold/ออเดอร์
- **Y-5** (5) 9 ออเดอร์ (ยกเลิกที่ 3 ก่อนซื้อที่ 9) ⇒ ≤ 4KB · ที่ 3 ถูกดันออก ที่เหลือเปิดได้ (ครอบ mutant "ไม่ดันออก/ไม่ตัด" ด้วย)
- **Y-6** (6) คุกกี้หน่วย A ที่หน่วย B ร้านเดียว ⇒ HOLD_EXPIRED / NOT_FOUND
- **Y-7** (7) หน้ายืนยันหลัง hold หมดเวลา ⇒ HOLD_EXPIRED
- **Y-8** (8) ถังยืนยัน 10 ครั้ง ⇒ ครั้งที่ 11 RATE_LIMITED LIMIT

### หนี้เพิ่ม (r1)
- **m-5** `tk_ord` ไม่ผูกเครื่อง อายุ 180 วัน — เครื่องสาธารณะ/ใช้ร่วม: คนถัดไปเปิด/ยกเลิกออเดอร์ค้างจ่ายได้ (b1 มีปุ่ม "ลบออเดอร์ออกจากเครื่องนี้" ลดความเสี่ยง)
- **m-8** ถัง 10/ชม./IP/ร้าน กับ CGNAT (ผู้ใช้มือถือหลายคนหลัง IP เดียว) — ตาม OQ279 · IPv6 ยุบ /64 ช่วยกรณีบ้าน/มือถือ IPv6
- `tk_ord` ไม่มีเวลาหมดในข้อมูล (อาศัย Max-Age ของคุกกี้)
- ถังล่ม ⇒ หน้า QR/ออเดอร์ปิดด้วย (ถังอ่านครอบทุกฟังก์ชัน · ปิดเมื่อพัง)
- ยังไม่มีตั๋วฟรีออนไลน์ (ยอด 0 ⇒ UNAVAILABLE)
- สถานะใน tk_ord เป็นค่าที่ชั้นนี้เคยเห็น (ออเดอร์หมดเวลาโดยตัวกวาดที่ลูกค้าไม่เคยเปิดดู ยังเป็น p จนกว่าจะเปิด)

### ผลตรวจ r1 (รันจริง · ฐาน QC trips)
- typecheck ไฟล์ที่แตะ (tsconfig ชั่วคราว: ticket-buy · -core · client-ip · public-buy · sellable-impl · index) 0 error · typecheck เต็ม rc=0 errors=0
- `qc-trips-k1.3a2` สองรอบติด 60/60 NOTBUILT 0 (รอบ 1 ก่อน commit ข้อสอบ · รอบ 2 บน HEAD)
- k1.3a1 71/71 (golden STAFF ของ si เขียว) · k1.2h 10/11 (H-6 SKIP เดิม) · k1.2a3 55/55 · k1.1 129/129 · qc-ticket-public 24/24 · w1.3 120/120 · w1.4 89/89 · fitness 73/73
- ตัวกลายพันธุ์ r1 (ใส่ทีละตัวบน a7438f23c+6f6923330 · คืนด้วย git checkout · `scratchpad/mutate2.py`) 7/7 จับได้:
  | ตัวกลายพันธุ์ | แดง |
  |---|---|
  | AAD ตัด unitId (ผู้ตรวจ) | Y-6 |
  | ลบการตรวจ `hk.x <= now` ในหน้ายืนยัน (ผู้ตรวจ) | Y-7 |
  | รับ IPv6 เดี่ยวไม่ยุบ /64 (ผู้ตรวจ) | Y-2 |
  | M-1 ไม่เทียบ bind ของ nonce กับ hold | Y-1 |
  | M-3 replay ไม่ออก tk_ord (พฤติกรรมเดิม) | Y-3 |
  | M-4 ยอด 0 ยังสร้าง hold | Y-4 |
  | m-4 ดันออกเก่าสุดเสมอ (ไม่เลือกตัวยกเลิก) | Y-5 |
