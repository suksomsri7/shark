# C8 — ช่องชื่อพนักงานในคำตอบของคำสั่ง CRM ไม่มีอีเมลพนักงาน

ฐาน `4e2b1f22d` (C6) · ไม่มี migration · ไม่แตะแกนกลาง/หน้าเว็บ/แอป · รูปร่างคำตอบ (ชื่อช่อง ชนิด) ไม่เปลี่ยน

## จุดที่รั่ว (`M` = `src/lib/modules/crm`)

"แทนชื่อ" = พนักงานไม่ได้ตั้งชื่อแล้วบริการใส่อีเมลให้เอง · "ตั้งเอง" = พนักงานตั้งชื่อเป็นอีเมล
ก่อนแก้: คีย์ operate/admin เห็นเต็ม · คีย์ readonly และเครื่องมือ MCP/ผู้ช่วยเห็น `z***@โดเมนจริง` (โดเมนรั่ว) · แอปเห็น "ผู้ใช้" อยู่แล้ว

| op | ช่อง | ต้นทาง | แบบ |
|---|---|---|---|
| `deals.get` | `owner.name` `collaborators[].name` `history[].byName` `timeline[].detail` (แถว STAGE/CREATED) | `M/deals.ts:1980 userNames` ← `getDeal360` | แทนชื่อ + ตั้งเอง |
| `deals.list` `deals.board` `deals.stale.list` | `ownerName` ของการ์ด | `M/deals.ts:2010 toCards` | แทนชื่อ + ตั้งเอง |
| `deals.forecast` (`groupBy=owner`) | `rows[].label` | `M/deals.ts:2227` | แทนชื่อ + ตั้งเอง |
| `contacts.list` `contacts.search` `search` | `ownerName` | `M/contacts.ts:1852 ownerNames` | แทนชื่อ + ตั้งเอง |
| `contacts.export` | คอลัมน์ "ผู้ดูแล" ใน CSV (คีย์ admin) | `M/contacts.ts:2753` | แทนชื่อ + ตั้งเอง |
| `contacts.get` `companies.get` | `owner.name` | `M/contacts.ts:1665` `M/companies.ts:1371` | ตั้งเอง |
| `activities.*` `calendar.list` | `ownerName` | `M/activities.ts:856` | ตั้งเอง |
| `reports.get` (reps · activities · forecast แยกคน) | `rows[].label` | `M/reports.ts:364 userLabels` | ตั้งเอง |
| `reports.export.get` | CSV ของรายงานข้างบน + รายชื่อดีลในพยากรณ์ (คีย์ admin) | `M/reports.ts` `toCsv` `forecastDealLines` | ตั้งเอง |
| `quotas.*` | `name` ของแถว `ownerType: USER` | `M/quotas.ts:458` | ตั้งเอง |
| `commissions.*` · `emails.userSettings.*` | `userName` | `M/commissions.ts:2072` · `M/emails.ts:608` | ตั้งเอง |

ไม่รั่ว: `deals.get.approvals` และ `deals.owners.list` (C2b/C2a ปิดแล้ว) · เว็บฮุค (payload ที่ `M` ส่งไม่มีช่องชื่อพนักงาน — ดูจากโค้ด) · พอร์ทัลลูกค้า (ไม่อ่านชื่อพนักงาน)

## ที่แก้

- `M/staff-name.ts` (ใหม่) — `shownStaffName` ย้ายมาจาก `deals.ts` (กติกา C2b เดิม: ไม่มีชื่อ หรือมี `@` = "ผู้ใช้") · `withoutStaffEmail` ย้ายมาจากตัวกรองประตูแอปและเพิ่ม `userName` กับแถวโควตา
- `M/api/serialize.ts present()` เรียก `withoutStaffEmail` ให้ทุก op ทุกผู้เรียก **ก่อน**ปิดบังเบอร์/อีเมล ⇒ ช่องเดิมตอบตรงกับ `approvals[]` ทุกทาง · `app-view.ts` เลิกมีสำเนาของตัวเอง
- `label` ของรายงาน/พยากรณ์แยกคน แก้ที่ op เพราะชื่อช่องกว้างเกินจะจับจากรูปคำตอบ
- CSV: `exportContacts` รับวิธีแสดงชื่อจาก op · ไฟล์รายงานปิดเมื่อผู้ขอเป็นคีย์ (คนกดเองจากเว็บได้ไฟล์เหมือนเดิม)

