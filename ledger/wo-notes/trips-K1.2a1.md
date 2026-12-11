# wo-notes — TRIPS K1.2 รอบ a1 (ตั๋วฝั่งร้าน: กลุ่มช่องทาง · setChannelQuota · ชั้น E · SellCounter · dueAt · ticket_k12) · ผู้สร้าง · 11 ธ.ค. 2569

กิ่ง `wip/trips-k1.2-brief` (ฐาน c96b7209c) · ทรี l3 · ฐาน QC เลนลง migration `20270212000000_ticket_k12` แล้ว (deploy + generate)

## ผลตรวจเอง
- `qc-trips-k1.2a1` **48/48 สองรอบ** (SKIP 0) · log `/root/trips-runs/k11/builder-k12-suite2.log` `…-suite3.log`
- `qc-trips-k1.1` (ORACLE-EDIT แล้ว) **129/129**
- ชุดตั๋วเดิม: `qc-ticket-cancel` 10/10 · `qc-ticket-money` 6/6 · `qc-ticket-public` 24/24
- typecheck (typecheck-studio l3) 0 error

## ไฟล์ต่อหัวข้อ
- §2 migration: ใหม่ `prisma/migrations/20270212000000_ticket_k12/{migration.sql,down.sql}` (ticket_v2_qgroup IMMUTABLE · ticket_v2_i1c STABLE · 3 คอลัมน์ · บล็อก `ticket_k12_recount`) + `prisma/schema/ticket.prisma` (saleMode · validDays · maxEntries + คอมเมนต์ฟังก์ชัน)
- §3 กลุ่มช่องทาง: `ticket/quota.ts` (QUOTA_GROUPS · quotaChannelOf · groupOfHoldChannel · orderGroupTx · lockQuotaRowsTx รับกลุ่ม (เลิกรับ extraIds) · lockForSaleTx/applySaleTx/applyHoldLinesTx/cancelOrderInTx/expireSessionHoldsTx/sessionLeftTx ใช้กลุ่ม · `groupRowsOf`) · `ticket/sellable-impl.ts` (buildQuote · HoldRowLite+channel · hold · confirm · sessionsView · capacityRowsOf · reserveInTx · finalizeInTx) · `insertHoldTx` คงเก็บช่องทางดิบ · `lines[].rowIds` ยังจดแต่ไม่ใช้ตัดสิน
- §4 `setChannelQuota`: ใหม่ `ticket/sessions.ts` + export ใน `ticket/index.ts`
- §5.1 ชั้น E: `quota.ts` lockEventTx (FOR NO KEY UPDATE) · `service.ts` withEventLock (SET LOCAL lock_timeout 5s · 55P03 ⇒ Error("BUSY")) ใช้ใน setEventStatus · updateEvent(เวลา) · addTicketType
- §5.2 อ่านสถานะอีเวนต์ซ้ำ: `quota.ts` eventStatusTx/eventClosed (SELECT ธรรมดา) · createOrder ⇒ "อีเวนต์นี้ปิดการขายแล้ว" · si hold (assertSellable) / confirm / reserveInTx ⇒ SLOT_CLOSED {reason:"EVENT_CLOSED"}
- §5.3 SellCounter เส้นเดิม: `service.ts` legacyOrderNoTx (UPDATE → INSERT seed max+1 ON CONFLICT) เรียกหลังตัวนับ ก่อน INSERT ออเดอร์
- §5.4 OQ257: `sellable-impl.ts` confirm `dues[0].dueAt = h.expiresAt`
- §5.5 สิทธิ์: `src/lib/core/permissions.ts` ticket.session.edit · ticket.quota.edit
- ไม่แตะไฟล์ต้องห้ามของ a1 (jobs/numbering/snapshot/actions · settings · platform · app · migration เดิม · ข้อสอบ)

