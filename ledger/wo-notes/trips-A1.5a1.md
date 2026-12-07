# wo-notes · TRIPS A1.5a1 — ผู้สร้าง รอบ 1 (4 ธ.ค. 2569 · เลน l4 · `wip/trips-a1.5`)

ฐาน 00c13bb9d · commit โค้ด 95b89bf15 · ใบ `ledger/trips-briefs/A1.5.md` รอบ a1 (§10 มติ 15 ข้อชนะ) · ผลรัน `/root/trips-runs/l4-a15a1-b1/`

## สิ่งที่สร้าง
| ไฟล์ | งาน | งบ (ใบ/ตัวช่วยเลน) | จริง |
|---|---|---|---|
| `prisma/migrations/20270203000000_agency_a15/migration.sql` + `prisma/schema/agency.prisma` | §2.1 + มติ §10 ข้อ 8 (reference ปฏิเสธรูปเบอร์มือถือไทย) · schema 4 ช่อง nullable + คอมเมนต์ SQL มือ (CHECK 8 ชื่อ + ดัชนี partial) | +40 −0 | +32 −0 (25 + 7) |
| `src/lib/modules/trips/agent-ledger-core.ts` (ใหม่ · บริสุทธิ์ · import `./money-math` อย่างเดียว) | ตารางชนิด/เครื่องหมาย · `creditDecision` · `initialAgencyBookingStatus` · `chargeEntriesOf` · `cancellationOf` · `splitSeatItems` · `agentLedgerEntityId` (sha256 บริสุทธิ์ในไฟล์ แบบ money-core — ไม่ import node:crypto) · `referenceOk` · `AGENCY_CONFIRM_ENABLED` · ข้อความ | +220 | +177 |
| `src/lib/modules/trips/agent-ledger.ts` (ใหม่) | `postAgentLedgerInTx` (facade · 4 ชนิดของร้าน) · `postBookingLedgerInTx` (ภายใน trips สำหรับ a3/a4 · ไม่อยู่ index) · คำอนุมัติ §1.10 (`requestAgentLedgerApproval` + ใช้ครั้งเดียวใต้ 2f) · `agentLedgerFactsOf` · `agentLedgerPageOf` · `agentOverdueOfTx` · ตัวแยก 23505 | +300 | +289 |
| `src/lib/modules/trips/jobs.ts` | `runAgentLedgerReconcile(now, opts?)` B1 B2 B3 L1 L11 L4_BOOKING_SUM | +70 −4 | +60 −0 |
| `src/lib/modules/trips/index.ts` | บล็อก `// TRIPS A1.5 ▸ … ◂` 5 ฟังก์ชัน + ชนิด | +20 −2 | +8 −0 |
| `src/lib/platform/minute-jobs.ts` | `agency.ledgerReconcile` everyMinutes 1440 · cadence daily · vpsOnly | +10 −1 | +8 −0 |

ไม่แตะไฟล์ห้ามแตะ (S-2 เขียว) · ไม่มีเส้น import ใหม่ (trips → approval เดิม) · ไม่ลงบัญชี V2 · ไม่มี UPDATE/DELETE สมุดในโค้ด

