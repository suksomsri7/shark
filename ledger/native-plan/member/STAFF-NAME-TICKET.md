# ใบงาน: ชื่อพนักงานในคำตอบของระบบสมาชิกต้องไม่ใช่อีเมล

สถานะ: แก้ครบ 12 จุดแล้ว (1 ม.ค. 2570 · บน origin/main `dff9afbee`) ด้วยของกลาง `src/lib/core/staff-name.ts` — ดูข้อ ช.
สำรวจครั้งแรกบน origin/main `b997fdf58` (31 ธ.ค. 2569) · เลขบรรทัดในตารางเป็นของตอนนั้น

## กติกา
- ไม่มีชื่อ หรือชื่อมี `@` → "ผู้ใช้" (`shownStaffName`) · ชื่อจริงแสดงตามเดิม
- ใช้ที่ชั้นคำตอบ: REST `/api/v1/member` · MCP/ผู้ช่วย · ประตูแอป · เลนลูกค้า `/me` · ฟังก์ชันบริการที่หน้าเว็บเรียกตรงคืนค่าเดิม
- ข้อสอบ: `scripts/qc-member-staff-name.mts` (รหัสในตารางข้างล่าง · W = หน้าเว็บคงเดิม ต้องเขียวทั้งก่อนและหลังแก้)

## ก. จุดที่ต้องแก้
"แอป" = เปิดในประตู `/api/mobile/v1/member` แล้วหรือยัง

| # | ที่ประกอบชื่อ | ออกทาง op · ช่อง | เครื่องมือ MCP | แอป | หน้าเว็บใช้ร่วม | ข้อสอบ |
|---|---|---|---|---|---|---|
| 1 | `member/profile.ts:1349-1350` getMember360 | `members.get` · `profile.ownerName` `profile.owner.name` | member_get | เปิด (`app-profile.ts` ส่งต่อชื่อเดิม) | หน้าโปรไฟล์ · `duplicates-actions.ts:60` | R1 T1 A1 W1 |
| 2 | `member/profile.ts:414` resolveLookupNames (ปลายทาง USER) | `members.get` · `sections[].fields[].display` ของฟิลด์ผู้ดูแลและฟิลด์ LOOKUP→พนักงานที่ร้านสร้าง | member_get | เปิด | หน้าโปรไฟล์ | R1 A1 W1 |
| 3 | ข้อ 2 ผ่าน `member/me.ts:203` meGet | `me.get` · `sections[].fields[].display` และ `lockedFields[].display` — **อีเมลพนักงานออกถึงลูกค้า** เมื่อร้านมีฟิลด์ LOOKUP→พนักงานที่ไม่อ่อนไหว (ผู้ดูแลเดิมถูกตัดด้วย `SHOP_ONLY_KEYS` แล้ว) | ไม่มี | ไม่ใช่เลนพนักงาน | หน้า `/m/[slug]/profile` `/card` `/join/done` | C1 |
| 4 | ข้อ 1–2 เรียกสองครั้ง (`api/ops/members.ts:292`) | `members.duplicates.compare` · `a` `b` | member_duplicate_compare | ปิด | มีทางของตัวเอง | R12 |
| 5 | `member/history.ts:696` listHistory | `members.history` · `items[].actor.name` และ `members.get` · `history[].actor.name` | member_history · member_get | `members.get` เปิด · `members.history` ปิด | แท็บประวัติ (`history-actions.ts`) | R2 R3 T3 W1 |
| 6 | `member/privacy.ts:898` listAccessLog | `privacy.accessLog` · `items[].userName` | ไม่มี | ปิด | หน้าตั้งค่าความเป็นส่วนตัว | R4 W1 |
| 7 | `member/reviews.ts:891` | `reviews.list` `reviews.get` · `repliedByName` | review_list · review_get | ปิด | หน้ารีวิว · แท็บรีวิวของโปรไฟล์ | R5 R6 T4 W1 |
| 8 | `member/segments.ts:888` toDtos (**ไม่อยู่ในรายการของผู้คุม**) | `segments.list` `segments.get` `segments.create` `segments.update` · `ownerName` | segment_list · segment_get · segment_save · segment_update | ปิด | หน้ากลุ่มลูกค้า · สร้างแคมเปญ | R7 R8 T5 W1 |
| 9 | `reward/v2.ts:717` lookupRedemption | `rewards.redemptions.lookup` · `fulfilledBy.name` | member_reward_lookup | เปิด (กรองแล้ว ดู ค.1) | `lookupRedemptionAction` | R9 T2 A2 W1 |
| 10 | `reward/v2.ts:813` listRedemptionsV2 | `rewards.redemptions.list` · `items[].fulfilledByName` | ไม่มี | เปิด (กรองแล้ว) | หน้าประวัติการแลก | R11 A4 W1 |
| 11 | `reward/v2.ts:519-521` alreadyFulfilled — อ่านเฉพาะ `name` แต่ชื่อที่ตั้งเป็นอีเมลยังหลุด | `rewards.fulfil` ซ้ำ · `fulfilledBy.name` | member_reward_fulfil | เปิด **ไม่มีตัวกรอง** | `fulfilRewardAction` | R10 A3 |
| 12 | `point/purchase.ts:48-51` requestReason — "ผู้ขอ: <ชื่อ>" เก็บลง `PointAdjustRequest.reason` แล้วไปอยู่ใน `PointLedger.reason` หลังอนุมัติ (หลุดเฉพาะชื่อที่เป็นอีเมล) | `points.ledger` · `items[].reason` · สำเนาข้อมูลของ `privacy.export` (`privacy.ts:1012`) | member_points_ledger | ปิด | หน้ารายการแต้ม (`point/service.ts:649`) · หน้า `/m/[slug]/join/done` | R13 |

