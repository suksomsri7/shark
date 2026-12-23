# M0 — รายการอ้างอิงฉบับปิด · ระบบสมาชิก (รวมคูปอง แต้ม รางวัล)

> ใบ M0 ของ session "สมาชิก" · 23 ธ.ค. 2569 · สาขา `session/native-member` · ฉบับตรวจโค้ด + เทียบจอจริงบางส่วน
> ฐานข้อมูล: Postgres local แยกของตัวเอง `sharkqc_nativemember` (127.0.0.1:55439) สร้างใหม่ + `prisma migrate deploy` ครบ + `scripts/seed-member-qc.mts` (ร้าน SIAM DIVE MEMBER QC · สมาชิก 60) + ข้อมูลเสริม (รางวัล 2 · การ์ดสแตมป์ 1 · แบบ voucher 1 · กลุ่ม 1 · แคมเปญร่าง 1 · journey 1 · คูปอง 1 · ลิงก์ที่มา 1 · กฎแต้ม 1 · โปรแกรมแนะนำ · นโยบายร่าง 1 · webhook 1 · คีย์ API 1 · ตั้งค่า gift card) · ไม่ได้แตะ `.env` จริง และไม่ได้แตะ Neon QC1
> ป้าย: **[จอจริง]** = เห็นในเบราว์เซอร์ (Chrome ผ่าน playwright-core, `next dev` พอร์ต 3471) · **[โค้ด]** = ยืนยันจากไฟล์/ผลรันสคริปต์ · **[ยังไม่ได้เทียบจอจริง]**

## 0. ข้อสรุปสั้น
1. ตัวเลขโค้ดตรงกับ INVENTORY ทุกตัว: op 213 (read 98 · write 107 · danger 8) · tool 144 · 25 ไฟล์ · เลน key 195 / customer 14 / public 4
2. ตารางข้อ 2.1 ของ INVENTORY: ตรวจ **ทั้ง 118 แถว** แบบอัตโนมัติ (ฟังก์ชัน:บรรทัด 101 จุดตรงทุกจุด · 17 แถวที่อ้าง `page.tsx` ไม่มีเลขบรรทัด) · ปุ่ม `disabled` ข้อ 2.2 ตรงโค้ด
3. **เทียบกับหน้าจอจริงได้เพียง 8 จาก 54 หน้า (43 หน้าสมาชิก + hub 4 + หน้ารุ่นเก่า 7)** (hub 4 ระบบ · assistant · campaigns · campaigns/new · members) — เซิร์ฟเวอร์ dev ถูก OOM (cgroup 5G) แล้วหลังรีสตาร์ท route 404 ทั้งหมด (แคช turbopack เสีย) — หยุดตามกติกา 40 นาที · ที่เหลือ **ยังไม่ได้เทียบจอจริง**
4. ส่วนต่างที่พบ: (ก) op ที่ไม่มีปุ่ม 44 → **49** (เพิ่ม 5) (ข) `findDuplicatesAction` ไม่ใช่ "อ่าน" — เขียนฐาน (ค) เจอทางแก้ข้อมูลสมาชิก v1 ที่ยังเข้าได้ด้วย URL (`/app/members/{id}`) เพิ่ม 1 รายการ (L023) (ง) ชื่อฟังก์ชันซ้ำ `redeemRewardAction` 2 ไฟล์

## 1. ตัวเลขที่ยืนยันแล้ว

| รายการ | จำนวน | ยืนยันจาก | หมายเหตุ |
|---|---|---|---|
| ปุ่ม/การกระทำฝั่งพนักงานบนเว็บ v2 (A001–A118) | **118** | โค้ด (ครบ 118) + จอจริง (บางส่วน — ดูข้างล่าง) | เปลี่ยนข้อมูล/ส่งออก 85 + อ่าน 33 ตามตาราง 2.1 · นับจากแถวของ INVENTORY ไม่ได้นับปุ่มใหม่จากจอ |
| ปุ่ม `disabled` ที่ต้องมีใน native (ข้อ 2.2) | 6 กลุ่ม | โค้ด + จอจริง (members list: 3 ปุ่มบนแถบทำหลายคน · ให้ AI ร่าง ในตัวสร้างแคมเปญ) | `Member360.tsx:122-135,236-239` · `MembersTable.tsx:111-117` · `ReviewMember360.tsx:77` · `CampaignWizard.tsx:322` · `ChatMemberPanel.tsx:312-314` |
| หน้าฝั่งพนักงานของสมาชิก v2 | 45 `page.tsx` = 43 หน้าจริง + 2 redirect (`customers` `import`) | โค้ด (`find`) | จอจริงเข้าถึงแล้ว 4 hub + 4 หน้า |
| หน้ารุ่นเก่า point/reward/coupon | 7 (+ marketing 1 ไม่นับ) | โค้ด | **ยังไม่ได้เทียบจอจริง** (7 หน้า) |
| REST op `/api/v1/member` | **213** = read 98 · write 107 · danger 8 | โค้ด (`grep -c "defineMemberOp({"` + โหลดทะเบียนจริงด้วย tsx) | ตรงทุกไฟล์ (7+9+8+8+21+13+2+9+11+3+4+10+6+8+14+5+14+10+11+5+8+6+3+12+6) |
| op ที่ประกาศ tool | 144 | โค้ด (โหลดทะเบียน) | ตรง INVENTORY |
| op ต่อเลน | key 195 · customer 14 · public 4 | โค้ด | เลนลูกค้า/สาธารณะ 18 ตัว **นอกขอบเขตจอ native ของพนักงาน** |
| op ที่มีปุ่ม/จอรองรับ (เลน key) | 146 | โค้ด (เทียบคอลัมน์ REST ของตาราง 3.2) | รวม op อ่านที่ป้อนข้อมูลให้จอ 32 ตัว (ข้อ 2) |
| op ที่ไม่มีปุ่มเลย (ต้องมีจอ) | **49** = 44 ของ INVENTORY 3.3 + 5 ที่ตกหล่น | โค้ด (ตรวจ 3.3 ด้วยการหักลบกับตาราง 3.2) · จอจริงยืนยันว่าไม่มีปุ่มได้เฉพาะหน้าที่เปิดแล้ว | `members.brief` · `members.import.status` · `sources.touch` · `ping` · `channels.list` |
| ปุ่มที่ไม่มี op | 19 แถวไม่มี + 4 แถวบางส่วน | โค้ด (ตาราง 3.2) | ไม่ได้เปลี่ยน: A004 A005 A015 A033 A063 A066 A068 A071 A089 A090 A095 A099 A112–A118 · บางส่วน A002 A007 A026 A072 |
| จอรุ่นเก่า point/reward/coupon (การกระทำ) | **22** (+1 ทางเก่าของสมาชิก v1 = L023) | โค้ด (ฟังก์ชัน:บรรทัด 10/10 จุดที่ตรวจตรง) | ไม่มี REST ของระบบเอง ใช้ 30 op ของสมาชิก v2 |
| server action ที่ไม่มีจอเรียก (ข้อ 2.3) | 22 | โค้ด `grep -rlw` ใน `*.tsx` | 21 ตัวไม่มีผู้เรียกจริง · `redeemRewardAction` ชื่อซ้ำ (ข้อ 2) |
| **รวมรายการอ้างอิงที่ใช้นับ 100%** | **118 + 49 + 23 = 190** | | A001–A118 · R001–R049 · L001–L023 |