## ลำดับล็อกตามที่สร้าง (§4.1 §4.2)
`postAgentLedgerInTx` → `writeLedgerInTx` (`agent-ledger.ts`):
1. L0 `AgentAccount` ร้านเดียวกัน ไม่ล็อก — `agent-ledger.ts:130` (ไม่พบ ⇒ NOT_FOUND ก่อนสร้างหัวสมุด) · หน่วยของรายการต้องเป็นของร้าน (อ่าน `BusinessUnit`)
2. หัวสมุด lazy `INSERT … ON CONFLICT DO NOTHING` — `:137`
3. **2f** `SELECT … FROM "AgentBalance" … FOR UPDATE` (ผูก tenantId · 0 แถว ⇒ INTEGRITY) — `:140`
4. กันซ้ำทุกคีย์ของชุด (ทั้งร้าน) — `:144` · ครบ+ตรงทุกช่อง ⇒ replayed (ไม่มี seq ใหม่) · บางส่วน/ช่องต่าง/คนละเอเจนซี่ ⇒ IDEMPOTENCY_CONFLICT
5. ตรวจ seq ล้ำหัวสมุด (`seq > lastSeq` มีอยู่ ⇒ INTEGRITY + OpsEvent ERROR) — `:150`
6. `guard(before)` ใต้ 2f (มติ §10 ข้อ 12) — `:153`
7. คำอนุมัติ (เรียงตาม id): `requestBindings` `:185` → entityId/ชนิด/หน่วย/ยอดตรง → `lastDecisionOf` ผู้อนุมัติ ≠ ผู้บันทึก `:191` → advisory `approval:<id>` (คลาส `trips.booking.v1` เดียวกับ booking.ts) `:193` → หาแถว audit `:194` → เขียน `agency.approval.consumed` `:196`
8. UPDATE หัวสมุดคำสั่งเดียว (`version` เข็มขัด) — `:159`
9. INSERT n แถว `ON CONFLICT ("tenantId","idempotencyKey") DO NOTHING RETURNING` — `:169` (คืนไม่ครบ ⇒ IDEMPOTENCY_CONFLICT · 23505 ของ `_agentAccountId_seq_key` ⇒ INTEGRITY + OpsEvent ERROR · อื่น ⇒ โยนต่อ)

งานกระทบยอด (`jobs.ts`): อ่านไม่ล็อกทีละหน้า 200 บัญชี (`ORDER BY md5(id ‖ วัน), id` keyset วนจนหมด) → บัญชีที่สงสัยตรวจซ้ำใน tx อ่าน `AgentBalance … FOR SHARE` (`jobs.ts:973`) → OpsEvent ERROR ครั้งเดียวต่อ (กฎ, บัญชี[, การจอง], วัน UTC ของ now) (`jobs.ts:981–986`) · ไม่เขียนสมุด/หัวสมุด

## ผลรัน (JSON_SUMMARY ใน `/root/trips-runs/l4-a15a1-b1/summary.txt`)
- `qc-trips-a1.5a1` **82/83** — แดง J-5 = **ข้อสอบ (เวลา)** ดูด้านล่าง · Q-1 PREMIG บนฐานเลน = 0 ทุกบรรทัด ยกเว้น accounts_without_head 1 (ตัวเขียนสร้างหัวสมุดให้ — L-14 เขียว)
- `qc-trips-a1.1` **121/125** — M-1 (โฟลเดอร์ `agency_a14` — ไม่เกี่ยวกับงานนี้: `fromA14Lane` ของโฟลเดอร์นั้นคืน false เพราะ A1.4 อยู่ใน session/trips แล้ว — โฟลเดอร์ agency_a15 ของใบนี้ไม่อยู่ในรายการแดง · ไม่ได้รันที่ฐาน 00c13bb9d เพื่อยืนยันว่าแดงอยู่ก่อน) · S-9 S-10 S-11 = **ต้อง ORACLE-EDIT §2.4** (สามข้อนี้ยังไม่เรียก `fromA15Lane` — ไฟล์ที่ติดคือไฟล์ของใบ A1.5 ที่ `fromA15Lane` ยืนยันว่าอยู่ในตาราง/งบ = true ทุกไฟล์ รวมทั้งไฟล์ข้อสอบ `qc-trips-a1.5a1.mts`/`trips-lane-a15.mts`)
- `qc-trips-a1.4a1` 120/120
- `qc-trips-a1.4a2` 133/133
- typecheck 0 · fitness 54/54 (F5.1 baseline 54 ไม่เพิ่ม) · prisma migrate deploy (ฐาน QC เลน l4) สำเร็จ · M-9 drift = ไม่มีคำสั่งที่แตะ AgentLedgerEntry (ดัชนี partial ไม่ถูกเสนอ DROP)

