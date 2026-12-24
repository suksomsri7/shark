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
| จ5 กู้ซ้ำ | แก้แล้ว: การ์ดที่ไม่ได้อยู่ในคลัง = 200 ไม่ขยับ ไม่มีประวัติ (ทั้งกดซ้ำและยิงพร้อมกัน) · หน้าเดิมใช้ service ตัวเดียวกันจึงได้ด้วย |
| 10 คอลัมน์เสร็จของบอร์ดเปล่า | หน้าเดิมก็ไม่ตั้ง (`createBoard` ตัวเดียวกัน) ⇒ คงไว้ · ตั้งด้วย `columns.update` PATCH `/columns/{id}` `{isDoneColumn: true}` (ผู้ดูแลบอร์ด + `kanban.column.create`) · สิทธิ์ = `boards.get.viewerCan.configureColumn` |

## สิ่งที่จอแอปต้องรู้
- `POST /cards/{id}/move-to-board` `{boardId, columnId?, beforeCardId?, afterCardId?}` → `{ok, cardId, boardId, boardName, columnId, cardNo, position, placedAt, completedAt, from:{boardId, columnId, cardNo}, createdLabels:[{id,name}], droppedLabels:[ชื่อ], hiddenFields:[ชื่อ], unseenAssignees:[{userId,name}] \| null, activeMirrors: เลข, undoToken}` · ย้อนกลับ: `POST /undo {token}` (`kind: "card.moveToBoard"`)
- ปุ่ม: `cards.detail.viewerCan.moveToBoard` · ปลายทางที่เลือกได้: `boards.list[].viewerCan.createCard` (ตัดบอร์ดปัจจุบันเอง) · คอลัมน์: `boards.get`
- หลังย้าย คนย้ายยังเห็นการ์ดเสมอ แต่**คนของบอร์ดเดิมอาจเปิดไม่ได้** ⇒ ควรบอกก่อนกดเมื่อปลายทาง `visibility` ต่างกัน · `droppedLabels`/`hiddenFields` ไม่ว่าง = ควรบอก
- 🆕 K3e: ต้องมีสิทธิ์ย้าย + เพิ่ม + **เก็บ**การ์ด (`viewerCan.moveToBoard` รวมให้แล้ว) · `unseenAssignees` ไม่ว่าง = บอกว่า "… มองไม่เห็นงานนี้แล้ว" (`null` = นับไม่ได้) · `activeMirrors` > 0 = คนของบอร์ดที่มีใบสะท้อนยังเห็นต่อ · ย้อนกลับ 409 เมื่อมีคนย้าย/เก็บต่อไปแล้ว · 403 เมื่อสิทธิ์ถูกถอน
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
| เจ้าของร้านสร้างบอร์ดเปล่า (ผลข้างเคียง ยังไม่แก้ ผู้คุมจะถามเจ้าของ) | ไม่ได้ใบ "เลยกำหนด" ของบอร์ดนั้น (D20 เว้นเจ้าของที่เป็นผู้ดูแลโดยนัย) | ได้วันละใบต่อการ์ดที่เลยกำหนด เพราะเป็นผู้ดูแลที่ระบุชื่อ — ทางแม่แบบเป็นแบบนี้อยู่ก่อน |
| บันทึกการทำงานของกฎ · ชื่อการ์ดแม่ของงานประจำ · ตัวอย่างในข้อเสนอกฎ (K3e) | ชื่อการ์ดเสมอ | ไม่มีชื่อเมื่อการ์ดอยู่บอร์ดที่ผู้อ่านมองไม่เห็น (เกิดเฉพาะการ์ดที่ย้ายข้ามบอร์ด) · ข้อความ "การ์ดที่ถูกลบไปแล้ว" ในข้อเสนอกฎ → "การ์ดที่เปิดดูไม่ได้แล้ว" |
| เตือนใกล้/เลยกำหนด (K3e) | ผู้รับผิดชอบทุกคน | การ์ดที่ย้ายมาจากบอร์ดอื่น: เฉพาะคนที่เปิดได้ · การ์ดอื่นเหมือนเดิม |
| ค้นหาบนเว็บ | — | เหมือนเดิมทุกอย่าง |

