# TRIPS A1.6a2 — บริการใบแจ้งยอดฝั่งร้าน · ตัวอ่าน · ลูกหนี้ตามอายุ · งานรายวัน · ผู้สร้างรอบ 1 · เลน l4

อ้างอิง: `ledger/trips-briefs/A1.6.md` ส่วน a2 + มติผู้คุมรอบ 5–6 · ข้อสอบ `scripts/qc-trips-a1.6a2.mts` (OB-1…OB-11 = สัญญา) · ไม่มี migration · ไม่มีจอ/event/คิวเอกสาร/WHT

## สิ่งที่สร้าง
- `agency/agent-money-statement.ts` (ใหม่ · ส่งออกทาง facade agency): generateAgentStatement · issueAgentStatement · voidAgentStatement (`agency.money.statement`) · listAgentStatements · agentStatementDetail · agencyAging (`agency.ledger.view`)
  - ทุกบริการต้อง seesAll ของบัญชี (OQ113/OQ127) ไม่งั้น NOT_FOUND ข้อความเดียว · ตัวอ่านทั้งร้าน/อายุกรองออกเงียบ ๆ · ไม่ใช่สมาชิก/ไม่มีคีย์ ⇒ FORBIDDEN
  - แปลงรหัส OB-3: STATE_CONFLICT+X ⇒ BAD_STATE X · STALE ⇒ STALE · VALIDATION/NOT_FOUND/FORBIDDEN คง · ข้อความไทยของเหตุ
  - เหตุ VOID (OB-6): trim 1–120 · ตัวจับ PII (มือถือ/เบอร์บ้าน/+66/13 หลัก หลังตัดตัวคั่นระหว่างตัวเลข · '@') ⇒ VALIDATION REASON_PII
  - POLICY_VARIES_BY_UNIT (OB-11): A11/A12/A15 ต่างกันระหว่างหน่วยของบัญชี (resolveSettingsMany) · ใบใช้หน่วยอ้างอิง
  - ไม่เขียน audit (ชั้น trips เขียนครั้งเดียว · ctx STAFF userId จริง)
  - agencyAging: เฉพาะเอเจนซี่ A11 = CREDIT ที่หน่วยอ้างอิง · totals = ทั้งชุดตามตัวกรอง (มติรอบ 6) · แบ่งหน้าตาม id เอเจนซี่
- `trips/agent-statement.ts` (เพิ่ม · ไม่เปลี่ยนสูตร/ลำดับล็อก):
  - แยก generateStatement เป็น `prepareGenerate` (นอก tx) + `generateBodyTx` (ใต้ 2f) — ลำดับตรวจ/ล็อกเดิมทุกบรรทัด
  - `runStatementJobForAgent` (OB-10): tx เดียวต่อเอเจนซี่ · `SET LOCAL lock_timeout = '5s'` · ร่างใบงวดล่าสุดที่ปิด (ไม่ออกเอง) · PREV_DRAFT/PERIOD_BEFORE_LAST = ข้าม (โยนก่อนการเขียนใด ⇒ จับแล้วทำต่อใน tx เดียวกัน) · refresh แคชสถานะ
  - ตัวอ่าน `statementsPageOf` (OB-7 · สถานะคิดตอนอ่าน · กรอง status ด้วยค่าที่คิด) · `statementDetailOf` (OB-8) · `agentAgingRowsOf` (OB-9 · ต่อเอเจนซี่คิวรีเดียว)
- `trips/agent-ledger.ts`: ตัวอ่านคืน `openDebitSatang` เพิ่ม (สูตรเดิม)
- `trips/jobs.ts` `runAgentStatements(now, opts)` (ไล่ทุกบัญชีเรียง id · where tenantId · ล้มหนึ่งราย ⇒ failed + OpsEvent WARN ของร้านนั้น) · `platform/minute-jobs.ts` ลงทะเบียน `agency.statements` (daily · vpsOnly)
- `core/permissions.ts` +`agency.money.statement` · `scripts/fitness.mts` F18_NAMES + กฎ F18.4 (ผู้เรียกฟังก์ชันใบแจ้งยอด = trips/agent-statement*.ts · trips/index.ts · trips/jobs.ts · agency/agent-money-statement.ts) — ลองไฟล์ทดลองใน agency/ แล้ว ❌ จริง

