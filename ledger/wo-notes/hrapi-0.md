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
| `hr.requests.read` (รอบแก้) | อ่านคำขอแก้เวลา/โอที/สลับกะ | hr-operate, hr-admin |
| `hr.settings.read` (รอบแก้) | อ่านค่าตั้ง | hr-admin |
| `hr.payrun.read` (รอบแก้) | อ่านรอบเงินเดือน/ปรับเงิน/ค่าจ้างรายคน | hr-payroll-manage (ยินยอม) |
| `hr.self.use` (รอบแก้) | op ของตัวพนักงานเอง — ไม่มีคีย์ใดถือได้ | — |
| `hr.roster.write` | ตารางกะ | hr-operate, hr-admin |
| `hr.time.write` | ยื่นแก้เวลา โอที สลับกะ เช็กลิสต์ | hr-operate, hr-admin |
| `hr.time.decide` | ตัดสินใบลา แก้เวลา โอที สลับกะ | hr-operate, hr-admin |
| `hr.employee.write` | ทะเบียนพนักงาน · ล้าง PIN (tool) | hr-admin |
| `hr.settings.write` | ค่าตั้ง · เพิกถอนคีย์ (tool) | hr-admin |
| `hr.payroll.write` | Tier 3 ทั้งหมดที่ไม่ใช่การจ่าย | hr-payroll-manage (ยินยอม) |
| `hr.payroll.pay` (คีย์ RBAC เดิม) | จ่าย / กลับรายการ / ไฟล์โอน | hr-payroll-manage (ยินยอม) |
| `hr.files.read` | ไฟล์ที่สร้างไว้แล้ว (REST) | hr-payroll-manage (ยินยอม) |

🔴 op ที่ตัดสินใบลาต้องใช้ `hr.time.decide` ห้ามใช้ `hr.leave.decide` — คีย์ `hr-leave` ที่ออกไปแล้วถือ `hr.leave.decide` ไว้แค่ยื่นแทน (F13.22 กัน)

## วิธีเพิ่ม op (ใบ HRAPI-1…11) — ฉบับรอบแก้ 22 ธ.ค. (แทนฉบับเดิมทั้งหมด)
คำว่า **ต้อง** ข้างล่าง = ไม่ทำแล้วทะเบียนโหลดไม่ขึ้น หรือ fitness/ข้อสอบแดง (ตัวตรวจ: `hrDeclarationProblem` ใน `hr/api/op.ts`)

### 1. ประกาศ
- เพิ่มใน `hr/api/ops/<area>.ts` ด้วย `defineHrOp({...})` ต่อเข้า `registry.ts` · summary ASCII · label ไทย · input `z.object({...}).strict()` · `test: "qc-hr-api-<n>"`
- `kind: "read"` ต้องเป็น GET · POST ที่ไม่เขียนอะไรเลย (คำนวณให้ดู) ต้องใส่ `hr.preview: true` · งานเขียนห้ามเป็น GET
- ห้าม `altActions` · `idempotency: "optional"` · `csvAlways` (จำเป็นจริง = เพิ่ม id ใน `CORE_OPTION_ALLOW` พร้อมเหตุผล)
- ชื่อช่อง input ห้ามชนตัวแปรของ path และ `HR_RESERVED_INPUT` (opId input params systemId hrSystemId basis expect requestedByUserId proposedByKeyId …)
- `tool: { name: "hr_<area>_<verb>", skill, hint?, risk? }` + ใส่ชื่อในสกิลนั้นที่ `ai/skills.ts` + รัน `gen-hr-api-docs.mts`

### 2. scope (`action`) — คีย์ที่ออกไปแล้วต้องไม่ได้อำนาจเพิ่ม
- scope รุ่นเดิม (`hr.employee.read` `hr.roster.read` `hr.leave.read` `hr.leave.request` `hr.leave.decide` `hr.payroll.read`) ตรึงรายการ op ไว้ใน `scripts/hr-api-ratchet.mts` (F13.23) — **งานเขียนใช้ไม่ได้** · การอ่านเพิ่มได้เฉพาะข้อมูลชนิดเดียวกับที่คีย์นั้นเห็นอยู่แล้ว โดยแก้รายการเอง
- ข้อมูลอ่านชนิดใหม่ใช้ scope ใหม่: `hr.requests.read` คำขอแก้เวลา/โอที/สลับกะ/กล่องคำขอ · `hr.settings.read` ค่าตั้ง · `hr.payrun.read` รอบเงินเดือน/ปรับเงิน/ค่าจ้างรายคน/ชั่วโมงทำงานที่ป้อนเงินเดือน (คนต้องเห็นเงินเดือน) · `hr.files.read` ไฟล์
- ตัดสินใบลา = `hr.time.decide` (ห้าม `hr.leave.decide`) · ของตัวพนักงานเอง = `hr.self.use` เท่านั้น
- `hr.needs` = scope ที่คีย์ต้องถือเพิ่ม

