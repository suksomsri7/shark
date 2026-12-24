# M5B-COMMANDS — คำสั่งของจอแอปสมาชิกชุดที่สอง (สิทธิ์ที่ใช้ได้ · แลกรางวัล · บัตรของขวัญ)

ใบ M5b ฝั่งคำสั่ง · 24 ธ.ค. 2026 · สัญญาจอ `M5B-SCREENS.md` · กติการ่วม (header · ซอง · รหัสสถานะ · สาขา) = `M5A-COMMANDS.md` ข้อ 1 · ข้อสอบ `scripts/qc-member-m5b.mts` · ตารางจริง `src/lib/modules/member/api/app-access.ts`

> **จุดที่จอต้องเปลี่ยนจาก `M5B-SCREENS.md`**
> 1. `giftcards.sell`: เลขเต็มอยู่ในช่อง **`cardNumber`** (ไม่ใช่ `number`) และคำตอบมี `giftCardId` กับ `numberMasked` เพิ่ม · **ตรวจอีกครั้ง (รหัสเดิม) = `cardNumber: null` และ `pin: null`** เพราะเลขเต็มห้ามค้างในที่เก็บคำตอบ ⇒ จอแสดง `numberMasked` แล้วเสนอ "ออก PIN ใหม่"
> 2. `giftcards.settings.get`: `can` มี `reissuePin` เพิ่ม — ใช้ตัดสินว่าจะแสดงปุ่ม "ออก PIN ใหม่" ไหม
> 3. คำสั่งใหม่ `giftcards.pin.reissue` (ข้อ 5)
> 4. `giftcards.balance`: `status` เป็น `EXPIRED` ทันทีที่เลยวัน ไม่ต้องเทียบวันเอง
>
> **รอบแก้ที่หนึ่ง (24 ธ.ค. · ตามผู้ตรวจอิสระ) — ช่องของคำตอบเดิมไม่เปลี่ยน แต่พฤติกรรมเปลี่ยน:**
> 5. ส่งรหัสเดิมหลังขาย/เติม/แลก/ออก PIN สำเร็จแต่คำตอบหาย = 200 ผลเดิมเสมอ (ขาย/ออก PIN: `pin` และ `cardNumber` เป็น `null`) ไม่ติด 409 `idempotency_outcome_unknown` แล้ว · ถ้ายังได้ 409 นี้ = ไม่มีหลักฐานว่างานเกิด ให้จอบอก "ยังไม่รู้ผล" เหมือนเดิม
> 6. `giftcards.pin.reissue`: คนจำกัดสาขาออก PIN ให้บัตรที่ขายจากสาขาตนไม่ได้ ถ้าเจ้าของบัตรเป็นสมาชิกที่ตนมองไม่เห็น (404)
> 7. `rewards.cancel`: `refundedStamps` = จำนวนที่ตัดจริงตอนแลก (เดิม = ราคาปัจจุบันของของรางวัล)
> 8. คำสั่งใหม่ `giftcards.postings.pending` (ข้อ 5ก) — ไม่ต้องทำจอ
>
> **รอบแก้ที่สอง (25 ธ.ค. · ตามผู้ตรวจอิสระรอบสอง):**
> 9. `giftcards.postings.pending`: ช่องเดิมทุกช่อง · `reason` มีค่าใหม่ `needs_decision` `sale_excluded` `dismissed` · รับ `?status=dismissed` · `waiting_sale` อาจมี `needsAction: true` (การขายของบัตรใบนั้นรอคนตัดสิน)
> 10. คำสั่งใหม่สามตัวต่อรายการค้าง: `giftcards.postings.post` · `.dismiss` · `.restore` (ข้อ 5ก) — จอชุดนี้ยังไม่ต้องทำ แต่ถ้าทำจอรายการค้าง ต้องมีสองปุ่มแรกพร้อมถามยืนยัน
> 11. จอเดิม (ขาย เติม แลก PIN ดูยอด) ไม่มีอะไรต้องเปลี่ยน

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
| `giftcards.postings.pending` | GET `/giftcards/postings/pending` | `member.giftcard.manage` | 1 | `member_giftcards_unposted` (ขอใหม่) |
| `giftcards.postings.post` | POST `/giftcards/postings/{id}/post` | `member.giftcard.manage` | 3 | `member_giftcard_posting_post` (ขอใหม่) |
| `giftcards.postings.dismiss` | POST `/giftcards/postings/{id}/dismiss` | `member.giftcard.manage` | 3 · คู่ = restore | `member_giftcard_posting_dismiss` (ขอใหม่) |
| `giftcards.postings.restore` | POST `/giftcards/postings/{id}/restore` | `member.giftcard.manage` | 3 · คู่ = dismiss | `member_giftcard_posting_restore` (ขอใหม่) |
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
เพดานค้นเลขบัตร (รวม `reload` ทุกทางเข้า · `use` ของคีย์ API · `pin/reissue` ของแอป): 30 ครั้ง/นาที และ 500 ครั้ง/วันต่อผู้เรียก (คน · คีย์ API · ผู้ช่วยทั้งร้านรวมเป็นหนึ่ง) · 3,000 ครั้ง/วันทั้งร้านทุกทางเข้ารวมกัน → 429 พร้อมเวลาที่ต้องรอ
คีย์ API และเครื่องมือได้ช่องชุดเดียวกับแอป (ไม่มี `ownerCustomerId` แล้ว) และค้นเฉพาะระบบสมาชิกที่คีย์ผูก

