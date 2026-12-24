# M5A-COMMANDS — คำสั่งที่จอแอปสมาชิกชุดแรกเรียกได้

ใบ M5a ฝั่งคำสั่ง · 24 ธ.ค. 2026 · ใช้คู่กับ `CONTRACT.md` ข้อ 8.1 · ข้อสอบ `scripts/qc-member-m5a.mts` · ตารางจริง `src/lib/modules/member/api/app-access.ts`

> **รอบ 3 (24 ธ.ค.) — รูปคำตอบที่เปลี่ยน**
> 1. ให้แต้มจากยอดซื้อ: คำตอบ 200 มี **2 รูป** — ได้แต้มแล้ว หรือ `{ pending: true, approvalRequestId, points }` = ส่งขออนุมัติ **ยังไม่มีแต้มเข้า** (ข้อ 4) · เพิ่ม 409 `hint: "over_limit"`
> 2. `quote-earn`: เพิ่ม `satangPerPoint` และ `daily{cap,earned,remaining}` (ข้อ 4)
> 3. `fulfilledBy.name` และ `fulfilledByName` เป็น `null` ได้ (คนนั้นไม่ได้ตั้งชื่อ) — แสดง "พนักงานอีกคน" ห้ามแสดงอีเมล (ข้อ 6)
> 4. สมัครเบอร์เดียวกันพร้อมกัน 2 เครื่อง: คนแพ้ได้ 409 `duplicate` `hint: "already_member"` (ข้อ 3)
> 5. ย้อนตราของตัวเองที่ถูกใช้แลกไปแล้ว = 409 (ข้อ 5)
> 6. สวิตช์เห็นทั้งกิจการ: เห็นและทำรายการหน้าร้านได้ แต่ **แก้ข้อมูลสมาชิกสาขาอื่นไม่ได้ และข้อมูลอ่อนไหวปิด** (ข้อ 1.2)
>
> **รอบ 2 (24 ธ.ค.) — สิ่งที่จอต้องเปลี่ยน**
> 1. ให้แต้ม: เลิกใช้ `points/credit` (ปิดแล้ว = 404) → ใช้ `POST /members/{id}/points/earn-purchase` ส่ง **ยอดเงิน** ไม่ส่งแต้ม (ข้อ 4)
> 2. ตัวเลือกสาขา: `GET /units/mine` (ข้อ 1.1) · สมัครสมาชิกของคนหลายสาขาต้องส่ง `homeUnitId`
> 3. ยินยอมข่าวสาร: ส่ง `marketingConsent: true` อย่างเดียว ไม่ส่ง `consents` (ข้อ 3)
> 4. ส่งมอบ/ยกเลิกซ้ำ: มี `already: true` · ส่งมอบใบที่ถูกยกเลิก = 409 `redemption_cancelled` (ข้อ 6)
> 5. ประทับตรา: คำตอบมี `undoUntil` — ใช้ตัดสินว่าจะแสดงแถบ "ย้อนกลับ" ไหมและถึงเมื่อไร (ข้อ 5)

## 1. กติการ่วมทุกคำสั่ง

- เส้น = `/api/mobile/v1/member` + path ในตาราง
- header: `Authorization: Bearer <session แอป>` · `X-Tenant-Id` · `X-Shark-System: <id ระบบสมาชิก>` (ค่า `sys` ของจอ) · งานเขียน (POST ที่เขียนว่า "เขียน") ต้องมี `Idempotency-Key`
- `Idempotency-Key`: สร้าง 1 ค่าต่อ "ความตั้งใจ 1 ครั้ง" · เน็ตหลุดแล้วลองใหม่ = ค่าเดิม เนื้อเดิม · ผู้ใช้แก้ตัวเลขแล้วส่งใหม่ = ค่าใหม่ (ค่าเดิมกับเนื้อใหม่ = 409 `idempotency_conflict`)
- สำเร็จ: `{ data, requestId }` · ผิด: `{ error: { code, message_th, message_en, hint?, details? }, requestId }` · **จอโชว์ `error.message_th` ได้เลย**
- วันเวลาเป็น ISO (UTC) · เงินเป็นสตางค์
- ส่งช่องที่ไม่อยู่ในรายการ = 422

