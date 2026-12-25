# INVENTORY — ชั้นแพลตฟอร์มกลาง (REST · MCP · เครื่องมือ AI · เสียง · แอปมือถือ · ทะเบียนระบบ)

> สำรวจแบบอ่านอย่างเดียวจาก `/root/projects/shark-native-plan` (main `2c6318859` · 23 ธ.ค. 2026)
> ไม่ได้รัน build / typecheck / test / install ใด ๆ · ตัวเลขทุกตัวนับด้วยคำสั่ง (grep / perl บนซอร์ส) ไม่ได้ประมาณ
> เครื่องหมาย: **[อ่านโค้ด]** = ยืนยันจากซอร์สโดยตรง · **[อนุมาน]** = สรุปจากหลักฐานแวดล้อม · **[ไม่ทราบ]** = หาไม่ได้ในรอบนี้

---

## 0. สรุปสั้น

1. มี "ทะเบียน op" กลางจริง: ประกาศ op ครั้งเดียวด้วย `defineOp` (`src/lib/api/op.ts:158`) → ได้ REST route + OpenAPI + คู่มือ + เครื่องมือ AI (ถ้าใส่ `tool`) + แถว audit ใช้ครบใน 6 ระบบ: account · crm · hr · kanban · member · pos
2. **จองคิว (booking) · บัตรคิว (queue) · หอพัก (dorm) ไม่มีทะเบียน op** — booking/queue มีแค่ REST อ่านรุ่นเก่า 1 เส้นต่อระบบ + เครื่องมือ AI เขียนมือ 30 ตัว · dorm ไม่มีทั้ง REST, เครื่องมือ AI และสกิล
3. MCP (`/api/v1/mcp`) ไม่มีรายการเครื่องมือของตัวเอง — สร้างจากทะเบียนเครื่องมือ AI (`toolRegistry()`) แล้วกรองตามคีย์/คน งานเขียนทุกตัวผ่าน MCP = "ข้อเสนอ" ที่คนต้องกดยืนยันในแอป
4. เครื่องมือ AI ทั้งหมด 878 ชื่อ (868 อยู่ในสกิล + 8 แกนกลาง + 2 ตัวเลิกยื่น) · ไม่มีระดับ "ทำเองอัตโนมัติ" ในรุ่นนี้ — เขียนผ่านข้อเสนอเสมอ ยกเว้น 8 ตัวที่เขียนทันที (ความจำ · ปฏิทินส่วนตัว · เปิดเคส · เก็บความรู้)
5. เสียง: **ยังไม่มีในแอปมือถือเลย** (ไม่มีโมดูลอัดเสียง/ถอดเสียง/พูด) — เพิ่มเสียงต้อง build native ใหม่
6. ไม่มีกลไก feature flag / remote config สำหรับสลับ "WebView ↔ native" ต่อคน/ต่อร้าน
7. แอปมือถือเรียกทะเบียน op ไม่ได้: `/api/v1/<ระบบ>/*` รับเฉพาะคีย์ API · แอปใช้ `/api/mobile/*` ที่เขียนมือทีละเส้น (171 route) — นี่คือช่องว่างใหญ่ที่สุดของแผน native

---

## A. แพลตฟอร์ม REST API

### A.1 กลไกทะเบียน op (หนึ่งคำประกาศ → หลายปลายทาง) [อ่านโค้ด]

- ชนิดกลาง `ApiOp` + `defineOp` อยู่ที่ `src/lib/api/op.ts:60-161` ช่องสำคัญ: `id` · `method` · `path` · `kind` (`read`/`write`/`danger`) · `action` (permission key ของ RBAC) · `input` (zod) · `tool` (ชื่อเครื่องมือ AI + `skill` + `risk` + `batch` + `omit`/`force`) · `idempotency` · `csv` · `auditAction`/`auditTarget` · `test` (id ข้อสอบ) · `handler`
- แต่ละโมดูลห่อ `defineOp` ชั้นเดียวเพื่อเติม `module` และ `auditAction`: `defineKanbanOp` (`src/lib/modules/kanban/api/op.ts:23`) · `defineCrmOp` (`crm/api/op.ts:57`) · `defineMemberOp` (`member/api/op.ts:79`) · `definePosOp` (`pos/api/op.ts:46`) · `defineHrOp` (`hr/api/op.ts:189` — เพิ่มด่านช่องทาง/ความเป็นส่วนตัวก่อน handler) · บัญชีใช้ `defineOp` ตรง
- ทางเดินเดียวของ REST: route file `src/app/api/v1/<ระบบ>/[...path]/route.ts` (23–27 บรรทัด) เรียก `dispatch.ts` ลำดับ "จับคู่ path → ด่านหน้า (คีย์/ระบบ/เพดาน/สิทธิ์) → แปลง input → กันซ้ำ → handler → audit → ตอบ" (`src/lib/api/dispatch.ts:1-7`)
- ตัวรัน op ร่วมของ REST กับ AI: `runOpAsActor` (`src/lib/api/run.ts:72`) ตรวจ input + สิทธิ์ + เรียก handler + เขียน audit (`run.ts:117`) ที่เดียว (`run.ts:1-10`)
- ผู้กระทำมี 3 แบบ ใช้ทางเดินเดียวกัน: `apikey` (REST) · `user` (คนกดยืนยันข้อเสนอ — สิทธิ์ = Membership ของคนกด) · `assistant` (AI อ่านเอง อ่านอย่างเดียวเสมอ) (`src/lib/api/actor.ts:18-24`)
- คู่มือสร้างจากทะเบียน: `scripts/gen-{account,crm,hr,kanban,member,pos}-api-docs.mts` → `docs/api/*-API.md` · OpenAPI ต่อระบบที่ `/api/v1/<ระบบ>/openapi.json` (ไม่ต้องใช้คีย์)

### A.2 จำนวน op ต่อระบบ (นับจากจุดเรียกตัวประกาศใน `src/lib/modules/<ระบบ>/api/ops/*.ts`) [อ่านโค้ด]

| ระบบ | ไฟล์ ops | op ทั้งหมด | read | write | danger | op ที่มี `tool` | ทะเบียน |
|---|---:|---:|---:|---:|---:|---:|---|
| account | 28 | 368 | 163 | 188 | 17 | 303 | `ACCOUNT_OPS` (`account/api/registry.ts:43`) |
| member | 25 | 213 | 98 | 107 | 8 | 144 | `MEMBER_OPS` (`member/api/registry.ts:41`) |
| hr | 36 | 183 จุดประกาศ (คู่มือระบุ 186) | 68+ | 84+ | 5 | 177 | `HR_OPS` (`hr/api/registry.ts:50`) |
| crm | 22 | 130 | 58 | 56 | 16 | 90 | `CRM_OPS` (`crm/api/registry.ts:41`) |
| kanban | 17 | 88 | 31 | 53 | 4 | 22 | `KANBAN_OPS` (`kanban/api/registry.ts:33`) |
| pos | 9 | 49 | 29 | 16 | 4 | 11 | `POS_OPS` (`pos/api/registry.ts:26`) |
| **รวม** | 137 | **1,031** | | | | **747** | |