ทาง MCP/ผู้ช่วย: `src/lib/ai/tools.ts:2778-2780` และ `src/lib/mcp/mask.ts` ปิดอีเมลเป็น `q***@โดเมน` อยู่แล้ว ⇒ อีเมลเต็มไม่ออก แต่ยังเห็นตัวแรกและโดเมน และช่องชื่อไม่ใช่ "ผู้ใช้" · อีเมลเต็มออกทาง REST (คีย์ API) ประตูแอป และเลนลูกค้า

## ข. แนวแก้ที่เสนอ
- ตัวเดินช่องของ CRM ใช้ตรง ๆ ไม่ครบ: ของสมาชิกมีช่อง `actor.name` `fulfilledBy.name` `fulfilledByName` `repliedByName` และ `display` ของฟิลด์ LOOKUP→USER · อย่าจับ `name` ทุกช่อง เพราะชื่อสมาชิกที่สมัครด้วยอีเมลมีรูปเดียวกัน (คนละกติกา `contact-mask.ts`)
- แปลงใน handler ของ op รายจุด (ข้อ 1, 4–11) ด้วย `shownStaffName` ก่อน `jsonSafe`
- ข้อ 2–3: เติมตัวเลือกใน `resolveLookupNames` ให้กรณี USER คืนชื่อที่ผ่านกติกา · ค่าเริ่มต้น = เดิม · ถ้าแปลงทีหลังจะไม่รู้ว่าฟิลด์ไหนชี้พนักงาน (คำตอบมีแค่ `type: LOOKUP` ไม่มี target)
- ข้อ 11: บริการคืน `null` เมื่อไม่มีชื่อ ⇒ แปลงเฉพาะชื่อที่มี `@` หรือทั้งหมดก็ได้ ข้อสอบรับทั้งสองแบบ
- ข้อ 12: แก้ที่ต้นทาง (ข้อความใหม่) — หน้าเว็บที่แสดงเหตุผลจะเปลี่ยนตาม และแถวเก่าในฐานยังมีอีเมลอยู่ · ปิดที่ชั้นคำตอบของ `points.ledger` ด้วยถ้าต้องการครอบแถวเก่า
- `profile.ts` `privacy.ts` มีอีกสาขาแก้อยู่ (ความยินยอม/รวมสมาชิก) — แตะเฉพาะบรรทัดข้างบน

## ค. ต้องตัดสินก่อนแก้
1. ประตูแอปของการแลกรางวัลใช้กติกาคนละแบบอยู่แล้ว: `api/app-loyalty.ts:256` คืน `null` แทน "ผู้ใช้" · ข้อสอบ `qc-member-m5a` 22.1 บังคับ `null` และแอปใช้ `null` แปลว่า "พนักงานอีกคน" (`apps/mobile/src/features/member/api.ts:391-392`) ⇒ ถ้าแปลงในบริการ/handler ก่อนถึงตัวกรอง แอปจะได้ "ผู้ใช้" และ 22.1 จะแดง · เสนอคงแอปเป็น `null` (แปลงเฉพาะเมื่อ `actor.via !== "app"`)
2. หน้าเว็บฝั่งลูกค้า `/m/*` แสดงอีเมลพนักงานจากข้อ 3 เช่นกัน · กติกา "หน้าเว็บคงเดิม" เขียนถึงหน้าของพนักงาน — ข้อสอบไม่บังคับทางใด รอผู้คุมตัดสิน