### `giftcards.sell`
ส่งตาม `M5B-SCREENS.md` · `payMethods[].type` = `CASH | TRANSFER | PROMPTPAY` · `recipient.contact` = `{ name?, phone? }` (เบอร์ถูกบันทึกแล้ว เดิมหายเงียบ) · `expiresAt` ตั้งจากแอปไม่ได้ (422) · ไม่เกิน 1 ล้านบาทต่อครั้ง
→ `{ giftCardId, cardNumber, numberMasked, pin, expiresAt }` · `cardNumber` และ `pin` มีครั้งเดียว
- ผู้ซื้อ/ผู้รับที่เป็นสมาชิกต้องมองเห็นได้ และ `unitId` ต้องเป็นสาขาของตน — ไม่ใช่ = 404
- 409: ร้านปิดขายบัตร · สาขาไม่ผูกระบบขาย · 422: ยอดชำระไม่ตรงมูลค่า
- รับเงินแล้วแต่ลงบัญชีล้ม = ยังตอบสำเร็จพร้อม PIN · ขึ้นใน `giftcards.postings.pending` จนงานรายวันลงให้หรือมีคนสั่ง

### `giftcards.reload`
`{ satang, payMethods, unitId }` → `{ balanceAfter }` · 409: ร้านปิดเติม · ระงับ · หมดอายุ (รวมเลยวันแต่ยังไม่ถูกกวาด) · บัตรแลกบริการ · สาขาไม่ผูกระบบขาย · 404: ไม่พบบัตร/สาขาไม่ใช่ของตน

## 5. `giftcards.pin.reissue` — ออก PIN ใหม่ · ชั้น 4 · จอต้องถามยืนยัน
`{number}` ใน path = `giftCardId` (แนะนำ — เลขเต็มไม่ติดในบันทึกคำขอ) หรือเลขบัตรเต็ม · ส่ง `{ confirm: true, reason: 5–300 ตัว }`
→ `{ giftCardId, cardNumber, numberMasked, pin }` · `cardNumber` และ `pin` มีครั้งเดียว · ส่งซ้ำรหัสเดิม = `null` ทั้งคู่ (ไม่ออกตัวใหม่) → กดออกใหม่ด้วยรหัสใหม่
- PIN เดิมใช้ไม่ได้ทันที · ปลดการล็อกจากการใส่ PIN ผิด · ยอดเงินไม่เปลี่ยน
- คนที่ถูกจำกัดสาขา: บัตรมีเจ้าของ = ต้องมองเห็นเจ้าของ · บัตรไม่มีเจ้าของในระบบ (พิมพ์/ให้คนนอก) = เฉพาะที่ขายจากสาขาตน — นอกนั้น 404
- 409 `confirm_required` · 409 `state_conflict` ระงับ/หมดอายุ · 422 ไม่มีเหตุผล
- บันทึก: `AuditLog` (คน เหตุผล ทางแอป · `targetType: GiftCard`) + รายการ `PIN_REISSUE` บนบัตร ในธุรกรรมเดียวกับ PIN — บันทึกไม่ได้ = ไม่ออก PIN (503) · ไม่มี PIN/เลขเต็ม
- คีย์ API เรียกไม่ได้ (403 `human_confirmation_required`)

