# HRAPI-FINAL-FIX — รอบแก้สุดท้ายก่อนส่งขึ้น (23 ธ.ค. 2569)

branch `wip/hr-api-final-fix` แตกจาก `e353f2f14` · worktree `/root/projects/shark-hr-l3` (QC เลน 3) · ไม่ push ไม่ deploy ไม่แตะ production
ผลดิบ `/root/hr-runs/hrapi-final-fix/` · รหัสข้อสอบ `final:` = `scripts/qc-hr-api-final.mts` · `sync:` = `qc-hr-api-sync` · `0b:` = `qc-hr-api-0b` · `cards:` = `qc-hr-api-cards` · `inbox:` = `qc-mobile-inbox-mcp`
`H/` = `src/lib/modules/hr/api/` · `A/` = `src/lib/ai/` · `O/` = `src/lib/oauth/`

## 1. ต่อ finding (ทุกข้อเปิดโค้ดที่ e353f2f14 แล้วยังเป็นจริง)

| ข้อ | ยังจริงที่ e353f2f14 | แก้ที่ | ข้อสอบ |
|---|---|---|---|
| B1 upcoming_schedule + กวาดเครื่องมือระบบอื่น | ใช่ | `A/tools.ts:2272` · ตัดสินที่ `H/caller.ts:63` (`hrDataHidden` → `hrCallerOf`) · ตารางข้อ 2 | final: B1 B3 B4 C3 |
| kanban ลิงก์/การ์ดงานบุคคล | ใช่ | `A/kanban-hr-mask.ts` · `A/tools-kanban.ts:76` | final: B2 C3 |
| F1 approvals ทุกชนิด Hr* | ใช่ | `H/caller.ts:55,61` | final: A1 |
| F2 เงินใต้หัวข้อเวลา | ใช่ | `H/ops/time-read.ts:176` (hr_labor_get → hr_payroll) · `H/tools.ts:279` `payWithheld` · `H/actor.ts:114,122` · `H/ops/requests-read.ts:46` · ข้อความ `H/consent.ts:27` | final: F2 F2T · fitness F13.33 |
| F3 ชื่อ `hr_` ที่ไม่รู้จัก = ลับ | ใช่ | `H/tools.ts:105` | sync: L3 |
| F4 เชื่อมใหม่แคบลง = ถอนของเดิม | ใช่ | `O/token-endpoint.ts:182` · `H/consent.ts:21` | sync: G2 |
| F5 ออกจากงาน = ตัดแอปใน tx เดียว | ใช่ | `O/revoke.ts:12` · `src/lib/modules/hr/lifecycle.ts:557` · `src/lib/staff/service.ts:636,706` · เชิญกลับไม่ฟื้น `O/grants.ts:59` `O/token-endpoint.ts:253` | sync: O1 O2 O3 (บังคับให้ตัดล้ม ⇒ การสิ้นสุดการจ้างย้อนทั้งก้อน) |
| F6 เครื่องมือเขียนมือใช้ตัวตัดสินเดียว | ใช่ | `A/tools-hr.ts:49` · `H/ops/leave.ts:83` (hr_leave_balances_list ลับเท่า hr_leave_balance) | final: F6 |
| N1 ประเภทการลา | ใช่ | `H/ops/leave.ts:55` · `roster.ts:70` · `requests-read.ts` · `reports.ts:33` · `time-read.ts` · `A/tools-hr.ts` · `A/tools.ts` | final: N1 |
| N2 log เซิร์ฟเวอร์ | ใช่ | `src/lib/mcp/feedback.ts:141` | final: N2 |
| N3 leka_report_problem | ใช่ | `src/lib/mcp/feedback.ts:272` · `call-log.ts:52` | final: N3 |
| N4 การเชื่อมต้องยังอยู่ตอนกดยืนยัน | ใช่ | `H/tools.ts:431,451` · `src/lib/modules/hr/ai.ts:420` · เก็บที่ `A/tools-hr.ts:31` | final: N4 |
| N5 กล่องรออนุมัติถามด่านเดียวกับตอนกด | ใช่ | `A/secretary/inbox.ts:140-141` | final: N5 |
| N6 เหตุผลที่ตีกลับไม่เข้าความจำ | ใช่ | `A/secretary/hr-private.ts:8` · `teach.ts:187` | final: N6 |
| N7 ตรึงเครื่องมือต่อหัวข้อ | ใช่ | `scripts/hr-api-ratchet.mts` CONSENT_PIN | final: N7 · fitness F13.32 |
| N8 ผู้เรียกไม่รู้ชนิด = ปฏิเสธ | ใช่ | `H/caller.ts:69` · `A/tools-hr.ts:69` | final: N8 |
| ข้อสอบ J1 · C3 · O1/C1/U1 | — | J1 สามทาง (เพิกถอน · ย้ายระบบ · หมดอายุ) · C3 ตัดสินจากข้อมูลจริงทุกเครื่องมืออ่าน + ตัวควบคุมบวก · O1/C1/U1 ทำจริง ไม่อ่านโค้ด | 0b: J1 · final: C3 · sync: O1 C1 U1 |
| vis-5d S3 (ไฟล์) | — | ปลดผ่าน `scripts/qc-hr-retired.mts` มี ORACLE-EDIT · ตัวตรึง sha ของ payroll-rules ยังอยู่ | vis-5d |

