# C4 — บันทึกส่งงาน (วันนี้ · ลูกค้า · ลูกค้ารายคน · บริษัท · บันทึกสาย · เพิ่มลูกค้า/งาน)
25–26 ธ.ค. 2569 · สาขา `wip/native-crm-c3` · JS ล้วน ไม่มีไลบรารี/โมดูล native ใหม่ (ส่งแบบ OTA ได้)

🔴 **ยังไม่เคยเห็นจอเหล่านี้ทำงาน** — ไม่ได้รันบน Expo web ไม่ได้ลองเครื่องจริง ไม่ได้ยิง API จริง ไม่ได้ถ่ายภาพ · ตรวจแล้วแค่: ชนิดแอป (`typecheck-app`) · ข้อสอบตรรกะ 39 กลุ่ม (เดิม 28 + ใหม่ 11) · รูปคำตอบอ่านจากโค้ดเซิร์ฟเวอร์ใน worktree นี้ (`ops/contacts.ts` `ops/companies.ts` `ops/activities.ts` `ops/native-records.ts` `contacts-shared.ts` `companies-shared.ts` `app-access.ts` `app-view.ts`)

## ทางเข้าและเส้นทาง (ต่างจาก C3)
| เส้นทาง | จอ |
|---|---|
| `/crm/n` | **วันนี้ = หน้าแรกของโซน** (มติเจ้าของ) |
| `/crm/n/deals` | จอดีล (ย้ายจาก `n/index.tsx` ด้วย `git mv` — เนื้อเดิม แก้แค่แถบแท็บ + เปิดผู้ติดต่อ) |
| `/crm/n/customers` | ลูกค้า (คน/บริษัท) |
| `/crm/n/c/[contactId]` · `/crm/n/co/[companyId]` | ลูกค้ารายคน · บริษัท (โทรศัพท์เต็มจอ · แท็บเล็ตจากแท็บลูกค้า = แผงเลื่อนจากขวา) |
| `/crm/n/d/[dealId]` · `/crm/n/new-deal` | เดิม (new-deal รับ `?cid=&cn=` = เลือกลูกค้าไว้ให้) |
ถอยกลับของจอดีล/ดีลใหม่ที่เดิม `replace("/crm/n")` เปลี่ยนเป็น `/crm/n/deals` · `n/_layout.tsx` ใส่ `CallHost` (แผ่นบันทึกสายชั้นเดียวของโซน)

## โครงไฟล์ที่เพิ่ม/แก้ (`apps/mobile/src/features/crm/` ยกเว้นระบุ)
| กลุ่ม | ไฟล์ |
|---|---|
| ตรรกะล้วน (มีข้อสอบ) | `pagedSearch.ts` (ค้นหน่วง/ยกเลิก/หน้าถัดไป) · `todayStore.ts` (วันนี้ + ติ๊กหน่วงส่ง) · `entityStore.ts` (จอรายตัว · มองไม่เห็นแล้ว) · `callStore.ts` (สายที่รอบันทึก) · `leadFlow.ts` (เจอซ้ำ) · `customers.ts` (ของฉัน/ทั้งทีม) · `todayCount.ts` (เลขบนแท็บ) |
| แก้ของ C3 | `whose.ts` (ข้อ 9) · `net.ts` (`withDeadline` รับสัญญาณยกเลิกจากผู้เรียก) · `api.ts` (`crmApi` เพิ่ม 28 คำสั่ง · `resolveHome`) · `wire.ts` (ตัวแปลงคำตอบชุดใหม่ ที่เดียวกับเดิม) · `bus.ts` (ชนิดข้อความใหม่) · `format.ts` · `sheets.tsx` (`screen: string` · `WhoseSheet` รับ `title`) · `strings.ts` + `strings2.ts` (ข้อความ th/en ชุด C4) · `DealBody.tsx` (ข้อ 10) |
| hooks | `useHome.ts` · `useToday.ts` · `useCustomers.ts` · `useEntity.ts` · `useContact.ts` · `useCompany.ts` · `useNav.ts` (ทางไปจอ + `useDial`) |
| จอ/แผ่น | `TabBar.tsx` · `cards.tsx` · `sheetKit.tsx` · `ContactBody.tsx` · `ContactSheets.tsx` · `CompanyBody.tsx` · `CompanySheets.tsx` · `LeadSheets.tsx` + `LeadSheetsHost.tsx` · `NewTaskSheet.tsx` · `CallHost.tsx` |
| จอ (`apps/mobile/app/(app)/crm/n/`) | `index.tsx` (วันนี้) · `deals.tsx` · `customers.tsx` · `c/[contactId].tsx` · `co/[companyId].tsx` · `_layout.tsx` · `new-deal.tsx` + `d/[dealId].tsx` (แก้เล็ก) |
| ข้อสอบ | `__logic__/crm-c3-logic.mjs` (ชื่อไฟล์เดิม) |
ใช้แบบแผน C3 เดิมทั้งหมด: ตัวเรียก `crmApi` ที่เดียว · `wire.ts` ที่เดียว · `Live` (กันผลเก่าทับ) · `useBar`/`UndoBar` · `CrmSheet` · `DealPanel` (แผงขวา) · `saveOnce`/`attempt` (รหัสกันซ้ำ) · `bus` (ข้อความข้ามจอ)