## จุดเบี่ยง/ตัดสินเอง
1. `ensureStarRowsTx` (หนี้ K1.1 MINOR-1): เปลี่ยนจาก "บวกยอดแถวใหม่เข้ารอบ" เป็น **ตั้ง TicketSession.sold/held = Σ แถว (type,"*") ของรอบ** เมื่อสร้างแถว — ข้อสอบ Q-4 แทรกรอบที่ sold 3 แต่ไม่มีแถว ⇒ การบวกได้ 6 (ไม่สมดุล) · ค่า = Σ ให้ผลเท่าเดิมในทุกกรณีที่รอบคงที่ (R2-2 R2-3 ของ k1.1 ยังเขียว) และแก้รอบที่เพี้ยนเอง · แถวอื่นของรอบนิ่งเพราะถือ 1a
2. `capacityRowsOf` รับอาร์เรย์บรรทัดเดียวด้วย — ข้อสอบ C-8 :517 ส่ง `L` (อาร์เรย์ของบรรทัด) แทน `L[0]` (ข้ออื่นส่ง `L[0]`) · หน้าสัมผัส `Sellable` ระบุบรรทัดเดียว ⇒ ผมรับอาร์เรย์ยาว 1 แบบผ่อนปรน (ยาว > 1 ⇒ []) แทนการอ้างว่าข้อสอบผิด — ผู้คุมจะให้ถอยแล้วแก้ข้อสอบก็ได้
3. `setChannelQuota` ข้อผิดพลาดไม่คาดคิด (ไม่ใช่ผลปฏิเสธ/55P03) ยัง throw (แบบ CC §C ข้อ 5) · ผลปฏิเสธทั้งหมดคืนเป็นข้อมูล · reason อยู่ที่ `r.reason` (OC-5 รับ) · VALIDATION ของรูปข้อมูลผิด reason = "INVALID" + details.fields
4. `withEventLock` ตรวจ E ไม่พบ ⇒ Error("EVENT_NOT_FOUND") (updateEvent/setEventStatus เดิม throw P2025 ของ Prisma) · 55P03 ⇒ Error("BUSY")
5. ยืนยันจากโค้ด: zod ของ si (`CTX` ใน sellable-impl.ts · `channel: z.enum(SELL_CHANNELS)` + actor discriminated union) **ยอม** `ctx.channel = AGENT_PORTAL` กับผู้กระทำ STAFF (ไม่มีกฎผูกช่องทางกับผู้กระทำ) — ไม่ได้แก้ zod

## หนี้ / ข้อควรรู้รอบถัดไป
- a2: `updateTicketType{quota}` ยังไม่ขอ E (ตามใบ) · `syncSingleSessionTx` ยังนับ "รอบเดียว" รวม CANCELLED (นิยามใหม่ = a2)
- markPaid บนอีเวนต์ที่ยกเลิก · archivedAt ยังไม่มีเส้นใดดู (K1.4/K6 · ใบ §5.2)
- ช่วง deploy ที่โค้ดเก่ายังรัน: createOrder เดิม (max+1) อาจได้ P2002 แบบเดิม = ยอมรับ (ใบ §5.3)
- `lines[].rowIds` ลบใน K1.7 (ใบ §9)

