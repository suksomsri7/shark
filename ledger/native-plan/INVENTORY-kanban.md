# INVENTORY — ระบบ "บอร์ดงาน" (Kanban) สำหรับแผนทำจอ native

สำรวจแบบอ่านอย่างเดียวจาก `/root/projects/shark-native-plan` (main ล่าสุด) · 23 ธ.ค. 2026
ไม่ได้รัน build / typecheck / test · ตัวเลขทุกตัวนับด้วยคำสั่ง (grep/awk/wc) ไม่ได้ประมาณ

ตัวย่อ path ที่ใช้ทั้งไฟล์
- `A:` = `src/lib/modules/kanban/actions.ts`
- `AA:` = `src/lib/modules/kanban/automation-actions.ts`
- `SA:` = `src/lib/modules/kanban/settings-actions.ts`
- `C/` = `src/components/kanban/`
- `P/` = `src/app/app/sys/[id]/kanban/`
- `OPS/` = `src/lib/modules/kanban/api/ops/`

---

> **มติเจ้าของ 23 ธ.ค. 2569:** ตัดปุ่มผู้ช่วย AI ในหลังการ์ด A074–A076 (จอ N11) ออกจากขอบเขต — ไม่ทำใน native · ไม่สร้างคำสั่ง · ถอดออกจากเว็บ (รอเจ้าของสั่ง push)
> ⇒ ขอบเขตจริง: การกระทำ 143 · ไม่มี REST op 38 · ไม่มีทาง AI/MCP 91 (3 แถวที่ตัดเคยนับเป็น "บางส่วน") · จอ 26 · ตัวเลขในตารางข้างล่างยังเป็นของก่อนตัด

## 8. ตัวเลขรวม (สรุปไว้บนสุด)

| รายการ | จำนวน | วิธีนับ |
|---|---|---|
| หน้าเว็บ (route) | **12** | `page.tsx` ใต้ `P/` 11 ไฟล์ (10 หน้าจริง + 1 redirect เส้นทางเก่า) + หน้า hub ที่ฝังใน `/app/sys/[id]/page.tsx` · หน้าบอร์ด 1 route มี 5 มุมมอง (`?view=`) + หลังการ์ด (`?card=`) · ตั้งค่าบอร์ด 1 route มี 8 แท็บ |
| การกระทำของผู้ใช้ (แถวในข้อ 2) | **146** | นับแถว `A001`–`A146` ด้วย awk (เขียนข้อมูล 108 · อ่าน/กรอง 34 · นำทางล้วน 4) |
| REST op | **88** | `defineKanbanOp(` ใน `OPS/*.ts` 17 ไฟล์ → read 31 · write 53 · danger 4 (GET 30 · POST 28 · DELETE 13 · PATCH 9 · PUT 8) |
| AI tool | **23** | op ที่มี `tool:` 22 ตัว + 1 ตัวเฉพาะฝั่งผู้ช่วย (`kanban_card_from_chat`) → อ่าน 10 · เขียน 13 (ในนั้น danger 1 = `kanban_archive_card`) |
| การกระทำที่ **ไม่มี REST op** | **41** | แถวที่คอลัมน์ REST ขึ้นต้น "ไม่มี" (เขียน 32 · อ่าน 9) — ในนั้น 5 แถว (A083–A087 ทำหลายใบ) ทำแทนได้ด้วยการยิง op ทีละใบ |
| การกระทำที่ **ไม่มีทาง AI/MCP** | **91** | แถวที่คอลัมน์ AI = "ไม่ได้" (เขียน 76 · อ่าน 15) · อีก 19 แถว = "บางส่วน" · ทำได้เต็ม 32 แถว · ไม่มีแถวใดเป็นแบบ "ผ่านสะพาน REST-op ทั่วไป" เพราะไม่มีสะพานนั้น |

หมายเหตุการนับ: แถวนำทางล้วน 4 แถว (A001 A007 A020 A119) (เปลี่ยนหน้า ไม่อ่าน/เขียนอะไรเพิ่ม) ไม่นับเป็นช่องว่างทั้ง REST และ AI

---

## 1. ผังเมนู / หน้า

เมนูมาจากทะเบียนเดียว `src/lib/modules/kanban/nav.ts:36-50` (ใช้ทั้ง drawer และแถบแท็บ `C/KanbanTabs.tsx`)
สิทธิ์ 2 ชั้น (`src/lib/modules/kanban/access.ts`): ชั้น 1 = เข้าโมดูลได้ (`canReadKanban` :60 — มีคีย์ `kanban.*` ตัวใดตัวหนึ่ง) · ชั้น 2 = บทบาทในบอร์ด ADMIN > EDITOR > VIEWER (`boardRole` :86 — OWNER = ADMIN ทุกบอร์ด · MANAGER ที่คุมสาขา = EDITOR · บอร์ด TENANT = ทุกคน VIEWER) · มองไม่เห็น = 404 ไม่ใช่ 403

| # | เส้นทาง (ต่อจาก `/app/sys/{id}`) | ใช้ทำอะไร | ใครเห็น |
|---|---|---|---|
| P0 | `` (hub) | การ์ดสรุป 2 ใบ ลิงก์ไป "งานของฉัน" / "บอร์ดงาน" (`KanbanHub` ใน `src/lib/modules/kanban/ui.tsx:134`) | ผ่านชั้น 1 |
| P1 | `/kanban/boards` | หน้ารวมบอร์ด: ติดดาว · จัดกลุ่มตามสาขา · บอร์ดกลางองค์กร · แถวเทมเพลต · สร้างบอร์ด | ผ่านชั้น 1 (เห็นเฉพาะบอร์ดที่มองเห็น) |
| P2 | `/kanban/b/{boardId}` | หน้าบอร์ด 5 มุมมอง: บอร์ด (ค่าเริ่ม) · `?view=table` · `calendar` · `timeline` · `summary` + หลังการ์ด `?card=` + ตัวกรองใน URL + `?savedView=` | VIEWER ขึ้นไป (แก้ = EDITOR · ตั้งค่า/เทมเพลต/คอลัมน์เสร็จ = ADMIN) |
| P3 | `/kanban/b/{boardId}/archive` | คลังเก็บ: การ์ด/คอลัมน์ที่เก็บ + ค้นหา + กู้คืน | VIEWER (กู้การ์ด = EDITOR · กู้คอลัมน์ = ADMIN — `P/b/[boardId]/archive/page.tsx:33-34`) |
| P4 | `/kanban/b/{boardId}/settings/{tab}` | ตั้งค่าบอร์ด 8 แท็บ: general · members · labels · fields · card-templates · views · automation · archive | ADMIN ของบอร์ดเท่านั้น (คนอื่น 404 — `P/b/[boardId]/settings/[tab]/page.tsx`) |
| P5 | `/kanban/overview` | ภาพรวมข้ามบอร์ดระดับองค์กร (ตาราง + KPI อ่านอย่างเดียว + มุมมองที่บันทึก) | ผ่านชั้น 1 |
| P6 | `/kanban/my-tasks` (+ `#inbox`) | งานของฉัน (จัดกลุ่มตามกำหนดส่ง) + รายการเช็คลิสต์ของฉัน + ที่ฉันติดตาม + กล่องงานเข้า | ผ่านชั้น 1 |
| P7 | `/kanban/calendar` | ปฏิทินงานรวมทุกบอร์ดที่มองเห็น (อ่านอย่างเดียว) | ผ่านชั้น 1 |
| P8 | `/kanban/automation?board=` | ตัวสร้างกฎอัตโนมัติ + รายการกฎ + บันทึกการทำงาน | OWNER หรือมีคีย์ `kanban.automation.manage` **และ** เป็น ADMIN ของบอร์ดอย่างน้อย 1 ใบ (`P/automation/page.tsx:19,37`) |
| P9 | `/kanban/reports` | รายงาน 5 แท็บ: ค้าง · เลยกำหนด · ภาระงาน · ผลงานรายสัปดาห์ · อายุงาน + ส่งออก CSV | OWNER หรือมีคีย์ `kanban.report.view` (`access.ts:76` — MANAGER ไม่ได้ฟรี) |
| P10 | `/kanban/settings` | ตั้งค่าระดับระบบ: การแจ้งเตือนของฉัน · การเชื่อมต่อ 7 ตัว · คีย์ API | ผ่านชั้น 1 (การเชื่อมต่อ = OWNER/`kanban.automation.manage` · คีย์ API = `kanban.board.member.manage` + สิทธิ์คีย์ของแพลตฟอร์ม — `SA:34-44`) |
| P11 | `/kanban/{boardId}` | redirect เส้นทางเก่า → P2 (ต้องคงไว้ ลิงก์ในแจ้งเตือนเก่าชี้มา) | — |

ของที่อยู่นอกโฟลเดอร์ระบบแต่เป็นของบอร์ดงาน: สวิตช์ "เปิดปุ่มลัดคีย์บอร์ดในบอร์ดงาน" ที่ `/app/settings/preferences` (`C/ShortcutsPreferenceSwitch.tsx`) · เอกสารนักพัฒนา `/developers/kanban`

ของเก่าที่ไม่มี route ชี้แล้ว (ไม่นับเป็นการกระทำ): `KanbanBoardView` / `KanbanBoardsSection` / `KanbanMyTasksSection` ใน `ui.tsx` — ยังอ้าง `createBoardAction` `createColumnAction` `moveCardSidewaysAction` `archiveCardFormAction` `createCardFormAction` `archiveColumnFormAction`

---

## 2. การกระทำของผู้ใช้ทีละหน้า (+ คอลัมน์ความครอบคลุม REST และ AI/MCP)

ความหมายคอลัมน์
- **ข้อมูล**: เขียน = เปลี่ยนข้อมูล · อ่าน = อ่าน/กรอง/ค้น · นำทาง = เปลี่ยนหน้าอย่างเดียว
- **อ่อนไหว**: เงิน / สิทธิ์ / ข้อมูลบุคคล (ชื่อ-อีเมลพนักงาน ชื่อลูกค้า) · "-" = ไม่มี
- **REST**: id ของ op ใน `/api/v1/kanban` หรือ "ไม่มี"
- **AI**: "ได้ (ชื่อ tool)" · "บางส่วน" · "ไม่ได้" — tool เขียนทุกตัว **สร้างข้อเสนอให้คนกดยืนยัน** ไม่ได้ทำทันที (ดูข้อ 4)

### P0 hub + P1 หน้ารวมบอร์ด (`C/BoardsHome.tsx`, `C/CreateBoardModal.tsx`, `C/TemplatePicker.tsx`)