หมายเหตุ:
- ตัวเลข account/member/crm ตรงกับตารางความครอบคลุมที่สร้างอัตโนมัติ (`ledger/wo-notes/T7.1-coverage.md` = 368/303 · `MEMBER-AI-coverage.md` = 213/144 · `CRM-AI-coverage.md` = 130/90) และ kanban ตรงกับ `docs/api/KANBAN-API.md:4` (88 = 31+53+4)
- HR: นับจุด `defineHrOp({` ได้ 183 · 26 จุดไม่มี `kind` เป็นตัวหนังสือตรง ๆ (สร้างผ่านตัวช่วย) จึงแยกอ่าน/เขียนไม่ครบด้วยการนับซอร์ส · `docs/api/HR-API.md:89` ระบุ 186 op (53 อ่าน + 26 เขียนที่คีย์ยิง REST ตรง · 74 ที่คีย์ "เสนอ" ผ่านเครื่องมือได้อย่างเดียว · 29 เฉพาะพนักงานเอง · 4 ไฟล์ REST อย่างเดียว) — ส่วนต่าง 3 ตัว **[ไม่ทราบ]** ต้องรันทะเบียนจริงจึงจะยืนยัน (หัวไฟล์เดียวกันบรรทัด 4 ยังเขียน "83 operations" = คู่มือมีตัวเลขค้างเก่า)

### A.3 ระบบที่ **ไม่** อยู่ในทะเบียน op [อ่านโค้ด]

route ทั้งหมดใต้ `src/app/api/v1` มี 38 ไฟล์ นอกจาก 6 ระบบข้างบน เหลือแต่ route เขียนมือ:

| เส้น | method | หมายเหตุ |
|---|---|---|
| `/api/v1/appointments` | GET | นัดหมาย (booking) อ่านอย่างเดียว |
| `/api/v1/queue/tickets` | GET | บัตรคิว อ่านอย่างเดียว |
| `/api/v1/reservations` | GET | ห้องพัก (hotel) อ่านอย่างเดียว |
| `/api/v1/customers` · `/sales` · `/inventory/items` · `/shop/orders` · `/tickets/orders` · `/me` | GET | อ่านรุ่นเก่า (WO-0061) |
| `/api/v1/chat/*` (9 ไฟล์) | GET/POST | แชทลูกค้า (widget/คู่ค้า) |
| `/api/v1/teams` + `/teams/[...path]` | ทุก method | ทีมแชท |
| `/api/v1/ai/skills` · `/ai/skills/[id]` · `/ai/tools/[name]` | GET / POST | สารบัญสกิล + ประตูเรียกเครื่องมือ AI ทีละตัว |
| `/api/v1/mcp` · `/api/v1/account/mcp` | POST/GET/DELETE | MCP กลาง + ตัวต่อบัญชีรุ่นเดิม |

- **booking / queue**: ไม่มี `api/` ใน `src/lib/modules/booking|queue` · ไม่มี REST เขียน · ไม่มี OpenAPI · ไม่มีคู่มือใน `docs/api`
- **dorm**: ไม่มี route ใต้ `/api/v1` เลย · ไม่มีเครื่องมือ AI · ไม่มีสกิล (คำว่า dorm ในชั้น AI มีแค่ชื่อโมดูลใน `AI_MODULES` ของ `src/lib/ai/secretary/access-rules.ts:17`)
- ระบบอื่นที่ไม่มีทะเบียน op เช่นกัน: hotel · inventory · chat · meeting · coupon(เดี่ยว) · kb · restaurant · shop · ticket · rental · school · clinic

### A.4 โมเดลยืนยันตัวตน [อ่านโค้ด]

| ช่องทาง | ใช้ที่ไหน | ตัวตน | สิทธิ์ |
|---|---|---|---|
| คีย์ API (`shark_` + 64 hex · เก็บ sha256) | `/api/v1/<ระบบ>/*` · `/api/v1/ai/*` · `/api/v1/mcp` | คีย์ของร้าน ผูกระบบได้ 1 ระบบ (`systemId`) หรือเป็นคีย์ระดับร้าน (`src/lib/api-keys/service.ts:1-9`) | scope = permission key ชุดเดียวกับ RBAC (`src/lib/api-keys/scopes.ts:1-5`) + pseudo-scope ตัวกรองของ CRM/POS |
| OAuth 2.1 (PKCE S256 · DCR · CIMD) | `/api/v1/mcp` เท่านั้น | **คน** ที่กดอนุญาต — โหลด Membership ปัจจุบันทุกคำขอ (`src/lib/mcp/server.ts:282-284`) | scope `leka:read` / `leka:propose` (`src/lib/oauth/config.ts`) + รายการสกิลที่ติ๊กตอนเชื่อม (`McpOAuthGrant.skills`) |
| Bearer session ของแอป | `/api/mobile/*` | ผู้ใช้ + `X-Tenant-Id` ตรวจ Membership สดทุกคำขอ (`src/lib/mobile/auth.ts:1-3,74`) · อายุ 30 วันเลื่อน / 90 วันสูงสุด | RBAC ของ Membership (`assertCan` ในแต่ละ route) |
| cookie session ของเว็บ | หน้าเว็บ + server action | ผู้ใช้ + กิจการ active | RBAC เดียวกัน |

ด่านหน้าของ REST ทะเบียน op (`src/lib/api/require.ts:1-10,113`): (1) Bearer → คีย์ 401 (2) ระบบที่ทำงานด้วย 400 `system_required` / 403 `system_mismatch` (3) เพดานอัตราต่อคีย์บนฐานข้อมูล 429 (4) scope 403 `scope_missing`

- **กันซ้ำ**: write/danger ทุกตัวต้องส่ง `Idempotency-Key` · จองแถวด้วย INSERT คำสั่งเดียว · เก็บผล 24 ชม. · เนื้อคำขอต่าง = 409 (`src/lib/api/idempotency.ts:1-18`) · โหมดต่อ op: `request` / `key` / `optional` (`op.ts:112-124`)
- **คำสั่งอันตราย**: `kind: "danger"` ต้องส่ง `confirm: true` + `reason` (`dispatch.ts:150-177`)
- **เพดานอัตรา**: ค่าปริยาย read 300 · write 60 · report 30 ต่อนาทีต่อคีย์ (`require.ts:80-82`) · CRM ตั้งเอง 600/300/60 (`crm/api/rate.ts:12-14`) · ประตู `/api/v1/ai/*` และ MCP = 60/นาทีต่อคีย์ (ตัวจำกัดในโปรเซส `src/lib/api-keys/route-auth.ts:49`)
- **ขอบเขตร้าน/ระบบ**: tenant มาจากคีย์เสมอ ไม่รับจาก body · input ควร `.strict()` กัน `tenantId/systemId` ปลอม (`op.ts:79`) · ทุก query ผ่าน `tenantDb({ tenantId })`
- **audit**: ทุก op ที่สำเร็จเขียน `AuditLog` ที่ `run.ts` จุดเดียว

### A.5 ข้อสังเกตสำคัญต่อแผน native [อ่านโค้ด]

- ไม่มี route ไหนใต้ `src/app/api/mobile` เรียก `runOpAsActor` หรือทะเบียน op (ค้น `runOpAsActor|matchOp|_OPS` ใน `src/app/api` พบแต่ `/api/v1/*`) ⇒ **แอป native ยังใช้ op 1,031 ตัวไม่ได้** ต้องเขียน route มือถือแยกทุกครั้ง
- หน้าเว็บก็ไม่ได้วิ่งผ่านทะเบียน op: ใช้ server action → บริการของโมดูลตรง ๆ (ไฟล์ใต้ `src/app/app` + `src/components` ที่อ้างทะเบียน op มี 4 หน้าตั้งค่าเท่านั้น) ⇒ "ปุ่มบนจอ" กับ "op" เป็นสองทางคู่ขนานที่ลงบริการเดียวกัน

---

## B. MCP

### B.1 ปลายทางและตัวตน [อ่านโค้ด]

