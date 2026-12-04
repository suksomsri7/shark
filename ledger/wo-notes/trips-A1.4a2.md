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

---

# ผู้สร้าง รอบ 1 (builder r1 · 3 ธ.ค. 2569 · เลน l4 · `wip/trips-a1.4`)

## รูปที่ผู้สร้างเลือก (ใบ/มติไม่ระบุ — ให้ผู้เขียนข้อสอบรัดตามนี้)
**trips (facade §5.3 · ในธุรกรรมของผู้เรียก)**
- `agentHoldInTx(tx, ctx AGENT, {departureId, qty, idempotencyKey, policy}, policies?)` → `{ok:true, value:{holdId, purpose, qtyAllot, qtyPublic, allotmentId, requestId, expiresAt(ISO), agentLeft, duplicated}}` · อาร์กิวเมนต์ที่ 4 = ผล `loadCapacityPolicies` (ไม่มี ⇒ แคช ⇒ ไม่มี ⇒ VALIDATION POLICIES_REQUIRED) · policy ของเอเจนซี่อื่น ⇒ FORBIDDEN
  - ลำดับ: ctx (`parseAgentCtx`) → input → 0 advisory `trips-agentcap:<agent>` → คีย์ซ้ำ (แฮชต่าง ⇒ IDEMPOTENCY_CONFLICT · hold เดิม ACTIVE ⇒ ผลเดิม duplicated) → 0′ `AgentAccount FOR SHARE` (`agentGateTx`: ร้านอื่น/ไม่มี ⇒ NOT_FOUND · สถานะ ⇒ AGENT_SUSPENDED · หน่วย ⇒ SLOT_CLOSED AGENT_NOT_IN_UNIT) → (hold เดิมไม่ ACTIVE ⇒ ผลเดิม duplicated หลังผ่านประตูบัญชี) → เพดาน A17 → สินค้า FOR SHARE → หยุดขายทั้งสินค้า → 1a → blockOf(ช่องทาง, agentAccountId) → หยุดขายระบุรอบ → 1b → (2) `holdFromReservedSql` → (1) `holdSeatsSql` → (2b) `holdFromAllotTx` → 2a INSERT hold → event created (+agentAccountId) → 2a′ INSERT AgentRequest + event
  - เพดาน A17 นับ **หลัง** 0′ (ใบวางการนับไว้ "ชั้น 0" — ยังอยู่ใต้ advisory เดียวกัน ⇒ I8 ไม่เปลี่ยน · เหตุ: บัญชีถูกระงับได้ AGENT_SUSPENDED ก่อน HOLD_LIMIT) · `details {reason AGENT_SEATS_CAP, count, limit}`
  - ชนิดผลพลาด: INSUFFICIENT_ALLOTMENT `{allotLeft}` · SOLD_OUT `{publicLeft}` · หยุดขาย SLOT_CLOSED `{reason AGENT_STOP_SELL}` · JSON stopSell ของรอบ ⇒ SLOT_CLOSED (ไม่มี reason · blockAbort เดิม)
- `agentReleaseInTx(tx, ctx AGENT, {holdId}, policies?)` → `{ok, value:{holdId, status RELEASED, duplicated, requestId?}}` · releasedReason `AGENT_RELEASED`
- `decideAgentRequestInTx(tx, ctx STAFF/SYSTEM, {requestId, decision, note?, holdMinutes}, policies?)` → คืนตรง `{settled, fail?, replayed}` · decidedById = ctx.actor.userId (SYSTEM ⇒ null) · audit `agency.request.approve|reject` (USER)
  - **ข้อเบี่ยง (never throws)**: คืนค่าทุกผลทางธุรกิจ แต่ยังโยน CapacityAbort เมื่อ ctx ผิด (AGENT ⇒ FORBIDDEN) · input ผิด (VALIDATION) · คำขอ/hold ไม่พบหรือหน่วยอื่น (NOT_FOUND — ชนิดผลไม่มีช่องให้) · อนุมัติแต่ไม่มีค่าตั้งของรอบทั้งอาร์กิวเมนต์และแคช (VALIDATION POLICIES_REQUIRED — ต้องใช้ T6 ตัดสิน "เลยปิดรับของช่องทางของ hold") · 40P01 ฯลฯ ตามปกติ
  - คำขอจบแล้ว: ผลเดียวกัน ⇒ `{settled, replayed:true}` · ผลต่าง ⇒ `{settled: สถานะปัจจุบัน, fail REQUEST_NOT_PENDING}` · AGENT_SUSPENDED / DEPARTURE_CLOSED ⇒ `settled "PENDING"`
  - HOLD_GONE: hold EXPIRED ⇒ คำขอ EXPIRED · RELEASED/อื่น ⇒ CANCELLED · **ACTIVE แต่เลยเวลา (มติ §15)** ⇒ กวาด hold นั้นใน tx เดียวกัน (`sweepDeparturesTx` ของ hold เดียว · hold EXPIRED + คำขอ EXPIRED + event) — ไม่ปล่อย I9b ค้าง · ปฏิเสธบน hold ที่เลยเวลาแต่ยัง ACTIVE ⇒ ปล่อยได้ (REJECTED)
  - ตรวจรอบตอนอนุมัติ = `blockOf(d, pol, tz, hold.channel, now, fullIsOpen=true, agentAccountId)` (สถานะ/เริ่มแล้ว/ปิดรับช่องทาง/JSON stopSell) · ไม่ตรวจ `AgentStopSell` ตอนอนุมัติ (ใบไม่ระบุ)