## 2. ส่วนต่างจาก INVENTORY

| # | เรื่อง | INVENTORY | พบจริง | หลักฐาน |
|---|---|---|---|---|
| 1 | op ที่ไม่มีปุ่ม | 44 ตัว (ข้อ 3.3) | **49** — ตกหล่น 5: `members.brief` `members.import.status` `sources.touch` (write) `ping` `channels.list` · ใน 44 ตัวนั้น `members.setTags` `members.resolve` `rewards.toggle` ถูกอ้างในแถว A002 A006 A039 แต่ในทางปฏิบัติเป็น "ไม่มีปุ่มรายคน/ไม่มีปุ่มสลับ" ตามที่ 3.3 ว่า จึงคงไว้ | `ops.json` ที่ได้จากทะเบียนจริง · สคริปต์ `scratchpad/m0/opsets.cjs` |
| 2 | op อ่านที่ป้อนจอ แต่ INVENTORY ไม่ได้เขียนไว้ในคอลัมน์ REST (เพราะใช้ "/" รวม) | — | 32 ตัว: `tiers.list` `tiers.rules.get` `tiers.history` `points.balance` `points.rules.list` `points.settings.get` `stamps.cards.list` `rewards.list` `vouchers.templates.list` `vouchers.forMember` `giftcards.settings.get` `segments.fields/list/get/members` `journeys.list/presets` `reviews.settings.get` `reviews.get` `referrals.program.get` `notifications.templates.list` `notifications.stats` `reports.rfm/tiers/promotions/sources/cohort` `settings.get` `apikeys.list` `webhooks.list` `webhooks.deliveries` `fields.layout` `privacy.policies.list` `privacy.sensitive.list` `privacy.hrPositions` | ไม่นับเป็นรายการใหม่ — เป็นข้อมูลที่หน้าจอเดิมแสดงอยู่แล้ว (นับรวมในแถว A ของหน้านั้น) |
| 3 | A011 `findDuplicatesAction` | "อ่าน*" (ไม่แน่ใจ) | **เขียนฐาน** — เรียก `party.recordMergeCandidates` ซึ่ง `create` แถว `PartyMergeCandidate` ทุกคู่ใหม่ → ปุ่ม "สแกนหาตัวซ้ำใหม่" และ op `members.duplicates.list` (ชนิด read) มีผลข้างเคียงเขียนฐาน | `lib/modules/member/profile.ts:1601` · `lib/modules/party/service.ts:329-349` |
| 4 | ฟอร์มสมาชิก v1 | ไม่รู้ว่าถูกเรนเดอร์ไหม | ดูส่วน 4 ข้อ (4) — เพิ่ม **L023** | |
| 5 | ชื่อฟังก์ชันซ้ำ | `redeemRewardAction` อยู่ใน 2.3 (ไม่มีผู้เรียก) | มี 2 ตัวชื่อเดียวกัน: v2 `reward/reward-actions.ts:100` (ไม่มีผู้เรียกจริง) กับ v1 `lib/actions/systems.ts:207` (ถูกเรียกจาก `reward/forms.tsx:4`) = L019 | `grep -rlw` |
| 6 | หน้า hub สมาชิก `/app/sys/{id}` | "หน้าหลักของระบบ ลิงก์ไปหมวดต่าง ๆ" | **[จอจริง]** เป็น hub แบบ v1: การ์ดลิงก์ไปที่ `/member/customers` · `/member/import` (ทั้งคู่ redirect) · `/member/plans` · `/member/tiers` · `/member/subscribe` · `/member/settings/fields` — ไม่มีลิงก์ตรงไป points/stamps/rewards/promotions/campaigns/reports (ไปได้จากแถบเมนูในหน้าลูก) · แพ็กเกจ v1 (A115–A118) จึง "ยังมีทางเข้าบนจอจริง" ผ่าน hub | `crawl-part1.json` hub-member · `member/ui.tsx:102-160` |
| 7 | หน้า assistant | ปุ่ม "ส่ง" | มีปุ่มคำถามตัวอย่าง 4 ปุ่มด้วย (ลูกค้า Gold ที่ไม่มา 60 วัน · สรุปรีวิวเดือนนี้ · ภาพรวมสมาชิกเดือนนี้ · ใครแนะนำเพื่อนมาได้มากที่สุด) — เป็นตัวช่วยกรอกคำถามเข้า A112 ไม่ใช่การกระทำใหม่ **[จอจริง]** | |
| 8 | ตัวสร้างแคมเปญ (A056–A059) | ปุ่ม 4 อย่าง | **[จอจริง]** มีเพิ่ม: สวิตช์ช่องทาง 4 (LINE · อีเมล · SMS · push) · เลือก voucher แนบ · ช่อง "คูปองโค้ด" · ติ๊ก A/B + ตั้งเวลา + กลุ่มเทียบ (disabled จนกว่าติ๊ก) · ลิงก์ "เพิ่มเงื่อนไข" ไป `segments/new` — ทั้งหมดเป็นช่องของ A057–A059 ไม่เพิ่มการกระทำ · ปุ่ม "ทดสอบส่ง" (A058) **ไม่เห็นบนจอรอบแรก** (`CampaignWizard.tsx:457` — ปรากฏเมื่อเปิดขั้นท้าย) → ยังไม่ได้เห็นจริง | |
| 9 | จำนวน server action | 159 ใน 8 โมดูล | นับได้ **151** ใน 30 ไฟล์ `"use server"` ของ 8 โฟลเดอร์ (member · point · stamp · reward · giftcard · voucher · marketing · coupon) — ส่วนต่าง 8 ยังหาที่มาไม่ได้ (อาจนับไฟล์ `lib/actions/systems.ts` ซึ่งไม่ใช่โมดูล) | `scratchpad/m0/actions.txt` |
| 10 | ฝั่งลูกค้า | `me-actions.ts` 4 ตัวที่ไม่มีจอเรียก | พบอีก 1 ตัวฝั่งลูกค้า `registerMyPushDeviceAction` ไม่ได้อยู่ในตาราง `/m` (นอกขอบเขตจอพนักงาน) | `me-actions.ts` |
| 11 | โค้ดค้างใน `member/ui.tsx` | — | `MemberCustomersSection` · `MemberTiersSection` · `MemberImportSection` ไม่มีผู้เรียกเลย (hub ใช้ `MemberHub` อย่างเดียว) | `grep` ทั้ง `src/` |

## 3. รายการอ้างอิงฉบับปิด