| สถานะ | code | จอทำอะไร |
|---|---|---|
| 401 | `unauthorized` | เข้าสู่ระบบใหม่ |
| 403 | `scope_missing` · `forbidden` | บอกว่าไม่มีสิทธิ์ ซ่อนปุ่ม |
| 404 | `not_found` | ไม่มี · อยู่สาขาที่คนนี้ไม่ดูแล · ร้านอื่น (แยกไม่ออกโดยตั้งใจ) |
| 409 | `state_conflict` ฯลฯ | ทำตอนนี้ไม่ได้ โชว์ข้อความ |
| 409 | `idempotency_in_progress` · `idempotency_outcome_unknown` | อย่าส่งด้วยค่าใหม่ทันที — โหลดข้อมูลใหม่ดูก่อนว่าเกิดผลแล้วหรือยัง |
| 422 | `validation` (มี `details[].path`) · `unprocessable` | แก้ข้อมูล / โชว์ข้อความ |
| 429 | `rate_limited` (บางกรณีมี `Retry-After` · ข้อความบอกเวลาเสมอ) | รอ |

### 1.1 สาขา

**`unitId` / `homeUnitId`**: พนักงานที่ดูแลสาขาเดียว ไม่ต้องส่ง ระบบใส่ให้เอง · คนอื่นให้เลือกสาขาแล้วส่ง · ส่งได้เฉพาะสาขาใน `/units/mine` · นอกนั้น (ไม่ได้ดูแล · ร้านอื่น · สาขาของร้านที่ไม่ผูกกับระบบสมาชิกนี้) = 404 · พนักงานที่สาขาตัวเองไม่ผูกกับระบบสมาชิกนี้ = 404 แม้ไม่ส่ง (`/units/mine` ว่าง)

| ไม่ส่งสาขา | สมัครสมาชิก · ให้แต้ม · ส่งมอบ | ประทับตรา |
|---|---|---|
| ดูแลสาขาเดียว | ระบบใส่ให้ | ระบบใส่ให้ |
| ดูแลหลายสาขา (จำกัดสาขา) | 422 `validation` `details[0].path` = `homeUnitId` / `unitId` | ได้ แต่ไม่ลงสาขา · ใบเฉพาะสาขา = 409 |
| เห็นทั้งร้าน (เจ้าของ) | ได้ — สมัคร/ให้แต้มไม่ลงสาขา · ส่งมอบลงเป็นสาขาแรก | เช่นเดียวกัน |

GET `/units/mine` — สาขาของระบบสมาชิกนี้ที่คนนี้ทำรายการได้ · สิทธิ์: คีย์ `member.*` ตัวใดก็ได้
`{ items: [{ id, name }], total, scoped }` · `scoped: true` = คนนี้ถูกจำกัดสาขา (ต้องเลือกเมื่อ `total` > 1) · `scoped: false` = เห็นทั้งร้าน ได้ทุกสาขาของระบบ
จอ: `total` = 1 → ไม่ต้องแสดงตัวเลือก ส่งสาขานั้นไปเลย · มากกว่า 1 → แสดงตัวเลือก

### 1.2 การเห็นสมาชิกข้ามสาขา
GET `/settings/visibility` → `{ allBranches }` (ปกติ `false`) · `true` = พนักงานทุกสาขา
- **ได้**: ค้น/เปิดดูสมาชิกทุกคนของระบบสมาชิกนี้ · ให้แต้ม · ประทับ/ย้อนตรา · ส่งมอบ/ยกเลิกการแลก · ดูกระเป๋าสิทธิ์ (รายการลงสาขาของพนักงาน)
- **ไม่ได้** (สมาชิกสาขาอื่นยังเป็น 404 เหมือนสวิตช์ปิด): แก้ข้อมูล · เปลี่ยนสถานะ/ระงับ · รวมสมาชิก · แก้แท็ก · ผูก/ถอดช่องทาง · ความยินยอม · งาน PDPA
- **ข้อมูลอ่อนไหว** ของสมาชิกสาขาอื่นปิดเสมอ (`sections[].visible: false` / `fields[].hidden: true`) · ไฟล์ส่งออก รายงาน กลุ่มลูกค้า และประวัติของสาขาอื่นยังจำกัดสาขา