- `extendAgentHoldInTx(tx, ctx, {holdId, holdMinutes})` → `{ok, value:{holdId, expiresAt}}` · ctx AGENT ⇒ FORBIDDEN EXTEND_STAFF_ONLY · ต่อได้เฉพาะ purpose AGENT_HOLD (อื่น ⇒ STATE_CONFLICT PURPOSE_NOT_EXTENDABLE) · ใช้ `extendCoreTx` เดิม + พารามิเตอร์ `agentMinutes` (ทางพนักงาน `extendHold` เดิมบน hold เอเจนซี่ยังได้ PURPOSE_NOT_EXTENDABLE)
- `agentSlotsOf(ctx STAFF/SYSTEM, {productId, from, to, agentAccountId, channel})` → array ตรง `{slotId, localDate, startsAt, publicLeft, allotLeft, releaseAt, saleBlock}` · ช่วง ≤ 62 วัน · รอบ CANCELLED อยู่ในผล saleBlock "STATUS" · publicLeft = 0 เมื่อ saleBlock ไม่ว่าง · allotLeft ตามสูตร §1.1 เสมอ · saleBlock = STATUS|STARTED|CUTOFF|STOP_SELL → AGENT_SUSPENDED|AGENT_NOT_IN_UNIT → AGENT_STOP_SELL · บัญชีร้านอื่น ⇒ Failure NOT_FOUND
- `runRequestsReconcile(now, {tenantIds?, signal?, deadline?})` → `{checked, reconciled, more, failed}` · พบ > 0 ⇒ ops WARN (`trips.jobs`)
- event: `settleRequestsTx` ยิงเองทุกครั้งที่ปิดคำขอ — EXPIRED ⇒ `agency.request.expired {requestId}` · CANCELLED/REJECTED ⇒ `agency.request.decided {requestId, status}` (รวมพนักงานปล่อย hold ของคำขอ = decided CANCELLED) · อนุมัติ ⇒ decided APPROVED · `trips.hold.created/expired` มี agentAccountId เมื่อเป็น hold เอเจนซี่
- ไม่แก้ webhooks/labels.ts (ได้ event จาก spread ของ automation/labels)
**agency**
- `requests.ts` (facade agency): `listAgentRequests(ctx, input?, opts?)` → `{ok, items:[{id, agent{code, displayName}, product{id, title}, localDate, qty, status, holdExpiresAt, createdAt}]}` · `decideAgentRequest` → `{ok, requestId, status, replayed}` · fail ⇒ `BAD_STATE reason <fail>` · `extendAgentHold` → `{ok, holdId, expiresAt}` · ไฟล์นี้ถือตัวช่วยร่วม (ตัวโหลด AgentSellPolicy = ค่าตั้ง ณ {หน่วย สินค้า ระดับ เอเจนซี่} + แม่แบบเปิดที่ครอบวัน · ตัวแปลงผลพลาด trips · ตัวห่อ tx)
- `agent-sell.ts` (ส่งออกทาง agent-side.ts เท่านั้น): actor `{agentUserId}` → `entry.listAgentAccountsOfUser` → ร้านที่พบเป้าหมาย · บทบาท OWNER/ADMIN/SALES · input มี `channel?` (ไม่ส่ง = AGENT_PORTAL) · rate limit ใช้นาฬิกา opts.now · `placeAgentHold` → `{ok, holdId, status HELD|REQUESTED, requestId?, expiresAt, qtyAllot, qtyPublic}` · `releaseAgentHold` → `{ok, holdId, requestId?, replayed}` · `cancelAgentRequest` → `{ok, requestId, replayed}` (อนุมัติแทรก ⇒ rollback + REQUEST_NOT_PENDING) · `listMyHolds(actor, opts?)` (ไม่มี input) → `{ok, items}` · `agentAvailability` → `{ok, items:[{slotId, localDate, agentLeft, allotLeft, releaseAt, requestFirst, saleBlock}]}` (ไม่ส่ง publicLeft เลย) · บัญชีระงับ ⇒ ok ทุกแถว agentLeft 0
- ตัวแปลงผลพลาด (H5 · มติ §15): NOT_FOUND/HOLD_NOT_FOUND ⇒ NOT_FOUND · รหัสที่อยู่ใน AGENCY_ERROR_CODES (IDEMPOTENCY_CONFLICT RATE_LIMITED BUSY FORBIDDEN VALIDATION) ⇒ code ตรง · อื่น ⇒ BAD_STATE reason = details.reason ?? รหัส (หยุดขาย ⇒ AGENT_STOP_SELL · เพดาน ⇒ AGENT_SEATS_CAP · ระงับ ⇒ AGENT_SUSPENDED)
- audit ฝั่งเอเจนซี่: `agency.hold.place|agency.hold.release|agency.request.cancel` actorType SYSTEM actorId = AgentAccountMember.id · after ไม่มี id แบบ uuid (Z-3 regex เบอร์โทร `0[689][0-9]{8}` จับ uuid hex ที่มีเลขติดกัน — รันแรกแดง 4 แถวจาก `holdId/requestId` ใน after ⇒ ตัดออก)
- **ไม่แตะ `agency/allotment.ts` / `allotment-core.ts`** (งบ §15 +30/+15 ไม่ได้ใช้ · ตัวช่วยร่วมอยู่ requests.ts) — ตาราง A14A2_FILES ไม่ต้องเพิ่มแถวสองไฟล์นี้