## 5ก. รับเงินแล้วแต่ยังไม่ลงบัญชี
### `giftcards.postings.pending` · ชั้น 1
`?status=open|dismissed` (ไม่ส่ง = open) → `{ items: [{ id, type: "SELL"|"RELOAD", giftCardId, numberMasked, satang, soldAt, unitId, attempts, reason, message, lastTriedAt, needsAction }], total }` · เก่าก่อน สูงสุด 200 แถว · คนจำกัดสาขาเห็นเฉพาะที่รับเงินในสาขาตน

| `reason` | ความหมาย | ระบบลงเองไหม | `needsAction` |
|---|---|---|---|
| `not_tried` · `temporary` | ยังไม่ได้ลอง · ระบบสะดุด | ลง (งานรายวัน) | – |
| `waiting_sale` | รอการขายของบัตรใบนั้นลงก่อน | ลงต่อจากการขาย | จริง เมื่อการขายนั้นรอคนตัดสิน |
| `period_closed` · `legal_ack` · `book_unlinked` · `rejected` | ต้องมีคนแก้เหตุก่อน | ลองเองห่างขึ้น 1 · 2 · 4 · 7 วัน | จริง |
| `needs_decision` | รับเงินก่อนขึ้นรุ่นนี้ หรือไม่มีหลักฐานว่ารุ่นนี้เคยรับผิดชอบ — ร้านอาจลงมือไว้แล้ว | **ไม่ลง** จนมีคนสั่ง | จริง |
| `sale_excluded` | เติมบัตรที่การขายถูกทำเครื่องหมายไม่ต้องลง | ไม่ลง | จริง |
| `dismissed` | คนทำเครื่องหมายไว้ (`message` = เหตุผล) | ไม่ลง | – |

**ไม่ขึ้นและไม่ลงเลย:** ขายตอนปิด "ลงบัญชีการขายบัตร" · จุดขายยังไม่เชื่อมสมุดตอนรับเงิน (รวมการเติมบัตรใบนั้นตลอดอายุบัตร) · บิลที่ถูกยกเลิก

### `giftcards.postings.post` — ลงรายการนี้เลย · ชั้น 3 · จอ/ข้อเสนอต้องถามยืนยันว่า "ตรวจสมุดแล้วว่ายังไม่มี"
ไม่มีเนื้อ → `{ id, posted, reason, message }` · วันที่ในสมุด = วันรับเงิน
- `posted: true` = อยู่ในสมุดแล้ว (รวมกรณีลงไปก่อน — ไม่ลงซ้ำ) · `posted: false` = ยังลงไม่ได้ตอนนี้ (งวดปิด ฯลฯ) งานรายวันรับช่วงต่อจนสำเร็จ ไม่ต้องสั่งซ้ำ
- 409: รายการเติมที่การขายยังไม่ลง (ลงการขายก่อน) · รายการที่ทำเครื่องหมายไม่ต้องลง (ย้อนก่อน)

### `giftcards.postings.dismiss` / `giftcards.postings.restore` — ลงเองแล้ว/ไม่ต้องลง และย้อน · ชั้น 3
`dismiss` ส่ง `{ reason: 5–300 ตัว }` → `{ id, dismissed: true }` · `restore` ไม่มีเนื้อ → `{ id, dismissed: false }` · ทำซ้ำได้ทั้งคู่
- ทำเครื่องหมายแล้วไม่มีทางไหนลงรายการนั้นอีก (งานรายวัน · ตัวรับเหตุการณ์ · ขาย/เติมซ้ำรหัสเดิม) · ย้อน = กลับไปสถานะเดิม (รายการเก่ากลับไป `needs_decision` ไม่กลายเป็นลงเอง)
- 🔴 ทำเครื่องหมายที่ **การขาย** = ระบบไม่ลงการเติม การใช้ และการหมดอายุของบัตรใบนั้นด้วย ⇒ ผู้ทำบัญชีดูแลทั้งใบ
- 409 = ลงสมุดไปแล้ว · 404 = ไม่มีรายการนี้/สาขาที่ไม่ได้ดูแล (ข้อความเดียวกัน) · 422 = ไม่มีเหตุผล
- บันทึก: `AuditLog` (คน เหตุผล ทางเข้า `targetType: GiftCard` + `txnId`) ในธุรกรรมเดียวกัน — บันทึกไม่ได้ = ไม่เปลี่ยน

