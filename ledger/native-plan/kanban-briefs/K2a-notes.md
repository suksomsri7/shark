# K2a — บันทึกงาน (23 ธ.ค. 2569)

ใบงาน `K2a.md` ครบ 17 ข้อ = op ใหม่ **21 ตัว** (ทะเบียนบอร์ดงาน 88 → 109) · ไม่มี migration · ไม่แตะไฟล์นอกเขต · ไม่ข้ามข้อไหน

## op ใหม่
ตัวเลขข้อ = ข้อในใบงาน · "ชั้น 1" = คีย์ `kanban.*` ที่ด่านแรก · ข้อสอบ = คำนำหน้าใน `scripts/qc-kanban-native-k2a.mts`

| ข้อ | id | method path | kind | ชั้น 1 / บทบาทบอร์ด | service | แถว | ชั้นที่เสนอ | ข้อสอบ |
|---|---|---|---|---|---|---|---|---|
| 1 | `automation.buttons.run` | POST /automation/buttons/{id}/run | write | `card.update` / EDITOR | `assertButtonRunnable` (ใหม่) → `runButton` | A016 A047 | 3 | NK2A-1 |
| 2 | `automation.rules.update` | PATCH /automation/rules/{id} | write | `automation.manage` / ADMIN | `updateRule` | A136 | 4 | NK2A-2 |
| 3 | `automation.rules.delete` | DELETE /automation/rules/{id} | danger | `automation.manage` / ADMIN | `deleteRule` | A139 | 4 | NK2A-3 |
| 4 | `automation.runs.list` | GET /boards/{id}/automation/runs | read | `automation.manage` / ADMIN | `listRunsPage` (ใหม่) + `usageThisMonth` | A134 | 1 | NK2A-4 |
| 5 | `boards.watch` `boards.unwatch` | PUT · DELETE /boards/{id}/watch | write | `board.read` / VIEWER | `watch` `unwatch` | A017 | 2 | NK2A-5 |
| 6 | `columns.watch` `columns.unwatch` | PUT · DELETE /columns/{id}/watch | write | `board.read` / VIEWER | `watch` `unwatch` | A030 | 2 | NK2A-6 |
| 7 | `watching.list` | GET /watching | read | `board.read` / ของผู้เรียก | `myWatched` | A128 | 1 | NK2A-7 |
| 8 | `boards.saveAsTemplate` | POST /boards/{id}/save-as-template | write | `board.read` / ADMIN | `saveBoardAsTemplate` | A019 | 2 | NK2A-8 |
| 9 | `cards.createFromTemplate` | POST /card-templates/{id}/cards | write | `card.create` / EDITOR | `createCardFromTemplate` | A024 | 2 | NK2A-9 |
| 10 | `templates.cards.update` | PATCH /card-templates/{id} | write | `board.read` / ADMIN | `updateCardTemplate` | A112 A113 | 2 | NK2A-10 |
| 11 | `templates.cards.delete` | DELETE /card-templates/{id} | write | `board.read` / ADMIN | `deleteCardTemplate` | A114 | **4** (ลบจริง กู้คืนไม่ได้) | NK2A-11 |
| 12 | `templates.cards.reorder` | PUT /boards/{id}/card-templates/order | write | `board.read` / ADMIN | `reorderCardTemplates` | A115 | 2 | NK2A-12 |
| 13 | `undo` | POST /undo | write | `board.read` / เจ้าของ token (+ EDITOR ตอนย้อนจริง) | `undoDetailed` (แยกจาก `undo`) | A033 A126 | 2 | NK2A-13 |
| 14 | `cards.bulk` | POST /boards/{id}/cards/bulk | write | `card.update` / EDITOR | `assertBulkTargets` (ใหม่) → `bulkUpdate` | A083–A086 | 2 | NK2A-14 |
| 14 | `cards.bulkArchive` | POST /boards/{id}/cards/bulk-archive | danger | `card.update` / EDITOR | เหมือนบน | A087 | ตาม `cards.archive` | NK2A-14 |
| 15 | `inbox.dismiss` | POST /inbox/{id}/dismiss | write | `board.read` / เจ้าของรายการ | `dismiss` | A132 | 2 (ไม่มีคำสั่งเปิดรายการคืน — ดูคำถาม 3) | NK2A-15 |
| 16 | `fields.reorder` | PUT /boards/{id}/fields/order | write | `board.read` / ADMIN | `reorderFields` | A111 | 2 | NK2A-16 |
| 17 | `views.update` | PATCH /views/{id} | write | `board.read` / เจ้าของ · ทั้งทีม = ADMIN | `updateView` | A116 | 2 | NK2A-17 |
| 17 | `views.reorder` | PUT /boards/{id}/views/order | write | เหมือนบน | `reorderViews` | A117 | 2 | NK2A-17R |

