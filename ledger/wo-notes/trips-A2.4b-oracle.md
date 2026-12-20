# TRIPS A2.4b — สัญญาที่ข้อสอบรอบ 0 ตรึง (`scripts/qc-trips-a2.4b.mts`)

ผู้เขียนข้อสอบรอบ 0 · 19 ธ.ค. 2569 · ฐาน `session/trips` @8ee79e581 · ใบ `trips-briefs/A2.4-current.md` (รอบ b) · OQ280
รอบ 0 กับโค้ดปัจจุบัน: 56 ข้อ · PC 5/5 เขียว · ของใหม่ 51 NOTBUILT · พัง 0 · ล้างฐานครบ

## 1. ชื่อ/ลายเซ็นที่ข้อสอบเรียก
- `@/lib/platform/agent-auth`: `portalApiKeys(token, { shopSlug })` · `portalCreateApiKey(token, { shopSlug, name, ttlDays?, formKey })` · `portalRevokeApiKey(token, { shopSlug, id })`
- `@/app/api/v1/agent/[shop]/[...path]/route`: `GET|POST|PUT|PATCH|DELETE(req: Request, { params: Promise<{ shop, path: string[] }> })`
- `@/lib/core/settings` `getDef("agency.api.enabled")` + `setSettings` ชั้น `AGENT` และ `AGENT_TIER`
- ข้อสอบ**ไม่**เรียกฟังก์ชันภายใน (`agentApi*` · `portal*Of`) — แต่ S-2 บังคับให้ agent-api ดึงจาก agent-auth ได้แค่ชื่อ `agentApi*`

## 2. รูปผล/รหัสของบริการคีย์
| เรียก | สำเร็จ | ล้ม |
|---|---|---|
| create | `ok:true` · `id` · `rawKey` ตรง `^shark_ag_[A-Za-z0-9_-]{43}$` · คีย์อื่นได้แค่ `name last4 expiresAt createdAt` | บทบาท SALES/ACCOUNTING `FORBIDDEN` · อินพุต `VALIDATION` · คีย์ที่ 6 `BAD_STATE` · สวิตช์ปิด `FORBIDDEN`/`NOT_FOUND` |
| list | `{ ok:true, enabled, max:5, keys }` · แถว = `{id name last4 createdAt expiresAt lastUsedAt revoked}` เคร่ง | บทบาท `FORBIDDEN` |
| revoke | `ok:true` (ซ้ำ = ok) | บทบาท `FORBIDDEN` (id จริง/มั่ว ผลเท่ากัน) · id ของบัญชีอื่น/ร้านอื่น/มั่ว `NOT_FOUND` รูปเดียวกัน |
- แถวฐาน: `keyHash = sha256(rawKey)` hex · `last4 = raw.slice(-4)` · `scopes = ["read"]` · `createdByAgentUserId` = ผู้สร้าง · `expiresAt` ≈ now + 365 วัน (ค่าเริ่ม) / 90 วัน (± 10 นาที) · แถวไม่มีส่วนลับ (16 ตัวแรกของส่วนลับก็ไม่มี)
- ttl ผิดทุกแบบ `30 0 366 "365" null 90.5` ⇒ `VALIDATION` · ชื่อ `"" "   "` ยาว 200 ⇒ `VALIDATION` · ไม่มี/ผิด formKey ⇒ `VALIDATION` · formKey ซ้ำ ⇒ ไม่มีแถวใหม่ + ผลไม่มีรูปคีย์ดิบ
- audit: `agency.apikey.created` / `agency.apikey.revoked` targetId = id คีย์ · AuditLog/OutboxEvent/OpsEvent ตั้งแต่เริ่มชุด ไม่มี raw · ส่วนลับ (ตัวที่ 10–30) · sha256(raw) · รูป `shark_ag_…{20,}`
- เพดาน: active = ไม่เพิกถอน ∧ expiresAt > now · คีย์ที่ผู้สร้างหลุดบทบาท**ยังนับ** · คีย์หมดอายุ**ไม่นับ** (V-14 ออก extra ได้หลัง k90 หมด)