### กลไก
- งานรายวันของบัตร (`giftcard/postings.ts` `expireDue` ← `platform/cron.ts` เดิม): ไม่เกิน 100 รายการต่อชนิดต่อรอบ · ใช้เวลาไม่เกิน 10 วินาที · ไม่โยน · เตือนใน `OpsEvent` ครั้งเดียวต่อรอบ
- เกณฑ์ "การขายนี้จะถูกลงไหม" มีที่เดียว `giftcard/pending.ts` ใช้ทั้งตัวกวาด รายการค้าง และตอนเติมเงิน
- จุดตัดรายการเก่า `POST_AUTO_SINCE` = 25 ธ.ค. 2026 00:00 เวลาไทย (`pending.ts`)
- ที่เก็บ: แถว `GiftCardTxn` ชนิด ADJUST ยอด 0 `refType: POST_PENDING` (`refId` = JSON) เปิดในธุรกรรมเดียวกับเงิน ลบเมื่อลงสำเร็จ — ไม่มี migration · การลงบัญชีกับคำสั่งของคนล็อกแถวบัตรเดียวกัน ⇒ ชนกันไม่ได้

**เน็ตหลุดหลังขาย:** ตรวจอีกครั้ง → ได้ `giftCardId` + `numberMasked` · ถ้า `can.reissuePin` = จริง ออก PIN ใหม่จากจอนั้นได้เลย · ถ้าไม่ ให้ผู้ดูแลบัตรเปิดจากกระเป๋าของลูกค้า (`giftCards[].id`) หรือพิมพ์เลขเต็มจากบิลขาย (ชื่อรายการในบิล = "Gift Card GC-…")

## 6. ที่แก้ในบริการ (มีผลกับเว็บ/หน้าขาย/คีย์ API ด้วย)
| เรื่อง | ผล |
|---|---|
| ลำดับล็อกเดียว **ตรา → ยอดแต้ม → ของรางวัล** (แลก · ยกเลิก · ใบแลกหมดอายุ · รวมสมาชิก) | ไม่ชนกันจนฐานตัดทิ้งอีก · ผลเท่าเดิม |
| รวมสมาชิกและใบสะสมตราหมดอายุถือคิวตราก่อน และใบหมดอายุอ่านยอดใหม่หลังได้คิว | ตราที่ประทับพอดีไม่หาย |
| โควตาแลกต่อเดือนนับซ้ำในธุรกรรม | กดพร้อมกันหลายเครื่องเกินโควตาไม่ได้ |
| ตราอัตโนมัติจากบิล/นัด: ฐานสะดุด = ลองใหม่เอง 3 ครั้ง แล้วบันทึก ERROR (เดิมกลืนเงียบ) · **ไม่โยนออกนอกโมดูลตรา** ⇒ ขั้นอื่นของบิล/นัดทำครบ · ใบไม่เข้าเกณฑ์ยังข้ามเหมือนเดิม | ดูข้อจำกัด 7.1 |
| ยกเลิกการแลก / ใบแลกหมดอายุ: ตราที่คืน = จำนวนและใบที่ตัดจริงตอนแลก (อ่านจากสมุดเหตุการณ์ตรา) | ร้านแก้ราคาหรือเปลี่ยนใบระหว่างรอรับของ ลูกค้าไม่ได้ขาด/เกิน · รวมสมาชิกแล้วยังคืนถูก |
| เติมบัตร: จดในธุรกรรมรับเงินว่าต้องลงบัญชี · ขาย/เติมที่ลงไม่สำเร็จ งานรายวันลงให้ · ส่งรหัสเติมเดิมซ้ำ = ลงให้ด้วย | ดูข้อ 5ก |
| **คีย์ API + ข้อเสนอที่คนกดยืนยัน (MCP):** `rewards.redeem` ใช้ `member.loyalty.fulfil` (เดิม `member.loyalty.read`) และตรวจสมาชิกที่มองเห็น + สาขา · `giftcards.sell` ตรวจผู้ซื้อ/ผู้รับ/สาขา · `giftcards.balance` มีเพดาน ไม่คืนเจ้าของ ไม่ข้ามระบบสมาชิก | คีย์ที่ถือแค่ `member.loyalty.read` แลกให้ลูกค้าไม่ได้แล้ว (ชุด operate/admin ไม่กระทบ) · ผู้ซื้อที่ไม่ใช่สมาชิกของระบบนี้ = 404 (เดิม 422) |
| ขาย/เติมบัตร: งานหลังรับเงินล้ม (ลงบัญชี) ไม่ทำให้ตอบว่าไม่สำเร็จ | เดิมผู้ขายเห็นว่าล้มและ PIN หาย ทั้งที่บัตรกับบิลเกิดแล้ว |
| `payMethods` ของคีย์ API ไม่รับ `DEPOSIT`/`ROOM_CHARGE` ตั้งแต่ตรวจรูปแบบ | เดิมบริการปฏิเสธอยู่แล้วทุกครั้ง |