### 3. สิทธิ์ของคน
- **ทุก op เขียนต้องมี `hr.personKeys`** = คีย์ RBAC ของปุ่มจริง (ไม่มีค่าปริยายแล้ว) · op อ่านต้องมีเมื่อ scope ไม่มีด่านหน้าจอให้แปลง (`hr.requests.read` `hr.settings.read` `hr.files.read` `hr.time.*` …)
- คีย์ `hr.payroll.*` / `hr.payadjust.*` ผ่านเฉพาะคนที่เห็นเงินเดือนด้วย (MANAGER เฉย ๆ ไม่ผ่าน)
- งานเขียนที่ `action` / `needs` / `personKeys` แตะ payroll, payrun, payadjust, files **ต้องมี `hr.personGate`** — ใช้ของสำเร็จรูปจาก `../op`: `payView` · `allBranches` · `ownerOnly` · `gates(payView, allBranches)` (รอบเงินเดือน = ตัวหลัง) · ข้อยกเว้นเดียว: ขอปรับเงิน (`personKeys: ["hr.payadjust.request"]`) ใช้ `noPayGate: "<เหตุผล ≥ 10 ตัว>"`
- `hrReadViewer` ใช้ไม่ได้ใน op ใหม่ (โยน) — ใช้ `hrOpViewer(actor)`

### 4. งานเขียน — ต้องครบทุกข้อ
- `hr.channel` เขียนเอง: `"rest+tool"` หรือ `"tool"` (หรือ `"rest"` เมื่อไม่มีเครื่องมือ) · `hr.tier: 1 | 2 | 3`
- **tier 3** = แตะเงินเดือน/ปรับเงิน/ไฟล์ (บังคับ) + ล้าง PIN · เพิกถอนคีย์ · ค่าตั้งเงินเดือน (ผู้สร้างต้องใส่เอง ระบบเดาไม่ได้) ⇒ ต้องมี `channel: "tool"` · `target` · `card` · `basis` · ความเสี่ยงที่ประกาศเอง: `kind: "danger"` หรือ `tool.risk: "DESTRUCTIVE"` หรือ `hr.risk: { level: "NORMAL", reason }`
- `hr.target` → `{ ok: true, label, covers? }` ชื่อของที่จะแตะ + ตรวจว่าผู้กระทำมองเห็น · ไม่เห็น = `{ ok: false }` · หายหลังเสนอ = `{ ok: false, gone: true }`
- `hr.card(input, c)` → บรรทัดไทยของ **ทุกช่องใน input**: `line(ช่อง, ป้าย, ค่า)` · `change(ช่อง, ป้าย, เดิม, ใหม่)` เมื่ออ่านค่าเดิมได้ · `bahtTh(satang)` สำหรับเงิน · id ให้แปลงเป็นชื่อ
  - ช่องที่ไม่มีบรรทัด (และไม่อยู่ใน `covers`) = เสนอไม่ได้ · เกิน 1,500 ตัว/40 บรรทัด = ปฏิเสธ ไม่ตัด ⇒ op แบบกลุ่มต้องจำกัดจำนวนต่อครั้ง (แนะนำ ≤ 20)
  - **ค่าที่คนพิมพ์เอง** (ชื่อคน สาขา กะ ประเภทลา หัวข้อ รหัส เหตุผล ชื่อระบบ) ต้องผ่าน `typed(v)` → «ค่า» ทุกที่บนการ์ดและใน label ของ target · พนักงาน = `personTh(e)` (ตัวเดียวของทุก op) — HRAPI-INT (`qc-hr-api-int` Y1 ใส่ชื่อหลอกแล้วตรวจทุกการ์ด)
  - ห้ามผ่าน `plainText` กับค่าที่ผู้ใช้พิมพ์ยาว ๆ (ตัดที่ 60 ตัวเงียบ ๆ) — `line`/`change` ทำความสะอาดให้แล้ว
  - ช่องข้อความอิสระ (ลงท้าย reason/note/remark/comment …) ใช้ `privateLine` — เนื้อห้ามขึ้นการ์ด เว้น `reason` ของ op `danger` (สะพานเติมบรรทัด "เหตุผล" ให้เอง)
  - ข้อสอบต้องเรียก `cardGaps(BR, tc, op, base, alts)` จาก `scripts/hr-api-card-test.mts` (เปลี่ยนทีละช่องแล้วการ์ดต้องเปลี่ยน)
