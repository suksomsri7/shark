# TRIPS A2.4b — ผู้สร้าง (บริการ + route) · คีย์ API ของเอเจนซี่ + จุดอ่าน 5 จุด

19 ธ.ค. 2569 · สาขา `wip/trips-a2.4b` ฐาน @fb9e15a23 · ใบ `trips-briefs/A2.4-current.md` (รอบ b) · สัญญา `wo-notes/trips-A2.4b-oracle.md`
ไม่มี migration · ไม่แตะจอ `/agent/[shop]/developers` (รอบ b-จอ) · ไม่แตะ webhook (รอบ c)

## 1. สิ่งที่ทำ
| ไฟล์ | เนื้อหา |
|---|---|
| `core/settings/defs/agency.ts` | + `agency.api.enabled` (bool · ค่าเริ่ม false ทุกแม่แบบ · chain `AT_A` = AGENT_TIER → AGENT) + ป้ายกลุ่ม `api` |
| `modules/agency/api-keys.ts` (ใหม่) | บริการคีย์ `portalApiKeysOf` `portalCreateApiKeyOf` `portalRevokeApiKeyOf` · ตัวตรวจคีย์ในร้าน `apiKeyGateOf` + `apiKeyRateOf` + `apiKeyTouchOf` · จุดอ่าน `apiProductsOf` `apiAvailabilityOf` `apiBookingsOf` `apiBookingOf` `apiMediaOf` (ฉายผลเคร่งทีละช่อง) |
| `modules/agency/agent-side.ts` | ส่งออกชุดข้างบน (บล็อกท้าย) |
| `platform/agent-auth.ts` | import (1 hunk) + บล็อกท้าย: ตัวห่อ `portalApiKeys` `portalCreateApiKey` `portalRevokeApiKey` (portalCall เดิม) · ประตู `agentApiGate` · `agentApiRead` (ตั๋วทึบ WeakMap) |
| `platform/agent-api.ts` (ใหม่) | HTTP: 405 นอก GET → ประตู (401 รูปเดียว / 429 / 503) → เส้นทาง 5 จุด (404) → พารามิเตอร์รายการอนุญาต ห้ามซ้ำ (400) → จุดอ่าน · ซอง `api/respond.ts` · `Cache-Control: no-store` |
| `app/api/v1/agent/[shop]/[...path]/route.ts` (ใหม่) | route บาง (import แค่ agent-api) · GET POST PUT PATCH DELETE |
| ORACLE-EDIT (อนุมัติ) | `fitness-agent.mts` F-AG2 + agent-api · `qc-trips-a2.4b.mts` + I-10 (ชื่อ 80/81) + E-18 (การจอง Liveaboard ไม่ออกทั้งรายการ/รายละเอียด) |

### กติกาความปลอดภัยที่ลง
- คีย์ `shark_ag_` + 32 ไบต์ base64url · ฐานเก็บ `sha256(raw)` hex + last4 · raw คืนครั้งเดียว · audit `agency.apikey.created/revoked` มี id/last4/ชื่อ/อายุ ไม่มี raw/แฮช
- formKey ซ้ำ: id ของแถว = `agk_` + sha256(ร้าน|บัญชี|formKey) ⇒ แถวเดิม ผลไม่มี raw (ไม่ต้องมีคอลัมน์ใหม่) · แข่งกัน (P2002) ⇒ ผลเดิม
- เพดาน 5 active นับใต้ `FOR UPDATE` แถวบัญชี (กันออกพร้อมกันเกินเพดาน)
- ประตู: Bearer ผิดรูป ⇒ 0 คิวรี · ร้านจาก slug · แฮชหาใน `tenantDb(ร้านของ slug)` เท่านั้น + `safeEqualStr` · ไม่เพิกถอน/ไม่หมดอายุ (นาฬิกาจริง) · บัญชี ACTIVE · สวิตช์ · สมาชิกผู้สร้าง active OWNER/ADMIN · AgentUser + ตัวตนของผู้สร้าง ACTIVE และเป็นตัวตนของบัญชี — ตรวจซ้ำทุกคำขอ · ถัง `agency:api:<keyId>` 60/60 วิ ก่อนบริการ · lastUsedAt ≤ 1/5 นาที
- จุดอ่าน: availability และ media?productId ตรวจแค็ตตาล็อกของบัญชี (กติกาเดียวกับ `portalCatalogOf`) ก่อนเรียกบริการพอร์ทัล · ผลฉายใหม่ทีละช่อง · Liveaboard: สินค้าไม่ออก (แค็ตตาล็อก) · การจองไม่ออกทั้ง `/bookings` และ `/bookings/{code}` (404 รูปเดียว)