## เปลี่ยน op เดิม 1 จุด (เพิ่มช่องอย่างเดียว)
`cards.archive` คืน `undoToken` เพิ่ม · ช่องเดิมครบ ความหมายเดิม · คีย์ที่ไม่รู้ผู้ออก = `null` และเก็บการ์ดได้เหมือนเดิม · `cards.complete` คืน token อยู่แล้ว ไม่ได้แตะ

## แตะ service เดิม (ผลของเว็บไม่เปลี่ยน)
- `my-tasks.ts`: แยก `issueArchiveUndoToken` ออกจาก `archiveWithUndo` · `undo` เรียก `undoDetailed` แล้วแปลงกลับเป็นผลเดิมทุกกรณี
- `automation.ts`: แยกตัวแปลงแถวของ `listRuns` เป็น `runDtos` ใช้ร่วม · `activity.ts`: export ตัวช่วย cursor · `cards.ts`: เพิ่ม `assertAssignable` `assertBulkTargets` · ไฟล์ใหม่ `api/order.ts`

## โค้ดจริงต่างจากตาราง / REST เข้มกว่าเว็บ
1. ข้อ 8 10 11 12: ปุ่มเว็บไม่ตรวจ `kanban.template.manage` (ข้อ 8 ไม่ตรวจคีย์ชั้น 1 ใน action เลย) ด่านจริงคือ ADMIN บอร์ด ⇒ ทำเท่าเว็บ · `templates.cards.create` เดิมเข้มกว่าเว็บ ไม่แตะ
2. ข้อ 9: เว็บ **ไม่บังคับ WIP** ตอนสร้าง (บังคับเฉพาะตอนย้าย) ⇒ ทำเท่าเว็บ · เพิ่ม: ตรวจผู้รับผิดชอบก่อนสร้าง (service มอบหมายหลังสร้าง ⇒ เดิมได้ error พร้อมการ์ดค้าง)
3. ข้อ 12 16: service เว็บข้าม id แปลกปลอมและเติมตัวที่ขาดเงียบ ๆ ⇒ REST ปฏิเสธทั้งคำสั่ง (422) ตามใบงาน
4. ข้อ 14: เว็บข้ามการ์ดแปลกปลอมเป็นรายใบ ⇒ REST รับบอร์ดจาก path และปฏิเสธทั้งคำสั่ง (404 ข้อความเดียวกันทุกกรณี) · ใบที่ติดเงื่อนไขของตัวเอง เช่น WIP เต็ม ยังอยู่ใน `skipped` เท่าเว็บ
5. ข้อ 14: เว็บใช้คีย์ `card.update` ตัวเดียวแม้ย้าย/เก็บ ⇒ คนทำได้เท่าเว็บ แต่ **คีย์ API** ต้องมี `card.move` / `card.delete` เพิ่ม · การเก็บแยกเป็น op danger
6. ข้อ 17 จัดลำดับ: เว็บข้ามมุมมองที่แก้ไม่ได้เงียบ ๆ ⇒ REST: มองไม่เห็น = 404 · มุมมองทั้งทีมโดยไม่ใช่ ADMIN = 403 · ไม่บังคับส่งครบ (ของทีมกับส่วนตัวเรียงแยกกัน)
7. ข้อ 13: token ที่ใช้ไม่ได้ทุกแบบ (รวมของร้านอื่น) = 409 ข้อความเดียว ไม่ใช่ 404 · ข้อ 3 op ผิดบทบาทบนบอร์ดที่มองเห็น = 403 (หน้าเว็บใช้ 404 ทั้งหน้า)

## พบของเดิมบนเว็บ (ไม่ได้แก้)
- "เลิกทำ" การ์ดที่เสร็จแล้ว เมื่อคอลัมน์เดิมเต็ม WIP: เว็บบอกว่าสำเร็จทั้งที่การ์ดไม่ขยับ (`undo` ทิ้งผลของ `moveCard`) · REST ตอบ 409
- พนักงานที่ไม่มี `card.delete` / `card.move` เก็บ/ย้ายการ์ดได้ทางแถบเลือกหลายใบ (action ตรวจแค่ `card.update`)
- `runButton` ตรวจสถานะปุ่มก่อนสิทธิ์บอร์ด ⇒ คนที่มองไม่เห็นบอร์ดได้คำตอบต่างกัน · REST ตรวจสิทธิ์ก่อน
- การ์ดจากเทมเพลตไม่ปล่อยเหตุการณ์ `kanban.card.created` ⇒ เว็บฮุคและกฎอัตโนมัติไม่ทำงาน (อ่านจากโค้ด ไม่ได้ทดสอบ) · op ใหม่เป็นแบบเดียวกัน
- 404 ของทั้งโมดูลใช้ข้อความต่างกันระหว่าง "ไม่มีจริง" กับ "มีแต่มองไม่เห็นบอร์ด" (เช่น "ไม่พบการ์ดนี้" / "ไม่พบบอร์ดนี้") — สถานะเท่ากัน แต่คนที่รู้ id อยู่แล้วแยกออกได้ · op ใหม่ที่เรียก service เดิมรับลักษณะนี้มาด้วย ยกเว้น `undo` และการ์ดใน `cards.bulk*`

