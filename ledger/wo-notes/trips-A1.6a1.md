# TRIPS A1.6a1 — ใบแจ้งยอดรายงวดเอเจนซี่ (แกน) · ผู้สร้างรอบ 1 · เลน l4 · 9 ธ.ค. 2569

อ้างอิง: `ledger/trips-briefs/A1.6.md` + มติผู้คุมรอบ 1 (R1–R11) · รอบ 2 (OA-1…15) · **รอบ 3 (R1″ เดบิต/เครดิต · OA-7 แก้ · OA-16)** · ข้อสอบ `scripts/qc-trips-a1.6a1.mts`

## สิ่งที่สร้าง
- migration `20270205000000_agency_a16` (เพิ่มอย่างเดียว · ไม่มีคำสั่งแก้ข้อมูล R7): `AgentCommission.clawbackWhtSatang` INTEGER NOT NULL DEFAULT 0 + CHECK `AgentCommission_clawbackWht_check` ·
  `AgentStatement.prevStatementId` + CHECK `AgentStatement_prev_check` (≠ id) + UNIQUE INDEX `AgentStatement_prev_key` (agent, COALESCE(prev,'')) WHERE status <> 'VOID' ·
  CHECK `AgentStatement_issued_check` (DRAFT ไม่มี issuedAt · ISSUED/PARTIAL/PAID มี · VOID อะไรก็ได้) + `AgentStatement_voided_check` (VOID ⇔ voidedAt) · ดัชนี `AgentLedgerEntry_unbilled_idx`
  — คิวรีตรวจก่อนลง/ถอยอยู่หัวไฟล์ · ลงฐาน QC เลน l4 ด้วย `prisma migrate deploy` (ไม่แตะ `_prisma_migrations`)
- `trips/agent-statement-core.ts` (บริสุทธิ์ ไม่มี import): periodOf · parsePeriodKey · periodEndOf · lastClosedPeriod · dueOf · statementCodeOf/statementPeriodOf · statementLinesOf · isDebitRow · billedSatangOf (R1″ · OA-16) · allocateStatements · agingOf · receiveUnitOf
- `trips/agent-statement.ts`: generateStatement · issueStatement · voidStatement · refreshStatementStatusesInTx (ส่งออกทาง facade trips) · audit `agency.statement.generated/issued/voided` (ไม่มี event · R8)
- `trips/agent-ledger.ts` (เพิ่มอย่างเดียว · writeLedgerInTx ไม่แตะ): lockLedgerHeadInTx (2f · ไม่สร้างหัวสมุด) · bindStatementEntriesInTx · unbindVoidStatementInTx · statementBillingOfTx (คิวรีเดียว) · statementAllocationOfTx · agentOverdueOfTx ลายเซ็นเดิม คำนวณตอนอ่าน (R6)
- `trips/agent-ledger-core.ts` cancellationOf คืน `clawbackWhtSatang` (R4: A23 ? whtSatang : mulDivHalfUp(whtSatang, refundNonPt, payable − P)) · `trips/agency-cancel.ts` +1 ช่องใน UPDATE คอมฯ เดียวกับ clawbackSatang
- `prisma/schema/agency.prisma` ประกาศ 2 คอลัมน์ + คอมเมนต์ SQL มือ

## สูตรสถานะ (R1″ ตามมติรอบ 3)
- เดบิต = ชุด CHARGE · ยอดบวกทุกชนิดนอกชุด · CANCELLATION ≤ 0 ที่ชุด CHARGE ของการจองเดียวกันเปิด (ไม่ผูก/ผูก DRAFT) หรือผูกใบเดียวกับแถวยกเลิก · นอกนั้นเครดิต
- `B = max(0, balance − Σ เดบิตของแถวเปิด)` (billedSatangOf) · `charge_k` = Σ เดบิตที่ผูกใบ k (คิวรีจากแถวจริง) · กระจายจากใบใหม่สุด · charge 0 ⇒ PAID
- ยอดเอกสาร (opening/บรรทัด/total สะสม) ไม่เปลี่ยน · `statementLinesOf().chargeSatang` = ยอดเอกสาร (total − opening + paidDuring) ไม่ใช้กับสถานะ
- HAS_PAYMENTS (มติรอบ 3): PAYMENT/WALLET_TOPUP ของเอเจนซี่ที่ seq > seq สูงสุดที่ผูกใบ หรือแถว settlesStatementId — ตรวจเฉพาะใบที่ออกแล้ว (ร่าง VOID ได้เสมอ)

## ลำดับล็อก (R10)
สร้าง: อ่านบัญชี/หน่วยอ้างอิง/ค่าตั้ง (นอก tx) → 2f → ใบงวดเดียวกัน → ใบล่าสุด → SELECT แถว → `nextSeqInTx(ST:<code>, YYMM)` → INSERT ใบ → bind (จำนวนต้องเท่า ไม่งั้น INTEGRITY) → audit
ออก/VOID: อ่านใบ (รู้เอเจนซี่) → 2f → อ่านใบซ้ำ → CAS → (VOID: unbind) → refresh แคชใบ → audit · ตัวเขียนสมุดไม่แตะใบ (R6)

