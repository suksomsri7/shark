# M5A-COMMANDS — คำสั่งที่จอแอปสมาชิกชุดแรกเรียกได้

ใบ M5a ฝั่งคำสั่ง · 24 ธ.ค. 2026 · ใช้คู่กับ `CONTRACT.md` ข้อ 8.1 · ข้อสอบ `scripts/qc-member-m5a.mts` · ตารางจริง `src/lib/modules/member/api/app-access.ts`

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

**สาขา (`unitId`)**: พนักงานที่ดูแลสาขาเดียว ไม่ต้องส่ง ระบบใส่ให้เอง · คนอื่นให้เลือกสาขาแล้วส่ง · สาขาที่ไม่ได้ดูแล/ไม่ใช่ของร้าน = 404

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
ไม่บังคับ: `firstName lastName name nickname birthDate(YYYY-MM-DD) gender homeUnitId tags[] referralCode consents[{channel,granted}] fields{key:value}`
คำตอบ `{ created, customerId, memberCode, duplicate? }` · **เบอร์/อีเมลซ้ำ = 200 `created:false` + `duplicate` (การ์ดย่อของคนเดิม)** → จอแสดง "เป็นสมาชิกอยู่แล้ว" แล้วพาไปคนนั้น (พาไปแล้ว 404 = อยู่สาขาอื่น)
`homeUnitId` เป็นสาขาที่ไม่ได้ดูแล = 403

## 4. ให้แต้ม

### POST `/points/quote-earn` — อ่าน (ไม่ต้องมี Idempotency-Key) · สิทธิ์ `member.point.read`
`{ customerId, cart: { netSatang, lines: [], unitId? } }` → `{ points, base{satang,points}, breakdown[{kind,ruleId,points,note}], cappedBy? }`
ใช้เติมช่องจำนวนแต้มจากยอดเงิน **แอปไม่คิดสูตรเอง**

### POST `/members/{id}/points/credit` — เขียน · ชั้น 3 · สิทธิ์ `member.point.adjust`
`{ points: 1–1000000, reason: 1–300 ตัว (บังคับ), expiresAt? }` — บวกอย่างเดียว
- `{ applied: true, ledgerId, balance }` = ให้แล้ว
- `{ pending: true, approvalRequestId }` = **ยังไม่ได้ให้แต้ม** เกินเพดานของผู้จัดการ รออนุมัติ → จอต้องขึ้น "ส่งขออนุมัติแล้ว" ไม่ใช่ "ให้แต้มแล้ว"
- 422 `unprocessable` = พนักงานเกินเพดาน / ร้านยังไม่มีระบบแต้ม

## 5. ประทับตรา

### GET `/stamps/cards` — บัตรสะสมตราของร้าน
แถว: `id name slots active pinRequired ruleConfig{allowStaffScan,perDayMax,…} rewardKind rewardConfig tierDefIds[] unitIds[]` · ไม่มีเลข PIN

### GET `/members/{id}/stamps` — ความคืบหน้าของคนนี้
แถว: `cardId name slots stamps cycle expiresAt completedCycles rewardKind`
ใบที่กดประทับได้ = แถวนี้ จับคู่ `id` กับ `/stamps/cards` ที่ `active` และ `ruleConfig.allowStaffScan`

### POST `/members/{id}/stamps` — ประทับ 1 ดวง · เขียน · ชั้น 3 · สิทธิ์ `member.loyalty.stamp`
`{ cardId, byPin?, unitId? }` — **ไม่รับ `count`** (ครั้งละ 1 ดวงเท่าจอเดิม · ส่งมา = 422)
คำตอบ `{ stamps, cycle, completed, rewardKind?, rewardVoucherId, eventId, progressId }` · `completed:true` = ครบใบ จ่ายรางวัลแล้ว · เก็บ `eventId` ไว้ทำ "ย้อนกลับ"