จอ native อ้างตาม INVENTORY ข้อ 7 (N01–N40) · "—" = ไม่ต้องมีจอ

### 3.1 A001–A118 — ปุ่ม/การกระทำบนเว็บ v2 (op มาจากตาราง 3.2 ของ INVENTORY)
| รหัส | หมวด | การกระทำ | op | จอ native | ชนิด |
|---|---|---|---|---|---|
| A001 | รายชื่อสมาชิก | ค้นหา/กรอง (ระดับ·สาขา·แท็ก·ฟิลด์) · ใช้ตัวกรอง · ล้างตัวกรอง · เปลี่ยนหน้า | members.list / members.search | N04 | อ่าน |
| A002 | รายชื่อสมาชิก | แท็ก (ทำกับหลายคนที่ติ๊กเลือก) | บางส่วน: members.setTags (ทีละคน ไม่มี bulk) | N04 | เขียน |
| A003 | รายชื่อสมาชิก | ส่งออก CSV | members.export | N04 | ส่งออก |
| A004 | รายชื่อสมาชิก | บันทึกมุมมอง (ส่วนตัว/ทีม/ทั้งร้าน) | ไม่มี | N04 | เขียน |
| A005 | รายชื่อสมาชิก | ลบมุมมอง | ไม่มี | N04 | เขียน |
| A006 | สมัครสมาชิก | ตรวจเบอร์ซ้ำอัตโนมัติขณะพิมพ์ | members.search / members.resolve | N05 | อ่าน |
| A007 | สมัครสมาชิก | QR LIFF (ขอลิงก์สมัครของร้าน) | บางส่วน: sources.links.list | N05 | อ่าน |
| A008 | สมัครสมาชิก | บันทึกและออกบัตร | members.create | N05 | เขียน |
| A009 | โปรไฟล์ 360 | ดูโปรไฟล์ 360 (แท็บ โปรไฟล์/กระเป๋าสิทธิ์/ประวัติ/รีวิว/แนะนำเพื่อน) | members.get · wallet.get · tiers.evaluate · consents.get · members.identities.list | N06 | อ่าน |
| A010 | โปรไฟล์ 360 | กรองประวัติ (ชนิด/ช่วงเวลา/สาขา) · โหลดเพิ่ม | members.history | N06 | อ่าน |
| A011 | สมาชิกซ้ำ | สแกนหาตัวซ้ำใหม่ | members.duplicates.list | N09 | อ่าน* |
| A012 | สมาชิกซ้ำ | เปิดเทียบคู่ซ้ำ | members.duplicates.compare | N09 | อ่าน |
| A013 | สมาชิกซ้ำ | ไม่ใช่คนเดียวกัน | members.duplicates.dismiss | N09 | เขียน |
| A014 | สมาชิกซ้ำ | ยืนยันรวม (ต้องพิมพ์ MERGE) | members.merge (danger) | N09 | เขียน·ย้อนไม่ได้ |
| A015 | นำเข้าสมาชิก | เลือกไฟล์ CSV/Excel + จับคู่คอลัมน์อัตโนมัติ | ไม่มี (REST รับแถวที่แยกแล้ว) | N10 | อ่าน |
| A016 | นำเข้าสมาชิก | ตรวจข้อมูล | members.import.start (dryRun:true) | N10 | อ่าน |
| A017 | นำเข้าสมาชิก | นำเข้า N คน (เลือกวิธีจัดการคนซ้ำ) | members.import.start | N10 | เขียน |
| A018 | นำเข้าสมาชิก | เพิ่มตัวเลือกของฟิลด์ระหว่างจับคู่ | fields.update | N10 | เขียน |
| A019 | ระดับสมาชิก | เพิ่มระดับ | tiers.create | N11 | เขียน |
| A020 | ระดับสมาชิก | เลื่อนลำดับไปทางซ้าย/ขวา | tiers.reorder | N11 | เขียน |
| A021 | ระดับสมาชิก | เก็บระดับนี้เข้าคลัง (ย้ายสมาชิกไประดับอื่น) | tiers.archive | N11 | เขียน |
| A022 | ระดับสมาชิก | ทดลองรันได้ | tiers.rules.dryRun | N11 | อ่าน |
| A023 | ระดับสมาชิก | ทบทวนระดับทันที (ปุ่มหลังทดลองรัน · TierDryRun.tsx:80) | tiers.reviewNow | N11 | เขียน |
| A024 | ระดับสมาชิก | บันทึก (ชื่อ·สี·ระดับเสียเงิน·สิทธิประโยชน์) | tiers.update + tiers.benefits.set | N12 | เขียน |
| A025 | ระดับสมาชิก | บันทึกกฎ (เลื่อนขึ้น/คงระดับ/ช่วงผ่อนผัน) | tiers.rules.set | N12 | เขียน |
| A026 | แต้ม | กรองสมุดแต้มทั้งร้าน (ชนิด/สาขา) | บางส่วน: points.ledger (รายคนเท่านั้น) · reports.points | N13 | อ่าน |
| A027 | แต้ม | บันทึกการปรับแต้ม — แจก (+) | points.credit | N07 | เขียน |
| A028 | แต้ม | บันทึกการปรับแต้ม — หัก (−) | points.adjust (danger) | N07 | เขียน |
| A029 | แต้ม | กรองแต้มใกล้หมดอายุ (7/30 วัน) | points.expiring | N13 | อ่าน |
| A030 | แต้ม | บันทึก (อัตราได้/ใช้แต้ม · ฐานคิด · วิธีหมดอายุ · ตัวเลือกเสริม) | points.settings.set | N14 | เขียน |
| A031 | แต้ม | + เพิ่ม / แก้ไข กฎแต้ม (ตามระดับ · โบนัสหมวด/สินค้า · ช่วงเวลา · บันทึกเหตุการณ์) | points.rules.upsert | N14 | เขียน |
| A032 | แต้ม | เปิด/ปิดกฎ | points.rules.toggle | N14 | เขียน |
| A033 | แต้ม | ลบ (กฎ) | ไม่มี | N14 | เขียน |
| A034 | สะสมตรา | เปิด/ปิดการ์ด (สวิตช์ในตาราง) | stamps.cards.toggle | N15 | เขียน |
| A035 | สะสมตรา | บันทึก (สร้างการ์ด: ช่อง·กติกา·รางวัล·PIN·ระดับ/สาขา) | stamps.cards.create | N16 | เขียน |
| A036 | สะสมตรา | บันทึก (แก้การ์ด) | stamps.cards.update | N16 | เขียน |
| A037 | สะสมตรา | ดูสถิติของการ์ด | stamps.stats | N15 | อ่าน |
| A038 | ของรางวัล | บันทึก (เพิ่มของรางวัล) | rewards.create | N17 | เขียน |
| A039 | ของรางวัล | บันทึก (แก้ของรางวัล · แสดงในแคตตาล็อก) | rewards.update (+ rewards.toggle) | N17 | เขียน |
| A040 | ของรางวัล | สแกน QR / พิมพ์รหัส (ค้นใบแลก) | rewards.redemptions.lookup | N18 | อ่าน |
| A041 | ของรางวัล | ส่งมอบแล้ว | rewards.fulfil | N18 | เขียน |
| A042 | ของรางวัล | ยกเลิก (คืนแต้ม) | rewards.cancel | N18 | เขียน |
| A043 | ของรางวัล | ดูประวัติการแลก | rewards.redemptions.list | N19 | อ่าน |
| A044 | Gift Card | ขาย Gift Card (มูลค่า·ผู้รับ·วิธีส่ง·PIN·วิธีรับเงิน) | giftcards.sell | N20 | เขียน |
| A045 | Gift Card | เลือกการคิด VAT (รายใบ / เลือกให้ทุกใบที่ยังไม่ได้เลือก) · บันทึกการเลือก | giftcards.preRegVat | N20 | เขียน |
| A046 | Gift Card | ดูรายการบัตร · กรอง ทั้งหมด/ยังไม่ได้เลือก | giftcards.list | N20 | อ่าน |
| A047 | Gift Card | บันทึกอายุบัตรและมูลค่า (รวมสวิตช์บนบอร์ด GiftCardsBoard.tsx:457) | giftcards.settings.set | N21 | เขียน |
| A048 | Voucher | ออก voucher (แบบ·สมาชิก·เหตุผล·แจ้งลูกค้าทันที) | vouchers.issue | N08 | เขียน |
| A049 | Voucher | ดู/กรองรายการ voucher | vouchers.list | N22 | อ่าน |
| A050 | Voucher | บันทึกแบบ (สร้างแบบ voucher) | vouchers.templates.create | N22 | เขียน |
| A051 | Voucher | เปิด/ปิดแบบ | vouchers.templates.toggle | N22 | เขียน |
| A052 | กลุ่มลูกค้า | ลบกลุ่ม | segments.delete (danger) | N24 | เขียน·ย้อนไม่ได้ |
| A053 | กลุ่มลูกค้า | นับจำนวนสดขณะแก้เงื่อนไข | segments.count | N25 | อ่าน |
| A054 | กลุ่มลูกค้า | บันทึกเป็น Segment (ชื่อ·เงื่อนไข·ใครเห็น) | segments.create / segments.update | N25 | เขียน |
| A055 | แคมเปญ | ดูรายการแคมเปญ | campaigns.list | N26 | อ่าน |
| A056 | แคมเปญ | เลือกกลุ่ม + นับผู้รับ | segments.count · campaigns.preview | N27 | อ่าน |
| A057 | แคมเปญ | บันทึกร่าง | campaigns.create | N27 | เขียน |
| A058 | แคมเปญ | ทดสอบส่งหาตัวเอง | campaigns.testSend | N27 | เขียน (ส่งจริง 1 ฉบับ) |
| A059 | แคมเปญ | ส่งแคมเปญ (ทันที/ตั้งเวลา · A/B 50/50 · กันกลุ่มเทียบ) | campaigns.create + campaigns.send (danger) | N27 | เขียน·ย้อนไม่ได้ |
| A060 | แคมเปญ | ดูสถิติ (variant · กลุ่มเทียบ · uplift · ผู้รับ) | campaigns.get · campaigns.stats | N26 | อ่าน |
| A061 | แคมเปญ | ยกเลิกแคมเปญ | campaigns.cancel | N26 | เขียน |
| A062 | Journey | เปิด/หยุด journey (สวิตช์ในตาราง · หยุดชั่วคราว/เปิดใช้อีกครั้ง) | journeys.toggle | N28 | เขียน |
| A063 | Journey | ทำสำเนา | ไม่มี | N28 | เขียน |
| A064 | Journey | ดูสถิติ + รายการรันล่าสุด | journeys.get · journeys.stats · journeys.runs | N28 | อ่าน |
| A065 | Journey | บันทึก Journey (preset · ทริกเกอร์ · เงื่อนไข · การกระทำ/รอ · เปิดใช้ทันที) | journeys.create / journeys.update | N29 | เขียน |
| A066 | Journey | ทดลองรัน | ไม่มี | N29 | อ่าน |
| A067 | รีวิว | กรองรีวิว (ดาว·บริการ·พนักงาน·สาขา·ยังไม่ตอบ·ที่ซ่อนไว้) · ดูเพิ่ม | reviews.list · reviews.stats | N30 | อ่าน |
| A068 | รีวิว | ให้ AI ร่างคำตอบ | ไม่มี | N30 | อ่าน (ใช้เครดิต AI) |
| A069 | รีวิว | ส่งคำตอบ | reviews.reply | N30 | เขียน |
| A070 | รีวิว | ซ่อนรีวิวนี้ → ยืนยันซ่อน | reviews.hide | N30 | เขียน |
| A071 | รีวิว | เลิกซ่อน | ไม่มี | N30 | เขียน |
| A072 | รีวิว | สรุปใหม่ (สรุปรีวิวด้วย AI) | บางส่วน: reviews.summary (อ่านอย่างเดียว) | N30 | เขียน (แคชสรุป) |
| A073 | รีวิว | บันทึกตั้งค่า (ขอรีวิวหลัง N ชม. · คะแนนที่เปิดการ์ด · บอร์ด · ผู้รับมอบ) | reviews.settings.set | N31 | เขียน |
| A074 | แนะนำเพื่อน | เปิด/ปิดโปรแกรมแนะนำเพื่อน | referrals.program.set | N32 | เขียน |
| A075 | แนะนำเพื่อน | บันทึกการตั้งค่า | referrals.program.set | N32 | เขียน |
| A076 | แนะนำเพื่อน | ปฏิเสธ (รายการแนะนำที่น่าสงสัย) | referrals.reject | N32 | เขียน |
| A077 | แนะนำเพื่อน | ดูแดชบอร์ด/อันดับ/รายการล่าสุด | referrals.stats · referrals.leaderboard · referrals.list | N32 | อ่าน |
| A078 | รายงาน | ดูรายงาน (ภาพรวม · RFM · ระดับ · แต้ม · โปรโมชัน · ที่มา · cohort) | reports.overview/rfm/tiers/points/promotions/sources/cohort | N33 | อ่าน |
| A079 | รายงาน | ส่งออก CSV | reports.export (GET /reports/{tab}/csv) | N33 | ส่งออก |
| A080 | รายงาน | ตั้งเวลาส่งอีเมลรายงาน → บันทึก | settings.set (ก้อนรวม) | N33 | เขียน |
| A081 | ตั้งค่า: ฟิลด์ | เพิ่มส่วน | fields.sections.create | N34 | เขียน |
| A082 | ตั้งค่า: ฟิลด์ | แก้ชื่อส่วน | fields.sections.update | N34 | เขียน |
| A083 | ตั้งค่า: ฟิลด์ | ลากเรียงส่วน | fields.sections.reorder | N34 | เขียน |
| A084 | ตั้งค่า: ฟิลด์ | ลบส่วน | fields.sections.delete | N34 | เขียน |
| A085 | ตั้งค่า: ฟิลด์ | เพิ่มฟิลด์ (เลือกชนิด) | fields.create | N34 | เขียน |
| A086 | ตั้งค่า: ฟิลด์ | บันทึก (แผงคุณสมบัติ: ป้าย·บังคับ·อ่อนไหว·ตัวเลือก) | fields.update (+ fields.choices.replace) | N34 | เขียน |
| A087 | ตั้งค่า: ฟิลด์ | ลากเรียงฟิลด์ | fields.reorder | N34 | เขียน |
| A088 | ตั้งค่า: ฟิลด์ | เก็บฟิลด์เข้าคลัง | fields.archive | N34 | เขียน |
| A089 | ตั้งค่า: ฟิลด์ | กู้คืน (ฟิลด์ในคลัง) | ไม่มี | N34 | เขียน |
| A090 | ตั้งค่า: ฟิลด์ | ดูตัวอย่างเทมเพลตธุรกิจ | ไม่มี | N34 | อ่าน |
| A091 | ตั้งค่า: ฟิลด์ | ใช้เทมเพลต (เลือกส่วนที่จะใช้) | fields.templates.apply | N34 | เขียน |
| A092 | ตั้งค่า: PDPA | บันทึกเป็นร่าง / บันทึกและบังคับใช้ทันที (นโยบายเวอร์ชันใหม่) | privacy.policies.create | N35 | เขียน |
| A093 | ตั้งค่า: PDPA | เผยแพร่ (เวอร์ชันร่าง) | privacy.policies.publish | N35 | เขียน |
| A094 | ตั้งค่า: PDPA | ตั้งใครเห็นข้อมูลอ่อนไหว (เพิ่ม/เอาตำแหน่ง·แผนกออก) | privacy.sensitive.set | N35 | เขียน |
| A095 | ตั้งค่า: PDPA | คืนค่าปริยาย (ของฟิลด์อ่อนไหว) | ไม่มี | N35 | เขียน |
| A096 | ตั้งค่า: PDPA | ดูบันทึกการเข้าถึง (กรองผู้ดู/ช่วงเวลา) + รายการคำขอ | privacy.accessLog · privacy.requests.list | N35 | อ่าน |
| A097 | ตั้งค่า: PDPA | ขอส่งออกข้อมูล (รายคน) | privacy.export | N35 | เขียน |
| A098 | ตั้งค่า: PDPA | ขอลบข้อมูล (รายคน) | privacy.erase (danger) | N35 | เขียน·ย้อนไม่ได้ |
| A099 | ตั้งค่า: PDPA | ตั้งจำนวนปีก่อนลบข้อมูลลูกค้าที่ไม่เคลื่อนไหว | ไม่มี | N35 | เขียน |
| A100 | ตั้งค่า: ที่มา | สร้างลิงก์ + QR | sources.links.create | N36 | เขียน |
| A101 | ตั้งค่า: ที่มา | เปิด/ปิดลิงก์ | sources.links.toggle | N36 | เขียน |
| A102 | ตั้งค่า: ที่มา | คัดลอกลิงก์ · ดาวน์โหลด QR | ไม่ต้องมี (ทำบนเครื่อง) | N36 | ไม่เปลี่ยน |
| A103 | ตั้งค่า: ที่มา | ดูรายงานที่มา (เลือกช่วงเวลา) | sources.report | N36 | อ่าน |
| A104 | ตั้งค่า: แจ้งเตือน | บันทึก (ข้อความแม่แบบ·เปิด/ปิด·ช่องทาง·ช่วงเงียบ) | notifications.templates.set + notifications.settings.set | N37 | เขียน |
| A105 | ตั้งค่า: แจ้งเตือน | ทดสอบส่งหาตัวเอง | notifications.testSend | N37 | เขียน (ส่งจริง 1 ฉบับ) |
| A106 | ตั้งค่า: API/webhook | สร้างคีย์ (เลือกชุดสิทธิ์·อายุ) | apikeys.create | N38 | เขียน |
| A107 | ตั้งค่า: API/webhook | เพิกถอน (คีย์) | apikeys.revoke (danger) | N38 | เขียน·ย้อนไม่ได้ |
| A108 | ตั้งค่า: API/webhook | เพิ่ม URL → บันทึกปลายทาง (webhook) | webhooks.create | N38 | เขียน |
| A109 | ตั้งค่า: API/webhook | พัก/เปิดปลายทาง | webhooks.update | N38 | เขียน |
| A110 | ตั้งค่า: API/webhook | ลบ (ปลายทาง) | webhooks.delete (danger) | N38 | เขียน·ย้อนไม่ได้ |
| A111 | ตั้งค่า: API/webhook | ทดสอบ (ยิง webhook ตัวอย่าง) | webhooks.test | N38 | เขียน (ส่งจริง) |
| A112 | ผู้ช่วย AI | ส่ง (ข้อความถึงผู้ช่วย AI) | ไม่มีใน /api/v1/member (มือถือ: /api/mobile/chat) | N39 | เขียน (บทสนทนา) |
| A113 | ผู้ช่วย AI | ยืนยัน / ยืนยันอีกครั้ง (ข้อเสนอ) | ไม่มีใน /api/v1/member (มือถือ: /api/mobile/proposals/confirm) | N39 | เขียน (รันคำสั่งจริง) |
| A114 | ผู้ช่วย AI | ยกเลิก (ข้อเสนอ) | ไม่มีใน /api/v1/member (มือถือ: /api/mobile/proposals/reject) | N39 | เขียน |
| A115 | แพ็กเกจ v1 | เพิ่มแพ็กเกจใหม่ | ไม่มี | N40 | เขียน |
| A116 | แพ็กเกจ v1 | เปิดขาย/ปิดขาย | ไม่มี | N40 | เขียน |
| A117 | แพ็กเกจ v1 | สมัครแพ็กเกจให้ลูกค้า (เงินสด/พร้อมเพย์) | ไม่มี | N40 | เขียน |
| A118 | แพ็กเกจ v1 | ยกเลิกแพ็กเกจ | ไม่มี | N40 | เขียน |
### 3.2 R001–R049 — op ที่ไม่มีปุ่มบนเว็บ (native/MCP ต้องมี ไม่งั้น "คนทำไม่ได้แต่ API ทำได้")
| รหัส | หมวด | การกระทำ | op | ชนิด | จอ native | ใน INVENTORY 3.3? |
|---|---|---|---|---|---|---|
| R001 | โปรไฟล์/สมาชิก | แก้ข้อมูลสมาชิก | members.update | write | N06 | ใช่ |
| R002 | โปรไฟล์/สมาชิก | เปลี่ยนสถานะสมาชิก (ระงับ/ใช้งาน) | members.setStatus | write | N06 | ใช่ |
| R003 | โปรไฟล์/สมาชิก | ตั้งแท็กสมาชิกรายคน | members.setTags | write | N06 | ใช่ |
| R004 | โปรไฟล์/สมาชิก | ตั้งผู้ดูแลสมาชิก | members.setOwner | write | N06 | ใช่ |
| R005 | โปรไฟล์/สมาชิก | ผูกช่องทางแชท (LINE/WhatsApp) กับสมาชิก | members.identities.link | write | N06 | ใช่ |
| R006 | โปรไฟล์/สมาชิก | ถอดช่องทางแชท | members.identities.unlink | write | N06 | ใช่ |
| R007 | โปรไฟล์/สมาชิก | บันทึกความยินยอมการตลาด | consents.set | write | N06 | ใช่ |
| R008 | โปรไฟล์/สมาชิก | จับคู่/หาสมาชิกจากตัวตน (หา-หรือ-สร้าง) | members.resolve | write | N06 | ใช่ |
| R009 | โปรไฟล์/สมาชิก | ตั้งระดับสมาชิกด้วยมือ (อันตราย) | tiers.setManual | danger | N06 | ใช่ |
| R010 | สะสมตรา | ประทับสแตมป์ให้สมาชิก | stamps.add | write | N03 | ใช่ |
| R011 | สะสมตรา | ยกเลิกตราที่ประทับ | stamps.void | write | N03 | ใช่ |
| R012 | สะสมตรา | ดูความคืบหน้าสแตมป์ของสมาชิก | stamps.progress | read | N03 | ใช่ |
| R013 | ของรางวัล | แลกรางวัลให้สมาชิก | rewards.redeem | write | N18 | ใช่ |
| R014 | ของรางวัล | เปิด/ปิดแสดงของรางวัล | rewards.toggle | write | N17 | ใช่ |
| R015 | Voucher | ยกเลิก voucher | vouchers.cancel | write | N08/N22 | ใช่ |
| R016 | Voucher | แก้แบบ voucher | vouchers.templates.update | write | N08/N22 | ใช่ |
| R017 | Voucher (ขั้นตอนตอนคิดเงิน) | ตรวจ voucher ตอนคิดเงิน | vouchers.validate | read | — ใช้ที่จุดขาย (ไม่มีจอ) | ใช่ |
| R018 | Voucher (ขั้นตอนตอนคิดเงิน) | ใช้ voucher ตอนคิดเงิน | vouchers.redeem | write | — ใช้ที่จุดขาย (ไม่มีจอ) | ใช่ |
| R019 | Voucher (ขั้นตอนตอนคิดเงิน) | คืนสิทธิ์ voucher ที่จองไว้ | vouchers.release | write | — ใช้ที่จุดขาย (ไม่มีจอ) | ใช่ |
| R020 | คูปอง | ดูรายการคูปอง | coupons.list | read | N23 | ใช่ |
| R021 | คูปอง | สร้างคูปอง | coupons.create | write | N23 | ใช่ |
| R022 | คูปอง | แก้คูปอง | coupons.update | write | N23 | ใช่ |
| R023 | คูปอง | เปิด/ปิดคูปอง | coupons.toggle | write | N23 | ใช่ |
| R024 | คูปอง | เช็คส่วนลดคูปอง | coupons.validate | read | N23 | ใช่ |
| R025 | คูปอง | ออกโค้ดคูปองเฉพาะคน | coupons.issuePerMember | write | N23 | ใช่ |
| R026 | คูปอง | บันทึกคูปองเข้ากระเป๋าสมาชิก | coupons.saveToWallet | write | N23 | ใช่ |
| R027 | Gift Card | เช็คยอดคงเหลือบัตร | giftcards.balance | read | N20 | ใช่ |
| R028 | Gift Card | ใช้บัตรกำนัล | giftcards.use | write | N20 | ใช่ |
| R029 | Gift Card | เติมเงินบัตร | giftcards.reload | write | N20 | ใช่ |
| R030 | Gift Card | โอนบัตร | giftcards.transfer | write | N20 | ใช่ |
| R031 | Gift Card | ระงับบัตร | giftcards.suspend | write | N20 | ใช่ |
| R032 | โปรไฟล์/สมาชิก | คำนวณส่วนลดจากกระเป๋าสิทธิ์ | wallet.quote | read | N06 | ใช่ |
| R033 | โปรไฟล์/สมาชิก | ใช้สิทธิ์จากกระเป๋าในบิล | wallet.apply | write | N06 | ใช่ |
| R034 | แต้ม | คำนวณแต้มที่จะได้ | points.quoteEarn | read | N07 | ใช่ |
| R035 | แต้ม | คำนวณแต้มที่ใช้ได้ | points.quoteBurn | read | N07 | ใช่ |
| R036 | แต้ม | ย้อนรายการแต้ม | points.reverse | write | N07/N13 | ใช่ |
| R037 | แต้ม | โอนแต้ม (ปฏิเสธคีย์ร้านโดยเจตนา) | points.transfer | write | N07/N13 | ใช่ |
| R038 | รีวิว | เชิญรีวิว | reviews.request | write | N30 | ใช่ |
| R039 | รีวิว | ส่งต่อรีวิว | reviews.escalate | write | N30 | ใช่ |
| R040 | ตั้งค่า: ที่มา | แก้ลิงก์สมัคร | sources.links.update | write | N36 | ใช่ |
| R041 | แคมเปญ | แก้แคมเปญร่าง | campaigns.update | write | N27 | ใช่ |
| R042 | โปรไฟล์/สมาชิก | สรุปลูกค้า (AI) | members.summary | read | N06 | ใช่ |
| R043 | โปรไฟล์/สมาชิก | แนะนำ voucher ที่ควรให้ (AI) | members.recommendOffer | read | N06 | ใช่ |
| R044 | โปรไฟล์/สมาชิก | ดูกิจกรรมสมาชิก | members.activity | read | N06 | ใช่ |
| R045 | โปรไฟล์/สมาชิก | การ์ดสรุปย่อสมาชิก | members.brief | read | N06 | ไม่ (เพิ่มใหม่) |
| R046 | นำเข้าสมาชิก | ดูสถานะงานนำเข้า | members.import.status | read | N10 | ไม่ (เพิ่มใหม่) |
| R047 | ตั้งค่า: ที่มา | บันทึกจุดสัมผัสที่มา | sources.touch | write | N36 | ไม่ (เพิ่มใหม่) |
| R048 | ระบบ/ยูทิลิตี | ทดสอบการเชื่อมต่อ | ping | read | — (ไม่ใช่งานของผู้ใช้) | ไม่ (เพิ่มใหม่) |
| R049 | ระบบ/ยูทิลิตี | ดูช่องทางที่ร้านเปิด | channels.list | read | — (ไม่ใช่งานของผู้ใช้) | ไม่ (เพิ่มใหม่) |
### 3.3 L001–L023 — จอรุ่นเก่า point / reward / coupon (+ ทางสมาชิก v1)
ข้อเสนอจาก INVENTORY-coupon-point-reward ข้อ 6: ทำเป็นมุมมองบนจอสมาชิก v2 (ไม่ทำ 3 ระบบแยก) · ข้อยกเว้นคือคูปองของร้านที่ไม่มีระบบสมาชิก (ไม่มี REST — ยังรอเจ้าของเลือก ก/ข)
| รหัส | หมวด | การกระทำ (หน้ารุ่นแรก) | op ที่คู่กัน | จอ native | ชนิด |
|---|---|---|---|---|---|
| L001 | คูปอง (hub) | การ์ดสรุป "คูปอง N รายการ · เปิดใช้ M" (C0) | coupons.list | N23 | อ่าน |
| L002 | คูปอง | ดูรายการคูปอง (C1) | coupons.list | N23 | อ่าน |
| L003 | คูปอง | + สร้างคูปอง (C2 `coupon/actions.ts:50`) | coupons.create | N23 | เขียน |
| L004 | คูปอง | ปิดคูปอง → ยืนยันปิด (C3 `:83`) | coupons.toggle | N23 | เขียน |
| L005 | คูปอง | เปิดคูปอง (C4 `:83`) | coupons.toggle | N23 | เขียน |
| L006 | คูปอง | เช็คส่วนลด (C5 `:98`) | coupons.validate | N23 | อ่าน |
| L007 | แต้ม (hub) | การ์ดอัตรา "X บ./แต้ม" + จำนวนสมาชิก (P0) | points.settings.get | N14 | อ่าน |
| L008 | แต้ม | ดูอัตราสะสมปัจจุบัน (P1) | points.settings.get | N14 | อ่าน |
| L009 | แต้ม | บันทึกอัตราสะสม (P2 `actions/systems.ts:252`) | points.settings.set | N14 | เขียน |
| L010 | แต้ม | เลือกสมาชิกจากรายการ (P3) | members.search / members.list | N07 | อ่าน |
| L011 | แต้ม | แจกแต้ม + (P4 `systems.ts:281` เดิน v1) | points.credit | N07 | เขียน |
| L012 | แต้ม | หักแต้ม − (P5 เดิน v1) | points.adjust (danger — ไม่มี tool) | N07 | เขียน |
| L013 | แต้ม | ดูรายการแต้มล่าสุด 30 รายการทั้งร้าน (P6) | ไม่มี (มีแค่ points.ledger รายคน · reports.points) | N13 | อ่าน |
| L014 | รางวัล (hub) | การ์ดจำนวนรางวัล/รายการแลก (R0) | rewards.list | N17 | อ่าน |
| L015 | รางวัล | ดูรายการรางวัล (R1) | rewards.list | N17 | อ่าน |
| L016 | รางวัล | + เพิ่มรางวัล (R2 `systems.ts:162`) | rewards.create | N17 | เขียน |
| L017 | รางวัล | ลบรางวัล → ยืนยันลบ (R3 `:180` = active:false) | rewards.toggle | N17 | เขียน |
| L018 | รางวัล | เลือกรางวัล + เลือกสมาชิก (R4) | rewards.list / members.search | N18 | อ่าน |
| L019 | รางวัล | แลกรางวัล → แสดงโค้ดรับของ (R5 `:207` เดิน v1) | rewards.redeem | N18 | เขียน |
| L020 | รางวัล | ดูประวัติการแลก 30 รายการ (R6) | rewards.redemptions.list | N19 | อ่าน |
| L021 | รางวัล | รับแล้ว (R7 `:315`) | rewards.fulfil | N18 | เขียน |
| L022 | รางวัล | ยกเลิก+คืนแต้ม → ยืนยัน (R8 `:327`) | rewards.cancel | N18 | เขียน |
| L023 | สมาชิก v1 (นอกระบบ sys) | บันทึกแก้ข้อมูลสมาชิกในหน้า `/app/members/{id}` (`customer-actions.ts:27 updateCustomerAction` · ฟอร์ม `customer-form.tsx`) — เข้าได้ด้วยการพิมพ์ URL เท่านั้น ไม่มีเมนู/ลิงก์ที่ยังใช้งาน | members.update | N06 (ใช้ทดแทน — ไม่ต้องทำจอแยก) | เขียน |

