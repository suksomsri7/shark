# wo-notes · TRIPS A1.4a2 — ผู้เขียนข้อสอบอิสระ รอบ 0 (3 ธ.ค. 2569 · เลน l4 · `wip/trips-a1.4`)

ไฟล์ของรอบนี้: `scripts/qc-trips-a1.4a2.mts` (ข้อสอบ a2 · พายุอยู่ในชุด กลุ่ม ST) · `scripts/trips-lane-a14.mts` (ขยายสำหรับ a2 + ตัวควบคุม a2)
ฐานขอบเขต a2: a1 รวมเข้า `session/trips` แล้ว (073e74387 · second parent = 2178d3e1c = HEAD ของเลน) ⇒ `merge-base(HEAD, session/trips)` = สถานะหลัง a1 ⇒ ความต่างที่วัด = งาน a2 เท่านั้น (ถ้าผู้สร้างรวม session/trips เข้าเลนอีก ฐานเลื่อนตาม — ยังถูกต้อง)

## ตัวช่วยเลน (`trips-lane-a14.mts`) — สิ่งที่เปลี่ยน
- `A14A2_FILES` ตาราง a2: quota +260/−20 · capacity.ts + «trips/agent-hold.ts» (กลุ่มงบเดียว) +180/−30 · capacity-core +32/−4 · jobs +24/−6 · capacity-service +70/−6 · trips/index +16/−4 · requests.ts +260 · agent-sell.ts +320 · agency/index +21/−2 · agent-side +8 · minute-jobs +10/−2 · permissions +2/−1 · outbox-consumers +4/−1 · automation/labels +4/−1 · webhooks/labels +5/−1
  - แถว "a1/a2" = งบแถว − ที่ a1 ใช้จริง (numstat `6d515c241..2178d3e1c`) · งบลบทั้งหมด = ค่าชั่วคราวของผู้เขียนข้อสอบ (ใบให้แต่งบเพิ่ม)
- `a14a2FileOk(path, add, del)` (บริสุทธิ์): ในตาราง a2 ⇒ งบ a2 · ไฟล์ของ a1 อย่างเดียว (departures · desk · allotment* · entry · rates · migration/prisma) ⇒ ต้องความต่าง 0 · นอกตาราง ⇒ false
- `rawLane` ใช้กติกา a2 (a1 อยู่ในฐานแล้ว) · `fromA14Lane` = `a14ControlOk && a14a2ControlOk && rawLane`
- `a14ControlOk` (a1): เปลี่ยนตัวควบคุม "นอกตาราง" จาก `capacity-service.ts` (อยู่ในตาราง a2 แล้ว) เป็น `state.ts` (ห้ามแตะทุกรอบ) — อย่างอื่นคงเดิม · `a14a2ControlOk`: ขอบงบ a2 พอดี ⇒ true · เกิน 1 ⇒ false · ไฟล์ a1 อย่างเดียวที่เปลี่ยน/ไฟล์ห้ามแตะ/จอ ⇒ false
- `A14_ORACLE` เติม `scripts/qc-trips-a1.4a2.mts` · ตรวจด้วยมือก่อนรันชุด: `a14ControlOk = a14a2ControlOk = true` · quota/desk/requests ⇒ true (ความต่าง 0) · booking ⇒ false