## ง. ตรวจแล้วไม่ต้องแก้
- `member/notifications.ts:762-763` — ที่อยู่ผู้รับของปุ่มทดสอบส่งหาตัวเอง ไม่ใช่ชื่อแสดง · ผลของฟังก์ชันไม่มีช่องที่อยู่
- `marketing/campaigns-actions.ts:143` — ที่อยู่ผู้รับ + server action ของเว็บ คืนอีเมลของตัวผู้กดเอง ไม่มี op
- `member/me.ts` me.history (`api/ops/me.ts:315`) — ตัดช่อง `actor` ออกแล้ว (C2)
- `member/insights.ts:81` · `staff-app.ts:181` (`/api/mobile/member/*` เดิม) — ใช้เฉพาะ title/summary/badge ไม่ใช้ actor
- `member/activity.ts` (members.activity) · tier-history · ความยินยอม · บัตรของขวัญ · แคมเปญ — คืนเฉพาะ id พนักงาน ไม่มีชื่อ/อีเมล
- `member/list.ts:431,706` (ตาราง + ส่งออก CSV) · `chat-bridge.ts:268` — `displayOf` ไม่ได้รับแผนที่ชื่อ จึงออกเป็น id ดิบ · ถ้าวันหน้าเติมชื่อ ต้องผ่านของกลาง
- `point/lots.ts` เหตุผลของแต้มที่ให้ทันที (`purchase.ts:116`) — ไม่มีชื่อผู้ขอ
- `giftcard/postings.ts` `posting-notes.ts` แจ้งเจ้าของ — ข้อความไม่มีชื่อผู้ทำ
- รายงาน (`reports.ts`) — `email` คือที่อยู่ผู้รับรายงาน
- (แก้คำตัดสิน 1 ม.ค.) ชื่อจาก `HrEmployee` เคยกันไว้ว่านอกกติกา — ผิด: เป็นช่องพิมพ์เอง ใส่อีเมล/เบอร์ได้ และออกถึงลูกค้าทาง `me.get` ⇒ อยู่ในกติกาแล้ว (ข้อ ซ.)
- ข้อความที่คนพิมพ์เอง (เหตุผล บันทึก คำตอบรีวิว) — ไม่แปลง

## จ. นอกโซนสมาชิก รูปแบบเดียวกัน (จดไว้ ไม่แก้ · ยังไม่ได้ไล่ปลายทางทุกจุด)
- โซนฐาน: `src/lib/ai/tools-kanban.ts:153,163` (ผู้ช่วย/MCP ตอบชื่อ-อีเมลผู้รับงาน) · `src/lib/ai/secretary/members.ts:74,194` · `secretary/rooms.ts:377` · `secretary/views.ts:151` · `secretary/teach.ts:64` · `secretary/page-context.ts:134` · `src/lib/platform/kanban-outbound.ts:76` · `src/lib/platform/support.ts:104` (หลังบ้านแพลตฟอร์ม)
- บัญชี: `account/access.ts:468` · `attachment.ts:365` · `audit-trail.ts:130` · `goods-report.ts:184` · `pos-link.ts:151` · `service.ts:5114,7224`
- แชท: `chat/service.ts:63` (คืนทั้งชื่อและช่อง email)

## ฉ. ผลแดงบนโค้ดปัจจุบัน (31 ธ.ค. · ฐาน QC · studio)
ผ่าน 36/74 · แดง 38 ข้อ อยู่ที่พนักงาน "ไม่ตั้งชื่อ" (a) กับ "ชื่อเป็นอีเมล" (b) และ R12 เท่านั้น · ตัวเทียบ "มีชื่อจริง" (c) เขียวทุกข้อ · หน้าเว็บคงเดิม (W1a–c) เขียว · เก็บกวาดครบ
ยังไม่ได้พิสูจน์ว่าเขียวหลังแก้ เพราะของกลางยังไม่มี

