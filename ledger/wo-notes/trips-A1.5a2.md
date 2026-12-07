# wo-notes · TRIPS A1.5a2 — ผู้สร้าง รอบ 1 (8 ธ.ค. 2569 · เลน l4 · `wip/trips-a1.5`)

ฐาน 69b8e6c08 · ใบ `ledger/trips-briefs/A1.5.md` §1.3 §1.10 §5.4 §5.6–§5.8 §8.3 + มติ §13 §14 · ข้อสอบ `scripts/qc-trips-a1.5a2.mts` (52 ข้อ) · ผลรัน `/root/trips-runs/l4-a15a2-b1/`

## สิ่งที่สร้าง
1. **A-12 (มติ §13 · ข้อแรก)** — `trips/agent-ledger.ts` `proofCheckTx` (`:213`): คิวรีเดียวบน tx = `ApprovalRequest` ของร้าน + LATERAL `ApprovalDecision` ล่าสุด (`createdAt DESC, id DESC`) (`:220`) · ไม่มีคำตัดสิน ⇒ `APPROVAL_NOT_APPROVED` · ผู้ตัดสินจริง = ผู้บันทึก ⇒ `FORBIDDEN APPROVAL_SELF` (`:226`) · ไม่ใช้ `decidedById` ของใบพิสูจน์ในการตัดสินอีก · ไม่มีการเชื่อมต่อเพิ่ม
2. **ตัวจับ PDPA ของ reference (§14 ข้อ 5)** — `trips/agent-ledger-core.ts` `referenceOk` (`:36–39`) ตัวเดียว: หลังตัด `[-._/ ]` ปฏิเสธ `0[689]`+8 · `0[2-7]`+7 · `66`+8–9 · 13 หลักล้วน · ใช้ทั้งตัวเขียน (เดิม) และบริการ (ส่งออก `agentLedgerReferenceOk` จาก facade trips) · CHECK ในฐานไม่แก้ (ไม่มี migration)
3. **trips** — `pendingLedgerDocsOf(ctx, {unitIds?, cursor?, limit?})` (`agent-ledger.ts:340` · ย้ายจาก a1 ตามมติ §11) · ส่งออกจาก `trips/index.ts` พร้อม `agentLedgerReferenceOk` · `AGENT_LEDGER_REASON_CODES`
4. **agency/agent-money-core.ts** (ใหม่ · บริสุทธิ์ · import zod อย่างเดียว): zod strict ของทุกบริการ · รายการเหตุ + ป้าย th/en · คีย์สิทธิ์ · ข้อความเหตุ §5.8 · คำเตือน · `moneyPolicyOf` · `creditLeftOf` · `moneyWarningsOf` · `moneyInstantOf` (≤ now · ≥ now − 400 วัน) · `shopLedgerKey` (`st:`)
5. **agency/agent-money.ts** (ใหม่ · tenantDb เท่านั้น · trips ผ่าน facade แบบ lazy · ไม่ import approval):
   - `agentMoneySummary` `:178` (view) · `listAgentLedger` `:191` (view) · `recordAgentReceipt` `:203` (receive) · `requestAgentRefundApproval` `:229` (refund) · `requestAgentAdjustApproval` `:231` (adjust) · `refundToAgent` `:233` (refund + คำอนุมัติ · guard OVER_BALANCE ใต้ล็อก) · `adjustAgentLedger` `:251` (adjust + คำอนุมัติ) · `pendingAgencyMoneyDocs` `:266` (receive)
   - ประตู: สมาชิกร้าน + `evaluate(agency, คีย์)` ทุกทางเข้า ⇒ FORBIDDEN · บัญชีร้านอื่น/มองไม่เห็น ⇒ NOT_FOUND · สถานะ INVITED/PENDING ⇒ `BAD_STATE ACCOUNT_NOT_ACTIVE` (รับ/ขอ/คืน/ปรับ) · หน่วย: ร้านนี้ + มองเห็น (ไม่ ⇒ NOT_FOUND) · บัญชีขายหน่วยนี้ (ไม่ ⇒ `VALIDATION UNIT_NOT_IN_ACCOUNT`) · ปรับ/ขอปรับไม่มีหน่วยโดยผู้ไม่เห็นทุกหน่วยของบัญชี ⇒ FORBIDDEN (§14 ข้อ 7) · ยอดรวมซ่อน ⇒ `balanceSatang`/`creditLeftSatang` null
   - คืน/ปรับ: `verifyAgentLedgerApproval` ก่อนเปิด tx → `postAgentLedgerInTx` (รายการพร้อม `approval` proof) ใน tx ของบริการ + audit USER ใน tx เดียวกัน (`targetType AgentAccount` · after = `{entryId, kind, amountSatang, seq, unitId, approvalId?}` · replay ไม่ลง audit)
   - ผลเขียน = `{ok:true, entryId, seq, balanceSatang, replayed, warnings: string[]}` (§14 ข้อ 3) · คิวเอกสาร `{ok:true, rows:[{entryId,…, checkWithAccountant:true}], nextCursor}` (§14 ข้อ 4) · สมุดไม่ส่ง `reason` (§14 ข้อ 9)
   - แปลงผล trips: `STATE_CONFLICT OVER_BALANCE` ⇒ `VALIDATION OVER_BALANCE` · `IDEMPOTENCY_CONFLICT` ตรง · `INTEGRITY` ⇒ BAD_STATE + ops ERROR
