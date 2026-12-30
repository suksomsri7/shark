# รายงานผู้สร้าง · Lekha AI v2 รอบแรก ขั้นที่ 1 — W02 · W09 (เซิร์ฟเวอร์) · W01 · W06

30 ธ.ค. 2569 · สาขา `wip/lekha-ai-r1s1` จาก `32a433a55` · ไม่ push · ยังไม่มีผู้ตรวจอิสระ (ทุกใบเสี่ยงสูง/กลาง ควรมีก่อนรวม)

## commit
| ใบ | commit | --no-verify |
|---|---|---|
| W02 ข้อสอบแดง / โค้ด | `ade82f6fe` / `8dbdb4782` | ไม่ |
| migration SQL / ใบคำขอ | `750157e77` / `a140e267e` | ไม่ |
| W09 ข้อสอบแดง / โค้ด | `e32acc7ce` / `697a4fdbc` | ไม่ |
| scope.ts + lekha.prisma | `83378ff40` | ใช้ |
| ข้อสอบ W01 W06 + แดง | `fde2e37c7` | ใช้ |
| W01 | `b109b9a6c` | ใช้ |
| W06 | `217731880` | ใช้ |
| รายงานนี้ | commit ถัดไป | ใช้ |
เหตุของ `--no-verify` ทุกครั้ง: ลอง pre-commit ปกติก่อน แดงข้อเดียว F10.1 (client ร่วมบน VPS ยังไม่ generate) · ห้องฐานอนุญาตแบบมีเงื่อนไข · fitness ทาง studio เขียว 79/79 ก่อนทุกครั้ง (`FITNESS-LOG.md` · รันบน working tree ที่มีงานของ commit ถัดไปปนอยู่ด้วย)

## ไฟล์ที่แตะ
- ใหม่ใต้ `src/lib/ai/lekha/`: `state.ts` `model-gate.ts` `shops.ts` `report.ts` `screen.ts` `tasks.ts` `consent.ts`
- ใหม่: `src/app/api/mobile/secretary/support/cases/preview/route.ts` · `scripts/lekha-ai-shop.mts` · ข้อสอบ 4 ชุด · `prisma/schema/lekha.prisma` · migration `20270129090000_lekha_ai_v2`
- แก้ของเดิม: `support/cases/route.ts` · `src/lib/support/service.ts` (ช่องเสริม 2 ช่องของ `openCaseFromApp`) · `src/lib/platform/{pdpa,account-deletion,cron}.ts` · `src/lib/modules/crm/privacy.ts` (เพิ่ม 1 คำสั่ง — ไฟล์ของห้อง CRM ควรแจ้ง)
- **เขตฐาน:** แตะเฉพาะ `src/lib/core/scope.ts` 3 บรรทัดที่ได้รับอนุญาต · ไม่แตะ `mcp/**` `api/**` `tools.ts` `proposals.ts` `plans.ts` `provider.ts` `own-ai.ts` `mobile/me` หน้าเว็บ และแอป

## ผลแดง → เขียว
| ใบ | แดง | เขียว |
|---|---|---|
| W02 `qc-lekha-ai-gate` | 4/5 (กลุ่มหลักยังไม่รันเพราะไม่มีไฟล์) | 31/31 |
| W09 `qc-lekha-ai-report` | 7/30 | 36/36 |
| W01 `qc-lekha-ai-shop` | 2/13 | 23/23 |
| W06 `qc-lekha-ai-tasks` | เปิดไม่ได้ (ไม่มีไฟล์) | 32/32 |
ทำโค้ดให้เสีย 13 แบบ ข้อสอบจับได้ 13/13 (`MUTATION.log`) — ใช้แทนความอ่อนของผลแดงที่เกิดจาก "ไม่มีไฟล์"