## ข้อเบี่ยง/ข้อสงสัยอื่น
1. คีย์ซ้ำที่ hold เดิมไม่ ACTIVE: ผ่านประตูบัญชี (0′) แล้วคืนผลเดิม duplicated (ไม่ประเมินเพดาน/ที่นั่ง — INSERT ซ้ำคีย์เดิมทำไม่ได้อยู่แล้ว)
2. หยุดขายอ่านด้วยฟังก์ชันเดียว `agentStopSellsTx` สองครั้ง (ทั้งสินค้าหลังสินค้า FOR SHARE · ระบุรอบหลัง 1a) ตาม §4.1
3. งานสำรอง `runRequestsReconcile` อยู่ jobs.ts +44 (มติ §15 ให้ +80 · ตารางเลน A14A2_FILES ยัง +24 ⇒ S-1 แดงจนผู้เขียนข้อสอบปรับ)
4. ปฏิเสธ/ถอนไม่ส่ง policies ⇒ เสนอรายการรอจากแคชเท่านั้น (ไม่มี = ไม่เสนอ · งาน 5 นาทีเป็นตัวสำรอง)

## §4.4 ตัวเลขจากโค้ด (ข้อสอบ EX ที่เขียว · ฐานเลน)
- ก (EX-1): 24/0/0/10 pub 14 → 24/6/0/10 pub 8 → PTD ถือ 6 = qtyAllot 6 ⇒ 24/6/6/4 · 10/0/6/0 pub 8 → แปลง 24/12/0/4 · 10/6/0/0 → BP 3 สาธารณะ+แปลง 24/15/0/4 pub 5 → งานคืน 24/15/0/0 · 10/6/0/0 rel 4 pub 9 · agentLeft PTD·BP = 24·14 18·8 12·8 12·8 9·5 9·9 ✓
- ข (EX-2/EX-3): 24/4/0/10 → ถือ 3 (หมด 14 พ.ย. 09:00) 24/4/3/7 → คืน 7 ⇒ 24/4/3/0 pub 17 → หมดเวลา 24/4/0/0 · 10/0/0/3 rel 7 pub 20 · 3ค 24/4/0/10 pub 10 · 3ง กวาดก่อน 24/4/0/10 แล้วคืน 10 pub 20 ✓
- จ (EX-5) · ฉ (EX-6) · ซ (EX-7) ตรงตาราง ✓
- ค (EX-4/H-2/H-3/H-4): **ยังไม่ได้ยืนยัน** — ฟิกซ์เจอร์ของข้อสอบพังก่อนถึงโค้ด (ดูข้างล่าง) · ทางผสมโควตา+สาธารณะยืนยันผ่าน Q-13 (5+1) และ ST-2

## ข้อสอบที่ผู้สร้างเห็นว่าผิด (ไม่ได้แก้)
- **H-2 H-3 H-4 EX-4 (stateC / mk ของ EX-4)**: `mkDep({sold: 15})` แล้ว `fxAllot(d, …, 10)` ทำ `reserved + 10` ก่อนปรับ `used = 6` ⇒ 15 + 10 = 25 > 24 ⇒ CHECK `TripDeparture_counters_capacity_check` โยนใน**ฟิกซ์เจอร์** (แถว AgentAllotment ถูกสร้างแล้วแต่ reserved ไม่ขยับ ⇒ INFO "I2 … r0 Σ10" ค้างทุกข้อหลังจากนั้น) · แก้: ตั้ง used ก่อน หรือ fxAllot 4 แล้วตั้ง qty 10/used 6
- **EV-2**: hold ทั้ง 5 ใบของ `mk()` หมดเวลาพร้อมกันที่ NOW+120 ⇒ `sweep(NOW+120)` ทำ hold ของ e และ w เป็น EXPIRED ด้วย ⇒ `fxBreakHold(e.h)` โยน "ไม่มี hold ACTIVE" (และ `aRel(w)` จะได้ HOLD_EXPIRED) · แก้: ให้ c หมดก่อน (requestHours ต่าง) หรือทำ e/w ก่อนกวาด
- S-1: jobs.ts +44 เกินตารางเลน +24 (มติ §15 ให้ +80)
- ชนิดผล `DecideValue` ส่งออกทาง facade trips ชื่อ `AgentRequestDecideValue` (ชื่อ `DecideValue` ชนกับชนิดเดิมใน index.ts)

