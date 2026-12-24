# K3d — บันทึกส่งงาน (24 ธ.ค. 2569)
ใบงาน: `K3d.md` · ข้อสอบ `scripts/qc-kanban-native-k3d.mts` · 🔴 ไม่ได้ลองบนเว็บ แอป หรือ MCP จริง · ไม่ได้แตะ production

## รายข้อ
| ข้อ | ผล |
|---|---|
| 1 ย้ายข้ามบอร์ด | ทำแล้ว `cards.moveToBoard` · 🔴 **หน้าเดิมไม่มีการย้ายข้ามบอร์ด** จึงไม่มีตรรกะเดิมให้ใช้ กติกาอยู่ใน `K3d.md` ให้ผู้คุมตรวจ |
| 2 `boards.get` | ทำแล้ว |
| 3 สร้างบอร์ด | ยืนยันแล้วว่าจริง (แดงก่อนแก้) · แก้ที่ `createBoard` ทุกทาง |
| 4 สาขา | ทำแล้ว `units.list` — ของกลางไม่มีตัวที่คนมีแค่สิทธิ์บอร์ดงานเรียกได้ |
| 5 `search` | ทำแล้ว |
| 6 N1 N2 N4 | ทำแล้ว |
| 7 N3 | คำสั่งค้นอยู่ข้างล่าง |
| 8 `boards.restore` | ไม่เปิด · เสนอเกณฑ์ข้างล่าง |
| 9 กู้พร้อมกัน | ยืนยัน (แดงก่อนแก้) แล้วแก้ทั้งการ์ดและคอลัมน์ · หน้าเดิมเรียก service ตัวเดียวกัน จึงเป็นบั๊กเดียวกันและได้การแก้ด้วย |
| 10 คอลัมน์เสร็จของบอร์ดเปล่า | หน้าเดิมก็ไม่ตั้ง (`createBoard` ตัวเดียวกัน) ⇒ คงไว้ · ตั้งด้วย `columns.update` PATCH `/columns/{id}` `{isDoneColumn: true}` (ผู้ดูแลบอร์ด + `kanban.column.create`) · สิทธิ์ = `boards.get.viewerCan.configureColumn` |

## สิ่งที่จอแอปต้องรู้
- `POST /cards/{id}/move-to-board` `{boardId, columnId?, beforeCardId?, afterCardId?}` → `{ok, cardId, boardId, boardName, columnId, cardNo, position, placedAt, completedAt, from:{boardId, columnId, cardNo}, createdLabels:[{id,name}], droppedLabels:[ชื่อ], hiddenFields:[ชื่อ], undoToken}` · ย้อนกลับ: `POST /undo {token}` (`kind: "card.moveToBoard"`)
- ปุ่ม: `cards.detail.viewerCan.moveToBoard` · ปลายทางที่เลือกได้: `boards.list[].viewerCan.createCard` (ตัดบอร์ดปัจจุบันเอง) · คอลัมน์: `boards.get`
- หลังย้าย คนย้ายยังเห็นการ์ดเสมอ แต่**คนของบอร์ดเดิมอาจเปิดไม่ได้** ⇒ ควรบอกก่อนกดเมื่อปลายทาง `visibility` ต่างกัน · `droppedLabels`/`hiddenFields` ไม่ว่าง = ควรบอก
- `boards.get`: `starred` จริงแล้ว (เลิกอ้อม `boards.list` ได้) · `watching: boolean | null` · `viewerCan {moveCard, createCard, restoreCard, createColumn, renameColumn, configureColumn, moveColumn, archiveColumn, restoreColumn, rename, archive}`
- `boards.list`: ระดับบนของซอง (ข้าง `data`) `viewerCan: {createBoard}` · `GET /units` → `[{id, name}]` เรียกได้เฉพาะเมื่อ createBoard = จริง (ไม่งั้น 403)
- `search`: `boardId` · `due=this_week` (แทนสองคำขอ) · `sort=due` · ระดับบน `truncated` · cursor ใช้ข้าม `sort` ไม่ได้ (จะเริ่มหน้าแรก)
- `cards.detail.viewerCan` / `cards.get.viewerCan` มีช่องเพิ่ม 1 ช่อง — แอปที่เทียบทั้งก้อนต้องรับได้