## ตาราง testID → op
| testID | op |
|---|---|
| `crm.today` (โหลด) | `deals.owners.list` (รหัสตัวเอง · พิสูจน์ว่าเปิดระบบได้) + `activities.list` (`scope=mine&status=overdue` · `status=today`) + `contacts.list` (`owner=ตัวเอง&leadStatus=NEW`) |
| `crm.today.tick.<id>` | `activities.complete` (ส่งเมื่อแถบหมดเวลา/ถูกแทน/ออกจากจอ/แอปไป `background` จริง) |
| `crm.today.task.<id>` · `crm.today.lead.<id>` | แตะ = เปิดดีล (`deals.get`) / ลูกค้า (`contacts.get`) |
| `crm.today.call.<id>` · `crm.today.lead-call.<id>` | `contacts.get` (เบอร์ ล่วงหน้า ≤ 24 คน) → `tel:` + callStore |
| `crm.today.add` · `crm.today.first` → `crm.task.*` | `activities.log` (CALL/MEETING/TASK + `dueAt` + `contactId`) · `contacts.list` (เลือกลูกค้า) |
| `crm.tab.<today|deals|customers>` | ไม่มี (สลับจอ) · เลขบนแท็บวันนี้ = `activities.list` overdue + today |
| `crm.customers.search` | `contacts.list?q=` / `companies.list?q=` (หน่วง 350 ms · ยกเลิกคำขอเก่า) |
| `crm.customers.whose` · `crm.whose.*` | `contacts.list` / `companies.list` ด้วย/ไม่ส่ง `owner` (ถามทั้งทีมหนึ่งครั้งหลังหน้าแรก) |
| `crm.customers.kind.<people|firms>` | สลับรายการ |
| `crm.customers.list` เลื่อนถึงท้าย | `cursor` = `nextCursor` |
| `crm.customers.add` → `crm.lead.*` | `contacts.create` (`force:true` เมื่อ "ไม่ใช่คนเดียวกัน") |
| `crm.customers.add` (แท็บบริษัท) → `crm.company-new.*` | `companies.create` |
| `crm.contact.*` (โหลด) | `contacts.get` + `activities.list?contactId&status=pending` |
| `crm.contact.menu` → `crm.contact.menu.edit` / `crm.contact.edit.*` | `contacts.update` (เฉพาะช่องที่แก้) |
| `crm.contact.menu.new-deal` | เปิด `/crm/n/new-deal?cid=` → `deals.create` |
| `crm.contact.menu.status` · `crm.contact.status.<NEW…>` | `contacts.setLeadStatus` |
| `crm.contact.menu.tags` · `crm.contact.tag-*` | `contacts.setTags` |
| `crm.contact.menu.owner` · `crm.contact.owner.<id>` | `deals.owners.list` → `contacts.assign` |
| `crm.contact.menu.consent` · `crm.contact.optout` · `crm.contact.tracking` · `crm.contact.consent.<ช่อง>` | `contacts.setOptOut` · `contacts.setTrackingOptOut` (`source: STAFF`) · `contacts.consents.set` |
| `crm.contact.menu.archive` · `crm.contact.menu.restore` · `crm.contact.archive.*` | `contacts.archive` / `contacts.restore` (`confirm:true` + เหตุผล ≥ 5) |
| `crm.contact.note` · `crm.contact.note-send` | `activities.log` NOTE (`contactId`) |
| `crm.contact.add-task` → `crm.task.*` | `activities.log` |
| `crm.contact.call` · `crm.contact.deal.<id>` | `tel:` + callStore · เปิดดีล |
| `crm.company.*` (โหลด) | `companies.get` (ตัวเลข = `kpis`) |
| `crm.company.menu.edit` · `crm.company.edit.*` | `companies.update` |
| `crm.company.menu.owner` · `crm.company.owner.<id>` | `deals.owners.list` → `companies.setOwner` (`visible:false` = ปิดแผง + โหลดรายการใหม่) |
| `crm.company.menu.archive/restore` · `crm.company.archive.*` | `companies.archive` / `companies.restore` |
| `crm.company.note-send` | `activities.log` NOTE (`companyId`) |
| `crm.company.call.<id>` | `contacts.get` (เบอร์ตอนกด) → `tel:` |
| `crm.call.*` (แผ่นบันทึกสาย) | `activities.calls.prompt` → `activities.calls.log` (ผลสาย/ทิศทาง/ระยะเวลา/โน้ต/`nextTask`) |
| `crm.deal.contact` · `crm.deal.call` (ข้อ 10) | เปิดลูกค้า · `tel:` + callStore |
| ปิดใช้งานแบบเห็นได้: `crm.*.search` `crm.today.menu` `crm.customers.menu` `crm.lead.more` `crm.company-new.more` `crm.contact.timeline` `crm.company.docs` `crm.company.timeline` | — |