## ทางเลือกชั่วคราวของรูป input/ผล (ใบไม่ระบุ — ผู้คุมตัดสิน · รัดตามรูปจริงหลัง r1 ห้ามผ่อนความหมาย)
1. `agentHoldInTx(tx, ctx AGENT, {departureId, qty, idempotencyKey, policy}, policies?)` — ใบไม่บอกว่า trips ได้ `DeparturePolicy` (T6/ระยะ) จากไหนในทางเอเจนซี่ · ข้อสอบโหลด `loadCapacityPolicies` (STAFF) ก่อน tx แล้วส่งเป็นอาร์กิวเมนต์ที่ 5 (แคชของกระบวนการเป็นตัวสำรอง)
2. ผล `agentHoldInTx` = `{ok:true, value:{holdId, purpose, qtyAllot, qtyPublic, allotmentId, requestId, expiresAt, agentLeft, duplicated}}` (ตาม §5.3) · ตรวจ "มีคีย์ครบ" (ยังไม่ตรึงชุดคีย์แบบ H6)
3. `decideAgentRequestInTx(tx, ctx STAFF, {requestId, decision, note?, holdMinutes})` ⇒ ยอม `{ok:true, value:{settled, fail?, replayed}}` หรือคืนตรง `{settled, fail?, replayed}` (§5.3 "ไม่ throw · commit แล้วคืน fail") · `decidedById` = `ctx.actor.userId`
4. `agentReleaseInTx` ผล = `ReleaseValue` (`{holdId, status, duplicated}`) + `requestId` เมื่อ hold มีคำขอ
5. `extendAgentHoldInTx(tx, ctx, {holdId, holdMinutes})` ⇒ `{expiresAt}` · ctx AGENT ⇒ `FORBIDDEN reason EXTEND_STAFF_ONLY`
6. `agentSlotsOf(ctx, input)` — ใบไม่บอก ctx · ข้อสอบส่ง ctx SYSTEM ของหน่วย (`job: "agency.availability"`) · ผลเป็น array ตรง (แบบ H3) · คีย์ `{slotId, localDate, startsAt, publicLeft, allotLeft, releaseAt (ISO|null), saleBlock (null = ขายได้)}` · ค่าของ `saleBlock` ยังไม่ตรึง (ตรวจแค่ว่าง/ไม่ว่าง) · รอบ CANCELLED: ยอมไม่อยู่ในผลหรือ saleBlock ไม่ว่าง
7. `runRequestsReconcile(now, {tenantIds?})` (แบบ `runExpireHolds`) · ผลไม่ตรึงรูป (ตรวจผลในฐาน)
8. **ทางเข้าเอเจนซี่ §5.5**: actor = `{ agentUserId }` (ชนิด `AgentActor` เดิมของ agent-side) · บัญชีของเอเจนซี่หาได้จาก `AgentAccountMember` (active) ของผู้ใช้ที่ `AgentAccount.tenantId` = ร้านของรอบ/สินค้า/hold/คำขอ · บทบาทจาก `AgentAccountMember.role` · `opts = {now}` · ช่องทาง = `AGENT_PORTAL` (ใบไม่บอกว่าช่องทางมาจากไหน — ข้อสอบทดสอบช่องทางที่ชั้น trips เท่านั้น)
9. ผล `placeAgentHold` = `{ok:true, holdId, status: "HELD"|"REQUESTED", requestId?, expiresAt, qtyAllot, qtyPublic}` (แบน · แบบบริการ agency อื่น) · ซ้ำ ⇒ holdId เดิม (ไม่มีช่อง duplicated ในใบ)
10. รายการ (`listMyHolds` · `agentAvailability` · `listAgentRequests`) อยู่ใต้ `items` (ยอม `value`) แบบ H6 ของ a1
11. AgencyFail ของทางเอเจนซี่ (H5): รหัส trips ที่ไม่อยู่ใน `AGENCY_ERROR_CODES` อยู่ที่ `reason` — `AGENT_SUSPENDED` `SOLD_OUT` `INSUFFICIENT_ALLOTMENT` `HOLD_GONE` `REQUEST_NOT_PENDING` · หยุดขาย ⇒ ยอม `AGENT_STOP_SELL` หรือ `SLOT_CLOSED` (ตัวแปลง `agencyFailOfTrips` วันนี้ทิ้ง `details.reason` ของรหัสที่ไม่ใช่ STATE_CONFLICT ⇒ ได้ `SLOT_CLOSED`) · เพดาน ⇒ ยอม `HOLD_LIMIT` หรือ `AGENT_SEATS_CAP` · rate limit ⇒ `RATE_LIMITED` (มีในรายการ · ตัวแปลง trips แปลงเป็น BUSY แต่ rate limit นี้เป็นของ agency เอง)