### J-5 — ข้อสอบผิดเรื่องเวลา (ไม่ใช่โค้ด)
J-5 ตั้ง `t2 = Date.now() − 500` แล้วนับรายงานของบัญชี b2 หลัง t2 ⇒ แต่ข้อก่อน (J-4) เพิ่งเขียนรายงาน "วันถัดไป" ของ b2 ภายใน ~100 ms ก่อนหน้า (ฐาน RTT ~10 ms · นาฬิกาฐานต่างเครื่อง ~4 ms) ⇒ รายงานของ J-4 ตกในหน้าต่าง 500 ms เสมอ (แดง 3/3 รอบ)
หลักฐาน: สำเนาข้อสอบนอก repo (`/root/trips-runs/l4-a15a1-b1/j5diag.mts` — แก้เฉพาะ J-5: พิมพ์เหตุการณ์ในหน้าต่างก่อนรัน แล้วรอ 1 วินาทีก่อนตั้ง t2) ⇒ เหตุการณ์ที่ติด = `agency.ledgerReconcile: B2 <b2>` ของ J-4 (สร้างก่อนรันร้าน K) · หลังรอ 1 วิ **83/83** · ข้อเสนอ: J-5 ตั้ง t2 หลัง sleep ≥ 1 วิ (หรือกรองด้วยวันใน detail `@<วันของ later>`)

## การตัดสินใจ/เบี่ยง (ผู้คุมตรวจ)
1. **CHECK reference** เพิ่ม `regexp_replace("reference", '[-.]', '', 'g') !~ '^0[689][0-9]{8}$'` ตามมติ §10 ข้อ 8 (เกินข้อความ §2.1) · ตัวเขียนใช้กติกาเดียวกัน (`referenceOk`) ⇒ `VALIDATION REFERENCE_FORMAT field reference`
2. **ผล `runAgentLedgerReconcile`** = `{ ok: true, checked, drift, failed (จำนวนบัญชีที่ตรวจซ้ำล้ม), more }` — เติม `ok: true` เพราะ J-1 ใช้ `V()` ที่ต้อง `ok === true` (ใบ §5.3 ให้ `{checked, drift, failed}`)
3. **guard** รับได้ทั้ง `opts.guard` (อาร์กิวเมนต์ที่ 4) และ `input.guard` — มติ §10 ข้อ 12 ไม่บอกตำแหน่ง · ข้อสอบรอบ 1 เลือกแล้วตัดอีกทางได้
4. **ตัวเขียนปฏิเสธช่องที่ไม่ใช่ของชนิด** (PAYMENT มี approvalId/reason · ADJUSTMENT มี tender ฯลฯ) ⇒ `VALIDATION REFS field` · ช่องไม่รู้จัก ⇒ `VALIDATION field` · ADJUSTMENT ต้องมี `reason` ไม่ว่าง ≤ 120 (ช่วง 5–120 = a2)
5. ค่าผิดรูป: ยอดไม่ใช่จำนวนเต็ม/เกิน int4 ⇒ `VALIDATION field amountSatang` (ก่อน ZERO/SIGN) · คีย์กันซ้ำต้องเป็น ASCII พิมพ์ได้ไม่มีช่องว่าง 1–200 ตัว · คีย์ซ้ำในชุดเดียว ⇒ VALIDATION
6. เหตุ FORBIDDEN ของคำอนุมัติที่ใบไม่ตั้งชื่อ: `APPROVAL_NOT_APPROVED` (PENDING/REJECTED/ไม่มีคำตัดสิน) · `APPROVAL_MISMATCH` (ชนิด/entityId/หน่วย/ยอดไม่ตรง) · คำอนุมัติร้านอื่น/ไม่มี ⇒ `NOT_FOUND` (ไม่มี details)
7. `requestAgentLedgerApproval`: ADJUSTMENT ยอดมีเครื่องหมายใน entityId (ข้อ 13) · ApprovalRequest.amountSatang = |ยอด| · REFUND ต้องมีหน่วย · ผู้กระทำ STAFF เท่านั้น
8. `createdAt`/`updatedAt` ของสมุด/หัวสมุด = `ctx.now` (นาฬิกาเดียวของ trips) · `actorId` = userId (STAFF) / `system:<job>` (SYSTEM)
9. ตัวกระทบยอดเริ่มจาก `AgentAccount` (ต่อร้าน) — แถวสมุดที่ `agentAccountId` ไม่มีบัญชีจริงเลย (orphan) ไม่ถูกพบ (ตัวเขียนสร้างไม่ได้ · PC-3 ของข้อสอบเป็นแถวดิบแบบนี้) · L4 = ชุด CHARGE (5 ชนิด) ต่อการจอง vs `netToShopSatang` + ชนิดซ้ำ · ยังไม่รวม CANCELLATION (a4)
10. `pendingLedgerDocsOf` (ใบ §5.2 แถว a1) **ไม่ได้สร้าง** — §5.3 ไม่มีสัญญา/ข้อสอบ · facts มี `pendingDocs` (จำนวน) แล้ว · ให้ a2 สร้างพร้อม `pendingAgencyMoneyDocs` (งบ a2 แถว trips +70)
11. `cancellationOf` คืน `{amountSatang, clawbackSatang, commissionStatus, entry | null}` (ยอด 0 ⇒ entry null) · อินพุตใช้ `whtGrossUp` · `clawbackOnCancel` (ข้อสอบส่งชื่อสำรอง `grossUp`/`a23` ด้วย — ไม่ใช้)
12. `creditDecision` คืน `warnings[]` เพิ่ม (ทั้งค้าง+เกินบน WARN_ONLY ⇒ `["OVERDUE","CREDIT_LIMIT_EXCEEDED"]` ตามมติ §10 ข้อ 6 · `warning` = ตัวแรก) · ใบ/มติใช้ชื่อ `OVER_LIMIT` ในข้อ 6 แต่ §1.5 ใช้ `CREDIT_LIMIT_EXCEEDED` — ใช้ชื่อ §1.5