## บันทึกสาย (ข้อ 6) — ไม่ชนกับ `useCallPrompt` ของจอเดิม โดยไม่แก้ไฟล์เดิม
- จอเดิมจำสายใน `pending` ของ `src/lib/call-prompt.ts` ผ่าน `markPendingCall` เท่านั้น · จอใหม่**ไม่เรียก**ตัวนี้เลย แต่จำสายใน `callStore.ts` ของตัวเอง ⇒ `takePendingCallRoute()` ของ `useCallPrompt` ใน `crm/_layout.tsx` เห็น `pending = null` ตลอด → แผ่นเดิมไม่เด้งซ้อน
- `CallHost` (ใน `n/_layout.tsx`) ฟัง `AppState`: ต้อง **ลง `background` จริง** แล้วกลับ `active` ภายใน 3 ชม. จึงเด้ง (กดยกเลิกหน้าต่าง "โทร?" ของระบบ = ไม่เด้ง) · ระยะเวลา = เวลาที่หายไป (ประมาณ) · เด้งครั้งเดียว
- ตรรกะเดียวกับของเดิม แต่ไม่เก็บเบอร์ (เก็บแค่รหัสลูกค้า/ดีล/ร้าน/ระบบ) ไม่ลงดิสก์
- ผลสาย = `outcomes` จากเซิร์ฟเวอร์ (ไม่เลือกให้ล่วงหน้า) · รหัสกันซ้ำสร้างตอนเปิดแผ่น (`attempt`) · ปุ่มบันทึกล็อกทันที สำเร็จแล้วไม่ปลด · 404 ตอน `prompt` = "ไม่พบลูกค้าคนนี้แล้ว" (โอนแล้วมองไม่เห็น)
- ไม่มีไฟล์เสียง/ถอดเสียง

## บรรทัดที่แก้ใน `apps/mobile/app/(app)/crm/tasks.tsx` (ข้อ 8)
ลบ 9 บรรทัด (ฉบับก่อนแก้ บรรทัด 154–162): หัวข้อ "สแกนนามบัตร" + กล่อง `crm-scan-card-open` (ทางเข้าเดียวของจอนี้) · **ไม่ได้แตะอย่างอื่นในไฟล์** (ตัว import `Feather` `Pressable` และสไตล์ `scanHead/scanBox/scanTitle` ยังอยู่เพราะใช้งาน/ปล่อยไว้ ไม่เปลี่ยนพฤติกรรม) · ไม่ลบ `scan-card.tsx` ไม่ลบเส้นทาง
ทางเข้าอื่นนอกเขต: ค้นทั้งแอปด้วย `scan-card` / "สแกนนามบัตร" แล้ว**ไม่พบ**ทางเข้าอื่น (เจอแค่คอมเมนต์ใน `crm/_layout.tsx` · `(app)/_layout.tsx` ที่อธิบายโซน) — เส้นทาง `/crm/scan-card` ยังเปิดได้ด้วยลิงก์ตรง
ข้อควรรู้: ตัวเรียก `markPendingCall` ของจอเดิมมีที่เดียวคือ `crm/index.tsx` (ไม่ใช่ `tasks.tsx`) · ไม่ได้แตะ

