# HRAPI-10-FIX — รอบแก้เดียวของ `/me/*` (22 ธ.ค. 2569 · `wip/hr-api-10`)
ฐาน 2082afeb8 · รีวิว `/tmp/hr-api/hrapi-10-review.md` · ข้อค้นพบทุกข้อยืนยันกับโค้ดแล้วว่าจริง · ผลดิบ `/root/hr-runs/hrapi-10fix/`

## ข้อค้นพบ → แก้ → ข้อสอบ
(API10 = `qc-hr-api-10` · API10B = `qc-hr-api-10b`)
| ข้อ | แก้ | ข้อสอบ |
|---|---|---|
| F1 | **ไม่แก้ (มติ)** ไฟล์แพลตฟอร์ม · เขียนข้อสอบไว้ เปิดด้วย `QC_HR_INTEGRATED=1` · พิสูจน์: แดงบนกิ่งนี้ เขียวเมื่อใส่บรรทัดที่เสนอ (คืนไฟล์แล้ว) | X.teach X.sample |
| F2 | การ์ดรับทราบมีเนื้อครบ ใส่ไม่ครบ = ปฏิเสธ ให้ไปหน้า ของฉัน ไม่มีข้อเสนอเกิด · `me.notes.list` ส่งเนื้อครบ (เดิมตัด 500) · เกิน 6,000 ไบต์ (~2,000 ตัวไทย) ส่งส่วนต้น + `bodyCut` `bodyChars` | X.note · R5 C1 |
| F3 | `hr.escalate` (ฐาน) ใช้กับ `me.leaves.create` `me.corrections.create` ของเจ้าของร้าน = สองชั้น · พนักงานชั้นเดียว · การ์ดลาที่เริ่มวันนี้/ย้อนหลังบอก "ถอนเองไม่ได้" และอยู่ใน basis | X.twostep X.past |
| F4 | `leavePlan` ตัวเดียว (`self-actor.ts`) ใช้กติกา `planLeaveRequest` ของบริการ · ประเภทไม่รู้จัก/ครึ่งวัน/ชั่วโมงที่ไม่อนุญาต = 422 ทั้ง preview และตอนเสนอ · เพิ่ม `unlimited` | R3 |
| F5 | `serializeMySlip`: ไม่มีรหัสพนักงาน · `unpaid` · ยังไม่จ่าย = `payDate: null` + `plannedPayDate` · รหัสบรรทัดชื่อ `item` | R6 F1 |
| F6 | `me.week` ส่ง `leaves[]` ทุกใบ `{label, status, half, hours}` แทน `leave` เดี่ยว | R2 R7 |
| F7 | `swapTargetsOf` เผื่อ NULL แบบ judge.ts · เอาทางหลบใน lib ออก | R5 (เจ้าของร้านสถานะ NULL) |
| F8 | `pending_leaves` `hr_leave_balance` = แชทส่วนตัวเท่านั้น · `pending_leaves` ใช้ระบบของบทสนทนา → ระบบที่ผูก → ระบบแรก (เห็นแค่ของตัวเอง = ระบบที่ผูกก่อน) | G1 |
| F9 | การ์ดรับกะวันนี้: "เริ่มไปแล้ว/เลิกไปแล้ว" · "ลงเวลาเข้ากะที่จะเสียไปไว้แล้ว" · อยู่ใน basis · ไม่รับกะ = ไม่ขึ้น | X.today |
| N1 | `myCorrections({ ownOnly })` กรองในคิวรีก่อนเพดาน 200 | R8 |
| N3 | `me.today.overnightShift` (`myOvernightShift` ใหม่) · summary บอกว่า `shift` = กะแรกของวัน | R7 |
| N4 | private: `swaps.targets` `punches.list` + การ์ด OT/สลับกะทุกตัว (ขอ ตอบ ถอน) + `corrections.cancel` (การ์ดมีเวลาที่ลง — เติมเองให้ตรงกับ punches) · `me.today` ตัด `colleagues` ในห้องร่วม | P1 X.room |
| N5 | `me.advances.create` ชั้นเดียว NORMAL | X.twostep |
| N8 | โหมด `check` ของ `requestOt` / `requestCorrection`: กติกาเดียวกับยื่นจริงแล้วไม่เขียน (แก้เวลา = ทำทั้งธุรกรรมแล้วย้อน) · เรียกเฉพาะตอนเสนอ | X.valid |
| N9 | `oncePerCall` ต่อ actor: `swapPlan` / `leavePlan` ครั้งเดียวต่อข้อเสนอ · **ถังเพดานต่อคน: ฐานไม่มี** (มีแค่ของคีย์ `hr:api:report:<keyId>`) — ไม่ได้ทำ รายงาน | — |
| N10 | ลงประวัติ `hr.api.me.requests` (เมื่อหน้านั้นมียอด) และ `hr.api.me.stockCharges` | R4 R5 |
| N2 | บันทึกเท่านั้น: กะที่เคยประกาศแล้วถูกแก้ยังไม่ประกาศใหม่ ก็ขึ้นในของฉัน (หน้าจอเหมือนกัน) | — |
| N6 | บันทึกเท่านั้น: `AiProposal.payload/summary` เก็บเหตุผล/ยอดไว้หลังใบปิด | — |
| N7 | บันทึกเท่านั้น: `AiActionLog.extraIds` ยังมี id (policyId noteId) ไม่มีเนื้อ | — |
| ชื่อ LINE | ไม่ส่ง (มติ) | R1 |