- `POST/GET/DELETE /api/v1/mcp` → `handleLekaMcp` (`src/app/api/v1/mcp/route.ts` 13 บรรทัด · ตรรกะที่ `src/lib/mcp/server.ts`) · Streamable HTTP ไม่มีสถานะ · JSON-RPC 2.0 · รองรับเฉพาะ `initialize` / `tools/list` / `tools/call` (`server.ts:147-155`)
- สองทางเข้า: (ก) คีย์ API ของร้าน ต้องเปิด MCP ที่คีย์ (`ApiKey.mcpEnabledAt` · `src/lib/mcp/protocol.ts:77-78`) (ข) OAuth ของ "คน" (โทเคน `leka_at_…` อายุ 1 ชม. · refresh 60 วัน · การเชื่อมอายุสูงสุด 365 วัน)
- ตัวต่อบัญชีรุ่นเดิม `/api/v1/account/mcp` ยังอยู่ (`src/lib/modules/account/api/mcp.ts`)

### B.2 รายการเครื่องมือสร้างอย่างไร [อ่านโค้ด]

- **ไม่ใช่รายการเขียนมือ และไม่ได้อ่านทะเบียน op ตรง ๆ** — อ่าน `toolRegistry()` ของชั้น AI (`src/lib/mcp/tools.ts:57-60`) แล้วกรองทีละชื่อ
- ทางคีย์: `surfaceVerdict` (`mcp/tools.ts:138-146`) = ไม่อยู่ใน `MCP_EXCLUDED_TOOLS` → ผ่านด่านเดียวกับประตู REST `/api/v1/ai/tools/<name>` (`gatewayVerdict` `:95-121`: scope ของคีย์ · คีย์กลาง/คีย์ผูกระบบ · ระดับต่อระบบของร้าน) → ร้านเปิดระบบนั้นอยู่ → ตัวกรอง URL
- ทางคน (OAuth): `personSurfaceVerdict` (`:189-209`) = สิ่งที่แผงผู้ช่วยในแอปจะยื่นให้คนนี้ในร้านนี้ (`toolVerdict` ตัวเดียวกับแชทในแอป) ∩ สกิลที่ติ๊กตอนเชื่อม ∩ scope `leka:propose` สำหรับงานเขียน
- ตัดออกเสมอ 4 ตัว: `ask_clarify` · `propose_plan` · `open_system` · `list_memories` (`:67`) · ทางคนตัดเครื่องมือที่ "เขียนทันที" ด้วย (`toolWritesNow` `:175-177,192`)
- เพิ่มเฉพาะ MCP: เครื่องมือแจ้งทีม `leka_report_problem` · `leka_request_feature` · `leka_case_status` (`src/lib/mcp/feedback.ts:37` · `docs/api/MCP.md` §5)
- รูปเครื่องมือ: `inputSchema` = พารามิเตอร์ของเครื่องมือ AI + ช่อง `intent` (`:245-254`) · `annotations` (readOnly/destructive) คำนวณจาก `op.kind` ของทะเบียน 6 โมดูล + ตาราง kind ของเครื่องมือเขียนมือ (`:235-242`) · คำอธิบายงานเขียนต่อท้ายว่า "สร้างข้อเสนอเท่านั้น" (`:262`)

### B.3 จำนวน [อ่านโค้ด — นับจาก `src/lib/ai/skills.ts`]

- ทะเบียนเครื่องมือ AI ทั้งหมด = **878** ชื่อ (868 ในสกิล 54 ชุด + 8 แกนกลาง `CORE_TOOLS` `skills.ts:51-60` + 2 ตัวเลิกยื่น `RETIRED_TOOLS` `skills.ts:1011`) — ด่าน `assertSkillRegistryComplete` (`skills.ts:1012`) บังคับว่าทุกเครื่องมืออยู่ "พอดี 1 ที่" จึงนับจากไฟล์นี้ได้
- เพดานบนของ MCP = 868 + 8 − 4 (ตัดออก) = **872** + 3 เครื่องมือแจ้งทีม — แต่ **ไม่มีการเชื่อมใดเห็นครบ** เพราะคีย์ผูกระบบเห็นเฉพาะระบบของตัวเอง และคีย์กลางใช้เครื่องมือของโมดูลที่มีทะเบียน scope ไม่ได้
- ตัวเลขจริงต่อชนิดคีย์ตามคู่มือ (`docs/api/MCP.md:96-103` — **ตัวเลขในเอกสาร ไม่ได้รันยืนยัน**): คีย์กลาง 13 ระบบ 68 · คีย์บัญชีเต็ม 302 · คีย์สมาชิก 58 · คีย์บอร์ดงาน 26 · คีย์ CRM 19 · คีย์ POS 15 (บางตัวเลขเก่ากว่าทะเบียนปัจจุบัน เช่น CRM ตอนนี้มี 90 เครื่องมือจากทะเบียน)

จำนวนต่อระบบ = ตารางใน C.4 (MCP ใช้ชุดเดียวกัน)

### B.4 เพดานจำนวน / การเลือกระบบต่อการเชื่อม [อ่านโค้ด + เอกสาร]

- ไม่มีเพดานแข็งที่เซิร์ฟเวอร์ตัดรายการ — มีตัวกรอง URL `?skills=a,b` และ `?mode=read` (`mcp/tools.ts:285-324`) ผิดรูป = 400 ตั้งแต่ `initialize`
- OAuth: หน้ายินยอมให้ติ๊กระบบต่อการเชื่อม (`src/lib/oauth/skill-choice.ts`) แสดงจำนวนเครื่องมือ + token โดยประมาณ · เตือนเมื่อเกิน 150 · ค่าเริ่มต้น = ทุกระบบยกเว้นบัญชีและ HR และลดจนเหลือราว 120 (`docs/api/MCP.md:212`) · หมวด HR ต้องติ๊กเองเสมอ (`hr:consent-1`)
- ในแอป: สกิลบัญชีมีงบต่อหมวด `ACCOUNT_SKILL_BUDGET = { maxTools: 25, maxSchemaTokens: 8000 }` (`skills.ts:975`)
- เพดานอัตรา: 60 คำขอ/นาที ต่อคีย์ และต่อการเชื่อม OAuth (`oauth/config.ts` `mcpPerGrantPerMin: 60`)

### B.5 โหมดอ่านอย่างเดียว และการยืนยันงานเขียน [อ่านโค้ด]

- อ่านอย่างเดียว 2 ชั้น: `?mode=read` (URL) และ scope `leka:read` โดยไม่มี `leka:propose` (`mcp/tools.ts:205,207`)
- **งานเขียนทุกตัวผ่าน MCP = ข้อเสนอ ไม่มีทางเขียนตรง** — `runTool` ทางเดียวกับ REST สร้าง `AiProposal` ในห้องของคีย์ (`k~…`) หรือห้องส่วนตัวของคน (`u~<userId>~…`) (`server.ts:196,373`) หมดอายุ 24 ชม. · คำตอบบอกผู้ช่วยว่า "ยังไม่มีอะไรเปลี่ยน" (`server.ts:273`) · คนยืนยันในแอปมือถือที่กล่อง "รออนุมัติ" (`LEKA_INSTRUCTIONS` `server.ts:33-39`)
- ทุก `tools/call` (รวมที่ถูกปฏิเสธ) ลง `McpCallLog` พร้อมปิดบังข้อมูลส่วนบุคคล (`src/lib/mcp/call-log.ts` · `mask.ts`)

---

## C. ชั้นเครื่องมือ AI

### C.1 เครื่องมือหนึ่งตัวนิยามอย่างไร [อ่านโค้ด]

