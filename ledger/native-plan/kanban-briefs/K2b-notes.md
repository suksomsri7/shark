# K2b — บันทึกงาน (23 ธ.ค. 2569)

ครบทั้ง 10 ข้อ = op ใหม่ **17 ตัว** (ทะเบียน 109 → **126**) + เก็บตก N1 N2 · ไม่มี migration · ไม่ข้ามข้อไหน
ช่วง commit: `f8e342b40..5dbc43b76` · `f6303362c` ข้อสอบ → `9244717d0` N1 N2 → `5dbc43b76` K2b · ไฟล์ย่ออยู่ใต้ `src/lib/modules/kanban/`

## N1 N2
| ข้อ | แก้อย่างไร | ที่ | ข้อสอบ (ใน k2a) |
|---|---|---|---|
| N1 | คนและคีย์กดปุ่มที่มี มอบหมาย / ปลดคน / ติดป้าย / ปลดป้าย บนการ์ดสะท้อน = 409 ก่อนรันขั้นแรก · ตรวจก่อนว่าการ์ดอยู่บนบอร์ดของปุ่ม (ไม่อยู่ = 404 ข้อความเดียวกับ id ที่ไม่มี) · ติดธง `nothingWritten` ส่งซ้ำได้ · `runButton` ไม่แตะ | `automation.ts` `buttonCardIsMirror` · `api/ops/automation.ts` | N1 N1b N1c |
| N2 | คีย์ไม่รู้ผู้ออก ⇒ ไม่ส่ง actor ⇒ ผู้สร้างการ์ดและผู้ทำในประวัติ = null · ค่าฟิลด์จากเทมเพลตยังมาครบ | `api/ops/templates.ts` | N2 |

รันข้อสอบบนโค้ดเดิมก่อนแก้: N1 N1c N2 แดงจริง (116/119) · N1b เขียวอยู่แล้ว เป็นข้อกันถอย
ใบติดตาม (ไม่แก้ตามคำตัดสิน): ความเห็นที่ปุ่มเขียนด้วยคีย์ไม่รู้ผู้ออก ยังเก็บ id ของคีย์เป็น `authorUserId`

## op ใหม่
| ข้อ | id | method path | kind | ชั้น 1 / บทบาท | service | แถว | ชั้นที่เสนอ | ข้อสอบ |
|---|---|---|---|---|---|---|---|---|
| 1 | `boards.export.csv` | GET /boards/{id}/export | read (ถัง report) | `board.read` / VIEWER | `exportCardsCsv` | A089 | 4 | NK2B-1 |
| 2 | `reports.export.csv` | GET /reports/export | read (ถัง report) | `report.view` / OWNER หรือคีย์ชัด ๆ | `exportReportCsv` | A141 | 4 | NK2B-2 |
| 3 | `boards.timeline` | GET /boards/{id}/timeline | read | `board.read` / VIEWER | `listBoardTimeline` | A093 A010 | 1 | NK2B-3 |
| 4 | `overview` | GET /overview | read | `board.read` | `listCrossBoard` + `crossBoardTotals` | A121 | 1 | NK2B-4 |
| 5 | `calendar` | GET /calendar | read | `board.read` | `listSystemCalendar` | A133 | 1 | NK2B-5 |
| 6 | `views.system.list` `views.system.create` | GET · POST /views | read · write | `board.read` / ทั้งทีม = OWNER | `listViews` `saveView` | A122 A123 | 1 · 2 | NK2B-6 |
| 7 | `boards.email.get` `.enable` | GET · POST /boards/{id}/email | read · write | `board.member.manage` / ADMIN | `getBoardEmailKey` `ensureEmailKey` | A103 A101 | 4 | NK2B-7 |
| 7 | `boards.email.rotate` | POST /boards/{id}/email/rotate | danger | เหมือนบน | `rotateEmailKey` | A102 | 4 | NK2B-7 |
| 8 | `settings.notify.get` `.set` | GET · PATCH /settings/notifications | read · write | `board.read` / เฉพาะคน เจ้าของค่า | `getUserPreferences` `setUserPreferences` | A142 | 1 · 2 | NK2B-8 |
| 9 | `settings.integrations.get` | GET /settings/integrations | read | `board.read` | `getIntegrations` | A143 | 1 | NK2B-9 |
| 9 | `settings.integrations.set` | PATCH /settings/integrations | write | `automation.manage` + ADMIN ของบอร์ดปลายทาง | `setIntegrations` | A143 | 4 | NK2B-9 |
| 10 | `settings.apiKeys.list` | GET /settings/api-keys | read | `board.member.manage` / เฉพาะคน | `listKanbanApiKeys` (ใหม่) | A144 | 4 | NK2B-10 |
| 10 | `settings.apiKeys.create` | POST /settings/api-keys | write | + `api.key.create` / เฉพาะคน | `issueKanbanApiKey` (แยกจาก action) | A144 | 4 | NK2B-10 |
| 10 | `settings.apiKeys.revoke` | DELETE /settings/api-keys/{id} | danger | + `api.key.revoke` / เฉพาะคน | `revokeKanbanApiKey` (แยกจาก action) | A145 | 4 | NK2B-10 |