| ID | ป้ายใน UI | เรียก | ข้อมูล | อ่อนไหว | REST | AI |
|---|---|---|---|---|---|---|
| A001 | การ์ด "งานของฉัน" / "บอร์ดงาน" บน hub | ลิงก์ `ui.tsx:142-143` | นำทาง | - | — | — |
| A002 | ดูรายการบอร์ด (ติดดาว / ตามสาขา / บอร์ดกลาง) | `boardsHome` ใน `P/boards/page.tsx:24` | อ่าน | - | `boards.list` | ได้ (`kanban_list_boards`) |
| A003 | ติดดาวบอร์ดนี้ / เอาดาวออก | `starBoardAction` A:239 ← `C/BoardsHome.tsx:160` | เขียน | - | `boards.star` | ไม่ได้ |
| A004 | กรองตามหน่วยธุรกิจ | state ฝั่ง client `C/BoardsHome.tsx:214` | อ่าน | - | `boards.list` (กรองเองฝั่งแอป) | บางส่วน (list แล้วกรองเอง) |
| A005 | + สร้างบอร์ด (ชื่อ · สาขา · การมองเห็น · เทมเพลต) | `createBoardFromTemplateAction` A:1184 ← `C/CreateBoardModal.tsx:67` | เขียน | สิทธิ์ (การมองเห็น PRIVATE/TENANT) | `boards.create` | ได้ (`kanban_create_board`) |
| A006 | ดูเทมเพลตบอร์ด + "ใช้เทมเพลตนี้" | `C/TemplatePicker.tsx:40,80` (ข้อมูลจาก `boardsHome`) | อ่าน | - | `templates.list` | ไม่ได้ (ไม่มี tool ดูรายการเทมเพลต) |
| A007 | ลิงก์ "ภาพรวม" ข้ามบอร์ด | `C/BoardsHome.tsx:200` | นำทาง | - | — | — |

### P2 หน้าบอร์ด — หัวบอร์ด (`C/BoardHeader.tsx`, `C/FilterBar.tsx`, `C/SavedViewsMenu.tsx`, `C/SearchPalette.tsx`)

| ID | ป้ายใน UI | เรียก | ข้อมูล | อ่อนไหว | REST | AI |
|---|---|---|---|---|---|---|
| A008 | แก้ชื่อบอร์ด (คลิกชื่อ · ADMIN) | `renameBoardAction` A:226 ← `C/BoardView.tsx:816` (ซ้ำใน Table:680 Calendar:297 Timeline:326 Summary:196) | เขียน | - | `boards.update` | ไม่ได้ |
| A009 | ติดดาว (ในหัวบอร์ด) | `starBoardAction` A:239 ← `C/BoardView.tsx:804` | เขียน | - | `boards.star` | ไม่ได้ |
| A010 | สลับมุมมอง บอร์ด / ตาราง / ปฏิทิน / ไทม์ไลน์ / สรุป | ลิงก์ `C/BoardHeader.tsx:274` (`?view=`) | อ่าน | - | `boards.get` · `boards.table` · `boards.calendar` · `boards.summary` (ไทม์ไลน์ไม่มี op — ดู A083) | บางส่วน (`kanban_get_board` `kanban_board_summary` `kanban_list_cards`) |
| A011 | ค้นหา (Ctrl/⌘K) ข้ามบอร์ด + คำสั่งกรอง | `searchCardsAction` A:1155 ← `C/SearchPalette.tsx:90` | อ่าน | - | `search` | ได้ (`kanban_search_cards`) |
| A012 | ตัวกรอง: ผู้รับผิดชอบ / ป้ายกำกับ / กำหนดส่ง / สถานะ + "ล้างตัวกรอง" | URL params `C/BoardHeader.tsx:330-358` · `C/FilterBar.tsx:99,110` | อ่าน | - | `cards.list` | ได้ (`kanban_list_cards`) |
| A013 | เมนู "มุมมอง": เปิดมุมมองที่บันทึกไว้ | ลิงก์ `C/SavedViewsMenu.tsx:223` (`?savedView=`) | อ่าน | - | `views.list` | ไม่ได้ |
| A014 | บันทึกมุมมองนี้ (ชื่อ · เฉพาะฉัน/ทั้งทีม) | `saveViewAction` A:1646 ← `C/SavedViewsMenu.tsx:282` | เขียน | สิทธิ์ (ทั้งทีม = ADMIN) | `views.create` | ไม่ได้ |
| A015 | ลบมุมมอง | `deleteViewAction` A:1697 ← `C/SavedViewsMenu.tsx:85` | เขียน | - | `views.delete` | ไม่ได้ |
| A016 | ปุ่มบนบอร์ด (กฎชนิด BOARD_BUTTON) | `runButtonAction` AA:128 ← `C/BoardHeader.tsx:113` | เขียน | เงิน/สิทธิ์ (กฎอาจเปิดคำขออนุมัติ มียอดเงิน) | ไม่มี | ไม่ได้ |
| A017 | ติดตามบอร์ด / เลิกติดตามบอร์ด | `watchAction` A:1576 / `unwatchAction` A:1594 ← `C/BoardHeader.tsx:100-101` | เขียน | - | ไม่มี (`cards.watch` รับเฉพาะการ์ด — `OPS/watch.ts:21`) | ไม่ได้ |
| A018 | ประวัติกิจกรรมของบอร์ด (แผงข้าง + โหลดเพิ่ม) | `listBoardActivityAction` A:1122 ← `C/Timeline.tsx:355` | อ่าน | ข้อมูลบุคคล (ใครทำอะไร) | `boards.activity` | ไม่ได้ |
| A019 | บันทึกเป็นเทมเพลต (ชื่อ · คำอธิบาย · ADMIN) | `saveBoardAsTemplateAction` A:1223 ← `C/BoardHeader.tsx:580` | เขียน | - | ไม่มี | ไม่ได้ |
| A020 | เมนู ⋯: หน้ารวมบอร์ด / คลังเก็บ / ตั้งค่าบอร์ด / ลิงก์ "อัตโนมัติ" | ลิงก์ `C/BoardHeader.tsx:394,460,505,516` | นำทาง | - | — | — |

### P2 หน้าบอร์ด — มุมมองบอร์ด (`C/BoardView.tsx`, `C/Column.tsx`, `C/Card.tsx`, `C/MobileBoard.tsx`)

| ID | ป้ายใน UI | เรียก | ข้อมูล | อ่อนไหว | REST | AI |
|---|---|---|---|---|---|---|
| A021 | ลากการ์ดข้ามคอลัมน์ / จัดลำดับในคอลัมน์ | `moveCardAction` A:443 ← `C/BoardView.tsx:277` (pointer events `C/Column.tsx:115`) | เขียน | - | `cards.move` | ได้ (`kanban_move_card`) |
| A022 | ลากหัวคอลัมน์จัดลำดับคอลัมน์ | `moveColumnAction` A:308 ← `C/BoardView.tsx:376` | เขียน | - | `columns.move` | ไม่ได้ |
| A023 | + เพิ่มการ์ด (ช่องพิมพ์ในคอลัมน์ · FAB บนมือถือ `C/MobileBoard.tsx:269`) | `createCardAction` A:372 ← `C/BoardView.tsx:515` | เขียน | - | `cards.create` | ได้ (`kanban_create_card`) |
| A024 | "จากเทมเพลต ▾" → สร้างการ์ด | `createCardFromTemplateAction` A:1894 ← `C/BoardView.tsx:535` (`C/CardTemplatePicker.tsx`) | เขียน | - | ไม่มี (`cards.create` ไม่รับ templateId — `OPS/cards.ts:107-117`) | ไม่ได้ |
| A025 | เปลี่ยนชื่อคอลัมน์ | `renameColumnAction` A:298 ← `C/BoardView.tsx:552` | เขียน | - | `columns.update` | ไม่ได้ |
| A026 | จำกัดงานพร้อมกัน… (WIP) | `setColumnWipAction` A:327 ← `C/BoardView.tsx:563` | เขียน | - | `columns.update` (wipLimit) | ไม่ได้ |
| A027 | ตั้งเป็นคอลัมน์เสร็จ / เลิกเป็นคอลัมน์เสร็จ (ADMIN) | `setColumnDoneAction` A:342 ← `C/BoardView.tsx:574` | เขียน | - | `columns.update` (isDoneColumn) | ไม่ได้ |
| A028 | ย้ายการ์ดทั้งหมดไป… | `moveAllCardsAction` A:356 ← `C/BoardView.tsx:594` | เขียน | - | `columns.move-all` | ไม่ได้ |
| A029 | เก็บคอลัมน์เข้าคลัง | `archiveColumnAction` A:277 ← `C/BoardView.tsx:605` | เขียน | - | `columns.archive` (danger) | ไม่ได้ |
| A030 | ติดตามคอลัมน์นี้ / เลิกติดตามคอลัมน์นี้ | `watchAction` / `unwatchAction` ← `C/BoardView.tsx:616-617` | เขียน | - | ไม่มี | ไม่ได้ |
| A031 | (มือถือ) ปัดขวา = เสร็จ | `completeCardAction` A:1272 ← `C/BoardView.tsx:173` | เขียน | - | `cards.complete` | ได้ (`kanban_complete_card`) |
| A032 | (มือถือ) ปัดซ้าย = เก็บ | `archiveWithUndoAction` A:1297 ← `C/BoardView.tsx:193` | เขียน | - | `cards.archive` (danger) | ได้ (`kanban_archive_card` ยืนยัน 2 ชั้น) |
| A033 | "เลิกทำ" บน toast (5 วิ · token อยู่ได้ 5 นาที) | `undoAction` A:1316 ← `C/BoardView.tsx:215` | เขียน | - | ไม่มี (ทำกลับเองด้วย `cards.restore` / `cards.move`) | ไม่ได้ |
| A034 | เปิดการ์ด (คลิก/แตะ) → หลังการ์ด | `getCardDetailAction` A:507 ← `C/CardBack.tsx:234` | อ่าน | ข้อมูลบุคคล | `cards.get` / `cards.detail` | ได้ (`kanban_card_detail`) |

ปุ่มที่ยังเป็นโครง (ไม่นับ): "เพิ่มคอลัมน์" = `disabled` ป้าย "เร็ว ๆ นี้" (`C/BoardView.tsx:893-897`) · "เชิญคนเข้าบอร์ด" ไม่มี `onClick` (`C/BoardHeader.tsx:417-435`) · เมนู ⋯ ของหลังการ์ด `disabled` (`C/CardBack.tsx:726`) · ปุ่มลัดคีย์บอร์ด (`C/Shortcuts.tsx`) ไม่เกี่ยวกับ native