ข้อสอบที่รีวิวบอกว่าขาด 13 ข้อ: 1 X.teach · 2 X.note · 3 R3 · 4 R6 · 5 R7 · 6–7 X.claim (ทั้ง 21 กรณีเขียน) · 8 X.gone · 9 X.past X.today · 10 R5 · 11 R9 · 12 X.room X.basis X.link · 13 R8

## 🔴 แก้ฐาน (ใบอื่นใช้ได้)
1. **676dd400b `hr.escalate?: (ctx) => Promise<boolean>`** — จริง = ข้อเสนอใบนั้น `risk: DESTRUCTIVE` (สองชั้น) · ต้องเป็นงานเขียนที่เสนอได้ ต้องมี `hr.basis` และห้ามใช้กับ op ที่สองชั้นอยู่แล้ว (ประกาศผิด = ทะเบียนโหลดไม่ขึ้น) · ตัดสินครั้งเดียวตอนเสนอ ⇒ สิ่งที่ใช้ตัดสินต้องอยู่ใน basis · `HrOpToolOutcome.risk` → `ai/tools-hr.ts` → `createProposal`
2. ในคอมมิตถัดมา: `hr.whole` (ช่องข้อความที่ไม่ตัด 500 ตัว op คุมขนาดเอง) · **`hrSayOf`** ใน `api/tools.ts` = จุดเดียวที่ตัดสินข้อความคืนผู้เรียก: งาน `person` ที่ private/เงิน ได้หัวการ์ดเท่านั้น (ในแอปด้วย — การ์ดเต็มอยู่ที่ใบให้คนกดเห็น) · `hrCallerSystem`

## พฤติกรรมบริการที่เปลี่ยน (หน้าจอได้ผลด้วย)
- ฟอร์มสลับกะ: เพื่อนที่ `employmentStatus` ว่าง ขึ้นให้เลือกแล้ว (F7)
- หน้า ของฉัน ▸ คำขอแก้เวลา: ใบที่ยื่นแทนคนอื่นไม่กินเพดาน 200 (N1)
- `myWeek` DTO: `leave.all` เพิ่ม (label/half เดิมคงไว้ หน้าจอไม่เปลี่ยน) — ใส่ใน `leave` เพราะ h2.10 ตรึงชื่อช่องของวันไว้
- `requestOt` / `requestCorrection` รับ `opts.check` (ไม่ส่ง = เหมือนเดิม)
- ผู้ช่วยในห้องเลขา: `pending_leaves` / `hr_leave_balance` ปฏิเสธแล้ว · แตะไฟล์แพลตฟอร์ม `src/lib/ai/tools.ts` เฉพาะ `pending_leaves` + import 1 บรรทัด