## ข้อ 10 — แยก "คน" กับ "คีย์" ได้อย่างไร
- REST สร้างผู้เรียกทางเดียวคือ `kanbanApiKeyActor` (kind `apikey` เสมอ) ⇒ คีย์ได้ 403 `human_confirmation_required` ทั้ง 3 op ไม่ว่าติ๊กสิทธิ์อะไร (รันจริงด้วยคีย์ `kanban-admin`)
- `requirePerson` (`api/guards.ts`) เป็นบรรทัดแรกของทุก handler: ต้อง kind `user` + มี `userId` + ไม่มี `keyId` · ทดสอบผู้เรียกปลอม 4 แบบ ถูกปฏิเสธหมด
- **วันนี้ยังไม่มีใครเรียกสำเร็จได้**: REST มีแต่คีย์ และทาง AI เรียกได้เฉพาะ op ที่ประกาศ `tool` (ยังไม่ประกาศ) · รอทางเข้าแอปของฐาน
- **ข้อกำหนดของ K3 / ทางเข้าแอป**
  1. `kind: "user"` ไม่ได้แปลว่าคนกดเอง: ผู้ช่วย/MCP ที่อ่านในนามคนก็ใช้ kind นี้ (`src/lib/ai/kanban-ops.ts` `assistantActor`) ⇒ ถ้าประกาศ `tool` ให้ op อ่านชั้น 4 (ส่งออก ที่อยู่อีเมล รายการคีย์) agent จะอ่านได้ทันทีโดยไม่มีข้อเสนอ ต้องบังคับชั้น 4 ที่ตัวรันเครื่องมือก่อน
  2. ถ้าออกคีย์ผ่านข้อเสนอ ข้อความผลไม่มี `rawKey` ⇒ จะได้คีย์ที่ไม่มีใครเห็น ต้องมีจอแสดงครั้งเดียว
  3. ทางเข้าแอปต้องไม่สร้าง kind `user` จากคำขอที่ยืนยันตัวด้วยคีย์

## แตะโค้ดเดิม (ผลของเว็บไม่เปลี่ยน)
- `settings-actions.ts` → ตรรกะย้ายไป `api-keys.ts` · ทดสอบปุ่มเว็บจริงทั้งออกและเพิกถอน (NK2B-WEB + HF-15)
- `timeline.ts` `timelineWindow` · `system-calendar.ts` `calendarMonthWindow` = สูตรช่วงของหน้าเว็บ **คัดลอก** เพราะ `src/app/app/**` นอกเขต (มีสองที่จนกว่าหน้าเว็บจะเรียกตัวนี้)
- `gen-kanban-api-docs.mts`: แก้คำอธิบายรหัส `human_confirmation_required` `person_required` ที่เคยเขียนว่า API นี้ไม่คืน

