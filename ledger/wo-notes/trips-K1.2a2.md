# wo-notes — TRIPS K1.2 รอบ a2 (เต็ม) + a2v (เบา) · ผู้สร้าง · 11 ธ.ค. 2569

กิ่ง `wip/trips-k1.2a2` (ฐาน b7cb16dd2) · ทรี l3 · ไม่มี migration ใหม่ · ฐาน QC เลนมี migration ครบแล้ว

## a2 — ผลตรวจเอง
- `qc-trips-k1.2a2` **41/42 สองรอบ** (ล้ม Q-5 = ข้อสอบขัดใบ/ขัดตัวเอง ดูด้านล่าง) · log `/root/trips-runs/k11/builder-a2-r1.log` `…-a2-r2.log`
- `qc-trips-k1.2a1` **58/58** (E-4 ORACLE-EDIT แบบมีเงื่อนไข เขียว · ไม่มีแดงตามเจตนา) · `qc-trips-k1.1` **129/129**
- ชุดตั๋วเดิม: `qc-ticket-cancel` 10/10 · `qc-ticket-money` 6/6 · `qc-ticket-public` 24/24
- typecheck (typecheck-studio l3) 0 error

## a2 — ไฟล์ต่อหัวข้อ
- §8.1.1 ด่าน: ใหม่ `ticket/gate.ts` (commit แรก 2779e2bcd) · `createOrderAs` `updateTicketTypeAs` ใน `service.ts`
- §8.1.3 คำสั่งเขียน: `ticket/sessions.ts` — แกน `setChannelQuotaInTx` (setChannelQuota a1 คงรูป) + `createSessions` `updateSession` `setSessionStatus` `setSessionCapacity` `setTypeQuota` `setTypeDefaultQuota` `setChannelQuotaAs` · โครงร่วม: ด่าน → สิทธิ์ (FORBIDDEN {action}) → zod (VALIDATION INVALID {fields}) → ธุรกรรม lock_timeout 5s → E → 1a … · ผลปฏิเสธ = throw Stop ⇒ ย้อนทั้งธุรกรรม · 55P03 ⇒ BUSY · audit ในธุรกรรม
- `quota.ts`: `eventSaleStateTx` `eventSellableBySellable` `isLockTimeoutError` (ตัวตรวจ 55P03 กลาง) `ensureStarRowsManyTx` `lockStarRowsTx` + คอมเมนต์หัวลำดับล็อก (ข้อยกเว้นเส้นถือ E แตะ TicketType แถวเดียว)
- `service.ts`: `syncSingleSessionTx` (นิยามรอบไม่ยกเลิก + audit `ticket.session.status`) · `updateEvent(เวลา)` ⇒ throw SESSION_HAS_ORDERS · `setEventStatus(…, actorUserId?)` · `updateTicketType{quota}` ใน withEventLock + 1b คำสั่งเดียว · createOrder เลือกรอบจากรอบไม่ยกเลิก · `publicEventIds` กรองก่อน take
- `sellable-impl.ts`: ด่าน EVENT_NOT_PUBLISHED (si:345 :490 :702) · reserveInTx CONVERT/RELEASE ล็อกทุกกลุ่มใน rows ∪ ctx + ตรวจ r1b ⊆ แถวที่ล็อก
- `index.ts`: บรรทัด export ของ a2

