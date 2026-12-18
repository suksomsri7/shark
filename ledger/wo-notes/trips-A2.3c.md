# A2.3 รอบ c — อีเมลแจ้งเอเจนซี่: ร้านยกเลิกรอบ · ร้านยกเลิกการจอง · ร้านไม่อนุมัติคำขอ (ผู้สร้าง · 11 ธ.ค. 2569)

ฐาน `wip/trips-a2.3c` @0d7143002 · ระดับเต็ม · ไม่มี migration · ไม่แตะ POS / ไฟล์ต้องห้ามของใบ (§4.5) · ใบ `A2.3-current.md` §4 + มติรอบ 3 + `A2.3c-rulings.md` (มติรอบ 4)

## ทำอะไร (ไฟล์ต่อหัวข้อ)
- **ใหม่ `src/lib/modules/agency/agent-notify.ts`**: `onAgencyNotifyEvent` (ไม่ throw ทุกกรณี) · `runAgentNotifyRetry({ tenantIds?, now?, deadline?, limit? })` · ไม่ import `agent-auth.ts` (F-AG2) · ข้อเท็จจริง trips ผ่าน facade (F18.5) · ตาราง global ผ่าน entry (F17.1)
  - ชนิดข่าว: offered (recipient AGENT ∧ agentAccountId ตรงการจอง) ⇒ DEP · cancelled: รอบ CANCELLED ∧ การจองยกเลิกพร้อม/หลังรอบ (`cancelledAt ≥ รอบ.cancelledAt − 1 นาที`) ⇒ DEP · มี audit `trips.booking.reject` ⇒ REQUEST_REJECTED · อื่น ⇒ BOOKING_CANCELLED · ลิงก์ขาย/ไม่ใช่เอเจนซี่ ⇒ จบเงียบ (ไม่มีแถว)
  - ผู้รับ: OWNER/ADMIN + ผู้ขาย (ไม่ใช่ ACCOUNTING) · ข่าวรอบ: OWNER/ADMIN ได้รหัสทั้งบัญชีในรอบ · ผู้ขายได้เฉพาะรหัสของตัวเอง (ไม่มี = ไม่ส่ง) · ผู้รับของข่าวรอบคิดจากการจองทั้งรอบของบัญชี (เหตุใดของรอบก็ได้ชุดเดียวกัน · คีย์กันซ้ำ)
  - ลำดับต่อผู้รับ: อ่านแถว → ถัง `agency:notify:<t>:<memberId>` 60/ชม. (เต็ม ⇒ ไม่ claim · สร้างแถว `HELD_RATE` ถ้ายังไม่มี · WARN) → claim (INSERT `SENDING` / CAS `updateMany where id+status+at`) → ไม่มีผู้ให้บริการ (`emailEnabled` false) ⇒ `SKIPPED_NO_PROVIDER` + WARN → `sendEmailRich` → `SENT` | `FAILED`(+WARN)
  - นับครั้งที่ลอง **ในสถานะ** (ไม่มีคอลัมน์นับ · ไม่มี migration): ครั้งที่ 1 = `SENDING`/`FAILED` · ครั้งที่ k ≥ 2 = `SENDING_k`/`FAILED_k` · ครั้งที่ 5 ยังล้ม ⇒ `STUCK` (จบ) + logOps ERROR "อีเมลแจ้งเอเจนซี่ตกค้าง…" · SENDING ค้าง = นับว่าลองแล้ว · `HELD_RATE` ค้าง > 24 ชม. ⇒ `STUCK` + ERROR · ผู้รับ/การจองไม่เข้าเงื่อนไขตอนส่งซ้ำ ⇒ `SKIPPED_GONE` (จบ)
  - เวลา: claim/ค้าง (> 2 นาที) ใช้นาฬิกาจริง · ช่วงห่างของแถวล้ม (≥ 30 นาที) เทียบ `now` ของผู้เรียก — ตัวส่งซ้ำพร้อมกันหลายตัวด้วย `now` ล่วงหน้าไม่ยึดแถวที่อีกตัวเพิ่ง claim (M-12)
  - เนื้อหา: ฉบับเดียว th → en (หัวเรื่อง "ป้ายไทย · ป้ายอังกฤษ — ร้าน · วันที่" · text · html) · ข้อความนำ = แม่แบบ `agency.msg.*` ชั้นร้าน + รายละเอียดที่เติมเสมอ (ทริป · วันเดินทาง d/m/ปปปป · รหัส ≤ 50 + "และอีก N" · ลิงก์ `APP_URL/agent/<slug>/bookings[/<รหัส>]` · "ติดต่อร้านโดยตรง" + เบอร์ `trips.public.shopContact`) · to ผู้เดียว · ไม่มี cc/bcc/Reply-To · `fromName` = ชื่อร้าน (ตัดอักขระหัว From) · ที่อยู่ = `EMAIL_FROM`