## จุดที่ใบ/มติกำกวม · ขัดโค้ด · ทดสอบตามที่เขียนไม่ได้ (ผู้คุมตัดสิน — ข้อสอบใช้ทางเลือกในวงเล็บ)
1. **งบ jobs.ts**: แถว "a1/a2 +130" (+10 มติ §12) แต่ a1 ใช้ไป 116 ⇒ a2 เหลือ 24 — `runRequestsReconcile` (§1.4 ทีละแถว · ชุดข้าม/รายงาน) น่าจะเกิน · (ข้อสอบใช้ 24 · ผู้คุมเพิ่มงบหรือให้ตัวต่อแถวอยู่ `quota.ts`)
2. **งบ capacity.ts**: §5.2 "+180 (รวมเกิน ~1,800 ⇒ แยก «trips/agent-hold.ts»)" — ข้อสอบรวม capacity.ts + agent-hold.ts เป็นกลุ่มงบเดียว +180 · ไฟล์ใหม่ `agent-hold.ts` ห้ามมี `UPDATE "TripDeparture"` (t0.4 S-6 สแกนทุกไฟล์ใน modules/trips) และ INSERT/UPDATE `AgentRequest`/`AgentAllotment` ต้องอยู่ `quota.ts` (§5.1 · fitness)
3. **allotment.ts / allotment-core.ts ในรอบ a2**: §5.2 ให้เฉพาะ a1 ⇒ ข้อสอบนับเป็นห้ามแตะ (S-3) · ตัวโหลด `AgentSellPolicy` (รวมแม่แบบ + ค่าตั้ง) ต้องอยู่ `agent-sell.ts`/`requests.ts` (เรียก `sellPolicyOf` ที่มีแล้ว) · ถ้าผู้คุมให้แตะ allotment.ts ⇒ เพิ่มแถวในตาราง a2
4. **ช่องทางของทางเข้าเอเจนซี่** (§5.5 input ไม่มี channel · `parseAgentCtx` ต้องมีช่องทาง) — (AGENT_PORTAL)
5. **ผู้กระทำของ §5.5** "actor จาก platform/agent-auth.ts" แต่ `agent-auth.ts` อยู่ในรายการห้ามแตะ §5.2 และ a1.2 S-12 บังคับว่า agent-side import ได้จาก agent-auth.ts เท่านั้น ⇒ ไม่มีใครใน `src/` เรียก `placeAgentHold` ได้ในรอบนี้ (พอร์ทัล = A2.x) · ข้อสอบเรียกตรงจาก agent-side ด้วย `{agentUserId}` · `agentScope` (มี memberId) ก็เป็นทางเลือก — ผู้คุมเลือก
6. **ระงับ ∥ คีย์กันซ้ำ**: §1.5 "ตรวจคีย์ซ้ำก่อนประเมินนโยบาย" แต่ลำดับล็อก §4.1 วาง 0′ (บัญชี) ก่อนทุกอย่าง — ซ้ำหลังบัญชีถูกระงับได้ผลเดิมหรือ AGENT_SUSPENDED? (ข้อสอบไม่ตรึง · I-3 ตรึงเฉพาะ เต็ม/เพดาน/เลยปิดรับ ⇒ duplicated) · หยุดขายก็เช่นกัน (ไม่ตรึง)
7. **อนุมัติ hold ที่ ACTIVE แต่เลยเวลา (ยังไม่กวาด)**: §1.4 บอกสาขา EXPIRED/RELEASED เท่านั้น · (Q-6 ตรึงแค่ "ไม่อนุมัติ · มี fail · purpose ไม่เปลี่ยน")
8. **event ของการถอน/ปล่อยคำขอ (CANCELLED)**: §5.8 มี created/decided/expired · ถอน ⇒ (ยอมไม่มี event หรือ decided {status CANCELLED} · EV-2 จด INFO)
9. **`agentAvailability` ของบัญชีที่ถูกระงับ**: §1.8 "agentLeft = 0" vs ทางเข้าอาจปฏิเสธทั้งคำขอ · (G-14 ยอมทั้ง ok ที่ agentLeft 0 ทุกแถว หรือ AgencyFail)
10. **staff `extendHold` บน hold เอเจนซี่ในรอบ a2**: §7.3 ข้อ 10 "ได้ (ใช้ระยะของเอเจนซี่)" แต่ `extendHold` ของ trips ไม่รู้ `AgentSellPolicy` · ทางร้าน = `extendAgentHold` (§5.6) · (ข้อสอบทดสอบ `extendAgentHoldInTx`/`extendAgentHold` · ไม่ตรึงผลของ `extendHold` เดิม — a1 ST-18 ยอม STATE_CONFLICT อยู่แล้ว)
11. **ขอ (requestFirst) จากโควตา**: ใบไม่ห้าม · Q-13 ตรึงว่าคำขอใช้โควตาก่อนเหมือนถือปกติ และปฏิเสธก่อนวันคืน ⇒ ที่นั่งกลับ reserved
12. **ปิดรับของคำขอที่อนุมัติ** "เลยปิดรับของช่องทางของ hold" — ข้อสอบใช้ช่องทาง AGENT_PORTAL ของ hold (T6 วันก่อน 18:00) · COUNTER ยังเปิดอยู่ ⇒ DEPARTURE_CLOSED (Q-8)
13. **audit ของทางเอเจนซี่**: ใบให้ "SYSTEM actorId = AgentAccountMember.id" แต่ไม่ให้ชื่อ action · `audit()` ของ trips ใช้ ctx.actor (AGENT ไม่มี userId) · (G-1 ตรึงแค่ ≥ 1 แถว actorType SYSTEM ที่ actorId = memberId และไม่มีข้อมูลบุคคล)
14. **agency ต้องรู้ policy ต่อ (เอเจนซี่ × สินค้า)** — ตัวเลือก (optionId) ของแม่แบบ: แม่แบบผูกตัวเลือกได้ แต่ policy ระบุแค่สินค้า · (ข้อสอบใช้แม่แบบ optionId null)
15. **I8 ตรวจได้เฉพาะ ณ INSERT** — ข้อสอบตรวจด้วยผลลัพธ์ (L-1 L-3 EX-6) และตัวสุ่มอ่านใน ST-3 (Σ ณ now เดียวกันของทุกคำขอ ≤ 20)
16. **rate limit กับ `now` ของข้อสอบ**: `checkRateLimitDb(key, …, now?)` — agency อาจส่งนาฬิกาจริงหรือ opts.now · ข้อสอบตั้งถัง `windowStart = max(Date.now(), NOW)` ให้ใช้ได้ทั้งสองแบบ · ล้างถังของร้านข้อสอบก่อนทุกข้อ (ไม่ให้ข้อหนึ่งกินโควตา 120/ชม. ของอีกข้อ)
17. **F5 (fitness)**: ไฟล์ใหม่ `requests.ts` `agent-sell.ts` ห้าม import raw `prisma` (ต้อง tenantDb · ไม่งั้น F5 54 → 55 แดง · §7.1 "F5 คง 54") · งาน `runRequestsReconcile` ข้ามร้านอยู่ `trips/jobs.ts` (ไฟล์ที่นับแล้ว)
18. ข้อขอบเขตตรวจรูปโค้ด S-5 ตรึงรูป `AGENT: ["AGENT_HOLD", "AGENT_REQUEST"]` ใน PURPOSES_BY_ACTOR (§5.2 แถว capacity.ts a2) — ถ้าผู้สร้างเขียนต่างรูปแต่ความหมายเดียวกัน ผู้เขียนข้อสอบปรับรูปตามมติ (ห้ามผ่อนความหมาย)