## ผลรันของผู้สร้าง (ฐานเลน l4 · ก่อน commit · log ใน `scratchpad/a14a2/`)
- `qc-trips-a1.4a2`: รันแรก 107/114 (แดง S-1 H-2 H-3 H-4 EV-2 EX-4 Z-3) → ตัด uuid ออกจาก audit after (Z-3) → รันสอง **108/114** · notBuilt 0 · broken 0 · แดง S-1 H-2 H-3 H-4 EV-2 EX-4 (ทั้งหมดอยู่ในหัวข้อ "ข้อสอบที่ผู้สร้างเห็นว่าผิด" + S-1 ตารางงบ jobs) · ST 12/12 · ไม่มี 40P01
- `qc-trips-a1.4a1`: 119/120 · แดง S-1 (capacity-service/requests/agent-sell นอกตาราง a1 = ORACLE-EDIT แผนข้อ 1 ที่อนุมัติ §15)
- `qc-trips-t0.4`: 107/107
- `qc-trips-a1.3`: 120/121 · แดง S-6 (ไฟล์ใหม่ requests.ts/agent-sell.ts ยังไม่ commit ตอนรัน ⇒ `fromA14Lane` นับ "ยังไม่ commit" · คาดว่าเขียวหลัง commit — ไม่ได้รันซ้ำ)
- typecheck: ครั้งแรก 2 error (ชื่อ `DecideValue` ซ้ำใน trips/index.ts · exit 2) → แก้ → ครั้งที่สอง **0 error · exit 0**
- `pnpm fitness` 54/54 · F5 คง 54 · F17.1 ✅ · FINDINGS 0

---

# ผู้เขียนข้อสอบ รอบ 1 (oracle r1 · 3–4 ธ.ค. 2569 · เลน l4 · `wip/trips-a1.4` · มติ §15 §16)

## ตารางเลน (`trips-lane-a14.mts`)
- `A14A2_FILES`: jobs.ts a2 +80 (−6) · agency/allotment.ts +30 (−2 ชั่วคราว) · allotment-core.ts +15 (−1 ชั่วคราว) — สองไฟล์หลังย้ายจาก "ไฟล์ a1 อย่างเดียว" เข้าตาราง a2 (มติ §15)
- `a14a2ControlOk`: ขอบใหม่ พอดี ⇒ true · เกิน 1 (jobs 81 · allotment 31 · core 16 · ลบ jobs 7 · allotment 3) ⇒ false · entry/rates (a1 อย่างเดียว) เปลี่ยน 1 บรรทัด ⇒ false
- S-2 ของ a2: allotment* ต้องอยู่ในตาราง a2 ด้วยงบ §15 (เดิม "ห้ามอยู่")

## ฟิกซ์เจอร์ที่พังเอง (พิสูจน์ก่อนแก้)
- stateC (H-2 H-3 H-4) + mk ของ EX-4: log ผู้สร้าง `scratchpad/a14a2/run1.log:54–56,138` = CHECK `TripDeparture_counters_capacity_check` โยนจาก `fxAllot` (UPDATE reserved + 10 บนรอบ sold 15 ⇒ 25 > 24) ก่อนถึงโค้ดผลิตภัณฑ์ · INFO I2 ค้าง r0 Σ10 = แถวโควตาเกิดแต่ reserved ไม่ขยับ ⇒ ความผิดของฟิกซ์เจอร์
  - แก้: `fxAllot(…, used)` ใส่ used 6 ในแถวเดียว + reserved + (qty − used) = 4 ⇒ ไม่มีจังหวะเกินความจุ · ตรวจสภาพเริ่มด้วยตัวเลข §4.4 ค ตรงตัว (24/15/0/4 · 10/6/0/0 · pub 5) ก่อนทุกข้อ
- EV-2: hold ทั้ง 5 ใบหมด NOW+120 พร้อมกัน · เดิมกวาดก่อน fxBreakHold(e) ⇒ โยน "ไม่มี hold ACTIVE" ในฟิกซ์เจอร์ (run1.log:131) · แก้ลำดับ: ถอน w + พนักงานปล่อย s → fxBreakHold e → reconcile → ตรวจ c ยัง ACTIVE → กวาด
- ผล: H-2 (ผสม 4+2 · 24/15/6/0 · 10/6/4/0 · pub 3 · agentLeft 3) · H-3 (INSUFFICIENT_ALLOTMENT {allotLeft 4} ไม่บอก publicLeft) · H-4 (SOLD_OUT {publicLeft 5}) · EX-4 · EV-2 เขียวด้วยโค้ดจริง