### 3.4 นอกรายการ (ไม่นับใน 190)
- เลนลูกค้า 14 op (`me.*`) + เลนสาธารณะ 4 op (`join.*`) = 18 op — จอ `/m/{slug}/*` ของลูกค้า ไม่ใช่งานของพนักงาน
- ลิงก์นำทางล้วน · ปุ่มยกเลิก/ปิด · ปุ่ม `disabled` ถาวร (ข้อ 2.2 — ต้องมีใน native แต่ไม่นับเป็นการกระทำ) · ป้ายคำถามตัวอย่างหน้า assistant
- `marketing/campaigns` รุ่นแรก (MARKETING = `coming_soon`) 2 การกระทำ — ไม่นับ (ระบบยังไม่เปิด)

## 4. คำตอบข้อค้าง (ข้อ 8 ของ INVENTORY-member)

**(8.1 / คูปอง) `coupons.*` ใช้กับระบบ COUPON แยกได้ไหม**
ใช้กับข้อมูลของระบบ COUPON ได้ แต่ต้องเรียกด้วยคีย์ของ **ระบบสมาชิก** เท่านั้น: `couponSystem()` (`src/lib/modules/member/api/ops/coupons.ts:22`) ใช้ `loyaltyCtx(actor)` → `resolveCouponSystemId` (`src/lib/modules/member/api/loyalty.ts:48`) = ระบบ COUPON ที่ผูกสาขาเดียวกัน ถ้าไม่มีให้ใช้ระบบ COUPON ตัวแรกของร้าน ถ้าไม่มีเลยตอบ 422 "ยังไม่ได้เปิดระบบคูปอง" · สรุป: ร้านที่เปิดแต่คูปอง ไม่มีระบบสมาชิก = ไม่มีคีย์ → ไม่มี REST (ตรงที่ INVENTORY-coupon-point-reward ข้อ 1.3 ว่า) · ยังไม่ได้ยิงจริง

