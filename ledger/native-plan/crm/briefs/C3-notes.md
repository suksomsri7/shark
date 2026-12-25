# C3 — บันทึกส่งงาน (จอดีล · ลากย้ายขั้น · ดีลรายตัว · ดีลใหม่)
25 ธ.ค. 2569 · สาขา `wip/native-crm-c3` · JS ล้วน ไม่มีไลบรารี/โมดูล native ใหม่ (ส่งแบบ OTA ได้)

🔴 **ยังไม่เคยเห็นจอนี้ทำงาน** — ไม่ได้รันบน Expo web ไม่ได้ลองเครื่องจริง ไม่ได้ยิง API จริง · ตรวจแล้วแค่: ชนิดแอป · babel ของ worklet แปลงผ่านทุกไฟล์ · ข้อสอบตรรกะชั่วคราวนอกรีโป 15 กลุ่ม

## โครงไฟล์
| ที่ | ไฟล์ |
|---|---|
| จอ `apps/mobile/app/(app)/crm/n/` | `_layout.tsx` · `index.tsx` (จอดีล) · `d/[dealId].tsx` · `new-deal.tsx` |
| ข้อมูล `apps/mobile/src/features/crm/` | `api.ts` (ประตู · TODO(B5) จุดเดียวที่ `send`) · `wire.ts` (แปลงคำตอบที่เดียว + `missingOf`) · `net.ts` · `live.ts` (โหลด/กันของเก่าทับ) · `moves.ts` (คิวย้ายขั้น + ถามก่อน) · `dealsStore.ts` · `dealStore.ts` · `model.ts` · `drafts.ts` · `bus.ts` · `format.ts` · `strings.ts` |
| ท่าลาก | `DealsCanvas.tsx` · `StageColumn.tsx` · `drag.ts` · `geometry.ts` |
| จอ/แผ่น | `DealCardView.tsx` · `DealBody.tsx` · `DealPanel.tsx` + `panel.ts` · `MoveSheets.tsx` · `ContactPick.tsx` · `DayPick.tsx` · `sheets.tsx` · `TopBar.tsx` · `ui.tsx` · `useDeals.ts` · `useDeal.ts` · `useBar.ts` |

จอ CRM เดิม 4 จอ และ `crm/_layout.tsx` ไม่ได้แตะ · ไม่ import จาก `features/kanban` (คัดโครงมา: net · panel · CardPanel · TopBar · ui · ท่าลาก)

## testID → op
| testID | op |
|---|---|
| `crm.deals` (โหลด) · `crm.deals.whose` → `crm.whose.mine` / `.team` | `deals.owners.list` (หารหัสตัวเอง) + `deals.board` (`owner=` / ไม่ส่ง) |
| `crm.deals.tab.<i>` | ไม่มี (ข้ามขั้น) |
| `crm.deals.card.<id>` แตะ | `deals.get` + `activities.list?dealId&status=pending` + `contacts.get` (เบอร์) |
| `crm.deals.card.<id>` ลากวาง · `crm.deal.stage.<i>` | `deals.move` |
| `crm.deals.undo` · `crm.deal.undo` | `deals.move` กลับ (งานที่ติ๊ก = ไม่เรียก op) |
| `crm.deals.add` · `crm.deals.first` → `crm.new-deal.save` | `pipelines.list` → `deals.create` |
| `crm.new-deal.customer` → `crm.pick.search` · `crm.pick.contact.<id>` | `contacts.search` |
| `crm.move.reason.<id>` · `crm.move.lost-note` · `crm.move.lost-save` | `deals.lostReasons.list` → `deals.move` |
| `crm.move.won-save` · `crm.move.won-cancel` | `deals.move` |
| `crm.move.need.<key>` · `crm.move.need-save` · `crm.move.need-ok` | `deals.stageFields.list` → `deals.move` + `requireFieldsValues` |
| `crm.deal.task.<id>` | `activities.complete` (ส่งเมื่อแถบหมดเวลา) |
| `crm.deal.note` · `crm.deal.note-send` | `activities.log` `NOTE` (หัวเรื่อง = บรรทัดแรก ≤ 120 · เต็มใน `body`) |
| `crm.deal.call` | ไม่มี (`tel:`) |
| ปิดใช้งานแบบเห็นได้: `crm.tab.today` `crm.tab.customers` `crm.deals.search` `crm.deals.menu` `crm.deal.menu` `crm.deal.lines` `crm.deal.timeline` `crm.new-deal.more` | — (C4) |

