# HRAPI-0 — ฐานของ HR API เต็มรูปแบบ (21 ธ.ค. 2569 · `wip/hr-api-full`)

ไม่มี op ธุรกิจใหม่ — มีแค่กลไก พิสูจน์บน 14 op เดิม

## สิ่งที่สร้าง
| ส่วน | ไฟล์ | สรุป |
|---|---|---|
| ผู้กระทำ/ผู้ดู (R2) | `hr/api/actor.ts` | `hrOpViewer` (คีย์ = ผู้ออกคีย์ที่ยังเป็นเจ้าของร้าน · คน = Membership จากฐาน) · `hrOpUserId` = User.id จริง · `hrReadViewer` = ตัวอ่าน H4.8 เท่านั้น · `hrToolKeyActor` (MCP) โหลดผู้ออก/scope/ระบบจากแถวคีย์ |
| สิทธิ์ของคน + meta ของ op | `hr/api/access.ts` | แปลง scope ของคีย์ → ด่านหน้าจอจริง (`hrPersonCan`/`hrPersonCanOp`) |
| ช่องทาง (R1) | `hr/api/op.ts` · `http-errors.ts hrChannelRefusal` · `dispatch.ts` | `rest+tool` / `tool` / `rest` + `person` · ประกาศผิด = โยนตอนโหลดทะเบียน |
| สะพาน | `hr/api/tools.ts` · `ai/tools-hr.ts` | อ่านทันที · เขียน = kind `hr.<opId>` · ด่านก่อนจอง · ยืนยัน 2 ชั้น · basis (กันข้อมูลเก่า) · ≤ 8 KB |
| scope/ชุด | `core/permissions.ts` · `api-keys/scopes.ts` · `hr/api/keys.ts` · `ApiKeysCard.tsx` | ตารางล่าง |
| ข้อสอบ | `scripts/qc-hr-api-0.mts` (27 ข้อ) · fitness F13.19–F13.22 | |

ฐานข้อมูล: คอลัมน์ user id ของ HR (`filedById` `decidedById` `requestedByUserId` `createdById` `approvedById` …) เป็น `String?` ไม่มี FK — ฐานจึงไม่กัน id ปลอมให้ ต้องใช้ `hrOpUserId` เสมอ

### ตัวอ่านเดิม 13 ตัวใช้ผู้ดูอะไร
- คีย์ (REST และ MCP): `hrReadViewer` = ผู้ดูสังเคราะห์เดิม (10 ตัว) · `hrOpViewer` = ผู้ออกคีย์ (รายงาน + สลิป) — คำตอบ REST เดิมไม่เปลี่ยน
- คน: Membership ของเขาเองทุกตัว ⇒ สาขา/เงินเดือนเท่าหน้าจอ (`hr.payroll.read` = `canViewPayroll` · MANAGER ไม่ผ่านเอง)
- คำตอบผ่าน `serialize.ts` ทุกทาง

### scope ใหม่ (ของคีย์เท่านั้น ให้คนไม่ได้)
| scope | ใช้กับ | ชุด |
|---|---|---|
| `hr.roster.write` | ตารางกะ | hr-operate, hr-admin |
| `hr.time.write` | ยื่นแก้เวลา โอที สลับกะ เช็กลิสต์ | hr-operate, hr-admin |
| `hr.time.decide` | ตัดสินใบลา แก้เวลา โอที สลับกะ | hr-operate, hr-admin |
| `hr.employee.write` | ทะเบียนพนักงาน · ล้าง PIN (tool) | hr-admin |
| `hr.settings.write` | ค่าตั้ง · เพิกถอนคีย์ (tool) | hr-admin |
| `hr.payroll.write` | Tier 3 ทั้งหมดที่ไม่ใช่การจ่าย | hr-payroll-manage (ยินยอม) |
| `hr.payroll.pay` (คีย์ RBAC เดิม) | จ่าย / กลับรายการ / ไฟล์โอน | hr-payroll-manage (ยินยอม) |
| `hr.files.read` | ไฟล์ที่สร้างไว้แล้ว (REST) | hr-payroll-manage (ยินยอม) |

🔴 op ที่ตัดสินใบลาต้องใช้ `hr.time.decide` ห้ามใช้ `hr.leave.decide` — คีย์ `hr-leave` ที่ออกไปแล้วถือ `hr.leave.decide` ไว้แค่ยื่นแทน (F13.22 กัน)