## Z-3 (PDPA · มติ §16)
- id ของผลิตภัณฑ์ = `th_`/`ar_` + uuid hex 32 ตัว (`capacity.ts newId` · `quota.ts`) · regex เดิม `0[689][0-9]{8}` ไม่มีขอบคำ ⇒ จับเลข 10 หลักกลาง hex ได้: สุ่ม 20,000 คู่ {holdId, requestId} ⇒ ตัวจับเดิมชน 277 (1.39%) · ตัวจับใหม่ 0
- after ของ audit ทางเอเจนซี่ (ทั้งก่อน/หลังตัด) มีแต่ id/จำนวน/enum (departureId · qty · purpose · actorKind · status · withRequest [+ holdId requestId ก่อนตัด]) — ไม่มีช่องข้อมูลบุคคล ⇒ ผลบวกเท็จบน id · แถวจริง 4 แถวของ run1 ไม่ถูกเก็บ (log ไม่พิมพ์ค่า · ร้านถูกลบ) ⇒ ยืนยันด้วยกลไก + การทำซ้ำรูปก่อนตัดบนแถวของรอบนี้ (28 แถว · ชน 0 — ตามความน่าจะเป็น)
- ตัวจับใหม่: `(?<![A-Za-z0-9_])(?:\+?66[- ]?|0)[689][0-9][- ]?[0-9]{3}[- ]?[0-9]{4}(?![A-Za-z0-9_])` + อีเมลเดิม · ตัวควบคุมบริสุทธิ์ (เบอร์ 0812345678 · 081-234-5678 · +66812345678 · อีเมล ⇒ จับ · id th_/ar_ ⇒ ไม่จับ) + ตัวควบคุมบนฐาน (แถว audit ควบคุม 3 แถว: เบอร์/อีเมลจับ · id ไม่จับ)
- **G-16 ใหม่ (แดงตามคาด · ช่องว่างผลิตภัณฑ์ให้ผู้สร้าง r2):** audit ต้องอ้าง hold/คำขอ (targetId หรือ after): agency.hold.place ของคำขอ ⇒ requestId · approve/reject ⇒ holdId · cancel ⇒ holdId · release ของคำขอ ⇒ requestId

## รัดรูป (ตามรูปของผู้สร้าง · มติ §15 §16)
- DV: `decideAgentRequestInTx` คืนตรง `{settled, fail?, replayed}` เท่านั้น (ห่อ ok ⇒ แดง · คีย์เกิน ⇒ แดง)
- H-1: `{ok, value}` + 9 คีย์ตรงชุด · expiresAt สตริง ISO · A-6: ไม่มี `policy` ใน input ⇒ VALIDATION
- I-6 (ใหม่): คีย์ซ้ำ hold ACTIVE ⇒ duplicated แม้ระงับ + หยุดขาย · hold ไม่ ACTIVE + ระงับ ⇒ AGENT_SUSPENDED
- Q-6: อนุมัติ hold ที่เลยเวลา (ยังไม่กวาด) ⇒ {EXPIRED, HOLD_GONE, replayed false} · คำขอ EXPIRED · hold EXPIRED ใน tx เดียว (ตัวนับคืน · event expired 1) · I9b ถูกก่อนตัวกวาด
- EV-2 / G-7: ถอน (trips + ทางเข้าเอเจนซี่) และพนักงานปล่อย ⇒ decided {CANCELLED} หนึ่งครั้ง
- G-5: หยุดขาย ⇒ BAD_STATE reason AGENT_STOP_SELL ตรงตัว · G-6 เพดาน ⇒ AGENT_SEATS_CAP · G-12 ระงับ ⇒ AGENT_SUSPENDED
- G-15 (ใหม่): requests.ts ไม่ throw — ไม่พบ ⇒ NOT_FOUND · input ผิด ⇒ VALIDATION · ctx ผิด ⇒ AgencyFail · ค่าตั้งเอเจนซี่เสีย ⇒ VALIDATION SETTINGS_INVALID (คำขอคง PENDING) · trips ไม่มีค่าตั้งรอบ ⇒ โยน VALIDATION POLICIES_REQUIRED (ข้อเบี่ยงที่รับ)

## ORACLE-EDIT ที่อนุมัติ (§15)
1. a1.4a1 S-1: allowed = ตาราง a1 ∪ a2 · ไฟล์ในตาราง a2 วัดด้วยงบ a2 · ไฟล์ a1 อย่างเดียววัดงบ a1 · + ตัวควบคุม a2 — ยังแดงเมื่อแตะไฟล์นอกทั้งสองตาราง/เกินงบ (ตัวกรองเดิม)
2. w1.2b S-5: ตัดบรรทัด log/audit/outbox ของไฟล์ในตาราง a1 ∪ a2 เฉพาะที่ผ่าน `fromA14Lane` (ในงบ + ตัวควบคุม) — ไฟล์นอกตาราง/เกินงบ ⇒ ไม่ตัด ⇒ ยังแดง