## ท่าลาก
- **UI thread:** การ์ดตามนิ้ว · หาขั้นที่จะวาง · กรอบประรอบชื่อขั้น/คอลัมน์ · เลื่อนแถบชื่อขั้นและกระดานเอง · ค้างชิดขอบเปลี่ยนหน้า · การวางทุกแบบ · **JS รู้แค่:** ยก · เปลี่ยนหน้า · วาง
- **ต่างจากบอร์ดงาน:** ไม่มีช่องวางในขั้น ⇒ การ์ดอื่นไม่ขยับ (มีกรอบประที่เดิมของใบที่ยก) ไม่เลื่อนขึ้นลงระหว่างลาก · การ์ดลอยวาดนอกพื้นที่รับท่า จึงขึ้นไปทับแถวตัวกรองได้
- **วางบนชื่อขั้น (ใหม่):** เล็งแถบเมื่อขอบบนการ์ดเข้าใกล้แถบ (ลากขึ้น ≥ 24) ชื่อที่เลือก = ชิปตรงกับนิ้วในแนวนอน · การ์ดหยุดใต้แถบเสมอ ชื่อขั้นไม่ถูกบัง · ชื่อที่อยู่นอกจอ: เลื่อนนิ้วไปชิดขอบ แถบเลื่อนเอง · ปล่อยแล้วการ์ดหดเข้าชื่อขั้น จออยู่ขั้นเดิม
- ปล่อยขั้นเดิม/ที่ว่าง = กลับที่เดิม ไม่ส่งอะไร · ขั้นชนะ/แพ้ = กลับที่เดิมก่อน แล้วเปิดแผ่นถาม · การ์ดในขั้นชนะ/แพ้ยกไม่ได้
- ดีลที่ย้ายขึ้นหัวขั้น (เซิร์ฟเวอร์เรียงตามเวลาเข้าขั้น)

### จุดเสี่ยงไม่ลื่น/ผิดจังหวะ — ลองบนเครื่องจริงตามลำดับ
1. เล็งชื่อขั้น: ระยะที่เริ่มเล็ง (`TAB_NEAR` 16 · `TAB_PULL` 24) และความเร็วแถบ (`TAB_SPEED` 0.5) ตั้งจากแบบ ยังไม่ได้ลองมือ
2. จังหวะยก รอ JS วาดการ์ดลอยหนึ่งรอบ (เท่าบอร์ดงาน)
3. จังหวะวาง: การ์ดใต้ใบที่ย้ายเลื่อนขึ้นแทนที่ + การ์ดลอยสลับกับใบจริง (2 เฟรม)
4. ปัดย้อนกลับ iOS: โซนนี้ซ้อนใน Stack ของ `crm/_layout` เดิม ปิดท่าปัดของทั้งสองชั้นระหว่างลาก/แผงเปิด (`getParent().setOptions`) — ยังไม่ได้พิสูจน์
5. แผงแท็บเล็ตมีม่าน (บอร์ดงานไม่มี) — จางเข้าพร้อมแผงด้วยค่าเดียวกัน

## กติกาที่ทำไว้
- ยอดเงินมาจากเซิร์ฟเวอร์เท่านั้น: เพิ่งย้าย = จำนวนขยับทันที แต่ยอดของสองขั้นนั้นหายไปจนได้ตัวเลขใหม่
- "ทั้งทีม" ขึ้นเมื่อ `deals.board` แบบไม่ระบุเจ้าของคืนดีลมากกว่าของตัวเอง (ถามเบื้องหลังทุกครั้งที่โหลด "ของฉัน" = `deals.board` สองครั้ง)
- 403 `scope_missing` จากการย้าย/ติ๊ก/จดโน้ต = ปิดสิ่งนั้นจนออกจากจอ บอกครั้งเดียว · เปิดดีลไม่ได้ = บอกในฟอร์ม (ปุ่ม + ยังอยู่)
- ชนะ/แพ้/ขั้นที่ต้องมีข้อมูล: รอคำตอบจริงในแผ่น ล้ม = บอกในแผ่น สิ่งที่กรอกไม่หาย · มีช่อง `fillable: false` = ไม่มีปุ่มบันทึก บอกให้ไปเติมที่เว็บ (ส่งไปก็ถูกปฏิเสธทั้งชุด)
- ติ๊กงาน: ส่งจริงเมื่อแถบหมดเวลา/ถูกแทน/ติ๊กงานอื่น/ออกจากจอ/แอปไปเบื้องหลัง · ล้มหลังปิดจอ = จอดีลบอก
- โน้ตที่ส่งไม่สำเร็จกลับเข้าช่อง (จำในหน่วยความจำต่อดีล) · เบอร์อยู่ใน state ของจอเท่านั้น ไม่ลงเครื่อง
- โทร: ไม่เรียก `markPendingCall` เพราะจะเด้งแผ่นบันทึกสายเดิมซึ่งใช้เส้นเขียนมือ (แผ่นใหม่ = C4)