## สิ่งที่ได้
**W02** `lekhaModelFor({ tenantId, tier })` (`model-gate.ts`)
- ไม่บอกร้าน/งานประจำที่ไม่มีร้าน/ร้านไม่มีจริง/ถูกระงับ/อ่านสถานะล้มหรือค้าง = ปฏิเสธ · โมเดลที่ถืออยู่ถามสถานะสดก่อนเรียกทุกครั้ง · ไม่มีความจำข้ามร้าน
- **ทางสำรองข้ามผู้ให้บริการ: ไม่มี** ผู้รับรายเดียว = Anthropic เป็นค่าคงที่ในโค้ด (`LEKHA_AI_RECIPIENT`) ไม่ใช่ค่าตั้ง · กลางล่ม → ใหญ่ (เจ้าเดียวกัน) → ข้อผิดพลาดแบบปิด · ใหญ่ไม่ถอยไปกลาง · ข้อสอบ LAI-2.6e LAI-2.6g
- ทางเดิม `resolveProvider()` (`provider.ts:465-481`): ไม่มีการสลับเจ้าอัตโนมัติเมื่อเรียกล้ม เลือกเจ้าเดียวจาก `AI_PROVIDER` (มีคีย์ Anthropic ไม่ครบ = null ไม่ตกไป OpenRouter) · ประตูใหม่ไม่เรียกตัวนี้
- ค่าตั้งใหม่: `LEKHA_AI_MODEL_MID` `LEKHA_AI_MODEL_LARGE` (ไม่ตั้ง = รุ่นกลาง/ใหญ่เดิม) · ใช้คีย์ `SHARK_ANTHROPIC_KEY` · **ถ้าระบบจริงมีแต่คีย์ OpenRouter ร้านที่เปิดจะได้ no_provider** (ไม่ได้ตรวจค่าบนระบบจริง)

**W01** `lekhaAiEnabledFor` (อ่านสด) · `lekhaAiTenants` (สำหรับ `/me` · แคช 60 วิ) ที่ `shops.ts:9,28` · ประตูโมเดลไม่ผ่านแคช (LAI-1.7) · อ่านไม่ได้ = ปิด + logOps
- `scripts/lekha-ai-shop.mts`: `list` · `set <ร้าน> allow|open|on|pause|resume|off` · `pause-all` · ล็อกแถว · AuditLog `platform.lekha_ai.set` · ไม่มีคำสั่งเปิดทุกร้าน · บน production ต้อง dry-run ก่อน + `--by --reason` · รันเฉพาะฐาน QC

**W06** `tasks.ts` + `consent.ts`
- คนสั่งเห็นของตัวเอง · เจ้าของเห็นเฉพาะงานที่เกิดข้อเสนอ ไม่เห็นข้อความ คำตอบ จอ หรือแม้แต่ว่ามีคำถาม · ผู้จัดการเห็นเฉพาะของตัวเอง
- ความยินยอมปิดเป็นค่าเริ่มต้น เจ้าของตั้งได้คนเดียว เก็บประวัติ · ไม่แตะ `dataset.ts`/`learn.ts` และไม่ต้องแก้ (LAI-6.7)
- ข้อความเก็บ 180 วัน (ต่อเข้า cron รายวันแล้ว) · ลบเอง · ลบบัญชี · ลบตามคำขอลูกค้า · ส่งออกข้อมูลร้านไม่มีแถวงาน

**W09** ส่ง `context` มากับการเปิดเรื่อง = แนบจอ/ระบบ/ชิ้น/รุ่นแอป/เวลา และกันแจ้งซ้ำ ตอบ `duplicate` · ไม่ส่ง = พฤติกรรมเดิม (LAI-9.6)
- คำสั่งและรหัสงานเข้าได้เฉพาะ `shared.chosenByUser: true` (แอปต้องไม่ติ๊กไว้ก่อน) · `cases/preview` ให้แอปแสดงก่อนส่ง · จองานบุคคลไม่แนบคำสั่งแม้เลือก
- เรื่องเดิมที่ยังเปิด = ต่อเข้าเรื่องเดิม · รอยืนยันว่าหาย = กลับเป็นกำลังแก้ไข · ปิดแล้ว = เรื่องใหม่
- ร่างจาก "ทำไม่ได้": `draftFromCannotDo` (`report.ts:161`) ยังไม่ต่อเครื่องยนต์