## หน้าเดิมเปลี่ยนอย่างไร
| เรื่อง | ก่อน | หลัง |
|---|---|---|
| สร้างบอร์ดเปล่า (กล่องสร้างบอร์ด · ปุ่มในหน้าภาพรวมระบบ) | ผู้สร้างไม่อยู่ในรายชื่อ: ผู้จัดการ/พนักงานสร้างแล้วเปิดไม่ได้ (404) | ผู้สร้างเป็นผู้ดูแล เห็นชื่อในหน้าสมาชิก (รวมเจ้าของร้าน) เท่าทางแม่แบบ · บอร์ดเก่าไม่ถูกแก้ย้อนหลัง |
| มอบหมายผ่านใบสะท้อน | แจ้งเตือนมีชื่อ+ลิงก์บอร์ดต้นฉบับ | ชื่อ+ลิงก์ใบที่ผู้มอบหมายเปิดอยู่ · ผู้รับที่เห็นแต่ต้นฉบับได้ลิงก์ต้นฉบับ |
| ประวัติการ์ด/บอร์ด | ชื่อคอลัมน์/ป้าย/การ์ดแสดงหมด | ของบอร์ดที่คนอ่านมองไม่เห็นไม่แสดง — เกิดได้เฉพาะการ์ดที่เคยย้ายข้ามบอร์ด · การ์ดที่ไม่เคยย้าย เหมือนเดิม |
| กู้การ์ด/คอลัมน์พร้อมกัน | ตำแหน่งซ้ำ | ไม่ซ้ำ |
| ค้นหาบนเว็บ | — | เหมือนเดิมทุกอย่าง |

## ต้องให้ผู้คุม/เจ้าของตัดสิน
1. กติกาย้ายข้ามบอร์ดในตาราง `K3d.md` (ป้ายที่ไม่มี = สร้างให้ · เลขการ์ดเปลี่ยน · ย้ายใบสะท้อนไม่ได้)
2. ผู้รับผิดชอบที่มองไม่เห็นบอร์ดใหม่ยังติดอยู่บนการ์ด แต่การ์ดหายจาก "งานของฉัน" ของเขา และไม่มีใครบอก (มอบหมายในบอร์ดลับวันนี้ก็เป็นแบบนี้) — จะแจ้งไหม
3. **ใครควรกู้บอร์ดได้ (`boards.restore`)** — หน้าเดิมไม่มีปุ่มกู้ ไม่มีของให้เทียบ · ปุ่มคู่คือ "เก็บบอร์ด" = ผู้ดูแลบอร์ด + `kanban.board.delete` และตัว op ใช้เกณฑ์นี้อยู่แล้ว ⇒ เสนอใช้เกณฑ์เดียวกัน (คนที่เก็บได้กู้ได้) · ต้องมีรายการบอร์ดในคลังด้วย: `includeArchived` ของ `boards.list` ยังปิดในประตูแอป และคืนบอร์ดในคลังทุกใบที่มองเห็น ไม่ใช่แค่ที่กู้ได้

## พบเพิ่ม ไม่ได้แก้ (นอกขอบเขต)
- `cards.create` คิดตำแหน่งนอกธุรกรรม **ไม่ได้ล็อก** (ต่างจากที่ใบสั่งเข้าใจ) — สร้างพร้อมกันในคอลัมน์เดียวได้ตำแหน่งซ้ำแบบเดียวกับข้อ 9 · ผลวัดอยู่ท้ายไฟล์ · จุดอื่นแบบเดียวกันจากการอ่าน: `duplicateCard` `mirrorCard` `createColumn` · ควรเป็นใบแยก
- `boards.create`/`boards.update` ไม่ตรวจว่า `unitId` เป็นสาขาของร้านนี้ (ของเดิม · ค่ามั่วเก็บได้ แต่ชื่อสาขาไม่ออก)
- `kanban_create_board` แบบเก่าใน `src/lib/ai/proposals.ts` (ข้อเสนอชนิด `kanban_create_board` ไม่มีจุด) ไม่ส่งผู้สร้าง ⇒ ยังได้บอร์ดไม่มีผู้ดูแล — ไฟล์ฐาน