## ผลรันรอบ 1 (หลังรวม session/trips c6ff93661 · ledger เท่านั้น · `/root/trips-runs/l4-a14a2-r1/summary.txt`)
- `qc-trips-a1.4a2` 116/117 (สองครั้ง: 02:20 และ 03:56 ไทย) · แดง G-16 อย่างเดียว (ช่องว่างผลิตภัณฑ์ · 8 แถว audit อ้างไม่ได้: place×4 ไม่มี requestId · approve/reject/cancel ไม่มี holdId · release ไม่มี requestId) · ST 12/12 · notBuilt 0 · broken 0
- ถดถอย: เขียว 25 ชุด · แดง: t1.9 R-7 (ที่รู้ · 02:24–02:28 ไทย) · w1.4b2 VM-13 UI-12 (ที่รู้ · 02:28–02:32 ไทย ในหน้าต่าง 00–03) · **t1.8 S-3** · **w1.4b S-7** · **t0.7 S-11** (ไม่มีมติครอบ — ไม่แก้ · ดูข้างล่าง) · a1.4a1 120/120 · fitness 54/54
- แดงไม่มีมติครอบ (ข้อสอบชนงานของ A1.4 · ไม่ใช่ข้อบกพร่องผลิตภัณฑ์ — เสนอ ORACLE-EDIT ให้ผู้คุมตัดสิน):
  1. t1.8 S-3 (`qc-trips-t1.8.mts:415–418`): ตัดเฉพาะบรรทัด `"agency.allotment.released":` ของ a1 · a2 เพิ่ม consumer `agency.request.created|decided|expired` (outbox-consumers +3 ในงบ a2) ⇒ "บรรทัดที่เพิ่มนอก 2 consumer" · เสนอ: เติม 3 event ใน regex ยกเว้น (เมื่อ fromA14Lane)
  2. w1.4b S-7 (`qc-trips-w1.4b.mts:622–632`): กฎ P6 ของคำขอคืนเงินสแกนทุก `SET "status" = 'APPROVED'`/`? "APPROVED" :` ใน modules/trips ⇒ จับ `UPDATE "AgentRequest" SET "status" = 'APPROVED'` (quota.ts:586) และ ternary quota.ts:538 ซึ่งเป็นคำขอของเอเจนซี่ ไม่ใช่ TripRefundRequest · เสนอ: จำกัดตัวสแกนที่ตาราง/ฟังก์ชันคำขอคืน หรือข้าม quota.ts ที่อยู่ในงบ A1.4
  3. t0.7 S-11 (`qc-trips-t0.7.mts:438–440`): ORACLE-EDIT §13 นับ capacity.ts ช่วง BASE→session/trips เมื่อไฟล์อยู่ในงบ A1.4 — หลัง a1 รวมเข้า session/trips ช่วงนั้นมีส่วนของ a1 (+26/−9) ⇒ 77+/17− = 94 > 59 · ไม่เกี่ยวกับ a2 (a2 ไม่อยู่ใน session/trips) · คาดว่าแดงบน session/trips เองด้วย (ไม่ได้รันยืนยัน) · เสนอ: หักส่วน A1.4 (numstat 6d515c241..2178d3e1c) หรือเพิ่มเพดาน +35

---

# ผู้สร้าง รอบ 2 (builder r2 · 4 ธ.ค. 2569 · เลน l4 · `wip/trips-a1.4` · มติ §17 P1–P8 · §18)

## แต่ละข้อเปลี่ยนอะไร
- **P1** `capacity.ts convertCoreTx`: เพิ่มบรรทัด `if (h0.agentAccountId !== null && !allowAllot) throw STATE_CONFLICT {reason AGENCY_NOT_ENABLED}` ใต้ด่านเดิม `qtyAllot > 0 && !allowAllot` (สองบรรทัดรวม = `(qtyAllot > 0 || agentAccountId !== null) && !allowAllot` ตามมติ · คงบรรทัดเดิมตรงตัวเพื่อไม่ให้ตัวตรวจรูป a1.4a2 S-7 / a1.4a1 S-8 แดง) · `assertHoldOwner`: PUBLIC + `h.agentAccountId !== null` ⇒ `HOLD_NOT_FOUND` ก่อนเทียบ capKey (ครอบ convert/release/extend ทุกทางที่เรียก assertHoldOwner)
- **P2** รูปผล: `AgentHoldValue` เพิ่มคีย์ **`holdStatus` เฉพาะผลคีย์ซ้ำ** (`duplicated: true`) = สถานะจริงของ hold (`ACTIVE | EXPIRED | RELEASED | CONVERTED` · ACTIVE ที่ `expiresAt ≤ now` แต่ยังไม่กวาด ⇒ `EXPIRED`) — ผลถือใหม่คง 9 คีย์เดิม (H-1) · ชั้น agency `placeAgentHold.status` = `HELD | REQUESTED` เมื่อ hold ยังมีชีวิต · ไม่งั้น = `holdStatus` (`EXPIRED | RELEASED | CONVERTED`) · `expiresAt` ยังเป็นค่าเดิมของ hold (ไม่ตอบ HELD คู่กับเวลาที่ผ่านแล้ว)
- **P3** ทางเอเจนซี่เท่านั้น: คีย์ที่เก็บ = `idemKeyFor(actor, key)` = `ag:<acc>:<key>` (ไม่ต่อ `@unit`) + `readHoldByKey(…, anyUnit = true)` ค้นทั้งร้าน ⇒ คีย์เดิมกับรอบ/หน่วยอื่น ⇒ แฮชต่าง ⇒ `IDEMPOTENCY_CONFLICT` · ทาง PUBLIC/STAFF/SYSTEM ใช้ `storedIdemKey …@unit` เหมือนเดิม (unique `TripHold(tenantId, idempotencyKey)` ทั้งร้านอยู่แล้ว · AgentRequest ใช้คีย์เดียวกัน)
- **P4** `productGateInTx`: AGENT ใช้กติกา PUBLIC (`publicRule`) — สินค้าไม่ ACTIVE/ARCHIVED/ตัวเลือกปิด ⇒ `NOT_FOUND` · `agentSlotsOf` กรอง `publicVisible` (สินค้า ACTIVE + ตัวเลือกเปิด) ⇒ DRAFT ไม่อยู่ในผล
- **P5** ที่ปฏิเสธ: (ก) trips `agentSlotsOf`: หน่วยนอก `unitIds` (กฎเดียว `agentAccountAdmits({status: ACTIVE, unitIds}, unit)`) ⇒ คืน `[]` · saleBlock `AGENT_NOT_IN_UNIT` เลิกใช้ในตัวอ่านนี้ (บัญชีไม่ ACTIVE ยังเป็น `AGENT_SUSPENDED` ตาม G-14) (ข) agency `agent-sell.ts unitGate` ใน `agentAvailability` และ `placeAgentHold` หลัง `seatOf` ก่อน rate limit/ค่าตั้ง ⇒ `NOT_FOUND` ข้อความเดียวกับรอบ/สินค้าที่ไม่มีจริง · ชั้น trips `agentHoldInTx` คง `SLOT_CLOSED AGENT_NOT_IN_UNIT` ที่ 0′ (A-3 A-5 ตรึงไว้) · ปล่อย/ถอน hold เดิมไม่ผ่าน unitGate (ของตัวเองที่ถืออยู่แล้ว)
- **P6** `jobs.ts runRequestsReconcile`: แถวล้มเก็บคีย์ `<requestId>@<YYYY-MM-DD ของ now ที่ส่งเข้า>` → ตัดคีย์ที่อยู่ใน detail ของ OpsEvent `trips.jobs` ข้อความขึ้นต้น `agency.requestsExpire` วันเดียวกัน → รายงานเป็นก้อน (`reportChunks`) — กลไกเดียวกับ `runReleaseAllotments` · `failed` ในผลคง tally เดิม
- **P7** `requests.ts listAgentRequests`: `AND (${unrestricted}::boolean OR h."unitId" = ANY(unitAccess))` ใน SQL ก่อน `LIMIT 500` (ตัดตัวกรอง JS หลัง LIMIT)
- **P8** audit after: `agency.hold.place` + `requestId` (null เมื่อไม่ใช่คำขอ) · `agency.hold.release` + `requestId` · `agency.request.cancel` + `holdId` · `agency.request.approve|reject` (quota.ts) + `holdId` — targetId เดิม · ไม่มีข้อมูลบุคคล (id/จำนวน/enum เท่านั้น)