## โค้ดจริงต่างจากตาราง / REST เข้มกว่าเว็บ
1. ข้อ 8 ตารางไม่พูดถึงคีย์: ค่านี้อยู่ที่ `User.prefs` ใช้ทุกร้านของคนนั้น ⇒ คีย์ได้ 403 `person_required` ทั้งอ่านและตั้ง (ไม่งั้นคีย์อ่านของร้านหนึ่งปิดอีเมลแจ้งเตือนของเจ้าของคีย์ได้ทุกร้าน)
2. ข้อ 9 อ่าน: เว็บให้ทุกคนที่เข้าโมดูลได้ (`board.read`) ไม่ใช่เฉพาะผู้จัดการกฎ ⇒ ทำเท่าเว็บ แต่บอร์ดปลายทางที่ผู้เรียกมองไม่เห็นเป็น null + ชื่อใน `hiddenTargets` (หน้าเว็บส่ง id ไปถึงเบราว์เซอร์)
3. ข้อ 9 ตั้ง: service ตอบ 403 กับบอร์ดที่มองไม่เห็น ⇒ op ตรวจก่อนเป็น 404 เดียวกันทุกกรณี · ส่งคอลัมน์ต้องส่งบอร์ดคู่ · เปลี่ยนบอร์ดโดยไม่ส่งคอลัมน์ = ล้างคอลัมน์เดิม
4. ข้อ 10 รายการ: เว็บแสดงให้ทุกคนที่เข้าโมดูลได้ · op ต้องมี `board.member.manage` ตามตาราง (เข้มกว่า)
5. ข้อ 6 คีย์ไม่รู้ผู้ออก = 403 · `views.delete` เดิมลบมุมมองระบบได้อยู่แล้ว (ทดสอบแล้ว ไม่แก้)
6. ข้อ 4 รับ `q` ด้วย (หน้าเว็บรับพารามิเตอร์แต่ไม่ส่งเข้าตัวกรอง) · ข้อ 5 รับช่วงเอง ไม่เกิน 366 วัน
7. ข้อ 7 หมุน = danger (ต้อง confirm + reason) · ที่อยู่ไม่ลงตารางกันซ้ำ ⇒ ส่งซ้ำคีย์กันซ้ำเดิมได้ null ให้อ่านใหม่ด้วย GET
8. CSV: เว็บกันสูตรในเซลล์อยู่แล้ว (`csvRow`) ผลจึงเท่ากันทุกไบต์

## พบของเดิมบนเว็บ (ไม่ได้แก้)
- **เพดาน 20 มุมมองของหน้าภาพรวมไม่แยกร้าน** (`views.ts` `saveView`: นับด้วย `boardId: null` ไม่มี `tenantId`) ⇒ มุมมองทั้งทีมของทุกร้านนับรวมกัน ครบ 20 แล้วไม่มีร้านไหนบันทึกได้อีก · ส่วนตัวนับรวมข้ามร้านของคนเดียวกัน · อ่านจากโค้ด ไม่ได้รัน · ควรมีใบแก้
- `setIntegrations`: ส่ง `columnId` โดยไม่ส่ง `boardId` ไม่ถูกตรวจ ⇒ server action รับคอลัมน์ของที่อื่นไปเก็บได้ (จอเว็บส่งคู่เสมอ · op ปิดแล้ว)
- `zoomDays` ของไทม์ไลน์ได้ 43 สำหรับช่วง 42 วัน (คืนตามเว็บ)

## ผลตรวจ
| ตรวจ | ผล |
|---|---|
| typecheck | ผ่าน exit 0 (รันหลังแก้โค้ดและข้อสอบครั้งสุดท้าย) |
| `qc-kanban-native-k2b` | 56/56 · รอบแรก 54/55 เพราะข้อสอบคาด `zoomDays` = 42 ผิดเอง แก้ที่ข้อสอบ |
| `qc-kanban-native-k2a` | 119/119 |
| k1.15 | 30/30 |
| k2.12 · k3.9 | 12/13 (S4.4) · 12/13 (S4.2) |
| เพิ่มเอง: hf-apiv1-scope · k2.9 · k3.2 · k3.8 | 143/143 · 25/26 (S11.7) · 18/19 (S4.6) · 10/11 (S3.3) |
| เพิ่มเอง: k2.3 | 15/17 (S3.2 S3.6) |
| fitness | 72/72 |