## 2. เบี่ยงจากใบ / ตัดสินเอง
1. **สวิตช์ resolve ด้วยหน่วยอ้างอิง** — `ScopeRefs.unitId` บังคับ แต่ chain ไม่มี UNIT ⇒ ใช้หน่วยแรกของบัญชี (หรือหน่วย TRIPS/TICKET แรกของร้าน) เพื่อเลือกแม่แบบเท่านั้น (ค่าเริ่มทุกแม่แบบ false เท่ากัน) · ไม่มีหน่วยเลย ⇒ ปิด
2. **รายการคีย์ใช้ถังอ่านพอร์ทัล · ออก/เพิกถอนใช้ถังเขียนพอร์ทัล** (ชื่อ/เพดานเดียวกับ readGate/writeGate — ทำซ้ำใน api-keys.ts เพราะของเดิมเป็น private และ agent-portal.ts ห้ามแตะ)
3. **ตรวจแค็ตตาล็อก = คิวรีเดี่ยวที่ลอกเงื่อนไขของ `portalCatalogOf`** (ห้ามแก้ agent-portal.ts) — หนี้: ถ้าเงื่อนไขแค็ตตาล็อกเปลี่ยนต้องแก้สองที่
4. **แถวถือที่ (ไม่มีรหัส) ของ Liveaboard ในรายการ** ตัดด้วยลายเซ็น (วันเดินทาง · หมดเวลาถือ · จำนวน) เพราะบริการพอร์ทัลไม่ส่ง id ของ hold — ลายเซ็นชนกับ hold ทัวร์ปกติ ⇒ hold นั้นถูกซ่อนด้วย (ซ่อนเกิน ไม่รั่ว)
5. รายการการจองหลังตัด Liveaboard อาจสั้นกว่า 20 แถวต่อหน้า (nextCursor ของพอร์ทัลใช้ต่อได้ถูกต้อง)
6. 401 มี `WWW-Authenticate: Bearer realm="shark"` (เท่ากันทุกเหตุ) · ข้อผิดพลาดที่ไม่คาด ⇒ 503 `upstream_unavailable` (ไม่ใช่ 500)
7. ไม่ export OPTIONS/HEAD (Next จัดการเอง · ไม่มีหัว CORS)

## 3. ข้อเท็จจริงที่ต้องแจ้ง (ผู้คุม)
- **พอร์ทัลแสดงการจอง Liveaboard ของเอเจนซี่อยู่** (`portalBookings`/`agentBookingsOf` ไม่กรองชนิดสินค้า) — E-18 ตัวบวกยืนยัน · API ซ่อนตามคำตัดสิน
- **ข้อสอบชนกันเอง/ผิด 2 ข้อ (ไม่แก้ · รอ ORACLE-EDIT ผู้คุม):**
  - **E-13 × E-11**: URL สื่อสาธารณะเป็น `…/t/<tenantId>/attachment/<id>.<ext>` (`storage/service.ts:248`) — E-11 บังคับ url = พอร์ทัล แต่ E-13 สแกนห้ามค่า `tA` ในผล ⇒ เขียวพร้อมกันไม่ได้ · หลักฐาน: รอบทดลองแทน url ด้วยค่าคงที่ ⇒ E-13 เขียว E-11 แดง (ค่าอื่นไม่มี tA)
  - **E-10 (รหัสร้าน B บน slug A)**: เลขจองนับต่อร้านต่อเดือน (`trips/numbering.ts:27` `TR-<งวด>-<seq>`) ⇒ การจองแรกของร้าน B (`TR-6912-0001`) ชนกับการจองของ X ในร้าน A รหัสเดียวกัน — API ตอบการจองของ X ในร้าน A ถูกต้อง (ประตูผูกร้านของ slug) · ข้อสอบต้องเลือกรหัสที่ไม่ชน
- **qc-trips-a1.1 R-2** จะนับ `agency.api.enabled` เป็น "คีย์เกิน" (ทะเบียนเทียบ EXPECT + agency.msg.*) และ R-1 อาจต้องมีแถวใน `TRIPS-DEFAULTS.md` — ต้อง ORACLE-EDIT แบบ A1.8a/A2.3c (ผู้คุม)

## 3.1 ORACLE-EDIT รอบ 2 (ผู้คุมอนุมัติ · ผู้สร้างลง · คอมเมนต์ `// ORACLE-EDIT A2.4 b`)
- a2.4b **E-13**: ยกเว้นเฉพาะช่อง `url` ของรายการสื่อจากการสแกนค่า (URL CDN สาธารณะมี `/t/<tenantId>/` ตั้งแต่ A2.4 a · OQ280) — url ที่ตัด `/t/<tA>/` แล้วต้องไม่มีค่าต้องห้ามอื่น · ช่องอื่นสแกนเหมือนเดิม
- a2.4b **E-10**: รหัสร้าน B ที่ไม่มีในร้าน A (คิวรีฐาน · ไม่พอจองร้าน B เพิ่ม) ⇒ 404 รูปเดียว + ข้อบวก: รหัสที่ชนข้ามร้าน (ยืนยันด้วยคิวรี) ⇒ คีย์ร้าน A ได้การจองของร้าน A (agentRef/วันเดินทาง = แถวร้าน A)
- a1.1 **R-2**: `agency.api.enabled` = A39 ใน EXPECT + ค่าเริ่ม (แบบ A1.8a) · แถว A39 ใน `ledger/TRIPS-DEFAULTS.md` (นับ agency 38 → 39)