- ชนิด `AiTool = { def: { name, description, parameters }, action?, execute(ctx, args) }` (`src/lib/ai/tools.ts:95-100`) · `action: true` = งานเขียนผ่านข้อเสนอ
- สองแหล่ง:
  1. **เขียนมือ** ใน `tools.ts` + `tools-{booking,queue,chat,meeting,kb,coupon,inventory,calendar,hr}.ts` + `tools-write-{booking,chat,misc}.ts` (ด่านสิทธิ์ต่อชื่อที่ `HAND_TOOL_ACCESS` `src/lib/ai/tool-access.ts:77` · kind ของข้อเสนอที่ `HAND_ACTION_KIND` `:164`)
  2. **สร้างจากทะเบียน op** ด้วย `accountTools()` · `kanbanTools()` · `memberTools()` · `crmTools()` · `posTools()` · `hrRegistryTools()` (`tools.ts:2826-2840`) — op อ่าน = รันทันทีด้วย actor `assistant` · op เขียน/อันตราย = ข้อเสนอ kind `<ระบบ>.<op id>`
- รายการรวม `toolRegistry()` (`tools.ts:2750-2854`) · เรียกผ่าน `runTool` (`:2859`) ซึ่งตรวจ `toolVerdict` ซ้ำทุกครั้งและไม่ throw (คืน JSON `{error}`)
- สกิล: เครื่องมือถูกจัดเป็นชุด (`SKILL_TABLE` `skills.ts:63`) โมเดลเห็นแค่แกนกลาง + `load_skill` แล้วสั่งโหลดชุดที่ต้องใช้ (`skills.ts:815` · `src/lib/ai/service.ts:272-297`) · สกิลโผล่เฉพาะร้านที่เปิดระบบนั้น (`skillsForTenant` `skills.ts:849`) · เพดานรอบเครื่องมือต่อเทิร์น 5 (แชท) / 8 (ห้องเลขา) (`service.ts:48,50`)

### C.2 งานเขียน → ข้อเสนอ → คนยืนยัน [อ่านโค้ด]

- `createProposal` (`src/lib/ai/proposals.ts:243`) สร้างแถว PENDING อายุ 24 ชม. (`:92`) · `executeProposal` (`:321`) → `runKind` (`:615`) ลงมือด้วย **สิทธิ์ของคนกดยืนยัน** (kind จากทะเบียน op วิ่ง `runOpAsActor` actor `user`)
- kind อันตราย (`DESTRUCTIVE_KINDS` `src/lib/ai/kind-tables.ts:200` + `op.kind: "danger"` + `tool.risk: "DESTRUCTIVE"`) = ยืนยันสองชั้น
- ชั้นความเสี่ยง (`src/lib/ai/secretary/kind-class.ts`): destructive · money · customerFacing · piiExport · kind ที่ไม่รู้จัก = ถือว่าเสี่ยงทุกชั้น
- ห้องเลขา: ผู้อนุมัติต้องเป็น OWNER/MANAGER (`src/lib/ai/secretary/approval-gate.ts:25`) และยังต้องผ่าน `assertCan` ของตัวเอง
- เส้นของแอป: `GET /api/mobile/proposals` · `POST /api/mobile/proposals/confirm|reject` · `POST /api/mobile/plans/confirm|reject` · กล่องรวม `/api/mobile/secretary/inbox…`

### C.3 kind ไหนทำเองได้โดยไม่ต้องอนุมัติ [อ่านโค้ด]

- **ไม่มี** — ระดับต่อระบบมีแค่ `OFF` / `READ` / `DRAFT` "AUTO ไม่มีในรุ่นแรก" (`src/lib/ai/secretary/access-rules.ts:3-4,9`) และกฎอนุมัติ 3 ข้อ (`chat.send` · `money.limit` 5,000 บาท · `pii.export`) "ไม่เปิดทางอัตโนมัติ" มีผลแค่ข้อความเหตุผล (`approval-gate.ts:5` · R-K3b)
- ข้อยกเว้น = เครื่องมือที่เขียนทันทีโดยไม่ผ่านข้อเสนอ 8 ตัว (`writesNow` ใน `tool-access.ts:81-118`): `remember_fact` · `forget_fact` · `support_open_case` · `kb_auto_save` · `calendar_add` · `calendar_update` · `calendar_cancel` (+ เครื่องมือ MCP แจ้งทีม) — ใช้ได้เฉพาะคนในแอป คีย์ API ใช้ไม่ได้
- REST ด้วยคีย์ API **เขียนตรงได้** (ไม่ผ่านข้อเสนอ) ตาม scope ยกเว้น HR ที่ 74 op บังคับ "เสนอผ่านเครื่องมือเท่านั้น" (403 `human_confirmation_required`)

### C.4 สิทธิ์รายคนกับการกระทำของ AI [อ่านโค้ด]

- สิทธิ์สุทธิ = สิทธิ์ของคนที่พิมพ์ (Membership) ∩ ระดับต่อระบบของร้าน (`access-rules.ts:5`) ใช้ 3 จุด: ตอนยื่นเครื่องมือให้โมเดล (`toolsOfferedTo` `tool-access.ts:498`) · ตอน `runTool` · ตอน `executeProposal/runKind`
- เครื่องมือเสนอการกระทำใช้คีย์สิทธิ์ของ "คนกดยืนยัน" — คนที่ยืนยันเองไม่ได้ก็ไม่ได้รับเครื่องมือเสนอ (`tool-access.ts:14-15`)
- ขอบเขตรายแถว (สาขา/ทีม/ผู้อนุมัติ) ตรวจในตัวเครื่องมือ (`actorBranches` `:489`) · ค่าเริ่มต้น: แชทลูกค้า = READ · แชทภายใน (meeting) = OFF (`access-rules.ts:35`)

### C.5 แผนหลายขั้น [อ่านโค้ด]

- `propose_plan` → `createPlan` (`src/lib/ai/plans.ts:74`) รวมได้สูงสุด 8 ขั้น (`:25`) อายุ 24 ชม. · ยืนยันครั้งเดียว → `executePlan` (`:133`) รันทีละขั้นผ่าน `runKind` (ตรวจสิทธิ์คนกดต่อขั้น) · ขั้นใดล้ม = หยุด ขั้นที่เหลือคง PENDING · claim แบบอะตอมมิกกันกดซ้ำ (`plans.ts:4-8`)
- "ชุดข้อเสนอ" (batch): op อ่านที่ประกาศ `tool.batch` คืนรายการข้อเสนอ ชั้นเครื่องมือสร้างทีละใบแล้วผูกเป็นชุดให้ยืนยันทีละใบหรือทั้งชุด (`op.ts:44-47` · `executeProposalBatch` `proposals.ts:534`)

### C.6 จำนวนเครื่องมือต่อระบบ [อ่านโค้ด — นับจาก `skills.ts` จับคู่กับ `kind` ของ op และ `HAND_ACTION_KIND`]