## ยังไม่ได้ยืนยัน / ความเสี่ยง
- **คำอนุมัติอ่านผ่าน facade ระหว่างถือ 2f** (ตามใบ §1.10): `requestBindings`/`lastDecisionOf` ใช้การเชื่อมต่อที่สองของพูล ขณะ tx ถือล็อกหัวสมุด — ภายใต้โหลดสูง (พูลหมดด้วย tx ที่รอ 2f ของเอเจนซี่เดียวกัน) จะรอ maxWait ได้ · ข้อสอบ A-8 (6 พร้อมกัน) เขียว · ทางเลือก: อ่าน ApprovalRequest/ApprovalDecision ผ่าน tx (ต้องให้ผู้คุมอนุญาตอ่านตาราง approval ตรง) หรือย้ายไปอ่านก่อน tx ในบริการ a2
- `logOps` (INTEGRITY) ใช้การเชื่อมต่อแยกเช่นกัน (ทางผิดปกติเท่านั้น)
- fitness "2 โหมด" (§7.4) — รันแค่ `pnpm fitness` (54/54) · ด่านเจ้าของคำสั่งสมุด §5.1 ยังไม่มีใน fitness (ผู้คุมเพิ่ม) — ข้อสอบ S-3 ตรวจแทนแล้ว เขียว
- ชุดถดถอยอื่นของ §7.1 R (a1.2 a1.3 t0.1 p0.1 + 27 ชุด fromA14Lane) ไม่ได้รัน (ผู้เขียนข้อสอบรอบ 1)
- คิวรี §2.2 บนฐานหลัก/prod = ผู้คุม