| ตอบ | `error.hint` | จอทำอะไร |
|---|---|---|
| 409 `state_conflict` | `pin_required` | เปิดช่องกรอก PIN (ปกติรู้ก่อนจาก `pinRequired`) |
| 409 `state_conflict` | `pin_incorrect` | ล้างช่อง ให้กรอกใหม่ |
| 429 `rate_limited` | – | กรอกผิดเกิน 5 ครั้งใน 15 นาที (นับรวมกับจอเดิม) |
| 409 `state_conflict` | – | ใบปิด · ครบโควตาวันนี้ · ไม่ถึงระดับ · ใช้ได้เฉพาะบางสาขา · ไม่ให้พนักงานประทับ |

กรอก PIN ใหม่ใช้ `Idempotency-Key` เดิมได้ (ยังไม่ได้เขียนอะไร)

### POST `/stamps/events/{eventId}/void` — ย้อนกลับ · เขียน · ชั้น 3 · สิทธิ์ `member.loyalty.manage`
ไม่มี body → `{ voided: 1 }` · 409 = ยกเลิกไปแล้ว หรือใบครบและจ่ายรางวัลแล้ว
**พนักงานที่มีแค่สิทธิ์ประทับ ย้อนเองไม่ได้ (403)** ⇒ ซ่อนแถบ "ย้อนกลับ" เมื่อ `completed` และแสดงข้อความในจอเมื่อได้ 403

## 6. รับของรางวัล (สิทธิ์ `member.loyalty.fulfil`)

### GET `/rewards/redemptions?status=PENDING&take=` — รายการแลก (สิทธิ์ `member.loyalty.read` หรือ `…fulfil`)
`status` = `PENDING|FULFILLED|CANCELLED` · `take` สูงสุดที่ได้จริง 200 (ปกติ 50) · `unitId` = สาขาที่ **ส่งมอบแล้ว** (อย่าใช้กับ PENDING)
แถว: `id code rewardName memberName status unitName? fulfilledByName? createdAt expiresAt` · `code` เป็น `null` เมื่อไม่มีสิทธิ์ส่งมอบ · คนสาขาเดียวเห็นเฉพาะรายการของสมาชิกที่ตัวเองมองเห็น · `total` = จำนวนแถวที่คืน ไม่ใช่ทั้งหมด

### GET `/rewards/redemptions/lookup?code=` — จาก QR หรือรหัส 6 ตัว
`data: null` = ไม่พบ (รวมคนละสาขา/ร้านอื่น · สถานะ 200) → "ไม่พบรายการที่ตรงกับรหัสนี้"
พบ: `{ redemption{id,status,expiresAt,createdAt,pointsCost,stampsCost}, reward{id,name,kind}, member{customerId,name,memberCode,tierName?}, fulfilledBy?{name} }`

### POST `/rewards/redemptions/{id}/fulfil` — ส่งมอบ · เขียน · ชั้น 3
`{ unitId? }` → `{ ok: true }` · กดซ้ำไม่เกิดผลซ้ำ · คนที่ดูแลหลายสาขาแบบจำกัดสาขา ต้องส่ง `unitId` (ไม่ส่ง = 422 `details[0].path = "unitId"`) · เจ้าของร้านหลายสาขาควรส่งเสมอ (ไม่ส่ง = บันทึกเป็นสาขาแรก)
422 = ยกเลิกไปแล้ว · หมดอายุรับ · รับได้เฉพาะบางสาขา

### POST `/rewards/redemptions/{id}/cancel` — ยกเลิก คืนแต้ม/ตรา · เขียน · **ชั้น 4 ย้อนไม่ได้ จอต้องถามยืนยัน**
`{ reason: 1–300 ตัว }` → `{ ok, refundedPoints, refundedStamps }` · ส่งมอบแล้ว = 422 · ยกเลิกซ้ำ = คืน 0

## 7. ยังไม่เปิดในชุดนี้ (404)
`vouchers.*` · `wallet.apply` · `points.adjust` (หักแต้ม) · `rewards.redeem` (แลกให้ลูกค้า) · `rewards.list` · `points.expiring` · `reviews.list`