| กลุ่มสกิล (ระบบ) | รวม | จากทะเบียน op: อ่าน / เขียน / อันตราย | เขียนมือ: อ่าน / เขียน |
|---|---:|---|---|
| account (20 สกิล `account*`) | 303 | 130 / 159 / 14 | – |
| hr (5 สกิล `hr*`) | 189 | 177 ตัว (อ่าน ≥67 · เขียน ≥84 · อันตราย 5 · อีก 21 แยกไม่ได้จากซอร์ส) | 10 / 2 |
| members (6 สกิล `members*`) | 152 | 71 / 70 / 3 | 4 / 4 |
| crm (5 สกิล `crm*`) | 93 | 43 / 47 / 0 | 2 / 1 |
| **booking (นัดหมาย + คิว รวมสกิลเดียว)** | **30** | – | 14 / 16 |
| tasks (kanban) | 23 | 10 / 11 / 1 | 1 / 0 (`kanban_card_from_chat` ไม่มี REST) |
| sales (POS) | 15 | 8 / 2 / 1 | 1 / 3 |
| inventory | 12 | – | 5 / 7 |
| chat | 10 | – | 5 / 5 |
| meeting | 8 | – | 4 / 4 |
| knowledge | 6 | – | 3 / 3 |
| calendar | 5 | – | 2 / 3 (เขียนทันที) |
| coupons | 4 | – | 3 / 1 |
| shop 3 · approvals 2 · automation 2 · restaurant 2 · rental 2 · ticket 2 · school 2 · hotel 1 · clinic 1 · memory 1 | 18 | – | เขียนมือทั้งหมด |
| แกนกลาง (`CORE_TOOLS`) | 8 | – | – |
| **dorm (หอพัก)** | **0** | – | – |
| รวมในสกิล + แกนกลาง | 876 | (+ 2 ตัวเลิกยื่น = 878) | |

แยก booking 30 ตัวตามชื่อ: นัดหมาย 16 (อ่าน 9 · เขียน 7) · คิว 14 (อ่าน 5 · เขียน 9) (`skills.ts:480-489`)

สัดส่วน op ที่เปิดเป็นเครื่องมือ: account 303/368 · member 144/213 · crm 90/130 · hr 177/183 · **kanban 22/88** · **pos 11/49**

### C.7 "screen actions" และ "page context" [อ่านโค้ด]

- `src/lib/ai/account-screen-actions.ts` = server action ของ **จอเว็บบัญชี** 5 ตัว (`proposeAuditFixAction` `:55` · `prepareMonthCloseAction` `:60` · `listBatchAction` `:68` · `proposeInboxDraftsAction` `:85` · `proposeCollectionsAction` `:90`) — ปุ่ม "ให้เลขาแก้ / เตรียมชุดปิดเดือน" สร้างข้อเสนอผ่าน `runTool` ตัวเดียวกับแชท ทิศทางคือ **จอ → AI** ไม่ใช่ AI → จอ
- `src/lib/ai/secretary/page-context.ts` = แอปส่ง "หน้าที่ผู้ใช้เปิดอยู่" ไปกับคำสั่งแรก (`POST secretary/rooms` ช่อง `pageContext`) · จอ native ส่ง route + entity · หน้า WebView ส่งข้อความ `{ev:"page-context"}` จาก AppShell ของเว็บ (`apps/mobile/app/(app)/index.tsx:35-52,218-221`) · เซิร์ฟเวอร์อ่าน entity ใหม่ด้วยสิทธิ์ผู้สั่งเสมอ · รองรับ 9 ชนิด: `ACCOUNT_DOC` `CRM_CONTACT` `CRM_DEAL` `KANBAN_CARD` `MEMBER` `BOOKING_APPT` `CHAT` `STAFF` `CAL_DAY` (`page-context.ts:25`) — ไม่มีชนิดของคิวและหอพัก
- **AI รู้ว่าผู้ใช้ดูอะไรอยู่ แต่สั่งจอไม่ได้**: ค้น `navigate_to|open_screen|ui_action|deepLink` ใน `src/lib/ai` ไม่พบเครื่องมือประเภท "เปิดหน้า/กรอกฟอร์ม/กดปุ่มบนจอ" · `open_system` คือ "เสนอเปิดใช้ระบบใหม่ให้ร้าน" ไม่ใช่การนำทาง (`tools.ts:626-654`) · การแก้ข้อมูลยังผ่านข้อเสนอเท่านั้น (`page-context.ts:13`)

---

## D. เสียง

### D.1 สิ่งที่มีอยู่จริง [อ่านโค้ด]

| ที่ | อะไร | เกี่ยวกับ "สั่งงานด้วยเสียง" ไหม |
|---|---|---|
| `apps/mobile/locales/{th,en}.json:6` | ข้อความ `NSMicrophoneUsageDescription` | แค่สตริงขออนุญาต ไม่มีโค้ดอัดเสียงในแอป |
| `apps/mobile/src/components/customers/MessageBubble.tsx:31,115-121` + i18n `cust.msg.audio` | แสดงข้อความเสียงของลูกค้าในห้องแชท — แตะแล้วเปิด URL ภายนอก (`openSafe`) | ไม่ (เล่นไฟล์ที่มีอยู่ ไม่ได้อัด) |
| `src/lib/modules/chat/voice.tsx` | ตัวอัดข้อความเสียงของ **เว็บ** แชทลูกค้า (กดเริ่ม–กดหยุด · สูงสุด 120 วิ `chat/service.ts:1088`) | ไม่ (ส่งคลิปให้ลูกค้า) |
| `scripts/voice-transcode-worker.mts` + `sweepPendingVoiceDelivery` (`src/lib/platform/cron.ts:164`) | แปลงไฟล์เสียงแชทก่อนส่ง LINE | ไม่ |
| `src/lib/modules/crm/calls.ts:408` `transcribeCall` + `transcriber.ts:53` | ถอดเสียงไฟล์บันทึกการโทรของ CRM (เว็บ `CrmCallLogModal.tsx`) — ตัวถอดเสียงเป็นช่องเสียบ `getCrmTranscriber()` คืน `null` ถ้ายังไม่ได้ลงทะเบียน | ใกล้ที่สุด แต่เป็นไฟล์อัปโหลด ไม่ใช่เสียงสด |
| `src/proxy.ts:81` | `Permissions-Policy: camera=(self), microphone=()` | **หน้าเว็บทุกหน้าถูกปิดไมโครโฟนที่ header** (รวมหน้าใน WebView) |
| `src/lib/ai/provider.ts:12-21` | ข้อความเข้าโมเดลรับ ข้อความ + รูป + PDF | ไม่มีช่องเสียง |

- ค้นคำ `expo-av|expo-audio|expo-speech|SpeechRecognition|speechSynthesis|whisper|stt|tts|realtime|gemini live|elevenlabs` ใน `apps/mobile` และ `src`: **ไม่พบการใช้งาน** (พบแต่รายการข้างบน)
- แผ่น Lekaa (`apps/mobile/src/components/lekaa/LekaaSheet.tsx`) รับคำสั่งแบบพิมพ์ (`TextInput`) เท่านั้น ไม่มีปุ่มไมค์
- **[ไม่ทราบ]** ว่ามีผู้ให้บริการถอดเสียงตัวใดลงทะเบียนกับ `getCrmTranscriber` ใน production (ไม่เห็นจุดลงทะเบียนในรอบนี้)

### D.2 โมดูล native ที่มีในแอป [อ่านโค้ด]

`apps/mobile/package.json` (Expo SDK 57 · RN 0.86.2 · React 19.2.3):
`expo-apple-authentication` · `expo-build-properties` · `expo-calendar` · `expo-constants` · `expo-contacts` · `expo-device` · `expo-document-picker` · `expo-font` · `expo-image-picker` · `expo-linking` · `expo-notifications` · `expo-router` · `expo-secure-store` · `expo-splash-screen` · `expo-status-bar` · `expo-updates` · `expo-web-browser` · `@react-native-google-signin/google-signin` · `react-native-webview` · `react-native-gesture-handler` · `react-native-reanimated` · `react-native-worklets` · `react-native-screens` · `react-native-safe-area-context` · `react-native-svg`