ตัวตั้งค่า (`PUT /settings/visibility`) ยังไม่เปิดในแอป รอจอตั้งค่า

**ไม่มีคำสั่งบอกสิทธิ์ของคนที่ล็อกอิน**: ปุ่มที่ไม่รู้สิทธิ์ให้แสดงแล้วรับ 403 ในจอ (ห้ามใช้ค่าบทบาทจาก `ping`)

## 2. ค้นและดูสมาชิก

### GET `/members/search?q=&take=` — ค้นเร็ว
`q` 2–120 ตัว · `take` 1–20 (ปกติ 10)
คำตอบ `{ items[], total }` · แถว: `id memberCode name phoneMasked tier{key,name,color}|null points tags[] homeUnit{id,name}|null lastActivityAt spent12mSatang visits12m upgradeHint{nextTierName,shortfallSatang}|null`
สิทธิ์: คีย์ `member.*` ตัวใดก็ได้ (พนักงานที่มีแค่สิทธิ์ประทับตราค้นได้ เหมือนจอเดิม)

### GET `/members/brief?ids=a,b,c` — การ์ดย่อ ≤ 100 คน
แถว: `id memberCode name tier points phoneMasked status` · คนที่มองไม่เห็นหายไปจากผลเฉย ๆ

### GET `/members/{id}` — โปรไฟล์
ช่องหลัก: `profile` `sections[]` (`visible:false` = ซ่อนตามนโยบาย) `stats{points,spent12mSatang,visits12m,…}` `tier{current,next,progressToNext}` `consents[]` `identities[]` (id ช่องทางปิดบังแล้ว) `history[]`
ห้ามใช้ `partyId` `referredById` `attribution` (ฐานจะตัดในรอบ B1-R3)

### GET `/members/{id}/wallet` — กระเป๋าสิทธิ์ (ใหม่)
- `points{balance, expiringSoon[{points,expiresAt}]}`
- `vouchers[{id,name,kind,value,expiresAt,status}]` — **ไม่มีโค้ด** (หน้าเว็บก็ไม่แสดง)
- `coupons[{id,code,name,type,percent,valueSatang,minSpendSatang,endAt}]` (โค้ดส่วนลดรวมของร้าน)
- `giftCards[{id,numberMasked,balanceSatang,expiresAt,status}]`
- `rewardsPending[{redemptionId,rewardName,qrCode,expiresAt}]` — `qrCode` เป็น `null` เมื่อไม่มีสิทธิ์ส่งมอบ (`member.loyalty.fulfil`) · ค่านี้ใช้เป็น `code` ของ `lookup` ได้
- `stamps[{cardId,name,stamps,slots,cycle}]`
- `tierBenefits{tier,discountPct,discountMaxSatang,discountFixedSatang,pointMultiplier,priorityBookingDays,noPointExpiry,cancelFeeDiscountPct,freeServices[]}`

### สแกนบัตรสมาชิก
ไม่มีคำสั่งในทะเบียนที่แปลงรหัสบัตร (`SHARK-MC:<token>`) เป็นสมาชิก — ใช้ `POST /api/mobile/member/scan` `{ token }` เดิม → `{ member: { id, memberCode, name, phoneMasked, tier, points } }` · อ่านไม่ได้/หมดอายุ/คนละสาขา = 404
ข้อจำกัด: ทางเดิมใช้ระบบสมาชิก **ตัวแรก** ของร้านเสมอ ไม่รับ `X-Shark-System` ⇒ ร้านที่มีหลายระบบสมาชิก สแกนได้เฉพาะระบบแรก · ได้ `id` แล้วเรียก `/members/{id}` ต่อ ถ้า 404 ให้บอกว่า "บัตรนี้เป็นของระบบสมาชิกอื่น"