## วิธีเพิ่ม op (ใบ HRAPI-1…11)
1. เพิ่ม op ใน `hr/api/ops/<area>.ts` ด้วย `defineHrOp({...})` แล้วต่อเข้า `registry.ts`
2. `action` = scope ของคีย์จากตารางข้างบน · `test: "qc-hr-api-<n>"` · summary เป็น ASCII · label ไทย · input `.strict()`
3. `tool: { name: "hr_<area>_<verb>", skill: "hr|hr_time|hr_payroll|hr_settings|hr_self", hint?, risk? }`
4. `hr: {...}` เท่าที่ต้องใช้:
   - `channel` ไม่ใส่ = `rest+tool` (มี tool) / `rest` (ไม่มี) · Tier 3 = `"tool"` · ไฟล์ = `"rest"` ไม่มี tool
   - `person: true` + `channel: "tool"` = ของตัวพนักงานเอง (`/me/*`)
   - `personKeys` = คีย์ RBAC ของปุ่มจริง (มีตัวใดตัวหนึ่ง) — บังคับกับ `hr.time.*` `hr.payroll.write` `hr.files.read` · `personGate` = กติกาที่คีย์บอกไม่ได้
   - `needs` = scope ที่คีย์ต้องถือเพิ่ม · `params` = enum/คำอธิบายของตัวแปรใน path
   - `target` = ชื่อของที่จะแตะ (ขึ้นการ์ดยืนยัน) + ตรวจว่าผู้กระทำมองเห็น · ชื่อผ่าน `plainText` · `{ok:false, gone:true}` = ของหายหลังเสนอ
   - `basis` = สตริงของข้อมูลที่ใช้ตัดสินใจ (ยอดรอบ · updatedAt) — งานเงินต้องมี
5. ใน handler: `const viewer = await hrOpViewer(actor)` ส่งให้บริการที่มีด่าน · user id = `viewer.userId` · ห้าม `hrReadViewer` · ห้ามเรียก server action
6. `payslip` `self` `ai` ลาก env — โหลดใน handler ด้วย `await import(...)`
7. คำตอบ = ฟังก์ชันใหม่ใน `serialize.ts` ทีละช่อง · อ่านเงินเดือน = `auditPayRead` ก่อนตอบ
8. op `danger` ต้องมีช่อง `reason` (≥ 5) · งานเงินที่ไม่ใช่ danger ใส่ `tool.risk: "DESTRUCTIVE"`
9. เติมชื่อเครื่องมือในสกิลนั้นที่ `ai/skills.ts` · รัน `gen-hr-api-docs.mts`
10. ข้อสอบ: ทางเข้าจริงแบบ `qc-hr-api-0.mts` (REST · `runTool` · `executeProposal`)

## เครื่องมือของ 14 op (method path · scope · เครื่องมือ · สกิล) — ทั้งหมด channel `rest+tool`
| op | REST | scope | เครื่องมือ | สกิล |
|---|---|---|---|---|
| units.list | GET /units | hr.employee.read | hr_units_list | hr |
| employees.list | GET /employees | hr.employee.read | hr_employees_list | hr |
| employees.get | GET /employees/{employeeId} | hr.employee.read | hr_employees_get | hr |
| shifts.list | GET /shifts | hr.roster.read | hr_shifts_list | hr_time |
| roster.list | GET /roster | hr.roster.read | hr_roster_list | hr_time |
| attendance.day | GET /attendance/day | hr.roster.read | hr_attendance_day (คีย์เท่านั้น) | hr_time |
| attendance.month | GET /attendance/month | hr.roster.read | hr_attendance_month | hr_time |
| leavePolicies.list | GET /leave-policies | hr.leave.read | hr_leave_policies_list | hr_time |
| leaves.list | GET /leaves | hr.leave.read | hr_leaves_list | hr_time |
| leaveBalances.list | GET /leave-balances | hr.leave.read | hr_leave_balances_list (คีย์เท่านั้น) | hr_time |
| leaves.create | POST /leaves | hr.leave.request + hr.leave.decide | hr_leaves_create | hr_time |
| reports.get | GET /reports/{report} | hr.employee.read + ตามรายงาน | hr_reports_get | hr |
| payslips.history | GET /employees/{employeeId}/payslips | hr.payroll.read | hr_payslips_history | hr_payroll |
| payslips.get | GET /payslips/{runId}/{employeeId} | hr.payroll.read | hr_payslips_get | hr_payroll |

