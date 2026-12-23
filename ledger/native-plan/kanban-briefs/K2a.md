# K2a — คำสั่งของการ์ด/บอร์ด/กฎ (ชุดแรก)
อ่าน `K2-COMMON.md` ก่อน · ข้อสอบ `scripts/qc-native-kanban-k2a.mts` · บันทึก `K2a-notes.md`

| # | op ที่เสนอ | แถว | server action ต้นทาง | บทบาท/สิทธิ์ (ต้องเท่าเว็บ — ตรวจจากโค้ดจริง) | ชั้นที่เสนอ | ข้อเฉพาะ (S5) |
|---|---|---|---|---|---|---|
| 1 | `automation.buttons.run` | A016 A047 | `runButtonAction` (automation-actions.ts) | ตามเว็บ | 3 (กฎอาจเปิดคำขออนุมัติ/ยิงเว็บฮุค) | กฎที่ปิดอยู่/ไม่ใช่ชนิดปุ่ม ⇒ ปฏิเสธ · ปุ่มของบอร์ดอื่น ⇒ 404 |
| 2 | `automation.rules.update` | A136 | `updateRuleAction` | ตามเว็บ (OWNER/`kanban.automation.manage` + ADMIN บอร์ด) | 4 (สิทธิ์ · ข้อมูลออกนอกระบบ) | ผู้มีคีย์แต่ไม่ใช่ ADMIN บอร์ดนั้น ⇒ ปฏิเสธ |
| 3 | `automation.rules.delete` (danger) | A139 | `deleteRuleAction` | เหมือน 2 | 4 | ลบแล้ว list ไม่เห็น · ลบซ้ำ = 404 |
| 4 | `automation.runs.list` | A134 (บันทึกการทำงาน) | ตัวอ่านที่หน้า automation ใช้ | เหมือนหน้าเว็บ | 1 | แบ่งหน้า · ไม่เห็นของบอร์ดที่ไม่ใช่ ADMIN |
| 5 | `boards.watch` `boards.unwatch` | A017 | `watchAction`/`unwatchAction` (targetType BOARD) | VIEWER | 2 | ซ้ำ = เงียบ |
| 6 | `columns.watch` `columns.unwatch` | A030 | เหมือน 5 (COLUMN) | VIEWER | 2 | คอลัมน์ของบอร์ดที่มองไม่เห็น ⇒ 404 |
| 7 | `watching.list` | A128 | ส่วน "ที่ฉันติดตาม" ของ `myTasksOverview` | ชั้น 1 | 1 | คืนเฉพาะของผู้เรียก · ไม่คืนการ์ดบนบอร์ดที่หมดสิทธิ์เห็นแล้ว |
| 8 | `boards.saveAsTemplate` | A019 | `saveBoardAsTemplateAction` | ADMIN | 2 | — |
| 9 | `cards.createFromTemplate` | A024 | `createCardFromTemplateAction` | EDITOR | 2 | เทมเพลตของบอร์ดอื่น ⇒ 404 · เคารพเพดาน WIP เท่าเว็บ |
| 10 | `templates.cards.update` | A112 A113 | `updateCardTemplateAction` | ADMIN | 2 | — |
| 11 | `templates.cards.delete` | A114 | `deleteCardTemplateAction` | ADMIN | 2 (ถ้าย้อนไม่ได้ให้เสนอ 4) | — |
| 12 | `templates.cards.reorder` | A115 | `reorderCardTemplatesAction` | ADMIN | 2 | รายการ id ไม่ครบ/มีของบอร์ดอื่น ⇒ ปฏิเสธทั้งคำสั่ง |
| 13 | `undo` | A033 A126 | `undoAction` (+ token จาก complete/archive) | เจ้าของ token | 2 | token หมดอายุ/ของคนอื่น/ใช้ซ้ำ ⇒ ปฏิเสธ · ตรวจว่า op `cards.complete` `cards.archive` คืน token ให้ผู้เรียก REST หรือไม่ — ถ้าไม่คืน ให้เสนอวิธีแบบเพิ่มอย่างเดียว (ช่องใหม่ในผลลัพธ์) และรายงานก่อนทำ |
| 14 | `cards.bulk` | A083–A087 | `bulkUpdateAction` | EDITOR | 2 (archive ในชุด = ตามชั้นของ `cards.archive`) | เพดานจำนวนใบเท่าเว็บ · การ์ดข้ามบอร์ด/ข้ามร้านปน ⇒ ปฏิเสธทั้งคำสั่ง ไม่ทำบางส่วน (หรือเท่าที่เว็บทำ — รายงานพฤติกรรมจริง) |
| 15 | `inbox.dismiss` | A132 | `dismissInboxAction` | เจ้าของรายการ | 2 | ของคนอื่น ⇒ 404 |
| 16 | `fields.reorder` | A111 | `reorderFieldsAction` | ADMIN | 2 | เหมือน 12 |
| 17 | `views.update` `views.reorder` | A116 A117 | `updateViewAction` `reorderViewsAction` | เจ้าของมุมมอง / ADMIN สำหรับมุมมองทั้งทีม (เท่าเว็บ) | 2 | มุมมองส่วนตัวของคนอื่น ⇒ 404 |
