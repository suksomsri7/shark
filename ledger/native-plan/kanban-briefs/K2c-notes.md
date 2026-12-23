# K2c — บันทึกงาน (24 ธ.ค. 2569)

ครบทั้งส่วน ก (6 ข้อ) และส่วน ข (38 op) · ไม่มี migration · ไม่แตะไฟล์นอกเขต
commit: `8fea0a539` ข้อสอบ (แดง) → **ส่วน ก** `8fea0a539..d9f270dbb` → **ส่วน ข** `d9f270dbb..b373c565b`
ฐาน QC: `.env.qc` เดิมของ worktree นี้ (`ep-frosty-lab`) — เทียบแล้ว migration ครบ 290 เท่าโฟลเดอร์ใน repo และเท่าฐานของ worktree ฐาน จึงไม่ได้สลับ

## ส่วน ก
ไฟล์ย่ออยู่ใต้ `src/lib/modules/kanban/` · "ข้อเสนอ" = คนกดยืนยันข้อเสนอของ AI/MCP

| ข้อ | แก้อย่างไร | ที่ | ข้อสอบ | กรณีที่ผลเปลี่ยนสำหรับผู้เรียกเดิม |
|---|---|---|---|---|
| ก1 | ตรวจ EDITOR ของบอร์ดของการ์ดใน op · มองไม่เห็น = ไม่มีจริง | `api/ops/cards.ts:386` · `api/guards.ts:37` | A1.1–A1.4 | ข้อเสนอ: ผู้ดูบอร์ด 200 → 403 · คนนอกบอร์ดลับ 200 → 404 · **คีย์: ไม่เปลี่ยน** |
| ก2 | เหมือน ก1 + คนต้องมี `kanban.label.manage` เท่าปุ่มเว็บ | `api/ops/cards.ts:412-415` | A2.1–A2.5 | ข้อเสนอ: เหมือน ก1 และคนที่มีแค่ `card.update` 200 → 403 · **คีย์: ไม่เปลี่ยน** (มีแค่ `card.update` ยังทำได้) |
| ก3 | หาบอร์ดของคอลัมน์ก่อนสร้าง | `api/ops/cards.ts:151-164` · `members.ts` `boardOfActiveColumn` | A3.1–A3.4 | คำตอบ 422/404 เดิม แต่ไม่มีการ์ดค้าง · ข้อเสนอที่ชี้คอลัมน์ของบอร์ดที่คนนั้นมองไม่เห็น 422 → 404 (ไม่บอกว่ามีบอร์ดลับ) |
| ก4 | ที่มาตามช่องทาง (`actorVia`) | `api/ops/cards.ts:176` | A4.1 | แอป `AUTOMATION` → `MANUAL` · ข้อเสนอ `AUTOMATION` → `AI` · **คีย์: เดิม** · กฎอัตโนมัติที่มีเงื่อนไข "ที่มา = กฎอัตโนมัติ" จะไม่จับการ์ดจากข้อเสนออีก |
| ก5 | op: ข้อความ/markdown ย่อ → `renderDescription` · มีแท็ก HTML → `sanitizeDescription` (ทั้งสร้างและแก้) · service `createCard` ล้างซ้ำทุกผู้เรียก | `sanitize.ts:109` · `api/ops/cards.ts:171` `:208` · `service.ts:538` | A5.1–A5.4 | **คีย์เปลี่ยน**: ข้อความธรรมดาถูกเก็บเป็น `<p>…</p>` แบบเว็บ (เดิมเก็บดิบ) ⇒ คำตอบของ create/update และ `boards.get` / `cards.list` / `cards.get` เป็น HTML · `cards.detail` ยังคืนข้อความเดิม · `<b@c.co>` ไม่หายแล้ว |
| ก6 | ตรวจก่อนเขียนใน `cards.create` | `api/ops/cards.ts:165` | A6.1 A6.2 | **คีย์และข้อเสนอเปลี่ยน**: สร้างการ์ดมอบหมายคนนอกร้าน/id ไม่มีจริง/คำเชิญที่ยังไม่ตอบรับ 200 → 422 ไม่มีการ์ดเกิด · op อื่นที่รับผู้รับผิดชอบตรวจอยู่แล้ว (ยิงยืนยันครบ: assignees.set · bulk · createFromTemplate · checklist-items create/update · automation.rules.create) |