plugins ใน `apps/mobile/app.json:41-103`: `expo-router` · `expo-secure-store` · `expo-splash-screen` · `expo-notifications` · `expo-calendar` · `expo-image-picker` · `expo-contacts` · `expo-font` · `expo-apple-authentication` · `@react-native-google-signin/google-signin` · `expo-web-browser` · `expo-build-properties`

**สรุป: ไม่มีโมดูลเสียงใด ๆ** (ไม่มี `expo-audio` / `expo-av` / `expo-speech` / ตัวรู้จำเสียง / WebRTC) ⇒ การเพิ่มเสียงทุกแบบที่ใช้ไมค์ต้อง **build native ใหม่** (ส่ง OTA ไม่ได้) · ไม่มี `expo-localization` และมีข้อห้ามติดตั้งเพิ่มใน `apps/mobile/src/i18n/index.ts:3`
**[อนุมาน]** สตริงไมโครโฟนใน locales มาจากค่าปริยายของ plugin `expo-image-picker` (ถ่ายวิดีโอ) ไม่ใช่ฟีเจอร์เสียง

---

## E. สถาปัตยกรรมแอปมือถือ (`apps/mobile`)

### E.1 การนำทาง [อ่านโค้ด]

- expo-router · ราก `app/_layout.tsx` · จอนอกกิจการ: `login` `signup` `otp` `phone` `dna` · กลุ่ม `(app)` = Drawer (`app/(app)/_layout.tsx`) ครอบจอในกิจการ + ติดตั้งปุ่มลอย Lekaa ครั้งเดียว (`LekaaFabHost`)
- จอใน `(app)` (นับไฟล์): `index.tsx` (WebView) · `sessions.tsx` · `chat/[id].tsx` · `secretary/**` 31 ไฟล์ (ห้องงาน · กล่องรออนุมัติ · งานประจำ · ปฏิทิน · ทีม · ตั้งค่า · ช่วยเหลือ) · `customers/**` 3 จอ · `business/**` 2 จอ · **`crm/**` 4 จอ** · **`member/**` 3 จอ**
- deep link scheme `sharkai://<path>` (`app.json` `scheme`) · แตะ push → `data.link` → จอ (`push-register.ts` · ตัวแปลงลิงก์ CRM `src/lib/crm-link.ts`)

### E.2 จอ WebView และการเปิดหน้าเว็บ [อ่านโค้ด]

- `app/(app)/index.tsx`: ขอรหัสครั้งเดียว `POST /api/mobile/webview-session` (อายุ 60 วิ ผูกผู้ใช้ + กิจการ) → เปิด `GET /api/mobile/webview-exchange?code=` ซึ่งออก cookie session แล้วพาไป `/app` (`src/app/api/mobile/webview-session/route.ts` · `webview-exchange/route.ts`) · ห้ามส่ง Bearer เข้า URL/header ของ WebView
- เปิดหน้าระบบ: จอ native เรียก `navigate("/", { open: <href>, t: <nonce> })` → ตรวจ `OPEN_PATH_RE` (เฉพาะพาธใต้ `/app` โดเมนเดียวกัน ห้าม `.` และ `:`) → `window.location.assign(path)` ใน WebView (`index.tsx:33,134-140`)
- User-Agent ต่อท้าย `SharkApp/1 SharkTopBar/1` ให้เว็บซ่อนแถบบน/orb ของตัวเอง (`index.tsx:211`)
- สะพานเว็บ → แอป (`onMessage` `index.tsx:214-236`): `page-context` · `chat-fullscreen` (ถอยกลับแล้วไปจอ native `/customers`) · `open-ai` · `open-member` (ไปจอ native `/member`) — **มีแบบอย่างแล้วว่าเว็บส่งต่อให้จอ native ได้**
- ข้อจำกัด: โดเมนฝังตายตัว `BASE_URL = "https://shark.in.th"` (`src/api/client.ts:7`)

### E.3 API client [อ่านโค้ด]

- `apps/mobile/src/api/client.ts`: `api<T>(path, opts)` ใส่ `Authorization: Bearer` (SecureStore) + `X-Tenant-Id` (กิจการ active หรือระบุเอง) · error เป็น `ApiError(status, code, detail)` โดย `detail` = ข้อความไทยจากเซิร์ฟเวอร์ · `apiErrorText` แปลงเป็นข้อความผู้ใช้ · SSE แชทผ่าน `expo/fetch` (`sendChat`)
- ไม่มี: retry · คิวออฟไลน์ · cache · `Idempotency-Key` · การสร้าง type จาก OpenAPI (type เขียนมือใน `src/api/secretary.ts` 1,853 บรรทัด)

### E.4 UI kit · ธีม · i18n · push · OTA [อ่านโค้ด]

- `src/components/ui/` มีแค่ 5 ไฟล์ (`orb` `page` `rail` `split` `text`) · ชุดคอมโพเนนต์หลักอยู่ที่ `src/components/airy/` 19 ตัว (`Screen` `TopBar` `Sheet` `Tabs` `Segment` `Chip` `IconBtn` `PrimaryButton` `InputBar` `LoadState` `Glass` …) + ชุดเฉพาะงาน `secretary/` `customers/` `crm/` `member/` `team/` `calendar/` `lekaa/`
- ธีม: `src/theme/` (light/dark/custom/tokens) ผ่าน `useTheme()` · ธีมสีปรับเองผูกบัญชี (`custom-theme-store.ts`) · จอรุ่น 1.0 ยังใช้ `src/theme.ts` (C/R/S)
- i18n: `src/i18n/{th,en}.ts` (ราว 1,580 คีย์ต่อภาษา) + `cal-{th,en}.ts` · `useT()` · ภาษาจาก `AiSecretary.languages[0]`
- push: `expo-notifications` · ลงทะเบียน `POST /api/mobile/push/register` (`src/lib/push-register.ts`) · projectId อ่านจาก `app.json`
- OTA: `expo-updates` · `runtimeVersion.policy = "appVersion"` (version `2.0.0` · iOS buildNumber 28) · `eas.json` มี 2 channel: `preview` (APK ภายใน) และ `production` ⇒ OTA ส่งได้ตราบที่ `version` ไม่เปลี่ยนและไม่เพิ่มโมดูล native

### E.5 จอ native ของ CRM และสมาชิกที่มีอยู่ [อ่านโค้ด]

| จอ | เส้นที่เรียก (`src/app/api/mobile/**`) |
|---|---|
| `crm/index.tsx` (ดีลของฉัน) | `GET crm/deals` · `GET crm/deals/[id]` |
| `crm/tasks.tsx` | `GET crm/tasks` · `POST crm/tasks/[id]/complete` |
| `crm/call-log.tsx` | `GET/POST crm/call-log` |
| `crm/scan-card.tsx` | `POST crm/scan-card` · `POST crm/scan-card/[proposalId]/accept|reject` |
| `member/index.tsx` | `GET member/search` · `POST member/scan` |
| `member/[customerId].tsx` | `GET member/summary` (ปุ่มลัดเปิดหน้าเว็บใน WebView ด้วย `open=`) |
| `member/stamp.tsx` | `GET/POST member/stamp` |

- รวม CRM 8 route · สมาชิก 4 route (จาก 171 route ใต้ `/api/mobile` — `secretary` 107 · `inbox` 23 · `auth` 9 · `crm` 8 · `conversations` 4 · `member` 4 · `dna` 3 · `proposals` 3 · `chat` 2 · `plans` 2 · อื่น ๆ อย่างละ 1)
- เทียบกับทะเบียน: CRM 130 op · สมาชิก 213 op ⇒ จอ native ปัจจุบันครอบส่วนน้อยมาก และ **เรียกบริการของโมดูลตรง** (`crmMobile.myDeals` · `staffSummary`) ไม่ผ่าน op
- **ไม่มีจอ native** ของ: บอร์ดงาน · บัญชี · จองคิว · บัตรคิว · หอพัก