### P2 หลังการ์ด (`C/CardBack.tsx` + `Checklist` `Timeline` `Comments` `Attachments` `CardLinks` `CardAi` `CustomFields` `MirrorPicker`)

| ID | ป้ายใน UI | เรียก | ข้อมูล | อ่อนไหว | REST | AI |
|---|---|---|---|---|---|---|
| A035 | แก้ชื่อการ์ด | `updateCardFieldsAction` A:522 ← `C/CardBack.tsx:331` | เขียน | - | `cards.update` | ได้ (`kanban_update_card`) |
| A036 | แก้ "รายละเอียด" (textarea · บันทึกอัตโนมัติ · รองรับ `- รายการ` และ `**ตัวหนา**`) | `updateCardFieldsAction` ← `C/CardBack.tsx:352` | เขียน | - | `cards.update` | ได้ (`kanban_update_card`) |
| A037 | กำหนดส่ง + เตือนล่วงหน้า (ไม่เตือน…1 สัปดาห์ก่อน) | `updateCardFieldsAction` ← `C/CardBack.tsx:380` | เขียน | - | `cards.update` / `cards.setDue` | ได้ (`kanban_set_due` · `kanban_update_card`) |
| A038 | วันเริ่ม | `updateCardFieldsAction` ← `C/CardBack.tsx:380` | เขียน | - | `cards.update` (startAt) | ได้ (`kanban_update_card`) |
| A039 | กำหนดส่งซ้ำ (ไม่ซ้ำ / ทุกวัน / ทุกสัปดาห์ / ทุก 2 สัปดาห์ / ทุกเดือน) | `setCardRecurrenceAction` A:1995 ← `C/CardBack.tsx:569` | เขียน | - | `cards.recurrence.set` | ไม่ได้ |
| A040 | ผู้รับผิดชอบ: เพิ่ม/ถอด | `setCardAssigneesAction` A:643 ← `C/CardBack.tsx:439` | เขียน | ข้อมูลบุคคล | `cards.assignees.set` | ได้ (`kanban_assign_card`) |
| A041 | ป้ายกำกับ: ติด/ปลด | `setCardLabelsAction` A:623 ← `C/CardBack.tsx:405` | เขียน | - | `cards.labels.set` | ได้ (`kanban_set_labels`) |
| A042 | สร้างป้ายใหม่ (ชื่อ + 6 สี) | `createLabelAction` A:716 ← `C/CardBack.tsx:418` | เขียน | - | `labels.create` | ไม่ได้ |
| A043 | ย้ายไปคอลัมน์… + ปุ่ม "ย้าย" | `moveCardAction` (ผ่าน `moveOpenCardToColumn` `C/BoardView.tsx:450`) | เขียน | - | `cards.move` | ได้ (`kanban_move_card`) |
| A044 | ทำสำเนา | `duplicateCardAction` A:560 ← `C/CardBack.tsx:618` | เขียน | - | `cards.duplicate` | ไม่ได้ |
| A045 | สะท้อนการ์ด (Mirror): เลือกบอร์ด + คอลัมน์ปลายทาง | `mirrorCardAction` A:695 ← `C/MirrorPicker.tsx:76` (+ `listMirrorBoardsAction` A:666 · `listMirrorColumnsAction` A:681) | เขียน | - | `cards.mirror` | ไม่ได้ |
| A046 | บันทึกเป็นเทมเพลตการ์ด | `saveCardTemplateAction` A:1872 ← `C/CardBack.tsx:590` | เขียน | - | `templates.cards.create` | ไม่ได้ |
| A047 | ปุ่ม "ทำต่ออัตโนมัติ" บนการ์ด (กฎชนิด CARD_BUTTON) | `runButtonAction` AA:128 ← `C/CardBack.tsx:221` | เขียน | เงิน/สิทธิ์ (ตามที่กฎทำ) | ไม่มี | ไม่ได้ |
| A048 | ติดตาม / เลิกติดตามการ์ด | `watchAction` / `unwatchAction` ← `C/CardBack.tsx:208-209` | เขียน | - | `cards.watch` / `cards.unwatch` | ไม่ได้ |
| A049 | เก็บเข้าคลัง | `archiveCardAction` A:582 ← `C/CardBack.tsx:629` | เขียน | - | `cards.archive` (danger) | ได้ (`kanban_archive_card`) |
| A050 | กู้คืนจากคลัง / "กู้คืน" บนแถบการ์ดในคลัง | `restoreCardAction` A:599 ← `C/CardBack.tsx:640` | เขียน | - | `cards.restore` | ไม่ได้ |
| A051 | กรอกค่าฟิลด์กำหนดเอง (ข้อความ / ตัวเลข / วันที่ / ติ๊ก / ตัวเลือก) | `setCardFieldValueAction` A:1840 ← `C/CustomFields.tsx:38` | เขียน | อาจเป็นเงิน (ฟิลด์ตัวเลขหน่วย "บาท") | `cards.fields.set` | ไม่ได้ |
| A052 | เพิ่มเช็คลิสต์ | `createChecklistAction` A:743 ← `C/CardBack.tsx:464` · `C/Checklist.tsx:71` | เขียน | - | `checklists.create` | ได้ (`kanban_add_checklist`) |
| A053 | แก้ชื่อเช็คลิสต์ | `renameChecklistAction` A:762 ← `C/Checklist.tsx:173` | เขียน | - | `checklists.update` | ไม่ได้ |
| A054 | ลบเช็คลิสต์ | `deleteChecklistAction` A:782 ← `C/Checklist.tsx:183` | เขียน | - | `checklists.delete` | ไม่ได้ |
| A055 | + เพิ่มรายการ | `addChecklistItemAction` A:801 ← `C/Checklist.tsx:209` | เขียน | - | `checklist-items.create` | ไม่ได้ |
| A056 | ติ๊กรายการเสร็จ / ยกเลิกติ๊ก | `toggleChecklistItemAction` A:826 ← `C/Checklist.tsx:195` | เขียน | - | `checklist-items.update` | ไม่ได้ |
| A057 | แก้ข้อความรายการ | `editChecklistItemAction` A:846 ← `C/Checklist.tsx:222` | เขียน | - | `checklist-items.update` | ไม่ได้ |
| A058 | มอบหมายรายการ | `editChecklistItemAction` ← `C/Checklist.tsx:236` | เขียน | ข้อมูลบุคคล | `checklist-items.update` | ไม่ได้ |
| A059 | ตั้งกำหนดวันของรายการ | `editChecklistItemAction` ← `C/Checklist.tsx:249` | เขียน | - | `checklist-items.update` | ไม่ได้ |
| A060 | ลบรายการ | `deleteChecklistItemAction` A:872 ← `C/Checklist.tsx:262` | เขียน | - | `checklist-items.delete` | ไม่ได้ |
| A061 | เลื่อนขึ้น / เลื่อนลง | `moveChecklistItemAction` A:891 ← `C/Checklist.tsx:283-284` | เขียน | - | `checklist-items.move` | ไม่ได้ |
| A062 | ความเห็นและกิจกรรม: ตัวกรอง ทั้งหมด/ความเห็น/กิจกรรม + โหลดเพิ่ม | `listCardTimelineAction` A:1095 ← `C/Timeline.tsx:102,123` | อ่าน | ข้อมูลบุคคล | `comments.list` + `cards.activity` | บางส่วน (`kanban_card_detail` ให้ความเห็นล่าสุด ไม่มีประวัติกิจกรรม) |
| A063 | เขียนความเห็น (+ `@` กล่าวถึงเพื่อนร่วมทีม) | `addCommentAction` A:925 ← `C/Timeline.tsx:145` · รายชื่อ `listMentionTargetsAction` A:984 ← `C/Comments.tsx:35` | เขียน | ข้อมูลบุคคล (แจ้งเตือนถึงคน) | `comments.create` (+ `boards.members.list`) | ได้ (`kanban_add_comment`) |
| A064 | แก้ไขความเห็น | `editCommentAction` A:944 ← `C/Timeline.tsx:169` | เขียน | - | `comments.update` | ไม่ได้ |
| A065 | ลบความเห็น | `deleteCommentAction` A:964 ← `C/Timeline.tsx:186` | เขียน | - | `comments.delete` | ไม่ได้ |
| A066 | แนบไฟล์ (เลือกไฟล์ · ≤ 10MB · ≤ 20 ไฟล์/การ์ด) | `uploadAttachmentAction` A:1018 (FormData) ← `C/Attachments.tsx:48` | เขียน | อาจมีข้อมูลบุคคลในไฟล์ | `attachments.create` (base64 ใน JSON) | ไม่ได้ |
| A067 | ลบไฟล์แนบ | `removeAttachmentAction` A:1046 ← `C/Attachments.tsx:62` | เขียน | - | `attachments.delete` | ไม่ได้ |
| A068 | ตั้งเป็นปก / เอาออกจากปก | `setCoverAction` A:1065 ← `C/Attachments.tsx:79` | เขียน | - | `cards.cover` | ไม่ได้ |
| A069 | เปิด/ดาวน์โหลดไฟล์แนบ | ลิงก์ `C/Attachments.tsx:180` | อ่าน | - | `attachments.list` | ไม่ได้ |
| A070 | เชื่อมข้อมูลเลขา → "ลิงก์ภายนอก" (URL + ป้าย) | `addCardLinkAction` A:2085 ← `C/CardLinks.tsx:215` | เขียน | - | `cards.links.add` | ไม่ได้ |
| A071 | เชื่อมข้อมูลเลขา → "ผู้ติดต่อ" (พิมพ์ชื่อค้น) | `searchPartyForLinkAction` A:2133 ← `C/CardLinks.tsx:231` แล้ว `addCardLinkAction` | เขียน | ข้อมูลบุคคล (ลูกค้า) | `cards.links.add` (ตัวค้นผู้ติดต่อไม่มี op ในบอร์ดงาน) | ไม่ได้ |
| A072 | ถอดการเชื่อม (ยืนยัน "ถอดออก") | `removeCardLinkAction` A:2111 ← `C/CardLinks.tsx:50` | เขียน | - | `cards.links.remove` | ไม่ได้ |
| A073 | "เปิด" วัตถุที่เชื่อม (แชท / CRM / เอกสารบัญชี / URL) | ลิงก์ `C/CardLinks.tsx:132-137` | อ่าน | ข้อมูลบุคคล/เงิน (ปลายทาง) | `cards.links.list` | บางส่วน (`kanban_card_detail` คืนรายการที่เชื่อม) |
| A074 | ผู้ช่วย AI: "สรุปการ์ดนี้" | `summarizeCardAction` A:2227 ← `C/CardAi.tsx:55` | อ่าน | เงิน (ใช้เครดิต AI) | ไม่มี | บางส่วน (ผู้ช่วยอ่าน `kanban_card_detail` แล้วสรุปเองได้) |
| A075 | ผู้ช่วย AI: "แตกเป็นเช็คลิสต์" → รับข้อเสนอ / "ไม่เอา" | `suggestChecklistAction` A:2243 · `acceptChecklistSuggestionAction` A:2258 ← `C/CardAi.tsx:64,73` | เขียน | เงิน (เครดิต AI) | ไม่มี | บางส่วน (`kanban_add_checklist` สร้างเช็คลิสต์ได้) |
| A076 | ผู้ช่วย AI: "ร่างข้อความตอบลูกค้า" | `draftReplyAction` A:2275 ← `C/CardAi.tsx:83` | อ่าน | ข้อมูลบุคคล (ลูกค้า) · เงิน (เครดิต AI) | ไม่มี | บางส่วน (`kanban_card_detail` แล้วร่างเอง) |