**(2) `findDuplicatesAction` เขียนฐานหรือคำนวณสด**
**เขียนฐาน** — `duplicates-actions.ts:46` → `findDuplicates` (`profile.ts:1594`) เรียก `party.recordMergeCandidates(tenantId)` (`profile.ts:1601`) ซึ่งสแกนทั้งร้านแล้ว `partyMergeCandidate.create` ทุกคู่ที่ยังไม่มี (`party/service.ts:329-349`) แล้วจึงอ่านกลับมาแสดง ⇒ แก้ประเภทแถว A011 เป็น "เขียน (บันทึกคู่ผู้ต้องสงสัย — ไม่ย้อนข้อมูลสมาชิก)" · op `members.duplicates.list` (read) มีผลข้างเคียงเดียวกัน (ต้องมี `member.customer.merge`)

**(3) คีย์สิทธิ์จริง**
- `canManageSegments` = `member.promo.manage` **หรือ** `marketing.campaign.create` (`member/segments.ts:790-792`)
- `canManageCampaigns` = `member.promo.manage` **หรือ** `marketing.campaign.create` (`marketing/campaigns.ts:170-172`)
- `canManageJourneys` = `member.promo.manage` อย่างเดียว (`member/journeys.ts:225-227`)
ผลต่อ native: คนที่มีแค่ `marketing.campaign.create` สร้างกลุ่ม/แคมเปญได้แต่ทำ journey ไม่ได้ · REST ใช้ scope `member.promo.manage` ตัวเดียว (ตาราง 3.1) ⇒ ต้องตัดสินว่าคีย์ `marketing.campaign.create` จะถูกจับคู่ในทาง mobile หรือไม่