## ทำไมปิดที่ชั้นคำตอบ และปิดทุกผู้เรียก

- หน้าเว็บเรียก `getDeal360` `listDeals` `listContacts` `exportContacts` ฯลฯ ตรง ๆ ⇒ แก้ที่บริการ = หน้าเว็บเปลี่ยน · ข้อ S3.3 ยืนยันว่าบริการยังคืนอีเมลเหมือนเดิม
- ไม่แยกตามชนิดผู้เรียกแบบเบอร์โทร: คีย์และ MCP ต้องไม่เห็น ส่วนแอปเห็น "ผู้ใช้" มาตั้งแต่ C2a ⇒ ค่าเดียวกันทุกทาง จอแอปไม่เปลี่ยน
- ช่องที่ร้านกรอกเอง (`fields` `values` `sourceDetail`) ไม่ถูกแตะ แม้ชื่อช่องตรงกัน เช่น วัตถุสัตว์เลี้ยงมีช่อง `ownerName` — เดิมตัวกรองของแอปแทนค่าในนั้นด้วย

## ต่างจากเดิมเล็กน้อย

- ชื่อที่มี `@` แต่ไม่ใช่อีเมลล้วน (เช่น "นก @สาขา2") = "ผู้ใช้" ทุกทาง ตามกติกา C2b (เดิมแอปปิดเฉพาะที่เป็นอีเมลล้วน)
- พนักงานที่ตั้งชื่อเท่ากับส่วนหน้า @ ของอีเมลตัวเองยังแสดงชื่อนั้น (แยกจากชื่อเล่นไม่ได้)
- ส่งออกลูกค้าซ้ำด้วย `Idempotency-Key` เดิมภายในอายุของรหัส ได้คำตอบที่เก็บไว้ก่อนขึ้นใบนี้ · ไฟล์รายงานที่สร้างเสร็จก่อนขึ้นใบนี้ไม่ถูกแก้ย้อนหลัง

## ข้อค้นพบ (ไม่ได้แก้)

1. `src/lib/ai/tools-kanban.ts:162` เครื่องมือบอร์ดงานตอบ `ผู้รับงาน: name ?? email` — รั่วแบบเดียวกัน นอก CRM
2. `src/lib/api/payload-detail.ts:226` การ์ดยืนยันแสดงชื่อพนักงานตามที่ตั้ง ⇒ คนที่ตั้งชื่อเป็นอีเมลยังโผล่บนการ์ดของ AI (คนไม่มีชื่อไม่รั่ว)
3. `emails.userSettings.get` · `emails.routing.get` คืนที่อยู่อีเมลที่ตั้งไว้ (`fromAddr` `replyToAddr` `copyToAddr`) ซึ่งอาจเป็นอีเมลพนักงาน — ช่องอีเมลตั้งใจ มี `crm.email.settings` คุม

## ข้อสอบ `scripts/qc-crm-native-c8.mts` (20 ข้อ)

พนักงาน 3 แบบ (ไม่มีชื่อ · ชื่อเป็นอีเมล · มีชื่อ) เป็นเจ้าของ/ผู้ร่วม/ผู้กระทำ · ค้นอีเมลส่วนหน้า @ และโดเมนในคำตอบทั้งก้อน · คีย์ 3 ชุด · เครื่องมือ MCP · ประตูแอป · บริการของเว็บ · กวาดทุก op GET ของทะเบียน

ผล: หลังแก้ 20/20 · โค้ดก่อนแก้ (`4e2b1f22d` + ข้อสอบชุดนี้) 3/20 — ผ่านเฉพาะประตูแอป หน้าเว็บ และเก็บกวาด
กวาด 73 คำขอ (ทุก op GET) ตอบ 200 = 65 · อีก 8 ตอบ 404 เพราะร้านทดสอบไม่มีข้อมูล: `records.list` `records.get` `objects.schema.get` `emails.thread.get` `sequences.get` `sequences.stats` `tracking.links.stats` และ `reports.export.get` (ตัวหลังตรวจจริงใน S2.5)
คำอธิบาย op ไม่มีที่ใดบอกว่าช่องชื่ออาจเป็นอีเมล ⇒ ไม่แก้ `docs/api/CRM-API.md`