## ต่างจากใบ/มติ
- audit ของการสร้าง/ออก/VOID เขียนในชั้น trips (เก็บเหตุ VOID ไว้ที่ audit เพราะใบไม่มีคอลัมน์เหตุ) — บริการ agency (a2) ไม่ต้องเขียนซ้ำ หรือผู้คุมตัดสินย้าย
- ไม่มีคำเตือน `POLICY_VARIES_BY_UNIT` (ใช้ค่าตั้งของหน่วยอ้างอิงอย่างเดียว) — ไว้ a2
- ค่าตั้ง A11/A12/A15 อ่าน ณ ctx.now
- ไม่เก็บคอลัมน์ chargeSatang บนใบ (ตัวคิดสถานะคิดจากแถวจริงทุกครั้ง)

## ยังไม่ยืนยัน
- ต้นทุนคิวรี statementBillingOfTx บนเส้นยืนยัน (อ่านแถวเปิดทั้งหมด + Σ เดบิตต่อใบทุกใบที่ออกแล้วของเอเจนซี่ — โตตามจำนวนใบ) · ถ้าช้า: กรองใบ PAID (เอกภาพของ B) หรือเก็บ charge ตอนออกใบ
- คิวรีตรวจก่อนลงบนฐานหลัก/prod (ผู้คุมรัน) · ฐานเลน l4: ใบ 0 · ผูก/settles 0 · clawback>0 0 · code ผิดรูป 0

## รอบแก้ (มติผู้คุมรอบ 4 · R1‴ · F1–F5) — ผู้สร้าง b2
- **F1** ซับคิวรีสมุดทุกจุดกรอง `agentAccountId` (statementBillingOfTx · HAS_PAYMENTS · unbindVoidStatementInTx รับ agentAccountId เพิ่ม) · ลบช่อง lastSeq
- **F2** `agentOverdueOfTx`: คิวรีแรกตรวจใบ ISSUED/PARTIAL/PAID ที่ dueAt < now ของเอเจนซี่ — ไม่มี ⇒ false ไม่อ่านสมุด · ยอดรวมคิดใน SQL (คืนเฉพาะ balance · เดบิตเปิดสุทธิ · charge ต่อใบ) · แถวเปิด = `statementId IS NULL` ∪ แถวของใบร่าง (JOIN ใบร่างใบเดียว)
- **F3 R1‴** แถว CANCELLATION ≤ 0 ไปอยู่ที่เดียวกับชุด CHARGE ของการจองเดียวกัน: ชุดเปิด ⇒ เดบิตเปิด (รวมแถวยกเลิกที่ผูกใบออกแล้วก่อนชุดของมัน · m-2) · ชุดผูกใบออกแล้ว k ⇒ ลด charge_k · ไม่มีชุด CHARGE เลย ⇒ เครดิตทั่วไป
  - แกนบริสุทธิ์ `billedSatangOf(balance, openRows, boundCancellations = [])` — อาร์กิวเมนต์ที่ 3 (ไม่บังคับ) = แถว CANCELLATION ≤ 0 ที่ผูกใบออกแล้ว `{amountSatang, bookingId}` (จำเป็นเฉพาะกรณี m-2) · สองอาร์กิวเมนต์ = รูปเดิมของ P-17
- **F4** `agency-cancel.ts`: `clawbackWhtSatang` คิดใน UPDATE จากคอลัมน์ `"whtSatang"` ของแถวที่ถูกล็อก (A23 ⇒ whtSatang · ไม่งั้นปัดครึ่งขึ้น whtSatang × refundNonPt / (payable − P)) · Plan เพิ่ม `whtPart` · `cancellationOf().clawbackWhtSatang` (แกน) คงไว้เป็นสัญญาของ K-1
- **F5** `allocateStatements` ไม่บวกยอดเหลือเข้าใบเก่าสุด · `allocationLeftoverOf` > 0 ⇒ ทางเขียน (refresh/ออก/VOID) INTEGRITY + OpsEvent · ทางอ่าน `agentOverdueOfTx` ⇒ OpsEvent ERROR และตอบ true (ไม่โยนกลางด่านยืนยัน)
- EXPLAIN (ฐาน QC เลน · สมุด 0 แถว ⇒ ใช้ `SET LOCAL enable_seqscan = off`): ไม่มี Seq Scan บน AgentLedgerEntry · ทุกซับคิวรีผ่านดัชนีที่ขึ้นต้น agentAccountId · ไฟล์ `/root/trips-runs/l4-a16a1-b2/explain.txt` — แผนจริงบนข้อมูลจำนวนมากรอข้อตรวจของผู้เขียนข้อสอบ