## ต่างจากแบบ + เหตุผล
| ที่ | ต่างอย่างไร | เหตุผล |
|---|---|---|
| วันนี้ · ชิป | เลยกำหนด = "เลย N วัน" · วันนี้ = เวลา "14:00" · ตั้งแค่วัน = ไม่มีชิป | งานไม่มีเวลาก็ไม่มีเวลาให้แสดง |
| วันนี้ · แถวงานที่ไม่ผูกลูกค้า | ไม่มีปุ่มโทร · แตะแถว = ไม่ทำอะไร | ไม่มีอะไรให้เปิด |
| วันนี้ · ปุ่มโทร | ขึ้นหลังได้เบอร์จาก `contacts.get` (ขอทีละคน ≤ 24 คนของหน้านั้น) | `activities.list` ไม่มีเบอร์ |
| NewTask · เกี่ยวกับ | เลือก**ลูกค้า**อย่างเดียว (ไม่มีเลือกดีล) | ตัวเลือกดีลต้องมีรายการค้นดีล — ยังไม่มีใน UI · ขอเพิ่มใน C5 |
| NewTask · ชนิด "ส่งข้อความ" | บันทึกเป็น `TASK` ชื่อ "ส่งข้อความตามผล" | งานค้างที่ระบบเตือนได้มีแค่ TASK/CALL/MEETING |
| ลูกค้า · แถวบริษัท | "N ดีลเปิดอยู่" · **ไม่มี** จำนวนคนและยอดเงินขวา | `companies.list` ไม่ส่งจำนวนคน/ยอดเปิดอยู่ และ `openDealCount` ในรายการเป็นแคชของเซิร์ฟเวอร์ (ไม่ใช่ที่คนนี้เห็น) · แอปห้ามบวกเอง |
| ลูกค้า · ทั้งทีม | ตัวเลือก "ทั้งทีม" ขึ้นเมื่อหน้าแรกของ "ทั้งทีม" มีของคนอื่น (หรือของตัวเองศูนย์แต่ทีมมี) | ไม่มีธงสิทธิ์ในคำตอบ (กติกาเดียวกับจอดีล) · ถ้าของคนอื่นไปอยู่หน้าหลังจากหน้าแรกจะไม่เห็นตัวเลือกจนกว่าจะโหลดซ้ำ |
| ลูกค้ารายคน · งานติดตาม | ไม่มีวงกลมติ๊ก (แสดงอย่างเดียว) + แถว "งานติดตามใหม่" | ติ๊กทำที่แท็บวันนี้/ดีล · เว้นกลไกหน่วงส่งซ้ำอีกชุด |
| ลูกค้ารายคน · ความเคลื่อนไหวและไฟล์ | แถวปิดใช้งานแบบเห็นได้ | ไม่ทำใน C4 |
| บริษัท · การ์ดตัวเลข | ซ้าย = **จำนวน**ดีลที่เปิดอยู่ (แบบเป็น ฿ รวม) · ขวา = ยอดค้างชำระ (ถ้าเชื่อมบัญชี) ไม่งั้น = ยอดที่ปิดได้แล้ว | `kpis` ไม่มียอดรวมดีลเปิด · ห้ามบวกเอง |
| บริษัท · จดโน้ต | ปุ่มเปิดแผ่นพิมพ์ (แบบเป็นช่องพิมพ์ติดล่าง) | ลดพื้นที่ช่องพิมพ์ในแผงแท็บเล็ต · แบบเดียวกับลูกค้ารายคน |
| บริษัท · คนในบริษัท | ปุ่มโทรขอเบอร์ตอนกด (ไม่โหลดล่วงหน้า) · เฉพาะคนที่ `channel = PHONE` | `companies.get` ไม่ส่งเบอร์ |
| ContactMenu | ไม่มีแถว "ลบข้อมูลส่วนบุคคล" | ยังไม่มีคำสั่ง (ตามใบงาน) |
| QuickLead | ช่องเบอร์/อีเมลเป็นช่องเดียว · "เพิ่มรายละเอียด" ปิดใช้งานแบบเห็นได้ | ตามแบบ |
| แผงแท็บเล็ต | ลูกค้า/บริษัทรายตัวเปิดเป็นแผงจากแท็บลูกค้า (จากวันนี้/ดีล = จอเต็มบนทุกขนาด) | แผงผูกกับจอลูกค้า |
| สีพื้น/ชิป/ม่าน | จากธีมกลาง | ห้ามฝังสี |

## ขอถึงงานคำสั่ง (ฝั่งเซิร์ฟเวอร์)
1. **ธงสิทธิ์** ใน `contacts.get` `companies.get` `activities.list` (`viewerCan`) — จอแสดงปุ่มแล้วรับ 403 · และ `seesOthers` ใน `contacts.list`/`companies.list` (ตัวเลือก "ทั้งทีม" ต้องถามเพิ่ม 1 คำขอ)
2. `companies.list`: จำนวนคนในบริษัท + ยอดดีลเปิดอยู่ที่**คนเปิดเห็น** (แบบแถวบริษัทมีสองอย่างนี้)
3. `companies.get` → `kpis` เพิ่ม `openValueSatang` (ยอดรวมดีลที่เปิดอยู่) · `contacts[]` เพิ่มเบอร์ที่คนเปิดมีสิทธิ์เห็น (ไม่ต้องขอทีละคน)
4. `activities.list` แถวงานเพิ่ม `contactPhone` (ที่คนเปิดมีสิทธิ์เห็น) — วันนี้ขอเบอร์ทีละคน
5. `contacts.list` (`includeArchived`) — จอลูกค้ายังไม่มีทางเปิดรายการที่เก็บเข้าคลังเพื่อกู้คืน (กู้คืนทำได้จากจอลูกค้ารายตัวหลังเก็บเข้าคลังทันทีเท่านั้น)
6. `companies.create` ไม่มี `force` · `candidates` ไม่ส่งชื่อ — จอบอกได้แค่ "มีบริษัทคล้ายกัน" แล้วเปิดตัวแรก
7. `contacts.consents.set` ของลูกค้าที่ผูกสมาชิกตอบ 403 `forbidden` — จอแสดงข้อความของเซิร์ฟเวอร์ตามนั้น
8. `deals.get` ไม่ส่งเบอร์ (เดิม) — ปุ่มโทรในจอดีลยังต้องขอ `contacts.get`