### P2 มุมมองตาราง (`C/TableView.tsx`)

| ID | ป้ายใน UI | เรียก | ข้อมูล | อ่อนไหว | REST | AI |
|---|---|---|---|---|---|---|
| A077 | ค้นในบอร์ดนี้ · จัดกลุ่ม · เรียง · ก่อนหน้า/ถัดไป | URL `C/TableView.tsx:148,369` → `listBoardTable` | อ่าน | - | `boards.table` | บางส่วน (`kanban_list_cards` ไม่มีจัดกลุ่ม) |
| A078 | แก้ชื่อการ์ดในแถว | `updateCardFieldsAction` ← `C/TableView.tsx:166` | เขียน | - | `cards.update` | ได้ (`kanban_update_card`) |
| A079 | เปลี่ยนคอลัมน์ในแถว | `moveCardAction` ← `C/TableView.tsx:179` | เขียน | - | `cards.move` | ได้ (`kanban_move_card`) |
| A080 | แก้กำหนดส่งในแถว | `updateCardFieldsAction` ← `C/TableView.tsx:191` | เขียน | - | `cards.update` | ได้ (`kanban_set_due`) |
| A081 | แก้ผู้รับผิดชอบในแถว | `setCardAssigneesAction` ← `C/TableView.tsx:204` | เขียน | ข้อมูลบุคคล | `cards.assignees.set` | ได้ (`kanban_assign_card`) |
| A082 | แก้ป้ายกำกับในแถว | `setCardLabelsAction` ← `C/TableView.tsx:217` | เขียน | - | `cards.labels.set` | ได้ (`kanban_set_labels`) |
| A083 | เลือกหลายใบ → "ย้ายไปคอลัมน์" | `bulkUpdateAction` A:1394 ← `C/TableView.tsx:240` | เขียน | - | ไม่มี (ไม่มี op แบบหลายใบ — ต้องยิง `cards.move` ทีละใบ) | บางส่วน (ทีละใบ) |
| A084 | เลือกหลายใบ → "มอบหมาย" | `bulkUpdateAction` | เขียน | ข้อมูลบุคคล | ไม่มี (ทีละใบ `cards.assignees.set`) | บางส่วน (ทีละใบ) |
| A085 | เลือกหลายใบ → "ติดป้าย" | `bulkUpdateAction` | เขียน | - | ไม่มี (ทีละใบ `cards.labels.set`) | บางส่วน (ทีละใบ) |
| A086 | เลือกหลายใบ → "ตั้งกำหนดส่ง" | `bulkUpdateAction` | เขียน | - | ไม่มี (ทีละใบ `cards.setDue`) | บางส่วน (ทีละใบ) |
| A087 | เลือกหลายใบ → เก็บเข้าคลัง ("ยืนยันเก็บ N การ์ดเข้าคลัง?") | `bulkUpdateAction` (`archive: true`) | เขียน | - | ไม่มี (ทีละใบ `cards.archive`) | บางส่วน (ทีละใบ ยืนยัน 2 ชั้นทุกใบ) |
| A088 | เพิ่มการ์ด (เลือกคอลัมน์) | `createCardAction` ← `C/TableView.tsx:267` | เขียน | - | `cards.create` | ได้ (`kanban_create_card`) |
| A089 | ส่งออก CSV | `exportBoardCsvAction` A:1427 ← `C/TableView.tsx:275` (ดาวน์โหลดผ่าน Blob :284) | อ่าน | ข้อมูลบุคคล (ชื่อผู้รับผิดชอบ) | ไม่มี (`boards.table` คืน JSON) | ไม่ได้ |

### P2 มุมมองปฏิทิน / ไทม์ไลน์ / สรุป (`C/CalendarView.tsx`, `C/TimelineView.tsx`, `C/SummaryView.tsx`)

| ID | ป้ายใน UI | เรียก | ข้อมูล | อ่อนไหว | REST | AI |
|---|---|---|---|---|---|---|
| A090 | ปฏิทิน: สัปดาห์/เดือน · เดือนก่อนหน้า/ถัดไป · วันนี้ | URL `C/CalendarView.tsx:136,327-338` | อ่าน | - | `boards.calendar` | บางส่วน (`kanban_list_cards` กรองช่วงกำหนดส่ง) |
| A091 | ปฏิทิน: "แสดงงานจากระบบอื่นด้วย" (จองทริป · ลา · ประชุม) | URL `ext=1` `C/CalendarView.tsx:555` | อ่าน | ข้อมูลบุคคล (ใบลา) | `boards.calendar` (`includeExternal`) | ไม่ได้ |
| A092 | ปฏิทิน: ลากการ์ด (รวมจากถาด "ยังไม่กำหนดวัน") ไปวางบนวัน = ตั้งกำหนดส่ง | `setCardDueFromCalendarAction` A:1474 ← `C/CalendarView.tsx:181` | เขียน | - | `cards.setDue` | ได้ (`kanban_set_due`) |
| A093 | ไทม์ไลน์: ซูม สัปดาห์/เดือน/ไตรมาส · จัดกลุ่ม คอลัมน์/คน/ป้าย · ช่วงก่อนหน้า/ถัดไป · วันนี้ | URL `C/TimelineView.tsx:157,374-385` → `listBoardTimeline` | อ่าน | - | ไม่มี (ไม่มี op ไทม์ไลน์ — ประกอบเองจาก `cards.list` ได้) | ไม่ได้ |
| A094 | ไทม์ไลน์: ลากแท่งเลื่อนทั้งช่วง | `shiftCardRangeAction` A:1533 ← `C/TimelineView.tsx:215` | เขียน | - | `cards.update` (startAt + dueAt) | ได้ (`kanban_update_card`) |
| A095 | ไทม์ไลน์: ลากขอบแท่ง ปรับวันเริ่ม/กำหนดส่ง | `setCardRangeAction` A:1504 ← `C/TimelineView.tsx:230` | เขียน | - | `cards.update` | ได้ (`kanban_update_card`) |
| A096 | สรุป: KPI 5 ช่อง + กราฟ "ผลงานรายสัปดาห์ (8 สัปดาห์ล่าสุด)" | `boardSummary` ใน `P/b/[boardId]/page.tsx` | อ่าน | - | `boards.summary` (+ `reports.throughput?boardId=` สำหรับกราฟ) | บางส่วน (`kanban_board_summary` ไม่มีกราฟรายสัปดาห์) |

### P3 คลังเก็บ (`C/ArchivePage.tsx`)

| ID | ป้ายใน UI | เรียก | ข้อมูล | อ่อนไหว | REST | AI |
|---|---|---|---|---|---|---|
| A097 | แท็บ การ์ด/คอลัมน์ + "ค้นหาในคลัง" | `listArchivedAction` A:1334 ← `C/ArchivePage.tsx:62` | อ่าน | - | `boards.archived` | ไม่ได้ |
| A098 | กู้คืน (การ์ด · EDITOR) | `restoreCardAction` A:599 ← `C/ArchivePage.tsx:87` | เขียน | - | `cards.restore` | ไม่ได้ |
| A099 | กู้คืน (คอลัมน์ · ADMIN) | `restoreColumnAction` A:1351 ← `C/ArchivePage.tsx:99` | เขียน | - | `columns.restore` | ไม่ได้ |

### P4 ตั้งค่าบอร์ด (ADMIN) (`P/b/[boardId]/settings/[tab]/page.tsx`, `C/settings/*`, `C/BoardEmailIn.tsx`, `C/CardTemplatesSettings.tsx`)