## เขียวก่อนมีงาน (รันรอบ 0) — เหตุผล
(ดูตัวเลขจริงท้ายไฟล์)
- PC-1…PC-8: ตัวควบคุม (ฐาน · สูตร §4.4 · ตัวตรวจ I9a/I12/I7r/agentSeats จับค่าผิด · 40P01 มองเห็นได้ · ตัวช่วยเลน a1+a2 · ของเดิมที่ a2 พึ่ง · ค่าตั้งร้านดำน้ำตรง §4.4 · ด่านต่อข้อจับ I9b)
- S-1 S-3: ยังไม่มีไฟล์ของผู้สร้าง ⇒ ว่างโดยนิยาม (PC-5 พิสูจน์ว่าตัวช่วยปฏิเสธไฟล์นอกตาราง/เกินงบ/ไฟล์ a1 ที่เปลี่ยนจริง) · S-2 ความสอดคล้องของตัวช่วยเอง · S-4 (เจ้าของคำสั่ง §5.1) S-7 (ด่าน AGENT เดิม) S-11 (สี่ตัวห่อไม่ส่งออก · REASON_TH ของ a1) = กติกาที่ a1 ทำแล้วและ a2 ต้องคงไว้
- M-1: migration ของ a1 (คำขอหนึ่งใบต่อ hold) ที่ a2 พึ่ง — มีอยู่แล้ว ต้องคง
- K-1…K-4: ด่านที่ต้องคงปิดจน A1.5 (แปลงที่ส่งออก · reserveInTx · ทางเข้าเดิมของ AGENT · เงิน/สถานะ/ราคา/ย้ายรอบ) — เขียววันนี้ถูกต้องและต้องเขียวต่อหลัง a2

