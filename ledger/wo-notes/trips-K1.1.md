# wo-notes — TRIPS K1.1 (ตั๋ว V2: migration + backfill + ตัวนับ + sellable STAFF/PAY_NOW + ตัวกวาด) · ผู้สร้าง · 11 ธ.ค. 2569

กิ่ง `wip/trips-k1.1` · ทรี `/root/projects/shark-trips-l3` · ฐาน QC เลน l3 ลง migration `20270211010000_ticket_v2` แล้ว (deploy + generate)

## ผลตรวจเอง
- `qc-trips-k1.1` **114/116** · SKIP 0 · NOTBUILT 0 · แดง 2 = ข้อสอบขัดกันเอง (ดูหัวข้อ "ข้อสอบที่คิดว่าผิด") · log `/root/trips-runs/k11/builder-suite2.log`
- ชุดตั๋วเดิมไม่แก้: `qc-ticket-cancel` 10/10 · `qc-ticket-money` 6/6 · `qc-ticket-public` 24/24
- typecheck (typecheck-studio l3): 0 error

## ไฟล์
- ใหม่: `prisma/migrations/20270211010000_ticket_v2/{migration.sql,down.sql}` · `src/lib/modules/ticket/{quota,sellable-impl,numbering,snapshot,jobs,index}.ts` · `src/lib/core/settings/defs/ticket.ts`
- แก้: `prisma/schema/ticket.prisma` (5 model + คอลัมน์ + คอมเมนต์ SQL มือ) · `ticket/service.ts` (เฉพาะ createEvent · updateEvent · setEventStatus · addTicketType · updateTicketType · createOrder · cancelOrder · eventSummary · listPublicEvents) · `core/scope.ts` (5 model) · `core/permissions.ts` (2 สิทธิ์) · `core/settings/{index,service}.ts` · `platform/sellables.ts` (บรรทัด TICKET) · `platform/minute-jobs.ts` (งาน `ticket.expireHolds`)
- ไม่แตะ: markPaid · checkIn · getPublicEvent · getPublicOrder · promptpayForOrder · deactivateTicketType · archiveEvent · genCode · orderNo max+1 · ไฟล์ต้องห้าม §5 ทั้งหมด