## ไม่เปลี่ยน
- ลำดับล็อก §4.1 · คำสั่งตัวนับคำสั่งเดียว §4.2 · ตัวเลข §4.4 (EX 7/7 ของ a2 · EX 9/9 ของ a1 เขียว) · พายุ ST 12/12 (a2) · 10/10 (a1) ไม่มี 40P01

## ผลรัน (ก่อนผู้เขียนข้อสอบรอบ 2 · log `scratchpad/a14a2r2/`)
- `qc-trips-a1.4a2` **117/117** (G-16 เขียว: audit ที่อ้างไม่ได้ 0 แถว) · ข้อของ P1–P7 ยังไม่มี (ผู้เขียนข้อสอบรอบ 2 เพิ่ม)
- `qc-trips-a1.4a1` 120/120 · `qc-trips-t0.4` 107/107
- typecheck ครั้งเดียว: **0 error · exit 0** · `pnpm fitness` 54/54 · FINDINGS 0
- ผลรัน (บนโค้ดที่ commit d3c2b80a5)

# ผู้เขียนข้อสอบ รอบ 2 (4 ธ.ค. 2569 · เลน l4 · d424765d9 · มติ §17 §18)
- รวม session/trips (bdd65168d · t0.7 S-11 + ledger · ไม่มีชน)
- งบ §17 ในตาราง a2: capacity(+agent-hold) 200 · capacity-service 85 · quota 270 · requests ≤ 275 · agent-sell 345 · jobs 80 (คงเดิม) · ตัวควบคุมขอบพอดี/เกิน 1 ใน `a14a2ControlOk` · S-2 ตรวจค่า · PC-5 ขอบ quota 270/271
- ORACLE-EDIT §18: t1.8 S-3 ข้าม consumer `agency.request.created|decided|expired` เฉพาะเมื่อไฟล์ในงบ A1.4 (ตัวควบคุม: `agency.request.approved` / `trips.waitlist.offered` ยังแดง · นอกงบไม่ข้าม) · w1.4b S-7 กฎ P6 เฉพาะ `TripRefundRequest` (SET ⇒ UPDATE ใกล้สุดก่อนหน้า · ternary ⇒ ฟังก์ชันที่ครอบอ้าง TripRefundRequest · ตัวควบคุม 4 แบบ: AgentRequest ไม่จับ · คำขอคืนเงิน SET/ternary ไม่มีด่านจับ · มีด่านไม่จับ) · hit จริงใน refund.ts คงชุดเดิม
- กลุ่ม P (12 ข้อ) ใน `qc-trips-a1.4a2`: P-1 ทุกทางแปลง (convertHold · ctx แบบ convertHoldAction + ตรวจโค้ดว่า action ส่งต่อตรง · convertHoldInTx STAFF/SYSTEM · convertHoldForBookingInTx) บน AGENT_HOLD/AGENT_REQUEST qtyAllot 0 · P-2 PUBLIC + capKey agent:<acc> · P-3 คีย์ซ้ำสถานะจริง · P-4 คีย์ทั้งร้าน · P-5 DRAFT · P-6 หน่วยนอก unitIds · P-7 reconcile รายงานวันละครั้ง · P-8 กรองก่อน LIMIT · P-9 advisory ใน tx เดียว (pg_locks) · P-10 เพดานข้ามรอบ/หน่วยแบบกำหนดจังหวะ · P-11 กวาดใน tx อนุมัติ + ข้อเสนอรายการรอ · P-12 hold เกินเวลาเริ่ม (ข้อเท็จจริง)
- ข้อเท็จจริง: agentAvailability ของสินค้า DRAFT ⇒ `{ok:true, items:[]}` ขณะสินค้าไม่มีจริง ⇒ NOT_FOUND (ต่างกัน · ถือ = เท่ากันทุกไบต์) · หน่วยนอก unitIds ⇒ เท่ากันทุกไบต์ · คีย์วันของ P6 = วันที่ UTC ของ now · hold เอเจนซี่/อนุมัติ/ต่ออายุ ใกล้ปิดรับ ⇒ expiresAt หลังเวลาเริ่ม 326/336/346 นาที · ตัวกวาดหลังเริ่มไม่ปล่อย · แปลงหลังเริ่ม = AGENCY_NOT_ENABLED
- ผลรัน (`/root/trips-runs/l4-a14a2-r2/`): a1.4a2 129/129 · ถดถอยเลน 30 ชุดเขียวทั้งหมด · fitness 54/54

