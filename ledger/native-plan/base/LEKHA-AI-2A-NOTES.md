# บันทึกเตรียมขั้น 2ก (ข้อตกลงกลาง Lekha AI) — ข้อเท็จจริงจากการสำรวจโค้ดที่ main `92597860e`

ที่มา: ตัวแทนสำรวจ 2 รอบ (แอป + เซิร์ฟเวอร์ · อ่านอย่างเดียว ไม่ได้รัน) 30 ธ.ค. · ฐานตรวจเองเฉพาะ `native-systems.ts` และ `platform/cron.ts` · **ก่อนเขียนโค้ดให้เปิดไฟล์จริงยืนยันทุกข้อ**
คำสั่งเจ้าของ (ห้องฐาน 30 ธ.ค.): "เริ่มทำข้อตกลงกลางของ Lekha AI (ขั้น 2ก ตาม BASE-ANSWER-lekha-ai-v2.md) ได้เลย หลังปิดงานค้างในคิว เสร็จแล้วรันด่านให้ครบและมาขอคำสั่ง push ทีละก้อน"
ขอบเขต 2ก = กำหนดรูปแบบ (เอกสาร + ชนิดข้อมูล + ช่องสถานะต่อร้าน) **ไม่แตะจอ** · ก5 รอบแรก = เลื่อนไป/เน้น เท่านั้น

## เซิร์ฟเวอร์
- `/api/mobile/me` → `src/app/api/mobile/me/route.ts` · คำตอบ `{ features:{ownAi}, user, memberships:[{tenantId,name,role,logoUrl,businessType,branding}] }` · `/me` รู้แค่คน ไม่รู้ร้านที่เลือก ⇒ **ธงต่อร้านต้องอยู่ในแถว `memberships[]`** (หรือเส้น `secretary/systems`)
- `src/lib/core/own-ai.ts`: `ownAiEnabled()` = `process.env.LEKHA_OWN_AI === "1"` ทั้งแพลตฟอร์ม · ไฟล์นี้ห้าม import อะไร · แอปอ่านที่ `apps/mobile/src/lib/auth-context.tsx` (`Me` type ไม่ export) + `own-ai-core.ts` (กติกา: ห้ามอ่าน `me.features` ตรงที่อื่น)
- สวิตช์ต่อร้านแบบอย่าง: `AppSystem.settings.native = {enabled:true}` เขียนโดย `scripts/native-switch.mts` เท่านั้น (FOR UPDATE + jsonb merge + AuditLog + dry-run บน production) · อ่านที่ `src/lib/core/native-switch.ts nativeNavKeys` · อีกแบบอย่าง: `settings.mcpImmediate` (`scripts/immediate-shop.mts` + `src/lib/core/immediate-shops.ts`)
- ข้อสอบ NSW-4.3: จุดเขียน `AppSystem.settings` ใน `src/` ต้องเท่าตาราง REVIEWED → สวิตช์ใหม่ให้**เขียนจาก script** (ไม่กระทบ) · NSW-3.7 ห้าม src เขียนคีย์ `native` · NSW-7.7–7.10 stub รายชื่อ import ของ `navSystems.ts`/`openSystem.ts` ตายตัว (เพิ่ม import = ข้อสอบโยน)
- ⚠ Lekha AI ไม่ใช่ `AppSystem` ของร้าน (ยังไม่มีชนิดระบบ) ⇒ ต้องตัดสินว่าเก็บสวิตช์ที่ไหน: `Tenant` settings / ตารางใหม่ (migration = คำสั่งเจ้าของ) / AppSystem ชนิดใหม่ — **เลือกทางที่ไม่ต้อง migration ถ้าทำได้** ตรวจ schema `Tenant` ก่อน
- op: `defineOp` `src/lib/api/op.ts:164` · `ApiOp` มี `id, module, method, path, kind, action, label, input, tool{name…}, risk…` · ไม่มีทะเบียนรวม: `loadAppModule(name)` (`src/lib/api/app-modules.ts:69`) รองรับ kanban/member/crm/account · ชื่อเครื่องมือเขียนมือใน `op.tool.name`
- ชั้น: `tierOf(op,{input,cleared})` `src/lib/api/risk.ts:83` (ไม่มี `src/lib/ai/risk-tiers.ts`) · `immediateReady: null` ทุกโมดูลวันนี้
- MCP คัดเครื่องมือได้แล้วที่ URL: `POST /api/v1/mcp?skills=tasks,core&mode=read` (`filterFromUrl` `src/lib/mcp/tools.ts:307`) หน่วยเป็น**รหัสสกิล** (บอร์ดงาน=`tasks` · CRM=`crm,crm_records,crm_work,crm_sales,crm_automation` · สมาชิก=`members*` · บัญชี=`account*`) · ไม่ใช่ขอบเขตความปลอดภัย · แบบอย่างตามจอ: `accountSkillsForPage(page)` `src/lib/ai/skills.ts:972` ⇒ **ก6 = ตาราง "จอ → รหัสสกิล (+ รายชื่อเครื่องมือเด่น)"** ต่อยอดของเดิม ไม่สร้างกลไกใหม่
- ประตูแอป: `src/app/api/mobile/v1/[module]/[...path]/route.ts` → `dispatchApp` · header `Authorization` `X-Tenant-Id` `X-Shark-System` `Idempotency-Key` · ซอง error `{error:{code,message_th,message_en,details}}` ต่างจาก `/api/mobile/*` เดิม · `api()` กลางของแอปใส่ header เพิ่มไม่ได้ (TODO(B5) ตัวเรียกกลาง)
- ทะเบียน "ชนิด+รหัส": ไม่มีตัวเดียว · A `LINK_TYPES` (`kanban/link-resolvers.ts:182` · 23 ชนิด · มี label/canView/href/resolve · ไม่มีการ์ดงาน/สมาชิก · ผูก KanbanCtx) · B `calendar/links.ts resolveLinks` (4 ชนิด · `Who={userId,tenantId,membership}` · `deepLink{kind:web|app,path}` · กรองระดับแถว) · C `PAGE_ENTITY_TYPES` (`src/lib/ai/secretary/page-context.ts:23` · 9 ชนิด: ACCOUNT_DOC CRM_CONTACT CRM_DEAL KANBAN_CARD MEMBER BOOKING_APPT CHAT STAFF CAL_DAY · เซิร์ฟเวอร์อ่าน label ใหม่ด้วยสิทธิ์ผู้สั่ง) ⇒ **ชื่อชนิดของข้อตกลงกลางใช้ชุด C เป็นฐาน** (AI ใช้อยู่แล้ว) · ตัวแก้ชื่อ/ลิงก์ใช้ลายเซ็นแบบ B
- push: บอร์ดงานส่ง `data = {cardId, boardId, systemId}` **ไม่มี `link` ไม่มี `tenantId`** (ลิงก์เว็บอยู่ใน body ของใบแจ้งเตือน) · CRM ส่ง `{link,key}` รูป `/app/sys/<sys>/crm…` · แอป: `secretaryRouteFromLink` (`push-register.ts:104`) · `crmRouteFromLink` (`crm-link.ts:20` ยังชี้จอ CRM เดิม) · ลำดับใน `app/(app)/_layout.tsx:178-191`
- CONTRACT.md ฉบับจริง = ใน repo (`ledger/native-plan/CONTRACT.md` 169 บรรทัด) · สำเนาใน `shark-native-plan` เก่า · ข้อ 8.2–8.5, 8.7 ยังเขียนว่า "ยังไม่สร้าง" (8.3 สวิตช์มีโค้ดแล้ว) · ข้อ 5: `src/lib/api/**` `src/lib/mcp/**` `ai/tools.ts` `skills.ts` `src/lib/core/**` + ตัวเรียก API/นำทางของแอป = เขตฐาน
- fitness: ไม่สแกน `apps/mobile/src` · alias `@/` ของแอปกับเว็บต่างกัน แชร์ไฟล์ตรงไม่ได้ ⇒ ชนิดข้อมูลกลางต้องมีสองสำเนา + ข้อสอบเทียบ หรือ generator · กฎที่โดนไฟล์ใหม่ใน `src/`: F13.43 F13.45 F13.46 F15.1 F16.1 F12.1 · เพิ่ม op ใหม่ = F13.40/41/42/44 + F13.4/5/6 + F10.1 · ทะเบียนกลางห้ามวางในโมดูลแล้ว import โมดูลอื่น (F2)