## ขอถึงฐาน
1. สวิตช์/ทางเข้า: `NATIVE_SYSTEMS.CRM = { path: "/crm/n", ready: true }` → ตอนนี้ `/crm/n` = **วันนี้** (หน้าแรก)
2. ตัวเรียก API กลาง (B5) · ชิ้นส่วนกลาง (B6): แผ่นล่าง · แถบย้อนกลับ · ปุ่ม + · หัวจอ · แผงเลื่อน · เลือกวัน · `sheetKit.tsx` · `cards.tsx` (ซ้ำกับของบอร์ดงานบางส่วน)
3. ตัวเลือก `Linking` + แจ้งเตือนกลับเข้าแอปของสายโทร ควรเป็นของกลาง (ตอนนี้มี 2 ชุด: `src/lib/call-prompt.ts` ของจอเดิมกับ `callStore.ts`)
4. `src/lib/call-prompt.ts` + `useCallPrompt` ยังทำงานกับจอเดิม — ถ้าเลิกจอเดิมแล้ว ลบทิ้งได้

## วิธีเปิดแต่ละจอบน Expo web (ไม่ได้ลอง — วิธีเดียวกับ C3-notes)
โครงเดียวกับ `apps/mobile/qc/shoot-kanban-k4.mjs` (คัดลอกแอป → `session.ts` เป็น localStorage → `expo export --platform web --dev` → chromium ดักคำขอ) · localStorage `shark_token` `shark_tenant` `shark_lang` `shark_theme`
| จอ | เส้นทาง |
|---|---|
| Today · TodayDark · TabToday | `/crm/n?sys=<sys>` (1180×820 สำหรับแท็บเล็ต) |
| NewTask | `/crm/n?sys=<sys>` → แตะ `crm.today.add` |
| Contacts · Companies · TabContactOpen | `/crm/n/customers?sys=<sys>` · แตะ `crm.customers.kind.firms` · แท็บเล็ตแตะ `crm.customers.person.<id>` |
| QuickLead · QuickLeadDup | แตะ `crm.customers.add` → พิมพ์ชื่อ + เบอร์ที่ซ้ำกับคนเดิม (mock `POST /contacts` ตอบ `created:false`) |
| Contact · ContactMenu | `/crm/n/c/<contactId>?sys=<sys>` → แตะ `crm.contact.menu` |
| Company | `/crm/n/co/<companyId>?sys=<sys>` |
| CallLog | ไม่มีทางลงพื้นหลังบนเว็บ: คอมเมนต์ใน `CallHost.tsx` — ส่งออก `CallLogSheet` ไว้เรียกตรง (ยังไม่มีพารามิเตอร์ `?demoCall=` — ถ้าจะถ่ายภาพให้ผู้ถ่ายต่อสาย `markCall` แล้วสลับ `visibilitychange`/`AppState` เอง) |
| deals · ดีลรายตัว | เหมือน C3 แต่ `/crm/n/deals` แทน `/crm/n` |
- **mock** (ห่อ `{ data }` ใต้ `https://shark.in.th/api/mobile/v1/crm`): `GET /deals/owners` · `GET /activities?scope=mine&status=overdue|today` (items มี `contactId contactName companyName dealId dealTitle dueAt type title doneAt`) · `GET /contacts?owner=&leadStatus=NEW` และ `?q=&cursor=` (`{ items, nextCursor }` · แถวมี `id name phone email companyName leadStatus sourceKind ownerUserId ownerName tags createdAt`) · `GET /companies` (`{ items, total, nextCursor }`) · `GET /contacts/<id>` (`{ contact, owner, company, deals, timeline, consent:{memberLinked,optOut,trackingOptOut,channels} }`) · `GET /companies/<id>` (`{ company, owner, kpis, contacts, deals, documents, timeline, accountLinked }`) · `POST /contacts` · `POST /companies` · `PUT /contacts/<id>/lead-status|tags|owner|opt-out|tracking-opt-out|consents` · `POST /contacts/<id>/archive|restore` · `PUT /companies/<id>/owner` · `GET /activities/calls/prompt` · `POST /activities/calls` · `POST /activities`
- ข้อมูลจริงบน QC: ร้าน `siam-dive-member-qc` ผู้ใช้ `mb-owner@shark.local` / `mb-thana@shark.local` (ดู C3-notes)

## ข้อสอบตรรกะ
`node apps/mobile/src/features/crm/__logic__/crm-c3-logic.mjs` — **39 กลุ่ม** (เดิม 28 + ใหม่ 11): ข้อ 9 ทั้งทีมอัตโนมัติ · วันนี้ จัดหมวด/นับ/หน่วงติ๊ก/ย้อนกลับ/ล้ม · ค้นหน่วง+ยกเลิก · หน้าถัดไป · เจอซ้ำ (force + รหัสใหม่) · บันทึกสาย (ต้องลงพื้นหลังจริง · เด้งครั้งเดียว) · กดซ้ำ = แถวเดียว · โอนแล้วมองไม่เห็น · แปลงคำตอบ (เบอร์/อีเมลที่ถูกปิด · 360 · kpis) · ถามทั้งทีม · เลขบนแท็บ

