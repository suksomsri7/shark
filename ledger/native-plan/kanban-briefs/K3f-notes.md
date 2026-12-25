# K3f — บันทึกส่งงาน (25 ธ.ค. 2569)
ใบงาน: `K3f.md` · 🔴 ไม่ได้ลองบนเว็บ แอป หรือ MCP จริง · ไม่ได้แตะ production · ไม่มี migration

## สิ่งที่จอแอปใช้
- `POST /boards/{id}/cards/bulk` `{cardIds, toColumnId?, addAssigneeUserIds?, removeAssigneeUserIds?, addLabelIds?, removeLabelIds?, dueAt?, skipProblems?}` → `{ok, updated, undoToken, skipped:[{id, reason}]}` · `POST /boards/{id}/cards/bulk-archive` `{cardIds, skipProblems?, confirm, reason}` → รูปเดียวกัน
  - **ส่ง `skipProblems: true` เสมอจากแถบเลือกหลายใบ** · ไม่ส่ง = ใบเดียวมีปัญหาแล้วทั้งคำสั่งถูกปฏิเสธ (404/409) · เกิน 200 = 422
  - `undoToken: null` = ไม่มีอะไรเปลี่ยน (หรือคีย์ไม่มีเจ้าของ) · ไม่ต้องโชว์ปุ่มเลิกทำ
- `POST /undo {token}` ของชุด → `{ok, kind: "cards.bulk" \| "cards.bulkArchive", restored: จำนวน, skipped:[{id, reason}]}` (**ไม่มี `cardId`**) · `restored` = 0 ก็เป็น 200 ⇒ ดู `skipped` · ของใบเดียวยังเป็น `{ok, kind, cardId}` และ 409 เมื่อย้อนไม่ได้ · token อยู่ 5 นาที ใช้ครั้งเดียว
- `POST /cards/{id}/move` คืน `undoToken` เพิ่ม (null เมื่อไม่ได้เปลี่ยนคอลัมน์) — ใช้แทนการลากกลับเองเพื่อคืนวันที่เสร็จเดิม
- `boards.get`: `viewerCan.bulkUpdate` `viewerCan.bulkArchive` · การ์ดทุกใบ `isMirror` (ใบสะท้อน: คน/ป้าย/วันในแถวนี้ว่างเพราะอยู่ที่ต้นฉบับ) · ปุ่ม "ย้าย" ในแถบหลายใบของคนที่ใช้คีย์ต้องมี `viewerCan.moveCard` ด้วย (คนในแอปไม่ต้อง — เท่าหน้าเดิม)
- `boards.summary`: `openCount` `unassignedOpenCount` `columns[].openCount` `throughput: [{weekStart, created, completed}]`
- `overview`: `filteredTotals {open, overdue, dueToday, dueWeek}` · `totals` ยังไม่ขึ้นกับตัวกรอง

- ถ้าร้านมีกฎอัตโนมัติที่เปลี่ยนช่องเดียวกันหลังทำทั้งชุด (เช่น ย้ายเข้าคอลัมน์แล้วเพิ่มคน ในชุดที่แก้คนด้วย) ใบนั้นนับเป็น "ถูกแก้ต่อ" และย้อนไม่ได้

## นิยามตัวเลข
- **ค้าง (open)** = อยู่บนบอร์ด (ไม่อยู่ในคลัง) + ไม่มีวันที่เสร็จ + ไม่ใช่ใบสะท้อน — นิยามเดียวกับ `boards.list` / `overview` / `my-tasks`
- **`unassignedOpenCount`** = ค้างที่ไม่มีทั้งคนหลักและแถวผู้รับผิดชอบ = ตัวกรอง `assignee=none`
- ช่องเดิม (`cardCount` `doneCount` `unassignedCount` `columns[].cardCount`) **ไม่เปลี่ยน**: นับทุกใบบนบอร์ด รวมที่เสร็จและใบสะท้อน ⇒ ป้าย "ยังไม่มีคน" บนจอให้ใช้ช่องใหม่
- **`throughput`** = 8 สัปดาห์ จันทร์–อาทิตย์เวลาไทย สัปดาห์นี้อยู่ท้าย · นับตามวันที่สร้าง/วันที่เสร็จ รวมใบในคลัง ไม่นับใบสะท้อน (หน้าสรุปบนเว็บนับใบสะท้อนด้วย คงเดิม ⇒ บอร์ดที่มีใบสะท้อนตัวเลขสองที่ต่างกันได้) · งานที่เปิดกลับมาทำใหม่ไม่ถูกนับว่าเสร็จ
- เขตเวลา: ทั้งโมดูลใช้เวลาไทยตายตัว ไม่มีเขตเวลาต่อร้านให้ใช้