## รอบ 2 (ผู้สร้าง · มติผู้คุมรอบ 1 รับทุกข้อเบี่ยง · J-5 = ข้อสอบ · a1.1 S-9/10/11 = ORACLE-EDIT · pendingLedgerDocsOf → a2)
- **ลบ SHA-256 เขียนมือ** ใน `agent-ledger-core.ts` · `agentLedgerEntityId` ใช้ `createHash("sha256")` ของ `node:crypto` ในไฟล์ core (ทางเลือก b) — แบบอย่างเดิม: `src/lib/modules/trips/passengers-core.ts:8` (core บริสุทธิ์ import node:crypto · หัวไฟล์ `:5` ระบุ "import ได้แค่ zod · node:crypto (แฮช)") · ไม่มีโค้ด client ใดใน `src/components`/`src/app` import `agent-ledger-core` (grep) · fitness ไม่มีกฎห้าม node:crypto ใน core · ข้อสอบ S-5 อนุญาต node:crypto · (WIP 99f29381e)
- M-1 ของ a1.1: ข้อนี้สร้าง `newMigs` = โฟลเดอร์ที่ไม่อยู่ใน BASE_SHA ของ A1.1 แล้วตัดด้วย `fromA15Lane` (ทั้งโฟลเดอร์ agency_a15 คืน true) ⇒ โฟลเดอร์ของใบนี้ไม่อยู่ในรายการ (ข้อความแดงแสดงเฉพาะ `20270201000200_agency` + `20270202000000_agency_a14`) · สาเหตุคือ `fromA14Lane` คืน false ให้โฟลเดอร์ agency_a14 (A1.4 อยู่ใน session/trips แล้ว) — ไม่ใช่โฟลเดอร์/ลำดับของ A1.5
- ผลรอบ 2: `/root/trips-runs/l4-a15a1-b2/summary.txt`

### รอบ 2 ต่อ (7 ธ.ค. · ทำครบ §11 R-1…R-7 · หลังรวมฐาน b47dc3cb8 · งบบรรทัดไม่ใช่ด่านแล้ว TRIPS-PROCESS-LEAN)
- **R-1** สูตร = `"agl1_" + sha256(JSON(["agency.ledger.v1", kind, tenantId, agentAccountId, unitId ?? "", amountSatang, reasonCode, idempotencyKey]))` (คีย์ต่อท้ายอาร์เรย์) — `agent-ledger-core.ts:151` · `requestAgentLedgerApproval` รับ `idempotencyKey` (บังคับ) `agent-ledger.ts:247,263` · ตัวเขียนคิดจาก `e.idempotencyKey` `:207`
- **R-2** ตรวจคำอนุมัติ (`requestBindings` · entityId · `lastDecisionOf` · ผู้อนุมัติ ≠ ผู้บันทึก) ก่อนแตะหัวสมุด `:144` (`checkApproval`) · ใต้ 2f เหลือ advisory `approval:<id>` `:216` + ตรวจ/เขียนแถว consumed `:217–219` บนการเชื่อมต่อของ tx
- **R-3** ผู้กระทำ STAFF/SYSTEM เท่านั้น `:131` · มี approvalId ต้อง STAFF ⇒ `FORBIDDEN APPROVAL_STAFF_ONLY` `:132`
- **R-4** `SAVEPOINT agent_ledger_write` `:164` ครอบ consumed + UPDATE หัวสมุด + INSERT · คืนไม่ครบ/รุ่นไม่ตรง/23505 ⇒ `ROLLBACK TO SAVEPOINT` แล้วโยน `:173,187,194` · สำเร็จ ⇒ RELEASE `:197` (ครอบแถว consumed ด้วย — กว้างกว่ามติเล็กน้อย เพื่อไม่ให้คำอนุมัติถูกกินโดยไม่มีแถว)
- **R-5** ตัด `[-._/ ]` ก่อนเทียบรูปเบอร์: ตัวเขียน `agent-ledger-core.ts:33–35` · CHECK แก้ใน migration เดิม `migration.sql:9`
  - ลงใหม่บนฐาน QC เลน l4 (ไฟล์ยังไม่ขึ้นฐานอื่น): (1) `prisma db execute --file /root/trips-runs/l4-a15a1-b2/a15-rollback.sql` = ถอยตาม §2.3 (DO-block ปฏิเสธถ้ามีแถวรับ/คืน/ปรับหรือแถวที่ใช้ 4 คอลัมน์ใหม่ · DROP INDEX · DROP CONSTRAINT ×8 · DROP COLUMN ×4) · (2) `migrate resolve --rolled-back` **ปฏิเสธ** (ไม่ได้อยู่ในสถานะล้ม) ⇒ `prisma db execute --file …/a15-unrecord.sql` = `DELETE FROM "_prisma_migrations" WHERE migration_name = '20270203000000_agency_a15'` (ทางที่ runbook P6.1 ระบุเป็นทางเลือกของ resolve) · (3) `prisma migrate deploy` ⇒ ลงไฟล์ที่แก้แล้ว · ทุกคำสั่งผ่าน `iso.sh → qc-trips.sh → with-gate-lock.sh` · ไม่ใช้ follow-up migration เพราะไฟล์ยังไม่ขึ้นฐานใด (ทำให้ประวัติมี migration เดียวตามใบ)