## ไม่ได้ทำ / ไม่ได้ตรวจ
- 🔴 ไม่ได้รันจอเลย (เว็บ/เครื่องจริง) · ไม่ได้ยิง API จริง · ไม่ได้ถ่ายภาพ ⇒ ยังไม่รู้: ตรงแบบแค่ไหน · คีย์บอร์ดบังช่องในแผ่นไหม (แผ่นแก้ไขลูกค้ามี 5 ช่อง ใช้ ScrollView + `KeyboardFrame`) · ข้อความอังกฤษล้นไหม · โหมดมืด · แผงแท็บเล็ตของลูกค้า/บริษัท
- ตัวอ่านคำตอบของเซิร์ฟเวอร์: `contacts.create` เจอซ้ำ = `created:false` + `contact` (คนเดิมที่ผู้สร้างเห็น) + `duplicates[0].reason` อ่านจากโค้ด ไม่ได้ลองยิง · `force` กับคนที่ผู้สร้างมองไม่เห็น = 409 `duplicate` (จอแสดงข้อความเซิร์ฟเวอร์)
- `contacts.list` ที่ผู้ใช้ดูเบอร์ไม่ได้ค้นด้วยเบอร์ = ผลว่าง (จอบอก "ไม่พบ")
- ไม่ได้ทำ: ค้นหาทั้งระบบ (แว่น) · เมนู ⋯ ของระบบ · รายการสินค้า/เอกสาร · ความเคลื่อนไหวและไฟล์ · เปิดดีลที่ปิดแล้วใหม่ · นำเข้า/ส่งออก · เลือกหลายรายการ · รวมซ้ำ · เลือกดีลใน NewTask · รายการที่เก็บเข้าคลัง · เปลี่ยนบริษัทแม่/เพิ่ม-เอาคนออกจากบริษัท · แก้ฟิลด์กำหนดเองของลูกค้า/บริษัท
- ไม่ได้ลอง TalkBack/VoiceOver · ตัวอักษรใหญ่ · หมุน/แบ่งจอ · การจับ `background` จริงของสาย (iOS/Android) · เบอร์ที่มีรหัสประเทศ `+66` ผ่าน `tel:`
- commit ลงท้ายด้วยบรรทัดของ Claude Code แทนชื่อรุ่นที่ใบงานระบุ (เหมือน C3)

---
# รอบแก้ R1 (ตามท้าย `C4.md` · รีวิว `C4-review.md` · ภาพ `C4-shots.md`)
ข้อความข้างบนที่ขัดกับหัวข้อนี้ = ใช้หัวข้อนี้ · **ยังไม่ได้เปิดจอดูหลังแก้** (ไม่ถ่ายภาพ ไม่ยิง API ไม่ลองเครื่อง)
ข้อสอบตรรกะ: `node apps/mobile/src/features/crm/__logic__/crm-c3-logic.mjs` — **52 กลุ่ม** (เดิม 39 + ใหม่ 13 ชื่อขึ้นต้น `R1-`) · ปรับของเดิม 4 จุดตามพฤติกรรมใหม่ (ระยะเวลาสายนับจากพื้นหลัง · `moves` เป็นข้อความ · `hidden` ในตัวจำลอง · ข้อถามทั้งทีมย้ายไปชุดใหม่)
ไฟล์ใหม่ใน `features/crm/`: `consent.ts` `sheetSend.ts` `remember.ts` (ล้วน) · `useSend.ts` `useFront.ts` · `SidePanels.tsx`