- **`src/lib/modules/agency/entry.ts`** (ต่อท้าย): `agentMemberEmailsOf` (สมาชิก active · บัญชี ACTIVE ของร้านนี้ · ผู้ใช้ ACTIVE · ล็อกอิน EMAIL verifiedAt · 1 แถว/สมาชิก) · `agentNotifyPendingOf` (แถวลองใหม่ได้ข้ามร้าน · tenantIds ว่าง = ร้านที่มีบัญชีเอเจนซี่)
- **`src/lib/modules/trips/agency-portal-read.ts`** (ต่อท้าย) + `trips/index.ts` (ต่อท้าย): `agentNotifyFactsOf` คิวรีเดียว (ด้วย bookingId หรือ departureId+agentAccountId) — ไม่มีข้อมูลผู้จอง/ผู้เดินทาง/เงิน
- **`src/lib/modules/agency/index.ts`** (ต่อท้าย): ส่งออก `onAgencyNotifyEvent runAgentNotifyRetry AGENT_NOTIFY_TEMPLATES AGENT_NOTIFY_MAX_TRIES`
- **`src/lib/core/settings/defs/agency.ts`** (เพิ่มอย่างเดียว): `agency.msg.departureCancelled|bookingCancelled|requestRejected` type template · chain UNIT · `templateVars` {codes trip date shop link} · th + en · ป้ายกลุ่ม `msg`
- **`src/lib/outbox-consumers.ts`**: 2 บรรทัด `withAutomation(compose(async () => {}, … onAgencyNotifyEvent(evt)))` (กฎอัตโนมัติ/เว็บฮุคเดิมไม่เปลี่ยน)
- **`src/app/api/cron/hourly/route.ts`**: บล็อกเดียวต่อจาก TRIPS T1.10d (try/catch + WARN · งบ 20 วิ) + ช่องนับ `agencyNotifyResent` ในผล
- **`scripts/fitness.mts`**: F18.5 + `agentNotifyFactsOf` · ผู้เรียก `agency/agent-notify.ts`

## ผลตรวจ
- `qc-trips-a2.3c` 43/45 สองรอบ (แดง R-3 · S-6 — ข้อสอบผิด ดูข้างล่าง) · `qc-trips-t1.8` 108/108 · `qc-trips-a2.2a` 89/89 · `qc-trips-a1.1` 122/125 (R-2 F-1 F-2 — นับจำนวนคีย์ agency ดูข้างล่าง) · `pnpm fitness` 73/73 · typecheck rc 0