## 3. ประตู/HTTP
- 401: `status 401` · `error.code "unauthorized"` · รูปเทียบ = สถานะ + ทุกหัวยกเว้น `x-request-id` (ชื่อ+ค่า เรียง) + body ไม่รวม `requestId` + ความยาว body หัก requestId — เท่ากันกับ "คีย์มั่วรูปถูกบน slug A /products" ทุกกรณี: ไม่มีหัว · Bearer ผิดรูป 7 แบบ · slug ไม่มีจริง/รูปแปลก · path ไม่รู้จัก · คีย์ร้านอื่น (สองทิศ) · เพิกถอน · หมดอายุ · ผู้สร้าง SALES/ACCOUNTING/active=false/AgentUser DISABLED · บัญชี SUSPENDED/CLOSED/PENDING · สวิตช์บัญชีปิด · บัญชีปิดทับระดับเปิด · คุกกี้อย่างเดียว · คุกกี้+คีย์มั่ว
- Bearer ผิดรูป ⇒ **0 คิวรี** บนพูลของแอป
- 429: `agency:api:<keyId>` (ChatRateBucket) 60 ครั้ง/60 วิ — ถังที่ 59 ผ่าน 1 แล้ว 429 · `error.code "rate_limited"` · `Retry-After` จำนวนเต็ม 1–60 · ตอน 429 ถัง `agency:portal:read:<t>:<acc>:<memberId>` ไม่ขยับ และไม่มีคิวรีที่อ้าง `"TripProduct" "TripBooking" "TripDeparture" "AgentMediaAsset"` · ถังอ่านพอร์ทัลของผู้สร้างเต็ม (600) ⇒ 429 rate_limited + Retry-After
- lastUsedAt: null ⇒ เขียน ≈ now · ใหม่กว่า 5 นาที (ทดสอบ 0 และ 4 นาที) ⇒ ไม่เขียน · เก่ากว่า (6 นาที) ⇒ เขียน
- 405: POST/PUT/PATCH/DELETE ทุก path (มี/ไม่มีคีย์) ⇒ `405` · `method_not_allowed` · หัว `Allow` มี `GET`
- 404 `not_found`: path ไม่รู้จัก (`/nope` `/products/x/y/z` `/bookings/{code}/extra`) · availability ของสินค้านอกแค็ตตาล็อก (body เท่ากันทุกตัว) · การจองของบัญชีอื่น/ร้านอื่น (body เท่ากับรหัสไม่มีจริง)
- 400 `validation`: พารามิเตอร์นอกรายการ (`limit` `q` `kind`) · วันผิด/กลับด้าน/ช่วง 15 วัน/date นอกช่วง/SQL ใน from · status แปลก · cursor มั่ว · path ยาว/SQL ⇒ 400 หรือ 404 (ไม่ใช่ 200/5xx)
- ซอง: 200 = `{ data, requestId }` (+ `nextCursor` ใน products/bookings) · `requestId` = `req_` + 16 hex = หัว `x-request-id` · ผิดพลาด = `error{code,message_th,message_en}` + requestId · ไม่มีหัว `access-control-*` แม้ส่ง Origin
- คุกกี้ไม่มีผล: คีย์ main + คุกกี้ SALES ⇒ ข้อมูลเท่ากับไม่มีคุกกี้