| ID | ป้ายใน UI | เรียก | ข้อมูล | อ่อนไหว | REST | AI |
|---|---|---|---|---|---|---|
| A100 | ทั่วไป: ดูชื่อ/สาขา/การมองเห็น (อ่านอย่างเดียว) | server component ในหน้า | อ่าน | - | `boards.get` | ได้ (`kanban_get_board`) |
| A101 | ทั่วไป: "เปิดที่อยู่อีเมลของบอร์ด" | `ensureEmailKeyAction` A:2176 ← `C/BoardEmailIn.tsx:95` | เขียน | สิทธิ์ (ที่อยู่ลับรับอีเมลเข้าบอร์ด) | ไม่มี | ไม่ได้ |
| A102 | ทั่วไป: "สร้างที่อยู่ใหม่ (ของเก่าใช้ไม่ได้)" | `rotateEmailKeyAction` A:2193 ← `C/BoardEmailIn.tsx:105` | เขียน | สิทธิ์ | ไม่มี | ไม่ได้ |
| A103 | ทั่วไป: คัดลอกที่อยู่อีเมลของบอร์ด | clipboard `C/BoardEmailIn.tsx:71` | อ่าน | - | ไม่มี (ไม่มี op อ่านที่อยู่อีเมล) | ไม่ได้ |
| A104 | สมาชิกและสิทธิ์: ดูรายชื่อ (อ่านอย่างเดียว — เชิญ/เปลี่ยนบทบาท/ถอด = "เร็ว ๆ นี้") | `listMembers` ในหน้า | อ่าน | ข้อมูลบุคคล · สิทธิ์ | `boards.members.list` | ไม่ได้ |
| A105 | ป้ายกำกับ: ดูรายการ + จำนวนการ์ด (อ่านอย่างเดียว — แก้/ลบ = "เร็ว ๆ นี้") | `listLabels` ในหน้า | อ่าน | - | `labels.list` | บางส่วน (`kanban_get_board`) |
| A106 | ฟิลด์กำหนดเอง: สร้าง (ชื่อ · ชนิด · หน่วย · ตัวเลือก) | `createFieldAction` A:1745 ← `C/settings/CustomFieldsSettings.tsx:149` | เขียน | - | `fields.create` | ไม่ได้ |
| A107 | ฟิลด์: แก้ชื่อ | `updateFieldAction` A:1773 ← `:69` | เขียน | - | `fields.update` | ไม่ได้ |
| A108 | ฟิลด์: ติ๊ก "แสดงบนการ์ด" | `updateFieldAction` ← `:81` | เขียน | - | `fields.update` | ไม่ได้ |
| A109 | ฟิลด์: แก้ตัวเลือก | `updateFieldAction` ← `:130` | เขียน | - | `fields.update` | ไม่ได้ |
| A110 | ฟิลด์: ลบ | `deleteFieldAction` A:1800 ← `:93` | เขียน | - | `fields.delete` | ไม่ได้ |
| A111 | ฟิลด์: เลื่อนขึ้น/เลื่อนลง | `reorderFieldsAction` A:1820 ← `:110` | เขียน | - | ไม่มี | ไม่ได้ |
| A112 | เทมเพลตการ์ด: แก้ชื่อเทมเพลต | `updateCardTemplateAction` A:1929 ← `C/CardTemplatesSettings.tsx:34` | เขียน | - | ไม่มี | ไม่ได้ |
| A113 | เทมเพลตการ์ด: แก้ชื่อการ์ด/รายละเอียด | `updateCardTemplateAction` ← `:55` | เขียน | - | ไม่มี | ไม่ได้ |
| A114 | เทมเพลตการ์ด: ลบ | `deleteCardTemplateAction` A:1955 ← `:67` | เขียน | - | ไม่มี | ไม่ได้ |
| A115 | เทมเพลตการ์ด: เลื่อนขึ้น/เลื่อนลง | `reorderCardTemplatesAction` A:1975 ← `:84` | เขียน | - | ไม่มี | ไม่ได้ |
| A116 | มุมมองที่บันทึกไว้: เปลี่ยนชื่อ | `updateViewAction` A:1674 ← `C/settings/SavedViewsSettings.tsx:40` | เขียน | - | ไม่มี | ไม่ได้ |
| A117 | มุมมองที่บันทึกไว้: เลื่อนขึ้น/ลง | `reorderViewsAction` A:1718 ← `:59` | เขียน | - | ไม่มี | ไม่ได้ |
| A118 | มุมมองที่บันทึกไว้: ลบ | `deleteViewAction` A:1697 ← `:69` | เขียน | - | `views.delete` | ไม่ได้ |
| A119 | แท็บ อัตโนมัติ / คลังเก็บ (ปุ่มทางเข้า) | ลิงก์ในหน้า | นำทาง | - | — | — |
| A120 | "เก็บบอร์ดเข้าคลัง" → "ยืนยันเก็บเข้าคลัง" | `archiveBoardAction` A:250 ← `C/settings/ArchiveBoardButton.tsx:14` (form) | เขียน | สิทธิ์ (ทั้งทีมมองไม่เห็นบอร์ด) | `boards.archive` (danger) | ไม่ได้ |

### P5 ภาพรวมข้ามบอร์ด (`C/OverviewPage.tsx`)

| ID | ป้ายใน UI | เรียก | ข้อมูล | อ่อนไหว | REST | AI |
|---|---|---|---|---|---|---|
| A121 | KPI + ตารางข้ามบอร์ด: เลือกบอร์ด · ตัวกรอง · จัดกลุ่ม · เรียง · แบ่งหน้า · เปิดการ์ด | `listCrossBoard` (`overview.ts`) · URL `C/OverviewPage.tsx:138,147` | อ่าน | ข้อมูลบุคคล | ไม่มี op ตรง (ใกล้สุด = `search` — ไม่มี KPI/จัดกลุ่ม/เรียง) | บางส่วน (`kanban_search_cards`) |
| A122 | บันทึกมุมมองนี้ (ระดับระบบ ไม่ผูกบอร์ด) | `saveViewAction` (boardId = null) ← `C/OverviewPage.tsx:689` | เขียน | สิทธิ์ (ทั้งทีม) | ไม่มี (`views.create` อยู่ใต้ `/boards/{id}` เท่านั้น) | ไม่ได้ |
| A123 | เปิดมุมมองที่บันทึก / ลบมุมมอง | ลิงก์ `:633` · `deleteViewAction` ← `:531` | เขียน | - | `views.delete` (รายการมุมมองระดับระบบไม่มี op อ่าน) | ไม่ได้ |

### P6 งานของฉัน + กล่องงานเข้า (`C/MyTasks.tsx`, `C/InboxPanel.tsx`)

| ID | ป้ายใน UI | เรียก | ข้อมูล | อ่อนไหว | REST | AI |
|---|---|---|---|---|---|---|
| A124 | งานที่มอบหมายให้ฉัน (เลยกำหนด/วันนี้/สัปดาห์นี้/ภายหลัง/ไม่ได้กำหนดวัน) + KPI + กรองบอร์ด | `myTasksOverview` ใน `P/my-tasks/page.tsx` | อ่าน | ข้อมูลบุคคล | `my-tasks` | ได้ (`kanban_my_tasks` — สัญญาแบบชื่อพนักงาน ดูข้อ 4) |
| A125 | ติ๊กเสร็จการ์ด | `completeCardAction` A:1272 ← `C/MyTasks.tsx:125` | เขียน | - | `cards.complete` | ได้ (`kanban_complete_card`) |
| A126 | "เลิกทำ" | `undoAction` A:1316 ← `C/MyTasks.tsx:146` | เขียน | - | ไม่มี | ไม่ได้ |
| A127 | ติ๊กรายการเช็คลิสต์ที่มอบหมายให้ฉัน | `toggleChecklistItemAction` A:826 ← `C/MyTasks.tsx:156` | เขียน | - | `checklist-items.update` | ไม่ได้ |
| A128 | ดู "ที่ฉันติดตาม (ไม่ได้รับผิดชอบ)" | ข้อมูลจาก `myTasksOverview` `C/MyTasks.tsx:428` | อ่าน | - | ไม่มี (ไม่มี op รายการที่ติดตาม) | ไม่ได้ |
| A129 | ดูกล่องงานเข้าของฉัน | `listInbox` ในหน้า | อ่าน | - | `inbox.list` | ไม่ได้ (ไม่มี tool อ่านกล่องงานเข้า) |
| A130 | "+ จดงานเร็ว" / พิมพ์แล้วกด Enter | `quickAddInboxAction` A:2018 ← `C/InboxPanel.tsx:199` | เขียน | - | `inbox.quickAdd` | ได้ (`kanban_inbox_add`) |
| A131 | "ส่งเข้าบอร์ด" (บอร์ด · คอลัมน์ · กำหนดส่ง) | `moveInboxToBoardAction` A:2035 ← `C/InboxPanel.tsx:85` | เขียน | - | `inbox.move` | ไม่ได้ |
| A132 | "ไม่เอาแล้ว" | `dismissInboxAction` A:2065 ← `C/InboxPanel.tsx:215` | เขียน | - | ไม่มี | ไม่ได้ |

### P7 ปฏิทินงานรวม (`C/SystemCalendar.tsx`)

| ID | ป้ายใน UI | เรียก | ข้อมูล | อ่อนไหว | REST | AI |
|---|---|---|---|---|---|---|
| A133 | ปฏิทินรวมทุกบอร์ด: เลือกบอร์ด · เดือนก่อนหน้า/ถัดไป · วันนี้ · เปิดการ์ด | `listSystemCalendar` (`system-calendar.ts`) · URL `C/SystemCalendar.tsx:93,97` | อ่าน | - | ไม่มี op ข้ามบอร์ด (`boards.calendar` ต้องเรียกทีละบอร์ด) | ไม่ได้ |

### P8 ระบบอัตโนมัติ (`C/AutomationBuilder.tsx`, `C/AutomationSuggestions.tsx`)

| ID | ป้ายใน UI | เรียก | ข้อมูล | อ่อนไหว | REST | AI |
|---|---|---|---|---|---|---|
| A134 | เลือกบอร์ด · "กฎที่เปิดใช้อยู่" · "บันทึกการทำงานล่าสุด" | `P/automation/page.tsx` | อ่าน | - | `automation.rules.list` (บันทึกการทำงานไม่มี op) | บางส่วน (`kanban_list_rules`) |
| A135 | สร้างกฎใหม่ → "บันทึกกฎ" (ชนิด 5 แบบ · เหตุการณ์ · เงื่อนไข 12 แบบ · การกระทำ 13 แบบ · ชื่อกฎ) | `createRuleAction` AA:58 ← `C/AutomationBuilder.tsx:372` | เขียน | เงิน (การกระทำ "เปิดคำขออนุมัติ" มียอดเงิน) · สิทธิ์ · ข้อมูลออกนอกระบบ ("ยิงเว็บฮุค") | `automation.rules.create` | ไม่ได้ |
| A136 | แก้กฎ → "บันทึกกฎ" | `updateRuleAction` AA:72 ← `C/AutomationBuilder.tsx:371` | เขียน | เหมือน A135 | ไม่มี | ไม่ได้ |
| A137 | "ทดลองรัน" (ย้อนหลัง 30 วัน ไม่เปลี่ยนข้อมูล) | `dryRunAction` AA:114 ← `C/AutomationBuilder.tsx:387` | อ่าน | - | `automation.rules.dryRun` | ไม่ได้ |
| A138 | สวิตช์ เปิด/ปิดกฎ | `toggleRuleAction` AA:87 ← `C/AutomationBuilder.tsx:398` | เขียน | สิทธิ์ | `automation.rules.toggle` | ไม่ได้ |
| A139 | ลบกฎ ("ลบเลย" / "ไม่ลบ") | `deleteRuleAction` AA:102 ← `C/AutomationBuilder.tsx:404` | เขียน | - | ไม่มี | ไม่ได้ |

"คำแนะนำจาก AI" → "สร้าง" (`C/AutomationSuggestions.tsx:73-86`) แค่เติมร่างลงตัวสร้างกฎ แล้วจบที่ A135 — ไม่นับแยก

### P9 รายงาน (`C/ReportsPage.tsx`) + P10 ตั้งค่าระบบ (`C/NotifyPrefs.tsx`, `C/IntegrationsSettings.tsx`, `C/ApiKeysPanel.tsx`)