## ช. ที่แก้แล้ว (1 ม.ค. 2570)
- กติกาของของกลาง: ไม่มีชื่อ · มีรูปอีเมล · เป็นเบอร์โทรทั้งช่อง → "ผู้ใช้"
- เลนลูกค้า (ข้อ 3): `meGet` ส่ง `shownStaffName` เสมอ ⇒ ทั้ง `GET /me` และหน้า `/m/*` ได้ "ผู้ใช้" (ตอบข้อ ค.2)
- ข้อ 1 2 4 5: `getMember360` `resolveLookupNames` `listHistory` รับ `staffName` เพิ่ม · op ส่ง `shownStaffName` · หน้าเว็บพนักงานไม่ส่ง = ค่าเดิม
- ข้อ 6–10: แปลงใน handler ของ op · `member/privacy.ts` ไม่ถูกแตะ
- ข้อ 9–11 ทางแอปคง `null` (ค.1) รวม `rewards.fulfil` ซ้ำที่เดิมไม่มีตัวกรอง · `app-loyalty.ts` เปลี่ยนตัวกรองเขียนมือเป็นของกลาง
- ข้อ 12: เฉพาะคำขอใหม่ · ชื่อที่แสดงไม่ได้ = "ไม่ทราบชื่อ" (คำเดิมของข้อความนี้)

## ซ. รอบตีกลับของผู้ตรวจอิสระ (1 ม.ค. 2570)
- แถวเก่า "ผู้ขอ: <อีเมล>" ในสมุดแต้ม และคำขอค้างที่เพิ่งอนุมัติ: ปิดตอนอ่านที่ `point/service.ts` listCustomerLedger จุดเดียว ⇒ ครอบ `points.ledger` · `privacy.export` · ลูกค้าขอสำเนาจาก `/m` · จับเฉพาะข้อความที่ระบบเขียน ("แต้มจากยอดซื้อ … — ผู้ขอ: …") · ฐานไม่ถูกแตะ · หน้ารายการแต้มฝั่งพนักงานใช้ listPointLedgerForMemberSystem ค่าเดิม
- LOOKUP→EMPLOYEE (`me.get` `members.get` `members.duplicates.compare`) · `reviews.list/get` `staff.name` · `privacy.hrPositions` `unlinked[].name` · ชื่อเป็นข้อความว่าง → "ผู้ใช้"
- เอกสาร API ข้อ 19: ชื่อพนักงานอาจเป็น "ผู้ใช้" ให้แยกคนด้วย id

หนี้
- กลับด้าน `staffName` ให้ปิดโดยปริยาย และให้หน้าเว็บพนักงานเป็นฝ่ายขอค่าเต็ม (วันนี้ผู้เรียกใหม่ที่ลืมส่ง = ได้อีเมล)
- ชื่อเก่าที่มี " — " คั่นอยู่ในตัวชื่อเอง ถูกอ่านแค่ส่วนแรก (ข้อความไม่มีตัวคั่นอื่นให้แยก)
- ตรวจแล้วไม่ใช่ชื่อแสดง: `settings.get` `reports.schedule.emails` = ที่อยู่ผู้รับที่ร้านตั้ง

## ฌ. ชื่อช่างในแถวประวัตินัด (1 ม.ค. 2570 · ผู้ตรวจอิสระรอบสอง)
- `member-bridges.ts` เขียน `BookingStaff.name` ลง `summary` และ `data.staffName` ดิบ · ไม่แตะผู้เขียน (โซนฐาน) และไม่แตะแถวเก่า — ปิดตอนอ่านด้วย `member/activity-staff.ts` withoutStaffContact
- ใช้ที่: listActivity (`members.activity` · หน้า `/m/[slug]/history`) · listHistory เมื่อผู้เรียกส่ง `staffName` (`members.history` · `members.get` รวมประตูแอป · `me.history` · การ์ดสรุป `/api/mobile/member/summary` ที่พบเพิ่ม) · exportBundle (`privacy.export` · ลูกค้าขอสำเนา · ปุ่มส่งออกของร้านใช้ก้อนเดียวกัน)
- ชื่อช่างจริงยังแสดงถึงลูกค้า (เหมือนหน้าจองสาธารณะ) · แท็บประวัติและแผงแชทบนเว็บพนักงานค่าเดิม
