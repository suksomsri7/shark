# W03 — ที่มาของข้อเสนอ · ชนิดห้อง Lekha AI · ใครกดยืนยันได้ (รายงาน · สาขา `wip/lekha-ai-r1s3`)

ห้อง Lekha AI (บัญชี A) · เริ่ม 2 ม.ค. 2570 ~19:50 ไทย · ใบงาน: `wip/lekha-ai-design` → `ledger/lekha-ai/v2/V2-W03-WORKORDER.md` (ร่างจากการอ่านโค้ด)
สาขา = `wip/lekha-ai-r1s2` (`2d821142f` ขั้น 1 + W08) + merge `origin/wip/ai-proposal-followups-2` `2c59c99af` (FOLLOW2 + main `33b8eb426`) = `39bdb787f` (รวมสะอาด auto-merge `src/lib/platform/cron.ts`)
มติ: Head เคาะแทน 2 ม.ค. รอบ 7 — แบ่ง 3 ชิ้น (a/b/c) ส่งผู้ตรวจทีละชิ้น · คำถาม 4 ข้อใช้ค่าเริ่มต้นของห้อง: (1) เจ้าของกดยืนยันงานทั่วไปที่พนักงานสั่งค้างไม่ได้ เห็นในประวัติ (2) ใบจากงานอัตโนมัติ เจ้าของ/ผู้จัดการกด (3) เหตุผลลา/ยอดเงินส่วนตัวของพนักงาน เจ้าของเห็นแค่ชื่องาน (4) ผู้จัดการที่เห็นใบส่งข้อความลูกค้าจำกัดตามสาขา
**ไม่มี migration · ไม่แตะไฟล์เขตฐาน** (ต่างจากแผนเดิมใน V2-R1-WORKORDERS ที่คาดว่ามี migration)

## W03a — ชนิดห้อง · ที่มา · ผูกใบกับแถวงาน (commit นี้)
ด่านตั้งต้นของหัวรวม `39bdb787f` ก่อนแก้ (ผู้สร้างรายงาน · log `/root/native-runs/w03a/00-base-*.log` ผู้คุมไม่ได้เปิดเอง): typecheck ผ่าน · tasks 90 · shop 25 · gate 35 · cost 112 · report 40 · proposals 16 · plan 7

สิ่งที่ทำ (`src/lib/ai/`)
- `conversation-owner.ts`: `newLekhaRoomId` `lekhaRoomOf` `lekhaRoomWhere` — รหัสห้อง `u~<userId>~lk<24 hex>` (คนสั่ง) / `u~<userId>~lj<24 hex>` (งานอัตโนมัติ) · ไม่มีแถว `AiRoom`/`AiConversation`/`AiMessage`
- `lekha/run-context.ts` (ใหม่): `withLekhaTask` / `currentLekhaTask` (AsyncLocalStorage)
- `lekha/tasks.ts`: `startTask` ออกห้องเองหรือรับห้องที่ตรวจแล้ว (ของคนนี้ · ชนิดตรง `source` · เคยอยู่ในงานของเขาในร้านนี้ · ปฏิเสธด้วยข้อความเดียวทุกกรณี) · `lockRunningTaskInTx` `linkProposalInTx` (เพดาน 50 ใบ/งาน ใต้ล็อก) · `finishTask` คงใบที่ผูกแล้ว
- `proposals.ts` + `lekha-proposal.ts` (ใหม่): ห้อง Lekha สร้างใบได้เฉพาะในบริบทงานที่ตรงร้าน/คน/ห้อง + งานยังทำอยู่ + ร้านเปิด (`lekhaAiEnabledFor` อ่านสด อ่านล้ม = ปิด) · ล็อกงาน → สร้างใบ → ผูก ในธุรกรรมเดียว · ห้องอื่นเดินทางเดิม
- `plans.ts`: ห้อง Lekha สร้างแผนไม่ได้
- `proposal-origin.ts` (ใหม่): `proposalOriginsOf` → `LEKHA` `LEKHA_JOB` `API_KEY` `OAUTH` `SYSTEM_JOB` `SECRETARY` `PAGE` `UNKNOWN` (แสดงป้ายเท่านั้น · แชท AI เดิม/แถวเก่า = `UNKNOWN` ไม่มีป้าย ไม่ได้สิทธิ์เพิ่ม)
- `grant-room-origins.ts` · `secretary/inbox.ts`: ป้าย "Lekha AI" / "งานอัตโนมัติ · Lekha AI" · ไม่นับเป็นผู้ช่วยภายนอก
- ข้อสอบใหม่ `scripts/qc-lekha-ai-rooms.mts` 36 ข้อ (3.1 = 29 · 3.8 = 7) + ไฟล์อ้างอิง `scripts/fixtures/lekha-ai-rooms-ref.json` (เก็บบนโค้ดก่อนแก้ — ผู้สร้างรายงาน · ค่า `commit` ในไฟล์เป็นข้อความที่ผู้เก็บใส่เอง): 13 ห้องเดิม × 3 บทบาท × (5 ชนิดงาน + แผน) เทียบ SQL ตอนสร้าง แถวใบ กล่อง ใบเต็ม badge ผลยืนยัน/ตีกลับ ทุกตัวอักษร · ข้อจำกัด: ไม่มีคืนมัดจำ/ประตู CRM/ย้อนกลับ · งานบุคคลได้แต่คำตอบปฏิเสธ · ไม่ได้เทียบพารามิเตอร์ของ SQL
- **ไม่ได้แก้ข้อสอบเดิมแม้แต่บรรทัดเดียว**