- รอบแดงบนโค้ดเดิม: 8/21 แล้วหยุดที่ข้อสอบส่วน ก เพราะข้อสอบเรียกชื่อช่องแจ้งเตือนผิดเอง (แก้แล้ว) · ข้อที่แดงคือ "ช่องต้องปิด" ของทุกข้อ · A3.3 แดงเพราะลายนิ้วมือไปนับงานเบื้องหลัง แก้ที่ข้อสอบ · ข้อ "ของเดิมยังได้ผลเดิม" เขียวตั้งแต่โค้ดเดิม
- รอบแดงของส่วน ข รันบนโค้ดที่แก้ส่วน ก แล้ว: 20/64 (ทุก op ใหม่ = 404)
- guard ในตารางไม่ได้ถอด · แก้ข้อความของ guard ทั้งสามให้บอร์ดลับ = ไม่มีจริง ทุกตัวอักษร (เดิมต่างกัน)

## ส่วน ข — เปิด 38 · ปิดเพิ่ม 0 · ยังไม่ตัดสิน 0
ตารางรวม: เปิด 120 · ปิด 6 · ยังไม่ตัดสิน 0 / 126 · `…/` = `src/app/app/sys/[id]/kanban/` · ชื่อไฟล์อื่น = `src/lib/modules/kanban/`