**(4) ฟอร์ม v1 ยังถูกเรนเดอร์ที่ไหน**
- `MemberTiersForm` (`member/tier-form.tsx`) → ถูกใช้เฉพาะใน `MemberTiersSection` (`member/ui.tsx:67-78`) ซึ่ง **ไม่มีผู้เรียกเลยทั้ง `src/`** ⇒ โค้ดค้าง · `saveTierConfigAction` จึงไม่มีจอ (ไม่เพิ่มรายการ)
- `MemberEditForm` (`member/customer-form.tsx`) → ถูกเรนเดอร์ที่ `src/app/app/members/[id]/page.tsx:71` = **เส้นทางที่ใช้ได้จริง** `/app/members/{id}` (นอก `sys/`) แต่ไม่มีลิงก์ที่ยังใช้งานมาถึง (ลิงก์เดียวอยู่ใน `MemberCustomersSection` `ui.tsx:48` ที่เป็นโค้ดค้าง) · `/app/members` เองเป็น redirect ⇒ เพิ่มเป็น L023 · **[ยังไม่ได้เปิดดูบนจอจริง]**
- `MemberImportSection` → ไม่มีผู้เรียก (`import/page.tsx` redirect ไป `members/import`) · `importCustomersAction` ค้างเช่นกัน