# ผู้สร้าง รอบ 3 (4 ธ.ค. 2569 · เลน l4 · มติ §19 Q1–Q3)
- **Q1** `agency/agent-sell.ts seatOf(actor, find, unitOf?)`: อ่านบัญชีแล้วตรวจหน่วย (`unitGate` = `agentAccountAdmits({ACTIVE, unitIds}, unit)`) **ก่อน** บทบาท · หน่วยนอก `unitIds` ⇒ `continue` (ทางเดียวกับ find คืน null ⇒ `NOT_FOUND` ทุกไบต์ ไม่ว่าบทบาท) · ใช้ใน `agentAvailability` และ `placeAgentHold` (ตัด `unitGate` หลัง `seatOf` เดิม) · ปล่อย/ถอน hold ของบัญชีตัวเองไม่ผ่านด่านหน่วย (เหมือนเดิม) · `agentAvailability` หา `TripProduct` เฉพาะ `status = 'ACTIVE'` ⇒ DRAFT/ARCHIVED ⇒ `NOT_FOUND` (เดิม `{ok:true, items:[]}`)
- **Q2** `trips/quota.ts holdGoneTx`: หลังกวาด/ปิดคำขอ อ่าน `id,status` ของคำขอ · สถานะไม่ใช่ PENDING ⇒ `audit(…, "agency.request.gone", "AgentRequest", requestId, { holdId, status })` (ตัวช่วย `audit` เดิม: STAFF ⇒ USER+userId · SYSTEM ⇒ SYSTEM) · ครั้งเดียวต่อการตัดสิน: ตัดสินซ้ำเจอคำขอไม่ PENDING ⇒ `notPending` คืนก่อนถึง holdGoneTx (แบบเดียวกับ approve/reject ที่ลง audit เฉพาะตอนเขียนจริง · replay ไม่ลง) · ถ้าคำขอยัง PENDING (ไม่ได้ปิด) ⇒ ไม่ลง
- **Q3** `trips/quota.ts extendAgentHoldInTx`: hold ที่มี `agentAccountId` ⇒ อ่านบัญชี FOR SHARE (0′ ก่อน 1a ใน extendCoreTx) · ไม่ผ่าน `agentAccountAdmits` ⇒ โยน `AGENT_SUSPENDED` (hold ไม่เปลี่ยน) · ชั้น agency `extendAgentHold` ⇒ `tripsFailOf` ⇒ `BAD_STATE {reason AGENT_SUSPENDED}` = ผลเดียวกับ `decideAgentRequest` อนุมัติ ทุกไบต์ · `requests.ts` ไม่ต้องแก้ (0 บรรทัด)
- งบ r3 (เพิ่ม/ลบ): agent-sell +12/−9 (งบ +15) · quota +8/−2 (งบ +12) · requests 0 (งบ +5)
- ผลรัน (`/root/trips-runs/l4-a14a2-b3/`): a1.4a2 129/129 · a1.4a1 120/120 · typecheck 0 error exit 0 · fitness 54/54 · ไม่มีข้อเดิมที่ตรึงพฤติกรรมเก่าแดง (P-5 รายงานข้อเท็จจริงเท่านั้น) · ข้อตรึง Q1–Q3 = ผู้เขียนข้อสอบรอบ 3