6. **permissions.ts** — 4 คีย์ใต้ agency (ป้ายไทยตาม §5.6) · ความอ่อนไหวมาจาก `staff/levels.ts` (ส่วน `money`) ไม่ต้องแก้ไฟล์นั้น
7. **agency/index.ts** — บล็อก A1.5a2 ส่งออก 8 บริการ + ส่วนบริสุทธิ์ · `AGENCY_FAIL_MESSAGES` ของ facade = ตารางเดิม (accounts-core) รวมข้อความเหตุ §5.8

## ตัวเลข (+/− เทียบ 69b8e6c08)
| ไฟล์ | +/− |
|---|---|
| agency/agent-money.ts (ใหม่) | +276 |
| agency/agent-money-core.ts (ใหม่) | +119 |
| agency/index.ts | +18 −1 |
| core/permissions.ts | +5 |
| trips/agent-ledger.ts | +32 −5 |
| trips/agent-ledger-core.ts | +8 −3 |
| trips/index.ts | +3 −2 |

## การเบี่ยง / ตีความ
1. **AGENCY_FAIL_MESSAGES (§14 ข้อ 8)**: ตารางเดิมอยู่ `agency/accounts-core.ts` ซึ่งอยู่ในรายการไฟล์ต้องห้าม S-1 ⇒ ไม่แตะ · facade (`agency/index.ts`) ส่งออก `AGENCY_FAIL_MESSAGES` เป็นตารางเดิม + ข้อความเหตุ (ชื่อเดียวกันที่ facade · `AgencyFail.message` ยังเป็นข้อความต่อรหัสเหมือนเดิม) — ผู้เรียกภายใน agency ที่ import ตรงจาก accounts-core ยังได้ตารางเดิม (เฉพาะรหัส)
2. ค่าตั้งเงิน (วงเงิน · วิธีจ่าย · เกินวงเงิน) เขียนผ่าน `setSettings` ของทะเบียนค่าตั้งเดิม (สิทธิ์ `agency.settings.money`) — **ไม่ได้สร้างบริการเขียนค่าตั้งใหม่** (§5.4 ไม่มีบริการนี้ · `core/settings` เป็นไฟล์ต้องห้าม) · สรุปเงินอ่านค่าผ่าน `resolveSettings` ทุกครั้ง (Y-3 เขียว)
3. คำเตือนรับเงิน: `WALLET_TOPUP_NOT_WALLET` (ชื่อใหม่ · §5.4 ไม่ตั้งชื่อ)
4. ผลล้มของ zod = `VALIDATION reason BAD_INPUT` (แบบ allotment.ts)
5. หน่วยของ ctx ชั้น trips สำหรับรายการไม่มีหน่วย = หน่วยแรกของบัญชี (หรือหน่วย TRIPS แรกของร้าน)

## ผลรัน (`/root/trips-runs/l4-a15a2-b1/summary.txt`)
- `qc-trips-a1.5a2` **52/52**
- `qc-trips-a1.5a1` **96/100** — แดง 4 (ข้อสอบ a1 ที่ตรึงพฤติกรรมก่อนมติ §13 / ขอบเขตรอบ a1):
  - S-1 S-2: ไฟล์ของ a2 (`agency/agent-money*.ts` · `agency/index.ts` · `core/permissions.ts`) นอกตาราง/อยู่ในรายการห้ามของรอบ a1 — ขอบเขตรอบก่อน (ผู้เขียนข้อสอบปรับ)
  - R2-2: "ตัวเขียนอ่าน ApprovalDecision ใน tx (ควรอยู่ใน verify) ⇒ ต้อง 0" — ขัดมติ §13 A-12 และ a2 W-2 (ต้องอ่านบน tx)
  - **A-11 ขัดกับ A-12/W-1 เชิงตรรกะ**: A-11 ส่งใบพิสูจน์ `decidedById` = ผู้บันทึก (s1) ขณะผู้ตัดสินจริง = s2 แล้วคาด APPROVAL_SELF · A-12/W-1 ตัวควบคุม: ใบพิสูจน์ `decidedById` = ผู้บันทึก (s2) ขณะผู้ตัดสินจริง = s1 แล้วคาด "ผ่าน" — โครงสร้างเดียวกัน (ใบอ้างผู้บันทึก · ผู้ตัดสินจริงเป็นอีกคน) คาดผลตรงข้าม ⇒ ผ่านพร้อมกันไม่ได้ · ลองเพิ่มเงื่อนไข "ใบอ้างผู้บันทึก ⇒ SELF" แล้ว a1 A-11 เขียวแต่ a1 A-12 + a2 W-1 แดง ⇒ ถอยกลับ ยึดมติ §13 (ผู้ตัดสินจริงบน tx เท่านั้น)
- typecheck 0 · fitness 54/54

## ไม่ได้ยืนยัน
- ยิงโพสต์ที่มีคำอนุมัติพร้อมกัน ≥ 10 บนพูลค่าเริ่ม (หนี้ §13) — X-1/X-3 ของ a2 (25 และ 10 พร้อมกันบนพูล 10 ของข้อสอบ) เขียว แต่ไม่ใช่การวัดพูลค่าเริ่มของแอป
- ไม่ได้รันชุดถดถอยอื่น (a1.1 · a1.4 · ชุดสิทธิ์/ระดับของ staff ที่อาจนับคีย์ใหม่ในโมดูล agency)
- จอ (b) ยังไม่มี · ไม่ได้ตรวจการแสดงข้อความ