- `hr.basis` → สตริง หรือ object ของตัวเลขที่คนเห็น · **อนุมัติ/จ่าย/กลับรายการ ต้องประกาศ `hr.expect: ["netSatang", "count", "digest"]`** (ชื่อใน object) แล้วใน handler `const e = hrExpected(actor)` ส่งให้ตัวเทียบ**ในธุรกรรมของบริการ** (`approvePayrollRunAs` มี `expect` อยู่แล้ว · จ่าย/กลับรายการยังไม่มี — ใบเงินเดือนต้องเพิ่มที่บริการ) · ไม่เรียก `hrExpected` = ข้อสอบแดง
- op `danger` ต้องมีช่อง `reason` (≥ 5)

### 5. ใน handler
- เรียกเฉพาะ `src/lib/modules/hr/*-gated.ts` (ใบ HRAPI-SVC) หรือบริการที่รับ viewer และตรวจเอง — ชื่อบริการที่ไม่มีด่านห้ามปรากฏในไฟล์ op (F13.24 + h4.8 S8 · รายชื่อ + ตัวแทนอยู่ใน `scripts/hr-api-ratchet.mts`) · ห้ามเรียก server action
- บริการคืน `{ ok: false, code, reason }` ส่งคืนตรง ๆ ได้ — ตัวห่อแปลงเป็น 409/422 (404 สำหรับ NOT_FOUND · 403 สำหรับ FORBIDDEN) พร้อมรหัสใน `hint: "code=…"` และข้อเสนอเป็น FAILED · รู้แน่ว่ายังไม่ได้เขียน ให้โยน `nothingWritten(...)` เอง (ปล่อย Idempotency-Key)
- สำเร็จบางส่วน: `doneTh: (data) => string` อ่านผลดิบของ handler (รวม `note` ที่ถูกตัดจากคำตอบ)
- คำตอบ = ฟังก์ชันใน `serialize.ts` ทีละช่อง · ชื่อช่องต้องห้ามถูกตัดทั้ง REST และเครื่องมือ (`output.ts`: note(s) reason …Note …Reason url …Url bank… taxId accountNo ip device… ฯลฯ) — ตั้งใจส่งจริงให้ใส่ `hr.exposes: ["<ชื่อช่อง>"]` · เลขบัตร/ปสส./บัญชีคน/PIN/พิกัด เปิดไม่ได้
- อ่านเงินเดือน = `auditPayRead` ก่อนตอบ · `payslip` `self` `ai` โหลดด้วย `await import(...)`

### 5b. ข้อความส่วนตัว (`hr.private`) — HRAPI-1-FIX 22 ธ.ค. · **ต้อง**ประกาศ ไม่งั้นทะเบียนโหลดไม่ขึ้น (ข้อความบอกชื่อ op และช่อง)
บันทึก HR · ใบเตือน · คะแนน · เหตุผลเลิกจ้าง · เหตุผล/หมายเหตุของคำขอ ออกให้คนได้เฉพาะแชทส่วนตัวของเขา (คีย์ API ไม่มีห้อง ไม่กระทบ — แต่ serializer ต้องไม่ให้ช่องพวกนี้กับคีย์อยู่แล้ว)
- **บังคับเมื่อ** op มีเครื่องมือ และ (ก) `hr.exposes` มีช่องข้อความอิสระ หรือ (ข) งานเขียนที่ input (ทุกชั้น) มีช่องชื่อลงท้าย reason/note(s)/remark/comment/symptom/memo/title/body/message/content/detail(s)/description/purpose หรือข้อความไม่มีรูปแบบที่ `.max()` เกิน 100
- เลือกหนึ่งอย่าง:
  - `private: true` (หรือฟังก์ชัน `(c) => boolean`) = ห้องที่มีคนอื่นปฏิเสธทั้งคำสั่ง — ใช้กับงานที่ตัวเรื่องเองเป็นความลับ: บันทึก/ใบเตือน/ประเมิน สิ้นสุดการจ้าง ปฏิเสธคำขอพร้อมเหตุผล
  - `private: { strip: ["reason", "note"] }` = **การอ่านเท่านั้น** ตัดช่องแล้วบอก `withheld` — ใช้กับรายการที่ยังมีประโยชน์เมื่อไม่มีเหตุผล · ต้องครบทุกช่องข้อความใน `exposes`
  - `private: { none: "<เหตุผล ≥ 10 ตัว>" }` = ช่องนั้นไม่ใช่เรื่องของคน (แม่แบบของร้าน หมายเหตุคงที่) หรือการ์ดบอกแค่ว่า "มีข้อความ N ตัวอักษร" ผ่าน `privateLine` และเรื่องของงานไม่ลับ