## การตัดสินใจนอกใบ
1. **สูตร I-1 = ฟังก์ชัน SQL `ticket_v2_i1(tenant, unit, session, type)`** (CREATE OR REPLACE ใน migration ก่อนบล็อก backfill · down.sql DROP) — ตัวเดียวที่ backfill · สร้างแถว (type,"*") ตอนขาย (`quota.ensureStarRowsTx`) · ตัวอ่านที่ยังไม่มีแถว (`i1CountsTx`) ใช้ร่วม (ตามคำสั่ง "ไม่คัดลอกสามที่") · ตัวอย่างก่อนหน้า: liveaboard มีฟังก์ชันใน migration
2. **การนับตั๋วเข้ารอบ (attribution)**: ตั๋วนับเข้ารอบของตัวเองเมื่อรอบนั้นเป็นของอีเวนต์ของ *ประเภท* · ไม่งั้น (sessionId NULL / รอบของอีเวนต์อื่น เช่น O6 ของฟิกซ์เจอร์) นับเข้ารอบเริ่มต้นของอีเวนต์ของประเภท — ทำให้ BF-6/7 (นับที่ประเภท) กับมติ 2.1 (ผูกรอบตาม eventId ของแถว) อยู่ด้วยกันได้
3. backfill ข้อ 1 สร้างรอบเฉพาะอีเวนต์ที่ **ยังไม่มีรอบเลย** (NOT EXISTS + ON CONFLICT) — ตามมติ 2.2 "ไม่มีเส้นใดสร้างรอบที่ 2" · backfill ข้อ 3 สร้างแถว (type,"*") ที่รอบเริ่มต้น + รอบอื่นของอีเวนต์เดียวกันที่มีตั๋วของประเภทนั้น · ข้อ 4–6 นับใหม่เฉพาะแถวที่ประเภท/รอบ/อีเวนต์ยังอยู่ และเขียนเฉพาะแถวที่ตัวเลขต่าง (BF-14: แถวกำพร้าของชุดเก่าที่ลบร้านแล้วไม่ถูกแตะ)
4. สร้างรอบเริ่มต้นตอนขาย (L1) ใช้ SQL รูปเดียวกับ backfill ข้อ 1 + ผูก sessionId NULL ของออเดอร์/ตั๋วของอีเวนต์ (ข้อ 2) ในธุรกรรมเดียว — ให้ backfill รันซ้ำบนข้อมูลที่โค้ดเขียนแล้วไม่เปลี่ยนอะไร
5. สำเนา `TicketType.sold`: ±n ตามมติ 2.10 · **เมื่อเพิ่งสร้างแถว (type,"*") ในธุรกรรม** ซิงก์สำเนา = Σ(sold+held) ก่อน ±n (ข้อมูลเก่าที่สำเนาเพี้ยน · C-5)
6. `TicketHold.lines` = `[{ ticketTypeId, paxTypeId, qty, rowIds }]` — `rowIds` = แถวโควตาที่ตัวนับแตะตอนถือ ((type,"*") · (type,ch) · (null,ch)) ให้ปล่อย/แปลง/คืนแตะแถวเดียวกันแม้มีแถวช่องทางเกิดทีหลัง · ไม่มี rowIds (ฟิกซ์เจอร์) ⇒ ใช้แถว (type,"*")
7. confirm ซ้ำ (hold ผูก orderId แล้ว) = คืน BookingRef เดิม **publicToken ""** (ค่าดิบคืนครั้งเดียว · ไม่มีที่เก็บคีย์กันซ้ำของ confirm บน TicketOrder ⇒ กันซ้ำด้วยสถานะ hold) · คีย์ต่างบน hold เดียวกันก็ได้ผลเดิม
8. ลำดับใน confirm: 1a → 1b (ล็อก) → 2a CAS hold (ผูก orderId) → 2c SellCounter → 2b INSERT ออเดอร์/ตั๋ว (แถวใหม่ ไม่มีใครรอ) · confirm ไม่ล็อก 1b′ (ไม่เขียนสำเนา)
9. ธุรกรรมของเส้นใหม่ (sellable · ตัวกวาด) ส่ง `{ maxWait: 20s, timeout: 60s }` (ไม่ส่ง isolationLevel) · เส้นเดิม createOrder/cancelOrder ใช้ withTx เดิม (ค่าเริ่ม Prisma) — X1/PC-6 ผ่าน
10. sellable `hold`/`finalizeInTx` รับบรรทัดเดียวต่อครั้ง (TicketHold มี sessionId เดียว) · `quote` รับ ≤ 10 บรรทัด · `hold.basketId`/`holdMinutes` ⇒ VALIDATION
11. แถวช่องทางของเส้นเดิม: createOrder ตัด (type,ch)/(null,ch) ตามช่องทางออเดอร์ · cancelOrder คืนแถวช่องทางเดียวกัน (STAFF→COUNTER · ONLINE→WEB) แบบเข้มงวด (sold < n ⇒ STATE_CONFLICT)
12. `scope.ts`: 5 model ใหม่วางต้น `MODULE_SCOPES` (แบบ PosShift) — ตัวตัดคอมเมนต์ของ MG-17 กินช่วง :354–:729 (ข้อความ `/m/`+ดาว ในคอมเมนต์ Customer) ทำให้มองไม่เห็นแถวที่วางในกลุ่ม Ticket เดิม
13. ข้อความใหม่ (ไทยภาษาคน): เส้นเดิม "กรุณาเลือกรอบ" (มติ 2.2) · sellable ใช้ MESSAGES/REASON_TH ใน sellable-impl.ts (PUBLIC_NOT_ENABLED · PAY_NOW_ONLY · TICKET_LADDER_NOT_SUPPORTED ฯลฯ)

