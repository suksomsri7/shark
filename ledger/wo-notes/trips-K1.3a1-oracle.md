# wo-notes — TRIPS K1.3 a1 · ข้อสอบรอบ 0 (ผู้เขียนข้อสอบ) · 19 ธ.ค. 2569

- ไฟล์: `scripts/qc-trips-k1.3a1.mts` (63 ข้อ · ผู้สร้างห้ามแก้) · สัญญา: `ledger/trips-briefs/K1.3-current.md` (ร่าง 2) · K1.3.md §3.1–§3.5
- รัน: `bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-k1.3a1.mts` · เลือกข้อ `K13_ONLY=P-5,M` · exit 0 เขียว / 1 FAIL / 2 NOTBUILT
- typecheck: tsconfig ชั่วคราว (extends tsconfig.json · include ไฟล์นี้ + `trips-qc-env.mts`) ⇒ 0 error (ลบไฟล์ชั่วคราวแล้ว)

## ผลรอบ 0 บนโค้ดปัจจุบัน (`wip/trips-k1.3` = session/trips @79b72c3f1 + ใบ)
`JSON_SUMMARY {"suite":"qc-trips-k1.3a1","total":63,"passed":18,"notBuilt":[S-1..S-5, P-1..P-19, O-1..O-12, M-1..M-6, M-9..M-11 (45)],"failed":[],"skipped":[]}` · exit 2 · ไม่พัง · ร้าน `trips-k13a1-*` ลบหมด · ตัวกระตุ้น `_qc_k13a1_*` ลบใน finally
- เขียวตอนนี้ (ต้องเขียวหลังสร้างด้วย = กันถอย): PC-1..5 · G-1..10 · M-7 · M-8 · I-1

## ตัวเรียก/รูปที่ข้อสอบคาด (ผู้สร้างต้องตรง)
| ข้อสอบเรียก | รูป |
|---|---|
| `@/lib/modules/ticket/public-buy` (หรือ facade `@/lib/modules/ticket`) | `publicEventsOf(g,{from,to})` → `{ok, events:[{id,…}]}` · `publicOrderOf(g, token)` → `{ok, order:{serverNow code status cancelReason source eventName session lines totalSatang holdExpiresAt phoneMasked policy slip tickets}}` · `ticketPaymentIntent(g, token)` → `{ok, amountSatang, svgDataUrl, displayName, payBy (ISO), serverNow (ISO)}` · `releasePublicHold(g,{holdId, clientKey})` · `cancelPublicOrder(g,{token})` · g = `{tenantId, unitId}` |
| `@/lib/core/settings/registry` `getDef` | ตัวตัดสิน NOTBUILT: มี `ticket/public-buy` **และ** `getDef("ticket.sell.onlineEnabled")` |
| `setSettings` | `ticket.sell.onlineEnabled` ชั้น UNIT และ PRODUCT (scopeId = eventId) ต้องเขียนได้ด้วย OWNER + `ackLegalWarn` |
| `markPaid(ctx, orderId, out?, opts?)` | `opts.tender = "PROMPTPAY"` · ไม่ส่ง ⇒ CASH |
| PUBLIC ctx | `{tenantId, unitId, channel, actor:{kind:"PUBLIC", clientKey}, now?, locale}` |
| รหัส | `FORBIDDEN{reason:PUBLIC_NOT_ENABLED}` · `VALIDATION{reason:MAX_QTY}` · `HOLD_LIMIT` · `HOLD_NOT_FOUND` · `VALIDATION{fields∋"booker.phone"}` · `TOO_LATE` · `EVENT_CLOSED` · `NO_RECEIVER` · `STATE_CONFLICT` · `NOT_FOUND` · `releasedReason` `public.rehold` / `public.release` · `cancelReason` EXPIRED/SELF/EVENT_CANCELLED |

