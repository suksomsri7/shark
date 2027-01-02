# K4c — บันทึกระยะ A (2 ม.ค. 2570): สำรวจ + ข้อสอบแดง · ยังไม่แก้ `src/`
ใบงาน: `K4c.md` · สาขา `wip/kanban-k4c-key-board-scope` บนหัว K4b `868b4ed1b` · เส้นทางไฟล์ในตารางนับจาก `src/lib/modules/kanban/` (`ops/` = `api/ops/`)

## สรุป
- 139 คำสั่ง: ตรวจคนออกคีย์ครบแล้ว 5 (สมาชิก 4 + ดูผลก่อนเปลี่ยน) · ยังเปิด 119 (ในนี้ปิดไปบางช่องแล้ว 9) · สร้างบอร์ด 1 · ไม่เกี่ยวกับบอร์ดใด 14
- ใน 119: ชี้ด้วยรหัส 104 · รายการรวม 13 · `undo` และ `settings.integrations.set`
- เหตุเดียวของทั้ง 119: คีย์ถือ `apiRole` แล้วตัวตัดสินสองตัวใน `access.ts` ปล่อยผ่านทุกบอร์ด — `boardRole` บรรทัด 95 · `visibleBoardsWhere` บรรทัด 127
- นอกทะเบียน: เครื่องมือ MCP 25 ตัว (เปิดอยู่ 21 ตัวที่แตะบอร์ด) ไม่รู้ด้วยซ้ำว่าใครออกคีย์ · ดูตารางที่สอง

## จุดรวมที่ควรวางด่าน
1. `api/op.ts` `defineKanbanOp` — ก่อนเข้าตัวคำสั่ง ถ้าผู้เรียกไม่ใช่คน ให้อ่านสมาชิกภาพของคนออกคีย์สดหนึ่งครั้ง แล้วฝากไว้กับผู้เรียก · ทุกทางเข้า (REST · เครื่องมืออ่าน) ผ่านที่นี่
2. `api/actor.ts` `kanbanCtxOf` ใส่คนออกคีย์ลงใน `KanbanActor.issuer` (ช่องใหม่ใน `types.ts`) · ไม่ได้ฝากไว้ = ถือว่าไม่รู้คนออก (ปิดไว้ก่อน)
3. `access.ts` สองตัวเดิม: มี `issuer` → ถามตัวตัดสินของเว็บด้วยตัวตนของคนออกคีย์ก่อน มองไม่เห็น = `null` · ไม่รู้คนออก = เฉพาะบอร์ดที่ทั้งร้านเห็น
🔴 ห้ามตัดสินจาก `apiRole` อย่างเดียว: งานของระบบใช้ช่องเดียวกัน (`automation.ts:901` · `platform/kanban-bridges.ts:51` · `pos-board-bridges.ts:65`) — ไม่มี `issuer` เลย = ระบบ = เท่าเดิม (ข้อสอบ 7.4)
🔴 `mirror.ts:152` ข้ามการอ่านสมาชิกเมื่อเป็นคีย์ ต้องแก้ตาม

**หลักฐานว่าจุดรวมนี้พอ:** รันข้อสอบชุดเดียวกันโดยให้ X เรียกทางแอปแทนคีย์ (คนถูกกรองอยู่แล้ววันนี้ · `K4C_AS=person` หัวข้อ 1 2 3 5) ได้ 159/176 — ที่แดง 17: เป็นเรื่องของประตูแอปเอง 5 (`boards.list-archived` `my-tasks-other` `boards.update` `2.QR` `2.ชุดสิทธิ์`) และ **ด่านรวมไม่ครอบ 12** ต้องแก้แยก:
| ข้อ | ที่แก้ | วิธี |
|---|---|---|
| `2.inbox.move` `3.กล่อง` `3.กล่อง-คอลัมน์` | `inbox.ts:221` หรือ `ops/inbox.ts` | รวมข้อความ "ไม่พบคอลัมน์นี้" |
| `3.ป้าย` `3.ป้าย-ชุด` | `labels.ts:262` | ป้ายต่างบอร์ดที่มองไม่เห็น = ไม่พบ |
| `3.ช่องข้อมูล` | `fields.ts:348` | ข้อความเดียวกับไม่มีจริง |
| `3.กฎ-สร้างการ์ด` `3.กฎ-แก้` `3.กฎ-ทดลอง` | `automation.ts:376` | ปลายทางต้องเป็นบอร์ดที่ผู้ตั้งเห็นและแก้ได้ |
| `5.2-d` `5.3-d` `5.6-d` | `cards.ts:310,370` · `ops/cards.ts` `updatedCard` | ชื่อ/รหัสบอร์ดที่มองไม่เห็น = null |
ทั้ง 12 ข้อนี้คนในแอปก็เจอแบบเดียวกันวันนี้ (ไม่ใช่เรื่องของคีย์อย่างเดียว) — แก้ที่ service จะเปลี่ยนคำตอบของแอป/เว็บด้วย จึงเสนอแก้ให้มีผลเฉพาะผู้เรียกที่เป็นคีย์ เว้นแต่ผู้คุมสั่งเป็นอย่างอื่น

## ตารางที่ 1 — คำสั่งในทะเบียน (139)
ชนิด: ตรง = อ่าน/เขียนของในบอร์ดลับ · อ้อม = ข้อความผิดหรือช่องในคำตอบบอกว่าบอร์ดลับ/ของในนั้นมีจริง · รวม = รายการ จำนวน ผลรวมข้ามบอร์ด

