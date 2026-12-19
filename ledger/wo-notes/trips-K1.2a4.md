# K1.2 a4 — บันทึกผู้สร้าง (หยุดเขียนสำเนา `TicketType.sold` + 1b′ FOR SHARE · commit เดียว)

> ฐาน `6c4f8d8ed` (ข้อสอบรอบ 0) · ใบ `trips-briefs/K1.2-current.md` §8.3 · รายการ ORACLE-EDIT `wo-notes/trips-K1.2a4-oracle.md` (ผู้คุมอนุมัติ)

## ทำอะไร
- `quota.ts`: ลบ `copyAddTx` / `copyResyncTx` และผู้เรียกทุกจุด (applySaleTx · applyHoldLinesTx · lockForSaleTx · cancelOrderInTx · expireSessionHoldsTx) · `lockTypesTx` = `FOR SHARE` · เพิ่ม `lockTypesForUpdateTx` (`FOR UPDATE`) · `TypeRow`/`TYPE_COLS` ไม่มี `sold` แล้ว (typecheck บังคับว่าไม่มีผู้อ่าน) · `starTotalsTx` อีเวนต์ไม่มีรอบ ⇒ I-1 ตาม OC-3 (ตั๋วไม่ VOID ของออเดอร์ PENDING|PAID ที่ไม่ผูก hold ACTIVE · held 0 · quota = TicketType.quota · คิวรีเดียวต่อชุดประเภท)
- `sessions.ts`: setChannelQuota / createSessions / setTypeQuota คงล็อก 1b′ (ตอนนี้ FOR SHARE) แต่ไม่ซิงก์สำเนา · `setTypeDefaultQuota` ใช้ `lockTypesForUpdateTx`
- `service.ts`: `updateTicketType{quota}` ใช้ `lockTypesForUpdateTx` · `deactivateTicketType` คงเดิม (UPDATE ธรรมดา · มติผู้คุม OC-5) · `listPublicEvents` ตัวสำรองไม่อ่าน `t.sold` (0 · starTotalsTx คืนทุกประเภทอยู่แล้ว)
- `index.ts`: ถอด `setChannelQuota` (MINOR-12) — ใน src ไม่มีผู้ใช้ (จอ/actions ใช้ `setChannelQuotaAs`)
- `sellable-impl.ts`: แก้คอมเมนต์อย่างเดียว
- ไม่มี migration · คอลัมน์ `sold` คงอยู่

## ตัดสินเอง
- คงการเรียก `lockTypesTx` (FOR SHARE) ในคำสั่งรอบของ a1/a2 แม้ไม่มีสำเนาให้ป้องกันแล้ว — เพื่อไม่เปลี่ยนพฤติกรรมผู้รอล็อกที่ชุด a1/a2 ตรวจ (ตัวขวาง FOR UPDATE ยังขวาง SHARE)
- ORACLE-EDIT a1 :207 (`copy.set`) ไม่ลบ (รายการเขียนว่า "ลบได้" — เลือกไม่ลบเพื่อแก้น้อยที่สุด) · a2 :627 ข้อความ ทำ
- CC ข้อ 8 อยู่ที่ :229 (ไม่ใช่ :226 — บรรทัดเลื่อน) ข้อความตรงรายการ

## ขอเพิ่ม (ไม่ได้แก้เอง)
- `qc-trips-k1.1.mts` BF-14 (:914) แดงโดยชอบ: บล็อก backfill ของ migration `ticket_v2` ข้อ (6) (`migration.sql:230–236`) ยัง `UPDATE "TicketType" SET sold = Σ` และ `snapOf` (:738) ใส่ `TicketType.sold` ใน json เทียบ ⇒ หลัง a4 ฐานเลนมีสำเนาค้าง (ไม่มีผู้เขียน) บล็อกจึงเปลี่ยนสำเนา (จำนวนแถวรอบ/โควตาเท่าเดิม 60/15) · เสนอ: `snapOf` types เลือก `id, quota` (ตัด `sold`) หรือเทียบ json ไม่รวม types.sold

## รอบแก้เดียว (ผู้ตรวจโค้ดอิสระ · ผ่านมีเงื่อนไข · ไม่มี BLOCKER)
- BF-14 ORACLE-EDIT (ผู้คุมอนุมัติ): `snapOf` คง `sold` (BF-10/BF-12 ใช้) แต่ `json` ที่ BF-14 เทียบตัด `sold` ของ types · k1.1 129/129 (ทางแรก "เลือก id, quota" ทำ BF-10/12 แดง ⇒ ย้อน)
- `starTotalsTx` ทางสำรอง (ไม่มีรอบเริ่มต้น — ไม่มีรอบเลย หรือมีรอบแต่ไม่มีรอบใดเริ่มตรง startAt — และประเภทไม่มีแถว (type,"*")): held = Σ qty ของ TicketHold ACTIVE (ร้าน/หน่วยเดียวกัน) · เดิม held 0 ⇒ remaining เกิน
- ข้อสอบเพิ่มในชุด a4: C-7 (held ในทางสำรอง · แดงก่อนแก้ [10,2,8] ≠ [10,5,5]) · C-8 (ออเดอร์ CANCELLED/ตั๋ว VOID) · C-9 (หน่วยอื่น/hold ไม่ ACTIVE) · S-1 จับการเขียนสำเนาแบบ inline (SQL + prisma · มีตัวควบคุม regex) · L-2 เพิ่มเส้นตัวกวาด expireHolds (FOR SHARE FREE · FOR UPDATE LOCKED)
- คอมเมนต์: `ticket.prisma` `/// @deprecated` (ไม่เปลี่ยน schema) · `ticket/actions.ts:11`

## หนี้ (ยังไม่ทำ)
- (ก) ผู้คืน object TicketType เต็มแถวที่ยังมี `sold` ค้าง (`service.ts` listEvents / getEvent / listAdmissions / eventSummary — findMany/include ไม่ระบุ select) ⇒ เปลี่ยนเป็น select ระบุคอลัมน์ แล้ว DROP COLUMN `sold` ภายหลัง
- (ข) มีมาก่อน a4: `ensureStarRowsTx` อ่าน `TicketType.quota` ก่อนได้ 1b′ · `setTypeDefaultQuota(NONE)` ไม่ขอ 1a
- (ค) MultiXact จาก FOR SHARE (ผู้ถือ SHARE หลายรายบนแถวประเภทเดียว) ยังไม่วัด
- (ง) mutant ลำดับล็อก `updateTicketType` (lockTypesForUpdateTx ก่อน lockSessionsTx) ยังไม่มีข้อสอบจับ

## ผล
- ดูรายงานผู้สร้างในรอบนี้ (ชุด a4 16/16 · เพื่อนบ้าน · typecheck)