## ต่างจากแบบ
| ที่ | ต่างอย่างไร | เหตุผล |
|---|---|---|
| หัวจอดีล (โทรศัพท์) | มีปุ่มกลับหน้าชื่อ | แบบไม่มีทางออกจากจอ (บอร์ดงานก็มี) |
| แท็บ "วันนี้" | ไม่มีตัวเลข | แท็บยังไม่เปิดใช้ ไม่ดึงงานมานับ |
| ชิปบนการ์ด | "นัด วันนี้ 14:00" ไม่มีชื่องาน ("นัดโทร") | `DealCard` ส่งแค่ `nextActivityAt` |
| การ์ดขั้นชนะ | ไม่มี "ปิดเมื่อ 22 ธ.ค." · หัวคอลัมน์เป็นยอดรวม ไม่ใช่ "เดือนนี้" | การ์ดไม่มี `closedAt` · ยอดเป็นของทุกช่วงเวลา |
| สรุปแท็บเล็ต | "9 ดีลเปิดอยู่" ไม่มียอดเงิน | ยอดรวมทุกขั้นเซิร์ฟเวอร์ไม่ส่ง และแอปห้ามบวก |
| ชิปขั้น ชนะ/แพ้ | มีจำนวนต่อท้าย | ตามใบงาน "ชื่อขั้นพร้อมจำนวน" |
| แถว สิ่งที่ต้องทำต่อ ฯลฯ | ไม่มีลูกศร | ใบงานข้อ 3 |
| แถว/ปุ่มที่ยังไม่เปิด | จางกว่าแบบ | ใบงาน "ปิดใช้งานแบบมองเห็นได้" |
| แผ่นแพ้ | ไม่เลือกเหตุผลแรกให้ | กันปิดผิดเหตุผลโดยไม่ตั้งใจ |
| สีพื้น/ชิป/ม่าน | จากธีมกลาง | ห้ามฝังสี (เหมือนบอร์ดงาน) |
| ไม่มีแบบ | แผ่นยืนยันชนะ · เลือก ของฉัน/ทั้งทีม · เลือกลูกค้า · ปฏิทิน · ลากบนแท็บเล็ต · ฟอร์มบนแท็บเล็ต (กลางจอ ≤ 600) | ใช้แผ่นล่างแบบเดียวกับแผ่นอื่น |

## ขอฝั่งเซิร์ฟเวอร์ (งานคำสั่ง)
1. **ธงสิทธิ์ใน `deals.board`** `viewerCan: { move, create, seesOthers }` และใน `deals.get` `{ move, completeTask, note }` — ตอนนี้พนักงานเห็นปุ่มจนถูก 403 ครั้งแรก และจอต้องยิง `deals.board` ซ้ำเพื่อรู้ว่ามีดีลของคนอื่นไหม
2. `DealCard` เพิ่ม `closedAt` · งานนัดถัดไป (`nextActivityTitle`/ชนิด)
3. `deals.board` เพิ่มยอดรวมของดีลที่เปิดอยู่ทั้งสาย · ยอดชนะเดือนนี้
4. `deals.create` จากแอปได้ที่มา "ระบบภายนอก" (C2a จดไว้แล้ว — จอนี้ใช้คำสั่งนี้จริงแล้ว)
5. ขั้นที่เกิน 60 ใบ: จอบอกแค่ "แสดง 60 จาก N" ยังไม่โหลดต่อด้วย `deals.list?stage=` (C4)

## ขอฐาน
1. **ทางเข้า/สวิตช์:** `NATIVE_SYSTEMS.CRM = { path: "/crm/n", ready: true }` ใน `src/lib/native-systems.ts` (จอรับ `sys` แบบเดียวกับบอร์ดงาน) — ต้องตัดสินว่าเมนู "CRM" เดิมใน Drawer ไปจอไหน
2. ตัวเรียก API กลาง (B5) · ส่ง `details` ของ 409/422 (ตอนนี้แยกจาก `hint` ที่ `missingOf`)
3. ชิ้นส่วนกลาง (B6): แผ่นล่าง · แถบย้อนกลับ · ปุ่ม + · หัวจอ · แผงเลื่อน · เลือกวัน — ตอนนี้ซ้ำกับบอร์ดงาน · ย้าย `strings.ts` เข้าไฟล์ภาษากลาง
4. ทะเบียน `secretary/systems` ไม่บอกว่าชื่อระบบเป็นชื่อที่ร้านตั้งเองไหม — จอถือว่า "ว่าง" หรือ "CRM (ลูกค้า/ดีล)" = ไม่ได้ตั้ง

