# M5B-COMMANDS — คำสั่งของจอแอปสมาชิกชุดที่สอง (สิทธิ์ที่ใช้ได้ · แลกรางวัล · บัตรของขวัญ)

ใบ M5b ฝั่งคำสั่ง · 24 ธ.ค. 2026 · สัญญาจอ `M5B-SCREENS.md` · กติการ่วม (header · ซอง · รหัสสถานะ · สาขา) = `M5A-COMMANDS.md` ข้อ 1 · ข้อสอบ `scripts/qc-member-m5b.mts` · ตารางจริง `src/lib/modules/member/api/app-access.ts`

> **จุดที่จอต้องเปลี่ยนจาก `M5B-SCREENS.md`**
> 1. `giftcards.sell`: เลขเต็มอยู่ในช่อง **`cardNumber`** (ไม่ใช่ `number`) และคำตอบมี `giftCardId` กับ `numberMasked` เพิ่ม · **ตรวจอีกครั้ง (รหัสเดิม) = `cardNumber: null` และ `pin: null`** เพราะเลขเต็มห้ามค้างในที่เก็บคำตอบ ⇒ จอแสดง `numberMasked` แล้วเสนอ "ออก PIN ใหม่"
> 2. `giftcards.settings.get`: `can` มี `reissuePin` เพิ่ม — ใช้ตัดสินว่าจะแสดงปุ่ม "ออก PIN ใหม่" ไหม
> 3. คำสั่งใหม่ `giftcards.pin.reissue` (ข้อ 5)
> 4. `giftcards.balance`: `status` เป็น `EXPIRED` ทันทีที่เลยวัน ไม่ต้องเทียบวันเอง

## ชั้นความเสี่ยงและเครื่องมือ
| คำสั่ง | เส้น | สิทธิ์ | ชั้น | เครื่องมือ MCP |
|---|---|---|---|---|
| `wallet.get` | GET `/members/{id}/wallet` | คีย์ `member.*` ตัวใดก็ได้ + มองเห็นสมาชิก | 1 | `member_wallet` (มีแล้ว) |
| `rewards.list` | GET `/rewards` | `member.loyalty.fulfil` | 1 | `member_rewards_list` (มีแล้ว) |
| `rewards.redeem` | POST `/members/{id}/rewards/redeem` | `member.loyalty.fulfil` + มองเห็นสมาชิก | 3 | `member_rewards_redeem` (มีแล้ว) |
| `giftcards.settings.get` | GET `/giftcards/settings` | คีย์ `member.*` ตัวใดก็ได้ | 1 | `member_giftcard_settings` (ขอใหม่) |
| `giftcards.balance` | GET `/giftcards/{number}/balance` | คีย์ `member.*` ตัวใดก็ได้ | 1 | `member_giftcard_balance` (มีแล้ว) |
| `giftcards.sell` | POST `/giftcards` | `member.giftcard.sell` | 3 | `member_giftcards_sell` (มีแล้ว) |
| `giftcards.reload` | POST `/giftcards/{number}/reload` | `member.giftcard.sell` | 3 | `member_giftcard_reload` (ขอใหม่) |
| `giftcards.pin.reissue` | POST `/giftcards/{number}/pin/reissue` | `member.giftcard.manage` (ผู้จัดการไม่ได้โดยปริยาย) | **4** | ไม่เปิด — PIN ห้ามผ่านห้องแชท |

งานเขียนทุกตัวต้องมี `Idempotency-Key` · **503 = ยังไม่รู้ผล** → ส่งรหัสเดิม เนื้อเดิมซ้ำได้เสมอ (ยังไม่เกิด = ทำใหม่ · เกิดแล้ว = ได้ผลเดิม) · 409 `state_conflict` และ 422 = ปฏิเสธแน่นอน ไม่มีอะไรถูกบันทึก

## 1. `wallet.get` — ช่องที่เพิ่ม
- `can: { redeem, sellGiftCard }` — สิทธิ์จริงของคนนี้ (`member.loyalty.fulfil` · `member.giftcard.sell`)
- `vouchers[].minSatang` — ขั้นต่ำของบิล · ไม่มี = `null`

## 2. `rewards.list`
`{ items: [{ id, name, description, pointsCost, stampCardId, stampsCost, stock, active, showToCustomer, startAt, endAt, tierDefIds, unitIds, pickupDays }], total }` · รวมของที่ปิด/ซ่อน/นอกช่วงวัน (จอกรองเอง)