## คำอ้างว่าข้อสอบผิด
1. **a2.3c R-3 · S-6 — รหัสการจองชนกันข้ามร้าน**: รหัส = `<prefix>-<ปปดด เดินทาง>-<ลำดับ>` ลำดับต่อร้าน (`trips/numbering.ts:27,:45–:49` · `nextSeqInTx({tenantId, series: prefix, period})`) ⇒ b1 (การจองแรกของร้าน B · มี.ค. 2570) = c1 (การจองแรกของร้าน A) ทุกไบต์ · R-3 `DX_MAILS.filter(x => x.all.includes(BC.b1))` จึงนับฉบับร้าน A ของ KA own/adm ที่มี c1 = 2 (ไม่ใช่การรั่วข้ามร้าน: ส่วนอื่นของ R-3 ผ่าน — ผู้รับ/ชื่อร้าน/ลิงก์/แถว log ร้าน B ถูก) · S-6 `thTitleOf/enTitleOf` เลือกชื่อทริปร้าน B ให้ฉบับร้าน A ที่มี c1 (seq 3, 4 = DX ของ KA own/adm) ⇒ indexOf −1 · ทางแก้ของข้อสอบ: ใช้ตัวแบ่งเขตรหัส (เช่น ลิงก์ `/bookings/<รหัส>`/คีย์ log) หรือให้ร้าน B ใช้ prefix ต่าง
2. **a1.1 R-2 F-1 F-2 — นับคีย์ agency**: ใบ §4.5 + SN-4 บังคับเพิ่ม `agency.msg.*` 3 ตัว (ชั้น UNIT · หน่วย TRIPS/TICKET ตาม `row()` เดิม) ⇒ R-2 "เกิน 3" · F-1 รายการคีย์ฟอร์มชั้นร้าน +3 · F-2 TICKET 31→34 · ต้อง ORACLE-EDIT ของ a1.1 (แบบ A38 `f420432a9`) — ใบ §4.7/MINOR 14 คาดไว้แล้ว ("ชุดทะเบียนค่าตั้งที่นับจำนวนนิยาม · ผู้คุมระบุตอนเปิดด่าน")

## จุดเบี่ยงจากใบ/มติ
1. ตัวอ่านข้ามร้านตัวที่สอง `agentNotifyPendingOf` อยู่ใน `entry.ts` (ไฟล์เดียวของ agency ที่ใช้ prisma ดิบ · ไม่เพิ่มตัวนับ F5) — ใบอนุญาตแค่ `agentMemberEmailsOf` ในไฟล์นี้ · อ่านอย่างเดียว
2. สถานะเพิ่มนอกใบ: `SENDING_k` `FAILED_k` (k = 2..5) `HELD_RATE` `STUCK` `SKIPPED_GONE` — เพื่อนับ "ไม่เกิน 5 ครั้ง" โดยไม่มี migration · ครั้งแรกยังเป็น `SENDING`/`FAILED` ตามสัญญา SN-3
3. ข่าวรอบ: การจองที่ร้านยกเลิก **ก่อน** ยกเลิกรอบ ได้ข่าวชนิดของตัวเอง ไม่นับเป็นข่าวรอบ (ใบเขียน "รอบปัจจุบัน CANCELLED ⇒ DEP")
4. ไม่ใช้ Idempotency-Key ของผู้ให้บริการ (คีย์ต่อครั้งที่ลองช่วยไม่ได้ · คีย์ต่อแถวอาจทำให้ผู้ให้บริการคืนผลล้มเดิม) ⇒ ตายหลังส่งก่อนบันทึก = ส่งซ้ำได้ ≤ 1 ตามใบ

## หนี้ / ข้อจำกัด
- `agentNotifyPendingOf` สแกน `ServiceMessageLog` ด้วย tenantId (ดัชนี unique นำหน้า tenantId) + `dedupeKey LIKE 'agency:%'` + สถานะ — ไม่มีดัชนี (domain, status) (ต้อง migration)
- audit reject ค้นด้วย tenantId + createdAt ≥ เวลาสร้างการจอง + targetId (แบบ booking.ts:1521 · ไม่มีดัชนี targetId)
- รหัสในข่าวรอบ ≤ 50 ต่อฉบับ (+ "และอีก N") · อ่าน ณ ตอนส่ง
- เทสชุดอื่นที่ระบายคิวจริงกับฟิกซ์เจอร์เอเจนซี่ที่มีล็อกอิน EMAIL จะเรียกตัวส่งจริงถ้าฐาน QC มีกุญแจผู้ให้บริการ — ตรวจแล้ววันนี้ไม่มีชุด TRIPS ใดเรียก drainOutbox/consumers ของสองเหตุนี้นอก a2.3c
- ไฟล์ร่วมกับรอบ a: `agency-portal-read.ts` `trips/index.ts` (ต่อท้ายไฟล์) · `fitness.mts` F18.5 บรรทัดเดียวกับที่รอบ a เพิ่ม `agentQuotaOf` ⇒ ชนตอนรวม (แก้มือ: รวมสองชื่อ)