### ข้อเพิ่มจากการลองจริง (L)

| ข้อ | แก้ที่ | ข้อสอบ |
|---|---|---|
| L1 ป้าย "CRM" → งานบุคคล / HR | `apps/mobile/src/i18n/th.ts:588` `en.ts:587` | inbox: HR1 |
| L2 แท็บเงิน · ลบ/ยกเลิก จากทะเบียน (เว็บ = แอป) | `H/tools.ts:124` `hrKindClass` · `A/kind-tables.ts:222` · `apps/mobile/src/api/secretary.ts:1283` | inbox: HR2 (ไล่ทั้งทะเบียน 115 งาน) |
| L3 หมายเหตุไม่ขึ้นการ์ด | `H/ops/pay-adjust-write.ts:83` และทุก op ที่ใช้บรรทัด "มีข้อความ N ตัวอักษร" | final: L3 · cards: T1 K1 |
| L4 «» หายจากการ์ด | `H/card.ts:23` ซ้ำเครื่องหมายเป็นสองตัว · ขึ้นบรรทัด = ↵ · ตัวที่มองไม่เห็น = `[U+XXXX]` | final: L3 · cards: T1 N1 |
| L5 คำต่อชนิดผู้เรียก | `src/lib/mcp/tools.ts:89` (คีย์: บอกสิทธิ์ที่ขาด) · `H/http-errors.ts:21` (คน/แอป: พูดถึงบัญชี) | final: L5 |
| L6 คำยินยอมตามสิทธิ์ของคนนั้น | `H/consent.ts:55` · `O/skill-choice.ts` | final: L6 |
| L7 วันที่ดิบบนการ์ด | `H/payroll-card.ts:108` · `opening-ytd-write.ts` | cards: D1 · `qc-hr-api-7` L7 |
| L8 เสนอแก้ที่ไม่มีอะไรเปลี่ยน | `H/card.ts:69` · `H/tools.ts` | cards: N2 (ทุก op แบบ PUT/PATCH) |
| L9 การ์ดและฟอร์มออกจากงานบอกว่าตัดแอป | `H/ops/lifecycle-write.ts:74` · `messages/{th,en}` offboard.payslips | final: L9 |

**ทำไมตัวตรวจตอนโหลดทะเบียนไม่จับ L3**: มันถามแค่ "ช่องนี้มีบรรทัดบนการ์ดไหม" — บรรทัด "มีข้อความ 21 ตัวอักษร (ไม่แสดง)" จึงผ่าน · ตอนนี้ `cardProblems` (`H/card.ts:54`) รับค่าที่คนพิมพ์ทุกตัวตามสคีมา (`typedValues` `H/op.ts:72`) แล้วบังคับให้ข้อความครบทุกตัวอยู่บนการ์ด ไม่ครบ = เสนอไม่ได้ · ตัวบรรทัดแบบซ่อนถูกถอดออกทั้งระบบ

## 2. กวาดเครื่องมือนอกงานบุคคลที่คืนข้อมูลงานบุคคล