## ด่าน
รันแล้ว (studio ยกเว้นที่บอก):
- ตรวจชนิดเขียว · fitness 79/79 · `prisma migrate diff` (schema เก่า→ใหม่ ไม่ต่อฐาน) ตรงกับ SQL ที่ลงแล้วทุกตาราง/คอลัมน์/index ⇒ ไม่ต้องมี migration ต่อท้าย
- เขียวบนโค้ดสุดท้าย: hide-own-ai · ai-tool-gaps 118 · ai-skills 24 · ai-tools 18 · mcp-read-guard 44 · support 12 · help-v2 8 · native-switch 50 · account-deletion 18 · pdpa 10 · cron 4 · ai-proactive 6 · b2-r2 29 · chat-retention 50
- เขียวก่อนใส่ W01/W06: hide-own-ai-web 192 (VPS) · support-ai 7 · mobile-help · ai 17
- `qc-hide-own-ai` รอบแรกทาง studio แดง 18 ข้อเพราะ studio ไม่มีที่อยู่ OAuth · ใส่ `--set LEKA_OAUTH_ORIGIN=http://localhost:3000` แล้วเขียวทั้งชุด
- `qc-crm-c3.9` (รันเพิ่มเพราะแตะ privacy.ts) 46/49: K.1 X1.2 = ฐานนี้ไม่มีข้อมูลตั้งต้นของชุด · S1.6 = เงื่อนไขย่อยที่เรียก git ซึ่ง studio ไม่มี (ส่วนการลบในข้อเดียวกันถูกทุกค่า) — **ไม่ได้รันบน `32a433a55` เพื่อเทียบ**
ไม่ได้รัน: `qc-sec-help-cases` `qc-sec-s1.14` (รหัส 4 ผูกฐานเลขา) · `qc-mcp-platform` (ห้าม) · build
exit 137 (ถูกฆ่าเพราะหน่วยความจำ): 0 ครั้ง · ยกเลิกเอง: 1 งานบน VPS ของตัวเอง (หยุดโดยระบุชื่อ unit) และ 1 งาน studio หมดเวลาคำสั่ง · ย้ายไป studio ทั้งหมดหลังใส่ scope.ts

## 🔴 ลำดับขึ้นระบบ
migration ต้องลงฐานจริง**ก่อน**โค้ด: ตัวถามสถานะไม่ล้มถ้าตารางไม่มี แต่ **การลบข้อมูลลูกค้าตาม PDPA (`crm/privacy.ts`) และการลบบัญชี (`account-deletion.ts`) จะล้ม** เพราะแตะ `LekhaAiTask`

## จุดเสียบของใบถัดไป
- ฐาน `/me`: `lekhaAiTenants(ids)` `shops.ts:28`
- W08 จองยอดก่อนเรียก: `model-gate.ts:100` · ต้นทุนของครั้งที่ล้มอยู่ใน `served.failed`
- W07: `lekhaModelFor` → `startTask` `markStep` (false = เลิกทำ) `finishTask` `cancelTask` `recordDecision` · กฎเลือกระดับ (DESIGN 10.1 ตาราง) ยังไม่ทำ อยู่ใน W07 · โมเดลล่มสองระดับกินเวลาได้ถึง 2×90 วิ ต้องคุมเวลารวม
- W05: ปลด `ENTITY_NOT_YET` ใน `report.ts` เมื่อปิดช่องนัด (S8)
- W01 ภายหลัง: ร้านเปิดเองจากจอ — วันนี้สองชั้นสั่งจากสคริปต์ทั้งคู่ (ข้อ 9.0 ของฐานห้ามเปิดเอง)

## พบระหว่างทาง (ไม่ได้แก้)
`resolveEntity` ใน `src/lib/ai/secretary/page-context.ts` ชนิด `MEMBER` อ่านไม่เคยสำเร็จ: เรียก `tenantDb({tenantId}).customer` แต่ Customer ต้องมีรหัสระบบ ⇒ โยนแล้วถูกกลืนเป็น "ไม่พบ" ทุกครั้ง (รวมเจ้าของ) — เห็นจากข้อสอบ LAI-9.3b รอบแรก + อ่านโค้ด · เสนอแก้ใน W05