## 3. `rewards.redeem`
ส่ง `{ rewardId, unitId? }` → `{ redemptionId, qrCode, code, expiresAt }` · ตัดแต้ม/ตรา/สต็อกทันที ยังไม่ส่งมอบ
- สาขา: ดูแลสาขาเดียวไม่ต้องส่ง · จำกัดหลายสาขาไม่ส่ง = 422 `details[0].path = "unitId"` · ไม่ใช่สาขาของตน = 404
- ส่งซ้ำรหัสเดิม = ใบเดิมพร้อม `qrCode`/`code`
- ระบบรางวัลและแต้มที่ใช้ = ตัวเดียวกับที่ `rewards.list` และกระเป๋าแสดง (ไม่เปลี่ยนตามสาขาที่ส่ง)

| 409 `error.hint` | ความหมาย |
|---|---|
| `points_not_enough` | แต้มไม่พอ |
| `stamps_not_enough` | ตราไม่พอ |
| `reward_out_of_stock` | ของหมด |
| `reward_monthly_limit` | ครบโควตาต่อเดือนของคนนี้ |
| `reward_tier_required` | ระดับไม่ถึง |
| `reward_unit_mismatch` | รับได้เฉพาะบางสาขา |
| `reward_closed` | ปิดอยู่ · ยังไม่เปิด · หมดเขต |

แก้เหตุแล้ว (เติมของ ให้แต้ม) ส่งรหัสเดิมได้

## 4. บัตรของขวัญ
### `giftcards.settings.get`
`{ enabled, reloadable, denominations[], expiryMonths, posReady, can: { sell, reissuePin } }` · `posReady` = มีสาขาที่คนนี้ดูแลอย่างน้อยหนึ่งสาขาที่ผูกระบบขาย · คนหลายสาขา: สาขาที่เลือกอาจยังไม่ผูก ⇒ ขายจะได้ 409

### `giftcards.balance`
`{ numberMasked, balanceSatang, expiresAt, status, reloadable }` หรือ `null` (ไม่มีจริง · ร้านอื่น · ระบบสมาชิกอื่น แยกไม่ออกโดยตั้งใจ) · ไม่บอกว่าเป็นบัตรของใคร · ใช้ได้กับบัตรที่ขายจากทุกสาขา
เพดานค้นเลขบัตร (รวม `reload` และ `pin/reissue`): 30 ครั้ง/นาที และ 500 ครั้ง/วันต่อคน · 3,000 ครั้ง/วันทั้งร้าน → 429 พร้อมเวลาที่ต้องรอ

### `giftcards.sell`
ส่งตาม `M5B-SCREENS.md` · `payMethods[].type` = `CASH | TRANSFER | PROMPTPAY` · `recipient.contact` = `{ name?, phone? }` (เบอร์ถูกบันทึกแล้ว เดิมหายเงียบ) · `expiresAt` ตั้งจากแอปไม่ได้ (422) · ไม่เกิน 1 ล้านบาทต่อครั้ง
→ `{ giftCardId, cardNumber, numberMasked, pin, expiresAt }` · `cardNumber` และ `pin` มีครั้งเดียว
- ผู้ซื้อ/ผู้รับที่เป็นสมาชิกต้องมองเห็นได้ และ `unitId` ต้องเป็นสาขาของตน — ไม่ใช่ = 404
- 409: ร้านปิดขายบัตร · สาขาไม่ผูกระบบขาย · 422: ยอดชำระไม่ตรงมูลค่า
- รับเงินแล้วแต่ลงบัญชีล้ม = ยังตอบสำเร็จพร้อม PIN (งานหลังบ้านลงบัญชีให้ภายหลัง)

### `giftcards.reload`
`{ satang, payMethods, unitId }` → `{ balanceAfter }` · 409: ร้านปิดเติม · ระงับ · หมดอายุ (รวมเลยวันแต่ยังไม่ถูกกวาด) · บัตรแลกบริการ · สาขาไม่ผูกระบบขาย · 404: ไม่พบบัตร/สาขาไม่ใช่ของตน

