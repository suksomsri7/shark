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