## ข้อสอบที่คิดว่าผิด (หยุดข้อนั้น · ไม่แก้ข้อสอบ)
- **BF-16** คาด Q3 ก่อน backfill = {T1a, T1b} แต่ฟิกซ์เจอร์ร้าน C ตั้ง `T7.sold = 9` ขณะตั๋วจริง (ไม่สนใจ hold) = 4 ⇒ Q3 ของ q.sql (`HAVING t.sold <> count(...)`) ต้องคืน T7 ด้วยก่อน backfill — ได้ [T1a, T1b, T7] · ส่วน "หลัง" = [T1b] ตรง · ไม่ขึ้นกับโค้ดผู้สร้าง (คิวรี Q3 รันกับฟิกซ์เจอร์ก่อนบล็อก)
- **E-9** ตั้ง `ticket.cancel.refund` (K5) ที่ชั้น DEPARTURE แต่ E-3 (และ TD K5 "SHOP · PRODUCT") บังคับ chain K5 = [UNIT, PRODUCT] ⇒ setSettings ตอบ SCOPE_NOT_ALLOWED เสมอ · ส่วน refsFor PRODUCT/DEPARTURE ของข้อเดียวกันผ่านก่อนถึงจุดนี้ · ตั๋วไม่มีคีย์ใดมีชั้น DEPARTURE ใน K1.1 (tripEntitiesWithRows ฝั่ง DEPARTURE ของตั๋วเขียนไว้แต่ไม่มีแถวให้เห็น)

## หนี้ / สิ่งที่ K1.2 ต้องรู้
- จอร้านยังอ่าน `TicketType.quota/sold` ตรง (สำเนา) — ย้ายจอไปอ่าน `sessionCounters` ก่อนเปิดรอบที่ 2 แล้วหยุดเขียนสำเนา (ORACLE-EDIT CC L-12)
- ความหมาย quota เมื่อหลายรอบ (ตอนนี้ updateTicketType ทับ quota แถว (type,"*") ทุกรอบ) · ซิงก์ updateEvent/setEventStatus ทำเฉพาะอีเวนต์รอบเดียว · นิยามรอบเริ่มต้น = startsAt = TicketEvent.startAt
- **สร้างแถวช่องทาง (type,ch)/(null,ch) ต้องตั้ง sold เริ่มจากการนับออเดอร์ของช่องทางนั้นที่มีอยู่** — ไม่งั้น cancelOrder ของออเดอร์เก่าจะคืนแถวช่องทางไม่ได้ (STATE_CONFLICT) · ไม่มีสูตรนับแถวช่องทางใน I-1
- คำสั่งตั้ง capacity/โควตาต้องใช้ลำดับล็อก 1a → 1b → 1b′ แบบ updateTicketType
- อีเวนต์ที่ไม่มีรอบเลย (แทรก SQL ก่อน K1.1) ตัวอ่าน eventSummary/listPublicEvents ใช้สำเนา TicketType (ไม่มีรอบให้ I-1 นับ) จนมีการขายครั้งแรก (สร้างรอบ)

## สิ่งที่ K1.3 ต้องรู้
- รับเงินของออเดอร์ sellable: ล็อก 1a → 1b (แถวใน `TicketHold.lines[].rowIds`) → 1b′ → CAS hold ACTIVE→CONVERTED → `applyHoldLinesTx(…, "CONVERT")` (สำเนาไม่เปลี่ยน) → PENDING→PAID · ตัวอย่างเดียวกันอยู่ใน `expireSessionHoldsTx` (สาขา PAID)
- markPaid เดิมไม่แปลง hold — ตัวกวาดแปลงให้เมื่อหมดเวลา (BLOCKER-2) ⇒ ระหว่างนั้นที่อยู่ใน held · K1.3 ควรแปลงทันทีในเส้นรับเงิน
- PUBLIC ยังปิด (PUBLIC_NOT_ENABLED) · capKey/เพดานถือ basket: · outbox `ticket.order.created/cancelled` + ลงทะเบียน 3 ที่ · confirm ด้วยวิธีจ่ายอื่น
- `finalizeInTx` อ่านค่าตั้ง (`resolveSettings`/quote) ด้วย connection แยกระหว่างธุรกรรมของผู้เรียก (อ่านอย่างเดียว) — ตอนเปิดตะกร้าจริงควรโหลดนโยบายก่อนเปิด tx (แบบ trips loadCapacityPolicies)
- ⚖️ K7 แสดงใน quote แล้ว แต่บิล POS ของ markPaid ยังคิด VAT ปกติ — ห้ามแสดงผล K7 ต่อลูกค้าจนบิลรองรับ · K14 365 วันรอเจ้าของ/ที่ปรึกษา (OQ-K6)