- S4.4 S4.2 S11.7 S4.6 S3.3 S3.6 = นับภาพใน `.qc-shots` ที่ worktree นี้ไม่มี (act 0)
- K2.3-S3.2 = ข้อที่อ่านข้อความใน `TimelineView.tsx` + `package.json` เท่านั้น ห้ามมีชื่อ `dnd-kit` ฯลฯ · ทั้งสองไฟล์ไม่เปลี่ยนในงานนี้ · ไม่ได้รันข้อนี้ซ้ำบนโค้ดก่อนแก้

## ไม่ได้ทำ / ไม่ได้ตรวจ
- ไม่ได้รัน k2b บนโค้ดก่อนมี op · ไม่ได้ build · ไม่เปิดเบราว์เซอร์ · ไม่ได้ส่งอีเมลจริงเข้าที่อยู่ใหม่ (ตรวจด้วยตัวหาบอร์ดจากกุญแจ) · ไม่ได้ยิงพร้อมกัน · ไม่ได้วัดเวลา CSV/ภาพรวมกับบอร์ดใหญ่
- ฝั่งเว็บของ CSV/ไทม์ไลน์/ภาพรวม/ปฏิทินเทียบกับ service ที่หน้าเว็บเรียก ไม่ได้เรียก action/หน้าโดยตรง
- `/root/.claude/skills/shark-kanban-api/references/endpoints.md` (สกิลของเครื่อง นอก repo) ยังเป็นชุดเก่า · ชื่อหมวดไทยของ op ใหม่ใน `src/app/developers/kanban/page.tsx` (นอกเขต) ยังขึ้นเป็นคำอังกฤษ

## แถว A### → op (ทุกแถวที่เคย "ไม่มี")
| แถว | op | แถว | op |
|---|---|---|---|
| A010 A093 | `boards.timeline` | A112 A113 | `templates.cards.update` |
| A016 A047 | `automation.buttons.run` | A114 | `templates.cards.delete` |
| A017 | `boards.watch` `boards.unwatch` | A115 | `templates.cards.reorder` |
| A019 | `boards.saveAsTemplate` | A116 | `views.update` |
| A024 | `cards.createFromTemplate` | A117 | `views.reorder` |
| A030 | `columns.watch` `columns.unwatch` | A121 | `overview` |
| A033 A126 | `undo` | A122 | `views.system.create` |
| A083–A086 | `cards.bulk` | A123 | `views.system.list` `views.delete` |
| A087 | `cards.bulkArchive` | A128 | `watching.list` |
| A089 | `boards.export.csv` | A132 | `inbox.dismiss` |
| A101 | `boards.email.enable` | A133 | `calendar` |
| A102 | `boards.email.rotate` | A134 | `automation.runs.list` |
| A103 | `boards.email.get` | A136 · A139 | `automation.rules.update` · `.delete` |
| A111 | `fields.reorder` | A141 | `reports.export.csv` |
| A142 | `settings.notify.get` `.set` | A143 | `settings.integrations.get` `.set` |
| A144 | `settings.apiKeys.list` `.create` | A145 | `settings.apiKeys.revoke` |

ตัดตามมติ: A074–A076 A146 · ยังเหลือบางส่วน: **A071** ตัวค้นผู้ติดต่อเพื่อผูกการ์ด (`searchPartyForLinkAction`) ไม่มี op และไม่อยู่ในใบงาน K2a/K2b

## คำถามถึงผู้คุม
1. ข้อ 8: ยอมรับให้คีย์อ่าน/ตั้งค่าแจ้งเตือนไม่ได้เลยไหม
2. A071 จะเปิด op ค้นผู้ติดต่อไหม (ผลมีชื่อลูกค้า)
3. เพดานมุมมองที่ไม่แยกร้าน เปิดใบแก้บนเว็บไหม

ของกลางที่ต้องขอ: ทางเข้าแอปแบบคน (ข้อ 8 และ 10 ใช้ไม่ได้จนกว่าจะมี) + ตัวบังคับชั้น 4 กับ op อ่าน