## 4. หนี้
- **tenantId อยู่ใน URL สื่อสาธารณะ** (`/t/<tenantId>/attachment/…` · ของเดิม A2.4 a) — API ส่งตามพอร์ทัล (E-13 ยกเว้นช่องนี้ตาม OQ280)
- **พอร์ทัลแสดงการจอง Liveaboard ของเอเจนซี่** (`agentBookingsOf` ไม่กรองชนิดสินค้า · ของเดิม) — ส่งต่อ L1.12 · API ซ่อนแล้ว
- เงื่อนไขแค็ตตาล็อกซ้ำสองที่ (agent-portal `portalCatalogOf` · api-keys `inCatalog`) → ย้ายเป็นตัวช่วยกลางเมื่อแตะ agent-portal ได้
- ลายเซ็น hold Liveaboard (ข้อ 2.4) → ถ้าบริการพอร์ทัลส่ง productType/ไม่แสดง Liveaboard (L1.12) ให้เลิกตัวกรองนี้
- เวลาตอบ 401 ต่างเหตุห่างกันระดับ 1 มิลลิวิ (V-21 ชั่วคราว) — คีย์ที่พบแถวทำคิวรีมากกว่าคีย์มั่ว
- ไม่มี OpenAPI/คู่มือ REST เอเจนซี่ (ใบไม่สั่ง)

## 5. สิ่งที่จอ `/agent/[shop]/developers` (รอบ b-จอ) ได้จากบริการ
- `portalApiKeys(token, { shopSlug })` → `{ ok, enabled, max: 5, keys: [{ id, name, last4, createdAt, expiresAt, lastUsedAt, revoked }] }` (ISO string · เรียงใหม่ก่อน) · บทบาทอื่น ⇒ `FORBIDDEN` · ประตูไม่ผ่าน ⇒ `NOT_FOUND`
- `portalCreateApiKey(token, { shopSlug, name, ttlDays?: 90|365, formKey })` → `{ ok, id, rawKey, name, last4, expiresAt, createdAt }` (raw ครั้งเดียว) · formKey ซ้ำ ⇒ `{ ok, id, name, last4, expiresAt, createdAt, replayed: true }` ไม่มี rawKey · ล้ม: `VALIDATION` (ชื่อ/อายุ/formKey) · `BAD_STATE` reason `KEY_LIMIT` · `FORBIDDEN` (บทบาท · หรือ reason `API_DISABLED` เมื่อสวิตช์ปิด) · `RATE_LIMITED`
- `portalRevokeApiKey(token, { shopSlug, id })` → `{ ok: true }` (ซ้ำ = ok · สวิตช์ปิดก็ได้) · ไม่ใช่ของบัญชี ⇒ `NOT_FOUND`
- จอซ่อนแท็บเมื่อ `enabled:false` หรือบทบาท SALES/ACCOUNTING (ตัวห่อคืน FORBIDDEN) · base URL `https://<host>/api/v1/agent/<shop>/` · curl: `curl -H "Authorization: Bearer shark_ag_…" https://<host>/api/v1/agent/<shop>/products`