## 3. สมัครสมาชิก

### GET `/fields/layout?audience=staff`
`{ sections: [{ id, key, label, sensitive, fields[] }] }` — ใช้วาดฟอร์ม

### POST `/members` — เขียน · ชั้น 3 · สิทธิ์ `member.customer.create`
บังคับ: `source` (หน้าร้านใช้ `WALK_IN`) + อย่างน้อย `phone` หรือ `email`
ไม่บังคับ: `firstName lastName name nickname birthDate(YYYY-MM-DD) gender homeUnitId marketingConsent tags[] referralCode fields{key:value}`

- `marketingConsent: true` = ลูกค้ายินยอมรับข่าวสาร **ทุกช่องทางที่ร้านใช้** (วันนี้ = อีเมล · SMS · แจ้งเตือนในแอป เสมอ + LINE/WhatsApp เมื่อร้านต่อไว้ — เซิร์ฟเวอร์ดูเอง) · `false` หรือไม่ส่ง = ไม่บันทึกความยินยอม · ไม่ต้องส่ง `consents` และห้ามส่งที่มา (`source`) ของความยินยอมเอง
- `homeUnitId`: ดูข้อ 1.1 · คนดูแลหลายสาขาไม่ส่ง = 422 `details[0].path = "homeUnitId"` · สาขาที่ไม่ได้ดูแล = 404

คำตอบ `{ created, customerId, memberCode, duplicate? }`
- เบอร์/อีเมลซ้ำกับคนที่มองเห็น = 200 `created:false` + `duplicate` (การ์ดย่อของคนเดิม) → จอแสดง "เป็นสมาชิกอยู่แล้ว" แล้วพาไปคนนั้น
- เบอร์/อีเมลซ้ำกับคนที่ **มองไม่เห็น** (สาขาอื่น) = 409 `duplicate` · `hint: "member_of_other_branch"` · ข้อความ "เบอร์หรืออีเมลนี้เป็นสมาชิกของสาขาอื่นแล้ว" · ไม่มีชื่อ/แต้ม/id
- มีคนสมัครเบอร์/อีเมลเดียวกันสำเร็จไปก่อนในจังหวะเดียวกัน = 409 `duplicate` · `hint: "already_member"` · ข้อความ "เบอร์หรืออีเมลนี้เป็นสมาชิกอยู่แล้ว" → ส่งซ้ำด้วยรหัสเดิมได้ จะได้ `created:false` + การ์ดของคนนั้น (ถ้าคนนั้นอยู่สาขาที่มองไม่เห็น = `member_of_other_branch` ตามข้อบน)
- สมัครได้ 30 ครั้ง/นาทีต่อคน (รวมครั้งที่ซ้ำ) เกิน = 429

## 4. ให้แต้ม

### POST `/points/quote-earn` — อ่าน (ไม่ต้องมี Idempotency-Key) · สิทธิ์ `member.point.read`
`{ customerId, cart: { netSatang, lines: [], unitId? } }` → `{ points, base{satang,points}, breakdown[{kind,ruleId,points,note}], cappedBy?, satangPerPoint, daily }`
- `satangPerPoint`: อัตราฐาน กี่สตางค์ได้ 1 แต้ม (2500 = 25 บาท) ก่อนตัวคูณ · `null` = ร้านปิดการให้แต้ม
- `daily`: `{ cap, earned, remaining }` แต้มของวันนี้ (เวลาไทย) ก่อนรายการนี้ · `remaining: 0` = วันนี้ครบแล้ว · `null` = ร้านไม่ตั้งเพดาน
ใช้เติมช่องจำนวนแต้มจากยอดเงิน **แอปไม่คิดสูตรเอง**