## รอบแก้ r1 (18 ธ.ค. 2569 · ผลตรวจ `reviews/A2.3c-code-review.md` M1 + หนี้ 1 + หนี้ 5)
ไม่มี migration · ไม่แตะ `prisma/**` `core/email.ts` `core/outbox.ts` POS `notify-customer.ts` `trips/notify.ts` `.env*` · `entry.ts` ไม่ต้องแก้ (`agentNotifyPendingOf` กรอง `dedupeKey LIKE 'agency:%'` + domain agency + channel EMAIL + FAILED* ⇒ คืนแถวพักอยู่แล้ว · ข้อสอบ M-13 ยืนยัน)
- **M1 (`agent-notify.ts`)**: เส้นทางเดียว `runEvent` (facts → ชนิด → ผู้รับ → ค่าตั้ง → ส่งต่อผู้รับ) โยนเมื่อไม่ผ่าน รวมกรณีผู้รับบางรายโยน (แถวของผู้รายนั้นอาจไม่มี) · `onAgencyNotifyEvent` catch นอก: WARN + `parkEvent` เมื่อรู้ bookingId — แถว `agency:evt:<bookingId>:<OFFERED|CANCELLED>` สถานะ `FAILED` · messageKey `agency.notify.event` · unitId = `evt.unitId` → `payload.unitId` → `f.unitId` ถ้าอ่าน facts ได้แล้ว · ชน P2002 = เงียบ · เขียนไม่ได้ (หรือไม่รู้ unitId) ⇒ `logOps ERROR` "อีเมลแจ้งเอเจนซี่ตกค้าง — ล้มก่อนส่งครบผู้รับ และพักเหตุไว้ส่งซ้ำไม่ได้"
  - ตัวส่งซ้ำ: `KEY_EVT` ก่อน `KEY_DEP/KEY_BK` → `retryParked`: นับครั้งในสถานะแบบเดียวกับแถวผู้รับ (ครั้งแรก = FAILED ตอนพัก) · CAS (status+at) เป็น `SENDING_k` → `runEvent` ชนิดเหตุเดิม → `SENT` | `FAILED_k` + WARN | ครั้งที่ 5 ⇒ `STUCK` + ERROR "ตกค้าง" · `SENDING_5` ค้าง ⇒ STUCK + ERROR · ผลส่งของผู้รับนับเข้าผลรวม
  - offered ที่พักไว้: ไม่มี payload ⇒ ใช้ `{ recipient: AGENT, agentAccountId: ของการจอง }` (เหตุผ่านด่าน recipient AGENT แล้วก่อนพัก)
  - `checkRateLimitDb` โยน ⇒ ถือว่าถังเต็ม ⇒ แถว `HELD_RATE` (ถ้ายังไม่มี) + WARN "ตรวจถังส่งไม่ได้ ถือว่าเต็ม"
