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