| ID | ป้ายใน UI | เรียก | ข้อมูล | อ่อนไหว | REST | AI |
|---|---|---|---|---|---|---|
| A140 | รายงาน 5 แท็บ + กรองบอร์ด + KPI + กราฟ SVG | `P/reports/page.tsx` · URL `C/ReportsPage.tsx:416` | อ่าน | ข้อมูลบุคคล (ภาระงานต่อคน) | `reports.overdue` · `reports.workload` · `reports.throughput` · `reports.aging` (แท็บ "ค้าง" ต่อบอร์ดประกอบจาก `boards.summary`) | บางส่วน (`kanban_overdue_report` `kanban_workload_report` — ผลงานรายสัปดาห์/อายุงานไม่มี tool) |
| A141 | รายงาน: "ส่งออก CSV" (ตามแท็บ) | `exportReportCsvAction` A:1452 ← `C/ReportsPage.tsx:423` | อ่าน | ข้อมูลบุคคล | ไม่มี | ไม่ได้ |
| A142 | การแจ้งเตือนของฉัน: อีเมล (ไม่ส่ง/สรุปรายชั่วโมง/ทันที) · สรุปงาน (ไม่ส่ง/ทุกวัน/ทุกสัปดาห์) | `setKanbanNotifyPrefsAction` A:1617 ← `C/NotifyPrefs.tsx:47` | เขียน | ข้อมูลบุคคล (ค่าส่วนตัว) | ไม่มี | ไม่ได้ |
| A143 | การเชื่อมต่อ 7 ตัว: สวิตช์ + บอร์ด/คอลัมน์ปลายทาง + ค่าตัวเลข (สร้างงานจากแชท · การ์ดจากฟอร์ม · การ์ดติดตามคำขออนุมัติ · ปิดการ์ดเมื่อเอกสารบัญชีอนุมัติ/จ่ายแล้ว · การ์ดหาคนแทนเมื่อมีใบลา · การ์ดจากอีเมล · การ์ดตรวจสอบบิลยกเลิก) | `setIntegrationsAction` A:2152 ← `C/IntegrationsSettings.tsx:114` | เขียน | สิทธิ์ (OWNER/`kanban.automation.manage`) · เงิน (ยอดขั้นต่ำบิลยกเลิก · เอกสารบัญชี) · ข้อมูลบุคคล (ใบลา) | ไม่มี | ไม่ได้ |
| A144 | คีย์ API: "สร้างคีย์" (ชื่อ · ชุดสิทธิ์ · วันหมดอายุ) — แสดงคีย์ดิบครั้งเดียว | `createKanbanApiKeyAction` SA:58 ← `P/settings/page.tsx:84` (`C/ApiKeysPanel.tsx`) | เขียน | สิทธิ์ (ความลับ) | ไม่มี (ตั้งใจ — คีย์ออกคีย์ไม่ได้) | ไม่ได้ |
| A145 | คีย์ API: "เพิกถอน" | `revokeKanbanApiKeyAction` SA:97 ← `P/settings/page.tsx:85` | เขียน | สิทธิ์ | ไม่มี | ไม่ได้ |
| A146 | (หน้า `/app/settings/preferences`) เปิดปุ่มลัดคีย์บอร์ดในบอร์ดงาน | `setKanbanShortcutsAction` A:1560 ← `C/ShortcutsPreferenceSwitch.tsx:18` | เขียน | - | ไม่มี | ไม่ได้ (ไม่จำเป็นใน native) |

---

## 3. REST API

ประตูเดียว `src/app/api/v1/kanban/[...path]/route.ts` (catch-all) → `src/lib/modules/kanban/api/dispatch.ts` → แกนกลาง `src/lib/api/dispatch.ts` · ทะเบียน `src/lib/modules/kanban/api/registry.ts:34` (`KANBAN_OPS`) · ยืนยันตัวด้วย `Authorization: Bearer <คีย์ API>` เท่านั้น (`src/lib/api/require.ts:108-158`) · OpenAPI ที่ `/api/v1/kanban/openapi.json` · คู่มือ `docs/api/KANBAN-API.md`

**รวม 88 op** (คำสั่ง: `grep -c "defineKanbanOp(" OPS/*.ts` แล้วรวม · แยกชนิดด้วย awk จากบรรทัด `kind:`): read 31 · write 53 · danger 4

| ทรัพยากร (ไฟล์) | จำนวน | op |
|---|---|---|
| core (`core.ts`) | 1 | `ping` |
| boards (`boards.ts`) | 16 | `boards.list` `boards.get` `boards.summary` `boards.create` `boards.update` `boards.archive`⚠ `boards.restore` `boards.star` `boards.members.list` `boards.members.add` `boards.members.update` `boards.members.remove`⚠ `boards.activity` `boards.archived` `boards.table` `boards.calendar` |
| columns (`columns.ts`) | 7 | `columns.list` `columns.create` `columns.update` `columns.move` `columns.archive`⚠ `columns.restore` `columns.move-all` |
| cards (`cards.ts`) | 17 | `cards.list` `cards.get` `cards.create` `cards.update` `cards.move` `cards.archive`⚠ `cards.restore` `cards.duplicate` `cards.mirror` `cards.complete` `cards.assignees.set` `cards.labels.set` `cards.activity` `cards.fields.set` `cards.recurrence.set` `cards.detail` `cards.setDue` |
| labels (`labels.ts`) | 4 | `labels.list` `labels.create` `labels.update` `labels.delete` |
| checklists (`checklists.ts`) | 7 | `checklists.create` `checklists.update` `checklists.delete` `checklist-items.create` `checklist-items.update` `checklist-items.delete` `checklist-items.move` |
| comments (`comments.ts`) | 4 | `comments.list` `comments.create` `comments.update` `comments.delete` |
| attachments (`attachments.ts`) | 4 | `attachments.list` `attachments.create` `attachments.delete` `cards.cover` |
| misc (`misc.ts`) | 3 | `search` `my-tasks` `templates.list` |
| views (`views.ts`) | 3 | `views.list` `views.create` `views.delete` |
| fields (`fields.ts`) | 4 | `fields.list` `fields.create` `fields.update` `fields.delete` |
| card templates (`templates.ts`) | 2 | `templates.cards.list` `templates.cards.create` |
| inbox (`inbox.ts`) | 3 | `inbox.list` `inbox.quickAdd` `inbox.move` |
| automation (`automation.ts`) | 4 | `automation.rules.list` `automation.rules.create` `automation.rules.toggle` `automation.rules.dryRun` |
| reports (`reports.ts`) | 4 | `reports.overdue` `reports.workload` `reports.throughput` `reports.aging` |
| watch (`watch.ts`) | 2 | `cards.watch` `cards.unwatch` |
| links (`links.ts`) | 3 | `cards.links.list` `cards.links.add` `cards.links.remove` |

⚠ = `kind: "danger"` (ต้อง confirm + เหตุผล)

**ตารางความครอบคลุม UI → REST** = คอลัมน์ "REST" ของทุกตารางในข้อ 2 (แถวต่อแถว)

**การกระทำที่ไม่มี REST op — 41 แถว** (รวบจากข้อ 2):
- ปุ่มอัตโนมัติ: A016 A047 (`runButton`) · กฎ: A136 (แก้) A139 (ลบ) · บันทึกการทำงานของกฎ (ส่วนหนึ่งของ A134)
- ติดตามบอร์ด/คอลัมน์: A017 A030 · รายการที่ฉันติดตาม: A128
- เทมเพลต: A019 (บันทึกบอร์ดเป็นเทมเพลต) A024 (สร้างการ์ดจากเทมเพลต) A112–A115 (แก้/ลบ/เรียงเทมเพลตการ์ด)
- เลิกทำ: A033 A126
- ทำหลายใบ: A083–A087 (ทำได้ด้วยการยิงทีละใบ)
- ส่งออก: A089 A141 (CSV)
- มุมมองที่บันทึก: A116 (เปลี่ยนชื่อ) A117 (เรียง) A122 (มุมมองระดับระบบ)
- เรียงฟิลด์: A111
- มุมมองรวม: A093 (ไทม์ไลน์) A121 (ภาพรวมข้ามบอร์ด) A133 (ปฏิทินรวม)
- กล่องงานเข้า: A132 ("ไม่เอาแล้ว")
- อีเมลเข้าบอร์ด: A101 A102 A103
- AI บนการ์ด: A074 A075 A076
- ตั้งค่า: A142 A143 A144 A145 A146

**REST มี แต่หน้าเว็บยังไม่มีปุ่ม** (native ทำได้เลยและจะครบกว่าเว็บ): `boards.members.add/update/remove` (เชิญ/เปลี่ยนบทบาท/ถอดสมาชิก) · `labels.update` `labels.delete` · `columns.create` (ปุ่มเว็บ disabled) · `boards.restore` (กู้บอร์ด — เว็บไม่มีหน้ารายการบอร์ดที่เก็บ) · `ping`

---

## 4. AI tool / MCP

### กลไกที่พบในโค้ด (ยืนยันจากการอ่าน)

1. **ไม่มีสะพานทั่วไปที่เปิดทุก REST op เป็น tool** — tool มาจากทะเบียน op ตัวเดียวกัน แต่ **เฉพาะ op ที่ประกาศ `tool: { name, hint }`** เท่านั้น (`kanbanToolOps()` ใน `registry.ts:67` และ `src/lib/ai/kanban-ops.ts:316-320`) = 22 จาก 88 op
2. `src/lib/ai/tools-kanban.ts:41` (`kanbanTools()`) แปลงรายการนั้นเป็น `AiTool` แล้วต่อเข้าทะเบียนรวม `src/lib/ai/tools.ts:2830` · ยกเว้น `kanban_my_tasks` ที่ใช้ตัวเขียนมือ (`legacyMyTasks` `tools-kanban.ts:99` — รับชื่อ/อีเมลพนักงาน ไม่ใช่ userId)
3. มี tool เฉพาะฝั่งผู้ช่วย 1 ตัวที่ไม่มี endpoint REST: `kanban_card_from_chat` (`src/lib/ai/kanban-op-from-chat.ts:168` op id `cards.fromChat` · ต่อเข้าที่ `kanban-ops.ts:313` `AI_ONLY_OPS`)
4. รายชื่อ tool ต้องตรงกับสกิล `tasks` ใน `src/lib/ai/skills.ts:730-745` (บังคับด้วย `assertSkillRegistryComplete` `skills.ts:1053-1058`)
5. **อ่าน = ทำทันที** ด้วยสิทธิ์และบทบาทในบอร์ดของคนถาม (`kanban-ops.ts:54-82`) · **เขียน/อันตราย = ไม่ทำ แต่สร้าง "ข้อเสนอ" (`createProposal`)** ให้คนกดยืนยัน แล้วจึงรัน op ด้วยสิทธิ์ของคนกด (`tools-kanban.ts:63-76` · `kanban-ops.ts:84-99`) · danger = ยืนยัน 2 ชั้น
6. **MCP** (`POST /api/v1/mcp` → `src/lib/mcp/server.ts`): `tools/list` คืนทะเบียน AI tool ชุดเดียวกันที่ผ่านด่าน (`listSurface` `src/lib/mcp/tools.ts:~281` · `gatewayVerdict` :93) — ไม่มีรายการเขียนมือชุดที่สอง และไม่มี tool แบบ "เรียก op ใดก็ได้" · tool เขียนทาง MCP ก็ได้แค่ข้อเสนอ ต้องไปยืนยันในแอปมือถือ (กล่องอนุมัติ) — ข้อความ `WRITE_NOTE` `mcp/tools.ts:259` · tool ของบอร์ดงานต้องใช้ **คีย์ของระบบบอร์ดงาน** (คีย์กลางของร้านมองไม่เห็น — `docs/api/MCP.md` ข้อ 1 · `moduleKeyMessage`) หรือเชื่อมแบบ OAuth ของ "คน" (`server.ts:282+`)