## ถึงฐาน
### N3 — นับกฎที่สร้างการ์ดลงบอร์ดในคลัง (อ่านอย่างเดียว)
```sql
SELECT r."tenantId", r."id" AS rule_id, r."name", r."enabled", r."kind",
       a->'params'->>'boardId' AS target_board_id,
       CASE WHEN b."id" IS NULL THEN 'board missing' WHEN b."status" <> 'ACTIVE' THEN 'board archived' ELSE 'column archived or missing' END AS problem,
       (SELECT max(x."createdAt") FROM "AutomationRun" x WHERE x."ruleId" = r."id") AS last_run
FROM "AutomationRule" r
CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(r."actions") = 'array' THEN r."actions" ELSE '[]'::jsonb END) a
LEFT JOIN "KanbanBoard" b ON b."id" = a->'params'->>'boardId' AND b."tenantId" = r."tenantId"
LEFT JOIN "KanbanColumn" c ON c."id" = a->'params'->>'columnId' AND c."boardId" = b."id"
WHERE r."boardId" IS NOT NULL AND a->>'type' = 'create_card'
  AND (b."id" IS NULL OR b."status" <> 'ACTIVE' OR (a->'params'->>'columnId' IS NOT NULL AND (c."id" IS NULL OR c."status" <> 'ACTIVE')))
ORDER BY r."enabled" DESC, last_run DESC NULLS LAST;
```
แถวที่ `enabled = true` = กฎที่จะขึ้น "ล้มเหลว" และขั้นหลังไม่ทำ · บอร์ดเจ้าของกฎในคลัง = กฎไม่ทำงานอยู่แล้ว

### เปิดเครื่องมือ (21 ตัว)
ต่อหนึ่งตัว = เอา `//` หน้าบรรทัด `// tool: …,` ออก + เติมชื่อในสกิลของ `src/lib/ai/skills.ts` ใน commit เดียวกัน แล้วรัน `gen-kanban-api-docs.mts` · ชั้นด้านล่างเป็นข้อเสนอ แถวใน `risk-tiers.ts` ของ B2 ชนะ
เปิดทั้งหมดในคำสั่งเดียว: `sed -i -E 's#^(\s*)// (tool: [A-Z_]+_TOOL,)$#\1\2#' src/lib/modules/kanban/api/ops/*.ts` — คำสั่งนี้เปิดอีก 4 ตัวของ K3b ไปด้วย (`kanban_reopen_card` `kanban_change_assignees` `kanban_change_labels` `kanban_inbox_reopen`)