## แอป (สรุปจากรอบแรก — รายละเอียดใน BASE-ANSWER-lekha-ai-v2.md)
- ชั้นครอบ: `LekaaFabHost` (`src/components/lekaa/LekaaFab.tsx`) ปิดด้วย `LEKAA_FLOATING_FAB=false` · แผ่นขาว: `AiryScreen` · ราง: `SecTopBar` รายจอ 36 จุด · แผงขวา 3 ชุด (`CardPanel` `DealPanel` `SidePanel`) state ภายใน · testID `ระบบ.จอ.ชิ้น[.id]` · ไม่มี Card/Row กลาง · ไม่มี react-query/zustand · `PageContext.entity{type:string,id,label}` (`src/api/secretary.ts:844`) · `entityRoute` (`secretary.ts:893`)
- เส้นทางเปิดตรง: `/kanban/b/<id>` `/kanban/c/<id>` `/crm/n/d|c|co/<id>` `/member/<id>` (`?sys=` ไม่บังคับ) · scheme `sharkai`

## ร่างส่งมอบของ 2ก (ยังไม่ทำ)
1. `ledger/native-plan/CONTRACT.md` ข้อใหม่ "9 ข้อตกลงกลางของ Lekha AI" (ก1–ก6: ชนิดชิ้น · การ์ดสรุป · ที่อยู่จอ · คู่มือ · คำสั่งเลื่อน/เน้น · จอ→สกิล) + แก้ข้อ 8 ที่ล้าสมัย
2. ชนิด TypeScript กลางฝั่งแอป (`apps/mobile/src/lib/lekha/contract.ts`?) + ฝั่งเซิร์ฟเวอร์ (`src/lib/api/…`?) + ข้อสอบเทียบสองสำเนา
3. ช่องสถานะ Lekha AI ต่อร้านใน `memberships[]` ของ `/api/mobile/me` + script เปิด/ปิดต่อร้าน + ข้อสอบ (ค่าเริ่มต้นปิดทุกร้าน)
4. ตาราง "จอ → รหัสสกิล" ของบอร์ดงาน (ตัวอย่าง) ฝั่งเซิร์ฟเวอร์
ไม่อยู่ใน 2ก: โครงจอ · ทะเบียนชิ้นที่ทำงานจริงบนจอ · ตัวแปลง push (เป็น 2ข/2ค — ยังไม่มีคำสั่ง)