## ผลตรวจ
| ตรวจ | ผล |
|---|---|
| `pnpm typecheck` | ผ่าน (exit 0) — หลังจากนั้นแก้เฉพาะตัวสร้างข้อมูลในไฟล์ข้อสอบ 3 บรรทัด ไม่ได้รัน typecheck ซ้ำ |
| `qc-kanban-native-k2a` | 96/96 · รอบแรกหยุดกลางทางที่ 32/33 เพราะตัวสร้างข้อมูลทดสอบใช้เลขการ์ดชนกัน แก้ที่ข้อสอบแล้วรันใหม่ |
| `qc-kanban-k1.15` | รอบแรก 29/30 (S3.4) → รอบสอง 30/30 หลังวางไฟล์สกิล `.claude/skills/shark-kanban-api` (SKILL.md, recipes, state-machines) ที่ git ไม่เก็บและ worktree ไม่มี · โค้ดไม่เปลี่ยน |
| `qc-kanban-k2.12` | 12/13 — S4.4 "ภาพจริง ≥ 3 ใบ" (MAJOR) |
| `qc-kanban-k3.9` | 12/13 — S4.2 "ภาพจริง ≥ 1 ใบ" (MAJOR) |
| `qc-kanban-k1.13` (เพิ่มเอง · แตะ my-tasks.ts) | 16/16 |
| `qc-kanban-k2.9` (เพิ่มเอง · แตะ automation.ts) | 25/26 — S11.7 "ภาพจริง ≥ 4 ใบ" (MAJOR) |
| `pnpm fitness` | 72/72 |

ข้อภาพทั้งสามนับไฟล์ใน `.qc-shots/kanban/<ใบ>` ซึ่ง git ไม่เก็บและ worktree นี้ไม่มี (act 0) — ไม่เกี่ยวกับโค้ด

## ไม่ได้ทำ / ไม่ได้ตรวจ
- ไม่ได้รันข้อสอบก่อนเขียนโค้ดให้เห็นว่าแดง (เขียนและ commit ข้อสอบก่อนจริง แต่ข้ามรอบรันเพราะคิวเครื่อง)
- S1 เทียบข้อมูลในฐาน + ผลของ service ตัวเดียวกัน · ไม่ได้เรียก server action ตรง ๆ (ต้องมี session ของ Next)
- S3 ใช้ผู้เรียกแบบ "คน" ผ่าน `runOpAsActor` เพราะคีย์ API เห็นทุกบอร์ดโดยตั้งใจ (D18) · สมาชิกภาพของคนในข้อสอบประกอบเอง ไม่ใช่แถวจริงใน Membership
- ปุ่มที่ยิงเว็บฮุค/เปิดคำขออนุมัติผ่าน REST ไม่ได้ทดสอบ · ไม่ได้ build · ไม่ได้เปิดเบราว์เซอร์ · ไม่ได้รันข้อสอบ kanban ชุดอื่นนอกจากที่ระบุ
- `/root/.claude/skills/shark-kanban-api/references/endpoints.md` (สกิลของเครื่อง นอก repo) ยังเป็นชุด op เดิม

## คำถามถึงผู้คุม
1. ข้อ 14: ยอมรับให้คีย์ API ต้องมี `card.move`/`card.delete` เพิ่มจากที่เว็บตรวจไหม
2. ข้อ 11: `templates.cards.delete` ตั้ง kind = write ตามแบบ `fields.delete` แต่เสนอชั้น 4 — ให้เปลี่ยนเป็น danger ด้วยไหม
3. ข้อ 15: ชั้น 2 ต้องมีคำสั่งย้อนกลับคู่ แต่ไม่มีคำสั่งเปิดรายการที่ปิดแล้ว (เว็บก็ไม่มี) — คงชั้น 2 หรือขยับ
4. จุดของเดิมบนเว็บข้างบน จะเปิดใบแก้แยกไหม

ของกลางที่ต้องขอ: ไม่มี