| คำสั่ง | ทาง | รับรหัส | ตรวจคนออกคีย์วันนี้ | จุดที่ตัดสินวันนี้ | บอร์ดลับควรตอบ | ชนิด | หมายเหตุ |
|---|---|---|---|---|---|---|---|
| `boards.get` (ops/boards.ts:209) | GET /boards/{id} | บอร์ด | ไม่ | service.ts:269 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `boards.summary` (ops/boards.ts:246) | GET /boards/{id}/summary | บอร์ด | ไม่ | service.ts:269 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `columns.list` (ops/columns.ts:41) | GET /boards/{id}/columns | บอร์ด | ไม่ | service.ts:269 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `cards.list` (ops/cards.ts:89) | GET /boards/{id}/cards | บอร์ด | ไม่ | service.ts:269 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `boards.table` (ops/boards.ts:703) | GET /boards/{id}/table | บอร์ด | ไม่ | table.ts:79 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `boards.export.csv` (ops/boards.ts:810) | GET /boards/{id}/export | บอร์ด | ไม่ | table.ts:79 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `boards.timeline` (ops/boards.ts:829) | GET /boards/{id}/timeline | บอร์ด | ไม่ | timeline.ts:90 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `boards.calendar` (ops/boards.ts:745) | GET /boards/{id}/calendar | บอร์ด | ไม่ | calendar.ts:98 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `boards.activity` (ops/boards.ts:637) | GET /boards/{id}/activity | บอร์ด | บางส่วน: ตัดแถวสมาชิก (ops/boards.ts:650) | activity.ts:269 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `boards.archived` (ops/boards.ts:659) | GET /boards/{id}/archive | บอร์ด | ไม่ | archive.ts:31 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `boards.assignees.list` (ops/boards.ts:544) | GET /boards/{id}/assignees | บอร์ด | ไม่ | cards.ts:916 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `boards.update` (ops/boards.ts:364) | PATCH /boards/{id} | บอร์ด | บางส่วน: เฉพาะ visibility/unitId (ops/boards.ts:381) | ops/boards.ts:378 | 404 เท่ารหัสสุ่ม | ตรง | ชื่อ/สี/คำอธิบายยังแก้ได้ |
| `boards.archive` (ops/boards.ts:401) | DELETE /boards/{id} | บอร์ด | ไม่ | ops/boards.ts:413 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `boards.restore` (ops/boards.ts:420) | POST /boards/{id}/restore | บอร์ด | ไม่ | ops/boards.ts:431 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `boards.star` (ops/boards.ts:461) | PUT /boards/{id}/star | บอร์ด | ไม่ | members.ts:466 | 404 เท่ารหัสสุ่ม | ตรง | เอาดาวออกไม่ตรวจอะไรเลย แต่คำตอบเท่ากันทุกรหัส |
| `boards.members.list` (ops/boards.ts:489) | GET /boards/{id}/members | บอร์ด | ใช่ (K4b) | ops/boards.ts:500 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `boards.access.preview` (ops/boards.ts:510) | GET /boards/{id}/access-preview | บอร์ด | ใช่ (K4b) | ops/boards.ts:528 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `boards.members.add` (ops/boards.ts:569) | POST /boards/{id}/members | บอร์ด + คน | ใช่ (K4b) | ops/boards.ts:580 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `boards.members.update` (ops/boards.ts:589) | PATCH /boards/{id}/members/{userId} | บอร์ด + คน | ใช่ (K4b) | ops/boards.ts:600 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `boards.members.remove` (ops/boards.ts:612) | DELETE /boards/{id}/members/{userId} | บอร์ด + คน | ใช่ (K4b) | ops/boards.ts:623 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `boards.saveAsTemplate` (ops/boards.ts:786) | POST /boards/{id}/save-as-template | บอร์ด | ไม่ | templates.ts:300 | 404 เท่ารหัสสุ่ม | ตรง | ทางคัดเนื้อหาบอร์ดลับออกไปเป็นแม่แบบทั้งร้าน |
| `boards.email.get` (ops/boards-email.ts:17) | GET /boards/{id}/email | บอร์ด | ไม่ | boards-email.ts:88 | 404 เท่ารหัสสุ่ม | ตรง | คืนที่อยู่อีเมลลับที่ใช้เขียนการ์ดเข้าบอร์ดได้ |
| `boards.email.enable` (ops/boards-email.ts:32) | POST /boards/{id}/email | บอร์ด | ไม่ | boards-email.ts:88 | 404 เท่ารหัสสุ่ม | ตรง | คืนที่อยู่อีเมลลับที่ใช้เขียนการ์ดเข้าบอร์ดได้ |
| `boards.email.rotate` (ops/boards-email.ts:49) | POST /boards/{id}/email/rotate | บอร์ด | ไม่ | boards-email.ts:88 | 404 เท่ารหัสสุ่ม | ตรง | คืนที่อยู่อีเมลลับที่ใช้เขียนการ์ดเข้าบอร์ดได้ |
| `boards.watch` (ops/watch.ts:54) | PUT /boards/{id}/watch | บอร์ด | ไม่ | watch.ts:49 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `boards.unwatch` (ops/watch.ts:70) | DELETE /boards/{id}/watch | บอร์ด | ไม่ | watch.ts:49 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `boards.create` (ops/boards.ts:302) | POST /boards | — | ไม่เกี่ยว | service.ts:281 | สร้างได้ตามเดิม คนออกคีย์เป็นผู้ดูแล | — | คีย์ไม่มีคนออก: บอร์ดที่เกิดไม่มีผู้ดูแล และหลังปิด D18 คีย์เปิดเองไม่ได้ → คำถาม 2 |
| `columns.create` (ops/columns.ts:63) | POST /boards/{id}/columns | บอร์ด | ไม่ | ops/columns.ts:77 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `columns.update` (ops/columns.ts:107) | PATCH /columns/{id} | คอลัมน์ | ไม่ | ops/columns.ts:122 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `columns.move` (ops/columns.ts:147) | POST /columns/{id}/move | คอลัมน์ + สมอ | ไม่ | moves.ts:445 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `columns.archive` (ops/columns.ts:172) | DELETE /columns/{id} | คอลัมน์ | ไม่ | moves.ts:590 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `columns.restore` (ops/columns.ts:191) | POST /columns/{id}/restore | คอลัมน์ | ไม่ | archive.ts:142 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `columns.move-all` (ops/columns.ts:212) | POST /columns/{id}/move-all | คอลัมน์ + คอลัมน์ปลายทาง | ไม่ | moves.ts:632 | 404 เท่ารหัสสุ่ม | ตรง + อ้อม | ปลายทางในบอร์ดลับตอบ "ข้ามบอร์ดไม่ได้" ต่างจากไม่มีจริง |
| `columns.watch` (ops/watch.ts:86) | PUT /columns/{id}/watch | คอลัมน์ | ไม่ | watch.ts:49 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `columns.unwatch` (ops/watch.ts:101) | DELETE /columns/{id}/watch | คอลัมน์ | ไม่ | watch.ts:49 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `cards.get` (ops/cards.ts:177) | GET /cards/{id} | การ์ด | บางส่วน: เวลาเตือน (watch.ts:201) | cards.ts:269 | 404 เท่ารหัสสุ่ม | ตรง + อ้อม | `cards.get` คืนชื่อ/รหัสบอร์ดของต้นฉบับและของใบสะท้อน (cards.ts:310,370) |
| `cards.detail` (ops/cards.ts:890) | GET /cards/{id}/detail | การ์ด | บางส่วน: เวลาเตือน (watch.ts:201) | cards.ts:269 | 404 เท่ารหัสสุ่ม | ตรง + อ้อม | `cards.get` คืนชื่อ/รหัสบอร์ดของต้นฉบับและของใบสะท้อน (cards.ts:310,370) |
| `cards.activity` (ops/cards.ts:790) | GET /cards/{id}/activity | การ์ด | ไม่ | activity.ts:249 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `cards.create` (ops/cards.ts:217) | POST /boards/{id}/cards | บอร์ด + คอลัมน์ | ไม่ | ops/cards.ts:231 | 404 เท่ารหัสสุ่ม | ตรง + อ้อม | คอลัมน์ของบอร์ดลับได้ 422 ต่างจากไม่มีจริง 404 (ops/cards.ts:236) |
| `cards.update` (ops/cards.ts:294) | PATCH /cards/{id} | การ์ด | บางส่วน: เวลาเตือนในคำตอบ | cards.ts:531 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `cards.setDue` (ops/cards.ts:927) | POST /cards/{id}/due | การ์ด | บางส่วน: เวลาเตือนในคำตอบ | cards.ts:531 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `cards.move` (ops/cards.ts:371) | POST /cards/{id}/move | การ์ด + คอลัมน์ + สมอ | ไม่ | moves.ts:237 | 404 เท่ารหัสสุ่ม | ตรง + อ้อม | ปลายทางในบอร์ดลับได้ 409 ต่างจากไม่มีจริง |
| `cards.moveToBoard` (ops/cards.ts:421) | POST /cards/{id}/move-to-board | การ์ด + บอร์ด + คอลัมน์ | บางส่วน: unseenAssignees (ops/cards.ts:447) | move-to-board.ts:97,100 | 404 เท่ารหัสสุ่ม | ตรง + อ้อม | ย้ายเข้า/ออกบอร์ดลับได้ · `activeMirrors` `HAS_MIRROR` บอกว่ามีใบสะท้อนที่อื่น |
| `cards.archive` (ops/cards.ts:468) | DELETE /cards/{id} | การ์ด | ไม่ | cards.ts:730 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `cards.restore` (ops/cards.ts:494) | POST /cards/{id}/restore | การ์ด | ไม่ | cards.ts:779 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `cards.duplicate` (ops/cards.ts:510) | POST /cards/{id}/duplicate | การ์ด | ไม่ | cards.ts:631 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `cards.mirror` (ops/cards.ts:534) | POST /cards/{id}/mirror | การ์ด + บอร์ด | ไม่ | ops/cards.ts:544 · mirror.ts:49 | 404 เท่ารหัสสุ่ม | ตรง + อ้อม | สะท้อนการ์ดลับมาบอร์ดตัวเองแล้วอ่านได้ถาวร |
| `cards.complete` (ops/cards.ts:551) | POST /cards/{id}/complete | การ์ด | ไม่ | my-tasks.ts:172 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `cards.reopen` (ops/cards.ts:581) | POST /cards/{id}/reopen | การ์ด | ไม่ | my-tasks.ts:227 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `cards.assignees.set` (ops/cards.ts:611) | PUT /cards/{id}/assignees | การ์ด + คน | ไม่ | guards.ts:83 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `cards.assignees.change` (ops/cards.ts:648) | PATCH /cards/{id}/assignees | การ์ด + คน | ไม่ | guards.ts:83 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `cards.assignees.add` (ops/cards.ts:672) | POST /cards/{id}/assignees | การ์ด + คน | ไม่ | guards.ts:83 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `cards.assignees.remove` (ops/cards.ts:687) | DELETE /cards/{id}/assignees/{userId} | การ์ด + คน | ไม่ | guards.ts:83 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `cards.labels.set` (ops/cards.ts:707) | PUT /cards/{id}/labels | การ์ด + ป้าย | ไม่ | guards.ts:83 | 404 เท่ารหัสสุ่ม | ตรง + อ้อม | ป้ายของบอร์ดลับได้ 422 ต่างจากป้ายไม่มีจริง 404 (labels.ts:262) — **ด่านรวมไม่ครอบ** |
| `cards.labels.change` (ops/cards.ts:729) | PATCH /cards/{id}/labels | การ์ด + ป้าย | ไม่ | guards.ts:83 | 404 เท่ารหัสสุ่ม | ตรง + อ้อม | ป้ายของบอร์ดลับได้ 422 ต่างจากป้ายไม่มีจริง 404 (labels.ts:262) — **ด่านรวมไม่ครอบ** |
| `cards.labels.add` (ops/cards.ts:754) | POST /cards/{id}/labels | การ์ด + ป้าย | ไม่ | guards.ts:83 | 404 เท่ารหัสสุ่ม | ตรง + อ้อม | ป้ายของบอร์ดลับได้ 422 ต่างจากป้ายไม่มีจริง 404 (labels.ts:262) — **ด่านรวมไม่ครอบ** |
| `cards.labels.remove` (ops/cards.ts:769) | DELETE /cards/{id}/labels/{labelId} | การ์ด + ป้าย | ไม่ | guards.ts:83 | 404 เท่ารหัสสุ่ม | ตรง + อ้อม | ป้ายของบอร์ดลับได้ 422 ต่างจากป้ายไม่มีจริง 404 (labels.ts:262) — **ด่านรวมไม่ครอบ** |
| `cards.fields.set` (ops/cards.ts:821) | PUT /cards/{id}/fields/{fieldId} | การ์ด + ช่องข้อมูล | ไม่ | fields.ts:342 | 404 เท่ารหัสสุ่ม | ตรง + อ้อม | ช่องของบอร์ดลับได้ข้อความต่างจากไม่มีจริง (fields.ts:76,348) — **ด่านรวมไม่ครอบ** |
| `cards.recurrence.set` (ops/cards.ts:865) | PUT /cards/{id}/recurrence | การ์ด | ไม่ | recurrence.ts:194,224 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `cards.cover` (ops/attachments.ts:183) | PUT /cards/{id}/cover | การ์ด + ไฟล์ | ไม่ | attachments.ts:189 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `cards.bulk` (ops/cards.ts:1071) | POST /boards/{id}/cards/bulk | บอร์ด + การ์ดหลายใบ | ไม่ | cards.ts:932 | 404 เท่ารหัสสุ่ม | ตรง | การ์ดต่างบอร์ดตอบเหมือนไม่มีจริงอยู่แล้ว |
| `cards.bulkArchive` (ops/cards.ts:1090) | POST /boards/{id}/cards/bulk-archive | บอร์ด + การ์ดหลายใบ | ไม่ | cards.ts:932 | 404 เท่ารหัสสุ่ม | ตรง | การ์ดต่างบอร์ดตอบเหมือนไม่มีจริงอยู่แล้ว |
| `cards.watch` (ops/watch.ts:20) | PUT /cards/{id}/watch | การ์ด | ไม่ | watch.ts:49 | 404 เท่ารหัสสุ่ม | ตรง | ติดตามการ์ดลับแล้วโผล่ใน `watching.list` |
| `cards.unwatch` (ops/watch.ts:37) | DELETE /cards/{id}/watch | การ์ด | ไม่ | watch.ts:49 | 404 เท่ารหัสสุ่ม | ตรง | ติดตามการ์ดลับแล้วโผล่ใน `watching.list` |
| `cards.links.list` (ops/links.ts:22) | GET /cards/{id}/links | การ์ด | ไม่ | link-resolvers.ts:908 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `cards.links.add` (ops/links.ts:55) | POST /cards/{id}/links | การ์ด | ไม่ | links.ts:98,181 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `cards.links.remove` (ops/links.ts:84) | DELETE /cards/{id}/links | การ์ด | ไม่ | links.ts:98,181 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `undo` (ops/cards.ts:965) | POST /undo | ใบเลิกทำ | ไม่ | undo-set.ts:69 · my-tasks.ts:340-400 | 409 เท่าใบปลอม | ตรง | ใบที่ได้ก่อนคนออกคีย์ถูกถอดยังย้อนการ์ดในบอร์ดลับได้ |
| `labels.list` (ops/labels.ts:37) | GET /boards/{id}/labels | บอร์ด | ไม่ | ops/labels.ts:50 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `labels.create` (ops/labels.ts:64) | POST /boards/{id}/labels | บอร์ด | ไม่ | ops/labels.ts:77 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `labels.update` (ops/labels.ts:94) | PATCH /labels/{id} | ป้าย | ไม่ | members.ts:194 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `labels.delete` (ops/labels.ts:118) | DELETE /labels/{id} | ป้าย | ไม่ | members.ts:194 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `checklists.create` (ops/checklists.ts:103) | POST /cards/{id}/checklists | การ์ด | ไม่ | checklists.ts:100 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `checklists.update` (ops/checklists.ts:124) | PATCH /checklists/{id} | เช็กลิสต์ | ไม่ | checklists.ts:66 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `checklists.delete` (ops/checklists.ts:140) | DELETE /checklists/{id} | เช็กลิสต์ | ไม่ | checklists.ts:66 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `checklist-items.create` (ops/checklists.ts:173) | POST /checklists/{id}/items | เช็กลิสต์ | ไม่ | checklists.ts:66 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `checklist-items.update` (ops/checklists.ts:202) | PATCH /checklist-items/{id} | ข้อ | ไม่ | checklists.ts:66 | 404 เท่ารหัสสุ่ม | ตรง | ผ่านได้ทางใบสะท้อนในบอร์ดที่เห็น (checklists.ts:69) → คำถาม 5 |
| `checklist-items.delete` (ops/checklists.ts:232) | DELETE /checklist-items/{id} | ข้อ | ไม่ | checklists.ts:66 | 404 เท่ารหัสสุ่ม | ตรง | ผ่านได้ทางใบสะท้อนในบอร์ดที่เห็น (checklists.ts:69) → คำถาม 5 |
| `checklist-items.move` (ops/checklists.ts:260) | POST /checklist-items/{id}/move | ข้อ | ไม่ | checklists.ts:66 | 404 เท่ารหัสสุ่ม | ตรง | ผ่านได้ทางใบสะท้อนในบอร์ดที่เห็น (checklists.ts:69) → คำถาม 5 |
| `comments.list` (ops/comments.ts:53) | GET /cards/{id}/comments | การ์ด | ไม่ | comments.ts:250 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `comments.create` (ops/comments.ts:88) | POST /cards/{id}/comments | การ์ด | ไม่ | comments.ts:142 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `comments.update` (ops/comments.ts:126) | PATCH /comments/{id} | ความเห็น | ไม่ | comments.ts:212 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `comments.delete` (ops/comments.ts:145) | DELETE /comments/{id} | ความเห็น | ไม่ | comments.ts:237 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `attachments.list` (ops/attachments.ts:77) | GET /cards/{id}/attachments | การ์ด | ไม่ | attachments.ts:238 | 404 เท่ารหัสสุ่ม | ตรง | คืนลิงก์ไฟล์ที่เปิดได้โดยไม่ต้องล็อกอิน: ลิงก์ที่ดึงไปแล้วปิดย้อนหลังไม่ได้ |
| `attachments.create` (ops/attachments.ts:121) | POST /cards/{id}/attachments | การ์ด | ไม่ | attachments.ts:114 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `attachments.delete` (ops/attachments.ts:156) | DELETE /attachments/{id} | ไฟล์ | ไม่ | attachments.ts:222 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `fields.list` (ops/fields.ts:29) | GET /boards/{id}/fields | บอร์ด | ไม่ | fields.ts:172 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `fields.create` (ops/fields.ts:53) | POST /boards/{id}/fields | บอร์ด | ไม่ | fields.ts:181 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `fields.update` (ops/fields.ts:85) | PATCH /fields/{id} | ช่องข้อมูล | ไม่ | fields.ts:224 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `fields.delete` (ops/fields.ts:106) | DELETE /fields/{id} | ช่องข้อมูล | ไม่ | fields.ts:266 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `fields.reorder` (ops/fields.ts:124) | PUT /boards/{id}/fields/order | บอร์ด | ไม่ | ops/fields.ts:137 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `templates.cards.list` (ops/templates.ts:31) | GET /boards/{id}/card-templates | บอร์ด | ไม่ | card-templates.ts:79 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `templates.cards.create` (ops/templates.ts:50) | POST /cards/{id}/card-templates | การ์ด | ไม่ | card-templates.ts:107 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `cards.createFromTemplate` (ops/templates.ts:87) | POST /card-templates/{id}/cards | แม่แบบ + คอลัมน์ | ไม่ | card-templates.ts:200 | 404 เท่ารหัสสุ่ม | ตรง + อ้อม |  |
| `templates.cards.update` (ops/templates.ts:126) | PATCH /card-templates/{id} | แม่แบบ | ไม่ | card-templates.ts:313 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `templates.cards.delete` (ops/templates.ts:143) | DELETE /card-templates/{id} | แม่แบบ | ไม่ | card-templates.ts:346 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `templates.cards.reorder` (ops/templates.ts:160) | PUT /boards/{id}/card-templates/order | บอร์ด | ไม่ | ops/templates.ts:173 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `views.list` (ops/views.ts:29) | GET /boards/{id}/views | บอร์ด | ไม่ | views.ts:133 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `views.create` (ops/views.ts:54) | POST /boards/{id}/views | บอร์ด | ไม่ | views.ts:206 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `views.update` (ops/views.ts:102) | PATCH /views/{id} | มุมมอง | ไม่ | views.ts:184 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `views.delete` (ops/views.ts:77) | DELETE /views/{id} | มุมมอง | ไม่ | views.ts:184 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `views.reorder` (ops/views.ts:121) | PUT /boards/{id}/views/order | บอร์ด + มุมมอง | ไม่ | views.ts:133 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `automation.rules.list` (ops/automation.ts:63) | GET /boards/{id}/automation/rules | บอร์ด | ไม่ | automation.ts:651 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `automation.rules.create` (ops/automation.ts:82) | POST /boards/{id}/automation/rules | บอร์ด + ปลายทางของกฎ | ไม่ | automation.ts:293,376 | 404 เท่ารหัสสุ่ม | ตรง + อ้อม | กฎ "สร้างการ์ด" ชี้บอร์ดลับได้ ตรวจแค่ว่ามีจริง (automation.ts:376) — **ด่านรวมไม่ครอบ** |
| `automation.rules.dryRun` (ops/automation.ts:126) | POST /boards/{id}/automation/rules/dry-run | บอร์ด + ปลายทางของกฎ | ไม่ | automation.ts:1695 | 404 เท่ารหัสสุ่ม | ตรง + อ้อม | เหมือนแถวบน |
| `automation.rules.update` (ops/automation.ts:154) | PATCH /automation/rules/{id} | กฎ + ปลายทาง | ไม่ | automation.ts:603 | 404 เท่ารหัสสุ่ม | ตรง + อ้อม | เหมือนแถวบน |
| `automation.rules.toggle` (ops/automation.ts:102) | PUT /automation/rules/{id}/toggle | กฎ | ไม่ | automation.ts:634 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `automation.rules.delete` (ops/automation.ts:184) | DELETE /automation/rules/{id} | กฎ | ไม่ | automation.ts:641 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `automation.runs.list` (ops/automation.ts:200) | GET /boards/{id}/automation/runs | บอร์ด | บางส่วน: ช่องที่ข้าม (ops/automation.ts:218) | automation.ts:709 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `automation.buttons.run` (ops/automation.ts:276) | POST /automation/buttons/{id}/run | กฎ + การ์ด | บางส่วน: skipped (ops/automation.ts:297) | automation.ts:2199 | 404 เท่ารหัสสุ่ม | ตรง |  |
| `inbox.move` (ops/inbox.ts:76) | POST /inbox/{id}/move | กล่อง + บอร์ด + คอลัมน์ | ไม่ | inbox.ts:221 | 404 เท่ารหัสสุ่ม | ตรง + อ้อม | คอลัมน์ของบอร์ดลับได้ "ไม่พบบอร์ดนี้" ต่างจาก "ไม่พบคอลัมน์นี้" แม้มองไม่เห็นแล้ว — **ด่านรวมไม่ครอบ** |
| `boards.list` (ops/boards.ts:120) | GET /boards | — | ไม่ | service.ts:224 | ไม่มีแถว จำนวน และผลรวมจากบอร์ดลับ | รวม |  |
| `boards.archivedList` (ops/boards.ts:438) | GET /boards/archived | — | ไม่ | archive.ts:109 | ไม่มีแถว จำนวน และผลรวมจากบอร์ดลับ | รวม |  |
| `search` (ops/misc.ts:37) | GET /search | ตัวกรองบอร์ด | ไม่ | search.ts:137 | ไม่มีแถว จำนวน และผลรวมจากบอร์ดลับ | รวม | `total` `nextCursor` |
| `my-tasks` (ops/misc.ts:77) | GET /my-tasks | คน | ไม่ | my-tasks.ts:76 | ไม่มีแถว จำนวน และผลรวมจากบอร์ดลับ | รวม | คีย์ผู้ดูแลส่ง userId ของคนอื่นได้ · `doneThisWeek` · ขั้นตอน (checklists.ts:344) |
| `watching.list` (ops/watch.ts:116) | GET /watching | — | ไม่ | watch.ts:384 | ไม่มีแถว จำนวน และผลรวมจากบอร์ดลับ | รวม |  |
| `overview` (ops/overview.ts:25) | GET /overview | ตัวกรองบอร์ด/คอลัมน์ | ไม่ | overview.ts:145,334 | ไม่มีแถว จำนวน และผลรวมจากบอร์ดลับ | รวม | `totals` `filterOptions` |
| `calendar` (ops/overview.ts:83) | GET /calendar | ตัวกรองบอร์ด | ไม่ | system-calendar.ts:59 | ไม่มีแถว จำนวน และผลรวมจากบอร์ดลับ | รวม |  |
| `reports.overdue` (ops/reports.ts:19) | GET /reports/overdue | ตัวกรองบอร์ด | ไม่ | reports.ts:120 | ไม่มีแถว จำนวน และผลรวมจากบอร์ดลับ | รวม | ภาระงานต่อคน ค่าเฉลี่ย = ผลรวมล้วน ไม่มีชื่อบอร์ดให้สังเกต |
| `reports.workload` (ops/reports.ts:36) | GET /reports/workload | ตัวกรองบอร์ด | ไม่ | reports.ts:120 | ไม่มีแถว จำนวน และผลรวมจากบอร์ดลับ | รวม | ภาระงานต่อคน ค่าเฉลี่ย = ผลรวมล้วน ไม่มีชื่อบอร์ดให้สังเกต |
| `reports.throughput` (ops/reports.ts:60) | GET /reports/throughput | ตัวกรองบอร์ด | ไม่ | reports.ts:120 | ไม่มีแถว จำนวน และผลรวมจากบอร์ดลับ | รวม | ภาระงานต่อคน ค่าเฉลี่ย = ผลรวมล้วน ไม่มีชื่อบอร์ดให้สังเกต |
| `reports.aging` (ops/reports.ts:81) | GET /reports/aging | ตัวกรองบอร์ด | ไม่ | reports.ts:120 | ไม่มีแถว จำนวน และผลรวมจากบอร์ดลับ | รวม | ภาระงานต่อคน ค่าเฉลี่ย = ผลรวมล้วน ไม่มีชื่อบอร์ดให้สังเกต |
| `reports.export.csv` (ops/reports.ts:97) | GET /reports/export | ตัวกรองบอร์ด | ไม่ | reports.ts:120 | ไม่มีแถว จำนวน และผลรวมจากบอร์ดลับ | รวม | ภาระงานต่อคน ค่าเฉลี่ย = ผลรวมล้วน ไม่มีชื่อบอร์ดให้สังเกต |
| `settings.integrations.get` (ops/settings.ts:86) | GET /settings/integrations | — | ไม่ | ops/settings.ts:67 · integrations.ts:309 | บอร์ดลับ = null + ชื่อสวิตช์ใน hiddenTargets (กติกาของคน) | รวม |  |
| `settings.integrations.set` (ops/settings.ts:124) | PATCH /settings/integrations | บอร์ด + คอลัมน์ | ไม่ | ops/settings.ts:168 · integrations.ts:213 | 404 "ไม่พบบอร์ดปลายทาง" | ตรง | ตั้งบอร์ดลับเป็นปลายทางของแชท/ฟอร์ม/ใบลาได้ |
| `ping` (ops/core.ts:10) | GET /ping | — | ไม่เกี่ยวกับบอร์ดใด | — | คงเดิม | — | คืน `boardRole` ของคีย์ — คำอธิบายต้องเปลี่ยนเป็น "ในบอร์ดที่คนออกคีย์เห็น" |
| `units.list` (ops/boards.ts:339) | GET /units | — | ไม่เกี่ยวกับบอร์ดใด | — | คงเดิม | — | ชื่อสาขา |
| `templates.list` (ops/misc.ts:142) | GET /templates | — | ไม่เกี่ยวกับบอร์ดใด | — | คงเดิม | — | แม่แบบของทั้งร้าน รวมที่เคยบันทึกจากบอร์ดลับ (ตั้งใจให้ทั้งร้านเห็น) |
| `inbox.list` (ops/inbox.ts:27) | GET /inbox | — | ไม่เกี่ยวกับบอร์ดใด | — | คงเดิม | — | กล่องของคนออกคีย์เอง |
| `inbox.quickAdd` (ops/inbox.ts:50) | POST /inbox | — | ไม่เกี่ยวกับบอร์ดใด | — | คงเดิม | — | เหมือนกัน |
| `inbox.dismiss` (ops/inbox.ts:101) | POST /inbox/{id}/dismiss | — | ไม่เกี่ยวกับบอร์ดใด | — | คงเดิม | — | เหมือนกัน |
| `inbox.reopen` (ops/inbox.ts:121) | POST /inbox/{id}/reopen | — | ไม่เกี่ยวกับบอร์ดใด | — | คงเดิม | — | เหมือนกัน |
| `views.system.list` (ops/views.ts:147) | GET /views | — | ไม่เกี่ยวกับบอร์ดใด | — | คงเดิม | — | ตัวกรองที่เก็บอาจมีรหัสบอร์ด ไม่มีชื่อ |
| `views.system.create` (ops/views.ts:162) | POST /views | — | ไม่เกี่ยวกับบอร์ดใด | — | คงเดิม | — | เหมือนกัน |
| `settings.notify.get` (ops/settings.ts:23) | GET /settings/notifications | — | ไม่เกี่ยวกับบอร์ดใด | — | คงเดิม | — | คนเท่านั้น คีย์ได้ 403 |
| `settings.notify.set` (ops/settings.ts:38) | PATCH /settings/notifications | — | ไม่เกี่ยวกับบอร์ดใด | — | คงเดิม | — | เหมือนกัน |
| `settings.apiKeys.list` (ops/settings.ts:186) | GET /settings/api-keys | — | ไม่เกี่ยวกับบอร์ดใด | — | คงเดิม | — | เหมือนกัน |
| `settings.apiKeys.create` (ops/settings.ts:201) | POST /settings/api-keys | — | ไม่เกี่ยวกับบอร์ดใด | — | คงเดิม | — | เหมือนกัน |
| `settings.apiKeys.revoke` (ops/settings.ts:227) | DELETE /settings/api-keys/{id} | — | ไม่เกี่ยวกับบอร์ดใด | — | คงเดิม | — | เหมือนกัน |