## ต่างจาก COMMON
1. เครื่องมือเขียนมือเดิมปฏิเสธคีย์ทุกใบ จึงสร้าง `hr_attendance_day` / `hr_leave_balances_list` ให้คีย์เท่านั้น (คนถูกชี้ไป `hr_who_is_on_today` / `hr_leave_balance`)
2. ตัวอ่านเดิมของคีย์ยังใช้ผู้ดูสังเคราะห์ STAFF (R2 ห้ามเฉพาะงานเขียน) เพื่อให้คำตอบ REST เดิมไม่เปลี่ยน
3. `hr_settings` / `hr_self` ประกาศไว้ใน `SKILL_TABLE` แต่ยังไม่ยื่น เพราะ qc-ai-skills SK-1.3 ห้ามสกิลเปล่า — ใส่เครื่องมือตัวแรกแล้วโผล่เอง
4. ท้าย commit ใช้ `Co-Authored-By: Claude Code` ตามค่าของ harness ไม่ใช่ `Claude Opus` ใน R7
5. ไม่ได้ลบ `tsconfig.tsbuildinfo` ก่อน typecheck (คำสั่งลบถูกด่านความปลอดภัยปฏิเสธ) — สคริปต์ studio ล้างฝั่งเครื่องนั้นเอง

## ข้อสอบเดิมที่แก้ (`ORACLE-EDIT (HRAPI-0)`)
- h4.8: S2 S3 S8 P2 P3 P4 เป็นแบบ "ของเดิมไม่เปลี่ยน + ของต้องห้ามไม่มี" · ข้อพฤติกรรม (A* F* Q1 D0) ไม่แตะ
- h4.3: S1.2 เป็นแบบเดียวกัน · **เลิกใช้ S1.6 และ S1.7** (เทียบ diff กับฐาน แดงอยู่แล้วบน main) — ไม่ได้เลิกข้ออื่น
- vis-5d: เติม testid ของ 3 ชุดสิทธิ์ใหม่ (ไม่ได้รัน ต้องมีเซิร์ฟเวอร์)

## ผล
- qc-hr-api-0 27/27 · qc-hr-h4.8 48/48 · qc-hr-h4.3 43/43 · qc-mcp-platform 76/76 · qc-ai-skills / tools-batch-b / proposals / plan exit 0
- fitness 61/61 · fitness:hr 9/9 · typecheck (studio) รอบแรก 4 error รอบสอง 0 error ที่ 9de582332
- ลองทำโค้ดเสีย 5 แบบ (ด่านเงินเดือน · ด่านก่อนจอง · ช่องทาง · ผู้ออกคีย์ · คีย์ต้องห้าม) ข้อสอบแดงครบ — ด่านเงินเดือนไม่แดงในรอบแรก จึงเพิ่มข้อตรวจใน M3
- seed-hr-qc 33/34: D1 **เป็นช่องโหว่จริงของสคริปต์ seed ไม่ใช่ครั้งเดียว** — trigger LEDGER_GUARD ของบัญชีห้ามลบสมุดรายวัน ร้านเก่าจึงเหลือแถวทุกครั้งที่รัน ไม่ได้แก้

## ยังไม่ได้ตรวจ
- หน้าจอการ์ดคีย์ API ที่มี 6 ชุด (ไม่ได้เปิดเซิร์ฟเวอร์) · qc-hr-vis-5d · ข้อสอบของบัญชี/บอร์ดงาน/สมาชิก/POS/CRM (แตะแค่ตารางรหัส error + คู่มือ)
- ไม่ได้เรียกโมเดลจริงหรือลูกข่าย MCP จริง

## คำถามถึงผู้คุม
1. การ์ดแสดงชุด hr-operate / hr-admin / hr-payroll-manage แล้ว แต่ยังไม่มี op ใช้ — อย่าขึ้น main ก่อนใบ 2–9 หรือให้ซ่อนไว้ก่อน?
2. ไม่มีชุดเดียวที่ได้ทั้งงานบุคคลและเงินเดือน (ต้องใช้สองคีย์ = ต่อ MCP สองครั้ง) — ต้องการชุดรวมไหม?
3. เจ้าของร้านถามสลิปในห้องเลขาร่วม สมาชิกห้องเห็นคำตอบ — ยอมรับได้ไหม? (เครื่องมือค่าแรงเดิมเป็นแบบเดียวกัน)
4. error ที่ไม่ใช่คำปฏิเสธของเรา `runTool` คืนข้อความดิบ (ทาง MCP แปลงให้ แต่ `/api/v1/ai/tools` ไม่แปลง) — เป็นของเดิมทั้งแพลตฟอร์ม ไม่ได้แก้