## a2 — จุดเบี่ยง/ตัดสินเอง
1. `createOrderAs`: แกนคืน EVENT_NOT_FOUND ⇒ ตัวห่อแปลงเป็น `NOT_FOUND` ตามตาราง §8.1.2 ("อีเวนต์/รอบ/ประเภทไม่ใช่ของร้าน+หน่วยนี้ ⇒ NOT_FOUND") และข้อสอบ G-3 · รายการรหัสใน §8.1.1 ระบุ EVENT_NOT_FOUND — ใบขัดกันเอง ผมเลือกตาราง §8.1.2 · `createOrder` เดิมไม่เปลี่ยน (ยังคืนข้อความเดิม) · ผู้คุมจะให้คืน EVENT_NOT_FOUND ก็แก้บรรทัดเดียว
2. ด่าน si: ย้ายเหตุระดับอีเวนต์ขึ้นก่อนสถานะรอบ — `setEventStatus(ENDED)` ซิงก์รอบเป็น CLOSED ⇒ ถ้าตรวจรอบก่อนจะได้ SLOT_CLOSED ไม่มี reason (H-1 ต้องการ EVENT_CLOSED) · รหัสยังเป็น SLOT_CLOSED เท่าเดิม
3. `setTypeQuota` ขอ 1b′ (TicketType FOR UPDATE) **ทุกครั้ง** ไม่ใช่เฉพาะเมื่อเพิ่งสร้างแถว (copyResync ยังทำเฉพาะเมื่อสร้างแถวที่มียอด) — ใบ "1b′ FOR UPDATE + copyResyncTx ถ้าเพิ่งสร้าง" อ่านได้สองแบบ · ข้อสอบ X-5 (ผู้รอ 13) ต้องการให้รอ TicketType · เข้มกว่าไม่ผิดลำดับล็อก (1a → 1b → 1b′)
4. `createSessions`: ค่า K11 อ่านก่อนธุรกรรม · ฐาน = ความจุรอบ ไม่งั้น Σ quota (type,"*") ของรอบนั้น · แถว K11 ใช้ id กำหนดได้ (`tkq_` + md5) + ON CONFLICT DO NOTHING · ไม่ล็อก 1a รอบเดิม
5. `updateSession`: รอบเริ่มต้นซิงก์อีเวนต์เมื่อ startsAt เดิม = TicketEvent.startAt และมีรอบไม่ยกเลิกรอบเดียว · ชน unique (eventId, startsAt) จากการแข่ง ⇒ SESSION_DUPLICATE
6. `setSessionStatus`: CANCELLED → อื่น ⇒ STATE_CONFLICT (reason SESSION_CANCELLED) ไม่เปลี่ยนสถานะ (มติผู้คุม) · สถานะเดิม = ปลายทาง ⇒ ok ไม่ audit

## a2 — ข้อสอบผิด (หลักฐาน)
- **Q-5** (`qc-trips-k1.2a2.mts:469`): `addSessions(ev, [s2, s3])` แล้ว `order(ctxA, ev.id, …)` **ไม่ส่ง sessionId** บนอีเวนต์ 3 รอบ OPEN แล้วคาดสำเร็จ ("ขายรอบเริ่มต้น") — ขัดใบ §8.1.3 :156 ("> 1 ⇒ กรุณาเลือกรอบ") และขัด **H-4 ในไฟล์เดียวกัน** (:511 คาด `{ok:false, reason:"กรุณาเลือกรอบ"}` ในสถานการณ์เดียวกัน · H-4 เขียว) · แก้ข้อสอบ: ส่ง `{ sessionId: ev.s }` · ส่วนที่เหลือของ Q-5 (setTypeQuota 3 รอบ · สมดุล) ยังไม่ได้รันผ่านข้อนี้ — ไม่ดัดโค้ด

## หนี้ / ข้อควรรู้
- `TicketType.sold` สำเนา + 1b′ ยังเขียน/ล็อกจน a4
- `archiveEvent` ไม่ถือ 1a (ตั้งใจตามใบ)
- ข้อความไทยของรหัสใหม่ (SESSION_HAS_ORDERS ฯลฯ) = b1

---

## a2v — ผลตรวจเอง
- `qc-trips-k1.2a2v` **16/17 สองรอบ** (ล้ม V-7 = ข้อสอบขัดใบ ดูด้านล่าง) · log `/root/trips-runs/k11/builder-a2v-1.log` `…-a2v-2.log`
- งบคิวรี (V-9 · นับ opts.db): list **2** · event + แผง + วันที่ยกเลิก **8** · 140 รอบ = 620 รอบ ([2,8] ทั้งคู่)
- เพื่อนบ้าน: `qc-trips-k1.2a1` 58/58 · `qc-trips-t1.6` 125/125 · `qc-trips-a1.1` 125/125 · typecheck 0 error

## a2v — ไฟล์
- ใหม่ `ticket/screens.ts` (`loadTicketListVM` `loadTicketEventVM` + `vm.panel` `listSessionOrders` `previewTypeDefaultQuota`) · ใหม่ `ticket/validity.ts` (`validityOf`) · `ticket/index.ts` บรรทัด export ของ a2v · ไม่แตะไฟล์ของ a2