## ตารางที่ 2 — ทางที่ไม่ผ่านทะเบียน
| ทาง | วันนี้ | ควรเป็น | เขต |
|---|---|---|---|
| เครื่องมือ MCP อ่าน (`/api/v1/mcp` · `/api/v1/ai/tools/{name}`) | ผู้เรียกไม่มีคนออกคีย์ติดมา: `AiApiKeyActor` ไม่มีช่อง (`ai/actor.ts:27`) → `assistantActor` (`ai/kanban-ops.ts:71`) เห็นทุกบอร์ด | คนออกคีย์เดียวกับ REST · ถ้าแก้แค่โมดูลบอร์ดงาน เครื่องมือจะเหลือเฉพาะบอร์ดทั้งร้าน (ปลอดภัย แต่ Q หาย) | **ฐาน** |
| เครื่องมือ MCP เขียน | ยังไม่เขียน แต่สร้างข้อเสนอให้คนกด และคืน**ชื่อการ์ด/บอร์ดลับ**ในสรุป (`boardsSeenBy(null)` = ทุกบอร์ด `ai/kanban-adapter.ts:24`) · เจ้าของกดยืนยันแล้วทำจริงด้วยสิทธิ์เจ้าของ | "ไม่พบ" เหมือนรหัสปลอม ไม่สร้างข้อเสนอ | **ฐาน** |
| `kanban_my_tasks` | ค้นฐานเองไม่ผ่านคำสั่ง (`ai/tools-kanban.ts:139`) | กรองด้วยคนออกคีย์ | **ฐาน** |
| การเชื่อม AI แบบ OAuth · ผู้ช่วยในแอป | เป็นตัวคน กรองแล้ว | คงเดิม | — |
| กฎอัตโนมัติที่ตั้งด้วยคีย์ | ทำงานในนามระบบ ไม่ถามว่าใครตั้ง ไม่เก็บว่าใครตั้ง (`AutomationRule` ไม่มีช่อง) · เว็บฮุคของกฎส่งรหัสการ์ด/บอร์ด | คำถาม 4 | บอร์ดงาน |
| เว็บฮุคของร้าน (หน้าตั้งค่า › เว็บฮุค) | ทุกเหตุการณ์ `kanban.card.*` ของทุกบอร์ด **มีชื่อการ์ด** (`outbox-consumers.ts:443`) · คนตั้งต้องมีสิทธิ์เว็บฮุค ไม่เกี่ยวกับคีย์บอร์ดงาน | คำถาม 4 | ฐาน |
| ส่งคำขอเดิมซ้ำด้วยรหัสกันซ้ำเดิม | ได้คำตอบเก่าภายใน 24 ชม. แม้คนออกคีย์ถูกถอดแล้ว (`lib/api/idempotency.ts:266`) — เฉพาะคำสั่งเขียนที่คีย์นั้นเคยทำสำเร็จเอง | ยอมรับได้ (ข้อมูลที่เคยได้ไปแล้ว) | ฐาน |
| ไฟล์แนบ | ลิงก์เปิดได้โดยไม่ต้องล็อกอิน | ปิดทางได้ลิงก์ใหม่ · ลิงก์เก่าที่ดึงไปแล้วอยู่นอกใบนี้ | — |
| เวลาตอบ | บอร์ดลับอ่านฐานมากกว่ารหัสปลอมหนึ่งถึงสองเที่ยว (~10 ms ตาม K4b F8) | คำถาม 7 | บอร์ดงาน |
| ช่องสัญญาณสด · ปฏิทินเลขา | คิดด้วยตัวตนคน (`realtime/kanban-token` · `calendar/agenda.ts:400`) | คงเดิม | — |
| คีย์ของระบบอื่น: CRM เลือกบอร์ด/เปิดการ์ด (`crm/activities.ts:1199,1228`) · สมาชิก ประวัติลูกค้า (`member/history.ts:468`) | คีย์ชุดผู้ดูแลถูกแปลงเป็น "ผู้จัดการทุกสาขา" (`crm/api/actor.ts:34` · `member/api/actor.ts:67`) ⇒ เห็น**บอร์ดลับทุกใบที่ผูกสาขา** ชื่อการ์ดที่ผูกลูกค้าด้วย ไม่ว่าคนออกคีย์เห็นหรือไม่ · บอร์ดลับที่ไม่ผูกสาขา = เฉพาะที่คนออกคีย์เป็นสมาชิก (อ่านจากโค้ด ไม่ได้รัน) | คำถาม 8 | ฐาน |
| คีย์ของระบบอื่น: งานบุคคล `GET /settings/lifecycle/boards` (`hr/lifecycle.ts:784`) | คืน**ชื่อบอร์ดทุกใบ**รวมบอร์ดลับ | คำถาม 8 | ฐาน |
| คีย์ของระบบอื่น: สมาชิก รายการรีวิว (`member/reviews.ts:880`) · CRM ตั้งกฎเปิดการ์ด (`crm/automation.ts:321`) | ชื่อบอร์ดของการ์ดรีวิว · ตรวจแค่ว่าบอร์ดมีจริง ไม่ดูว่าเห็นไหม | คำถาม 8 | ฐาน |

