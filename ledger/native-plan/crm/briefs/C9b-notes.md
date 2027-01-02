# C9b — ยกชั้นความเสี่ยง 4 คำสั่ง (เจ้าของอนุมัติ 1 ม.ค. 2570)

| op (เครื่องมือ) | เดิม → ใหม่ | เหตุผล |
|---|---|---|
| `records.update` (`crm_update_record`) | 2 → 3 | จุดกฎอัตโนมัติของร้านได้ ของที่ส่งไม่ถอย · ระบบไม่เก็บค่าเดิม · ตรงมติ 26 ธ.ค. |
| `stages.update` (`crm_update_stage`) | 2 (`kind`/`probability` → 3) → 3 ทุกช่อง | `staleDays` จุดกฎของดีลทั้งขั้น · เงื่อนไขยกเดิมซ้ำกับฐานใหม่ จึงถอดและรวมเหตุผลไว้ในแถว |
| `pipelines.update` (`crm_update_pipeline`) | 2 → 3 (ช่องขั้นอัตโนมัติ 2 ช่องยัง → 4) | ตั้ง `isDefault` แล้วส่งค่าเดิมกลับไม่ย้อน · ถอด `undo` ชื่อตัวเองออกเพราะไม่จริงกับช่องนี้ |
| `commissions.approve` (`crm_approve_commission`) | 3 → 4 | เงิน · ไม่มีคำสั่งถอนการอนุมัติ |

ไม่ยกตามมติ: `stages.reorder` 2 · `sequences.enroll` 3 · `sequences.stop` 3
`RISK-TIERS.md`: 4 แถว · สรุปจำนวน (ชั้น 2: 7→4 · 3: 38→40 · 4: 35→36 · รวม 141 เท่าเดิม นับจากตาราง) · "ประกาศแล้ว 58" → 79 (57 ในประตูแอป + 21 ของ C9 + `automation.rules.list` · นับจาก `CRM_RISK.rows` และ `CRM_APP_ACCESS`)

## พฤติกรรมวันนี้ไม่เปลี่ยน — ผู้อ่านชั้นทุกตัว

| ผู้อ่าน | ผลกับ 4 ตัวนี้ |
|---|---|
| `needsProposal` (`src/lib/api/risk.ts`) | คำสั่งเขียน = ข้อเสนอเสมอ ก่อนถึงการดูชั้น |
| ทำทันทีทาง MCP (`src/lib/ai/immediate.ts` · `declaredAtOnce` · `tierOf`) | ผูกกับบอร์ดงานและสองคำสั่งเท่านั้น |
| จอสวิตช์ "ให้ AI ทำทันที" (`src/lib/ai/secretary/immediate.ts`) | `CRM_RISK.immediateReady` = null ⇒ รายการว่าง |
| ด่านตรวจ (`risk-problems.ts` · fitness F13.42–44 · ข้อสอบ) | ตรวจรูปแถวเท่านั้น |

**`commissions.approve` 3 → 4 ไม่เปลี่ยนผลจริงที่ใด:** ยืนยันสองชั้นและป้าย MCP มาจาก `op.kind` / `tool.risk: "DESTRUCTIVE"` ซึ่งประกาศไว้แล้ว ไม่ได้มาจากชั้น · กล่องอนุมัติอ่าน `risk` ของใบข้อเสนอ (NORMAL/DESTRUCTIVE) · เอกสาร API และตารางครอบคลุมไม่พิมพ์ชั้น (ตัวสร้าง `--check` ผ่านทั้งสองไฟล์ ไม่มีบรรทัดเปลี่ยน) · REST ด้วยคีย์ไม่อ่านชั้น · วงเงินอนุมัติและสายอนุมัติค่าคอมแยกต่างหาก

ผลในอนาคต: เมื่อฐานเปิดทำทันทีให้ CRM สี่ตัวนี้จะไม่เข้าเกณฑ์ (ต้องชั้น 2)

## ค่าตรึงที่แก้ — `scripts/qc-crm-native-c9.mts`

- T1.3: `records.update` 2→3 · `stages.update` 2→3 · `pipelines.update` 2→3 · `commissions.approve` 3→4
- T1.4: `pipelines.update {name}` 2→3 · `stages.update {color}` 2→3 · เพิ่ม `{isDefault}` = 3 และ `{staleDays}` = 3 · ค่าที่คาดของช่องขั้นอัตโนมัติ 4 และ `kind`/`probability` 3 คงเดิม
- เพิ่ม T1.8 (สามตัวที่ไม่ยกคงเดิม) · T1.9 (สี่ตัวยังเป็นข้อเสนอ จำนวนชั้นการยืนยันเท่าเดิม ทำทันทีไม่ได้)
- ชุด CRM อื่นไม่มีชุดใดตรึงเลขชั้นของสี่ตัวนี้ · `qc-risk-tiers` (กลาง) ไม่ได้แก้

## ข้อค้นพบ

`commissions.reject` ยังเป็นชั้น 3 ทั้งที่ `commissions.approve` เป็น 4 แล้ว และไม่มีคำสั่งถอนการปฏิเสธในทะเบียนเช่นกัน — ไม่อยู่ในรายการที่เจ้าของอนุมัติ จึงไม่แตะ (ยังไม่เป็นเครื่องมือ AI)

## ผลด่าน

ข้อ T1.1–T1.9 ของ `qc-crm-native-c9` รันแยกโดยไม่ใช้ฐานข้อมูล: 9/9 · บนตารางชั้นก่อนแก้ 7/9 (T1.3 T1.4 ล้มตามคาด)
ด่านบนฐาน QC ยังไม่ได้รัน (รอคิว): `qc-crm-native-c9` · `qc-risk-tiers` · `qc-crm-ai-coverage` · `qc-mcp-read-guard` · `qc-crm-native-c2a` · `qc-crm-native-c2b` · `qc-ai-proposals`