## a2v — ตัดสินเอง
1. ที่ว่าง: คิวรีรวม `leftCtes` (สูตร sessionLeftTx ตรงตัว · LEAST ข้าม NULL = ไม่มีแถว/ไม่มีความจุ) · V-1 เทียบออราเคิลทุกรอบ × (รวม + 4 กลุ่ม) เขียว · คำนวณทุกรอบของอีเวนต์ (สรุป "ยังขายได้" ต้องใช้ทุกรอบ) แล้วกรองช่วงวันใน JS
2. ตัวอ่าน VM ต้องมีสิทธิ์ตั๋วอย่างน้อย 1 ข้อของโมดูล (13 action ใน core/permissions.ts) ไม่งั้น FORBIDDEN {action:"ticket.*"}
3. `days[].cap` = Σ (ขาย + ถือ + ยังว่าง) ของรอบไม่ยกเลิกในวันนั้น ("ขาย·ถือ จาก {cap}") · `n` ไม่นับรอบยกเลิก (นับแยกใน `cancelled`) · `closedByShop` = รอบ CLOSED
4. `orderCount` ไม่นับออเดอร์ CANCELLED · `soldAllSessions` = ตั๋วไม่ VOID ของออเดอร์ PENDING|PAID · `nextSession` = รอบไม่ยกเลิกที่เริ่มหลัง now ที่เร็วที่สุด
5. `range.prevFrom` = from − ความยาวช่วง · `nextFrom` = to + 1 · ช่วง < 1 หรือ > 62 วัน ⇒ VALIDATION reason RANGE
6. แผง: `typeRows.left` = ว่างของแถว (type,"*") เอง · `k11Suggest` ฐาน = ความจุรอบ ไม่งั้น Σ quota (type,"*") ของประเภท active (เหมือน createSessions) · `cancelledAt` คิวรีเฉพาะรอบ CANCELLED
7. `validityOf`: endsAt null ⇒ L = วันแรก (วันเดียว) · validDays < 1 ถูกปัดเป็น 1
8. วันเวลาในผลเป็นสตริง ISO

## a2v — ข้อสอบผิด (หลักฐาน)
- **V-7** (`qc-trips-k1.2a2v.mts:233–235`): แทรกแถว audit `createdAt = Date.now() − 5 นาที` ให้รอบ s4 ที่สร้างในฟิกซ์เจอร์ไม่ถึง 5 นาทีก่อน ⇒ แถว audit เกิด**ก่อน**รอบ (log: รอบ createdAt/updatedAt 08:50:20.004Z · แถว audit 08:45:22.756Z) · ใบ §8.1.4 สั่งผูก `createdAt >= รอบ.createdAt` (ไม่มีดัชนี targetId) ⇒ แถวถูกตัดตามใบ แล้วถอยไป updatedAt · ในของจริงยกเลิกก่อนรอบเกิดไม่ได้ · ทางเลือก: (ก) ข้อสอบใช้ `at` หลังสร้างรอบ (เช่น now − 1 วิ) (ข) ผู้คุมสั่งตัดเงื่อนไข createdAt (ยังกรอง targetId อยู่ — แก้บรรทัดเดียว) · ไม่ดัดโค้ด

---

## รอบแก้เดียว (มติผู้คุม · ผลตรวจโค้ด ACCEPT MINOR 12)
| ข้อ | ไฟล์:บรรทัด | สิ่งที่ทำ |
|---|---|---|
| 1 MINOR-5 | service.ts:187–207 `syncMayChangeStatusTx` · :229 · :232 | ซิงก์สถานะอีเวนต์ไม่เปิดรอบ CANCELLED ทุกกรณี · CLOSED → OPEN เฉพาะเมื่อ audit `ticket.session.status` ล่าสุดของรอบมี `after.via = "event"` (ซิงก์) หรือไม่มี audit เลย (ปิดก่อน a2) · audit ของซิงก์เติม `via:"event"` · ไม่มี migration |
| 2 MINOR-3 | service.ts:634–636 | `createOrderAs{markPaid:true}` ต้องมี `ticket.order.markPaid` (สิทธิ์ที่ markPaidAction ใช้) ไม่งั้น FORBIDDEN `{action:"ticket.order.markPaid"}` ไม่เขียน |
| 3 MINOR-8 | sessions.ts:334–336 | K11 ฐาน (ความจุ ไม่งั้น Σ quota (type,"*")) = 0 ⇒ ไม่สร้างแถว (null,กลุ่ม) |
| 4 MINOR-10 | screens.ts:33 · :177–180 · :212 | LIMIT 201 ⇒ `hasMore` (ระดับบนสุดของ list VM) · events ≤ 200 |
| 5 MINOR-1 | service.ts:609–620 · :631–638 | zod strict (lines 1–50 · qty 1–100 · buyerName 1–120 · ไม่รับ channel ⇒ บังคับ STAFF) ⇒ VALIDATION {fields} |
| 5 MINOR-2 | service.ts:621–626 · :639–650 | ตัวห่อเปิดธุรกรรมเอง `SET LOCAL lock_timeout 5s` (60 วิ) ส่ง tx เข้าแกน · ผลล้มของแกน ⇒ throw `OrderAsRollback` ย้อนทั้งหมดแล้วคืนผล · 55P03/P2028 ⇒ BUSY · `createOrder` เดิมไม่แตะ |
| 5 MINOR-4 | service.ts:217–221 | `syncSingleSessionTx` เวลาใหม่ชนรอบอื่น (รวม CANCELLED) ⇒ `Error("SESSION_DUPLICATE")` ก่อน UPDATE |
| 6 MINOR-7 | service.ts:938–940 | หน้าสาธารณะ: รอบไม่ยกเลิก = 1 หรือไม่มีรอบเลย (รอบเดียวถูกยกเลิก ⇒ ซ่อน) |
| 6 MINOR-11 (ส่วนแรก) | sessions.ts:236 | SLOTS > 500 ⇒ TOO_MANY {n} (เพดาน zod 100,000 กันอินพุตยักษ์เท่านั้น) |
| 6 MINOR-12 | index.ts:10 | คอมเมนต์ `@internal` บน `setChannelQuota` |