### E.6 สวิตช์ WebView ↔ native ต่อคน/ต่อร้าน [อ่านโค้ด]

- **ไม่มี** feature flag / remote config: ค้น `feature flag|remote config|featureFlags|rollout` ใน `src/lib` · `apps/mobile` · `src/app/api/mobile` ไม่พบกลไกดังกล่าว
- สิ่งที่ต่อยอดได้ **[อนุมาน]**: (ก) `GET /api/mobile/secretary/systems` คืน `href` ต่อระบบอยู่แล้ว — เพิ่มช่องบอกโหมด (`web`/`native`) ต่อแถวได้โดยไม่ต้องออกแอปใหม่ ถ้าแอปรุ่นที่ติดตั้งมีจอ native นั้นแล้ว (ข) `User.prefs` เก็บค่าต่อคนต่อร้านอยู่แล้ว (`secSystemOrder` · ธีม) (ค) OTA เปลี่ยนโค้ด JS ได้ทั้งแอปแต่ไม่แยกรายคน

### E.7 QC harness ของแอป [อ่านโค้ด]

- `apps/mobile/qc/README.md`: เรนเดอร์จอแอปโดยไม่ build — ทำสำเนาโปรเจกต์ → patch `session.ts` เป็น localStorage → `expo export --platform web` → เสิร์ฟ `dist` → puppeteer ถ่ายภาพ โดย mock API ทั้งหมดจาก fixture (ไม่ใช้ token จริง) · ข้อจำกัด: จอ WebView เรนเดอร์บนเว็บไม่ได้
- `qc/sec-harness.mjs` = ตัวเสิร์ฟ + mock (รองรับสถานะ loading/error/หน่วงเวลา) · `qc/click-sec.mjs --registry` สแกนซอร์สสร้าง **ทะเบียนปุ่ม** `qc/buttons-sec.json` (617 รายการ: `testID` · `kind` · `handler` · `action`) แล้วโหมดปกติ "กดจริงทุกปุ่ม" และตรวจว่ามีผล (request ใหม่ / เปลี่ยน route / testID โผล่-หาย) → `qc/shots-sec/clicks-sec.json`
- ตัวถ่ายภาพรายชุด: `shoot-{sec,crm,member,cal,team,help,ipad,cards,b27}.mjs` · `states-sec.mjs` (3 สถานะ) · `scripts/parity-sec.sh` = วางภาพ MOCKUP | RENDER คู่กัน
- ทะเบียนปุ่มครอบเฉพาะจอเลขา/ลูกค้า/กิจการ/ล็อกอิน — **[อนุมาน]** จอ CRM/สมาชิก native มีแค่ตัวถ่ายภาพ ไม่อยู่ในทะเบียนปุ่ม (ไฟล์ `click-sec.mjs:4` ระบุขอบเขตสแกน)

---

## F. ทะเบียนระบบ

- `src/lib/systems.ts:25-54` `SYSTEM_DEFS` 26 รายการ (จำนวนถูกตรวจโดย fitness F9.2) · `kind`: `business` (เก็บเป็น `BusinessUnit` มี slug/storefront) หรือ `feature` (เก็บเป็น `AppSystem`)
- สถานะ `available` (17): HOTEL · BOOKING · QUEUE · MEMBER · REWARD · COUPON · POINT · CHAT · MEETING · ACCOUNT · KANBAN · POS · CRM · KB · HR · INVENTORY (+ HOTEL/POS/HR เพิ่งเปิดคืน 23 ธ.ค.) · `coming_soon` (ซ่อน): RESTAURANT · SHOP · TICKET · TOUR · LIVEABOARD · MARKETING · RENTAL · SCHOOL · CLINIC · PAGES
- รูป route ของเว็บ (`src/lib/core/nav-systems.ts:44,53,62`):
  - ระบบ business → `/app/u/[unitSlug]/…` (โฟลเดอร์: booking · queue · **dorm** · hotel · clinic · rental · restaurant · school · shop · ticket)
  - ระบบ feature → `/app/sys/[id]/…` (account · chat · coupon · **crm** · hr · inventory · **kanban** · marketing · meeting · **member** · payroll · point · pos · reward)
  - หน้า fixed → `/app/kb` · `/app/pages` (`FIXED_PAGE_SYSTEMS`)
- ผลต่อ 6 ระบบเป้าหมาย: บอร์ดงาน · บัญชี · CRM · สมาชิก = `/app/sys/[id]` (อ้างด้วย `systemId`) · จองคิว/คิว · หอพัก = `/app/u/[unitSlug]` (อ้างด้วย slug ของสาขา) ⇒ จอ native ต้องรองรับตัวระบุสองแบบ
- **หอพัก**: มี `UnitType.DORM` ใน `prisma/schema/core.prisma:77` และหน้าเว็บ `/app/u/[unitSlug]/dorm/**` แต่ **ไม่มีแถว DORM ใน `SYSTEM_DEFS`** — **[ไม่ทราบ]** ว่าสร้างสาขาหอพักจากทางไหน (ไม่ได้ไล่ในรอบนี้)
- แอปได้รายการระบบของร้านจาก `GET /api/mobile/secretary/systems` (`src/app/api/mobile/secretary/systems/route.ts`): ทะเบียนเดียวกับเมนูเว็บ (`navSystems`) คืน `{ items: [{ key, kind: "unit"|"system"|"fixed", code, href, label, badge }], order }` · `href` ขึ้นต้น `/app` เสมอ · ลำดับต่อคนต่อร้าน (`PUT systems/order`) · แคตตาล็อกเปิดระบบที่ `systems/catalog` · type ฝั่งแอป `NavSystemRow` (`apps/mobile/src/api/secretary.ts:179`)

---

## G. ช่องว่างของแพลตฟอร์ม และกติกา parity ที่มีอยู่

### G.1 กติกา/ข้อสอบ parity ที่มีแล้ว [อ่านโค้ด]

| กติกา | ที่ | บังคับอะไร |
|---|---|---|
| F13.1 / .4 / .7 / .10 / .13 / .25 | `scripts/fitness.mts:1049-1386` | ทุก op มี id ข้อสอบที่อ้างถึงจริง |
| F13.3 / .6 / .9 / .12 / .15 / .27 + `assertSkillRegistryComplete` | `fitness.mts` · `skills.ts:1012` | op ที่ประกาศ `tool` ต้องอยู่ในสกิลพอดี 1 ที่ |
| F13.16–.17 (บัญชี) · F13.19–.22 (สมาชิก · CRM) | `fitness.mts:1093-1095,1281-1283` + `scripts/gen-account-ai-coverage.mts` · `gen-module-ai-coverage.mts` · `src/lib/api/assistant-coverage.ts` | **ทุก op ต้องตัดสินเรื่อง AI**: มี `tool` / ใช้ผ่านเครื่องมืออื่น (VIA) / ไม่เปิด + รหัสเหตุผล · ตาราง `ledger/wo-notes/*-coverage.md` ห้ามแก้มือ |
| F13.14 · F13.26 ฯลฯ | `fitness.mts:1336,1381` | คู่มือ `docs/api/*.md` ตรงกับตัวสร้าง |
| ทะเบียนปุ่มเว็บ + ตัวกดทุกปุ่ม | `scripts/{crm,pos,hr}-ui-inventory.json` (1,071 / 1,284 / 727 แถว) + `qc-crm-buttons.mts` · `pos-buttons-fixtures.mts` | ทุกปุ่ม/ช่องกรอกของจอเว็บมีแถว และถูกกดจริงต่อบทบาท × ขนาดจอ |
| ทะเบียนปุ่มแอป | `apps/mobile/qc/buttons-sec.json` (617) + `click-sec.mjs` | ทุกปุ่มของจอเลขากดแล้วมีผล |