ผลรัน (ผู้คุมเปิด JSON_SUMMARY ใน log เอง · `/root/native-runs/w03a/`): rooms แดง 10/36 → **36/36** (`W03A-red.log` `W03A-green.log`) · tasks 90 · shop 25 · report 40 · cost 112 · gate 35 · proposals 16 · plan 7 · sale-recovery 82 · proposal-branch-gaps 511 · mobile-inbox-mcp 74 · immediate-run 44 · typecheck ผ่าน · fitness studio 79/79
ยังไม่ได้รัน: `qc-sec-*` · `qc-mcp-oauth` · `qc-ai-actions` · build

ผู้ตรวจอิสระ W03a: **"รับได้มีเงื่อนไข"** — ไม่พบช่องปลอมห้อง/ข้ามร้าน/ข้ามคน/ใบลอย · ของเดิมเท่าเดิม · **ไม่มีผู้เรียก `withLekhaTask`/`startTask` ใน `src`** ⇒ ขึ้นระบบเดี่ยว ๆ ผู้ใช้ไม่เห็นอะไรเปลี่ยน · เงื่อนไข (ต้องปิดก่อนมีตัวสั่งงานตัวแรก):
1. (สูง) ตีกลับใบของห้อง Lekha พร้อมเหตุผล → `recordOutcome` (`secretary/learn.ts`) เขียน `AiTrainingSample`/ความจำร้าน/`AiLesson` โดยไม่ดูความยินยอมของ Lekha AI (ทาง CRM `teach.ts:138` เกิดได้ทันทีที่มีใบ · ทางทั่วไป `:193` วันนี้ล้มก่อนเพราะไม่มี `AiMessage`) → **ย้ายเข้า W03b** (ทำพร้อมข้อที่ทำให้ตีกลับได้)
2. (กลาง) `shopWork`/`recordDecision` กรอง `resultKind="PROPOSAL"` → งานที่เสนอใบแล้วล้ม/หยุด/จบแบบอื่น เจ้าของไม่เห็นใบ บันทึกผลตัดสินไม่ได้ → W03c
3. (กลาง) `finishTask` รับรหัสใบของห้องอื่นในร้านเดียวกันได้ (ตรวจแค่ร้าน) → **W03b ข้อแรก**
ตามทีหลัง: เครื่องมือบัญชีคืนใบเดิมโดยไม่ผ่าน `createProposal` (ตัวสั่งงานต้องส่งรหัสใบให้ `finishTask`) · ชุดบัญชีชนเพดาน 50/ถูกหยุดกลางชุด = ชุดไม่ครบ · ร้านถูกพักหลังอ่านสถานะก่อนได้ล็อก (ด่านกดยืนยันต้องตรวจซ้ำ — W03b) · `proposalOriginsOf` หาแอป OAuth จากผู้สร้างห้อง ผู้เรียกในอนาคตต้องตัดป้ายเมื่อผู้ดูไม่ใช่เจ้าของห้อง · `canOpenRoom` ของใบ Lekha ควรเป็น false (W03b) · ข้อสอบที่ขาด: หยุดงานหลังได้ล็อก · เพดาน 50 พร้อมกัน · รหัสใบชนข้ามงาน · ใบ `crm.*` ในห้อง Lekha

🔴 **ห้ามเปิดให้สั่งงาน (W07/W16+) ก่อน W03b เสร็จ**: วันนี้ใบในห้อง Lekha ยังเดินกติกาห้อง `u~` เดิม (เจ้าตัวกดเองตามสิทธิ์ · `chat.send`/คืนมัดจำเป็นทางตัน · ห้อง `lj` เจ้าตัวยังกดเองได้ · ร้านพักกันแค่ตอนสร้างใบ)
สิ่งที่ตัวสั่งงาน (W07) ต้องทำ: `startTask` → รันเครื่องมือใน `withLekhaTask` ด้วย `conversationId = roomId` · ห้ามรับ `source=JOB` จากแอป · ห้ามใช้ `sendMessage` ของ `service.ts` กับห้องนี้ · งาน `WAITING` ต้อง `markStep` ก่อนสร้างใบ