## 5. `giftcards.pin.reissue` — ออก PIN ใหม่ · ชั้น 4 · จอต้องถามยืนยัน
`{number}` ใน path = `giftCardId` (แนะนำ — เลขเต็มไม่ติดในบันทึกคำขอ) หรือเลขบัตรเต็ม · ส่ง `{ confirm: true, reason: 5–300 ตัว }`
→ `{ giftCardId, cardNumber, numberMasked, pin }` · `cardNumber` และ `pin` มีครั้งเดียว · ส่งซ้ำรหัสเดิม = `null` ทั้งคู่ (ไม่ออกตัวใหม่) → กดออกใหม่ด้วยรหัสใหม่
- PIN เดิมใช้ไม่ได้ทันที · ปลดการล็อกจากการใส่ PIN ผิด · ยอดเงินไม่เปลี่ยน
- คนที่ถูกจำกัดสาขา: เฉพาะบัตรที่ขายจากสาขาตน หรือของสมาชิกที่ตนมองเห็น — นอกนั้น 404
- 409 `confirm_required` · 409 `state_conflict` ระงับ/หมดอายุ · 422 ไม่มีเหตุผล
- บันทึก: `AuditLog` (คน เหตุผล ทางแอป · `targetType: GiftCard`) + รายการ `PIN_REISSUE` บนบัตร · ไม่มี PIN/เลขเต็ม
- คีย์ API เรียกไม่ได้ (403 `human_confirmation_required`)

**เน็ตหลุดหลังขาย:** ตรวจอีกครั้ง → ได้ `giftCardId` + `numberMasked` · ถ้า `can.reissuePin` = จริง ออก PIN ใหม่จากจอนั้นได้เลย · ถ้าไม่ ให้ผู้ดูแลบัตรเปิดจากกระเป๋าของลูกค้า (`giftCards[].id`) หรือพิมพ์เลขเต็มจากบิลขาย (ชื่อรายการในบิล = "Gift Card GC-…")

## 6. ที่แก้ในบริการ (มีผลกับเว็บ/หน้าขาย/คีย์ API ด้วย)
| เรื่อง | ผล |
|---|---|
| ลำดับล็อกเดียว **ตรา → ยอดแต้ม → ของรางวัล** (แลก · ยกเลิก · ใบแลกหมดอายุ · รวมสมาชิก) | ไม่ชนกันจนฐานตัดทิ้งอีก · ผลเท่าเดิม |
| รวมสมาชิกและใบสะสมตราหมดอายุถือคิวตราก่อน และใบหมดอายุอ่านยอดใหม่หลังได้คิว | ตราที่ประทับพอดีไม่หาย |
| โควตาแลกต่อเดือนนับซ้ำในธุรกรรม | กดพร้อมกันหลายเครื่องเกินโควตาไม่ได้ |
| ตราอัตโนมัติจากบิล/นัด: ฐานสะดุด = ลองใหม่เอง 3 ครั้ง แล้วโยนต่อ (เดิมกลืนเงียบ) · ใบไม่เข้าเกณฑ์ยังข้ามเหมือนเดิม | มีบันทึก WARN · ดูข้อจำกัด 7.1 |
| ขาย/เติมบัตร: งานหลังรับเงินล้ม (ลงบัญชี) ไม่ทำให้ตอบว่าไม่สำเร็จ | เดิมผู้ขายเห็นว่าล้มและ PIN หาย ทั้งที่บัตรกับบิลเกิดแล้ว |
| `payMethods` ของคีย์ API ไม่รับ `DEPOSIT`/`ROOM_CHARGE` ตั้งแต่ตรวจรูปแบบ | เดิมบริการปฏิเสธอยู่แล้วทุกครั้ง |

## 7. ข้อจำกัดที่รู้
1. คิวเหตุการณ์กลาง (`src/lib/outbox-consumers.ts`) ถือว่าตราเป็นของแถม — โยนแล้วได้ WARN กับการลองอีกครั้งของสะพานสมาชิกในรอบเดียวกัน **แต่ไม่ถูกตั้งเวลาลองใหม่** · ฐานล่มนานกว่านั้น ตรายังหาย (มีบันทึก) — คำขอถึงฐานใน `REQUESTS.md`
2. เติมเงินแล้วลงบัญชีล้มทั้งสองครั้ง = ไม่มีงานหลังบ้านลงให้ มีแต่บันทึก ERROR พร้อมเลขรายการ
3. เลขบัตรเต็มอยู่ใน path ของ `balance`/`reload` ⇒ ติดในบันทึกคำขอของโฮสต์ · ใน outbox `giftcard.sold/used` และชื่อรายการในบิล (ของเดิม)
4. คีย์ API: `giftcards.sell` ยังเก็บเลขเต็มในแถวกันซ้ำ 24 ชม. (สัญญา REST เดิม) · `giftcards.balance` ทางคีย์ไม่มีเพดานกันไล่เลขเฉพาะ
5. ไม่ตรวจสถานะสมาชิก (ระงับ/ปิดบัญชี) ตอนแลก — เท่ากับให้แต้ม/ประทับตราใน M5a
6. ใช้ PIN เดิมในบิลที่กำลังคิดเงินอยู่ (ตรวจ PIN ผ่านไปแล้วก่อนออกใหม่) ยังตัดยอดได้ในบิลนั้น