- **R-6** งานกระทบยอด: เรียงตาม id · จุดเริ่ม = offset (วันที่ × 200) mod N แล้ววนรอบ `jobs.ts:963–981` · ตรวจซ้ำล้ม ⇒ OpsEvent WARN ชื่อบัญชี `jobs.ts:988` (ไม่มี md5 แล้ว)
- **R-7** สัญญา replay จดในหัวไฟล์ `agent-ledger.ts:14` + ชนิด `PostLedgerValue`
- ลำดับล็อกตอนนี้: STAFF/SYSTEM → L0 บัญชี (ไม่ล็อก) → ตรวจคำอนุมัติ (facade · ไม่ถือล็อกของตัวเขียน) → INSERT หัวสมุด ON CONFLICT → **2f** FOR UPDATE → กันซ้ำ → seq ล้ำ → guard → SAVEPOINT → advisory approval:<id> + consumed → UPDATE หัวสมุด → INSERT → RELEASE
- ตัวเลข (เทียบ merge-base 69e15880f): migration +25 · agency.prisma +7 · core +152 · agent-ledger.ts +312 · jobs.ts +73 · index +8 · minute-jobs +8
- ผล (`/root/trips-runs/l4-a15a1-b2/summary.txt`): a1.5a1 **72/83** — ข้อสอบตรึงพฤติกรรมเดิม (รอผู้เขียนข้อสอบรอบ 1): C-12 (สูตรเดิมไม่มีคีย์ · R-1) · A-1 A-2 A-3 A-4 A-5 A-7 A-8 (`reqAp` ไม่ส่ง `idempotencyKey` ⇒ VALIDATION field idempotencyKey · A-5 ต่อด้วย FK ของฟิกซ์เจอร์เมื่อ requestId ว่าง · R-1) · S-8 (หา `md5(` · R-6) · S-1 (งบเดิม +300 ของตัวช่วยเลน · ได้ +312 · เพดานมติ §11 +330) · J-5 (จับเวลา · เดิม) · a1.1 121/125 (M-1 S-9 S-10 S-11 เดิม)
- typecheck 0 · fitness 54/54
- M-1 a1.1: ยืนยันซ้ำ — `fromA15Lane(agency_a15)` = true, `fromA14Lane(agency_a14)` = false ⇒ แดงจากโฟลเดอร์ a14 ไม่ใช่ของใบนี้
- ไม่ได้ยืนยัน: ข้อสอบยังไม่มีข้อตรึง R-2…R-6 (savepoint · รายการหมุนรายวัน · WARN · SYSTEM+approvalId) — ตรวจด้วยการอ่านโค้ด/typecheck เท่านั้น · หนี้ a3/a4 m-3 m-7 ตามมติ §11