**(5) จอแชท/อนุมัติของแอปมือถือรองรับ `member.*` ไหม**
- ฝั่งยืนยัน: **รองรับ** — `POST /api/mobile/proposals/confirm` (`src/app/api/mobile/proposals/confirm/route.ts`) เรียก `executeProposal` ตัวกลาง → `isMemberKind(kind)` → `dispatchMemberKind` (`src/lib/ai/proposals.ts:761-764`) · kind = `member.<op id>` (`member/api/tools.ts:293-302`) · ยืนยัน 2 ชั้นส่งผ่าน `confirm2x`/`needsSecondConfirm` ทางเดียวกับโมดูลอื่น
- ฝั่งจอแอป: `apps/mobile/app/(app)/chat/[id].tsx` + `src/components/chat/ProposalCard.tsx` + `components/secretary/{ApprovalCard,FullCardSheet,EditSheet,RejectSheet}.tsx` เป็นจอกลางแบบ kind-agnostic · `src/api/secretary.ts:1279-1281` จัดชนิด "เงิน/ส่งถึงลูกค้า" ให้ `member.points.` `member.giftcards.` `member.wallet.` `member.rewards.` `member.vouchers.` `member.campaigns.` `member.journeys.` `member.notifications.` และ `moduleOfKind` (`:624`) ให้ module = `member`
- **ไม่พบ** การแสดง "ก่อน → หลัง" แบบเฉพาะ `member.*` (ค้น `before/after/diff` ใน `ProposalCard.tsx` `FullCardSheet.tsx` ไม่พบ) และ **ไม่ได้ตรวจ** ว่าหน้ากล่องรวมกรองเฉพาะโมดูล `member` ได้ — ข้อ N39 ยังเป็น [อนุมาน] ส่วนนี้