## ORACLE-EDIT ที่คาดเมื่อ a2 ลง (ยังไม่แก้ · ไฟล์:บรรทัดจริง ณ 2178d3e1c)
| # | ชุด · ข้อ | ไฟล์:บรรทัด | เหตุ | แก้ที่วางแผน |
|---|---|---|---|---|
| 1 | a1.4a1 S-1 | `scripts/qc-trips-a1.4a1.mts:346–352` | วัดความต่างเทียบ merge-base ด้วยตาราง a1 (`A14_FILES`) — ไฟล์ใหม่ของ a2 (requests · agent-sell · capacity-service) อยู่นอกตาราง a1 ⇒ แดงแน่ | ใช้ `A14A2_FILES` + `a14a2FileOk` (หรือข้าม `fromA14Lane`) — ตาราง a1 ไม่มีความหมายหลังรวม a1 |
| 2 | w1.2b S-5 | `scripts/qc-trips-w1.2b.mts:1276` | ตัดบรรทัด log/audit/outbox เฉพาะไฟล์ใน `A14_FILES` (a1) — requests.ts/agent-sell.ts (audit) ไม่ถูกตัด ⇒ แดง | วนทั้ง `A14_FILES` และ `A14A2_FILES` |
| 3 | a1.4a1 S-6 | `scripts/qc-trips-a1.4a1.mts:382–395` | ทุก `UPDATE "AgentAllotment"` ใน quota.ts ต้องมี tenantId/เงื่อนไข/RETURNING/expectRows — คำสั่งใหม่ของ a2 (2b ถือจากโควตา) ต้องผ่านด้วย | ไม่ต้องแก้ถ้าผู้สร้างทำตาม §4.2 (เสี่ยงแดงถ้าไม่) |
| 4 | a1.4a1 S-8 · K-3 | `:403–413` · `:657–661` | ตรึงด่าน `parseCtx` AGENT ⇒ FORBIDDEN (ข้อความตรงตัว) — a2 ต้องไม่แก้ parseCtx (ใช้ parseAgentCtx แยก) | ไม่ต้องแก้ ถ้าผู้สร้างไม่แตะ parseCtx |
| 5 | a1.4a1 ST-18 | `:1585–1596` | staff `extendHold` บน hold เอเจนซี่: ถ้า a2 ทำให้ extend เดิมใช้ได้ ⇒ ok (ยอมอยู่แล้ว) | ไม่ต้องแก้ (ข้อกำกวม 10) |
| 6 | t0.4 S-6 | `scripts/qc-trips-t0.4.mts:387–` | สแกนไฟล์ทั้ง modules/trips หา `UPDATE "TripDeparture"`/ORM ตัวนับ — agent-hold.ts ใหม่ต้องไม่มี | ไม่ต้องแก้ถ้าทำตาม §4.2 |
| 7 | a1.3 S-7 · a1.2 S-12 | `qc-trips-a1.3.mts:990–996` · `qc-trips-a1.2.mts:544–552` | agent-side.ts เปลี่ยน (+8) — a1.3 S-7 ผ่าน `fromA14Lane` (ตาราง a2 มี agent-side +8) · a1.2 S-12 ตรวจผู้ import agent-side = agent-auth เท่านั้น — agent-sell.ts ต้องไม่ import agent-side | ไม่ต้องแก้ถ้าในงบ/ไม่ import กลับ |
| 8 | fitness F5 | `scripts/fitness.mts:239` (BASELINE 54) | ไฟล์ใหม่ import raw prisma ⇒ 55 | ไม่แก้ fitness — ผู้สร้างต้องใช้ tenantDb (ข้อกำกวม 17) |
| 9 | ชุดที่กรองด้วย `fromA14Lane` (27 ชุด) | (ทุกจุดที่ลงใน a1 รอบ 1–3) | ตัวช่วยใช้กติกา a2 แล้ว — ไฟล์ a2 ในงบไม่นับ · ไฟล์ a1 อย่างเดียวที่ a2 แตะจะถูกนับ (ตั้งใจ) | ไม่ต้องแก้ |
| 10 | a1.3 S-8 | `qc-trips-a1.3.mts:1001–1005` | ห้าม event ใหม่ `agency.rate.*`/`agency.tier.*` — a2 เพิ่ม `agency.request.*` ไม่ชน | ไม่ต้องแก้ |