| op | บรรทัดใน `api/ops/` | ชื่อเครื่องมือ | ชั้น |
|---|---|---|---|
| `labels.list` | `labels.ts` `LABELS_LIST_TOOL` | `kanban_list_labels` | 1 |
| `boards.assignees.list` (K3a) | `boards.ts` `BOARD_ASSIGNEES_TOOL` | `kanban_list_assignees` | 1 |
| `boards.archived` | `boards.ts` `BOARD_ARCHIVED_TOOL` | `kanban_list_archived` | 1 |
| `templates.list` | `misc.ts` `TEMPLATES_LIST_TOOL` | `kanban_list_board_templates` | 1 |
| `units.list` 🆕 | `boards.ts` `UNITS_LIST_TOOL` | `kanban_list_units` | 1 |
| `boards.star` | `boards.ts` `BOARD_STAR_TOOL` | `kanban_star_board` | 2 |
| `boards.watch` / `boards.unwatch` | `watch.ts` `BOARD_WATCH_TOOL` / `BOARD_UNWATCH_TOOL` | `kanban_watch_board` / `kanban_unwatch_board` | 2 |
| `cards.watch` / `cards.unwatch` | `watch.ts` `CARD_WATCH_TOOL` / `CARD_UNWATCH_TOOL` | `kanban_watch_card` / `kanban_unwatch_card` | 2 |
| `boards.update` | `boards.ts` `BOARD_UPDATE_TOOL` | `kanban_update_board` | 2 → 4 (`visibility` `unitId`) |
| `boards.archive` | `boards.ts` `BOARD_ARCHIVE_TOOL` | `kanban_archive_board` | 4 |
| `columns.create` | `columns.ts` `COLUMN_CREATE_TOOL` | `kanban_create_column` | 2 |
| `columns.update` | `columns.ts` `COLUMN_UPDATE_TOOL` | `kanban_update_column` | 2 → 4 (`isDoneColumn`) |
| `columns.move` | `columns.ts` `COLUMN_MOVE_TOOL` | `kanban_move_column` | 2 |
| `columns.archive` | `columns.ts` `COLUMN_ARCHIVE_TOOL` | `kanban_archive_column` | 2 |
| `columns.restore` | `columns.ts` `COLUMN_RESTORE_TOOL` | `kanban_restore_column` | 2 |
| `cards.restore` | `cards.ts` `CARD_RESTORE_TOOL` | `kanban_restore_card` | 2 |
| `cards.duplicate` | `cards.ts` `CARD_DUPLICATE_TOOL` | `kanban_duplicate_card` | 2 |
| `checklist-items.create` | `checklists.ts` `CHECKLIST_ITEM_CREATE_TOOL` | `kanban_add_checklist_item` | 2 |
| `cards.moveToBoard` 🆕 | `cards.ts` `CARD_MOVE_TO_BOARD_TOOL` | `kanban_move_card_to_board` | 4 |

ก่อนเปิด: `units.list` ใช้สิทธิ์ `kanban.board.create` ซึ่ง `ASSISTANT_READ_SCOPES` ไม่มี ⇒ ผู้ช่วยถูกปฏิเสธจนกว่าจะเพิ่ม · ใบยืนยันของ `cards.moveToBoard` แสดงแค่ชื่อการ์ด ไม่บอกบอร์ดปลายทาง (`summarize` อ่าน `toColumnId` อย่างเดียว) — ต้องเพิ่มก่อน ไม่งั้นคนกดไม่รู้ว่าไปไหน

### แถวสำหรับ `api/risk-tiers.ts` ของ B2 (op ใหม่ 2 ตัว — ไม่มีแถว = F13.42 แดงตอนรวม)
```ts
"units.list": read("ชื่อสาขาของร้าน"),
"cards.moveToBoard": { tier: 4, why: "เปลี่ยนว่าใครเห็นการ์ด: คนของบอร์ดปลายทางเห็นเนื้อหา ความเห็น ไฟล์ทั้งหมด · คนของบอร์ดเดิมเสียการ์ด", undo: ["undo", "cards.moveToBoard"] },
```
`undo` ของ B2 ควรนับ `cards.moveToBoard` เป็นคำสั่งที่ย้อนได้ด้วย และ `boards.create` ไม่เปลี่ยน

### อื่น
- ข้อเสนอเดิม "ฐานอย่าเพิ่งสลับ `kanban_my_tasks`" (N1): ฝั่ง op ปิดแล้ว · สลับแล้ว**คีย์จะถูกปฏิเสธทุกครั้ง**จนกว่า `assistantActor` ส่ง `userId` = ผู้ออกคีย์ และ `scopes` = scope จริงของคีย์ ⇒ ได้ผลเท่า REST ทันที ไม่ต้องแก้ op
- ผลของเครื่องมือ `kanban_list_boards` ไม่เปลี่ยนรูป (ช่องระดับบนไม่ส่งทางเครื่องมือ เพราะ `runKanbanTool` จะห่อรายการเป็น `{data, …}`)
- `kanban_search_cards` ที่เปิดอยู่ได้ตัวเลือก `boardId` `sort` `due=this_week` ทันทีที่ขึ้น
- จุดที่อาจชนตอนรวมกับ B2: `activity.ts` `ops/misc.ts` `ops/boards.ts` `my-tasks.ts`