## รอบ 3 (8 ธ.ค. · มติ §12 U-1 U-2 U-3 · ไม่มีการเปลี่ยนสคีมา)
- **U-1 คำอนุมัติสองขั้น**
  - (1) `verifyAgentLedgerApproval(ctx, { agentAccountId, entry: { kind: "REFUND_TO_AGENT"|"ADJUSTMENT", amountSatang, unitId?, approvalId, reasonCode, idempotencyKey } })` → `SellResult<{ approvalId, entityId, decidedById }>` — `agent-ledger.ts:260` · ส่งออกจาก `trips/index.ts:659` · นอก tx (facade approval): ผูกคำขอ → APPROVED → entityId (R-1) + ชนิด/หน่วย/|ยอด| ตรง → ผู้อนุมัติ ≠ ผู้บันทึก (STAFF) · รหัส: NOT_FOUND · FORBIDDEN APPROVAL_NOT_APPROVED / APPROVAL_MISMATCH / APPROVAL_SELF / APPROVAL_STAFF_ONLY · VALIDATION field
  - (2) รายการที่มี `approvalId` ต้องมี `approval: <ใบพิสูจน์>` (`approval.approvalId` = `approvalId`) — ไม่มี ⇒ `VALIDATION REFS field approval` (ตรวจหลังรูปค่าอื่น) · ชนิด `ApprovalProof` `:56`
  - ใน tx (`proofCheckTx` `:209` เรียกที่ `:151` ก่อนแตะหัวสมุด): entityId คิดซ้ำ = ใบพิสูจน์ (บริสุทธิ์ `:212`) · `decidedById ≠ ผู้บันทึก` STAFF (`:213`) · อ่าน `ApprovalRequest` ร้านนี้หนึ่งคำสั่งบน tx (`:215` · ไม่มี ⇒ NOT_FOUND · ไม่ APPROVED ⇒ APPROVAL_NOT_APPROVED · ชนิด/entityId/หน่วย/ยอดไม่ตรง ⇒ APPROVAL_MISMATCH) · ใต้ 2f: advisory `approval:<id>` + consumed ครั้งเดียว (เดิม) · ตัวเขียนไม่เรียก facade/tenantDb/prisma อีกเลย (เหลือ logOps ของทาง INTEGRITY) · fitness ไม่มีกฎห้าม SQL ตาราง approval จาก trips (ตรวจ `scripts/fitness.mts`)
  - R-3/R-4 คงเดิม (STAFF เท่านั้นเมื่อมีคำอนุมัติ · SAVEPOINT ครอบ consumed + หัวสมุด + INSERT)
- **U-2** หน้าที่ชนท้ายช่วง id วนต่อจากต้นช่วงจนเต็ม 200 — `jobs.ts:973` (R6-1 เขียว: 200/วัน · หน้าต่าง 3 วันครอบ 450)
- **U-3** tx ตรวจซ้ำ `SET LOCAL lock_timeout = '2s'` — `jobs.ts:985` · ล้ม ⇒ WARN ชื่อบัญชี + failed++ + ทำต่อ (R6-2 เขียว 2.2 วิ)
- ข้อสอบที่ยังเรียกรูปเดิม (ส่ง approvalId อย่างเดียว · ไม่มีใบพิสูจน์) — แดงตามสัญญาใหม่ รอผู้เขียนข้อสอบ: A-3 A-4 A-5 A-6 A-7 A-8 A-9 R2-2 R2-3 R2-4 R3-1 R4-1 (ได้ `VALIDATION REFS field approval`) · R2-1 (ตรึงชื่อ `checkApproval` ในตัวเขียน — ตัวเขียนไม่มีขั้นอ่าน facade แล้ว) · รูปเรียกใหม่: `const pr = await verifyAgentLedgerApproval(ctx, { agentAccountId, entry })` ก่อนเปิด tx แล้ว `postAgentLedgerInTx(tx, ctx, { agentAccountId, entries: [{ ...entry, approval: pr.value }] })` · กรณีถอน/ไม่มี/ร้านอื่น/ผู้อนุมัติเอง: ตรวจได้ทั้งที่ verify (SellResult) และที่ตัวเขียน (ใบพิสูจน์ที่ verify แล้วแต่คำขอถูกถอนหลังจากนั้น ⇒ APPROVAL_NOT_APPROVED จากคิวรีบน tx)
- ผล: a1.5a1 **84/97** (แดง 13 = รูปเรียกเดิมทั้งหมด ข้างบน · R6-1 R6-2 เขียว · J-5 เขียว) · typecheck 0 · fitness 54/54 · `/root/trips-runs/l4-a15a1-b3/summary.txt`
- ไม่ได้ยืนยัน: R2-3 (พูล 1 การเชื่อมต่อ) ด้วยรูปเรียกใหม่ — ข้อสอบยังส่งรูปเดิม จึงยังไม่มีการวัดว่าตัวเขียนเสร็จได้ด้วยใบพิสูจน์เมื่อพูลเหลือ 1 (อ่านโค้ดแล้วไม่มีการเชื่อมต่อที่สอง) · ไม่ได้รันชุดอื่นรอบนี้