## 6. รอบแก้ r1 (ผู้ตรวจโค้ดอิสระ · ผ่านมีเงื่อนไข)
| ข้อ | ทำ |
|---|---|
| 1 ถังแยก | ประตูนับถังของ API: ต่อคีย์ `agency:api:<keyId>` 60/นาที → ต่อบัญชี `agency:api:read:<t>:<acc>` 3,000/ชม. · products/availability/booking/media ประกอบจากตัวอ่านชั้นในของพอร์ทัล (`accountOf requestFirstOf productMetaOf quoteOf startTimeOf myBookingOf availRangeOk isoOfDb` — **export อย่างเดียว** ใน agent-portal.ts) + `agentAvailabilityInScope` + `agentMediaListOf` ⇒ ไม่แตะถังอ่านพอร์ทัล · ⚠️ **`/bookings` (รายการ) ยังผ่าน `portalBookingsOf` (มีถังอ่านพอร์ทัลในตัว)** — ไม่มีตัวอ่านชั้นในใน agent-portal.ts และ `trips.agentBookingsOf` อ้างได้เฉพาะ agent-portal.ts/agent-notify.ts (fitness F18.5) ⇒ **ต้องคำตัดสิน**: (ก) ยอมแยกตัวอ่านใน agent-portal.ts แบบย้ายโค้ดไม่เปลี่ยนตรรกะ (`portalBookingsPageOf` ที่ไม่มี readGate + `portalBookingsOf` = readGate + เรียกตัวนั้น) หรือ (ข) ORACLE-EDIT F18.5 ให้ api-keys.ts อ้าง `agentBookingsOf` · ข้อ R1-6 แดงเฉพาะ /bookings จนกว่าจะตัดสิน |
| 2 cursor ทึบ | AES-256-GCM (`sealAgentApiCursor`/`openAgentApiCursor` ใน tokens.ts · กุญแจ HMAC จาก SESSION_SECRET ป้าย `api-cursor` · ไม่เพิ่ม env) · AAD = ร้าน+บัญชี+จุดอ่าน · เสีย/ของบัญชีอื่น/ของจุดอ่านอื่น ⇒ 400 |
| 3 ถัง IP | 120/นาที ก่อน `shopBySlug` (หลังตรวจรูป Bearer ⇒ Bearer ผิดรูปยัง 0 คิวรี) · IP = `clientIpFromHeaders` ของหน้าจองสาธารณะ (ลำดับหัวเดียวกัน · รูปมาตรฐาน · loopback นับนอก production เท่านั้น) · คีย์ถัง = agentAuthHash ของ IP · ไม่มี IP: นอก production ข้าม · production ⇒ ถังร่วม `none` · นับทุกคำขอที่มี Bearer รูปถูก (ก่อนรู้ผล) |
| 4 HEAD/OPTIONS | HEAD 405 + Allow: GET · OPTIONS 204 + Allow: GET · ไม่รันประตู/ไม่กินถัง/ไม่แตะ lastUsedAt · ไม่มีหัว CORS |
| 5 รายใบ | `myBookingOf` (trips.agentBookingOf — ไม่โหลดรายการผู้เดินทาง) แทน portalBookingOf · ผลพลาดของบริการ/รหัสผิดรูป ⇒ 404 · 503 เฉพาะ throw จริง |
| 6 สวิตช์ | chain `TENANT → AGENT_TIER → AGENT` + หมายเหตุ "ห้ามแม่แบบใดตั้งค่าเริ่ม true" · แถว A39 ใน TRIPS-DEFAULTS · a1.1 EXPECT + parser R-1 รู้จัก TENANT (ORACLE-EDIT r1 — ผลตามข้อ 6) |
| 7 เติมหน้า | /bookings หน้าว่างหลังกรอง ⇒ ดึงหน้าถัดไป ≤ 5 รอบ · ครบแล้วยังว่าง ⇒ หน้าว่าง + nextCursor |
| 8 fitness | F-AG4 + `agency/api-keys` import ได้จาก agent-side เท่านั้น |
| 9ก P2002 | `agencyTx` ส่ง error เดิมต่อ (ไม่ห่อ · ลองใหม่เฉพาะ 40001/40P01) ⇒ ทาง P2002 ได้ผลเดิม — ข้อ I-11 ยิงพร้อมกัน 2 คำขอ formKey เดียว: ok ทั้งคู่ · rawKey 1 · แถว +1 |
| 9ข audit | `actorType: "SYSTEM"` + `actorId: memberId` + `after.actorKind: "AGENT"` = แบบเดียวกับ `portalSetLogoOf` (agency.agent.logo_set) และ `portalExportOf` ของโมดูล ⇒ ตรงแล้ว ไม่แก้ |

### หนี้เพิ่ม (r1)
- ADMIN เพิกถอนคีย์ที่ OWNER ออกได้ (ตั้งใจ — ผู้จัดการบัญชีเท่ากัน)
- `safeEqualStr` หลังค้นด้วยแฮช (ไม่มีผลด้านเวลา — ค้นด้วยดัชนี unique อยู่แล้ว · คงไว้เป็นเข็มขัดนิรภัย)
- ตัวอ่านรายใบของ trips (`agentBookingOf`) ยังมีคอลัมน์ย่อยชื่อผู้เดินทางคนแรก/โรงแรมใน SQL (ไม่ออกจากบริการ API) — ตัวอ่านที่ไม่แตะ TripPassenger เลยต้องแก้ trips
- ตัวอ่าน products/availability/media ของ API ลอกเนื้อจาก agent-portal (ประกอบจากตัวชั้นใน) ⇒ ตรรกะซ้ำสองที่ (นอกจากเงื่อนไขแค็ตตาล็อก) จนกว่าจะแยกตัวอ่านไร้ถังในพอร์ทัล
- ถัง IP นับคำขอที่สำเร็จด้วย (ก่อนรู้ผล) ⇒ IP เดียว ≤ 120/นาที รวมทุกคีย์