| เครื่องมือ | ข้อมูลที่ออก | ผล |
|---|---|---|
| upcoming_schedule | ชื่อ วัน ประเภทการลา | แก้ — ต้องมีหัวข้อเวลา (hr_time) |
| kanban: list / get board / search / overdue / my tasks / card detail + ข้อความสรุปตอนเขียน | การ์ดที่ HR เปิดเอง ("หาคนแทน … ลาป่วย", ทดลองงาน, ออกจากงาน) · ลิงก์ใบลา/พนักงาน | แก้ — ใบลา ⇒ hr_time · พนักงาน/checklist ⇒ hr |
| calendar_agenda | จำนวนวันลา/วันเงินเดือนของตัวเอง | แก้ — hr_self |
| account_posting_issues · สมุดรายวัน/แยกประเภท · account_wht_filing_state (ภ.ง.ด.1) | รอบเงินเดือนที่ยังไม่ลงบัญชี · บรรทัดเงินเดือน · ภาษีรวม | แก้ — hr_payroll |
| approvals_pending · approval_decide | คำขอ Hr* | แก้ทุกชนิด (F1) |
| booking list_staff / available_slots | พนักงานของระบบจอง (ตารางของตัวเอง ลูกค้าเห็นอยู่แล้ว) | ไม่ใช่ข้อมูล HR |
| crm_commissions* | ตารางของ CRM · มีแค่สถานะ `payroll` | ไม่ต้องแก้ |
| account_wht_pnd1k | จากเอกสารบัญชี ไม่ใช่รอบเงินเดือน | ไม่ต้องแก้ |
| สรุปการเชื่อมระบบของบัญชี · งบกำไรขาดทุน | ยอดรวมบัญชีเงินเดือนระดับร้าน | ข้อมูลบัญชี ไม่ต้องแก้ |
| ข้อมูลส่วนตัวสมาชิก · ผู้รับมอบ CRM ที่ลา · analyst / digest | ไม่มีเครื่องมือเปิดออก | — |

## 3. ผลชุดสอบ
รันทีละชุดบนฐาน QC เลน 3 · คอมมิตหลัง 1d96e00f9 แก้เฉพาะข้อความ/คู่มือ/ข้อสอบ และชั้น "ลบ/ยกเลิก" ของ 1 งาน · คอมมิตสุดท้าย = บันทึกนี้อย่างเดียว

| ชุด | ผล | คอมมิต |
|---|---|---|
| docs --check | ผ่าน | 0bfb74b3c |
| fitness | 72/72 | 0bfb74b3c |
| fitness:hr | 9/9 | 1d96e00f9 |
| qc-ai-proposals | 16/16 | 0bfb74b3c |
| qc-ai-skills | 24/24 | 0bfb74b3c |
| qc-ai-tools | 18/18 | 1d96e00f9 |
| qc-ai-tools-batch-b | 98/98 | 1d96e00f9 |
| qc-hr-api-0 | 27/27 | 1d96e00f9 |
| qc-hr-api-0b | 25/25 | 0bfb74b3c |
| qc-hr-api-1 | 16/16 | 1d96e00f9 |
| qc-hr-api-10 | 21/21 | 1d96e00f9 |
| qc-hr-api-10b | 41/41 | 1d96e00f9 |
| qc-hr-api-1b | 20/20 | ca7babdef |
| qc-hr-api-2 | 74/74 | 0bfb74b3c |
| qc-hr-api-2b | 18/18 | 0bfb74b3c |
| qc-hr-api-3 | 69/69 | ca7babdef |
| qc-hr-api-3b | 21/21 | 0bfb74b3c |
| qc-hr-api-4 | 24/24 | 1d96e00f9 |
| qc-hr-api-4b | 20/20 | 0bfb74b3c |
| qc-hr-api-5 | 21/21 | ca7babdef |
| qc-hr-api-5b | 17/17 | 1d96e00f9 |
| qc-hr-api-6 | 18/18 | 1d96e00f9 |
| qc-hr-api-6b | 13/13 | 1d96e00f9 |
| qc-hr-api-7 | 23/23 | 0bfb74b3c |
| qc-hr-api-78 | 22/22 | 0bfb74b3c |
| qc-hr-api-78b | 15/15 | 0bfb74b3c |
| qc-hr-api-7b | 22/22 | 1d96e00f9 |
| qc-hr-api-8 | 19/19 | 0bfb74b3c |
| qc-hr-api-8b | 19/19 | 0bfb74b3c |
| qc-hr-api-9 | 21/21 | 0bfb74b3c |
| qc-hr-api-9-pending | 3/3 | 0bfb74b3c |
| qc-hr-api-9b | 10/10 | 0bfb74b3c |
| qc-hr-api-9c | 18/18 | 0bfb74b3c |
| qc-hr-api-cards | 7/7 | 0bfb74b3c |
| qc-hr-api-final | 22/22 | 0bfb74b3c |
| qc-hr-api-int | 11/11 | 0bfb74b3c |
| qc-hr-api-int2 | 13/13 | 1d96e00f9 |
| qc-hr-api-int2b | 14/14 | 0bfb74b3c |
| qc-hr-api-svc | 396/396 | 1d96e00f9 |
| qc-hr-api-sync | 23/23 | 0bfb74b3c |
| qc-hr-h4.3 | 43/43 | 1d96e00f9 |
| qc-hr-h4.8 | 48/48 | ca7babdef |
| qc-hr-vis-5d | 25/28 แดง S2 S4 I4 (เดิม ดูข้อ 7.4) | 1d96e00f9 |
| qc-mcp-oauth | 97/97 | 0bfb74b3c |
| qc-mcp-platform | 77/77 | 1d96e00f9 |
| qc-mobile-inbox-mcp | 74/74 | ca7babdef |