- op `danger` แสดง `reason` เต็มบนการ์ดเสมอ ⇒ ถ้าเหตุผลเป็นเรื่องของคน ใช้ `true`
- `output.ts` ตัดเพิ่ม: `body` · `…reasonCode` · `lineNotify`/`lineName`/`lineId`… — ตั้งใจส่งให้ใส่ชื่อใน `exposes`
- เพดานตัวอ่าน: ชนเพดานต้องส่ง `truncated: true` ผ่าน `withExtra` · สะพานเติม `cut` (รายการไหน แสดงกี่แถว) และลบ `nextCursor` เมื่อผลถูกตัดที่ 8 KB ให้เอง — อย่าส่งรายการบางส่วนโดยไม่บอก · คำถามแบบยอดรวมทั้งเดือนให้มี `totals`
- ห้ามเรียกตัวอ่านที่เขียนฐานเป็นผลข้างเคียงใน op `read`

- op ที่มีเงินหรือ `private` = "เครื่องมือลับ" (`isHrSecretTool`): เทิร์นที่ใช้ไม่เข้าชุดฝึก · เจตนา (`intent`) ของ MCP ไม่เก็บ · เนื้อข้อเสนอ `hr.*` ไม่เข้าชุดฝึก/บทเรียน — ไม่ต้องทำอะไรเพิ่ม แค่ประกาศให้ตรง
- รหัสใน input/path ใช้ `HR_ID` จาก `../op` ตัวเดียว · ห้ามประกาศ regex เอง
- ตัวห่อที่สร้างแถวลงเวลา (`clockForEmployeeAs`) เรียกได้ครั้งเดียวใน op `attendance.clockFor` (fitness F13.25)

### 6. เงินในห้องแชท
- คนใช้ได้เฉพาะแชทส่วนตัว: op ที่แตะ scope เงินเดือน/ไฟล์ = อัตโนมัติ · op อื่นที่คำตอบ/การ์ดมีเงินใส่ `hr.money: true` (หรือฟังก์ชัน) · ลืมใส่ สะพานยังจับจากชื่อช่อง (…Satang, …amount) และคำว่า "บาท" บนการ์ด

### 7. ของตัวพนักงานเอง (`/me/*`)
- `action: "hr.self.use"` · `hr: { person: true, channel: "tool", tier, target, card }` · **ไม่มี** `personKeys` · พนักงาน = `await hrSelfEmployee(actor)` (ห้ามรับ employeeId จาก input)
- เจ้าตัวเท่านั้นที่กดยืนยันได้ · พนักงาน (STAFF) เสนอและกดใบของตัวเองในห้องเลขาได้แล้ว (HRAPI-INT · `approval-gate.ts`) — งานที่มีเงิน/เรื่องส่วนตัวยังเฉพาะแชทส่วนตัว
- (HRAPI-10) ตัวตน = `mineOf` / `mineForWrite` ใน `api/self-actor.ts` (ตรงกับหน้า "ของฉัน") · การอ่านยอมคนพ้นสภาพ · ไม่ระบุระบบ = ระบบที่บัญชีผูก · `private` เป็นจริง ⇒ ข้อความของเจ้าตัวขึ้นการ์ดด้วย `line` ได้ · `basis` ต้องมี `employeeId`

### 8. ข้อสอบ
ทางเข้าจริงแบบ `qc-hr-api-0.mts` / `0b` (REST · `runTool` · `executeProposal`) + `cardGaps` ทุก op เขียน