## ข้อสอบ — `scripts/qc-kanban-native-k4c.mts` (218 ข้อ)
P = บอร์ดลับที่ X ไม่อยู่ · Q = บอร์ดลับที่ X เป็นผู้ดูแล · R = บอร์ดทั้งร้าน · ร้านชั่วคราวสร้างเองลบเอง ไม่แตะร้าน seed
0 ความครบ (คำสั่งใหม่ที่ยังไม่จัดกลุ่ม = แดง) · 1 รายการรวมก่อน/หลังมี P เท่ากันทุกไบต์ · 2 ทุกคำสั่งที่ชี้ด้วยรหัส P = รหัสสุ่ม + Q/R ทำได้ + ฐานของ P ไม่เปลี่ยน · 3 ใส่รหัสของ P ในคำสั่งบน Q · 4 คนออกคีย์เปลี่ยนสภาพ · 5 การ์ดสะท้อน · 6 MCP · 7 แอป/เว็บ/งานระบบเท่าเดิม
รหัสลงท้าย `-d` เขียนตามคำแนะนำข้างล่าง ถ้าเจ้าของเลือกอย่างอื่นต้องแก้ข้อสอบ

**ผลก่อนมีโค้ด:** ผ่าน 37 แดง 181 · `/root/native-runs/k4c/red.log` · โหมดลองข้อสอบ `/root/native-runs/k4c/person.log`
- แดง: หัวข้อ 1 ทั้งหมดยกเว้นตัวคุม (24) · หัวข้อ 2 ทุกคำสั่งยกเว้นสมาชิก 5 (104) + `2.ฐาน` `2.ชุดสิทธิ์` · หัวข้อ 3: สร้าง ย้าย ย้ายบอร์ด สะท้อน ย้ายทั้งคอลัมน์ ป้าย ป้าย-ชุด ช่องข้อมูล แม่แบบ-คอลัมน์ กล่อง กล่อง-คอลัมน์ กฎ-สร้างการ์ด กฎ-แก้ กฎ-ทดลอง เชื่อมต่อ ฐาน (16) · หัวข้อ 4: 4.1 4.2 4.undo 4.3-d 4.4-d 4.5-d 4.6-d 4.7 4.8 (9) · หัวข้อ 5: 5.2-d 5.3-d 5.5 5.6-d (4) · หัวข้อ 6 ทุกเครื่องมือที่คีย์เห็นและแตะบอร์ด (21) + เลขการ์ด
- ต้องเขียวทั้งก่อนและหลัง: `2.QR` `4.9` `4.10` `5.1-d` `5.4-d` `6.Q` หัวข้อ 7 ทั้งหมด