### POST `/members/{id}/points/earn-purchase` — ให้แต้มจากยอดซื้อ · เขียน · ชั้น 3 · สิทธิ์ `member.point.adjust`
`{ amountSatang: 1–100000000 (จำนวนเต็ม · ไม่เกิน 1 ล้านบาท), unitId?, note?: ≤ 200 ตัว }` — **ไม่รับจำนวนแต้ม** เซิร์ฟเวอร์คิดด้วยกฎเดียวกับ `quote-earn` และหน้าขาย ลงเป็นรายการ "ได้แต้ม" (เพดานต่อวัน · ตัวคูณระดับ/ช่วงเวลา · วันหมดอายุ ทำงานเหมือนแต้มจากการขาย)
คำตอบ 200 มี 2 รูป — **เช็ก `pending` ก่อนเสมอ**
- ได้แต้มแล้ว: `{ points, balanceAfter, capped, expiresAt, ledgerId }` · `capped: true` = ได้น้อยกว่าที่คิดจากยอดเพราะชนเพดานต่อวัน
- รออนุมัติ: `{ pending: true, approvalRequestId, points }` = แต้มเกินเพดานให้แต้มของคนนี้ ส่งเข้าสายอนุมัติของร้านแล้ว **ยังไม่มีแต้มเข้า** · `points` = จำนวนที่ขอ → จอบอก "ส่งขออนุมัติแล้ว" ห้ามบอกว่าสำเร็จ

เพดาน = "ปรับแต้มเกินกี่แต้มต้องอนุมัติ" ในตั้งค่าแต้มของร้าน (เจ้าของไม่ติด · ร้านไม่ตั้ง = ไม่มีเพดาน)

| แต้มที่คิดได้ | ร้านมีสายอนุมัติปรับแต้ม | ร้านไม่มีสายอนุมัติ |
|---|---|---|
| ไม่เกินเพดาน | ได้ทันที | ได้ทันที |
| เกิน · พนักงาน | `pending` | 409 `over_limit` |
| เกิน · ผู้จัดการ | `pending` | ได้ทันที |

| ตอบ | `error.hint` | ความหมาย |
|---|---|---|
| 409 `state_conflict` | `below_minimum` | ยอดน้อยเกินไป ยังไม่ถึง 1 แต้ม |
| 409 `state_conflict` | `daily_cap` | วันนี้ได้ครบเพดานแล้ว |
| 409 `state_conflict` | `points_off` | ร้านปิดการให้แต้ม |
| 409 `state_conflict` | `over_limit` | ยอดนี้ให้แต้มเกินเพดานของคุณ ให้ผู้จัดการทำรายการ |
| 422 `validation` | – | ยอดติดลบ/ศูนย์/มีทศนิยม/เกิน 1 ล้านบาท · คนหลายสาขาไม่ส่ง `unitId` |
| 422 `unprocessable` | – | สาขานี้/ร้านยังไม่มีระบบแต้ม |

- แต้มที่แสดงก่อนกดมาจาก `quote-earn` (ส่ง `unitId` เดียวกัน) · **แสดงผลจริงจากคำตอบ** เพราะระหว่างนั้นอาจมีแต้มจากช่องทางอื่นทำให้ชนเพดาน
- **ข้อจำกัด**: ไม่ผูกกับบิล ⇒ ถ้าหน้าขายให้แต้มของการซื้อนั้นไปแล้ว ระบบกันซ้ำไม่ได้ — จอควรเตือนว่าใช้กับการซื้อที่ไม่ได้ผ่านหน้าขาย
- **ข้อจำกัดของทางอนุมัติ**: แต้มที่เข้าหลังอนุมัติลงเป็นรายการ "ปรับแต้ม" ไม่ใช่ "ได้แต้ม" ⇒ ไม่มีสาขาในช่องสาขา และไม่นับเพดานต่อวัน · ยอดซื้อ สาขา ผู้ขอ อยู่ในเหตุผลของรายการ · จำนวนแต้มและวันหมดอายุคิดตอนขอ
- เพดานให้แต้มเป็นต่อครั้ง — แบ่งยอดเป็นหลายครั้งกันได้ด้วยเพดานต่อวันของร้านเท่านั้น
- ร้านที่แต่ละสาขาใช้ระบบแต้มคนละตัว: แต้มเข้าระบบของสาขาที่บันทึก · เจ้าของควรส่ง `unitId` เสมอ (ไม่ส่ง = ระบบแต้มของสาขาแรก)
- `points.credit` (ให้แต้มชดเชยตามจำนวน) **ปิดในแอปแล้ว** = 404