สถานะปัจจุบันของตารางความครอบคลุม: บัญชี 368 = 303 เครื่องมือ + 10 VIA + 55 ไม่เปิด · สมาชิก 213 = 144 + 5 + 64 · CRM 130 = 90 + 0 + 40 · "ยังไม่ตัดสิน" = 0 ทั้งสาม

**สิ่งที่ไม่มีกติกาบังคับ**: (1) ปุ่มบนจอ ↔ op — ทะเบียนปุ่มทั้ง 3 ไฟล์ไม่มีช่องอ้าง op/tool เลย (นับคีย์ `op|opId|api|tool` ได้ 0) (2) ความครอบคลุม AI ของ kanban และ pos (ไม่มี `assistant-coverage.ts` ในสองโมดูลนี้) (3) ระบบที่ไม่มีทะเบียน op ทั้งหมด

### G.2 ช่องว่างที่ต้องปิดเพื่อให้ "ทุกปุ่ม = 1 REST op = 1 เครื่องมือ MCP/AI = สั่งด้วยเสียงได้"

1. **จองคิว · คิว · หอพัก ไม่มีทะเบียน op** — ต้องสร้าง `src/lib/modules/{booking,queue,dorm}/api/**` (ops + registry + config + scope ของคีย์ + OpenAPI + คู่มือ + ข้อสอบ) · หอพักเริ่มจากศูนย์ทั้ง REST และ AI · booking/queue มีเครื่องมือเขียนมือ 30 ตัวที่ต้องย้ายเข้าทะเบียนโดยคงชื่อเดิม (ชื่อเครื่องมือห้ามเปลี่ยน — `op.ts:36`)
2. **แอป native เรียก op ไม่ได้** — `/api/v1/<ระบบ>/*` รับเฉพาะคีย์ API (`require.ts:127`) · ต้องมีทางเข้าที่รับ Bearer session + `X-Tenant-Id` แล้ววิ่ง `runOpAsActor` ด้วย actor `user` (ชนิดนี้มีอยู่แล้วใน `actor.ts`) มิฉะนั้นต้องเขียน route มือถือซ้ำกับ op ทุกตัว (ปัจจุบัน CRM 8 เส้น · สมาชิก 4 เส้น เทียบ 130 / 213 op)
3. **บอร์ดงานและ POS เปิดเครื่องมือแค่ส่วนน้อย** (kanban 22/88 · pos 11/49) และไม่มีด่าน "ต้องตัดสินทุก op" — ต้องเพิ่ม `assistant-coverage` + fitness แบบเดียวกับบัญชี/สมาชิก/CRM
4. **op ที่ตั้งใจไม่เปิดให้ AI** ยังมี 55 (บัญชี) + 64 (สมาชิก) + 40 (CRM) ตัว — เป้าหมาย "AI ทำได้ทุกอย่างที่คนทำได้" ต้องทบทวนทีละเหตุผล (เช่น `access` · `bulk_send` · `pdpa` · `credentials` · `upload` · `danger_rule` · op อันตรายของ CRM 16 ตัวไม่มีเครื่องมือเลย)
5. **ไม่มี parity ปุ่ม ↔ op** — หน้าเว็บใช้ server action ลงบริการตรง ไม่ผ่าน op · ต้องเพิ่มช่อง op ในทะเบียนปุ่ม (เว็บและแอป) + fitness ใหม่ จึงจะพิสูจน์ได้ว่า "ทุกปุ่มมี op"
6. **AI สั่งจอไม่ได้** — มีแต่ page context ขาเข้า (9 ชนิด entity · ไม่มีคิว/หอพัก) ไม่มีเครื่องมือนำทาง/เปิดจอ/เติมฟอร์ม · การทำงานด้วยเสียงแบบ "เปิดหน้า X ให้ดู" ต้องมีสัญญา AI → แอปใหม่
7. **เสียงเริ่มจากศูนย์** — ไม่มีโมดูลไมค์/ถอดเสียง/พูดในแอป (ต้อง build native + ข้อความขออนุญาต) · ผู้ให้บริการโมเดลรับแค่ข้อความ/รูป/PDF · เว็บปิดไมค์ที่ header (`proxy.ts:81`) จึงทำเสียงใน WebView ไม่ได้
8. **การยืนยันด้วยเสียง** — งานเขียนทุกตัวต้องมีคนกดยืนยันในกล่องรออนุมัติ (ไม่มีระดับ AUTO · อันตราย = สองชั้น) · ยังไม่มีทางยืนยันข้อเสนอด้วยคำพูด **[อนุมาน: ต้องออกแบบและตัดสินเชิงนโยบาย ไม่ใช่แค่งานโค้ด]**
9. **ไม่มีสวิตช์ WebView ↔ native** ต่อคน/ต่อร้าน — ต้องเพิ่ม (จุดต่อที่เหมาะ: แถวของ `secretary/systems`)
10. **จำนวนเครื่องมือต่อบริบท** — 878 ตัวเกินที่โมเดลรับได้ในครั้งเดียว ระบบพึ่ง `load_skill` (เพดาน 5–8 รอบต่อเทิร์น) และงบ 25 เครื่องมือต่อหมวดบัญชี · เพิ่ม op ของ 3 ระบบใหม่ต้องแบ่งหมวดสกิลตามแบบเดียวกัน และโหมดเสียงต้องคำนึงเวลาแฝงของรอบโหลดสกิล
11. **ตัวระบุระบบสองแบบ** (`systemId` กับ `unitSlug`) และโดเมนฝังตายตัวในแอป (`BASE_URL`) — ต้องจัดการก่อนขยายจอ native
12. **API client ของแอปยังบาง** — ไม่มี `Idempotency-Key` · retry · ออฟไลน์ · type จาก OpenAPI ⇒ ถ้าแอปจะยิง op เขียน (ซึ่งบังคับกันซ้ำ) ต้องเสริมก่อน
13. **เพดานอัตราในโปรเซส** ของประตู AI/MCP (60/นาที) ไม่แชร์ข้าม instance (เอกสารเองระบุว่าควรย้ายไปตัวจำกัดบน Postgres — `docs/api/MCP.md`)

### G.3 สิ่งที่หาไม่ได้ในรอบนี้ [ไม่ทราบ]

- จำนวน op ของ HR ที่แท้จริง (183 จุดประกาศ เทียบ 186 ในคู่มือ) และการแยกอ่าน/เขียนของ 26 จุดที่ไม่มี `kind` ตรงตัว — ต้องรันทะเบียน
- จำนวนเครื่องมือ MCP จริงต่อชนิดคีย์ ณ วันนี้ (ตัวเลขในคู่มืออาจเก่า) — ต้องรัน `tools/list`
- ผู้ให้บริการถอดเสียงของ CRM ใน production
- ทางสร้างสาขาหอพัก (DORM ไม่อยู่ใน `SYSTEM_DEFS`)
- จำนวน server action / ปุ่มของ 6 ระบบเป้าหมาย (อยู่นอกขอบเขตชั้นแพลตฟอร์ม — ควรอยู่ใน inventory รายระบบ)