### รายการ AI tool (23)

| ชนิด | tool → op |
|---|---|
| อ่าน (10) | `kanban_list_boards`→`boards.list` · `kanban_get_board`→`boards.get` · `kanban_board_summary`→`boards.summary` · `kanban_list_cards`→`cards.list` · `kanban_card_detail`→`cards.detail` · `kanban_search_cards`→`search` · `kanban_my_tasks`→(เขียนมือ) · `kanban_overdue_report`→`reports.overdue` · `kanban_workload_report`→`reports.workload` · `kanban_list_rules`→`automation.rules.list` |
| เขียน (12) | `kanban_create_board`→`boards.create` · `kanban_create_card`→`cards.create` · `kanban_update_card`→`cards.update` · `kanban_move_card`→`cards.move` · `kanban_complete_card`→`cards.complete` · `kanban_assign_card`→`cards.assignees.set` · `kanban_set_labels`→`cards.labels.set` · `kanban_set_due`→`cards.setDue` · `kanban_add_checklist`→`checklists.create` · `kanban_add_comment`→`comments.create` · `kanban_inbox_add`→`inbox.quickAdd` · `kanban_card_from_chat`→`cards.fromChat` (ไม่มี REST) |
| อันตราย (1) | `kanban_archive_card`→`cards.archive` |

**ความครอบคลุมต่อการกระทำ** = คอลัมน์ "AI" ของทุกตารางในข้อ 2 · ไม่มีแถวใดเป็นแบบ "ผ่านสะพาน REST-op ทั่วไป" เพราะสะพานแบบนั้นไม่มีอยู่จริง

**สิ่งที่ผู้ช่วยเสียง "ทำไม่ได้เลย" วันนี้ (กลุ่มใหญ่)**: จัดการคอลัมน์ทั้งหมด · รายการย่อยของเช็คลิสต์ (เพิ่ม/ติ๊ก/มอบหมาย/ลบ) · แก้-ลบความเห็น · ไฟล์แนบ · เชื่อมข้อมูล · ฟิลด์กำหนดเอง · กำหนดส่งซ้ำ · ทำสำเนา/สะท้อน/กู้คืน · ติดตาม · มุมมองที่บันทึก · สมาชิกบอร์ด · ป้าย (สร้าง/แก้/ลบ) · กฎอัตโนมัติ (สร้าง/แก้/เปิดปิด/ลบ/ปุ่ม) · ส่งกล่องงานเข้าลงบอร์ด · เก็บ/แก้ชื่อ/ติดดาวบอร์ด · รายงานผลงานรายสัปดาห์/อายุงาน · ตั้งค่าทั้งหมด

**ทางลัดปิดช่องว่าง**: op ที่มี REST อยู่แล้วแต่ไม่มี tool = แค่เติม `tool: {...}` ที่ op + ชื่อใน `skills.ts` (ไม่ต้องเขียนตรรกะใหม่) · ส่วนการกระทำที่ไม่มี REST op ต้องเพิ่ม op ใหม่ก่อน

---

## 5. มือถือวันนี้

**ไม่มีจอ native ของบอร์ดงาน** (ตรวจ `apps/mobile/app/(app)/`: มีแค่ `business chat crm customers member secretary sessions` — ไม่มี `kanban`) และ **ไม่มี `/api/mobile/kanban/**`** (ตรวจ `src/app/api/mobile/`: `auth chat conversations crm dna inbox me member plans proposals push secretary tenants usage webview-exchange webview-session`)

จุดที่แตะบอร์ดงานจากแอป
| ที่ | ทำอะไร | ไฟล์ |
|---|---|---|
| เปิดระบบบอร์ดงาน | แตะไอคอนระบบ → หน้า `/` ของแอป (WebView) ด้วย `?open=<href>&t=<nonce>` — บอร์ดงานไม่อยู่ใน `NATIVE_CODES` จึงเป็นเว็บเสมอ | `apps/mobile/src/components/secretary/openSystem.ts` · `apps/mobile/app/(app)/index.tsx` |
| ลิงก์จากผลงานของเลขา (`kanban.card`) | ถ้าเซิร์ฟเวอร์ส่ง `link` `/app/…` มา = เปิดใน WebView · ไม่ส่ง = เปิดแค่ `/app/` (ยังไม่มีลิงก์ตรงถึงการ์ด) | `apps/mobile/src/api/secretary.ts:892-899` |
| ปฏิทินเลขา | การ์ดบอร์ดงานโผล่เป็นแหล่ง `kanban` ในปฏิทิน + ติ๊กเสร็จได้ | `POST /api/mobile/secretary/calendar/source-done` (`src/app/api/mobile/secretary/calendar/source-done/route.ts`) · `apps/mobile/src/api/calendar.ts:201` · `apps/mobile/app/(app)/secretary/calendar/index.tsx:269` |
| แชทลูกค้า native | ปุ่มเปิดการ์ดงานจากห้องแชท (บอร์ดปลายทาง = ค่าตั้ง "สร้างงานจากแชท") | `POST /api/mobile/inbox/conversations/[id]/task` · `apps/mobile/src/api/inbox.ts:42,181` |
| กล่องอนุมัติของเลขา | ยืนยันข้อเสนอ `kanban.*` ที่ผู้ช่วย/MCP สร้าง | `src/app/api/mobile/proposals` · `apps/mobile/src/api/secretary.ts:624` |
| เว็บบนจอแคบ | หน้าบอร์ดเว็บมีโหมดมือถือของตัวเอง (`C/MobileBoard.tsx` — คอลัมน์ละจอ · ปัดขวา=เสร็จ · ปัดซ้าย=เก็บ · กดค้าง 0.3 วิ=ยก) ใช้ใน WebView | `C/BoardView.tsx:60-67,850` |

ข้อสังเกตเชิงโครง: REST `/api/v1/kanban` รับเฉพาะคีย์ API ส่วนแอปมือถือใช้ session ของ `/api/mobile` — ยังไม่มี endpoint มือถือตัวไหนเรียกทะเบียน op ผ่าน `runOpAsActor` (`src/lib/api/run.ts:72`) ทั้งที่ฝั่ง AI ใช้ทางนี้อยู่แล้ว (`kanban-ops.ts:23`)

---

## 6. จุดยาก/ต่างใน native

| เรื่อง | รายละเอียด | ไฟล์ |
|---|---|---|
| ลากวาง (หนักสุด) | เว็บเขียน pointer events เอง ไม่ใช้ไลบรารี: ลากการ์ดข้ามคอลัมน์ + จัดลำดับ · ลากหัวคอลัมน์ · optimistic แล้ว rollback · เพดาน WIP ปฏิเสธจากเซิร์ฟเวอร์ | `C/BoardView.tsx:267-398` · `C/Column.tsx:115,142` |
| ลากบนปฏิทิน | ลากการ์ด/ถาด "ยังไม่กำหนดวัน" ไปวางบนช่องวัน | `C/CalendarView.tsx:181,445,531` |
| ไทม์ไลน์ (Gantt) | แท่งลากเลื่อน + ลากขอบ 2 ข้าง · กว้างตามจำนวนวัน × 13–64px · เว็บเองซ่อนบนจอแคบ ("ไทม์ไลน์ใช้บนจอกว้าง" → ชี้ไปตาราง) | `C/TimelineView.tsx:34-36,215-230,409-413,518,663-673` |
| ตารางกว้าง | 8+ คอลัมน์ + คอลัมน์ฟิลด์กำหนดเอง · แก้ในแถว · เลือกหลายใบ + แถบทำหลายใบ · แบ่งหน้า/จัดกลุ่ม | `C/TableView.tsx:535-547,431-520` · `C/OverviewPage.tsx:244-252` |
| กราฟ | SVG เขียนมือ 4 ตัว (ภาระงานต่อคน · สร้างใหม่เทียบเสร็จรายสัปดาห์ · อายุงาน · กราฟในมุมมองสรุป) ไม่มีไลบรารีกราฟ | `C/ReportsPage.tsx:171,254,314` · `C/SummaryView.tsx:126` |
| ข้อความยาว | รายละเอียดการ์ด = textarea + markdown ย่อ (`- รายการ` `**ตัวหนา**`) เก็บเป็น HTML ที่ sanitize แล้ว → native ต้องแสดง HTML แบบจำกัด (ไม่ใช่ rich text เต็ม) · ความเห็นมี `@mention` | `C/CardBack.tsx:1010-1045` · `src/lib/modules/kanban/sanitize.ts` · `C/Comments.tsx:35,273` |
| อัปโหลดไฟล์ | เว็บส่ง FormData เข้า server action · REST รับ **base64 ใน JSON** (≤ 10MB/ไฟล์ · ≤ 20 ไฟล์/การ์ด) → native ต้องมีตัวเลือกไฟล์/รูป/กล้อง และ payload ใหญ่ขึ้น ~33% | `C/Attachments.tsx:48,103` · `OPS/attachments.ts:23-52` · `src/lib/modules/kanban/limits.ts:10-11` |
| ส่งออก CSV | สร้างข้อความ CSV ฝั่งเซิร์ฟเวอร์แล้วดาวน์โหลดผ่าน Blob ในเบราว์เซอร์ → native ต้องเขียนไฟล์ + แผ่นแชร์ และยังไม่มี REST op | `C/TableView.tsx:275-284` · `C/ReportsPage.tsx:42-47,423` |
| realtime/polling | poll ทุก 5 วิ เป็นทางหลัก + Ably เป็นตัวเร่ง (token ต่อบอร์ดจาก `/api/realtime/kanban-token` — ใช้ session เว็บ) · หยุดตอนลาก/เปิดการ์ด/แท็บซ่อน → native ต้องมีทางขอ token ของตัวเองหรือ poll | `C/useBoardLive.ts:19-23` · `src/app/api/realtime/kanban-token/route.ts` |
| ฟอร์มยาว | ตัวสร้างกฎอัตโนมัติ (ชนิด 5 · เงื่อนไข 12 · การกระทำ 13 · ช่องเสริมต่อการกระทำ · ทดลองรัน) กว้างจนเว็บแยกเป็นหน้าเต็ม | `C/AutomationBuilder.tsx:82-136,521-750` |
| เลิกทำ | token เลิกทำ (5 นาที) + คืน snapshot ฝั่ง client — ไม่มี REST | `C/BoardView.tsx:158-222` · `A:1297-1332` |
| ตัวกรองอยู่ใน URL | ทุกมุมมองอ่านตัวกรอง/มุมมองที่บันทึกจาก query string (แชร์ลิงก์ได้) → native ต้องเก็บเป็น state + รองรับ deep link | `P/b/[boardId]/page.tsx:61-125` |
| วันที่ไทย | คำนวณ Asia/Bangkok เอง (UTC+7) ห้ามใช้ `toLocale*` · มีตัวเลือกวันที่ไทยของตัวเอง | `P/b/[boardId]/page.tsx:26-47` · `C/ThaiDatePicker.tsx` |
| สิทธิ์ซ่อนปุ่ม | UI ต้องซ่อนตามบทบาทบอร์ด (VIEWER/EDITOR/ADMIN) + คีย์รายงาน/อัตโนมัติ · บอร์ดที่มองไม่เห็นต้อง 404 | `src/lib/modules/kanban/access.ts` |
| ไม่มีในระบบนี้ | PDF/พิมพ์ · กล้อง/QR · ลายเซ็น · แผนที่ — ไม่พบการใช้ (`grep window.print` ไม่เจอในโฟลเดอร์คอมโพเนนต์) | — |