## หน้าเดิม / ผู้เรียกเดิมเปลี่ยนอะไร
| เรื่อง | ผล |
|---|---|
| ปุ่มหลายใบบนเว็บ | เหมือนเดิมทุกอย่าง (`bulkUpdate` ไม่ส่งช่องจดร่องรอย = ไม่ออก token) · กฎ เหตุการณ์ แจ้งเตือนต่อใบของแอป = เว็บ (ข้อสอบ 7.1) |
| หน้าสรุปบนเว็บ | ย้ายโค้ดนับรายสัปดาห์ไปตัวร่วม ตัวเลขเท่าเดิม |
| งานประจำที่แม่ถูกย้ายข้ามบอร์ด (r1) | ใบใหม่ไม่แจ้งมอบหมาย/ไม่เตือนวันส่งคนที่เปิดบอร์ดนั้นไม่ได้ · เขา**ยังเป็นผู้รับผิดชอบอยู่** · งานที่ไม่เคยย้ายแจ้งเท่าเดิม |
| `unseenAssignees` (r3) | รวมคนของข้อย่อยที่ยังไม่ติ๊ก (ติ๊กแล้วไม่นับ) |
| `cards.move` / `cards.bulk*` / `boards.get` / `boards.summary` / `overview` | มีช่องเพิ่ม ไม่มีช่องหาย — ผู้เรียกที่ตรวจรูปแบบเป๊ะต้องรับช่องใหม่ได้ · ผลของเครื่องมือที่เปิดแล้ว `kanban_move_card` `kanban_get_board` `kanban_board_summary` ได้ช่องเหล่านี้ด้วย |
| ฐานข้อมูล | การย้ายข้ามคอลัมน์ผ่าน REST/แอปเขียน `KanbanUndoToken` เพิ่ม 1 แถว · **ยังไม่มีตัวเก็บกวาดแถวหมดอายุของตารางนี้** (ของเดิมก็ไม่มี แต่ตารางจะโตเร็วขึ้น) |

## เครื่องมือ 12 ตัว
เปิดหนึ่งตัว = เอา `//` หน้าบรรทัด `// tool: …,` ออก + เติมชื่อใน `src/lib/ai/skills.ts` commit เดียวกัน + รัน `gen-kanban-api-docs.mts`
เปิดเฉพาะ 12 ตัวนี้: `sed -i -E 's#^(\s*)// (tool: (CARDS_BULK|CARDS_BULK_ARCHIVE|UNDO|OVERVIEW|SYSTEM_VIEWS_LIST|SYSTEM_VIEW_SAVE|VIEW_DELETE|CHECKLIST_ITEM_UPDATE|CHECKLIST_ITEM_DELETE|INBOX_LIST|INBOX_MOVE|INBOX_DISMISS)_TOOL,)$#\1\2#' src/lib/modules/kanban/api/ops/*.ts`

| op | เครื่องมือ | ชั้น | แถว `skills.ts` (สกิลบอร์ดงาน) |
|---|---|---|---|
| `cards.bulk` | `kanban_bulk_update_cards` | 2 → 3 (มีการ์ดแจ้งซ่อมหอเข้าคอลัมน์เสร็จ) | `"kanban_bulk_update_cards",` |
| `cards.bulkArchive` | `kanban_bulk_archive_cards` | 4 | `"kanban_bulk_archive_cards",` |
| `undo` | `kanban_undo` | 2 → 4 ตาม kind ข้างล่าง | `"kanban_undo",` |
| `overview` | `kanban_overview` | 1 | `"kanban_overview",` |
| `views.system.list` | `kanban_list_overview_views` | 1 | `"kanban_list_overview_views",` |
| `views.system.create` | `kanban_save_overview_view` | 2 (`scope: BOARD` = ทั้งทีมเห็น เจ้าของร้านเท่านั้น · ลบได้) | `"kanban_save_overview_view",` |
| `views.delete` | `kanban_delete_view` | 4 | `"kanban_delete_view",` |
| `checklist-items.update` | `kanban_update_checklist_item` | 2 (แก้ข้อความ = ข้อเสนอจนมี ก6) | `"kanban_update_checklist_item",` |
| `checklist-items.delete` | `kanban_delete_checklist_item` | 4 | `"kanban_delete_checklist_item",` |
| `inbox.list` | `kanban_list_inbox` | 1 | `"kanban_list_inbox",` |
| `inbox.move` | `kanban_inbox_to_board` | 2 | `"kanban_inbox_to_board",` |
| `inbox.dismiss` | `kanban_inbox_dismiss` | 2 (มี `inbox.reopen`) | `"kanban_inbox_dismiss",` |

