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
- **ลบ SHA-256 เขียนมือ** ใน `agent-ledger-core.ts` · `agentLedgerEntityId` ใช้ `createHash("sha256")` ของ `node:crypto` ในไฟล์ core (ทางเลือก b) — แบบอย่างเดิม: `src/lib/modules/trips/passengers-core.ts:8` (core บริสุทธิ์ import node:crypto · หัวไฟล์ `:5` ระบุ "import ได้แค่ zod · node:crypto (แฮช)") · ไม่มีโค้ด client ใดใน `src/components`/`src/app` import `agent-ledger-core` (grep) · fitness ไม่มีกฎห้าม node:crypto ใน core · ข้อสอบ S-5 อนุญาต node:crypto · ค่าที่ได้ = สูตรใบทุกไบต์ (C-12 เทียบกับ node:crypto ของข้อสอบ — เขียว)
- core 177 → 147 บรรทัด (+147 จากฐาน · งบ 220)
- M-1 ของ a1.1: ข้อนี้สร้าง `newMigs` = โฟลเดอร์ที่ไม่อยู่ใน BASE_SHA ของ A1.1 แล้วตัดด้วย `fromA15Lane` (ทั้งโฟลเดอร์ agency_a15 คืน true) ⇒ โฟลเดอร์ของใบนี้ไม่อยู่ในรายการ (ข้อความแดงแสดงเฉพาะ `20270201000200_agency` + `20270202000000_agency_a14`) · สาเหตุคือ `fromA14Lane` คืน false ให้โฟลเดอร์ agency_a14 (A1.4 อยู่ใน session/trips แล้ว) — ไม่ใช่โฟลเดอร์/ลำดับของ A1.5
- ผลรอบ 2: `/root/trips-runs/l4-a15a1-b2/summary.txt`
