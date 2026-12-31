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

## รอบ R1 (รีวิว `276cb548c`)

กติกาชื่อเปลี่ยนเป็น: ไม่มีชื่อ หรือมี `@` ที่มีอักขระติดทั้งสองข้าง (`a@b`) = "ผู้ใช้" · "นก @สาขา2" คงเดิมทุกทาง รวมแอป — แทนที่ข้อความ "มี `@` = ผู้ใช้" ข้างบน

### M1 — ข้อความที่เครื่องมือเขียนประกอบจากชื่อพนักงาน

แก้จุดเดียวที่ `M/api/tools.ts visibleNames()`: ชื่อทุกแถวที่มาจากตารางพนักงานผ่าน `shownStaffName` ⇒ หัว (`publicHead`) การ์ด และการ์ดที่ถูกแก้ก่อนอนุมัติ (`summarizeCrmPayload`) ตรงกัน
ไล่จากสคีมาของเครื่องมือเขียนทุกตัว: ที่รับรหัสพนักงานมี 11 ตัว

| เครื่องมือ | ช่อง | ก่อนแก้ อีเมลอยู่ที่ |
|---|---|---|
| `crm_assign` `crm_set_company_owner` | `userId` | **หัวที่กลับถึง AI ภายนอก** + การ์ด |
| `crm_create_lead` `crm_create_company` `crm_create_deal` `crm_reassign_deal` `crm_create_record` | `ownerUserId` (ดีลมี `collaboratorUserIds` ด้วย) | การ์ด |
| `crm_set_quota` | `ownerId` | การ์ด |
| `crm_create_assignment_rule` · `crm_log_activity` (`attendees`) | `userIds` | การ์ด |
| `crm_update_activity` · `crm_log_activity` (`mentions`) | `mentions` | ไม่รั่ว (ช่องนี้ไม่ถูกแปลงเป็นชื่อ) |

คอลัมน์ก่อนแก้: เห็นจากการรันจริงที่ `crm_assign` `crm_create_lead` `crm_create_company` · ตัวอื่นอ่านจากโค้ด (ผลรันถูกตัดท้าย) · หลังแก้ รันครบ 11 ตัว

ผลข้างเคียง: คนที่อนุมัติการ์ดเห็น "ผู้ใช้" แทนอีเมล เมื่อพนักงานตั้งชื่อเป็นอีเมล

### M2 — `fromName` ของจดหมายขาออก

`withoutStaffEmail` ปิด `fromName` เฉพาะแถว `direction: "OUT"` และเฉพาะรูปอีเมล · ขาเข้าและชื่อร้าน ("ร้าน @ภูเก็ต") คงเดิม · บริการและหน้าเว็บไม่เปลี่ยน
op อีเมลอื่น: รายการเธรด · ส่ง · ส่งกลุ่ม · ตั้งเวลา · ร่าง ไม่คืนช่องผู้ส่ง · `fromName` ใน `emails.userSettings.*` / `emails.routing.*` เป็นค่าที่ตั้งเองและส่งกลับมาบันทึกได้ (แทนค่า = เขียนทับของจริง) มี `crm.email.settings` คุม ⇒ ไม่แตะ
ถ้าร้านตั้งชื่อผู้ส่งติดกันแบบ "ร้าน@ภูเก็ต" จดหมายขาออกจะแสดง "ผู้ใช้" ในคำตอบ (แยกจากอีเมลไม่ได้)

### ข้อสอบ

26 ข้อ: หลังแก้ 26/26 · โค้ด `8660aa7be` 22/26 (ล้ม R1.1 R1.3 R1.5 S4.1) · R1.1 ดึงรายชื่อเครื่องมือจากสคีมาสด ⇒ เครื่องมือใหม่ที่รับรหัสพนักงานแล้วไม่มีตัวอย่างในข้อสอบจะล้ม
S4 สร้างระเบียน ลำดับ ลิงก์ และเธรดเพิ่ม: op GET ทั้ง 59 ตัวตอบ 200 (73/73 คำขอ) · ตัวที่ไม่ใช่ 200 ทำให้ S4.2 ล้ม ไม่นับว่าไม่รั่วอีก — แทนตัวเลขกวาดข้างบน

### `staff-name.ts` พร้อมย้ายไปของกลาง

ไม่มี import ใด ๆ · รับสตริง/อ็อบเจกต์ธรรมดา · ป้าย "ผู้ใช้" อยู่ในไฟล์
ส่งออก: `shownStaffName(name)` · `withoutStaffEmail(value)` · `withStaffLabels(report)`
ข้อควรรู้: `withoutStaffEmail` รู้จักชื่อช่องในคำตอบของ CRM (`ownerName` `byName` `userName` `owner` `collaborators` · แถว STAGE/CREATED · `ownerType: USER` · `direction: OUT`) — ห้องอื่นใช้ `shownStaffName` ตรง ๆ ปลอดภัยกว่า

### ไม่แก้ (ผู้คุมส่งต่อ)

- L3: พนักงานไร้ชื่อหลายคนใน CSV ลูกค้าเป็น "ผู้ใช้" เหมือนกัน แยกคนไม่ได้ (ตามเจตนาของใบ)
- `src/lib/ai/tools-kanban.ts` (ผู้รับงาน และข้อความ "มีพนักงานหลายคนที่ตรง" คืน `name ?? email`)
- `src/lib/api/payload-detail.ts:226` (โมดูลอื่นที่ใช้การ์ดเดียวกัน — ของ CRM ปิดแล้วที่ M1)
- `emails.userSettings.get` · `emails.routing.get`
- `src/lib/modules/member/profile.ts:413` (`name ?? email` ในข้อมูลสมาชิก 360)

ด่าน R1: typecheck · fitness ผ่าน · `qc-crm-c2.11` (อีเมล/เธรดผ่าน REST) `qc-crm-native-c6` `c2b` `c2a` `qc-crm-ai-coverage` `qc-crm-c1.10` ผ่านครบ