## ต่างจากใบ/OB
- รายการใบ: ร่าง/VOID ⇒ chargeSatang 0 (นอกจาก outstanding/paid 0 ตาม OB-7)
- totals ของอายุ = ทั้งชุด (มติรอบ 6 แทน OB-9 "เฉพาะหน้า") · มีช่อง `agents` เพิ่ม
- งานรายวันไม่ประทับ overdueAt (มติรอบ 6) · ไม่ dedupe OpsEvent ต่อวัน (ล้มแต่ละครั้งจด 1 แถว)

## ยังไม่ยืนยัน
- ต้นทุน agencyAging ทั้งร้าน: ทุกคำขอคิดทุกเอเจนซี่เครดิตที่เห็น (เพื่อ totals ทั้งชุด) — ต่อเอเจนซี่ 1 คิวรี + ค่าตั้ง 1 batch · ร้านที่มีเอเจนซี่เครดิตหลักร้อยยังรับได้ · มากกว่านั้นควรมีแคช/สรุปรายวัน
- งานรายวันบนฐานจริง (ยังไม่เคยรันบน VPS)

## รอบแก้ (มติผู้คุมรอบ 7 · H1–H5) — ผู้สร้าง b2
- **H1** `runAgentStatements`: จุดเริ่มหมุนตามวัน (offset = วัน × SWEEP_PAGE_SIZE mod จำนวนบัญชี + วนรอบ แบบ runAgentLedgerReconcile) · กรองล่วงหน้าในหน้าเดียวกัน: "มีงาน" (EXISTS แถวสมุดยังไม่ออกใบก่อนเวลางาน หรือใบ DRAFT/ISSUED/PARTIAL) — ไม่มีงาน ⇒ skipped.empty · A11 ที่หน่วยอ้างอิง (resolveSettingsMany ต่อร้านต่อหน้า) ไม่ใช่ CREDIT ⇒ skipped.notCredit · ถูกตัดด้วยงบเวลา ⇒ OpsEvent WARN "ไม่ครบรอบ" + checked/total/remainingApprox
- **H2** agencyAging: หน่วยอ้างอิงจาก `businessUnit.findMany` ครั้งเดียว
- **H3** statementsPageOf: กรอง status ⇒ เพดานสแกน 2,000 ใบต่อคำขอ แล้วคืน cursor ของแถวสุดท้ายที่สแกน (หน้าอาจสั้นกว่า limit) · cursor ผูก agentAccountIds ที่มองเห็น (ใบที่มองไม่เห็น = VALIDATION แบบ cursor ไม่มี) · statementDetailOf: แถวที่ผูก LIMIT 101 + เงินรับคิวรีแยก
- **H4** ตัวจับ PII: NFKC + เลขไทย → ASCII · ตัวคั่น `\s _ , . - ( ) /` ระหว่างตัวเลข · '@' (รวม ＠ หลัง NFKC)
- **H5** F18.4: + runAgentStatements (ผู้อ้างเพิ่มได้เฉพาะ platform/minute-jobs.ts และต้องไม่อ้างชื่ออื่นในรายการ) · เจ้าของระบุชื่อไฟล์ตรงตัว · ไฟล์ที่อนุญาตห้ามมีชื่อแฝง `<ชื่อ> as …` · ลองไฟล์ทดลอง 2 กรณี (agency/ อ้าง runAgentStatements · index.ts ตั้งชื่อแฝง) ⇒ ❌ ทั้งคู่
- m-7 ตั้งใจ (ไม่แก้โค้ด)

## ชี้ขาดหลังมติรอบ 7 — งานรายชั่วโมง
- `agency.statements` ลงทะเบียน cadence hourly (everyMinutes 60 · vpsOnly) — ตัวรันกลางไม่มีงบต่องานบนราง daily (ownBudgetMs ใช้ได้เฉพาะราง minute · crm-cron ตัดตัวเองที่ 120 วิ) ⇒ ได้ 20 วิ × 24 รอบ/วัน
- จุดเริ่มหมุนตามชั่วโมง (ไม่มีที่เก็บ cursor ของรอบก่อน) · รันซ้ำปลอดภัย (ใบงวดเดิม = exists · refresh เขียนเฉพาะใบที่ค่าที่คิดต่างจากแคช)
- OpsEvent WARN (ล้มต่อบัญชี · ไม่ครบรอบ) dedupe ไม่เกิน 1 ครั้ง/วันต่อคีย์ (คีย์ = บัญชี/วัน · รอบ/วัน) แบบ runAgentLedgerReconcile