| op | ผล | หลักฐานเว็บ | ตัวกัน / ต่างจากเว็บ | ข้อสอบ |
|---|---|---|---|---|
| `automation.buttons.run` | เปิด | `automation-actions.ts:128 runButtonAction` | op เข้มกว่าเว็บ (ตัวสะท้อน 409) | K2C-B.automation.buttons.run |
| `automation.rules.update` | เปิด | `automation-actions.ts:72 updateRuleAction` | service: ผู้ดูแลบอร์ด + ติ๊กสิทธิ์กฎชัด ๆ (ผู้จัดการไม่ได้เอง) | K2C-B.automation.rules.update |
| `automation.rules.delete` | เปิด | `automation-actions.ts:102 deleteRuleAction` | เหมือนบน · confirm + reason | K2C-B.automation.rules.delete |
| `automation.runs.list` | เปิด | `…/automation/page.tsx:34 canManageAutomation` | เหมือนบน | K2C-B.automation.runs.list |
| `boards.email.get` | เปิด | `actions.ts:2168 ensureEmailKeyAction` | เข้มกว่าหน้าเว็บ: ต้องจัดการสมาชิกได้ด้วย | K2C-B.boards.email.get |
| `boards.email.enable` | เปิด | `actions.ts:2168 ensureEmailKeyAction` | ที่อยู่ไม่เก็บในตารางกันซ้ำ | K2C-B.boards.email.enable |
| `boards.email.rotate` | เปิด | `actions.ts:2185 rotateEmailKeyAction` | เหมือนบน · confirm + reason | K2C-B.boards.email.rotate |
| `boards.export.csv` | เปิด | `actions.ts:1419 exportBoardCsvAction` | - | K2C-B.boards.export.csv |
| `boards.saveAsTemplate` | เปิด | `…/b/[boardId]/page.tsx:97 getBoardView` | action ไม่ตรวจคีย์ชั้น 1 ⇒ อ้างหน้าที่ปุ่มอยู่ · service: ผู้ดูแลบอร์ด | K2C-B.boards.saveAsTemplate |
| `boards.timeline` | เปิด | `…/b/[boardId]/page.tsx:178 listBoardTimeline` | - | K2C-B.boards.timeline |
| `boards.watch` | เปิด | `actions.ts:1568 watchAction` | - | K2C-B.boards.watch |
| `boards.unwatch` | เปิด | `actions.ts:1586 unwatchAction` | - | K2C-B.boards.unwatch |
| `columns.watch` | เปิด | `actions.ts:1568 watchAction` | - | K2C-B.columns.watch |
| `columns.unwatch` | เปิด | `actions.ts:1586 unwatchAction` | - | K2C-B.columns.unwatch |
| `watching.list` | เปิด | `…/my-tasks/page.tsx:26 myTasksOverview` | - | K2C-B.watching.list |
| `calendar` | เปิด | `…/calendar/page.tsx:37 canReadKanban` | - | K2C-B.calendar |
| `overview` | เปิด | `…/overview/page.tsx:49 canReadKanban` | - | K2C-B.overview |
| `cards.bulk` | เปิด | `actions.ts:1386 bulkUpdateAction` | op ปฏิเสธทั้งคำสั่ง | K2C-B.cards.bulk |
| `cards.bulkArchive` | เปิด | `actions.ts:1386 bulkUpdateAction` | เหมือนบน · confirm + reason | K2C-B.cards.bulkArchive |
| `cards.createFromTemplate` | เปิด | `actions.ts:1886 createCardFromTemplateAction` | - | K2C-B.cards.createFromTemplate |
| `templates.cards.update` | เปิด | `actions.ts:1921 updateCardTemplateAction` | - | K2C-B.templates.cards.update |
| `templates.cards.delete` | เปิด | `actions.ts:1947 deleteCardTemplateAction` | - | K2C-B.templates.cards.delete |
| `templates.cards.reorder` | เปิด | `actions.ts:1967 reorderCardTemplatesAction` | ต้องส่งครบทุก id | K2C-B.templates.cards.reorder |
| `fields.reorder` | เปิด | `actions.ts:1812 reorderFieldsAction` | ต้องส่งครบทุก id | K2C-B.fields.reorder |
| `inbox.dismiss` | เปิด | `actions.ts:2057 dismissInboxAction` | เฉพาะของตัวเอง | K2C-B.inbox.dismiss |
| `reports.export.csv` | เปิด | `actions.ts:1444 exportReportCsvAction` | service: เจ้าของร้านหรือติ๊กสิทธิ์รายงานชัด ๆ | K2C-B.reports.export.csv |
| `undo` | เปิด | `actions.ts:1308 undoAction` | เฉพาะเจ้าของ token | K2C-B.undo |
| `views.update` | เปิด | `actions.ts:1666 updateViewAction` | - | K2C-B.views.update |
| `views.reorder` | เปิด | `actions.ts:1710 reorderViewsAction` | id ที่มองไม่เห็น = 404 | K2C-B.views.reorder |
| `views.system.list` | เปิด | `…/overview/page.tsx:73 listViews` | - | K2C-B.views.system.list |
| `views.system.create` | เปิด | `actions.ts:1638 saveViewAction` | ทั้งทีม = เจ้าของร้าน | K2C-B.views.system.create |
| `settings.notify.get` | เปิด | `…/settings/page.tsx:42 getUserPreferences` | เฉพาะของตัวเอง | K2C-B.settings.notify.get |
| `settings.notify.set` | เปิด | `…/settings/page.tsx:73 NotifyPrefs` | เฉพาะของตัวเอง | K2C-B.settings.notify.set |
| `settings.integrations.get` | เปิด | `actions.ts:2203 loadIntegrationsAction` | ปลายทางที่มองไม่เห็น = null | K2C-B.settings.integrations.get |
| `settings.integrations.set` | เปิด | `actions.ts:2144 setIntegrationsAction` | ผู้ดูแลของบอร์ดปลายทาง | K2C-B.settings.integrations.set |
| `settings.apiKeys.list` | เปิด | `…/settings/page.tsx:81 ApiKeysPanel` | guard `keyManager()` เข้มกว่าเว็บ | K2C-B.settings.apiKeys.list |
| `settings.apiKeys.create` | เปิด | `…/settings/page.tsx:84 createKanbanApiKeyAction` | guard `keyManager("api.key.create")` + ตรวจซ้ำใน op | K2C-B.settings.apiKeys.create |
| `settings.apiKeys.revoke` | เปิด | `…/settings/page.tsx:85 revokeKanbanApiKeyAction` | guard `keyManager("api.key.revoke")` + ตรวจซ้ำใน op · confirm + reason | K2C-B.settings.apiKeys.revoke |

