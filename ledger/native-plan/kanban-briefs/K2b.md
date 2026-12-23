# K2b — ส่งออก · มุมมองรวม · ตั้งค่า (ชุดสอง · หลัง K2a ผ่านผู้ตรวจ)
อ่าน `K2-COMMON.md` ก่อน · ข้อสอบ `scripts/qc-kanban-native-k2b.mts` · บันทึก `K2b-notes.md`

| # | op ที่เสนอ | แถว | ต้นทาง | บทบาท/สิทธิ์ (เท่าเว็บ) | ชั้นที่เสนอ | ข้อเฉพาะ (S5) |
|---|---|---|---|---|---|---|
| 1 | `boards.export.csv` | A089 | `exportBoardCsvAction` | VIEWER | 4 (ส่งออกข้อมูลบุคคล — ผู้คุมเลือกชั้นสูงไว้ก่อน จดถามใน REQUESTS) | เนื้อ CSV ตรงกับเว็บทุกไบต์ · เคารพตัวกรอง |
| 2 | `reports.export.csv` | A141 | `exportReportCsvAction` | OWNER/`kanban.report.view` | 4 (เหมือน 1) | MANAGER ไม่มีคีย์ ⇒ ปฏิเสธ |
| 3 | `boards.timeline` | A093 | `listBoardTimeline` | VIEWER | 1 | พารามิเตอร์ซูม/จัดกลุ่ม/ช่วง เท่าเว็บ |
| 4 | `overview` (+ KPI จัดกลุ่ม เรียง แบ่งหน้า) | A121 | `listCrossBoard` (overview.ts) | ชั้น 1 | 1 | ไม่รวมบอร์ดที่มองไม่เห็น · ตัวเลข KPI ตรงเว็บ |
| 5 | `calendar` (ข้ามบอร์ด) | A133 | `listSystemCalendar` | ชั้น 1 | 1 | เหมือน 4 |
| 6 | `views.system.list` `views.system.create` | A122 A123 | `saveViewAction` (boardId null) + ตัวอ่านของหน้าภาพรวม | เท่าเว็บ (ทั้งทีม = สิทธิ์ตามเว็บ) | 1 / 2 | มุมมองส่วนตัวของคนอื่นไม่โผล่ · `views.delete` เดิมลบมุมมองระบบได้เท่าเว็บ (ตรวจ ไม่ต้องแก้ถ้าได้อยู่แล้ว) |
| 7 | `boards.email.get` `boards.email.enable` `boards.email.rotate` | A101–A103 | `ensureEmailKeyAction` `rotateEmailKeyAction` | ADMIN | get 4 (ที่อยู่ลับ) · enable/rotate 4 | ไม่ใช่ ADMIN ⇒ ไม่เห็นที่อยู่ · rotate แล้วที่อยู่เก่าใช้ไม่ได้ |
| 8 | `settings.notify.get` `settings.notify.set` | A142 | `setKanbanNotifyPrefsAction` | ของผู้เรียกเอง | 1 / 2 | ตั้งของคนอื่นไม่ได้ (ไม่มีพารามิเตอร์ userId) |
| 9 | `settings.integrations.get` `settings.integrations.set` | A143 | `setIntegrationsAction` | OWNER/`kanban.automation.manage` | 1 / 4 | บอร์ด/คอลัมน์ปลายทางต้องเป็นของร้านเดียวกันและผู้ตั้งมองเห็น |
| 10 | `settings.apiKeys.list` `settings.apiKeys.create` `settings.apiKeys.revoke` | A144 A145 | `createKanbanApiKeyAction` `revokeKanbanApiKeyAction` (settings-actions.ts) | `kanban.board.member.manage` + สิทธิ์คีย์ของแพลตฟอร์ม | 4 | **ผู้เรียกที่ยืนยันตัวด้วยคีย์ API ต้องถูกปฏิเสธเสมอ (คีย์ออก/เพิกถอนคีย์ไม่ได้)** — ใช้ได้เฉพาะเมื่อผู้เรียกเป็นคน (ทางเข้าแอปของฐาน / การยืนยันข้อเสนอ) · ถ้าทะเบียนวันนี้แยกผู้เรียกแบบคนกับคีย์ไม่ได้ ให้หยุดข้อนี้แล้วรายงาน อย่าเปิดช่อง · list ไม่คืนคีย์ดิบ |

ปิดท้าย K2b: รันตัวสร้างเอกสาร API · อัปเดตจำนวน op ที่ตัวตรวจคาดหวัง · ตาราง "แถว A### → op" ครบทุกแถวที่เคยเป็น "ไม่มี" (ยกเว้น A074–A076 A146)

## งานเก็บตกจากผู้ตรวจซ้ำ K2a (ทำก่อนตาราง K2b · อ่าน `K2a-review2.md` ข้อ N1 N2) — คำตัดสินผู้คุม 23 ธ.ค.
| ข้อ | คำตัดสิน |
|---|---|
| N1 `automation.buttons.run` + การ์ดสะท้อน + ผู้เรียกแบบคน | ขยายตัวกันของ R1 ให้ครอบผู้เรียกทุกแบบ (คนและคีย์) **ที่ชั้น op ใหม่เท่านั้น** — ปุ่มที่มีการกระทำแตะผู้รับผิดชอบ/ป้าย บนการ์ดสะท้อน ⇒ ปฏิเสธ ข้อมูลไม่เปลี่ยน · ต้องตรวจก่อนว่าการ์ดอยู่บนบอร์ดของปุ่มและผู้เรียกมองเห็น (ไม่งั้นตอบ 404 แบบเดียวกับ id ที่ไม่มี ห้ามรั่วว่ามีการ์ดในบอร์ดลับ) · server action `runButtonAction` ของเว็บไม่แตะ (คำตัดสิน "คน = เท่าเว็บ" เดิมถูกแทนด้วยข้อนี้ เพราะเป็นข้อมูลหาย) · ข้อสอบ: คนกดผ่าน op ⇒ ปฏิเสธ + ผู้รับผิดชอบของต้นฉบับครบ |
| N2 ผู้สร้างของการ์ดจากเทมเพลตเมื่อคีย์ไม่รู้ผู้ออก | `cards.createFromTemplate` บันทึกผู้สร้างแบบเดียวกับ `cards.create` เดิม (null) ที่ชั้น op · ความเห็นที่เกิดจากปุ่ม: ไม่แก้ จดในบันทึกเป็นใบติดตาม |