### จุดเบี่ยง/ตัดสินเอง (รอบแก้)
1. MINOR-5 "ไม่มี audit เลย" ⇒ เปิดกลับได้ (ปิดก่อน a2 มาจากซิงก์/backfill เท่านั้น เพราะ setSessionStatus เกิดใน a2 และเขียน audit ทุกครั้ง) · ถ้าผู้คุมต้องการ "ไม่มี audit ⇒ คงปิด" แก้ `!last ||` ออกบรรทัดเดียว
2. MINOR-5 ทิศปิด (OPEN → CLOSED/CANCELLED จากอีเวนต์ ENDED/CANCELLED) ยังทำเสมอ · อีเวนต์ CANCELLED แล้วเปิดกลับ ⇒ รอบคง CANCELLED (ตามมติ "ทุกกรณี")
3. MINOR-1 `channel` ส่งมา (แม้ "STAFF") ⇒ VALIDATION (strict · fields "(root)")
4. MINOR-2 ตัวห่อใช้ `prisma.$transaction` เอง (แกนรับ tx ผ่าน `client` เดิมอยู่แล้ว · `linkPartyAfterCommit` ใช้ tx เดียวกัน = ผูกใน tx ตามคอมเมนต์เดิม)

### หนี้ที่เหลือ (ปลายทาง)
- b1: MINOR-6 (จอ B3 เตือน hold ค้างก่อนปิดรอบ) · MINOR-9 (ซ่อน `left` รอบไม่เปิด/ยอดเงินเมื่อไม่มี order.*/settings.money — รอผู้คุมตัดสิน) · MINOR-11 ส่วนที่เหลือ (updateSession/setSessionCapacity บนอีเวนต์ ENDED/CANCELLED/archived · actions.ts ส่ง actorUserId = ไฟล์ต้องห้ามรอบนี้) · MINOR-10 ส่วนขนาด loadTicketEventVM รอบมาก · ข้อความไทยของ SESSION_DUPLICATE/SESSION_HAS_ORDERS ของ updateEvent
- a4: ถอด `setChannelQuota` จาก index เมื่อข้อสอบ a1 import ตรง (MINOR-12) · สำเนา/1b′
- a3: validDays ≥ 1 ที่ zod (validityOf ปัดเป็น 1 อยู่)

### ผลตรวจรอบแก้
- `qc-trips-k1.2a2` **46/47 สองรอบ** — G-6 แดงตามเจตนา (มติผู้คุมข้อ 1): ข้อสอบ :317–319 คาด setEventStatus(CANCELLED) แล้ว PUBLISHED ⇒ รอบกลับ OPEN (แถว audit SYSTEM "OPEN") · มติใหม่ "รอบ CANCELLED ไม่กลับมาเปิดทุกกรณี" ⇒ ได้แถวเดียว USER "CANCELLED" · ข้อสอบต้อง ORACLE-EDIT (เช่นใช้ ENDED → PUBLISHED ⇒ ["USER","CLOSED"],["SYSTEM","OPEN"])
- `qc-trips-k1.2a2v` **19/19 สองรอบ** · `qc-trips-k1.2a1` 58/58 · `qc-trips-k1.1` 129/129 · cancel 10/10 · money 6/6 · public 24/24
- typecheck: เครื่อง LimitRACK พัก (STUDIO_PAUSED) ⇒ ตัวสำรองในเครื่อง `NODE_OPTIONS=--max-old-space-size=12288 ISO_MEM=14000M … pnpm typecheck` rc 0 · 0 error (ครั้งแรกไม่ตั้ง NODE_OPTIONS ⇒ heap OOM rc 134)
- สถานการณ์ยืนยันข้อ 1–5: สคริปต์ชั่วคราว (ลบแล้ว ไม่ commit) · log `/root/trips-runs/k11/builder-a2fix-scenarios.log`