## งาน C4 ที่พบเพิ่ม
เลือกสายงานขาย (ร้านที่มีหลายสายเห็นเฉพาะสายหลัก) · เปิดดีลที่ปิดแล้ว (`deals.reopen`) · ซ่อนทางเข้าสแกนนามบัตรเดิม (มติเจ้าของข้อ 3 ใน `mockups/README.md` ระบุให้ทำใน C3 แต่ใบงานห้ามแตะจอเดิม — **ยังไม่ได้ทำ**)

## เปิดบน Expo web เพื่อถ่ายภาพ
โครงเดียวกับ `apps/mobile/qc/shoot-kanban-k4.mjs` (คัดลอกแอป → `session.ts` เป็น localStorage → `expo export --platform web --dev` → chromium ดักคำขอ) · ต้อง `--dev` ไม่งั้น `demoDrag` ไม่ทำงาน · localStorage `shark_token` `shark_tenant` `shark_lang` `shark_theme`

| ภาพแบบ | เส้นทาง / วิธี |
|---|---|
| Deals · DealsDark · TabDeals (1180×820) | `/crm/n?sys=<sys>&col=1` |
| DealDrag | `/crm/n?sys=<sys>&col=1&demoDrag=1&demoOver=2` (ไม่ส่ง `demoOver` = ขั้นถัดไป) รอ `crm.deals.lifted` แล้วอีก ~1.5 วิ |
| Deal · DealDark | `/crm/n/d/<dealId>?sys=<sys>` |
| DealMoved | จอดีลรายตัว → แตะ `crm.deal.stage.2` |
| LostSheet / แผ่นชนะ | แตะชิปขั้นแพ้ / ชนะ (`crm.deal.stage.<i>`) |
| StageNeed | แตะขั้นที่ตั้งเงื่อนไข หรือ mock 409 `{ error: { code: "stage_requirements", message_th, hint: "missing: expectedCloseAt, budget" } }` |
| NewDeal | `/crm/n/new-deal?sys=<sys>` |
| Empty | `deals.board` ทุก `count` = 0 ทั้งแบบมีและไม่มี `owner` |
| TabDealOpen | จอดีลกว้าง 1180 → แตะ `crm.deals.card.<id>` |

- **mock** (ห่อ `{ data }` ทุกตัว ใต้ `https://shark.in.th/api/mobile/v1/crm`): `GET /deals/owners` `/deals/board` `/deals/<id>` `/activities` `/contacts/<id>` `/deals/lost-reasons` `/deals/stage-fields` `/pipelines` `/contacts/search` · `PUT /deals/<id>/stage` · `POST /activities` `/activities/<id>/complete` `/deals` — และ `GET /api/mobile/me` · `GET /api/mobile/secretary/systems` → `{ items: [{ key, kind: "system", code: "CRM", href: "/app/sys/<sys>", label: "ขายทริปและคอร์ส", badge: 0 }] }`
- **ข้อมูลจริงบน QC:** ร้าน `siam-dive-member-qc` · ผู้ใช้ `mb-owner@shark.local` / `mb-thana@shark.local` · mint แบบ `.qc-shots/native-crm/c0/mint.mts` ของ worktree `shark-native-crm` (ได้ `ctx.json`: tenantId · systemId · token · id ดีล) แล้วส่งต่อคำขอ `https://shark.in.th/*` ไปเซิร์ฟเวอร์ QC ในตัวดักคำขอ (`BASE_URL` ในแอปเป็นค่าคงที่)

## ไม่ได้ทำ / ไม่ได้ตรวจ
- ไม่ได้รันจอเลย (เว็บ/เครื่องจริง) ⇒ ยังไม่รู้: ตรงแบบแค่ไหน · ท่าลากลื่นไหม · คีย์บอร์ดบังช่องไหม · ข้อความอังกฤษล้นไหม · โหมดมืด
- ไม่ได้ยิง API จริง (รูปคำตอบอ่านจากโค้ดเซิร์ฟเวอร์ + C2a-notes ซึ่งยังรอผู้ตรวจอิสระ)
- ช่องบังคับชนิด วันเวลา/ตัวเลือก/ใช่-ไม่ใช่ เขียนไว้แล้วแต่ไม่มีแบบและไม่ได้ลอง · ช่องที่ขั้นบังคับแต่คนนี้มองไม่เห็นในรายการ = ถือว่าแอปกรอกไม่ได้
- ไม่ได้ลอง TalkBack/VoiceOver · ตัวอักษรใหญ่ · หมุน/แบ่งจอ
- ข้อสอบตรรกะ 15 กลุ่มอยู่นอกรีโป (`apps/mobile/qc` อยู่นอกเขตไฟล์) — ขออนุญาตย้ายเข้าได้ถ้าต้องการเก็บ
- commit ลงท้ายด้วยบรรทัดของ Claude Code แทนชื่อรุ่นที่ใบงานระบุ (เหมือน C2a)