ทุกแถวตรวจ: คนที่สิทธิ์ต่ำสุดที่ปุ่มให้ = ทำได้และผลในฐานตรง · คนที่ปุ่มไม่ให้ = 403 · op ที่ชี้ของบนบอร์ด: บอร์ดลับ = ร้านอื่น = ไม่มีจริง (404 เดียวกัน) · ลายนิ้วมือ 25 ตาราง/ชุดไม่เปลี่ยนหลังถูกปฏิเสธ

**`settings.apiKeys.create` เปิด** เพราะตรวจแล้วว่าคีย์ดิบไม่ถูกเก็บ: ประตูเก็บคำตอบของงานเขียนไว้ตอบซ้ำจริง แต่ `withIdempotency` ตัดช่องใน `replaySecrets` (`rawKey`) ออกก่อนเขียนลงตาราง · ข้อสอบ B1.2 ค้นค่าจริงใน กันซ้ำ/บันทึกตรวจสอบ/ประวัติ/เหตุการณ์/แจ้งเตือน/แถวคีย์ ไม่พบ · ผลต่อจอ: เน็ตหลุดก่อนได้คำตอบ = ตอบซ้ำได้ `rawKey: null` ต้องเพิกถอนแล้วออกใหม่

**หลักฐานของ `settings.apiKeys.*` ชี้หน้าตั้งค่า ไม่ชี้ server action**: action ตรวจสิทธิ์ผ่าน `gate()` ซึ่ง APPGW-18 อ่านไม่ออก (อ่านได้เฉพาะ `assertKanbanCan` / `scope`) ⇒ ใช้ `can: board.read` เท่าหน้าเว็บ แล้วบังคับสองชั้นจริงด้วย guard + ในตัว op · คนไม่มีสิทธิ์ได้ 403 `forbidden` แทน `scope_missing`

## ผลตรวจ
| ตรวจ | ผล |
|---|---|
| typecheck | exit 0 (รอบแรก heap หมดเพราะไม่ได้ตั้ง `NODE_OPTIONS`/`ISO_MEM` รันใหม่ผ่าน) |
| `qc-kanban-native-k2c` | 68/68 (รอบก่อนหน้า 66/68: การ์ดสะท้อนที่ข้อสอบสร้างเองค้างบนบอร์ดหลัก แก้ที่ข้อสอบ) |
| k2a · k2b | 119/119 · 64/64 |
| `qc-app-gateway` | 78/78 |
| k1.15 · k2.12 · k3.9 | 30/30 · 12/13 (S4.4) · 12/13 (S4.2) |
| `qc-ai-kanban-board` | 3/3 — ชุดนี้ทดสอบแค่สร้างบอร์ด **ไม่ครอบ ก1 ก2** · ทางข้อเสนอของ ก1 ก2 อยู่ใน k2c |
| fitness | 74/74 |
| เพิ่มเอง: k3.5 · hf-apiv1-scope · k1.6 | 20/21 (S6.4) · 143/143 · 20/20 |

ข้อที่ล้มทั้งสามนับภาพใน `.qc-shots` ที่ worktree นี้ไม่มี (act 0) เหมือนรอบก่อน