- typecheck เต็มบนเครื่องสตูดิโอ: rc=0 errors=0 `STUDIO_TYPECHECK_DONE` ที่ ca7babdef และรันซ้ำที่คอมมิตสุดท้าย (ผลอยู่ในรายงานส่งผู้คุม)
- tsc ของแอปมือถือ: 0 error ที่ 59a6db967 · โฟลเดอร์ apps ไม่เปลี่ยนตั้งแต่นั้น
- ข้อสอบเดิมที่แก้ความคาดหวังเพราะกติกาใหม่ ติดป้าย `ORACLE-EDIT (HRAPI-FINAL-FIX …)` ทุกจุด — ส่วนใหญ่คือข้อที่เคยสั่งว่า "เหตุผล/หมายเหตุต้องไม่อยู่บนการ์ด" กลับเป็น "ต้องอยู่ครบ" ตาม L3 (คำตอบอื่น ประวัติ API และ log ยังต้องไม่มี)

## 4. ลองพังทีละตัว
วิธี: พังตัวกันทีละตัวแล้วรันชุดที่เฝ้า · ตัวที่เฝ้าคนละข้อรวมรอบเดียวกันเพื่อประหยัดเครื่อง (แยกเหตุด้วยชื่อข้อย่อยที่แดงใน log) · สคริปต์ `/root/hr-runs/hrapi-final-fix/mut.py` · log `mut/`
แดงครบ 66/66 · รอบแรก `l7-date` เขียว (ชุด cards ไม่มีการ์ดอนุมัติรอบที่ลงบัญชี) ⇒ เพิ่มข้อ L7 ใน `qc-hr-api-7` แล้วแดงตามต้องการ

b1-upcoming→B1 · kb-read→B2 · agenda→B3 · acc-flag→B4 · f2-pay→F2 · f6→F6 · n1-list→N1 · n2→N2 · n3-case→N3 · n4-op→N4 · n5-op→N5 · l5-key→L5 · l9-card→L9 · b1-one-rule→B1/B2 · kb-told→B2 · acc-mask→B4 · f2-inbox→F2 · f6-balances→F6 · n1-inbox→N1 · n3-log→N3 · n4-hand→N4 · n5-hand→N5 · kb-mine→B2 · acc-pnd1→B4 · n1-month→N1 · n4-store→N4 · kb-links→B2 · acc-runs→B4 · n1-today→N1 · kb-total→B2 · n1-report→N1 · kb-life→B2 · n1-upcoming→N1 · f1-entity→A1 · f2-skill→F2/F2T/N7 · f2-text→F2T · f3-unknown→L3 · f4-readonly→G2 · f5-hr→O1/O2 · f5-row→O3 · f4-cut→G2 · f4-same→G2 · f5-staff→O1/O2 · f5-tokens→O2 · f5-rejoin→O2 · f5-refresh→O2 · g1-person→G1 · g1-cut→G1/O2 · n6→N6 · n6-unknown→N6 · n7→N7 · n8-caller→N8 · n8-ctx→N8 · j1-any→J1 · j1-moved→J1 · j1-expired→J1 · l1-label→HR1 · l2-money→HR2 · l2-cancels→HR2 · l3-check→K1 · l7-date→L7 · l8-same→N2 · l3-card→L3 · l4-double→L3 · l5-person→L5 · l6-text→L6