## ความเสี่ยงที่ยังไม่มั่นใจ
- cancelOrderInTx อ่านออเดอร์/ตั๋ว/hold แบบไม่ล็อกเพื่อรู้ชุดรอบ แล้วอ่านซ้ำหลังล็อก 1a — ถ้ารอบของออเดอร์เปลี่ยนระหว่างนั้น (MOVE · K1.4) ยังไม่มีการตรวจชุดแถวเปลี่ยน/BUSY (K1.1 ไม่มีเส้นย้ายรอบ)
- markPaid ไม่ถือ 1a: สถานะ PENDING→PAID เปลี่ยนได้ระหว่าง cancelOrder ถือล็อก — cancelOrder อ่านสถานะซ้ำหลังล็อก (wasPaid) และ claim ด้วย CAS `status <> CANCELLED` ⇒ ถ้า markPaid commit หลังอ่านซ้ำแต่ก่อน claim จะยกเลิกออเดอร์ที่เพิ่ง PAID โดย wasPaid = false (ไม่ void บิล POS) — **เหมือนพฤติกรรมเดิม** (เดิมอ่านก่อน claim เช่นกัน · markPaid มี MA7 ตรวจซ้ำแล้ว void บิลเอง)
- ตัวกวาดใช้ `client.$transaction` ต่อรอบ · ถ้า pool เต็มจะล้มเป็น failed ของรอบนั้น (รอบหน้าลองใหม่)

## รอบแก้เดียว (ผู้คุม · ข้อสอบ r2 c4403ca42 · 129 ข้อ)
- **MAJOR-1 (R2-7)** `quota.ts cancelOrderInTx`: อ่านสถานะออเดอร์ด้วย `FOR UPDATE` แล้วใช้ wasPaid/onlyPending จากผลนั้น — **วางหลัง 2a (CAS hold) ก่อนเขียนตัวนับใด ๆ** ไม่ใช่ก่อน 2a ตามคำสั่ง เพราะล็อกแถวออเดอร์ (2b) ก่อน hold (2a) ขัดลำดับ §D.5 · ออเดอร์ไม่มี hold = อ่านทันทีหลัง 1b′ (ตรงคำสั่ง) · มี hold แล้วสถานะไม่ผ่าน (PAID + onlyPending / CANCELLED) ⇒ throw ย้อนการปล่อย hold (REQUIRES_APPROVAL / STATE_CONFLICT) · R2-7 ได้ CANCELLED + บิล VOIDED + ตัวนับ 0
- **MINOR-1 (R2-2 R2-3)** `ensureStarRowsTx`: บวก sold/held ของแถวที่สร้าง (RETURNING) เข้า `TicketSession` คำสั่งเดียว (ทั้งรอบเพิ่งสร้างและรอบเดิม)
- **MINOR-2 ไม่ได้ทำ** — `dueAt = hold.expiresAt` ขัดข้อสอบ S-10 r2 :1200 (`dueAt = now ของ confirm + K1` · OC-12) ลองแล้ว S-10 แดงและลาก S-11 S-12 S-13 T-3 แดงตาม ⇒ คงค่าเดิม รอผู้คุมตัดสิน (ORACLE-EDIT S-10/OC-12 หรือถอน MINOR-2) · โค้ดที่ต้องแก้ = บรรทัดเดียว `sellable-impl.ts` confirm `dues[0].dueAt`
- **MINOR-3** `SET LOCAL lock_timeout = '5s'` ต้นธุรกรรมของเส้น sellable (`inTx`: hold · confirm · cancel) และธุรกรรมต่อรอบของตัวกวาด (`jobs.ts`) · เพิ่มเอง: 55P03 ในเส้น sellable ⇒ `BUSY` (ไม่ throw ตาม CC §C ข้อ 5) · ตัวกวาด ⇒ failed ของรอบนั้น
