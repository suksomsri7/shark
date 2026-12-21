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