## รอบแก้เดียว (ผู้คุม · ข้อสอบ r1 4130f6b38 · 55 ข้อ · ผลตรวจโค้ด ecd8ca1ab)
- **MAJOR-1 (C-11)** `sellable-impl.ts` capacityRowsOf: ถอยการรับอาร์เรย์ · ส่งอาร์เรย์ ⇒ throw (ถอนจุดเบี่ยงข้อ 2 ข้างบน)
- **MAJOR-2 (ทางเลือก ก)** `service.ts` legacyOrderNoTx: หลังได้เลข ค้นจุดเดียวบนดัชนี unique (unitId, orderNo) · มีอยู่แล้ว ⇒ `UPDATE SellCounter SET seq = max ของวัน + 1` ในธุรกรรมเดียวกันแล้วใช้ค่านั้น (ทางปกติไม่สแกน) · cast `::bigint` + กรองส่วนท้าย ≤ 9 หลัก (MINOR-9) — ⚠️ ทางซ่อมนี้ยังไม่มีข้อสอบ (ผลตรวจเสนอข้อ "SellCounter seq 5 + แทรก TO-…-0006 ⇒ ได้ 0007")
- **MINOR-1 (SR-3)** `quota.ts` ensureStarRowsTx: ตั้ง = Σ คงไว้ · เขียนเฉพาะเมื่อค่าต่าง (ไม่ bump version เปล่า — addTicketType ยอด 0 ไม่เขียนรอบแล้ว) · ยอดเดิม + ยอดแถวใหม่ ≠ Σ ⇒ `logOps("WARN", "ticket.counters", …, {tenantId, detail: session ค่าก่อน→หลัง})` · logOps ใช้ connection แยก ⇒ ถ้าธุรกรรมขายล้มภายหลัง บันทึกยังอยู่ (= "ตรวจพบ" ไม่ใช่ "ซ่อมแล้ว") 
- **MINOR-5** `quota.ts` `SELL_GROUP: Record<SellChannel, QuotaGroup>` (TS บังคับครบ) + `LEGACY_GROUP` STAFF/ONLINE
- MINOR อื่นที่แก้: MINOR-3ก setEventStatus/updateEvent ใช้ `updateMany` กรอง tenant+unit + ตรวจ count · MINOR-6 cancelOrderInTx ใช้ `orderGroupTx` · MINOR-8 setChannelQuota เรียก i1c ครั้งเดียว (INSERT VALUES ค่าที่คำนวณ) · MINOR-10 หัวไฟล์ quota.ts ลำดับล็อก (E · 2c ก่อน INSERT 2b)

## หนี้ (จากผลตรวจ · ไม่แก้รอบนี้)
- **อีเวนต์ถอยเป็น DRAFT ยังขายผ่าน si ได้** (`eventClosed` นับแค่ ENDED/CANCELLED) — si = STAFF อย่างเดียวตอนนี้ · **ต้องปิดก่อน K1.3 เปิด PUBLIC**
- markPaid บนอีเวนต์ที่ยกเลิก (K1.4/K6) · `archivedAt` ไม่มีเส้นใดดู (K1.4/K6)
- reserveInTx CONVERT/RELEASE ล็อกแถวกลุ่มของ ctx ไม่ใช่ของ hold และไม่ตรวจ r1b ⊆ แถวที่ล็อก (MINOR-2 · แก้ตอนเปิดตะกร้าแปลง/ปล่อย)
- UI เดิม (`ticket/actions.ts` ไฟล์ต้องห้าม a1) ยังไม่จับ `BUSY` / `EVENT_NOT_FOUND` จาก setEventStatus/updateEvent/addTicketType ⇒ b1
- setChannelQuota ไม่ตรวจสิทธิ์ในบริการ (ตามใบ) ⇒ b1 ตรวจ `ticket.quota.edit` · แนะนำคืน {sold, held} ของแถวที่ลบให้จอยืนยัน
- อีเวนต์ไม่มีรอบเลย ∥ setEventStatus (MINOR-4ง) · cancelOrderInTx ชุดรอบเปลี่ยนหลังอ่านซ้ำ ⇒ STATE_CONFLICT (MINOR-11 · K1.4)
- migration บล็อกนับใหม่ไม่ปลอดภัยถ้ามีผู้ขายพร้อมกัน · DELETE แถวชื่อดิบทิ้งค่าตั้ง · ซาก (null,"*") (MINOR-7) ⇒ ตัวกันก่อนขึ้นจริง §8 ของผลตรวจ
- CC ORACLE-EDIT K1.1 ข้อ 3 "บวกยอดเข้า" → "ตั้ง = Σ (+ บันทึกเมื่อซ่อม)" (ผู้คุม)