## ต้องให้ผู้คุม/เจ้าของตัดสิน
1. กติกาย้ายข้ามบอร์ดในตาราง `K3d.md` (ป้ายที่ไม่มี = สร้างให้ · เลขการ์ดเปลี่ยน · ย้ายใบสะท้อนไม่ได้)
2. ✅ ตัดสินแล้ว (K3e): ผู้รับผิดชอบที่มองไม่เห็นบอร์ดใหม่ — คงไว้ บอกคนย้าย หยุดเตือนที่ลิงก์ตาย
3. **ใครควรกู้บอร์ดได้ (`boards.restore`)** — หน้าเดิมไม่มีปุ่มกู้ ไม่มีของให้เทียบ · ปุ่มคู่คือ "เก็บบอร์ด" = ผู้ดูแลบอร์ด + `kanban.board.delete` และตัว op ใช้เกณฑ์นี้อยู่แล้ว ⇒ เสนอใช้เกณฑ์เดียวกัน (คนที่เก็บได้กู้ได้) · ต้องมีรายการบอร์ดในคลังด้วย: `includeArchived` ของ `boards.list` ยังปิดในประตูแอป และคืนบอร์ดในคลังทุกใบที่มองเห็น ไม่ใช่แค่ที่กู้ได้

## พบเพิ่ม ไม่ได้แก้ (นอกขอบเขต)
- `cards.create` คิดตำแหน่งนอกธุรกรรม **ไม่ได้ล็อก** (ต่างจากที่ใบสั่งเข้าใจ) — สร้างพร้อมกันในคอลัมน์เดียวได้ตำแหน่งซ้ำแบบเดียวกับข้อ 9 และ**เกิดง่ายกว่า**: วัดบนฐาน QC สร้าง 10 ใบพร้อมกัน ได้ตำแหน่งต่างกันแค่ 1 ค่า · จุดอื่นแบบเดียวกันจากการอ่าน: `duplicateCard` `mirrorCard` `createColumn` · ควรเป็นใบแยก
- `unitId` ของร้านอื่น: ปิดแล้วที่ op `boards.create`/`boards.update` (422 · K3e) · กล่องสร้างบอร์ดบนเว็บส่งตรงเข้า service ยังไม่ตรวจ (ไม่ข้ามร้าน แค่ค่าไม่มีความหมาย)
- m7 (`K3d-review.md`): `mirrorCard` ไม่ล็อก ⇒ สะท้อนพร้อมย้าย หรือกู้ใบสะท้อนเก่าหลังต้นฉบับย้ายเข้ามา อาจได้ต้นฉบับกับใบสะท้อนบนบอร์ดเดียวกัน (เห็นซ้ำ ไม่เสียข้อมูล) — รวมกับใบตำแหน่งซ้ำ
- m1: `cards.get` ของใบสะท้อนยังให้ชื่อบอร์ดต้นฉบับ (L1 เดิม รอเจ้าของตัดสิน)
- m4 ส่วนที่เหลือ: token ของ "ทำเสร็จ"/"เก็บเข้าคลัง" ยังไม่ตรวจสิทธิ์รายข้อของคนซ้ำ (เท่าปุ่มเว็บ)
- `data.mirrorId`/`mirrorBoardId` ในประวัติการ์ด (รหัสอย่างเดียว ของเดิม)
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
// undo: token ชนิด card.moveToBoard = ชั้น 4 — ต้องอ่าน KanbanUndoToken.kind ก่อน (byState) เพราะตัวคำขอมีแค่ token
```
`undo` ของ B2 ต้องนับ `cards.moveToBoard` เป็นคำสั่งที่ย้อนได้ด้วย และ `boards.create` ไม่เปลี่ยน

### อื่น
- ข้อเสนอเดิม "ฐานอย่าเพิ่งสลับ `kanban_my_tasks`" (N1): ฝั่ง op ปิดแล้ว · สลับแล้ว**คีย์จะถูกปฏิเสธทุกครั้ง**จนกว่า `assistantActor` ส่ง `userId` = ผู้ออกคีย์ และ `scopes` = scope จริงของคีย์ ⇒ ได้ผลเท่า REST ทันที ไม่ต้องแก้ op
- ผลของเครื่องมือ `kanban_list_boards` ไม่เปลี่ยนรูป (ช่องระดับบนไม่ส่งทางเครื่องมือ เพราะ `runKanbanTool` จะห่อรายการเป็น `{data, …}`)
- `kanban_search_cards` ที่เปิดอยู่ได้ตัวเลือก `boardId` `sort` `due=this_week` ทันทีที่ขึ้น
- จุดที่อาจชนตอนรวมกับ B2: `activity.ts` `ops/misc.ts` `ops/boards.ts` `my-tasks.ts`

## ผลข้อสอบ (รันจริงบนฐาน QC · โค้ด `e25b0897f` ยกเว้นที่บอก)
- k3d: ก่อนแก้ 13/74 → หลังแก้ 74/74 · ข้อ จ5 ก่อนแก้ 74/76 (11.5 11.6 แดง) → **76/76**
- k3c 37/37 · k3b 77/77 · k3a 34/34 · k2a 119/119 · k2b 64/64 · k2c 77/77 · ประตูแอป 78/78 · k1.15 30/30 · k1.6 20/20 · k1.13 16/16 · k1.14 15/15
- ชุดเดิมที่ `6891c0e7d` (ก่อนข้อ จ5 ไม่ได้รันซ้ำ): k1.2 25/25 · k1.3 29/29 · k1.4 30/30 · k1.7 21/21 · k1.8 18/18 · k1.10 16/16 · k1.12 18/18 · wave5b 24/24 · ai-kanban-board 3/3 · crm-c1.6 79/79 · k2.1 21/22 k2.6 16/17 k2.7 30/31 k2.8 16/17 k2.9 25/26 k2.11 29/30 k2.12 12/13 k3.1 19/20 k3.7 13/14 k3.8 10/11 (ล้มชุดละ 1 ข้อคือ "ไม่มีภาพหน้าจอ")
- k1.11 20/21: ล้ม S3.3 "งานเลยกำหนดของ kitti = 0" ได้ 4 — ผลเทียบกับโค้ดก่อนใบนี้: ล้มข้อเดียวกันค่าเดียวกันบน `e640e2cbf` = ของเดิม (ข้อมูลตรึงวัน 30 ก.ย. เวลาจริงเลยไปแล้ว)
- typecheck 0 error · fitness ผ่าน (hook ตอน commit)
- แก้ข้อสอบเดิม: k3b 1.8 (คีย์ถามงานคนอื่น = ปฏิเสธ) 5.1 5.4 (มีช่องเพิ่มใน viewerCan)

### K3e — แก้ตามผลตรวจความปลอดภัย (`fe3f92f06`)
- ข้อสอบ k3d หัวข้อ 12: โค้ดก่อนแก้ 74/90 → หลังแก้ **90/90** · 2.1 และ 4.6 ปรับตามกติกาใหม่
- รันบน `fe3f92f06`: k3c 37/37 · k3b 77/77 · k3a 34/34 · k2a 119/119 · k2b 64/64 · k2c 77/77 · ประตูแอป 78/78 · k1.15 30/30 · k1.6 20/20 · k1.10 16/16 · k1.12 18/18 · k1.13 16/16 · k1.14 15/15 · ล้มเฉพาะ "ไม่มีภาพหน้าจอ": k2.7 30/31 k2.9 25/26 k2.11 29/30 k3.6 9/10 k3.7 13/14 · typecheck 0 error · fitness ผ่าน
- ตัวกวาดเตือนกำหนดส่งรับ `cardIds` เพิ่ม (cron ไม่ส่ง) เพื่อให้ข้อสอบไม่กวาดทุกร้านในฐานร่วม