## ต่างจาก DESIGN
- 10.1 ตัวสำรองผู้ให้บริการอื่น: ไม่มี (คำสั่งผู้คุม — ความยินยอมระบุรายเดียว)
- D1 เก็บในตารางของตัวเอง ไม่ใช่ `AppSystem` ชนิดใหม่ · ไม่มีสวิตช์ env ของแพลตฟอร์ม พักทุกร้านใช้ `pause-all`
- 7.1 เจ้าของเห็นเฉพาะงานที่มีข้อเสนอ · 6 คำสั่งที่พิมพ์ไม่ต่อท้ายเรื่องเอง ต้องเลือกแนบ
- `lekhaAiTenants` อ่านทีละร้าน + แคช (คำตอบฐาน) แทนคำถามเดียว

## ไม่ได้ตรวจ
โมเดลจริง · ค่าบนระบบจริง · จอแอป · ผู้ตรวจอิสระ · ชื่อคนในคำสั่งที่ผู้ใช้เลือกแนบ (ตัวปิดที่มีจับได้แค่เบอร์ อีเมล เลขยาว) · ส่งเพิ่มรายละเอียดเดียวกันพร้อมกันเข้าเรื่องที่เปิดอยู่แล้วอาจได้ข้อความซ้ำ 2 ข้อความ (การเปิดเรื่องพร้อมกันกันแล้ว) · การลบลูกค้าจริงผ่าน `crm/privacy.ts` ที่มีแถวงานอยู่ (ทดสอบเฉพาะฟังก์ชันที่มันเรียก)

## จุดเรียกเดิมของ `resolveProvider()` (จาก AST ที่หัว 32a433a55 + งานนี้)
33 จุดของ AI — สวิตช์เดิมปิด: `resolveProvider()` คืน null ทุกระดับแม้มีคีย์และโหมดจำลอง (LAI-2.5b 18 ชุดค่าตั้ง · LAI-2.7c) · ตรวจที่ตัวฟังก์ชันซึ่งทุกจุดเรียก ไม่ได้รันทีละจุด · `src/lib/core/sms.ts:106` เป็นฟังก์ชันชื่อซ้ำของผู้ให้บริการ SMS ไม่ใช่ AI
- src/app/api/cron/hourly/route.ts:53
- src/lib/ai/analyst.ts:139
- src/lib/ai/scheduled.ts:246
- src/lib/ai/secretary/rooms.ts:83
- src/lib/ai/secretary/worker.ts:461
- src/lib/ai/secretary/worker.ts:533
- src/lib/ai/service.ts:151
- src/lib/ai/service.ts:199
- src/lib/ai/service.ts:243
- src/lib/ai/service.ts:460
- src/lib/dna/actions.ts:56
- src/lib/mobile/chat.ts:72
- src/lib/modules/account/inbox-ai.ts:333
- src/lib/modules/chat/after-hours.ts:298
- src/lib/modules/chat/ai-suggest.ts:401
- src/lib/modules/chat/task-from-chat.ts:298
- src/lib/modules/chat/translate.ts:114
- src/lib/modules/crm/ai-bridges.ts:510
- src/lib/modules/crm/calls.ts:420
- src/lib/modules/crm/calls.ts:631
- src/lib/modules/dorm/import-ai.ts:43
- src/lib/modules/dorm/meter-ai.ts:223
- src/lib/modules/dorm/meter-ai.ts:471
- src/lib/modules/hotel/guest-id-ai.ts:77
- src/lib/modules/kanban/ai.ts:60
- src/lib/modules/kanban/ai.ts:69
- src/lib/modules/kanban/automation-suggest.ts:395
- src/lib/modules/kanban/cards.ts:361
- src/lib/modules/member/reviews.ts:1166
- src/lib/modules/member/reviews.ts:1206
- src/lib/platform/crm-bridges/chat.ts:219
- src/lib/platform/support-ai.ts:50
- src/lib/platform/support-ai.ts:84

## จุดต่องาน
งานในใบครบแล้ว · ถัดไป: ผู้ตรวจอิสระ → แก้ → รวม (ฐาน generate client ร่วม) → W08/W04/W05/W07