## 7. ข้อจำกัดที่รู้
1. ตราอัตโนมัติได้ลองสองรอบต่อเหตุการณ์ (ตัวรับตรา แล้วสะพานสมาชิก · รอบละ 3 ครั้ง ไม่เกินราว 5 วินาที) ล้มทั้งคู่ = ตราของบิล/นัดนั้น **หาย** จนกว่าคนจะประทับเอง — `OpsEvent` ERROR `stamp-auto` บอกร้าน สมาชิก บิล (id + เลขใบเสร็จ) ใบสะสมตรา และจำนวนดวงที่ขาด · รอบที่สองอาจประทับสำเร็จหลังบันทึกแล้ว ⇒ ดูประวัติตราของสมาชิกก่อนประทับ · ไม่มีการตั้งเวลาลองใหม่ และไม่มีปุ่มเล่นเหตุการณ์ซ้ำ (คิวกลางปิดเหตุการณ์เป็นเสร็จ) · ขั้นอื่นของบิล/นัด (แต้ม ไทม์ไลน์ ซื้อครั้งแรก ระดับ แคมเปญ แนะนำเพื่อน โบนัสมาตามนัด คำขอรีวิว เก็บกวาดบิลที่ถูกยกเลิก) ไม่กระทบ — คำขอถึงฐานใน `REQUESTS.md`
2. ลงบัญชีการขายสำเร็จทีหลัง: การ **ใช้** บัตรผ่านคำสั่ง `giftcards.use` ที่เกิดระหว่างค้าง ไม่ถูกลงบัญชีให้ย้อนหลัง (2110 ค้างเกินเท่ายอดที่ใช้) — ตัวกวาดครอบเฉพาะขาย/เติม ตามใบงาน · ยอดที่หมดอายุลงให้ (ภายใน 90 วัน)
3. เลขบัตรเต็มอยู่ใน path ของ `balance`/`reload` ⇒ ติดในบันทึกคำขอของโฮสต์ · ใน outbox `giftcard.sold/used` และชื่อรายการในบิล (ของเดิม)
4. คีย์ API: `giftcards.sell` ยังเก็บเลขเต็มในแถวกันซ้ำ 24 ชม. (สัญญา REST เดิม) · ทางคีย์ยังติด 409 `idempotency_outcome_unknown` ได้เมื่อฐานหลุดหลังขาย (การเติมผลเดิมทำก่อนแถวกันซ้ำซึ่งมีเฉพาะทางแอป) · ผู้ช่วย/MCP ขายบัตรแล้วไม่ได้ PIN กลับ — ผู้ดูแลออก PIN ใหม่ในแอป
5. ไม่ตรวจสถานะสมาชิก (ระงับ/ปิดบัญชี) ตอนแลก — เท่ากับให้แต้ม/ประทับตราใน M5a
6. ใช้ PIN เดิมในบิลที่กำลังคิดเงินอยู่ (ตรวจ PIN ผ่านไปแล้วก่อนออกใหม่) ยังตัดยอดได้ในบิลนั้น
7. ล็อกที่ยังสวนกันได้ (ของเดิม ไม่ได้แก้): รวมสมาชิก × บิลที่ใช้ voucher + แต้ม · รวมสมาชิก × โอนแต้ม — ฐานตัดทิ้งฝั่งหนึ่ง ทั้งก้อนย้อนกลับ ไม่มีของหาย แต่ผู้กดต้องลองใหม่
8. ร้านที่มีหลายระบบแต้ม/หลายระบบสมาชิกต่อหนึ่งระบบรางวัล: งานใบแลกหมดอายุ (`reward/v2.ts` `expireDue`) เลือกระบบแรกที่ผูก อาจไม่ใช่ตัวที่ตัดตอนแลก ⇒ แต้ม/ตราอาจไม่ถูกคืน
9. รหัสรับของ (`qrCode` `code`) ของ `rewards.redeem` ค้างในแถวกันซ้ำ 24 ชม. (จงใจ: ส่งรหัสเดิมต้องได้ใบเดิมพร้อมรหัส) — ใครอ่านตาราง `ApiIdempotency` ได้ = รับของแทนได้
10. ใบแลกที่ค้างรับและเจ้าของถูกรวมสมาชิก **ก่อน** รุ่นนี้: แถวตัดตราถูกลบไปพร้อมใบแล้ว ⇒ ยกเลิกคืนแต้มแต่ไม่คืนตรา
11. รายการเติมเก่าก่อนรุ่นนี้: รุ่นก่อนไม่ได้จดว่าตอนเติมร้านเปิดลงบัญชีไหม ⇒ บางแถวใน `needs_decision` อาจเป็นของที่ร้านตั้งใจไม่ลง — ทำเครื่องหมายไม่ต้องลงได้
12. รายการเก่าที่การเชื่อมสมุดของจุดขายถูกแก้หลังวันรับเงิน (ตัด/เชื่อมใหม่) ไม่ขึ้นรายการ — พิสูจน์ไม่ได้ว่าตอนนั้นเชื่อมอยู่ · นับได้ด้วย SQL ข้อ 9 (คอลัมน์ `link_changed_after`)
13. เลขที่ใบสำคัญชนกันตอนลงบัญชี = ค้างเป็น `temporary` แล้วลงรอบหน้า (ก่อนรอบแก้นี้รายการเติมหายจากรายการค้างทั้งที่ไม่มีใบ)