## 5. สิ่งที่ผู้ใช้เห็นต่างไป
- แอปภายนอกที่คนเชื่อมไว้: ไม่ติ๊กหัวข้องานบุคคล = ปฏิทินรวม บอร์ดงาน ปฏิทินส่วนตัว และบัญชี ไม่พาข้อมูลงานบุคคล/เงินเดือนออก และบอกว่าไม่ได้แสดง
- ค่าแรงรวม (`hr_labor_get`) ย้ายไปหัวข้อเงินเดือน · รายการโอทีและคำขอในหัวข้อเวลาไม่มียอดเงินถ้าไม่ติ๊กเงินเดือน
- เชื่อมใหม่แบบแคบลง = การเชื่อมเดิมที่กว้างกว่าของแอปเดียวกันถูกตัด · ออกจากงาน/ถอนสิทธิ์ = แอปถูกตัดทันที เชิญกลับต้องเชื่อมใหม่
- ห้องที่มีคนอื่น: เห็นว่าใครลาวันไหน ไม่เห็นประเภท · วันลาคงเหลือและรายงานการลาถามได้เฉพาะแชทส่วนตัว
- การ์ดยืนยันแสดงข้อความที่พิมพ์ครบทุกตัว (เดิมเหตุผล/หมายเหตุถูกซ่อน) · แอปภายนอกยังได้แค่ชื่องาน
- เสนอแก้ที่ทุกช่องเท่าเดิม = ตอบว่า "ไม่มีอะไรเปลี่ยน"
- มือถือ: ป้าย "งานบุคคล" · แท็บเงิน และลบ/ยกเลิก ตรงกับงานจริง (จ่ายตามที่คำนวณไว้อยู่แท็บเงิน ไม่อยู่แท็บลบ/ยกเลิก)
- หน้าความยินยอมบอกเฉพาะสิ่งที่คนนั้นให้แอปทำได้จริง

## 6. ชื่อเดิมในข้อความที่สายงานนี้เพิ่ม (กติกาชื่อใหม่ 23 ธ.ค.)
ไล่ diff เทียบ merge-base กับ origin/main (`aa9944c3f`) · แก้เป็นเลขา / Lekha แล้วทั้งหมด:
`H/consent.ts` ข้อความอังกฤษ 2 แห่ง · `H/openapi.ts` 3 บรรทัด + ชื่อเอกสาร · `H/ops/{settings-policies ×2, settings-read, statutory-read, requests-write}.ts` · `src/lib/api-keys/scopes.ts` (ชุด payroll-manage) · `messages/en/common.json` consentManage · `docs/api/MCP.md` 2 บรรทัด · `docs/api/HR-API.md` + `endpoints.md` (ผ่านตัวสร้าง) · `skills/shark-hr-api/SKILL.md`
โดเมน: คู่มือ HR ใช้ `$LEKHA_URL` · `/api/v1/hr/openapi.json` ใส่ที่อยู่จาก `publicOrigin()` · ที่เหลือในบรรทัดที่เพิ่ม = คอมเมนต์ 3 บรรทัด และชื่อภายใน (`SHARK_API_KEY`, `X-Shark-*`)
ข้อความเก่าที่เห็นข้าง ๆ แต่ไม่ได้แตะ (มีบน main อยู่แล้ว): `messages/en` consent ของชุด payroll-read "leave SHARK" · `scopes.ts` คำอธิบายชุดเดียวกัน · `messages/th` revokeApp "บัญชี SHARK" · `skills/shark-hr-api/references/recipes.md` (ชื่อ + โดเมน) · `docs/api/MCP.md` ส่วนอื่น

## 7. ไม่ได้แก้ / ต่างจากใบสั่ง
1. **ต่างจากคำสั่ง F2**: `hr_ot_requests_list` และ `hr_requests_list` ไม่ได้ย้ายหัวข้อ เพราะเนื้อหลักคือเวลาและคำขอ — คงใน hr_time แต่ตัดยอดเงินเมื่อไม่ได้ติ๊กเงินเดือน (final: F2)
2. คีย์ API แบบทั่วไป (ไม่ใช่คีย์ HR) ยังเห็นชื่อ+ประเภทการลาใน upcoming_schedule และชื่อการ์ดงานบุคคลในบอร์ด ตาม scope ของระบบนั้น — พฤติกรรมเดิมบน main ใบสั่งพูดถึงการเชื่อมของคน จึงไม่แตะ **ขอมติ**
3. ป้ายชื่อลาใน work entries ถูกตัดด้วยคำประกาศเดียวกับตัวอื่น แต่ไม่มีข้อมูลจริงในข้อสอบที่พิสูจน์ช่องนี้
4. `qc-hr-vis-5d` แดง 3 ข้อ (S2 S4 I4) เป็นตัวตัดสินขอบเขตของใบเก่าที่นับโค้ดของสายอื่นบน main ด้วย — แดงอยู่ก่อนใบนี้ (บันทึกไว้แล้วใน `hrapi-5-fix.md`) · `seed-hr-qc` D1 แดงเดิมเช่นกัน
5. ข้อความ "SHARK"/"ผู้ช่วย AI" บนจอเก่า และขอบปุ่มเว็บ — ไม่ใช่ของใบนี้ตามคำสั่ง