**ยังไม่มีข้อสอบ:** เวลาตอบ · คีย์ของระบบอื่น · เว็บฮุคของร้าน · ส่งซ้ำด้วยรหัสกันซ้ำ · เครื่องมือสร้างงานจากแชท (ต้องมีห้องแชท) · บทบาทของคนออกคีย์ต่ำกว่าคีย์ (คำถาม 3)

## ให้เจ้าของตัดสิน
**กระทบสิ่งที่ร้านหรือโปรแกรมที่เชื่อมไว้เห็น**
1. **คนที่ออกคีย์ลาออก หรือถูกลดสิทธิ์จนใช้บอร์ดงานไม่ได้** — ก) คีย์นั้นไม่เห็นบอร์ดใดเลยทันที ข) ยังเห็นบอร์ดที่เปิดให้ทั้งร้าน · แนะนำ **ก** (เหมือนสิทธิ์ของคนนั้น และตรงกับที่ใช้กับรายชื่อสมาชิกแล้ว) ข้อเสียคือโปรแกรมที่ร้านต่อไว้จะหยุดทำงานวันที่คนนั้นออก ร้านต้องออกคีย์ใหม่
2. **คีย์เก่าที่ระบบไม่รู้ว่าใครออก** — ก) ใช้ได้เฉพาะบอร์ดที่เปิดให้ทั้งร้าน ทั้งดูและแก้ และสร้างบอร์ดได้เฉพาะแบบเปิดทั้งร้าน ข) ดูได้อย่างเดียว ค) เลิกใช้ ให้ออกใหม่ · แนะนำ **ก** · ควรให้ฐานนับก่อนว่าร้านจริงมีคีย์แบบนี้กี่ใบ
3. **คนออกคีย์เป็นแค่ "ผู้ดู" ในบอร์ดลับ แต่ออกคีย์ชุดผู้ดูแล** — ก) ในบอร์ดลับ คีย์ทำได้ไม่เกินที่คนนั้นทำได้เอง ส่วนบอร์ดทั้งร้านทำได้ตามชุดสิทธิ์ของคีย์เหมือนเดิม ข) เห็นบอร์ดแล้วทำได้เต็มตามชุดสิทธิ์ของคีย์ ค) ไม่เกินที่คนทำได้ทุกบอร์ด · แนะนำ **ก**: แบบ ข ผู้ดูใช้คีย์ตั้งตัวเองเป็นผู้ดูแลบอร์ดลับได้ · แบบ ค โปรแกรมที่แก้การ์ดในบอร์ดทั้งร้านอยู่ตอนนี้จะหยุดถ้าคนออกคีย์ไม่ได้เป็นผู้แก้ไขของบอร์ดนั้น
4. **กฎอัตโนมัติและเว็บฮุค** — กฎทำงานในนามของระบบ ไม่ใช่ของคนตั้ง · ก) ตรวจตอนตั้งกฎเท่านั้น: ตั้งกฎให้ไปสร้างการ์ดในบอร์ดที่คนออกคีย์ไม่เห็นไม่ได้ ส่วนกฎที่ตั้งไว้แล้วทำงานต่อแม้คนตั้งออกไป ข) ตรวจทุกครั้งที่กฎทำงาน กฎของคนที่ออกไปแล้วหยุด · แนะนำ **ก** (ข ต้องเพิ่มช่องในฐานข้อมูลและกฎของร้านจะหยุดเงียบ ๆ) · เว็บฮุคของทั้งร้านส่งชื่อการ์ดทุกบอร์ดรวมบอร์ดลับอยู่แล้ว: แนะนำ**คงไว้**และเขียนบอกในหน้าตั้งค่า เพราะผู้ที่ตั้งได้คือคนที่ร้านให้สิทธิ์เว็บฮุค
5. **การ์ดสะท้อน** (การ์ดจากบอร์ดลับที่มีคนในนั้นตั้งใจสะท้อนมาไว้ในบอร์ดที่เราเห็น) — ก) อ่านและแก้เนื้อหาการ์ดนั้นได้เหมือนในแอป แต่ไม่บอกชื่อบอร์ดต้นทาง ข) ซ่อนการ์ดสะท้อนจากคีย์ไปเลย ค) บอกชื่อบอร์ดต้นทางด้วยเหมือนที่แอปเป็นวันนี้ · แนะนำ **ก** · ฝั่งแอป/เว็บวันนี้บอกชื่อบอร์ดต้นทางแก่คนที่ไม่ได้อยู่ในนั้น ใบนี้ไม่แตะ ต้องการปิดด้วยไหมเป็นอีกใบ
6. **เปลี่ยนเมื่อไร** — ก) มีผลทันทีที่ขึ้นระบบ ข) แจ้งร้านล่วงหน้าก่อน · แนะนำ **ก** ถ้านับแล้วร้านจริงมีคีย์บอร์ดงานน้อย · ข้อความในหน้าออกคีย์และหน้าคู่มือนักพัฒนาบนเว็บเขียนว่า "ทุกบอร์ด รวมบอร์ดลับ" ต้องแก้พร้อมกัน (แก้เฉพาะข้อความ)