## 8. ก่อนขึ้นระบบ + บันทึกรุ่น
**ก่อนขึ้น**
1. เลื่อน `POST_AUTO_SINCE` (`src/lib/modules/giftcard/pending.ts` · เวลา UTC) เป็นเวลาที่ขึ้นจริง — รายการเติมระหว่างจุดตัดกับวันขึ้นที่รุ่นเก่าลงไม่สำเร็จจะไม่ขึ้นรายการค้าง (การขายขึ้นเป็น `needs_decision` อยู่แล้ว)
2. นับรายการเก่าที่ค้างบนฐานจริงด้วย SQL ข้อ 9 (ต้องได้รับอนุญาตจากเจ้าของก่อน) — จำนวน = งานที่ร้านต้องตัดสินใจหลังขึ้น

**บันทึกรุ่นสำหรับผู้ใช้คีย์ API / ระบบภายนอก**
| เรื่อง | เดิม | ใหม่ |
|---|---|---|
| `giftcards.balance` | ไม่จำกัดครั้ง · มี `ownerCustomerId` · ค้นข้ามระบบสมาชิกในร้านเดียวกันได้ | 30 ครั้ง/นาที 500 ครั้ง/วันต่อคีย์ และ 3,000 ครั้ง/วันทั้งร้าน (429) · ไม่มี `ownerCustomerId` · เฉพาะระบบสมาชิกที่คีย์ผูก |
| `giftcards.reload` · `giftcards.use` | ไม่จำกัดครั้ง · บัตรของระบบสมาชิกอื่นในร้านใช้ได้ | นับรวมถังเดียวกับ `balance` ก่อนรู้ผล · บัตรนอกระบบสมาชิกของคีย์ = 404 เท่ากับไม่มีจริง · จุดขายภายนอกที่ตัดบัตรเกิน 30 ใบ/นาทีด้วยคีย์เดียวจะโดน 429 → แยกคีย์ต่อเครื่อง |
| `giftcards.reload` | รับสาขาใดก็ได้ | สาขาต้องผูกกับระบบสมาชิกนี้ (404) |
| `giftcards.sell` | ผู้ซื้อที่ไม่ใช่สมาชิก = 422 | 404 · ตรวจสาขา |
| `rewards.redeem` | ใช้สิทธิ์ `member.loyalty.read` | ใช้ `member.loyalty.fulfil` — คีย์ที่มีแค่สิทธิ์อ่านแลกไม่ได้แล้ว (403) |
| รายการขาย/เติมที่ลงบัญชีไม่สำเร็จ | ไม่มีใครลองซ้ำ ไม่มีที่ดู | ดู/สั่งได้ด้วย `giftcards.postings.*` |