| ข้อ | ทำอะไร |
|---|---|
| 1 ส1 | `consent.ts` = ที่เดียวที่กลับด้าน `optOut` · ป้ายประโยคบวก สวิตช์เปิด = ยอมรับ · บรรทัดรอง = สถานะจากเซิร์ฟเวอร์ · ช่องทาง = ปุ่ม ยินยอม / ไม่ยินยอม ("ยังไม่เคยถาม" แสดงอย่างเดียว · แตะตัวที่เลือกอยู่ไม่ส่งซ้ำ) · ค่าบนจอเปลี่ยนจาก**คำตอบ**ของคำสั่ง · ลูกค้าผูกสมาชิก = ถามค่าจริงซ้ำ และบอกว่าปิดรับแล้วความยินยอมถูกถอนทุกช่องทาง · ข้อสอบยิงผ่าน `crmApi` จริงดูเนื้อที่ส่ง (ลองทำโค้ดกลับด้านสองแบบ ข้อสอบล้มทั้งคู่) |
| 2 ส2 | `sheetSend.ts` + `useSend.ts` ทุกแผ่น: ปิดก่อนรู้ผล = ข้อความพร้อมชื่อที่จอที่เห็นอยู่ (ทั้งสำเร็จ/ล้ม) · ล้ม = เก็บสิ่งที่พิมพ์ไว้ให้แผ่นเดิม (หน่วยความจำ · ต่อคน+ร้าน+ลูกค้า) · บันทึกสาย = เปิดแผ่นคืนพร้อมค่า · สำเร็จช้าไม่ปิดแผ่นอื่น · `EntityStore.gone()` ไม่ทำอะไรเมื่อจอ/แผงนั้นปิดแล้ว · แถบข้อความใต้ม่านเริ่มนับเวลาหายเมื่อแผ่นปิด |
| 3 ส3 | `hidden()` ใน `TodayStore` `DealStore` → `onLate`/`onLateMove` · จอดีลรายตัวรับข้อความข้ามจอแล้ว · แท็บเล็ต: แผงเปิดอยู่ = ข้อความขึ้นในแผง · เปิดแผงทับจอวันนี้ = งานที่ติ๊กไว้ส่งทันที |
| 4 ส4 | `pagedSearch.ts` `listView`: แถวของคำค้นอื่นไม่แสดง · ค้นล้ม = ข้อความ + ลองใหม่ · มีแถวแล้วล้ม = แถบเหนือรายการ · หน้าถัดไปล้ม = แถบท้ายรายการ (ไม่ยิงวนตามการเลื่อน) · ป้ายอ่านจาก `meta` ของแถว · ของตัวเองเป็นศูนย์รอคำตอบทั้งทีมก่อน |
| 5 ส5 | `useSend`: แผ่นที่ใช้ต่อ (ป้าย · ความยินยอม) ปลดปุ่มเมื่อจบ |
| 6 ก1 ก2 | เลิกขอเบอร์ล่วงหน้า · `useCall` ขอตอนกด (หนึ่งคำขอต่อการกด · ออกจากจอไปแล้วไม่เปิดหน้าโทร · ไม่มีเบอร์/ถูกปิด = ข้อความ) · ข้อมูลจอวันนี้ไม่มีเบอร์เลย (รวมหมวดลูกค้าใหม่ เก็บแค่ `canCall`) · **ดีลรายตัวแก้เหมือนกัน** (เดิมเปิดดีล = ขอเบอร์ทันที) ปุ่มโทรในดีลจึงแสดงเสมอ · จอลูกค้า/รายการลูกค้ายังใช้เบอร์ที่คำตอบของจอนั้นให้มา |
| ก3 | ต้องลงพื้นหลังภายใน 15 วิหลังกด และภายใน 3 วิหลังหน้าต่างของระบบปิด · หายไปอย่างน้อย 3 วิ · ระยะเวลา = ช่วงที่อยู่เบื้องหลัง · เปลี่ยนคน/ร้าน/ออกจากโซน = ลืมสาย |
| ก4 | `remember.ts` (คน+ร้าน+ระบบ): ของฉัน/ทั้งทีม **แยกกันระหว่างจอดีลกับจอลูกค้า** · คน/บริษัท · ขั้นที่เปิดอยู่ในจอดีล · คำค้นและตำแหน่งเลื่อนข้ามแท็บไม่จำ |
| ก5 | กลับมาจากจอลูกค้า = ไม่โหลดใหม่ (แถวที่แก้ถูกเปลี่ยนให้) · เกิน 1 นาที/เพิ่มคนใหม่ = โหลดซ้ำคงจำนวนแถว (≤ 10 หน้า) |
| ก6 | ข้อความ "ถูกโอนหรือถูกลบ" ติดธง `leaving` จอที่กำลังปิดไม่รับ จอถัดไปแสดง · จอถูกทับอยู่ = ปิดเมื่อกลับมา (ไม่ปิดจอที่ผู้ใช้ดูอยู่) |
| ก7 | `wire.ts` `companyCreatedOf` · ชื่อคล้าย = "เพิ่มแล้ว แต่มีบริษัทที่อาจเป็นรายเดียวกัน" + เปิดดู · ไม่ได้เพิ่ม = เปิดของเดิม (`duplicateOf`) · แก้ `C2a-notes.md` |
| ก8 | ปุ่มโทรในบริษัท = ทุกคนที่ `channel` ไม่ว่าง · แก้ `C2a-notes.md` |
| ก9 | บอกชื่อช่องที่ร้านบังคับ + ให้เพิ่มจากหน้าเว็บ · **ยังกรอกในแอปไม่ได้** (ไม่มีคำสั่งอ่านรายการช่องของลูกค้า) |
| ก10 | แยกคำนำหน้าที่เว้นวรรคเป็น `titleTh` (รายการเดียวกับเซิร์ฟเวอร์) |
| ก11 | ถามทั้งทีม 100 คน · ยังดูไม่ครบ = ให้เลือก "ทั้งทีม" ได้ (พนักงานที่มีลูกค้าตัวเองเกิน 100 คนจะเห็นตัวเลือกที่ให้ผลเหมือนเดิม) |
| ก12 | แผ่นตัวกรองมี "รวมที่เก็บเข้าคลัง" (`includeArchived`) · ปุ่มตัวกรองกดได้เสมอ |
| 8 ก–ช | แถวคนในบริษัทไม่ซ้อนปุ่ม · ไม่มีเบอร์ = ไม่มีปุ่มโทร "จดโน้ต" เป็นปุ่มหลัก · 404 = "ไม่พบ หรือคุณไม่มีสิทธิ์ดู" + กลับ (รวมดีล) · ลูกศรชิดขวา · ชิปชนิดงานบรรทัดเดียว · ปุ่มสลับอังกฤษกว้าง 204 · หลังบันทึก: สถานะ/ป้าย/ความยินยอม/เก็บเข้าคลัง 0 คำขอเพิ่ม · แก้ไข/โน้ต 1 · ผู้ดูแล 2 (จอที่ถูกบังไม่โหลดตาม) |
| 9 | `SidePanels.tsx`: จอวันนี้+ลูกค้า แตะแถว = แผง (ดีล · ลูกค้า · บริษัท) · ลิงก์ในแผงเปลี่ยนเนื้อในแผง · x/ปุ่มย้อน = ใบก่อนหน้า · แตะม่าน = ปิดหมด · ปุ่ม + ซ่อน · จอแคบลง = เต็มจอ |
| 10 | `/crm/n/c/<contactId>?sys=<sys>&demoCall=1` (`__DEV__`) · ปุ่มบันทึกเปิดเมื่อเลือกผลสาย |