## 5. สิ่งที่ยังตรวจไม่ได้
1. **หน้าเว็บ 46 จาก 54 หน้ายังไม่ได้เทียบจอจริง** — ได้แก่ทุกหน้าใต้ `/member/*` ยกเว้น assistant · campaigns · campaigns/new · members(รายชื่อ) และหน้ารุ่นเก่า 7 หน้า · ปุ่มในแผ่น/เมนู/แท็บของหน้าเหล่านั้นจึงยืนยันจากโค้ดอย่างเดียว · สาเหตุ: `next dev` ใช้ RAM เกิน cgroup 5G ถูกฆ่า (kernel oom-kill 15:31) · รีสตาร์ทที่ `ISO_MEM=8G` แล้ว route ตอบ 404 ทั้งหมด (แคช turbopack หลังถูกฆ่า) · คอมไพล์รายหน้า 40–90 วินาที/หน้า ภายใต้โหลดเครื่อง ~25 → ไม่ทันกรอบ 40 นาที
2. หน้า `members/[memberId]` (โปรไฟล์ 360 · 5 แท็บ) ไม่เคยถูกเปิดบนจอจริง — ปุ่ม disabled 5 + แผง AI 2 ยืนยันจากโค้ดเท่านั้น
3. ปุ่ม "ทดสอบส่ง" ในตัวสร้างแคมเปญ ไม่ปรากฏบนจอรอบแรก (ดูส่วน 2 ข้อ 8)
4. ยังไม่ได้ยิง REST/MCP จริง — "op ไม่มีปุ่ม 49" ตัดสินจากการหักลบตารางใน INVENTORY (ไม่ได้ไล่ทุก `.tsx` ว่าไม่มีผู้เรียก op ผ่านทางอ้อม) · ข้อมูลเสริมที่ผมใส่ใช้ `runOpAsActor` เลียนแบบ actor เจ้าของ ไม่ใช่ผ่านเว็บ
5. ข้อมูล QC ไม่มี: รีวิว · การแลกรางวัล · voucher ที่ออกแล้ว · gift card ที่ขายแล้ว · แพ็กเกจ v1 — ปุ่มระดับแถว (ซ่อนรีวิว · รับแล้ว/ยกเลิก · ยกเลิก voucher · ระงับบัตร) ไม่เคยถูกแสดงบนจอ
6. จำนวน server action 151 vs 159 (ส่วน 2 ข้อ 9) · พิมพ์เขียว `docs/modules/06-member-v2.md` ไม่ได้อ่านเทียบ
7. ฐานข้อมูลจริง/ยอดแต้มเพี้ยนจาก v1 (INVENTORY-coupon-point-reward 8.1–8.2) — ไม่ได้แตะ
8. ทิ้งไว้บนเครื่อง: ฐาน `sharkqc_nativemember` บนเซิร์ฟเวอร์ Postgres 127.0.0.1:55439 (ใช้ `DROP DATABASE` เมื่อไม่ใช้) · ไฟล์ทำงานใน `/tmp/claude-0/-root/3062b6a1-18cf-548a-92a1-f52d8b1e5e2e/scratchpad/m0/` (`ops.json` `crawl-part1.json` `sec3-*.md`) · `scripts/member-expected.json` ที่ seed เขียนทับถูก `git checkout` คืนแล้ว