## 5. ประทับตรา

### GET `/stamps/cards` — บัตรสะสมตราของร้าน
แถว: `id name slots active pinRequired ruleConfig{allowStaffScan,perDayMax,…} rewardKind rewardConfig tierDefIds[] unitIds[]` · ไม่มีเลข PIN

### GET `/members/{id}/stamps` — ความคืบหน้าของคนนี้
แถว: `cardId name slots stamps cycle expiresAt completedCycles rewardKind`
ใบที่กดประทับได้ = แถวนี้ จับคู่ `id` กับ `/stamps/cards` ที่ `active` และ `ruleConfig.allowStaffScan`

### POST `/members/{id}/stamps` — ประทับ 1 ดวง · เขียน · ชั้น 3 · สิทธิ์ `member.loyalty.stamp`
`{ cardId, byPin?, unitId? }` — **ไม่รับ `count`** (ครั้งละ 1 ดวงเท่าจอเดิม · ส่งมา = 422)
คำตอบ `{ stamps, cycle, completed, rewardKind?, rewardVoucherId, eventId, progressId, undoUntil }` · `completed:true` = ครบใบ จ่ายรางวัลแล้ว · `undoUntil` (เวลา ISO หรือ `null`) = คนนี้ย้อนกลับตรานี้เองได้ถึงเมื่อไร (2 นาทีหลังประทับ · `null` เมื่อครบใบแล้ว) → แสดงแถบ "ย้อนกลับ" เฉพาะเมื่อไม่ `null` และยังไม่เลยเวลา โดยใช้ `eventId`

| ตอบ | `error.hint` | จอทำอะไร |
|---|---|---|
| 409 `state_conflict` | `pin_required` | เปิดช่องกรอก PIN (ปกติรู้ก่อนจาก `pinRequired`) |
| 409 `state_conflict` | `pin_incorrect` | ล้างช่อง ให้กรอกใหม่ |
| 429 `rate_limited` | – | กรอกผิดเกิน 5 ครั้งใน 15 นาที (นับรวมกับจอเดิม) |
| 409 `state_conflict` | – | ใบปิด · ครบโควตาวันนี้ · ไม่ถึงระดับ · ใช้ได้เฉพาะบางสาขา · ไม่ให้พนักงานประทับ |

กรอก PIN ใหม่ใช้ `Idempotency-Key` เดิมได้ (ยังไม่ได้เขียนอะไร)

### POST `/stamps/events/{eventId}/void` — ย้อนกลับ · เขียน · ชั้น 3
สิทธิ์: `member.loyalty.manage` ยกเลิกของใครเมื่อไรก็ได้ · หรือ `member.loyalty.stamp` เฉพาะตราที่ **ตัวเองประทับ** ภายใน **2 นาที**
ไม่มี body → `{ voided: 1 }`

| ตอบ | จอทำอะไร |
|---|---|
| 403 `scope_missing` | ของคนอื่น หรือเลย 2 นาที — โชว์ข้อความ (ให้ผู้จัดการยกเลิก) |
| 409 `state_conflict` | ยกเลิกไปแล้ว · ใบครบและจ่ายรางวัลแล้ว · (ย้อนเอง) ตรานั้นถูกใช้แลกของไปแล้ว |