## ย้ายงานที่กำลังทำบนฐานเก่า (HRAPI-1 อ่าน · HRAPI-5 ค่าตั้ง) — สิ่งที่ต้องเพิ่มหลัง rebase
ทะเบียนจะโยนบอกทีละ op ว่าขาดอะไร · รายการครบคือ:
1. **ทุก op เขียน**: `tier` · `channel` (ถ้ายังไม่เขียนเอง) · `personKeys` (ถ้าพึ่งค่าปริยาย) · `card` · `target` เหลือแค่ชื่อของ — ย้ายบรรทัด "เดิม → ใหม่" จาก label ไป `card`
2. **HRAPI-5**: `newCard` / `changeCard` / `fitCard` (เพดาน 430) เลิกใช้ → คืน `line(...)` / `change(...)` ต่อช่อง (`Field` แปลงได้ตรงตัว) · `ownerOnly` / `allBranches` ใช้ของกลางจาก `../op` · `otPolicy.put` `normalMinutes.put` (channel tool) = `tier: 3` + `basis` · `clockSites.put` และค่าตั้งอื่นที่เป็น rest+tool = `tier: 2` · `lifecycleBoards.list` เปลี่ยน scope เป็น `hr.settings.read` · ค่าจ้าง/เงินที่เห็นบนการ์ดใช้ `bahtTh`
3. **HRAPI-1**: op อ่านใหม่ทุกตัวที่ใช้ scope รุ่นเดิมต้องเลือก: (ก) ข้อมูลชนิดเดิมจริง → เพิ่ม id ใน `LEGACY_SCOPE_OPS` (เช่น `schedule.get` `holidays.list` `leaves.coverage`) หรือ (ข) ชนิดใหม่ → scope ใหม่ + `personKeys`: `requests.list` `corrections.list` `otRequests.list` `swaps.list` → `hr.requests.read` · `settings.get` → `hr.settings.read` · `labor.get` มีเงิน ⇒ `money` และไม่ควรอยู่ใต้ `hr.roster.read`
4. **HRAPI-1**: serializer ที่ส่ง `note` / `notes` / `reason` ให้คน (`see.freeText`) ต้องใส่ `exposes: ["note", "reason", …]` ไม่งั้นช่องหาย · คีย์ต้องไม่ได้ช่องเหล่านี้อยู่แล้ว (serializer เป็นผู้กัน — `exposes` ไม่แยกคนกับคีย์)
5. ใครเรียก `hrReadViewer` ใน op ใหม่ → `hrOpViewer`
6. ใครเรียก `resolve target` ในข้อสอบด้วย actor ที่สร้างเอง → `bindHrOp(actor, op.id)` ก่อน
7. ข้อสอบ: เพิ่ม `cardGaps` · ข้อความ `summary` เดิมที่ตรวจแบบตรงตัวเปลี่ยนรูป (บรรทัดแรก + "- ช่อง: ค่า") · ถ้า MCP ตอบ `system_not_enabled` = ยังไม่ใส่ชื่อเครื่องมือในสกิล
8. รัน `gen-hr-api-docs.mts` ใหม่ (scope ในคู่มือเปลี่ยน) แล้วดู fitness F13.19–F13.24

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
1. ~~การ์ดแสดงชุดใหม่แล้วแต่ยังไม่มี op~~ — มติ N6: ซ่อนไว้ (`hr/api-bundles.ts` `HR_NEW_BUNDLES_VISIBLE` · ใบรวมท้ายสุดเปิด)
2. ไม่มีชุดเดียวที่ได้ทั้งงานบุคคลและเงินเดือน (ต้องใช้สองคีย์ = ต่อ MCP สองครั้ง) — ต้องการชุดรวมไหม?
3. ~~สลิปในห้องเลขาร่วม~~ — มติ F2: เฉพาะแชทส่วนตัว (รวมเครื่องมือค่าแรงเดิม) · รายละเอียดรอบแก้ = `hrapi-0-fix.md`
4. error ที่ไม่ใช่คำปฏิเสธของเรา `runTool` คืนข้อความดิบ (ทาง MCP แปลงให้ แต่ `/api/v1/ai/tools` ไม่แปลง) — เป็นของเดิมทั้งแพลตฟอร์ม ไม่ได้แก้
