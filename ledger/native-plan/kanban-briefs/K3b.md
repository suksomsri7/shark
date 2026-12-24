# ใบงาน K3b — คำสั่งที่จอแอป 3 จอและ AI ภายนอกขอ (24 ธ.ค. 2569)

ที่มา: K4-notes · K5a-notes · K5b-notes · K5a-review (มติผู้คุม) · กติกา: K2-COMMON · ข้อสอบ `scripts/qc-kanban-native-k3b.mts`

## op ใหม่ 6 (ทุกตัวชั้น 2 · คู่ย้อนกลับ)
| op | เส้น | คืน | สิทธิ์ | เครื่องมือที่เตรียม |
|---|---|---|---|---|
| `cards.assignees.add` | POST `/cards/{id}/assignees` `{userId}` | `{ok, cardId, assigneeUserIds, changed}` | `kanban.card.update` + ผู้แก้ | `kanban_add_assignee` |
| `cards.assignees.remove` | DELETE `/cards/{id}/assignees/{userId}` | เหมือนบน | เหมือนบน | `kanban_remove_assignee` |
| `cards.labels.add` | POST `/cards/{id}/labels` `{labelId}` | `{ok, cardId, labelIds, changed}` | คน `kanban.label.manage` · คีย์ `kanban.card.update` + ผู้แก้ | `kanban_add_label` |
| `cards.labels.remove` | DELETE `/cards/{id}/labels/{labelId}` | เหมือนบน | เหมือนบน | `kanban_remove_label` |
| `cards.reopen` | POST `/cards/{id}/reopen` | `{ok, cardId, columnId, columnName, completedAt: null, changed}` | `kanban.card.move` + ผู้แก้ | `kanban_reopen_card` |
| `inbox.reopen` | POST `/inbox/{id}/reopen` | `{ok, itemId, status: "OPEN", item}` | เท่า `inbox.dismiss` (เจ้าของรายการ) | `kanban_inbox_reopen` |

## ช่องที่เพิ่มใน op เดิม (เพิ่มอย่างเดียว)
`viewerCan` = ผลจริงของสองชั้น (สิทธิ์ของผู้เรียก ∩ บทบาทบอร์ด) · `null` = ไม่รู้ว่าใครเรียก (เครื่องมือผ่านคีย์ API)
| op | ช่องใหม่ |
|---|---|
| `my-tasks` | การ์ดทุกแถวใน `groups.*` และ `watching`: `viewerCan {complete, update}` · ระดับบน `truncated` (งานค้างเกิน 300) · งานเสร็จไม่กินโควตา 300 |
| `cards.detail` | `role` · `viewerCan {update, move, complete, archive, restore, comment, assign, label}` · `isMirror` · `sourceArchived` · `columns[{id,name,isDoneColumn}]` · `labelItems[{id,name,color}]` · `checklists[].id` `.items[].id` · `comments[].id/authorUserId/editedAt/byRule` · `commentCount` · `attachments[]` · การ์ดสะท้อน: คน/ป้ายของต้นฉบับ |
| `cards.get` | `role` · `viewerCan` |
| `boards.get` | `viewerCan {moveCard, createCard}` |
| `boards.list` | `unitName` · `openCount` · `overdueCount` · `viewerCan {createCard}` |
| `cards.update` | input `descriptionFormat: "auto" \| "text"` |
| `automation.rules.create` | ตัด `tenantId`/`systemId` |

## แก้พฤติกรรม
- ขั้นตอนงานของการ์ดสะท้อน: อยู่ใน `src/lib/modules/kanban/checklists.ts` (ในเขต) ⇒ แก้ให้คนที่แก้ใบสะท้อนได้ แก้ขั้นตอนได้
- ชื่อคนที่ยังไม่ตั้งชื่อ: ไม่แสดงอีเมล/เบอร์ ทั้งโมดูล