## ไม่ได้ยืนยัน
- ทุกข้อบริการของ a2 (ยังไม่มีโค้ด) — โดยเฉพาะรูปตามทางเลือกชั่วคราว 1–11 อาจต้อง ORACLE-EDIT เมื่อผู้คุมตัดสิน
- เวลารันของพายุ ST-1…ST-17 บนฐานเลน · ความไวของการตัดสิน "เริ่มหลังการกระทำเสร็จ" (ST-7 ST-8 ST-13 ใช้เวลาเครื่องของข้อสอบ: งานที่เริ่มหลังผลของการระงับ/หยุดขายกลับมาต้องเห็นผล — ไม่มีผลบวกปลอม แต่ถ้าทุกงานเริ่มก่อนจะไม่มีข้อมูล ⇒ จด INFO)
- `checkRateLimitDb` ของ agency ส่ง now แบบไหน (ข้อกำกวม 16)

## ผลรันรอบ 0 (โค้ดวันนี้ = หลังรวม a1 · ฐานเลน l4)
- `bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-a1.4a2.mts`
- รันแรก: PC-3 พัง (ฟิกซ์เจอร์ของตัวควบคุมสร้าง AgentAccount ACTIVE ไม่มี identityId ⇒ ชน `AgentAccount_identity_check`) — ความผิดของข้อสอบเอง · แก้เป็นบัญชี CLOSED (identity null ได้) แล้วรันซ้ำหนึ่งครั้ง
- รันที่สอง: **ผ่าน 19/40 (ข้อที่รันได้) · notBuilt 21 · broken 0 · แดงอื่น 0 · FATAL 0 · ฟิกซ์เจอร์ค้างหลังลบ 0 ร้าน · ผู้ใช้เอเจนซี่ค้าง 0**
- กลุ่มที่ของยังไม่มีแดงข้อเดียว `<กลุ่ม>-0` (A H L I Q X V E R G EV EX ST) · S-5 S-6 S-8 S-9 S-10 Z-1 Z-2 Z-3 = notBuilt · ข้อจริงในไฟล์ (เมื่อมีของ): PC 8 · S 11 · M 1 · K 4 · A 6 · H 8 · L 4 · I 5 · Q 13 · X 6 · V 3 · E 3 · R 3 · G 14 · EV 3 · EX 7 · ST 13 · Z 3 = 119
- เขียว 19: PC-1…PC-8 · S-1 S-2 S-3 S-4 S-7 S-11 · M-1 · K-1…K-4 (เหตุผลตามหัวข้อ "เขียวก่อนมีงาน")
- `pnpm fitness` 54/54 (FINDINGS 0)