## 9. SQL นับรายการเก่าที่ค้าง (อ่านอย่างเดียว · 🔴 ยังไม่ได้รันกับฐานจริง ต้องให้เจ้าของอนุญาตก่อน)
เกณฑ์เดียวกับ `pending.ts` ก่อนขึ้นรุ่นนี้ (ยังไม่มีแถวช่วยจำ) · ผลเป็นจำนวนและยอดต่อร้าน ไม่มีข้อมูลลูกค้า
```sql
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '30s';
-- การขาย: ขายตอนเปิดลงบัญชี ไม่มีใบสำคัญผูกบัตร
SELECT c."tenantId",
       count(*)                                                                    AS sales_missing,
       count(*) FILTER (WHERE l."updatedAt" <= c."createdAt")                      AS needs_decision,
       count(*) FILTER (WHERE l.id IS NOT NULL AND l."updatedAt" > c."createdAt")  AS link_changed_after,
       count(*) FILTER (WHERE l.id IS NULL)                                        AS not_linked,
       sum(c."initialSatang") FILTER (WHERE l."updatedAt" <= c."createdAt") / 100.0 AS needs_decision_baht,
       min(c."createdAt") AS oldest, max(c."createdAt") AS newest
  FROM "GiftCard" c
  JOIN "PosSale" s ON s.id = c."saleId" AND s.status = 'PAID'
  JOIN "OutboxEvent" e ON e."tenantId" = c."tenantId" AND e."idempotencyKey" = 'giftcard.sold#' || c.id AND e.payload->>'accountingLink' = 'true'
  LEFT JOIN LATERAL (SELECT id, "updatedAt" FROM "AccountSystemLink" x
                      WHERE x."tenantId" = c."tenantId" AND x."linkedKind" = 'POS' AND x."linkedId" = s."systemId" AND x.enabled AND x."archivedAt" IS NULL
                      ORDER BY x."updatedAt" LIMIT 1) l ON true
 WHERE c."accountingDocId" IS NULL AND c.kind = 'GIFT'
 GROUP BY 1 ORDER BY 2 DESC;
-- การเติม: ไม่มีใบสำคัญของรายการเติม ทั้งที่การขายของบัตรอยู่ในสมุด
SELECT t."tenantId", count(*) AS reloads_missing,
       count(*) FILTER (WHERE l."updatedAt" <= t."createdAt") AS needs_decision,
       sum(t.satang) FILTER (WHERE l."updatedAt" <= t."createdAt") / 100.0 AS needs_decision_baht,
       min(t."createdAt") AS oldest, max(t."createdAt") AS newest
  FROM "GiftCardTxn" t
  JOIN "GiftCard" c ON c.id = t."giftCardId" AND c."accountingDocId" IS NOT NULL
  JOIN "PosSale" s ON s.id = t."refId" AND s.status = 'PAID'
  LEFT JOIN LATERAL (SELECT "updatedAt" FROM "AccountSystemLink" x
                      WHERE x."tenantId" = t."tenantId" AND x."linkedKind" = 'POS' AND x."linkedId" = s."systemId" AND x.enabled AND x."archivedAt" IS NULL
                      ORDER BY x."updatedAt" LIMIT 1) l ON true
 WHERE t.type = 'RELOAD'
   AND NOT EXISTS (SELECT 1 FROM "AccountJournalEntry" j WHERE j."tenantId" = t."tenantId" AND j."idempotencyKey" = 'GiftCardTxn#' || t.id || '#GIFTCARD_SOLD')
 GROUP BY 1 ORDER BY 2 DESC;
ROLLBACK;
```