---

## 7. รายการจอ native ที่เสนอ (ครอบ 100% ของข้อ 2)

| # | จอ | การกระทำที่อยู่ในจอ | ขนาด |
|---|---|---|---|
| N1 | หน้าหลักบอร์ดงาน (รวมบอร์ด + แท็บล่าง/บน ไป งานของฉัน · ภาพรวม · ปฏิทิน · รายงาน · อัตโนมัติ · ตั้งค่า) | A001–A004 A006 A007 | M |
| N2 | แผ่นสร้างบอร์ด (ชื่อ · สาขา · การมองเห็น · เทมเพลต + พรีวิว) | A005 A006 | S |
| N3 | จอบอร์ด (คอลัมน์ละหน้า ปัดซ้าย-ขวา · ลากการ์ด · ปัดเสร็จ/เก็บ · เลิกทำ · เพิ่มการ์ด/จากเทมเพลต · realtime) | A008–A010 A021 A023 A024 A031–A034 | L |
| N4 | แผ่นเมนูบอร์ด + เมนูคอลัมน์ (ติดตาม · ประวัติกิจกรรม · บันทึกเป็นเทมเพลต · ปุ่มบนบอร์ด · จัดลำดับ/เปลี่ยนชื่อ/WIP/คอลัมน์เสร็จ/ย้ายทั้งหมด/เก็บคอลัมน์) | A016–A020 A022 A025–A030 | M |
| N5 | แผ่นค้นหา + ตัวกรอง + มุมมองที่บันทึก | A011–A015 | M |
| N6 | จอการ์ด (หลังการ์ด): ชื่อ · รายละเอียด · ผู้รับผิดชอบ · ป้าย · กำหนดส่ง/เตือน/วันเริ่ม/ซ้ำ · ย้าย · ฟิลด์กำหนดเอง · แถบการกระทำ | A035–A051 | L |
| N7 | ส่วนเช็คลิสต์ในจอการ์ด | A052–A061 | M |
| N8 | ส่วนความเห็นและกิจกรรม (+ @mention) | A062–A065 | M |
| N9 | ส่วนไฟล์แนบ (เลือกไฟล์/รูป/กล้อง · ปก · เปิดไฟล์) | A066–A069 | M |
| N10 | ส่วนเชื่อมข้อมูลเลขา (ลิงก์ · ผู้ติดต่อ · เปิดปลายทาง) | A070–A073 | S |
| N11 | ส่วนผู้ช่วย AI บนการ์ด (สรุป · แตกเช็คลิสต์ · ร่างตอบลูกค้า) | A074–A076 | S |
| N12 | มุมมองรายการ (แทนตาราง): ค้น/จัดกลุ่ม/เรียง · แก้ในแถวผ่านแผ่นล่าง · เลือกหลายใบ + ทำหลายใบ · เพิ่มการ์ด · ส่งออก CSV | A077–A089 | L |
| N13 | มุมมองปฏิทินของบอร์ด (เดือน/สัปดาห์ · ถาดยังไม่กำหนดวัน · ตั้งกำหนดส่งด้วยการลากหรือแตะเลือกวัน · งานจากระบบอื่น) | A090–A092 | L |
| N14 | มุมมองไทม์ไลน์ (แนะนำ: รายการช่วงวัน + แผ่นแก้วันเริ่ม/กำหนดส่ง แทน Gantt ลากได้ — เว็บเองก็ไม่ให้ใช้บนจอแคบ) | A093–A095 | M (L ถ้าทำ Gantt จริง) |
| N15 | มุมมองสรุปของบอร์ด (KPI + กราฟรายสัปดาห์) | A096 | S |
| N16 | คลังเก็บของบอร์ด | A097–A099 | S |
| N17 | ตั้งค่าบอร์ด: ทั่วไป + อีเมลเข้าบอร์ด · สมาชิก · ป้าย · เก็บบอร์ด (ควรทำเชิญ/เปลี่ยนบทบาท/แก้ป้ายไปด้วย — REST มีแล้ว) | A100–A105 A119 A120 | M |
| N18 | ตั้งค่าบอร์ด: ฟิลด์กำหนดเอง | A106–A111 | M |
| N19 | ตั้งค่าบอร์ด: เทมเพลตการ์ด + มุมมองที่บันทึก | A112–A118 | S |
| N20 | ภาพรวมข้ามบอร์ด | A121–A123 | M |
| N21 | งานของฉัน + กล่องงานเข้า (จดเร็ว · ส่งเข้าบอร์ด · ไม่เอาแล้ว) | A124–A132 | M |
| N22 | ปฏิทินงานรวม (อาจรวมกับปฏิทินเลขาที่มีอยู่ `apps/mobile/app/(app)/secretary/calendar`) | A133 | S |
| N23 | รายการกฎอัตโนมัติ (เปิด/ปิด · ลบ · บันทึกการทำงาน) | A134 A138 A139 | S |
| N24 | ตัวสร้าง/แก้กฎ (ตัวช่วยทีละขั้น: เมื่อ → ถ้า → ทำ → ชื่อ → ทดลองรัน) | A135–A137 | L |
| N25 | รายงาน (5 แท็บ + กราฟ + ส่งออก CSV) | A140 A141 | M |
| N26 | ตั้งค่าระบบ: การแจ้งเตือนของฉัน + การเชื่อมต่อ | A142 A143 | M |
| N27 | ตั้งค่าระบบ: คีย์ API (สร้าง/เพิกถอน — พิจารณาคงเป็นเว็บ เพราะเป็นงานนักพัฒนา) | A144 A145 | S |

A146 (ปุ่มลัดคีย์บอร์ด) ไม่ต้องมีใน native

รวม 27 จอ/ส่วน: L 5 (N3 N6 N12 N13 N24) · M 13 · S 9

---

---

## สิ่งที่ยืนยันจากโค้ด กับ สิ่งที่อนุมาน

**ยืนยันจากการอ่านโค้ด/นับด้วยคำสั่ง**: รายการ route · ด่านสิทธิ์ของแต่ละหน้า · รายชื่อ server action และบรรทัดที่ประกาศ/ถูกเรียก · op ทั้ง 88 ตัว (id · method · path · kind · มี `tool` หรือไม่) · schema ของ `boards.create` `cards.create` `cards.update` `columns.update` `fields.update` `boards.star` `boards.calendar` `search` · กลไก tool/MCP (ข้อ 4) · รายการโฟลเดอร์ของแอปมือถือและ `/api/mobile`

**อนุมาน / ยังไม่ได้ยืนยัน**
- คอลัมน์ "อ่อนไหว" ตัดสินจากชื่อฟิลด์และป้ายใน UI ไม่ได้ไล่ทุก service ว่าแตะข้อมูลเงินจริงหรือไม่ (เช่น กฎ "เปิดคำขออนุมัติ" มีช่องยอดเงินใน `C/AutomationBuilder.tsx:668` แต่ไม่ได้อ่านตัวรันกฎ)
- "บางส่วน" ในคอลัมน์ AI คือการประเมินว่าผู้ช่วยประกอบผลใกล้เคียงได้จาก tool ที่มี ไม่ได้ทดลองรันจริง
- ไม่ได้เปิดอ่าน `docs/modules/13-kanban-v2.md` และ `docs/api/KANBAN-API.md` ทั้งไฟล์ — ใช้โค้ดเป็นแหล่งความจริง จึงไม่ได้ตรวจว่าเอกสารตรงกับโค้ดหรือไม่
- ไม่ได้ไล่ `src/lib/ai/proposals.ts` ว่าข้อเสนอ `kanban.*` ทุกชนิดรันผ่านจริงตอนกดยืนยันในแอปมือถือ (อ่านเฉพาะฝั่งสร้างข้อเสนอ)
- เหตุการณ์ (event) ของกฎอัตโนมัติและรายละเอียดของการเชื่อมต่อแต่ละตัว ไม่ได้ลงรายการครบทุกค่า
- การตัดแถว: บางแถวรวมตัวควบคุมอ่านอย่างเดียวหลายตัวไว้ด้วยกัน (เช่น A077 A090 A093 A121 A140) ถ้านับแยกทุกปุ่ม จำนวนการกระทำจะมากกว่า 146
- ป้าย `soon: "K2.9"` ของแท็บ "อัตโนมัติ" ใน `C/settings/BoardSettingsNav.tsx:18` ขัดกับที่หน้าแท็บมีปุ่มทางเข้าจริงแล้ว — ไม่ได้ตรวจว่าเมนูแสดงผลอย่างไร