## ใบรวมกับ main ต้องทำ
### F1 — ไม่ให้เหตุผล/ยอดเข้าชุดฝึกและบทเรียน
1. `src/lib/ai/secretary/teach.ts` `rejectWithNote`: หลังบรรทัด `if (!done) return …not_pending…` ก่อน `await recordOutcome(` ใส่ `if (isHrSelfKind(row.kind)) return { ok: true };` + import `isHrSelfKind` จาก `@/lib/modules/hr/api/tools` (ปิดทั้ง recordOutcome · rememberFact · noteLesson)
2. `src/lib/ai/service.ts` (~592): `if (!turnTouchesCalendar(usedTools) && !usedTools.some((t) => isHrPayTool(t.name)))` + import `isHrPayTool`
3. `scripts/qc-hr-api-10b.mts`: เปลี่ยน `const INTEGRATED = …` เป็น `true` แล้วต้องเขียว 41/41
4. เหลือ: เทิร์นถัดไปที่ไม่เรียก `hr_me_*` แต่ผู้ใช้พิมพ์เหตุผลซ้ำ ยังเข้าชุดฝึกได้ — ต้องตัดสินระดับบทสนทนาถ้าจะเปิด `SHARK_AI_COLLECT`
### B1 — บันทึก MCP ทาง OAuth
1. `src/lib/mcp/call-log.ts`: รวมสองฝั่ง — คงช่อง `oauthGrantId/oauthClientId/userId` และ `apiKeyId: null` ของ main **และ** `isHrPayTool(r.tool)` ของ HR: `intent` = ปิดทั้งก้อน · `argsJson` = `{ _masked: "hr_payroll" }`
2. `src/lib/mcp/server.ts`: `captureInternalError(fbKey, name, e, intent)` มี 3 จุดใน origin/main (บรรทัด 206 catch ทางคีย์ · 251 `runAndRespond` · 379 catch ทาง OAuth) ⇒ ส่ง `isHrPayTool(name) ? null : intent` · ตรวจว่า `e` ที่เก็บเข้าเคสไม่มีอาร์กิวเมนต์ (ข้อความ Prisma มีค่าที่เขียน)
3. ข้อสอบ: grant ที่ติ๊ก `hr_self` เรียก `hr_me_advances_create {4321, note}` พร้อม intent **สำเร็จ** และแบบที่ทำให้โยน error → `McpCallLog` และเคสไม่มีข้อความ/ยอด แต่ยังมี `oauthGrantId`, `userId`
### B2 — ความยินยอมและห้องของแอปที่เชื่อม
1. `src/lib/mcp/tools.ts` `personSurfaceVerdict`: ก่อน `if (p.grantSkills)` ใส่ — ถ้า `skillIdOf(name) === "hr_self"` และ `!p.grantSkills?.has("hr_self")` ⇒ `not_in_connection` (grant เก่าที่ skills เป็น null ไม่ได้สกิลนี้) · `skill-choice.ts personCtx` ส่ง `grantSkills: null` เพื่อนับเครื่องมือ ⇒ ต้องมีทางให้ `hr_self` ยังขึ้นเป็นตัวเลือก (เช่นเพิ่มช่อง `choosing: true`)
2. `src/lib/oauth/skill-choice.ts`: `defaultChoice` ไม่รวม `hr_self` ไม่ว่ากี่เครื่องมือ · `DESC_TH.hr_self` = "ข้อมูลส่วนตัวของคุณในงานบุคคล: สลิปเงินเดือน ใบเตือนและบันทึกถึงคุณ วันลาและเหตุผล เวลาเข้างาน และยื่นคำขอในนามคุณ" · `skillLabels(null)` ต้องไม่บอกว่า "ทุกระบบ" รวม hr_self
3. กติกาส่วนตัว/เงินทาง OAuth ให้ตัดสินที่เดียว: เพิ่ม `external` ใน `HrToolCtx` (ส่งจาก `registryCtx` ใน `ai/tools-hr.ts` ด้วย `ctx.external` ที่มี `grantId`) แล้วใช้ใน `runHrTool` `shared()` / `isPrivateHrChat` · อ่านกับเขียนต้องได้ผลเดียวกัน
   - ให้: grant ที่ติ๊ก hr_self = ผู้ถามคนเดียว ⇒ ส่วนตัว · ไม่ให้: ข้อความใหม่ที่ทำตามได้ ("เปิดแอป เลขา หน้า ของฉัน") แทน `HR_PRIVATE_CHAT_TH`
   - `hrSharedChatRefusal` (pending_leaves · hr_leave_balance · hr_labor_percent) ปล่อยเมื่อ **ไม่มี** conversationId ⇒ การอ่านทาง OAuth จะผ่านโดยไม่ได้ตัดสิน — ใช้กติกา `external` เดียวกัน