`KanbanUndoToken.kind` → ชั้นของ `kanban_undo`: `card.complete` `card.archive` `card.move` = 2 · `card.moveToBoard` `cards.bulk` `cards.bulkArchive` = 4 · ชนิดที่ไม่รู้จัก/หา token ไม่เจอ = 4
ทบทวนกับ CONTRACT ข้อ 3 แล้วไม่ต่างจากที่ผู้คุมให้ · ไม่มีตัวไหนคืนลิงก์ไฟล์ (`inbox.list` มีแค่ `fileIds`) · ภาพรวมไม่มีบอร์ดที่ผู้เรียกมองไม่เห็น (ข้อสอบ 10.4)

## 🔴 เวลาของชุดใหญ่
วัดบนเครื่องทดสอบ (ฐาน QC ห่าง 10 ms ต่อคำสั่ง): **ทำ 200 ใบ ≈ 70 วินาที** (ก่อนแก้ก็เท่านี้ — ขาไปทำทีละใบเพื่อให้กฎ/แจ้งเตือนเท่าหน้าเดิม) · ย้อน 200 ใบ ≈ 3 วินาที · production ฐานอยู่ใกล้กว่าจึงน่าจะเร็วกว่ามาก แต่**ไม่ได้วัด** · เส้นทาง `/api/v1/kanban` และ `/api/mobile/v1` ไม่ได้ตั้ง `maxDuration` · ถ้าเซิร์ฟเวอร์ถูกตัดกลางชุด ใบที่ทำไปแล้วค้างโดยไม่มี token (เน็ตฝั่งแอปหลุดอย่างเดียวไม่เป็นไร: ยิงซ้ำด้วย Idempotency-Key เดิมได้ token เดิม) ⇒ แอปควรรอคำตอบนานพอ และควรลองวัดบนร้านทดสอบก่อนเปิดชุดใหญ่

## คำขอถึงฐาน
0. ตั้ง `maxDuration` ของสองเส้นทางข้างบน (ไฟล์กลาง)
1. ด่านชั้นของ `undo`: อ่าน `KanbanUndoToken` ด้วย `id` + `tenantId` + `systemId` + `userId` ของผู้เรียก แล้วใช้ตารางข้างบน
2. เปิดเครื่องมือพร้อมสกิลตามตาราง
3. ตัวเก็บกวาด `KanbanUndoToken` ที่หมดอายุเกิน 1 วัน ในงานรายวัน (ไฟล์กลาง)
4. ผลข้อเสนอที่ยืนยันแล้วยังไม่คืน `undoToken` ให้ agent (ก6) ⇒ `kanban_undo` ใช้ได้เฉพาะคำสั่งที่ทำทันที

## ผลตรวจ (บน commit `30ed77766` · ฐาน QC)
- `qc-kanban-native-k3f`: ก่อนแก้ 7/53 → หลังแก้ 54/54 · k3d 90/90 (ข้อ 6.3 เพิ่ม 2 ช่องใหม่) · k3c 37/37 · k3b 77/77 · k3a 34/34 · k2a 119/119 · k2b 64/64 · k2c 77/77 · ประตูแอป 78/78 · k1.15 30/30 · typecheck 0 error · fitness 74/74
- ของเดิมที่แตะ: k1.6 20/20 · k1.7 21/21 · k1.12 18/18 · ai-kanban-board 3/3 · ล้มเฉพาะ "ไม่มีภาพหน้าจอ": k2.1 21/22 · k2.8 16/17 · k3.8 10/11
- k2.11 26/30: ภาพหน้าจอ 1 ข้อ + S3.3 S7.1 S7.2 ได้จดหมายเกินเพราะตัวกวาดทั้งฐานเจอผู้ใช้ `sec-k3d-*-f4f97f@qc.invalid` ที่ข้อสอบความปลอดภัยรอบก่อนทิ้งไว้ในฐาน QC (หักออกแล้วจำนวนตรงที่คาดทั้งสามข้อ) · ไม่ได้ลบ