**ไม่กระทบสิ่งที่ร้านเห็น**
7. **เวลาตอบต่างกันราวหนึ่งในร้อยวินาที** ระหว่างบอร์ดลับกับรหัสที่ไม่มีจริง — ก) ยอมรับ ข) ทำให้เท่ากัน ทุกคำขอช้าลงเล็กน้อย · แนะนำ **ก**: ต้องรู้รหัส 25 ตัวของบอร์ดนั้นอยู่ก่อนจึงจะลองได้
8. **คีย์ของระบบอื่น** (งานบุคคล สมาชิก CRM) ยังเห็นชื่อบอร์ดลับ (บางตัวเห็นชื่อการ์ดด้วย) หรือชี้กฎไปบอร์ดลับได้ — มติเดิมพูดถึง "คีย์" โดยไม่แยกระบบ · ก) ให้ฐานทำต่อเป็นอีกใบ ข) รวมในใบนี้ · แนะนำ **ก**

## ขนาดระยะ B
**เขตบอร์ดงาน (แก้เอง) ~14 ไฟล์ ~150–200 บรรทัด:** `types.ts` `access.ts` `members.ts` `mirror.ts` `api/actor.ts` `api/op.ts` `api/guards.ts` (แกน) · `inbox.ts` `labels.ts` `fields.ts` `automation.ts` `cards.ts` `api/ops/cards.ts` `api/ops/boards.ts` (12 ข้อที่ด่านรวมไม่ครอบ + สร้างบอร์ดด้วยคีย์ไม่มีคนออก) · เอกสาร `scripts/gen-kanban-api-docs.mts` `api/openapi.ts` `api/ops/core.ts` แล้วสร้าง `docs/api/KANBAN-API.md` ใหม่
**ต้องขอฐาน:** `lib/ai/actor.ts` (ช่องคนออกคีย์) · `lib/mcp/server.ts` `lib/mcp/tools.ts` `lib/mcp/feedback.ts` `app/api/v1/ai/tools/[name]/route.ts` (ส่งค่าเข้าไป) · `lib/ai/kanban-ops.ts` `kanban-adapter.ts` `tools-kanban.ts` (ใช้ค่า) · `lib/api-keys/scopes.ts` (คำอธิบายชุดสิทธิ์ "every board") · สกิล `shark-kanban-api` · ข้อความหน้าเว็บ `ApiKeysPanel.tsx` `developers/kanban/page.tsx`
🔴 สองส่วนต้องขึ้นพร้อมกัน: ขึ้นเฉพาะส่วนแรก เครื่องมือ MCP อ่านจะเหลือแค่บอร์ดทั้งร้าน แต่ส่วนที่ค้นฐานเอง (ชื่อในข้อเสนอ · `kanban_my_tasks`) ยังรั่ว
**ข้อสอบเดิมที่ตรึง D18 ต้องแก้ตามมติ:** k4b (4.1 4.2 6.2 7.1 8.2 หัวข้อ 9 และ 12 — คีย์ของคนนอกจะได้ 404 แทนคำตอบที่ปิดบางช่อง) · k1.15 k2a k2b (ฐานรันในด่าน) · ต้องไล่เพิ่ม k3b k3f k3i k3k k3l k3m k3t qc-app-gateway qc-kanban-webhook-mask qc-mcp-read-guard (ใช้คีย์และบอร์ดลับ ยังไม่ได้ดูรายข้อ)
**ความเสี่ยงต่อคนในแอป/เว็บ: ต่ำ** ถ้าด่านทำงานเฉพาะเมื่อมี `issuer` (คนและงานระบบไม่มี) · ข้อสอบ 7.1–7.5 คุม · ที่ต้องระวัง: งานของระบบที่ใช้ `apiRole: "ADMIN"` สามที่ · ทุกคำขอของคีย์อ่านฐานเพิ่มหนึ่งเที่ยว · `boards.update` เขียนแล้วอ่านบอร์ดซ้ำ (ถ้าคนออกคีย์ไม่ใช่สมาชิกแล้วสั่งปิดบอร์ดทั้งร้านเป็นบอร์ดลับ จะเขียนสำเร็จแต่ตอบ 404)
**ความเสี่ยงต่อร้าน:** โปรแกรมที่ต่อไว้ด้วยคีย์ของพนักงานจะเห็นบอร์ดน้อยลงทันที