- **หนี้ 1 (`agency-portal-read.ts` `agentNotifyFactsOf`)**: `cancelledAt >= d.cancelledAt` ตรง ๆ ทั้ง `withDeparture` และ `depBookings` · ยืนยันนาฬิกาเดียวกัน: `cancel-departure.ts` `iso = now.toISOString()` → UPDATE รอบ `${iso}::timestamp` · การจอง HOLD/PENDING ในธุรกรรมเดียวกัน `transitionBookingInTx(tx, staffCtx(g, userId, now))` → `parseCtx` `clock.iso = now.toISOString()` → `casStatus(..., c.clock.iso)` `${nowIso}::timestamp` (สตริงเดียวกัน) · `departures.ts cancelDeparture` ยกเลิกได้เฉพาะรอบที่ไม่มีการจอง
- **หนี้ 5**: `sendEmailRich(..., { fetch: timedFetchOf(deps) })` — `AbortSignal.timeout(60 วิ)` (< `STALE_CLAIM_MS` 2 นาที) · ฐาน = `deps.fetch ?? globalThis.fetch` ณ ตอนส่ง · หมดเวลา ⇒ fetch โยน ⇒ `TRANSPORT_ERROR` ⇒ `FAILED` ลองใหม่ได้
- ช่องฉีด `AgentNotifyDeps` (อาร์กิวเมนต์ที่ 2 ของ `onAgencyNotifyEvent` · `opts.deps` ของ `runAgentNotifyRetry`): `factsOf membersOf rateLimit park fetch sendTimeoutMs(≤ 60 วิ)` — ไม่ส่ง = ของจริง (outbox/cron ไม่ส่ง)

### ข้อสอบ (`qc-trips-a2.3c.mts` · ผู้คุมสั่งให้เพิ่ม)
M-13 สมาชิกล้ม 1 ครั้ง ⇒ แถวพัก → ส่งซ้ำได้คนละ 1 · แถวพัก SENT · ไม่มีฉบับเพิ่ม · `agentNotifyPendingOf` คืนแถวพัก · M-14 facts ล้ม 1 ครั้ง · M-15 เพดาน 5 ครั้ง ⇒ STUCK + ERROR แล้วหยุด · M-16 ถังล้ม ⇒ HELD_RATE · M-17 พักไม่ได้ ⇒ ERROR "ตกค้าง" · M-18 ผู้ให้บริการค้าง (timeout 300 ms) ⇒ FAILED แล้วส่งซ้ำได้ · **Z-1 เปลี่ยนคำตอบ**: z1 (ยกเลิก 30 วิก่อนรอบ) ได้ "ร้านยกเลิกการจอง" ของตัวเอง ไม่อยู่ในฉบับรอบ (เดิมคาดว่าอยู่ในฉบับรอบ — ขึ้นกับช่วงเผื่อ 1 นาทีที่ถูกเอาออก) · ตัวจำลองเพิ่มโหมด `hang` (รอสัญญาณยกเลิกของผู้เรียก)

ผล: 53/53 (47 เดิม + 6 ใหม่) · พิสูจน์กัด (ถอนการแก้ชั่วคราว แล้วคืนไฟล์ด้วย `git checkout`): ไม่พัก ⇒ M-13 M-14 M-15 M-17 แดง (49/53) · ถังโยนต่อ + ไม่มี timeout + ไม่มี STUCK ของแถวพัก ⇒ M-16 M-18 M-15 แดง (50/53) · คืนช่วงเผื่อ 1 นาที ⇒ Z-1 แดง (52/53)

### จุดเบี่ยง / หนี้ที่เหลือ
1. "เส้นทางไม่ผ่าน" รวมกรณีผู้รับบางรายโยนด้วย (ไม่ใช่แค่ล้มก่อนรู้ผู้รับ) — ช่องเดียวกับ M1 (ผู้รับที่โยนก่อนมีแถว = หายถาวร) · ผู้รับที่ส่งแล้วกันซ้ำด้วยคีย์ต่อผู้รับ
2. ช่องฉีด `park` มีไว้ให้ข้อสอบจำลอง "เขียนแถวพักไม่ได้" (ไม่มีทางทำให้ฐานล้มเฉพาะคำสั่งนี้จากข้อสอบ) · ทางจริงไม่ส่ง
3. แถวพักที่มีอยู่แล้ว (ชน P2002) ไม่ถูกตั้งใหม่ แม้เป็น SENT/STUCK — ตามคำสั่ง "เงียบเมื่อชน P2002"
4. ค่า 60 วิเป็นค่าเริ่มที่ข้อสอบไม่วัดตรง (ข้อสอบฉีด 300 ms เพื่อพิสูจน์การต่อสาย)