## OC — จุดที่ใบไม่ชัด · ทางที่ข้อสอบเลือก
- OC-1 G-3 "golden tender ทุกช่องทาง": STAFF ขายผ่าน si ทั้ง 12 ช่องทาง (`SELL_CHANNELS`) แล้ว `markPaidAs` ⇒ CASH ทุกใบ (ออเดอร์ STAFF มีคีย์ `st:` จึงไม่ใช่ต้นทาง PUBLIC) — บนโค้ดปัจจุบัน STAFF ถือได้ทุกช่องทาง (เขียว)
- OC-2 ต้นทาง PUBLIC ตัดสินโดยผู้สร้างตามใบ (`hold.channel ∈ WEB/LIFF/EMBED ∧ idempotencyKey LIKE 'pu:%'`) — ข้อสอบตรวจผลเท่านั้น (M-3 PUBLIC ⇒ PROMPTPAY · STAFF WEB ⇒ CASH) · P-1 ตรวจคีย์ขึ้นต้น `pu:`
- OC-3 B1 ตรวจด้วยหน่วยบังคับกะไม่มีกะ (POS โยน SHIFT_REQUIRED ไม่มีบิล) แทนการฉีด POS ล้ม — G-8 (ออเดอร์ STAFF · เขียวตอนนี้) + M-5 (ออเดอร์ PUBLIC) · กรณี "POS โยนแต่มีบิลแล้ว" ไม่มีข้อสอบ (ฉีดยากโดยไม่แตะ POS) ⇒ ผู้ตรวจโค้ดไล่ด้วยตา
- OC-4 ธง claimed (H-7): G-9 (POS ล้ม ⇒ false · ไม่ผูก POS ⇒ true) + M-11 (PROMPTPAY รอบสอง ⇒ false ไม่มีบิลเพิ่ม) · ชุด `qc-trips-k1.2h` H-7 รันที่ด่านเพื่อนบ้าน
- OC-5 "ctx.now ปลอม": PUBLIC +7 วัน ⇒ expiresAt จากเวลาจริง (P-9) · STAFF ยังใช้ ctx.now (G-5 กันแก้เกิน)
- OC-6 "สวิตช์ปิดระหว่าง hold" (S-5): confirm ⇒ FORBIDDEN และ hold ไม่ถูกปล่อยทันที (ตัวกวาดปล่อย) — ใบไม่ได้สั่งให้ปล่อยทันที
- OC-7 M-8 "convert ∥ cancelOrderAs": ก่อนสร้างยอมรับ PAID + hold ACTIVE (ตัวกวาดแปลงภายหลัง) · หลังสร้าง PAID ต้อง CONVERTED · ทุกกรณีต้องไม่ค้าง PENDING และตัวนับตรง
- OC-8 M-9 แปลงล้ม: ตัวกระตุ้นชั่วคราว BEFORE UPDATE บน TicketHold (เฉพาะ hold นั้น · NEW.status = CONVERTED) RAISE ⇒ markPaid ต้องไม่โยน · ลบตัวกระตุ้นก่อนเรียกตัวกวาด
- OC-9 O-1 "id ภายในหลุด": สแกนสตริง JSON ของผลทั้งก้อนหา orderId holdId eventId sessionId typeId tenantId unitId ชื่อเต็ม เบอร์เต็ม · phoneMasked ต้องลงท้าย 4 ตัวท้ายของเบอร์
- OC-10 O-5 EVENT_CANCELLED: อีเวนต์ยกเลิกแล้ว hold หมดเวลา ⇒ ตัวกวาดยกเลิกออเดอร์ (ยืนยันข้อสงสัย ข: การยกเลิกอีเวนต์เองไม่ยกเลิกออเดอร์) ⇒ ตัวอ่านต้องให้เหตุ EVENT_CANCELLED (อีเวนต์ CANCELLED มาก่อน EXPIRED)
- OC-11 O-9 NO_RECEIVER ใช้ร้าน B ที่ไม่มี `PaymentProfile`/ค่าตั้งผู้รับ (ร้าน A มีโปรไฟล์ `0812345678`)
- OC-12 P-17 ผู้แพ้รับ `SOLD_OUT` หรือ `INSUFFICIENT_ALLOTMENT` (ไม่ตรึงรหัสเดียว · OQ277)
- OC-13 P-16 แข่งด้วยเวลาจริง (hold หมดใน 600 ms · ตัวกวาด now+1 วิ) — เกณฑ์คือ "ไม่มีสถานะครึ่ง" ไม่ใช่ลำดับผู้ชนะ

## ตัวกลายพันธุ์ (ผู้คุมพิสูจน์กัดหลังสร้าง) — รายการเต็มในหัวไฟล์ MU-1..MU-16