โควตาต่อวันไม่คืนเมื่อย้อนกลับ (กติกาเดิมของระบบ): ใบวันละ 1 ดวง ย้อนแล้วประทับใหม่ในวันเดียวกันไม่ได้

## 6. รับของรางวัล (สิทธิ์ `member.loyalty.fulfil`)

### GET `/rewards/redemptions?status=PENDING&take=` — รายการแลก (สิทธิ์ `member.loyalty.read` หรือ `…fulfil`)
`status` = `PENDING|FULFILLED|CANCELLED` · `take` สูงสุดที่ได้จริง 200 (ปกติ 50) · `unitId` = สาขาที่ **ส่งมอบแล้ว** (อย่าใช้กับ PENDING)
แถว: `id code rewardName memberName status unitName? fulfilledByName? createdAt expiresAt` · `code` เป็น `null` เมื่อไม่มีสิทธิ์ส่งมอบ · คนสาขาเดียวเห็นเฉพาะรายการของสมาชิกที่ตัวเองมองเห็น · `total` = จำนวนแถวที่คืน ไม่ใช่ทั้งหมด · `fulfilledByName: null` = ไม่ทราบชื่อ/ไม่ได้ตั้งชื่อ

### GET `/rewards/redemptions/lookup?code=` — จาก QR หรือรหัส 6 ตัว
`data: null` = ไม่พบ (รวมคนละสาขา/ร้านอื่น · สถานะ 200) → "ไม่พบรายการที่ตรงกับรหัสนี้"
พบ: `{ redemption{id,status,expiresAt,createdAt,pointsCost,stampsCost}, reward{id,name,kind}, member{customerId,name,memberCode,tierName?}, fulfilledBy?{name | null} }`

### POST `/rewards/redemptions/{id}/fulfil` — ส่งมอบ · เขียน · ชั้น 3
`{ unitId? }` → `{ ok: true, already?, fulfilledBy?: { name }, fulfilledAt? }` · **`already: true` = มีคนส่งมอบไปก่อนแล้ว** (ใคร เมื่อไร · `fulfilledBy.name` เป็น `null` เมื่อคนนั้นไม่ได้ตั้งชื่อ → "พนักงานอีกคน") → จอต้องบอกว่า "ส่งมอบไปแล้ว" ไม่ใช่ "ส่งมอบสำเร็จ" · คนที่ดูแลหลายสาขาแบบจำกัดสาขา ต้องส่ง `unitId` (ไม่ส่ง = 422 `details[0].path = "unitId"`) · เจ้าของร้านหลายสาขาควรส่งเสมอ (ไม่ส่ง = บันทึกเป็นสาขาแรก)
409 `state_conflict` `hint: "redemption_cancelled"` = รายการนี้ถูกยกเลิกแล้ว (รวมกรณีชนกับคนที่กดยกเลิกพร้อมกัน) **ห้ามให้ของ** · 422 = หมดอายุรับ · รับได้เฉพาะบางสาขา

### POST `/rewards/redemptions/{id}/cancel` — ยกเลิก คืนแต้ม/ตรา · เขียน · **ชั้น 4 ย้อนไม่ได้ จอต้องถามยืนยัน**
`{ reason: 1–300 ตัว }` → `{ ok, refundedPoints, refundedStamps, already?, cancelledAt? }` · ส่งมอบแล้ว = 422 (รวมกรณีชนกับคนที่กดส่งมอบพร้อมกัน) · ยกเลิกซ้ำ = `already: true` + จำนวนที่คืนไปตอนยกเลิกครั้งแรก (ไม่คืนซ้ำ · ระบบไม่ได้เก็บว่าใครยกเลิก)

## 7. ยังไม่เปิดในชุดนี้ (404)
`vouchers.*` · `wallet.apply` · `points.credit` (ชดเชยแต้มตามจำนวน) · `points.adjust` (หักแต้ม) · `rewards.redeem` (แลกให้ลูกค้า) · `rewards.list` · `points.expiring` · `reviews.list`