## ไม่ได้ทำ / ไม่ได้ตรวจ
- ทางข้อเสนอทดสอบด้วย `userActor` + `runOpAsActor` (ตัวที่ `proposals.ts` เรียก) ไม่ได้สร้างแถวข้อเสนอแล้วกดยืนยันจริง
- ไม่ได้เรียก server action ของเว็บเทียบ · ไม่ build · ไม่เปิดเบราว์เซอร์ · ไม่ได้ยิงพร้อมกัน · ไม่ได้ทดสอบปุ่มอัตโนมัติชนิดเว็บฮุค/อนุมัติผ่านแอป
- การ์ดเก่าที่เก็บ `description` ดิบไว้แล้วไม่ได้ล้าง ⇒ `boards.get` / `cards.list` ยังคืนค่าดิบของการ์ดเก่าได้
- ผู้จัดการที่คุมสาขาของบอร์ด (บอร์ดผูกสาขา) ไม่มีในข้อสอบชุดนี้

## พบของเดิม (ไม่ได้แก้)
- ปุ่มสร้างการ์ดบนเว็บ (`createCardAction` / `updateCardAction`) ยังไม่ตรวจว่าผู้รับผิดชอบเป็นคนในร้าน — ยิง action ตรงได้
- `cards.create` ที่ส่ง `labels` ทางข้อเสนอ ไม่ตรวจ `kanban.label.manage` (ทางแอปตารางกันแล้ว)
- เพดานมุมมองนับข้ามร้าน (W3 เดิม) เปิดถึงแอปด้วยผ่าน `views.system.create` · ออกคีย์สิทธิ์เกินตัวเองได้เท่าเว็บ
- หลังการ์ดบนเว็บเอา HTML ที่เก็บไว้ใส่ช่องแก้ไข แล้ว `renderDescription` ซ้ำ ⇒ แก้รอบสองน่าจะเห็นแท็กเป็นตัวหนังสือ (อ่านจาก `CardBack.tsx` ไม่ได้ลอง) · จอ native ต้องส่งค่าที่อ่านมา หรือข้อความล้วน อย่างใดอย่างหนึ่ง

## คำถามถึงผู้คุม
1. ก4: ข้อเสนอใช้ `AI` ถูกไหม หรือต้องการ `MANUAL` เหมือนแอป
2. ก5: ยอมรับให้คีย์ได้ HTML กลับจากข้อความธรรมดาไหม (ใบงานสั่งให้เท่าเว็บ แต่ผู้เชื่อมต่อที่อ่าน `description` ดิบจะเห็นต่าง)
3. `cards.bulkArchive` ทางแอปใช้ `card.update` เท่าเว็บ ขณะที่ `cards.archive` ใช้ `card.delete` — ถ้าจะแก้ช่องเดิมของเว็บ ให้แก้ตารางพร้อมกัน

## แจ้งฐาน
- **ก1–ก3 ปิดที่ op แล้ว** ถอด guard `cardEditor` (2 แถว) และ `columnOfBoard` (1 แถว) ได้ · ต้องคง `can: kanban.label.manage` และ `fields` ของ `cards.create` ไว้
- ก4–ก6 ปิดแล้ว · เหลือ `nameOfCard` ใน `src/lib/ai/kanban-ops.ts`
- APPGW-18 ควรอ่าน `gate(…, "api.key.*")` ของ `settings-actions.ts` ได้ จะได้ย้ายแถว `settings.apiKeys.*` ไปใช้ `requires` (ถูกปฏิเสธที่ประตูก่อนจองรหัสกันซ้ำ)
- CONTRACT 8.1: สถานะ kanban เป็น เปิด 120 · ปิด 6 · หมายเหตุเรื่องป้ายที่มา `AUTOMATION` ปิดแล้ว · หมายเหตุห้ามเรนเดอร์ `description` เป็น HTML ให้คงไว้ (การ์ดเก่า)