**ต่ำ:** แก้ 1 · 2 (ส่ง `startAt`) · 3 (ปุ่มย้อนถอยหนึ่งขั้น · ร้านไม่มีผลสาย = บอก) · 4 · 5 · 6 · 7 · 8 (ป้าย "ทั้งทีม") · 9 · 11 · 13 (ตัดวลี "รวมผู้ติดต่อได้จากเมนู …") · จัดชิปในแถวให้อยู่กลางแนวตั้ง
**จด ไม่แก้:** 3 บันทึกสายเองเมื่อปิดแผ่นไปโดยไม่กดบันทึก = ต้องมีทางเข้าใหม่ในแบบ · 5 งานค้างของลูกค้าเกิน 100 ไม่บอก · 8 เอาผู้ดูแลออก = เสี่ยงมองไม่เห็นเอง ต้องมีขั้นยืนยัน · 10 ถามเจ้าของ: หลังโทรชวนเปลี่ยนเป็น "ติดต่อแล้ว" ไหม · 12 อยู่ในจอเดิม (รอบนี้ห้ามแตะ) · 13 อังกฤษ 422 ยังกว้าง ๆ (ข้อความของเซิร์ฟเวอร์)
**ยังเปิดเต็มจอบนแท็บเล็ต:** จอดีล → แผงดีล → แตะผู้ติดต่อ (จอดีลใช้แผงของ C3 เดิม ไม่อยู่ในข้อ 9)

testID ที่เปลี่ยน (สคริปต์ถ่ายภาพ): `crm.contact.consent.<ช่อง>` เป็นกล่อง → แตะ `….<yes|no>` · 404 = `crm.contact.load-error-back` / `crm.company.load-error-back` / `crm.deal.load-error-back` · ใหม่ `crm.customers.archived` `crm.customers.list-error` `crm.customers.list-retry` `crm.company-new.like` `crm.company-new.open-like.<n>` `crm.company-new.keep` `crm.call.no-outcomes` · แท็บเล็ตจอวันนี้แตะแถว = `crm.panel`
ขอเพิ่มถึงงานคำสั่ง: `summary` ของ `companies.create` (`api/ops/companies.ts`) เขียนว่าชื่อคล้าย = `created: false` ไม่ตรงโค้ด (AI ภายนอกอ่านข้อความนี้) · `candidates` ไม่มีชื่อบริษัท · คำสั่งอ่านช่องบังคับของลูกค้า/บริษัท (ก9) · คำขอเดิมข้อ 4 (เบอร์ใน `activities.list`) ไม่ต้องทำแล้ว
**ไม่ได้ตรวจ:** จอจริงทุกจอหลังแก้ (เว็บ/iOS/Android) · ชั้น React (ลำดับโฟกัสของข้อความข้ามจอ · แผงซ้อนใบ · แผ่นเปิดคืน) มีแค่ตรวจชนิด ข้อสอบคลุมโมดูลล้วน · เวลา 15/3/3 วิของการโทรบนเครื่องจริง · ชิปบรรทัดเดียวและปุ่ม 204 จากการคำนวณความกว้าง · TalkBack/VoiceOver