## 4. ชุดคีย์ payload (เทียบแบบเคร่ง · ค่าเทียบพอร์ทัลของผู้สร้างคีย์)
- products item `{id, type, title{th,en}, requestFirst}` = `portalCatalog` ฉาย `productId→id productType→type` · หน้าละ 20 · ไล่ cursor = พอร์ทัลทุกหน้า
- availability data `{tz, slots}` · slot `{departureId, date, time, status, seatsLeft, requestFirst, price}` = ฉาย `slotId localDate startTime (saleBlock ?? "OPEN") agentLeft requestFirst perAdult→3 ตัวเลข|null` · price keys `{collectFromCustomerSatang, remitToShopSatang, agentEarnsSatang}`
- booking row `{code, agentRef, productTitle{th,en}, travelDate, time, pax, status, holdExpiresAt}` = ฉาย `product.titles timeText …` · ทุก status (ALL HOLD ACTIVE NAMES_MISSING CANCELLED · ไม่ส่ง) และช่วง from/to = พอร์ทัล
- booking detail = row + `lines[{paxType, qty}]` + `remitSatang commissionSatang payMethod` (ค่าจาก `portalBooking`)
- media item `{id, title{th,en}, caption{th,en}, kind, url, bytes, product{id,title}|null}` = `portalMedia` ตรงตัว · `?productId=` = พอร์ทัล · สินค้ามองไม่เห็น ⇒ `200 []`
- สแกนลึกทุกผล 200: ห้ามคีย์ `tenantId agentAccountId agentUserId memberId identityId unitId unitIds policySnapshot priceTrace cost* keyHash bookingId holdId slotId leadName lead passengers shopContact booker bookerName phone email fullName publicLeft allotLeft fields partyId createdByAgentUserId secret*` · ห้ามค่า: ชื่อ/เบอร์ผู้เดินทาง · ชื่อ/เบอร์ผู้จอง (X และ Y) · id ร้าน/หน่วย/บัญชี/สมาชิก/ผู้ใช้/การจอง
- แยกบัญชี (K6): ราคา d4 และที่ว่างรอบโควตา R5 ของ X ≠ Y และแต่ละตัว = พอร์ทัลของตัวเอง · รายการการจองไม่ปนกัน
- ไม่เขียนฐาน: md5 ของแถว (to_jsonb) ในร้านชั่วคราวของ TripBooking TripHold TripPassenger TripDeparture AgentAccount AgentAccountMember AgentAllotment AgentMediaAsset FileAsset AuditLog OutboxEvent AgentLedgerEntry AgentRequest AgentBalance + AgentApiKey (ตัด lastUsedAt updatedAt) + AgentSession ของผู้ใช้ชุดนี้ + จำนวน OpsEvent — ก่อน = หลังชุดคำขอ (ChatRateBucket ไม่นับ)

## 5. สวิตช์
`getDef("agency.api.enabled")`: `type "bool"` · ทุกค่าใน `defaults` = false · chain มี `AGENT_TIER` · ตัวท้าย `AGENT` · ไม่มี `UNIT`/`PRODUCT` (TENANT ต้น chain ข้อสอบยอม) · ระดับเปิด + บัญชีไม่ตั้ง ⇒ ใช้ได้ · บัญชีปิด ⇒ ปิดแม้ระดับเปิด · บัญชีเปิด ⇒ เปิดแม้ระดับปิด

## 6. จุดที่ใบเต็มไม่ตรงกับของใช้ซ้ำ — ข้อสอบเลือกแล้ว (ผู้คุมเปลี่ยนได้ด้วย ORACLE-EDIT)
1. ช่วง availability **14 วัน** (ใบเต็ม §3.3 เขียน 31) — `portalAvailabilityOf` ตัดที่ 14 และ K12 ต้องค่าตรงพอร์ทัล
2. products **ไม่มี `options[]`** (ใบเต็มเขียน `options[]{id,name}`) — บริการแค็ตตาล็อกเดิมไม่มี · เพิ่มทีหลังแบบเพิ่มคีย์ได้ (ข้อสอบต้องแก้ชุดคีย์)
3. ประตูอยู่ใน `agent-auth.ts` ไม่ใช่ agent-api import agent-side (ใบเต็ม §3.2) — F17.1 (AgentUser global) + PortalScope สร้างที่ agent-auth ที่เดียว ⇒ ORACLE-EDIT แค่ F-AG2
4. 401 "ทุกไบต์" ⇒ เทียบโดยตัด requestId (สุ่มต่อคำตอบตามซองกลาง)
5. bookings ไม่รับ `q` (กันค้นชื่อลูกค้าผ่าน API)