4. `hrSayOf`: หัวการ์ดยังมีป้ายของเป้าหมาย (ชื่อประเภทลา เช่น "ลาป่วย" · ชื่อเรื่องใบเตือน · ชื่อเพื่อนที่สลับกะ) — ถ้าแอปภายนอกไม่ควรเห็น ให้คืน `op.label` เมื่อ `external`
5. ข้อสอบ: grant เก่า (null) ไม่เห็นและเรียก `hr_me_*` ไม่ได้ · หน้าเชื่อมใหม่ไม่ติ๊กให้ + มีคำอธิบาย · ติ๊กแล้วอ่าน/เขียนได้ผลตามมติข้อ 3 เหมือนกัน · ผลเขียนไม่มีเนื้อ/ยอด/คงเหลือ
6. `src/lib/ai/tools.ts`: main แก้ไฟล์นี้ด้วย (`propose` `summaryHead` `ExternalVia`) คนละบล็อกกับ `pending_leaves`

## ยังไม่ได้ตรวจ / เหลือ
- แอปมือถือ `ApprovalCard.tsx` ตัดการ์ดที่ 6 บรรทัด — ฝั่งเซิร์ฟเวอร์ส่งเนื้อใบเตือนครบแล้ว แต่จอมือถืออาจยังไม่แสดงครบ ต้องแก้ก่อนเปิด `me.notes.ack` บนมือถือ · ข้อความชั้นสอง "ลบถาวร" ผิดความหมายกับใบลา/แก้เวลาของเจ้าของร้าน (แพลตฟอร์ม)
- N8 ทำเฉพาะ OT/แก้เวลาตามมติ: ใบลาที่ซ้อนใบเดิมหรือวันลาไม่พอ ยังเสนอได้แล้วล้มตอนกด (การ์ดเตือนเมื่อเกินวันคงเหลือ)
- โมเดลจริง · ลูกข่าย MCP จริง · หน้าการ์ดจริง · ทาง OAuth ทั้งหมด (ไม่มีในกิ่งนี้)

## ผล
- typecheck (studio): รอบ 1 `head=7714208d3` errors=1 (ข้อสอบ) → รอบ 2 `head=b2ab43a29` **errors=0** · หลังจากนั้นแก้ข้อสอบบรรทัดเดียว (X.today) + บันทึก
- ที่ 1130ba321: api-10b 39/39 (เปิด `QC_HR_INTEGRATED` + แพตช์ชั่วคราว = 41/41) · ที่ 7714208d3/b2ab43a29: api-10 21/21 · api-0 27/27 · 0b 25/25 · 1 16/16 · 1b 20/20 · 5 21/21 · h4.8 48/48 · h4.3 43/43 · mcp-platform 76/76 · ai-skills 23/23 · tools-batch-b 98/98 · ai-proposals 16/16 · ai-tools 18/18 · h2.10 57/57 · h2.6 56/56 · h2.11 70/70 · h2.3 79/79 · h2.7 94/94 · h2.9 58/58 · h4.1 47/47 · tenant-v2 24/24 · priv-3b 20/20 · h0.7 74/74 · h1.1 81/81 · h0.3 37/37 · fitness 63/63 · fitness:hr 9/9
- 🔴 **h3.8 78/79 — S1.13 แดงเพราะใบนี้**: ข้อสอบตรึง sha256 ของ `self.ts` · ครั้งก่อน ๆ ผู้คุม/เจ้าของเป็นผู้อนุมัติให้เปลี่ยนค่า จึง**ไม่ได้เปลี่ยนเอง** · ถ้าอนุมัติ: `scripts/qc-hr-h3.8.mts:269` `ea079308…` → `8ea7f6ba653b940a3555ec0b15fb336c98fb86a54fc474e16785d18c957862c4` (แก้จาก F6 F7 N1 N3 N8)
- แดงเดิม: seed-hr-qc 33/34 (D1)

## ลองทำโค้ดเสีย 29 จุด (`/root/hr-runs/hrapi-10fix/mutate.py` · `mutations.txt`) — แดงครบ
F2 ตัดเนื้อ/ปฏิเสธใบยาว/รายการตัด 500 · F3 escalate ใบลา/แก้เวลา/สะพานทิ้ง risk/บรรทัดย้อนหลัง · F4 กติกาบริการ/ประเภทไม่รู้จัก · F5 unpaid/code · F6 status · F7 NULL · F8 ด่านสองตัว/ระบบ · F9 การ์ด/basis · N1 N3 N4(2) N8(4) N10 · say · เจ้าตัวเท่านั้น
F9 basis **รอบแรกเขียว** (บริการปฏิเสธด้วยเหตุอื่นบังอยู่) → ข้อสอบเช็กประวัติ `hr.ai.proposal.stale` เพิ่มแล้วแดง
