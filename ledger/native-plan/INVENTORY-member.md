# INVENTORY — ระบบ "สมาชิก" (Member v2) สำหรับแผนทำจอ native

> สำรวจแบบอ่านอย่างเดียวจาก `/root/projects/shark-native-plan` (main ล่าสุด) วันที่ 23 ธ.ค. · ไม่ได้รัน build/typecheck/test
> ตัวเลขทุกตัวในไฟล์นี้นับด้วยคำสั่ง (`find` / `grep` / สคริปต์อ่านทะเบียน op) ไม่ได้ประมาณ
> ป้ายกำกับ: **[อ่านโค้ดแล้ว]** = ยืนยันจากไฟล์ · **[อนุมาน]** = สรุปจากชื่อ/คอมเมนต์ ยังไม่ได้ไล่ถึงชั้นบริการ

## 0. ตัวเลขรวม (ข้อ 8)

| รายการ | จำนวน | วิธีนับ |
|---|---|---|
| หน้าเว็บฝั่งพนักงานของระบบสมาชิก (`src/app/app/sys/[id]/member/**/page.tsx`) | **45** ไฟล์ (43 หน้าจริง + 2 หน้าที่ `redirect()` ทิ้ง: `customers`, `import`) + หน้า hub ของระบบ 1 หน้า (`sys/[id]/page.tsx` → `MemberHub`) | `find … -name page.tsx \| wc -l` |
| หน้าเว็บของระบบพี่น้องรุ่นแรก (`point` 3 · `reward` 3 · `coupon` 1 · `marketing` 1) | **8** (เป็นคนละระบบ ดูข้อ 1.3) | `find` |
| หน้าฝั่งลูกค้า (`src/app/m/[slug]/**`) | **10** `page.tsx` + 1 route (`auth/line`) | `find` |
| การกระทำฝั่งพนักงานที่มีบนจอเว็บวันนี้ (ตาราง ข้อ 2) | **118** แถว ใน 41 หน้า/กลุ่มหน้า — เปลี่ยนข้อมูล 85 · อ่าน/ส่งออก/ทำบนเครื่อง 33 | สคริปต์นับแถวของตาราง |
| server action ที่ export ในไฟล์ `"use server"` ของ 8 โมดูล | **159** ฟังก์ชัน (มี 22 ตัวที่ไม่มีจอไหนเรียก — ดูข้อ 2.3) | `grep -c "^export async function"` |
| REST op ของ `/api/v1/member` | **213** = read 98 · write 107 · danger 8 (ตรงกับ `docs/api/MEMBER-API.md` บรรทัด 4) | นับ `defineMemberOp({` ใน `ops/*.ts` |
| AI tool ของระบบนี้ | **156** = จากทะเบียน op 144 (อ่าน 71 · เขียนแบบข้อเสนอ 70 · danger 3) + รุ่นแรกเขียนมือ 8 + สกิล `coupons` 4 | นับ `tool:` ในทะเบียน + `LEGACY_MEMBER_TOOLS` + `skills.ts:785` |
| การกระทำบนจอที่ **ไม่มี REST op** ใน `/api/v1/member` | **19** (ในนั้น 3 เป็นปุ่มของหน้าผู้ช่วยที่มีทางมือถือ `/api/mobile/*` แล้ว · 4 เป็นแพ็กเกจสมาชิก v1) + **4** ที่มีแค่บางส่วน | สคริปต์ |
| การกระทำบนจอที่ **AI/MCP ทำไม่ได้** | **37** ทำไม่ได้เลย + **4** ได้บางส่วน + **2** ได้เฉพาะเลขาในแอป (MCP ไม่เห็น) · อีก 4 ไม่เกี่ยว (เป็นตัวผู้ช่วยเอง/ทำบนเครื่อง) · ทำได้ครบ 71 | สคริปต์ |
| REST op ที่ไม่มีปุ่มบนเว็บ (กลับด้าน) | **44** op ฝั่งพนักงาน (ดูข้อ 3.3) | เทียบตาราง |

ข้อสังเกตสำคัญที่สุด 3 ข้อ:
1. **จอเว็บยังไม่ครบเท่า REST** — หน้า 360 ของสมาชิกเป็นหน้าอ่านอย่างเดียว ปุ่ม "แก้ไข / ให้แต้ม / ออก voucher / ส่งข้อความ / เพิ่มเติม" ถูก `disabled` ทั้งหมด (`src/components/member/Member360.tsx:122-135`) ทั้งที่ REST มี `members.update`, `members.setStatus`, `consents.set`, `tiers.setManual` ฯลฯ ครบแล้ว ⇒ "ครอบคลุม 100% ของจอเว็บ" ยังไม่พอสำหรับเป้า "AI ทำได้ทุกอย่างที่คนทำได้" ต้องรวม op ในข้อ 3.3 ด้วย
2. **การประทับสแตมป์โดยพนักงานไม่มีบนเว็บ** — `addStampAction` / `voidStampEventAction` (`stamp/stamp-actions.ts:109,135`) ไม่มี `.tsx` ไหนเรียก ทางเดียวที่พนักงานประทับได้วันนี้คือแอปมือถือ (`/api/mobile/member/stamp`) หรือ REST
3. **ไม่มี "สะพานทั่วไป"** ให้ AI เรียก op ใดก็ได้ — เครื่องมือ 1 ตัว = op 1 ตัวที่ประกาศ `tool` ไว้เท่านั้น op ที่ไม่ประกาศคือ AI ทำไม่ได้จริง ๆ (ข้อ 4)

---

## 1. ผังเมนูและหน้า

### 1.1 ฝั่งพนักงาน — ระบบสมาชิก v2 (`/app/sys/{id}/member/…`)

ทะเบียนเมนูเดียว: `src/lib/modules/member/nav.ts` (แถบแท็บ 9 หมวด `MEMBER_NAV` + หน้าลึก `MEMBER_DEEP_NAV` + หมวดแคมเปญ `MEMBER_CAMPAIGN_NAV` + ตั้งค่า `MEMBER_SETTINGS_NAV` + ลิงก์ v1 `LEGACY_V1_LINKS`)
สิทธิ์: `src/lib/modules/member/access.ts` — OWNER ผ่านทุกคีย์ · MANAGER ผ่านทุกคีย์ **ยกเว้น 4 ตัว** ที่ต้องมอบเจาะจง (`member.settings.manage` · `member.privacy.manage` · `member.api.manage` · `member.giftcard.manage` — `access.ts:119-122`) · STAFF ต้องได้คีย์รายตัว และ "มีคีย์ `member.*` ตัวใดก็ได้ = อ่านโมดูลได้" (`canReadMember`, `access.ts:107`) · หน้าที่ไม่มีสิทธิ์ตอบ 404 ไม่ใช่ 403 **[อ่านโค้ดแล้ว]**

| เส้นทาง | ใช้ทำอะไร | ใครเห็นหน้า / ใครกดปุ่มเขียนได้ |
|---|---|---|
| `/member` (hub · `sys/[id]/page.tsx:106` → `member/ui.tsx` `MemberHub`) | หน้าหลักของระบบ ลิงก์ไปหมวดต่าง ๆ | อ่านโมดูลได้ |
| `/member/members` | ตารางสมาชิก + KPI + ตัวกรอง + มุมมองที่บันทึก + ทำกับหลายคน | อ่านโมดูลได้ · แท็กหลายคน = `member.customer.update` · ส่งออก = `member.customer.export` |
| `/member/members/new` | สมัครสมาชิกหน้าร้าน + QR LIFF | `member.customer.create` |
| `/member/members/[memberId]` | โปรไฟล์ 360 (5 แท็บ: โปรไฟล์ · กระเป๋าสิทธิ์ · ประวัติ · รีวิว · แนะนำเพื่อน) — **อ่านอย่างเดียว** | อ่านโมดูลได้ (ฟิลด์อ่อนไหวตามนโยบาย D8) |
| `/member/members/duplicates` | คู่สมาชิกซ้ำ เทียบ/รวม/ปัดตก | `member.customer.merge` |
| `/member/members/import` | ตัวช่วยนำเข้า 3 ขั้น (ไฟล์ → จับคู่ → ตรวจ → นำเข้า) | `member.customer.import` |
| `/member/customers` · `/member/import` | v1 — `redirect()` ไป `members` / `members/import` | — |
| `/member/tiers` | บันไดระดับ + ทดลองรัน + ประวัติการเปลี่ยนระดับ | อ่านได้ทุกคน · แก้ = `member.tier.manage` |
| `/member/tiers/[tierId]` | สิทธิประโยชน์ + ตัวสร้างกฎเลื่อน/คงระดับ | `member.tier.manage` |
| `/member/points` | สมุดแต้มทั้งร้าน (กรองชนิด/สาขา) | อ่านโมดูลได้ |
| `/member/points/adjust` | ปรับแต้มด้วยมือ (แจก/หัก) | `member.point.adjust` |
| `/member/points/expiring` | แต้มใกล้หมดอายุ 7/30 วัน | อ่านโมดูลได้ |
| `/member/points/settings` | อัตราแต้ม · ฐานคิด · หมดอายุ · กฎตามระดับ/โบนัส/ช่วงเวลา/เหตุการณ์ | `member.settings.manage` |
| `/member/stamps` · `/stamps/new` · `/stamps/[cardId]` | ตารางบัตรสะสมตรา · ตัวออกแบบการ์ด · แก้การ์ด + สถิติ | อ่านได้ทุกคน · แก้ = `member.loyalty.manage` |
| `/member/rewards` · `/rewards/new` · `/rewards/[rewardId]` | แคตตาล็อกของรางวัล · เพิ่ม/แก้ | แก้ = `member.loyalty.manage` |
| `/member/rewards/fulfil` | แผงรับของหน้าร้าน (สแกน/พิมพ์รหัส → ส่งมอบ/ยกเลิก) | `member.loyalty.fulfil` |
| `/member/rewards/redemptions` | ประวัติการแลก | อ่านโมดูลได้ |
| `/member/promotions` | hub 4 การ์ด: Gift Card · Voucher · **คูปอง (ยังไม่มีหน้า — `href: null`, `promotions/page.tsx:55-59`)** · Journey | อ่านโมดูลได้ |
| `/member/promotions/giftcards` | รายการบัตร + ขายบัตร + เลือกการคิด VAT ของบัตรที่ขายก่อนจด VAT | ขาย = `member.giftcard.sell` · จัดการ = `member.giftcard.manage` |
| `/member/promotions/giftcards/settings` | อายุบัตร มูลค่า การลงบัญชี | `member.giftcard.manage` |
| `/member/promotions/vouchers` | รายการ voucher + ออก voucher ให้สมาชิก | ออก = `member.promo.issue` |
| `/member/promotions/vouchers/templates` | แบบ voucher (สร้าง · เปิด/ปิด) | `member.promo.manage` |
| `/member/segments` · `/segments/[segmentId]` (รวม `new`) | รายการกลุ่มลูกค้า · ตัวสร้างเงื่อนไข (นับสด) | อ่านได้ · แก้ = `canManageSegments` (คีย์ `member.promo.manage` **[อนุมาน]**) |
| `/member/campaigns` · `/campaigns/new` · `/campaigns/[campaignId]` | ตารางแคมเปญ · ตัวสร้าง 3 ขั้น · สถิติ | แก้/ส่ง = `canManageCampaigns` |
| `/member/journeys` · `/journeys/new` · `/journeys/[journeyId]` | journey อัตโนมัติ: ตาราง · ตัวสร้าง · รายละเอียด/สถิติ | แก้ = `canManageJourneys` |
| `/member/reviews` | กล่องรีวิว · ตอบ/ซ่อน · สรุป AI · ตั้งค่าขอรีวิว | อ่านได้ · ตอบ = `member.review.reply` · ตั้งค่า = `member.settings.manage` |
| `/member/referrals` | แดชบอร์ดแนะนำเพื่อน · ตั้งค่าโปรแกรม · ปฏิเสธรายการ | แก้ = `member.referral.manage` |
| `/member/reports` | รายงาน 7 แท็บ + ส่งออก CSV + ตั้งเวลาส่งอีเมล | `member.report.view` (ตั้งเวลา = `member.settings.manage`) |
| `/member/settings/fields` | ตัวออกแบบฟิลด์ (ลากวาง · เทมเพลตธุรกิจ 17 แบบ) | `member.settings.manage` |
| `/member/settings/privacy` | นโยบายความเป็นส่วนตัว · สิทธิ์เห็นข้อมูลอ่อนไหว · บันทึกการเข้าถึง · คำขอส่งออก/ลบ · ลบอัตโนมัติ | `member.privacy.manage` (ลบ = `member.customer.delete`) |
| `/member/settings/sources` | ลิงก์สมัคร + QR ต่อช่องทาง + รายงานที่มา | `member.settings.manage` |
| `/member/settings/notifications` | ข้อความแจ้งเตือนสมาชิกต่อเหตุการณ์/ช่องทาง | `member.settings.manage` |
| `/member/settings/api` | คีย์ API · webhook · ลิงก์เอกสาร/OpenAPI · คำใบ้ MCP | `member.api.manage` |
| `/member/assistant` | แชทกับผู้ช่วย AI ของระบบสมาชิก + การ์ดข้อเสนอให้กดยืนยัน | อ่านโมดูลได้ |
| `/member/plans` · `/member/subscribe` (v1) | แพ็กเกจสมาชิกแบบเสียเงิน · สมัคร/ยกเลิกแพ็กเกจให้ลูกค้า | ด่านใน action (`subscription-actions.ts:16`) — หน้าไม่มีด่านของตัวเอง |

### 1.2 ฝั่งลูกค้า (สาธารณะ) — `/m/{slug}/…`

| เส้นทาง | ใช้ทำอะไร | การกระทำ → ฟังก์ชัน |
|---|---|---|
| `/m/[slug]/login` | เข้าด้วย OTP หรือ LINE | "ขอรหัสยืนยัน" → `me-actions.ts:58 requestOtpAction` · "ยืนยันรหัส" → `:83 verifyOtpAction` · LINE → `m/[slug]/auth/line/route.ts` |
| `/m/[slug]/join` · `/join/done` | สมัครสมาชิกเอง (LIFF/เว็บ) | `join-actions.ts:211 checkReferralAction` · `:115 lineJoinAction` · `:143 startJoinAction` · `:187 verifyJoinAction` · `:259 completeJoinAction` (ติ๊กยอมรับนโยบาย `JoinFlow.tsx:879`) |
| `/m/[slug]/card` | บัตรสมาชิก + QR `SHARK-MC:<token>` อายุ 24 ชม. | อ่าน (มี `rotateMyCardAction :202` แต่ไม่มีจอเรียก) |
| `/m/[slug]/wallet` | กระเป๋าสิทธิ์ (voucher/แต้ม/สแตมป์/gift card) | อ่าน · "ใช้" = ลิงก์ไปบัตร |
| `/m/[slug]/history` | ประวัติของฉัน | อ่าน |
| `/m/[slug]/profile` | แก้ข้อมูลตัวเอง · ความยินยอม · PDPA | "บันทึก" → `me-actions.ts:121 updateMyFieldsAction` · สวิตช์ยินยอม → `:136 setMyConsentAction` · "ส่งออกข้อมูลของฉัน" → `:156` · "ขอลบข้อมูลของฉัน" → `:169` |
| `/m/[slug]/referral` | ลิงก์/รหัสแนะนำเพื่อน | "คัดลอกลิงก์" (บนเครื่อง) |
| `/m/[slug]/review/[token]` | ให้ดาว + ข้อความ + แนบรูป | "ส่งรีวิว" → `reviews-actions.ts:131 submitReviewAction` |

REST คู่ของฝั่งลูกค้ามีครบ: เลนสาธารณะ `/join/{tenantSlug}/*` 4 op + เลนลูกค้า `/me/*` 14 op (ข้อ 3.1) — **ไม่อยู่ในขอบเขตจอ native ของพนักงาน** และ AI ของร้านไม่ถือโทเคนลูกค้าโดยเจตนา

### 1.3 ระบบพี่น้อง `point` / `reward` / `coupon` / `marketing` — **เป็นคนละระบบ ไม่ใช่ส่วนของสมาชิก v2** [อ่านโค้ดแล้ว]

แต่ละหน้าค้น `AppSystem` ด้วย `type` ของตัวเอง (`"POINT"`, `"REWARD"`, `"COUPON"`, `"MARKETING"` — เช่น `sys/[id]/point/adjust/page.tsx:13`) ต่างจากหน้าสมาชิกที่ใช้ `type: "MEMBER"` · ใน `src/lib/systems.ts:34-37,48` ทั้ง 4 เป็นรายการแยก (MARKETING = `coming_soon`) · ใช้ UI รุ่นแรก (`src/lib/modules/{point,reward,coupon,marketing}/ui.tsx` + `forms.tsx`) และ action รุ่นแรก

| หน้า | ปุ่ม | ฟังก์ชัน | REST | AI |
|---|---|---|---|---|
| `point/settings` | บันทึกตั้งค่าแต้ม | `src/lib/actions/systems.ts:252 setPointSettingsAction` | ไม่มีของระบบ POINT | ไม่มี |
| `point/adjust` | แจก/หักแต้ม | `systems.ts:281 adjustPointsAction` | ไม่มี | `point_adjust` (ในแอป) |
| `point/ledger` | ดูสมุดแต้ม | server component | ไม่มี | `customer_points` (ในแอป) |
| `reward/rewards` | + เพิ่ม · ลบ | `systems.ts:162 addRewardAction` · `:180 removeRewardAction` | ไม่มี | ไม่มี |
| `reward/redeem` | แลกรางวัล | `systems.ts:207 redeemRewardAction` | ไม่มี | `reward_redeem` (ในแอป) |
| `reward/history` | ส่งมอบ · ยกเลิก | `systems.ts:315` · `:327` | ไม่มี | `reward_list_redemptions` (อ่าน) |
| `coupon/list` | + สร้างคูปอง · เปิด/ปิด · เช็คส่วนลด | `coupon/actions.ts:50` · `:83` · `:98` | `coupons.*` ของ `/api/v1/member` เรียกบริการ `coupon` ตัวเดียวกัน (`ops/coupons.ts:63,102`) แต่ผูกกับ systemId ของระบบสมาชิก — **ยังไม่ยืนยันว่าใช้กับระบบ COUPON แยกได้** | `coupon_list/get/validate/set_active` + `coupon_create` |
| `marketing/campaigns` | + สร้างแคมเปญ (ฉบับร่าง) · ส่ง | `marketing/actions.ts:54` · `:74` | ไม่มีของระบบ MARKETING | ไม่มี |

รวม 12 การกระทำ — **ไม่นับในตัวเลข 118** ควรตัดสินก่อนว่าจะทำ native ให้ระบบรุ่นแรกเหล่านี้หรือพาผู้ใช้ย้ายเข้าสมาชิก v2

---

## 2. การกระทำของผู้ใช้ทีละหน้า (ฝั่งพนักงาน)

กติกาการนับ: 1 แถว = 1 การกระทำที่เรียกฟังก์ชันฝั่งเซิร์ฟเวอร์หรือให้ผลลัพธ์ที่จับต้องได้ (บันทึก ส่งออก ส่งข้อความ ค้น/กรองที่เป็นคำสั่งอ่านของหน้า) · ลิงก์นำทางล้วน ปุ่ม "ยกเลิก/ปิด/ย้อนกลับ" และปุ่มที่ `disabled` ถาวร **ไม่นับ** · ปุ่มที่เรียก 2 action ในคลิกเดียวนับเป็น 1 · "อ่าน*" = ชื่อเป็นการค้น แต่ยังไม่ได้ไล่ว่าชั้นบริการบันทึกคู่ซ้ำลงฐานหรือไม่

### 2.1 ตารางการกระทำ (118 แถว)

| # | หน้า | ปุ่ม/การกระทำ (ตามจอ) | ฟังก์ชันที่เรียก (file:line) | เปลี่ยนข้อมูล | เงิน/แต้ม/สิทธิ์/ข้อมูลบุคคล |
|---|---|---|---|---|---|
| A001 | `members` | ค้นหา/กรอง (ระดับ·สาขา·แท็ก·ฟิลด์) · ใช้ตัวกรอง · ล้างตัวกรอง · เปลี่ยนหน้า | `page.tsx → member/list.ts (query string) · MembersFilterBar.tsx:134,168` | อ่าน | PII |
| A002 | `members` | แท็ก (ทำกับหลายคนที่ติ๊กเลือก) | `src/lib/modules/member/members-list-actions.ts:37 bulkSetTagsAction` | เขียน | PII |
| A003 | `members` | ส่งออก CSV | `src/lib/modules/member/members-list-actions.ts:54 exportMembersAction` | ส่งออก | PII จำนวนมาก |
| A004 | `members` | บันทึกมุมมอง (ส่วนตัว/ทีม/ทั้งร้าน) | `src/lib/modules/member/members-list-actions.ts:69 saveViewAction` | เขียน | - |
| A005 | `members` | ลบมุมมอง | `src/lib/modules/member/members-list-actions.ts:97 deleteViewAction` | เขียน | - |
| A006 | `members/new` | ตรวจเบอร์ซ้ำอัตโนมัติขณะพิมพ์ | `src/lib/modules/member/members-actions.ts:54 checkDuplicateAction` | อ่าน | PII |
| A007 | `members/new` | QR LIFF (ขอลิงก์สมัครของร้าน) | `src/lib/modules/member/members-actions.ts:65 joinLinkForAction` | อ่าน | - |
| A008 | `members/new` | บันทึกและออกบัตร | `src/lib/modules/member/members-actions.ts:40 createMemberAction` | เขียน | PII · consent |
| A009 | `members/[memberId]` | ดูโปรไฟล์ 360 (แท็บ โปรไฟล์/กระเป๋าสิทธิ์/ประวัติ/รีวิว/แนะนำเพื่อน) | `page.tsx → member/profile.ts · Member360.tsx:9-13` | อ่าน | PII · ข้อมูลอ่อนไหว (บันทึกการเข้าถึง) |
| A010 | `members/[memberId]` | กรองประวัติ (ชนิด/ช่วงเวลา/สาขา) · โหลดเพิ่ม | `src/lib/modules/member/history-actions.ts:28 memberHistoryAction` | อ่าน | PII |
| A011 | `members/duplicates` | สแกนหาตัวซ้ำใหม่ | `src/lib/modules/member/duplicates-actions.ts:46 findDuplicatesAction` | อ่าน* | PII |
| A012 | `members/duplicates` | เปิดเทียบคู่ซ้ำ | `src/lib/modules/member/duplicates-actions.ts:57 compareMembersAction` | อ่าน | PII |
| A013 | `members/duplicates` | ไม่ใช่คนเดียวกัน | `src/lib/modules/member/duplicates-actions.ts:81 dismissDuplicateAction` | เขียน | PII |
| A014 | `members/duplicates` | ยืนยันรวม (ต้องพิมพ์ MERGE) | `src/lib/modules/member/duplicates-actions.ts:68 mergeMembersAction` | เขียน·ย้อนไม่ได้ | PII · แต้ม/สิทธิ์ถูกรวม |
| A015 | `members/import` | เลือกไฟล์ CSV/Excel + จับคู่คอลัมน์อัตโนมัติ | `src/lib/modules/member/import-actions.ts:76 autoMappingAction · MembersImportWizard.tsx:245` | อ่าน | PII จำนวนมาก |
| A016 | `members/import` | ตรวจข้อมูล | `src/lib/modules/member/import-actions.ts:87 previewImportAction` | อ่าน | PII จำนวนมาก |
| A017 | `members/import` | นำเข้า N คน (เลือกวิธีจัดการคนซ้ำ) | `src/lib/modules/member/import-actions.ts:102 importMembersAction` | เขียน | PII จำนวนมาก |
| A018 | `members/import` | เพิ่มตัวเลือกของฟิลด์ระหว่างจับคู่ | `src/lib/modules/member/fields-actions.ts:156 updateFieldAction (MembersImportWizard.tsx:211)` | เขียน | - |
| A019 | `tiers` | เพิ่มระดับ | `src/lib/modules/member/tiers-actions.ts:72 createTierDefAction` | เขียน | - |
| A020 | `tiers` | เลื่อนลำดับไปทางซ้าย/ขวา | `src/lib/modules/member/tiers-actions.ts:102 reorderTierDefsAction` | เขียน | - |
| A021 | `tiers` | เก็บระดับนี้เข้าคลัง (ย้ายสมาชิกไประดับอื่น) | `src/lib/modules/member/tiers-actions.ts:113 archiveTierDefAction` | เขียน | ระดับของสมาชิกหลายคน |
| A022 | `tiers` | ทดลองรันได้ | `src/lib/modules/member/tiers-actions.ts:186 dryRunAction` | อ่าน | - |
| A023 | `tiers` | ทบทวนระดับทันที (ปุ่มหลังทดลองรัน · TierDryRun.tsx:80) | `src/lib/modules/member/tiers-actions.ts:200 reviewNowAction` | เขียน | ระดับของสมาชิกหลายคน |
| A024 | `tiers/[tierId]` | บันทึก (ชื่อ·สี·ระดับเสียเงิน·สิทธิประโยชน์) | `src/lib/modules/member/tiers-actions.ts:86 updateTierDefAction + :130 setBenefitsAction` | เขียน | เงิน (ส่วนลด/ตัวคูณแต้ม) |
| A025 | `tiers/[tierId]` | บันทึกกฎ (เลื่อนขึ้น/คงระดับ/ช่วงผ่อนผัน) | `src/lib/modules/member/tiers-actions.ts:145 setTierRulesAction` | เขียน | - |
| A026 | `points` | กรองสมุดแต้มทั้งร้าน (ชนิด/สาขา) | `page.tsx → PointLedgerView.tsx:80 (form GET)` | อ่าน | แต้ม |
| A027 | `points/adjust` | บันทึกการปรับแต้ม — แจก (+) | `src/lib/modules/point/points-actions.ts:145 adjustPointsAction` | เขียน | แต้ม (มูลค่าเงิน) |
| A028 | `points/adjust` | บันทึกการปรับแต้ม — หัก (−) | `src/lib/modules/point/points-actions.ts:145 adjustPointsAction` | เขียน | แต้ม (มูลค่าเงิน) |
| A029 | `points/expiring` | กรองแต้มใกล้หมดอายุ (7/30 วัน) | `page.tsx → PointExpiringTable.tsx:22` | อ่าน | แต้ม |
| A030 | `points/settings` | บันทึก (อัตราได้/ใช้แต้ม · ฐานคิด · วิธีหมดอายุ · ตัวเลือกเสริม) | `src/lib/modules/point/points-actions.ts:70 saveSettingsAction + :85 saveExtrasAction` | เขียน | เงิน/แต้ม |
| A031 | `points/settings` | + เพิ่ม / แก้ไข กฎแต้ม (ตามระดับ · โบนัสหมวด/สินค้า · ช่วงเวลา · บันทึกเหตุการณ์) | `src/lib/modules/point/points-actions.ts:102 upsertPointRuleAction` | เขียน | แต้ม |
| A032 | `points/settings` | เปิด/ปิดกฎ | `src/lib/modules/point/points-actions.ts:116 togglePointRuleAction` | เขียน | แต้ม |
| A033 | `points/settings` | ลบ (กฎ) | `src/lib/modules/point/points-actions.ts:129 deletePointRuleAction` | เขียน | แต้ม |
| A034 | `stamps` | เปิด/ปิดการ์ด (สวิตช์ในตาราง) | `src/lib/modules/stamp/stamp-actions.ts:91 toggleStampCardAction` | เขียน | - |
| A035 | `stamps/new` | บันทึก (สร้างการ์ด: ช่อง·กติกา·รางวัล·PIN·ระดับ/สาขา) | `src/lib/modules/stamp/stamp-actions.ts:60 createStampCardAction` | เขียน | รางวัล · PIN |
| A036 | `stamps/[cardId]` | บันทึก (แก้การ์ด) | `src/lib/modules/stamp/stamp-actions.ts:75 updateStampCardAction` | เขียน | รางวัล · PIN |
| A037 | `stamps/[cardId]` | ดูสถิติของการ์ด | `page.tsx → stamp/service.ts` | อ่าน | - |
| A038 | `rewards/new` | บันทึก (เพิ่มของรางวัล) | `src/lib/modules/reward/reward-actions.ts:59 createRewardAction` | เขียน | แต้ม/สต็อก |
| A039 | `rewards/[rewardId]` | บันทึก (แก้ของรางวัล · แสดงในแคตตาล็อก) | `src/lib/modules/reward/reward-actions.ts:72 updateRewardAction` | เขียน | แต้ม/สต็อก |
| A040 | `rewards/fulfil` | สแกน QR / พิมพ์รหัส (ค้นใบแลก) | `src/lib/modules/reward/reward-actions.ts:123 lookupRedemptionAction` | อ่าน | PII |
| A041 | `rewards/fulfil` | ส่งมอบแล้ว | `src/lib/modules/reward/reward-actions.ts:134 fulfilRewardAction` | เขียน | สต็อก/แต้ม |
| A042 | `rewards/fulfil` | ยกเลิก (คืนแต้ม) | `src/lib/modules/reward/reward-actions.ts:147 cancelRewardAction` | เขียน | แต้ม |
| A043 | `rewards/redemptions` | ดูประวัติการแลก | `page.tsx → reward/v2.ts` | อ่าน | PII |
| A044 | `promotions/giftcards` | ขาย Gift Card (มูลค่า·ผู้รับ·วิธีส่ง·PIN·วิธีรับเงิน) | `src/lib/modules/giftcard/giftcard-actions.ts:90 sellGiftCardAction` | เขียน | เงิน · ภาษี · PIN |
| A045 | `promotions/giftcards` | เลือกการคิด VAT (รายใบ / เลือกให้ทุกใบที่ยังไม่ได้เลือก) · บันทึกการเลือก | `src/lib/modules/giftcard/giftcard-actions.ts:171 decidePreRegUseVatAction` | เขียน | ภาษี |
| A046 | `promotions/giftcards` | ดูรายการบัตร · กรอง ทั้งหมด/ยังไม่ได้เลือก | `page.tsx → giftcard/service.ts` | อ่าน | เงิน · PII |
| A047 | `promotions/giftcards/settings` | บันทึกอายุบัตรและมูลค่า (รวมสวิตช์บนบอร์ด GiftCardsBoard.tsx:457) | `src/lib/modules/giftcard/giftcard-actions.ts:150 setGiftCardSettingsAction` | เขียน | เงิน · ภาษี |
| A048 | `promotions/vouchers` | ออก voucher (แบบ·สมาชิก·เหตุผล·แจ้งลูกค้าทันที) | `src/lib/modules/voucher/voucher-actions.ts:50 issueVoucherAction` | เขียน | มูลค่าเงิน · PII · ส่งข้อความ |
| A049 | `promotions/vouchers` | ดู/กรองรายการ voucher | `page.tsx → voucher/service.ts` | อ่าน | PII |
| A050 | `promotions/vouchers/templates` | บันทึกแบบ (สร้างแบบ voucher) | `src/lib/modules/voucher/voucher-actions.ts:89 createVoucherTemplateAction` | เขียน | มูลค่าเงิน |
| A051 | `promotions/vouchers/templates` | เปิด/ปิดแบบ | `src/lib/modules/voucher/voucher-actions.ts:139 toggleVoucherTemplateAction` | เขียน | - |
| A052 | `segments` | ลบกลุ่ม | `src/lib/modules/member/segments-actions.ts:99 deleteSegmentAction` | เขียน·ย้อนไม่ได้ | - |
| A053 | `segments/[segmentId]` | นับจำนวนสดขณะแก้เงื่อนไข | `src/lib/modules/member/segments-actions.ts:56 countSegmentAction` | อ่าน | PII (ยอดรวม) |
| A054 | `segments/[segmentId]` | บันทึกเป็น Segment (ชื่อ·เงื่อนไข·ใครเห็น) | `src/lib/modules/member/segments-actions.ts:80 saveSegmentAction` | เขียน | - |
| A055 | `campaigns` | ดูรายการแคมเปญ | `page.tsx → marketing/campaigns.ts` | อ่าน | - |
| A056 | `campaigns/new` | เลือกกลุ่ม + นับผู้รับ | `src/lib/modules/member/segments-actions.ts:56 countSegmentAction (CampaignWizard.tsx:80)` | อ่าน | PII (ยอดรวม) |
| A057 | `campaigns/new` | บันทึกร่าง | `src/lib/modules/marketing/campaigns-actions.ts:58 saveCampaignAction` | เขียน | - |
| A058 | `campaigns/new` | ทดสอบส่งหาตัวเอง | `src/lib/modules/marketing/campaigns-actions.ts:130 testSendCampaignAction` | เขียน (ส่งจริง 1 ฉบับ) | ค่าส่งข้อความ |
| A059 | `campaigns/new` | ส่งแคมเปญ (ทันที/ตั้งเวลา · A/B 50/50 · กันกลุ่มเทียบ) | `src/lib/modules/marketing/campaigns-actions.ts:85 saveAndSendCampaignAction` | เขียน·ย้อนไม่ได้ | PII · ส่งหาลูกค้าจำนวนมาก · ค่าส่ง |
| A060 | `campaigns/[campaignId]` | ดูสถิติ (variant · กลุ่มเทียบ · uplift · ผู้รับ) | `page.tsx → marketing/campaigns.ts` | อ่าน | PII |
| A061 | `campaigns/[campaignId]` | ยกเลิกแคมเปญ | `src/lib/modules/marketing/campaigns-actions.ts:103 cancelCampaignAction` | เขียน | - |
| A062 | `journeys` | เปิด/หยุด journey (สวิตช์ในตาราง · หยุดชั่วคราว/เปิดใช้อีกครั้ง) | `src/lib/modules/member/journeys-actions.ts:86 toggleJourneyAction` | เขียน | เริ่ม/หยุดส่งข้อความอัตโนมัติ |
| A063 | `journeys/[journeyId]` | ทำสำเนา | `src/lib/modules/member/journeys-actions.ts:98 duplicateJourneyAction` | เขียน | - |
| A064 | `journeys/[journeyId]` | ดูสถิติ + รายการรันล่าสุด | `page.tsx → member/journeys.ts` | อ่าน | PII |
| A065 | `journeys/new · [journeyId]?edit=1` | บันทึก Journey (preset · ทริกเกอร์ · เงื่อนไข · การกระทำ/รอ · เปิดใช้ทันที) | `src/lib/modules/member/journeys-actions.ts:57 saveJourneyAction` | เขียน | ส่งข้อความ/ออก voucher/ให้แต้มอัตโนมัติ |
| A066 | `journeys/new · [journeyId]?edit=1` | ทดลองรัน | `src/lib/modules/member/journeys-actions.ts:124 dryRunJourneyAction` | อ่าน | PII |
| A067 | `reviews` | กรองรีวิว (ดาว·บริการ·พนักงาน·สาขา·ยังไม่ตอบ·ที่ซ่อนไว้) · ดูเพิ่ม | `page.tsx → member/reviews.ts · ReviewsInbox.tsx:122-167` | อ่าน | PII |
| A068 | `reviews` | ให้ AI ร่างคำตอบ | `src/lib/modules/member/reviews-actions.ts:67 draftReplyAction` | อ่าน (ใช้เครดิต AI) | - |
| A069 | `reviews` | ส่งคำตอบ | `src/lib/modules/member/reviews-actions.ts:54 replyReviewAction` | เขียน | ข้อความถึงลูกค้า |
| A070 | `reviews` | ซ่อนรีวิวนี้ → ยืนยันซ่อน | `src/lib/modules/member/reviews-actions.ts:77 hideReviewAction` | เขียน | - |
| A071 | `reviews` | เลิกซ่อน | `src/lib/modules/member/reviews-actions.ts:88 unhideReviewAction` | เขียน | - |
| A072 | `reviews` | สรุปใหม่ (สรุปรีวิวด้วย AI) | `src/lib/modules/member/reviews-actions.ts:112 refreshReviewSummaryAction` | เขียน (แคชสรุป) | - |
| A073 | `reviews` | บันทึกตั้งค่า (ขอรีวิวหลัง N ชม. · คะแนนที่เปิดการ์ด · บอร์ด · ผู้รับมอบ) | `src/lib/modules/member/reviews-actions.ts:100 saveReviewSettingsAction` | เขียน | - |
| A074 | `referrals` | เปิด/ปิดโปรแกรมแนะนำเพื่อน | `src/lib/modules/member/referrals-actions.ts:60 toggleReferralProgramAction` | เขียน | รางวัล |
| A075 | `referrals` | บันทึกการตั้งค่า | `src/lib/modules/member/referrals-actions.ts:45 saveReferralProgramAction` | เขียน | รางวัล (แต้ม/voucher) |
| A076 | `referrals` | ปฏิเสธ (รายการแนะนำที่น่าสงสัย) | `src/lib/modules/member/referrals-actions.ts:72 rejectReferralAction` | เขียน | รางวัล |
| A077 | `referrals` | ดูแดชบอร์ด/อันดับ/รายการล่าสุด | `page.tsx → member/referrals.ts` | อ่าน | PII |
| A078 | `reports` | ดูรายงาน (ภาพรวม · RFM · ระดับ · แต้ม · โปรโมชัน · ที่มา · cohort) | `page.tsx → member/reports.ts` | อ่าน | ยอดรวม |
| A079 | `reports` | ส่งออก CSV | `src/lib/modules/member/reports-actions.ts:35 exportReportCsvAction` | ส่งออก | ยอดรวม |
| A080 | `reports` | ตั้งเวลาส่งอีเมลรายงาน → บันทึก | `src/lib/modules/member/reports-actions.ts:46 saveReportScheduleAction` | เขียน | อีเมลผู้รับ |
| A081 | `settings/fields` | เพิ่มส่วน | `src/lib/modules/member/fields-actions.ts:87 createSectionAction` | เขียน | - |
| A082 | `settings/fields` | แก้ชื่อส่วน | `src/lib/modules/member/fields-actions.ts:101 updateSectionAction` | เขียน | - |
| A083 | `settings/fields` | ลากเรียงส่วน | `src/lib/modules/member/fields-actions.ts:114 reorderSectionsAction` | เขียน | - |
| A084 | `settings/fields` | ลบส่วน | `src/lib/modules/member/fields-actions.ts:127 deleteSectionAction` | เขียน | - |
| A085 | `settings/fields` | เพิ่มฟิลด์ (เลือกชนิด) | `src/lib/modules/member/fields-actions.ts:142 createFieldAction` | เขียน | โครงข้อมูลส่วนบุคคล |
| A086 | `settings/fields` | บันทึก (แผงคุณสมบัติ: ป้าย·บังคับ·อ่อนไหว·ตัวเลือก) | `src/lib/modules/member/fields-actions.ts:156 updateFieldAction` | เขียน | ธงข้อมูลอ่อนไหว |
| A087 | `settings/fields` | ลากเรียงฟิลด์ | `src/lib/modules/member/fields-actions.ts:169 reorderFieldsAction` | เขียน | - |
| A088 | `settings/fields` | เก็บฟิลด์เข้าคลัง | `src/lib/modules/member/fields-actions.ts:182 archiveFieldAction` | เขียน | - |
| A089 | `settings/fields` | กู้คืน (ฟิลด์ในคลัง) | `src/lib/modules/member/fields-actions.ts:195 restoreFieldAction` | เขียน | - |
| A090 | `settings/fields` | ดูตัวอย่างเทมเพลตธุรกิจ | `src/lib/modules/member/fields-actions.ts:211 previewTemplateAction` | อ่าน | - |
| A091 | `settings/fields` | ใช้เทมเพลต (เลือกส่วนที่จะใช้) | `src/lib/modules/member/fields-actions.ts:223 applyTemplateAction` | เขียน | - |
| A092 | `settings/privacy` | บันทึกเป็นร่าง / บันทึกและบังคับใช้ทันที (นโยบายเวอร์ชันใหม่) | `src/lib/modules/member/privacy-actions.ts:58 createPolicyVersionAction` | เขียน | PDPA (เอกสารกฎหมาย) |
| A093 | `settings/privacy` | เผยแพร่ (เวอร์ชันร่าง) | `src/lib/modules/member/privacy-actions.ts:78 publishPolicyVersionAction` | เขียน | PDPA · บังคับลูกค้ายอมรับใหม่ |
| A094 | `settings/privacy` | ตั้งใครเห็นข้อมูลอ่อนไหว (เพิ่ม/เอาตำแหน่ง·แผนกออก) | `src/lib/modules/member/privacy-actions.ts:95 setSensitivePolicyAction` | เขียน | สิทธิ์ · ข้อมูลอ่อนไหว |
| A095 | `settings/privacy` | คืนค่าปริยาย (ของฟิลด์อ่อนไหว) | `src/lib/modules/member/privacy-actions.ts:109 deleteSensitivePolicyAction` | เขียน | สิทธิ์ |
| A096 | `settings/privacy` | ดูบันทึกการเข้าถึง (กรองผู้ดู/ช่วงเวลา) + รายการคำขอ | `page.tsx → member/privacy.ts · PrivacySettings.tsx:528,542` | อ่าน | PDPA · PII |
| A097 | `settings/privacy` | ขอส่งออกข้อมูล (รายคน) | `src/lib/modules/member/privacy-actions.ts:138 requestExportAction` | เขียน | PDPA · PII |
| A098 | `settings/privacy` | ขอลบข้อมูล (รายคน) | `src/lib/modules/member/privacy-actions.ts:150 requestEraseAction` | เขียน·ย้อนไม่ได้ | PDPA · ลบถาวร |
| A099 | `settings/privacy` | ตั้งจำนวนปีก่อนลบข้อมูลลูกค้าที่ไม่เคลื่อนไหว | `src/lib/modules/member/privacy-actions.ts:167 setAutoEraseYearsAction` | เขียน | PDPA · อายุการเก็บ |
| A100 | `settings/sources` | สร้างลิงก์ + QR | `src/lib/modules/member/sources-actions.ts:53 createLinkAction` | เขียน | - |
| A101 | `settings/sources` | เปิด/ปิดลิงก์ | `src/lib/modules/member/sources-actions.ts:81 toggleLinkAction` | เขียน | - |
| A102 | `settings/sources` | คัดลอกลิงก์ · ดาวน์โหลด QR | `SourcesSettings.tsx:348,358 (ทำบนเบราว์เซอร์)` | ไม่เปลี่ยน | - |
| A103 | `settings/sources` | ดูรายงานที่มา (เลือกช่วงเวลา) | `page.tsx → member/sources.ts` | อ่าน | ยอดรวม |
| A104 | `settings/notifications` | บันทึก (ข้อความแม่แบบ·เปิด/ปิด·ช่องทาง·ช่วงเงียบ) | `src/lib/modules/member/notifications-actions.ts:67 saveTemplateAction + :78 saveNotificationSettingsAction` | เขียน | ข้อความถึงลูกค้า |
| A105 | `settings/notifications` | ทดสอบส่งหาตัวเอง | `src/lib/modules/member/notifications-actions.ts:91 testSendNotificationAction` | เขียน (ส่งจริง 1 ฉบับ) | - |
| A106 | `settings/api` | สร้างคีย์ (เลือกชุดสิทธิ์·อายุ) | `src/lib/modules/member/api-actions.ts:61 createMemberApiKeyAction` | เขียน | สิทธิ์ · ข้อมูลรับรอง |
| A107 | `settings/api` | เพิกถอน (คีย์) | `src/lib/modules/member/api-actions.ts:98 revokeMemberApiKeyAction` | เขียน·ย้อนไม่ได้ | สิทธิ์ |
| A108 | `settings/api` | เพิ่ม URL → บันทึกปลายทาง (webhook) | `src/lib/modules/member/api-actions.ts:157 createMemberWebhookAction` | เขียน | ข้อมูลออกนอกระบบ |
| A109 | `settings/api` | พัก/เปิดปลายทาง | `src/lib/modules/member/api-actions.ts:183 toggleMemberWebhookAction` | เขียน | - |
| A110 | `settings/api` | ลบ (ปลายทาง) | `src/lib/modules/member/api-actions.ts:200 deleteMemberWebhookAction` | เขียน·ย้อนไม่ได้ | - |
| A111 | `settings/api` | ทดสอบ (ยิง webhook ตัวอย่าง) | `src/lib/modules/member/api-actions.ts:216 testMemberWebhookAction` | เขียน (ส่งจริง) | - |
| A112 | `assistant` | ส่ง (ข้อความถึงผู้ช่วย AI) | `src/lib/modules/member/assistant-actions.ts:55 sendMemberAssistantAction` | เขียน (บทสนทนา) | - |
| A113 | `assistant` | ยืนยัน / ยืนยันอีกครั้ง (ข้อเสนอ) | `src/lib/modules/member/assistant-actions.ts:88 confirmMemberProposalAction` | เขียน (รันคำสั่งจริง) | ทุกอย่างที่ข้อเสนอแตะ |
| A114 | `assistant` | ยกเลิก (ข้อเสนอ) | `src/lib/modules/member/assistant-actions.ts:109 cancelMemberProposalAction` | เขียน | - |
| A115 | `plans (v1)` | เพิ่มแพ็กเกจใหม่ | `src/lib/modules/member/subscription-actions.ts:44 createPlanAction` | เขียน | เงิน (ราคาแพ็กเกจ) |
| A116 | `plans (v1)` | เปิดขาย/ปิดขาย | `src/lib/modules/member/subscription-actions.ts:61 setPlanActiveAction` | เขียน | - |
| A117 | `subscribe (v1)` | สมัครแพ็กเกจให้ลูกค้า (เงินสด/พร้อมเพย์) | `src/lib/modules/member/subscription-actions.ts:74 subscribeAction` | เขียน | เงิน · PII |
| A118 | `subscribe (v1)` | ยกเลิกแพ็กเกจ | `src/lib/modules/member/subscription-actions.ts:96 cancelSubscriptionAction` | เขียน | เงิน |

### 2.2 ปุ่มที่อยู่บนจอแต่ยังปิดอยู่ (`disabled`) — ไม่นับ แต่ต้องมีใน native [อ่านโค้ดแล้ว]

| จอ | ปุ่ม | อ้างอิง | REST ที่มีรอแล้ว |
|---|---|---|---|
| ตารางสมาชิก (แถบทำหลายคน) | ออก voucher · ให้แต้ม · ส่งข้อความ | `MembersTable.tsx:111-118` | `vouchers.issue` · `points.credit` · (ส่งข้อความ = แคมเปญ) |
| โปรไฟล์ 360 | แก้ไข · ให้แต้ม · ออก voucher · ส่งข้อความ · เพิ่มเติม | `Member360.tsx:122-135` | `members.update` · `points.credit` · `vouchers.issue` |
| โปรไฟล์ 360 (แผง AI) | สรุปลูกค้าคนนี้ · แนะนำ voucher ที่ควรให้ | `Member360.tsx:236-240` | `members.summary` · `members.recommendOffer` |
| โปรไฟล์ › รีวิว | เชิญรีวิว Google | `ReviewMember360.tsx:77` | `reviews.request` |
| ตัวสร้างแคมเปญ | ให้ AI ร่าง | `CampaignWizard.tsx:322` | tool `campaign_draft_message` |
| แผงสมาชิกในแชท | ออก voucher · ให้แต้ม · ประทับสแตมป์ | `ChatMemberPanel.tsx:312-314` | มีครบ |

### 2.3 server action ที่มีแต่ไม่มีจอเรียก (22 ตัว) [อ่านโค้ดแล้ว — `grep -rlw` ใน `src/**/*.tsx` ไม่พบผู้เรียก]

`setManualTierAction` (tiers-actions.ts:216) · `addStampAction` · `voidStampEventAction` (stamp-actions.ts:109,135) · `toggleRewardAction` · `redeemRewardAction` · `listRedemptionsAction` (reward-actions.ts:88,100,162) · `reloadGiftCardAction` · `suspendGiftCardAction` · `transferGiftCardAction` · `getGiftCardSettingsAction` · `listGiftCardsAction` (giftcard-actions.ts:123,202,220,189,239) · `updateVoucherTemplateAction` · `cancelVoucherAction` (voucher-actions.ts:117,158) · `updateLinkAction` (sources-actions.ts:67) · `createJourneyFromPresetAction` · `deleteJourneyAction` (journeys-actions.ts:70,109) · `sampleSegmentAction` (segments-actions.ts:66) · `previewCampaignAction` · `campaignStatsAction` (campaigns-actions.ts:75,116) · `getNotificationSettingsAction` · `notificationStatsAction` (notifications-actions.ts:57,102) · `briefForAction` (members-actions.ts:76)

(ฝั่งลูกค้าอีก 4 ตัวไม่มีจอเรียก: `logoutCustomerAction`, `acceptPolicyAction`, `rotateMyCardAction`, `lookupCardTokenAction` — `me-actions.ts:105,187,202,245`)

### 2.4 จุดที่เชื่อมจากระบบอื่น (ไม่นับ)

แผงสมาชิกในหน้าแชท `src/components/member/ChatMemberPanel.tsx`: "ผูกกับสมาชิก" → `chat-actions.ts:62 linkContactAction` · "สมัครสมาชิก" → `:79 registerFromChatAction` (REST คู่: `members.identities.link`, `members.create`)

---

## 3. REST API

### 3.1 จำนวนและรายการ [อ่านโค้ดแล้ว]

- ทางเข้าเดียว: `src/app/api/v1/member/[...path]/route.ts` + `openapi.json/route.ts` · ทะเบียน: `src/lib/modules/member/api/registry.ts` (`MEMBER_OPS`) · ประกาศ op: `api/op.ts` `defineMemberOp`
- **213 op** = read 98 · write 107 · danger 8 — นับด้วย `grep -c "defineMemberOp({" src/lib/modules/member/api/ops/*.ts` (25 ไฟล์) ตรงกับ `docs/api/MEMBER-API.md:4,133,1451`
- 3 เลนยืนยันตัว (`op.ts` `MemberOpAuth`): `key` = คีย์ร้าน `shark_…` + scope เท่ากับ `action` ของ op (195 op) · `customer` = เซสชันลูกค้า `cs_…` ที่ `/me/*` (14 op) · `public` = `/join/{tenantSlug}/*` ไม่ต้องมีอะไร (4 op)
- op เขียนต้องส่ง `Idempotency-Key` และถูกบันทึก audit ทุกครั้ง · op danger 8 ตัว: `members.merge` · `points.adjust` · `tiers.setManual` · `campaigns.send` · `segments.delete` · `privacy.erase` · `apikeys.revoke` · `webhooks.delete`

**`ops/campaigns.ts`** — 9 op (read 4 · write 4 · danger 1)

| op id | method path | ชนิด | scope | AI tool |
|---|---|---|---|---|
| `campaigns.list` | GET `/campaigns` | read | member.promo.read | `campaign_list` |
| `campaigns.get` | GET `/campaigns/{id}` | read | member.promo.read | `campaign_get` |
| `campaigns.create` | POST `/campaigns` | write | member.promo.manage | `campaign_draft_message` |
| `campaigns.update` | PATCH `/campaigns/{id}` | write | member.promo.manage | `campaign_update` |
| `campaigns.preview` | POST `/campaigns/{id}/preview` | read | member.promo.read | `campaign_preview` |
| `campaigns.testSend` | POST `/campaigns/{id}/test` | write | member.promo.manage | `campaign_test_send` |
| `campaigns.send` | POST `/campaigns/{id}/send` | danger | member.promo.manage | — |
| `campaigns.cancel` | POST `/campaigns/{id}/cancel` | write | member.promo.manage | `campaign_cancel` |
| `campaigns.stats` | GET `/campaigns/{id}/stats` | read | member.promo.read | `campaign_stats` |

**`ops/core.ts`** — 2 op (read 2 · write 0 · danger 0)

| op id | method path | ชนิด | scope | AI tool |
|---|---|---|---|---|
| `ping` | GET `/ping` | read | member.customer.read | — |
| `channels.list` | GET `/channels` | read | member.customer.read | `member_channels` |

**`ops/coupons.ts`** — 7 op (read 2 · write 5 · danger 0)

| op id | method path | ชนิด | scope | AI tool |
|---|---|---|---|---|
| `coupons.list` | GET `/coupons` | read | member.promo.manage | — |
| `coupons.create` | POST `/coupons` | write | member.promo.manage | — |
| `coupons.update` | PATCH `/coupons/{id}` | write | member.promo.manage | `member_coupon_update` |
| `coupons.toggle` | POST `/coupons/{id}/toggle` | write | member.promo.manage | `member_coupon_toggle` |
| `coupons.validate` | POST `/coupons/validate` | read | member.promo.read | — |
| `coupons.issuePerMember` | POST `/coupons/{id}/per-member` | write | member.promo.issue | — |
| `coupons.saveToWallet` | POST `/members/{id}/coupons` | write | member.promo.issue | — |

**`ops/fields.ts`** — 11 op (read 1 · write 10 · danger 0)

| op id | method path | ชนิด | scope | AI tool |
|---|---|---|---|---|
| `fields.layout` | GET `/fields/layout` | read | member.customer.read | `member_field_layout` |
| `fields.sections.create` | POST `/fields/sections` | write | member.settings.manage | `member_field_section_create` |
| `fields.sections.update` | PATCH `/fields/sections/{id}` | write | member.settings.manage | `member_field_section_update` |
| `fields.sections.reorder` | PUT `/fields/sections/order` | write | member.settings.manage | — |
| `fields.sections.delete` | DELETE `/fields/sections/{id}` | write | member.settings.manage | — |
| `fields.create` | POST `/fields` | write | member.settings.manage | `member_field_create` |
| `fields.update` | PATCH `/fields/{id}` | write | member.settings.manage | `member_field_update` |
| `fields.reorder` | PUT `/fields/order` | write | member.settings.manage | — |
| `fields.archive` | POST `/fields/{id}/archive` | write | member.settings.manage | `member_field_archive` |
| `fields.choices.replace` | POST `/fields/{id}/choices/replace` | write | member.settings.manage | — |
| `fields.templates.apply` | POST `/fields/templates/{key}/apply` | write | member.settings.manage | `member_field_template_apply` |

**`ops/giftcards.ts`** — 10 op (read 3 · write 7 · danger 0)

| op id | method path | ชนิด | scope | AI tool |
|---|---|---|---|---|
| `giftcards.list` | GET `/giftcards` | read | member.giftcard.manage | — |
| `giftcards.sell` | POST `/giftcards` | write | member.giftcard.sell | `member_giftcards_sell` |
| `giftcards.balance` | GET `/giftcards/{number}/balance` | read | member.customer.read | `member_giftcard_balance` |
| `giftcards.use` | POST `/giftcards/{number}/use` | write | member.giftcard.sell | — |
| `giftcards.reload` | POST `/giftcards/{number}/reload` | write | member.giftcard.sell | — |
| `giftcards.transfer` | POST `/giftcards/{number}/transfer` | write | member.giftcard.sell | — |
| `giftcards.suspend` | POST `/giftcards/{number}/suspend` | write | member.giftcard.manage | — |
| `giftcards.settings.get` | GET `/giftcards/settings` | read | member.giftcard.manage | — |
| `giftcards.settings.set` | PUT `/giftcards/settings` | write | member.giftcard.manage | `member_giftcards_settings_set` |
| `giftcards.preRegVat` | POST `/giftcards/pre-registration-vat` | write | member.giftcard.manage | `member_giftcards_prereg_vat` |

**`ops/insights.ts`** — 3 op (read 3 · write 0 · danger 0)

| op id | method path | ชนิด | scope | AI tool |
|---|---|---|---|---|
| `members.summary` | GET `/members/{id}/summary` | read | member.customer.read | `member_summary` |
| `members.recommendOffer` | GET `/members/{id}/recommend-offer` | read | member.customer.read | `member_recommend_offer` |
| `members.history` | GET `/members/{id}/history` | read | member.customer.read | `member_history` |

**`ops/join.ts`** — 4 op (read 1 · write 3 · danger 0)

| op id | method path | ชนิด | scope | AI tool |
|---|---|---|---|---|
| `join.form` | GET `/join/{tenantSlug}/form` | read | public | — |
| `join.start` | POST `/join/{tenantSlug}/start` | write | public | — |
| `join.verify` | POST `/join/{tenantSlug}/verify` | write | public | — |
| `join.complete` | POST `/join/{tenantSlug}/complete` | write | public | — |

**`ops/journeys.ts`** — 8 op (read 5 · write 3 · danger 0)

| op id | method path | ชนิด | scope | AI tool |
|---|---|---|---|---|
| `journeys.list` | GET `/journeys` | read | member.promo.read | `journey_list` |
| `journeys.presets` | GET `/journeys/presets` | read | member.promo.read | `journey_presets` |
| `journeys.get` | GET `/journeys/{id}` | read | member.promo.read | `journey_get` |
| `journeys.create` | POST `/journeys` | write | member.promo.manage | `journey_create` |
| `journeys.update` | PATCH `/journeys/{id}` | write | member.promo.manage | `journey_update` |
| `journeys.toggle` | POST `/journeys/{id}/toggle` | write | member.promo.manage | `journey_toggle` |
| `journeys.stats` | GET `/journeys/{id}/stats` | read | member.promo.read | `journey_stats` |
| `journeys.runs` | GET `/journeys/{id}/runs` | read | member.promo.read | `journey_runs` |

**`ops/me.ts`** — 14 op (read 8 · write 6 · danger 0)

| op id | method path | ชนิด | scope | AI tool |
|---|---|---|---|---|
| `me.get` | GET `/me` | read | member.customer.read | — |
| `me.update` | PATCH `/me` | write | member.customer.update | — |
| `me.card` | GET `/me/card` | read | member.customer.read | — |
| `me.wallet` | GET `/me/wallet` | read | member.customer.read | — |
| `me.vouchers` | GET `/me/vouchers` | read | member.customer.read | — |
| `me.stamps` | GET `/me/stamps` | read | member.customer.read | — |
| `me.giftcards` | GET `/me/giftcards` | read | member.customer.read | — |
| `me.redeem` | POST `/me/rewards/redeem` | write | member.loyalty.read | — |
| `me.transfer` | POST `/me/points/transfer` | write | member.point.transfer | — |
| `me.reviews.submit` | POST `/me/reviews` | write | member.customer.update | — |
| `me.referral` | GET `/me/referral` | read | member.customer.read | — |
| `me.history` | GET `/me/history` | read | member.customer.read | — |
| `me.pushDevices.register` | POST `/me/push-devices` | write | member.customer.update | — |
| `me.pushDevices.remove` | DELETE `/me/push-devices/{id}` | write | member.customer.update | — |

**`ops/members.ts`** — 21 op (read 9 · write 11 · danger 1)

| op id | method path | ชนิด | scope | AI tool |
|---|---|---|---|---|
| `members.list` | GET `/members` | read | member.customer.read | `member_list` |
| `members.search` | GET `/members/search` | read | member.customer.read | `member_search` |
| `members.brief` | GET `/members/brief` | read | member.customer.read | — |
| `members.get` | GET `/members/{id}` | read | member.customer.read | `member_get` |
| `members.activity` | GET `/members/{id}/activity` | read | member.customer.read | `member_activity` |
| `members.identities.list` | GET `/members/{id}/identities` | read | member.customer.read | `member_identities` |
| `members.duplicates.list` | GET `/members/duplicates` | read | member.customer.merge | `member_duplicates` |
| `members.duplicates.compare` | GET `/members/duplicates/{pairId}` | read | member.customer.merge | `member_duplicate_compare` |
| `members.create` | POST `/members` | write | member.customer.create | `member_register` |
| `members.update` | PATCH `/members/{id}` | write | member.customer.update | `member_update` |
| `members.setStatus` | PUT `/members/{id}/status` | write | member.customer.update | `member_set_status` |
| `members.setTags` | PUT `/members/{id}/tags` | write | member.customer.update | `member_set_tags` |
| `members.setOwner` | PUT `/members/{id}/owner` | write | member.customer.update | `member_set_owner` |
| `members.duplicates.dismiss` | POST `/members/duplicates/{pairId}/dismiss` | write | member.customer.merge | `member_duplicate_dismiss` |
| `members.identities.link` | POST `/members/{id}/identities` | write | member.customer.update | `member_link_identity` |
| `members.identities.unlink` | DELETE `/members/{id}/identities/{identityId}` | write | member.customer.update | `member_unlink_identity` |
| `members.resolve` | POST `/members/resolve` | write | member.customer.update | `member_resolve` |
| `members.import.start` | POST `/members/import` | write | member.customer.import | `member_import_preview` |
| `members.import.status` | GET `/members/import/{jobId}` | read | member.customer.import | `member_import_status` |
| `members.export` | POST `/members/export` | write | member.customer.export | — |
| `members.merge` | POST `/members/{id}/merge` | danger | member.customer.merge | `member_merge` |

**`ops/notifications.ts`** — 5 op (read 2 · write 3 · danger 0)

| op id | method path | ชนิด | scope | AI tool |
|---|---|---|---|---|
| `notifications.templates.list` | GET `/notifications/templates` | read | member.customer.read | `notification_templates` |
| `notifications.templates.set` | PUT `/notifications/templates/{key}` | write | member.settings.manage | `notification_template_set` |
| `notifications.settings.set` | PUT `/notifications/settings` | write | member.settings.manage | `notification_settings_set` |
| `notifications.stats` | GET `/notifications/stats` | read | member.report.view | `notification_stats` |
| `notifications.testSend` | POST `/notifications/templates/{key}/test` | write | member.settings.manage | `notification_test_send` |

**`ops/points.ts`** — 14 op (read 7 · write 6 · danger 1)

| op id | method path | ชนิด | scope | AI tool |
|---|---|---|---|---|
| `points.balance` | GET `/members/{id}/points` | read | member.point.read | `member_points_balance` |
| `points.ledger` | GET `/members/{id}/points/ledger` | read | member.point.read | `member_points_ledger` |
| `points.quoteEarn` | POST `/points/quote-earn` | read | member.point.read | `member_points_quote_earn` |
| `points.quoteBurn` | POST `/points/quote-burn` | read | member.point.read | `member_points_quote_burn` |
| `points.credit` | POST `/members/{id}/points/credit` | write | member.point.adjust | `member_points_credit` |
| `points.adjust` | POST `/members/{id}/points/adjust` | danger | member.point.adjust | — |
| `points.transfer` | POST `/members/{id}/points/transfer` | write | member.point.transfer | — |
| `points.reverse` | POST `/points/reverse` | write | member.point.adjust | — |
| `points.expiring` | GET `/points/expiring` | read | member.point.read | `member_points_expiring` |
| `points.rules.list` | GET `/points/rules` | read | member.settings.manage | `member_point_rules` |
| `points.rules.upsert` | POST `/points/rules` | write | member.settings.manage | `member_point_rule_save` |
| `points.rules.toggle` | POST `/points/rules/{id}/toggle` | write | member.settings.manage | `member_point_rule_toggle` |
| `points.settings.get` | GET `/points/settings` | read | member.settings.manage | `member_point_settings` |
| `points.settings.set` | PUT `/points/settings` | write | member.settings.manage | `member_point_settings_set` |

**`ops/privacy.ts`** — 12 op (read 6 · write 5 · danger 1)

| op id | method path | ชนิด | scope | AI tool |
|---|---|---|---|---|
| `consents.get` | GET `/members/{id}/consents` | read | member.customer.read | `member_consents` |
| `consents.set` | PUT `/members/{id}/consents` | write | member.customer.update | `member_consent_set` |
| `privacy.policies.list` | GET `/privacy/policies` | read | member.privacy.manage | — |
| `privacy.policies.create` | POST `/privacy/policies` | write | member.privacy.manage | — |
| `privacy.policies.publish` | POST `/privacy/policies/{version}/publish` | write | member.privacy.manage | — |
| `privacy.sensitive.list` | GET `/privacy/sensitive` | read | member.privacy.manage | — |
| `privacy.sensitive.set` | PUT `/privacy/sensitive` | write | member.privacy.manage | — |
| `privacy.hrPositions` | GET `/privacy/hr-positions` | read | member.privacy.manage | — |
| `privacy.accessLog` | GET `/privacy/access-log` | read | member.privacy.manage | — |
| `privacy.requests.list` | GET `/privacy/requests` | read | member.privacy.manage | — |
| `privacy.export` | POST `/members/{id}/privacy/export` | write | member.privacy.manage | — |
| `privacy.erase` | POST `/members/{id}/privacy/erase` | danger | member.customer.delete | — |

**`ops/referrals.ts`** — 6 op (read 4 · write 2 · danger 0)

| op id | method path | ชนิด | scope | AI tool |
|---|---|---|---|---|
| `referrals.program.get` | GET `/referrals/program` | read | member.promo.read | `referral_program` |
| `referrals.program.set` | PUT `/referrals/program` | write | member.referral.manage | `referral_program_set` |
| `referrals.list` | GET `/referrals` | read | member.promo.read | `referral_list` |
| `referrals.leaderboard` | GET `/referrals/leaderboard` | read | member.promo.read | `referral_leaderboard` |
| `referrals.stats` | GET `/referrals/stats` | read | member.promo.read | `referral_stats` |
| `referrals.reject` | POST `/referrals/{id}/reject` | write | member.referral.manage | `referral_reject` |

**`ops/reports.ts`** — 8 op (read 8 · write 0 · danger 0)

| op id | method path | ชนิด | scope | AI tool |
|---|---|---|---|---|
| `reports.overview` | GET `/reports/overview` | read | member.report.view | `report_overview` |
| `reports.rfm` | GET `/reports/rfm` | read | member.report.view | `report_rfm` |
| `reports.tiers` | GET `/reports/tiers` | read | member.report.view | `report_tiers` |
| `reports.points` | GET `/reports/points` | read | member.report.view | `report_points` |
| `reports.promotions` | GET `/reports/promotions` | read | member.report.view | `report_promotions` |
| `reports.sources` | GET `/reports/sources` | read | member.report.view | — |
| `reports.cohort` | GET `/reports/cohort` | read | member.report.view | `report_cohort` |
| `reports.export` | GET `/reports/{tab}/csv` | read | member.report.view | — |

**`ops/reviews.ts`** — 10 op (read 5 · write 5 · danger 0)

| op id | method path | ชนิด | scope | AI tool |
|---|---|---|---|---|
| `reviews.list` | GET `/reviews` | read | member.review.read | `review_list` |
| `reviews.summary` | GET `/reviews/summary` | read | member.review.read | `review_summary` |
| `reviews.stats` | GET `/reviews/stats` | read | member.review.read | `review_stats` |
| `reviews.settings.get` | GET `/reviews/settings` | read | member.review.read | `review_settings` |
| `reviews.settings.set` | PUT `/reviews/settings` | write | member.settings.manage | `review_settings_set` |
| `reviews.get` | GET `/reviews/{id}` | read | member.review.read | `review_get` |
| `reviews.request` | POST `/members/{id}/reviews/request` | write | member.review.reply | `review_request` |
| `reviews.reply` | POST `/reviews/{id}/reply` | write | member.review.reply | `review_reply` |
| `reviews.hide` | POST `/reviews/{id}/hide` | write | member.review.reply | `review_hide` |
| `reviews.escalate` | POST `/reviews/{id}/escalate` | write | member.review.reply | `review_escalate` |

**`ops/rewards.ts`** — 9 op (read 3 · write 6 · danger 0)

| op id | method path | ชนิด | scope | AI tool |
|---|---|---|---|---|
| `rewards.list` | GET `/rewards` | read | member.loyalty.read | `member_rewards_list` |
| `rewards.create` | POST `/rewards` | write | member.loyalty.manage | `member_reward_create` |
| `rewards.update` | PATCH `/rewards/{id}` | write | member.loyalty.manage | `member_reward_update` |
| `rewards.toggle` | POST `/rewards/{id}/toggle` | write | member.loyalty.manage | `member_reward_toggle` |
| `rewards.redeem` | POST `/members/{id}/rewards/redeem` | write | member.loyalty.read | `member_rewards_redeem` |
| `rewards.redemptions.list` | GET `/rewards/redemptions` | read | member.loyalty.read | — |
| `rewards.redemptions.lookup` | GET `/rewards/redemptions/lookup` | read | member.loyalty.fulfil | `member_reward_lookup` |
| `rewards.fulfil` | POST `/rewards/redemptions/{id}/fulfil` | write | member.loyalty.fulfil | `member_reward_fulfil` |
| `rewards.cancel` | POST `/rewards/redemptions/{id}/cancel` | write | member.loyalty.fulfil | `member_reward_cancel` |

**`ops/segments.ts`** — 8 op (read 5 · write 2 · danger 1)

| op id | method path | ชนิด | scope | AI tool |
|---|---|---|---|---|
| `segments.fields` | GET `/segments/fields` | read | member.promo.read | `segment_fields` |
| `segments.list` | GET `/segments` | read | member.promo.read | `segment_list` |
| `segments.get` | GET `/segments/{id}` | read | member.promo.read | `segment_get` |
| `segments.create` | POST `/segments` | write | member.promo.manage | `segment_save` |
| `segments.update` | PATCH `/segments/{id}` | write | member.promo.manage | `segment_update` |
| `segments.delete` | DELETE `/segments/{id}` | danger | member.promo.manage | `segment_delete` |
| `segments.count` | POST `/segments/count` | read | member.promo.read | `segment_count` |
| `segments.members` | GET `/segments/{id}/members` | read | member.promo.read | `segment_members` |

**`ops/settings.ts`** — 5 op (read 2 · write 2 · danger 1)

| op id | method path | ชนิด | scope | AI tool |
|---|---|---|---|---|
| `settings.get` | GET `/settings` | read | member.settings.manage | `member_settings` |
| `settings.set` | PUT `/settings` | write | member.settings.manage | — |
| `apikeys.list` | GET `/api-keys` | read | member.api.manage | — |
| `apikeys.create` | POST `/api-keys` | write | member.api.manage | — |
| `apikeys.revoke` | DELETE `/api-keys/{id}` | danger | member.api.manage | — |

**`ops/sources.ts`** — 6 op (read 2 · write 4 · danger 0)

| op id | method path | ชนิด | scope | AI tool |
|---|---|---|---|---|
| `sources.links.list` | GET `/sources/links` | read | member.settings.manage | `member_source_links` |
| `sources.links.create` | POST `/sources/links` | write | member.settings.manage | `member_source_link_create` |
| `sources.links.update` | PATCH `/sources/links/{id}` | write | member.settings.manage | `member_source_link_update` |
| `sources.links.toggle` | PUT `/sources/links/{id}/active` | write | member.settings.manage | `member_source_link_toggle` |
| `sources.report` | GET `/sources/report` | read | member.report.view | `member_source_report` |
| `sources.touch` | POST `/members/{id}/touch` | write | member.customer.update | — |

**`ops/stamps.ts`** — 8 op (read 3 · write 5 · danger 0)

| op id | method path | ชนิด | scope | AI tool |
|---|---|---|---|---|
| `stamps.cards.list` | GET `/stamps/cards` | read | member.loyalty.read | `member_stamp_cards` |
| `stamps.cards.create` | POST `/stamps/cards` | write | member.loyalty.manage | `member_stamp_card_create` |
| `stamps.cards.update` | PATCH `/stamps/cards/{id}` | write | member.loyalty.manage | `member_stamp_card_update` |
| `stamps.cards.toggle` | POST `/stamps/cards/{id}/toggle` | write | member.loyalty.manage | `member_stamp_card_toggle` |
| `stamps.progress` | GET `/members/{id}/stamps` | read | member.loyalty.read | `member_stamp_progress` |
| `stamps.add` | POST `/members/{id}/stamps` | write | member.loyalty.stamp | `member_stamps_add` |
| `stamps.void` | POST `/stamps/events/{id}/void` | write | member.loyalty.manage | `member_stamp_void` |
| `stamps.stats` | GET `/stamps/cards/{id}/stats` | read | member.loyalty.read | `member_stamp_stats` |

**`ops/tiers.ts`** — 13 op (read 5 · write 7 · danger 1)

| op id | method path | ชนิด | scope | AI tool |
|---|---|---|---|---|
| `tiers.list` | GET `/tiers` | read | member.tier.read | `member_tier_list` |
| `tiers.create` | POST `/tiers` | write | member.tier.manage | `member_tier_create` |
| `tiers.update` | PATCH `/tiers/{id}` | write | member.tier.manage | `member_tier_update` |
| `tiers.reorder` | PUT `/tiers/order` | write | member.tier.manage | — |
| `tiers.archive` | POST `/tiers/{id}/archive` | write | member.tier.manage | `member_tier_archive` |
| `tiers.benefits.set` | PUT `/tiers/{id}/benefits` | write | member.tier.manage | `member_tier_benefits_set` |
| `tiers.rules.get` | GET `/tiers/{id}/rules` | read | member.tier.manage | `member_tier_rules` |
| `tiers.rules.set` | PUT `/tiers/{id}/rules` | write | member.tier.manage | `member_tier_rules_set` |
| `tiers.rules.dryRun` | POST `/tiers/rules/dry-run` | read | member.tier.manage | `member_tier_simulate` |
| `tiers.evaluate` | GET `/members/{id}/tier` | read | member.tier.read | `member_tier_status` |
| `tiers.setManual` | POST `/members/{id}/tier` | danger | member.tier.setManual | `member_tier_set_manual` |
| `tiers.history` | GET `/members/{id}/tier/history` | read | member.tier.read | `member_tier_history` |
| `tiers.reviewNow` | POST `/tiers/review` | write | member.tier.manage | `member_tier_review_now` |

**`ops/vouchers.ts`** — 11 op (read 4 · write 7 · danger 0)

| op id | method path | ชนิด | scope | AI tool |
|---|---|---|---|---|
| `vouchers.templates.list` | GET `/vouchers/templates` | read | member.promo.manage | `member_voucher_templates` |
| `vouchers.templates.create` | POST `/vouchers/templates` | write | member.promo.manage | `member_voucher_template_create` |
| `vouchers.templates.update` | PATCH `/vouchers/templates/{id}` | write | member.promo.manage | `member_voucher_template_update` |
| `vouchers.templates.toggle` | POST `/vouchers/templates/{id}/toggle` | write | member.promo.manage | `member_voucher_template_toggle` |
| `vouchers.list` | GET `/vouchers` | read | member.promo.read | `member_vouchers_list` |
| `vouchers.forMember` | GET `/members/{id}/vouchers` | read | member.promo.read | `member_vouchers_of_member` |
| `vouchers.issue` | POST `/vouchers` | write | member.promo.issue | `member_vouchers_issue` |
| `vouchers.validate` | POST `/vouchers/validate` | read | member.promo.read | — |
| `vouchers.redeem` | POST `/vouchers/{id}/redeem` | write | member.promo.issue | — |
| `vouchers.release` | POST `/vouchers/{id}/release` | write | member.promo.issue | — |
| `vouchers.cancel` | POST `/vouchers/{id}/cancel` | write | member.promo.manage | `member_voucher_cancel` |

**`ops/wallet.ts`** — 3 op (read 2 · write 1 · danger 0)

| op id | method path | ชนิด | scope | AI tool |
|---|---|---|---|---|
| `wallet.get` | GET `/members/{id}/wallet` | read | member.customer.read | `member_wallet` |
| `wallet.quote` | POST `/members/{id}/wallet/quote` | read | member.customer.read | `member_wallet_quote` |
| `wallet.apply` | POST `/members/{id}/wallet/apply` | write | member.customer.update | — |

**`ops/webhooks.ts`** — 6 op (read 2 · write 3 · danger 1)

| op id | method path | ชนิด | scope | AI tool |
|---|---|---|---|---|
| `webhooks.list` | GET `/webhooks` | read | member.api.manage | — |
| `webhooks.create` | POST `/webhooks` | write | member.api.manage | — |
| `webhooks.update` | PATCH `/webhooks/{id}` | write | member.api.manage | — |
| `webhooks.delete` | DELETE `/webhooks/{id}` | danger | member.api.manage | — |
| `webhooks.deliveries` | GET `/webhooks/{id}/deliveries` | read | member.api.manage | — |
| `webhooks.test` | POST `/webhooks/{id}/test` | write | member.api.manage | — |

### 3.2 ตารางครอบคลุม: การกระทำบนจอ → REST op → AI/MCP (รวมข้อ 4)

ความหมายคอลัมน์ AI/MCP: **ได้** = op มี `tool` ของตัวเอง (อ่าน = ตอบทันที · เขียน = สร้างข้อเสนอให้คนกดยืนยัน) ใช้ได้ทั้งเลขาในแอปและ MCP · **ได้เฉพาะเลขาในแอป** = ผ่าน tool รุ่นแรกเขียนมือ ซึ่งคีย์ API/MCP ไม่เห็น · **บางส่วน** = ทำได้ไม่เท่าปุ่ม · **ไม่ได้** = ไม่มีเครื่องมือ (ถ้ามีรหัสเหตุผล = ตั้งใจปิดใน `assistant-coverage.ts`) · **ไม่เกี่ยว** = เป็นตัวผู้ช่วยเอง/ทำบนเครื่อง

| # | หน้า | การกระทำ | REST op | AI/MCP | หมายเหตุ |
|---|---|---|---|---|---|
| A001 | `members` | ค้นหา/กรอง | members.list / members.search | ได้ | member_list · member_search |
| A002 | `members` | แท็ก | บางส่วน: members.setTags (ทีละคน ไม่มี bulk) | บางส่วน | member_set_tags ทีละคน |
| A003 | `members` | ส่งออก CSV | members.export | ไม่ได้ | people_export — ตั้งใจไม่เปิด |
| A004 | `members` | บันทึกมุมมอง | ไม่มี | ไม่ได้ |  |
| A005 | `members` | ลบมุมมอง | ไม่มี | ไม่ได้ |  |
| A006 | `members/new` | ตรวจเบอร์ซ้ำอัตโนมัติขณะพิมพ์ | members.search / members.resolve | ได้ | member_search |
| A007 | `members/new` | QR LIFF | บางส่วน: sources.links.list | บางส่วน | member_source_links |
| A008 | `members/new` | บันทึกและออกบัตร | members.create | ได้ | member_register |
| A009 | `members/[memberId]` | ดูโปรไฟล์ 360 | members.get · wallet.get · tiers.evaluate · consents.get · members.identities.list | ได้ | member_get · member_wallet · member_summary (ผู้ช่วยไม่เห็นข้อมูลอ่อนไหว) |
| A010 | `members/[memberId]` | กรองประวัติ | members.history | ได้ | member_history |
| A011 | `members/duplicates` | สแกนหาตัวซ้ำใหม่ | members.duplicates.list | ได้ | member_duplicates |
| A012 | `members/duplicates` | เปิดเทียบคู่ซ้ำ | members.duplicates.compare | ได้ | member_duplicate_compare |
| A013 | `members/duplicates` | ไม่ใช่คนเดียวกัน | members.duplicates.dismiss | ได้ | member_duplicate_dismiss |
| A014 | `members/duplicates` | ยืนยันรวม | members.merge (danger) | ได้ | member_merge ยืนยัน 2 ชั้น |
| A015 | `members/import` | เลือกไฟล์ CSV/Excel + จับคู่คอลัมน์อัตโนมัติ | ไม่มี (REST รับแถวที่แยกแล้ว) | ไม่ได้ | ตัวอ่านไฟล์อยู่ฝั่งเบราว์เซอร์ |
| A016 | `members/import` | ตรวจข้อมูล | members.import.start (dryRun:true) | ได้ | member_import_preview |
| A017 | `members/import` | นำเข้า N คน | members.import.start | ได้ | member_import_preview (dryRun:false = ข้อเสนอ) |
| A018 | `members/import` | เพิ่มตัวเลือกของฟิลด์ระหว่างจับคู่ | fields.update | ได้ | member_field_update |
| A019 | `tiers` | เพิ่มระดับ | tiers.create | ได้ | member_tier_create |
| A020 | `tiers` | เลื่อนลำดับไปทางซ้าย/ขวา | tiers.reorder | ไม่ได้ | layout — ตั้งใจไม่เปิด |
| A021 | `tiers` | เก็บระดับนี้เข้าคลัง | tiers.archive | ได้ | member_tier_archive |
| A022 | `tiers` | ทดลองรันได้ | tiers.rules.dryRun | ได้ | member_tier_simulate |
| A023 | `tiers` | ทบทวนระดับทันที | tiers.reviewNow | ได้ | member_tier_review_now |
| A024 | `tiers/[tierId]` | บันทึก | tiers.update + tiers.benefits.set | ได้ | member_tier_update · member_tier_benefits_set |
| A025 | `tiers/[tierId]` | บันทึกกฎ | tiers.rules.set | ได้ | member_tier_rules_set |
| A026 | `points` | กรองสมุดแต้มทั้งร้าน | บางส่วน: points.ledger (รายคนเท่านั้น) · reports.points | บางส่วน | member_points_ledger · report_points |
| A027 | `points/adjust` | บันทึกการปรับแต้ม — แจก | points.credit | ได้ | member_points_credit |
| A028 | `points/adjust` | บันทึกการปรับแต้ม — หัก | points.adjust (danger) | ได้เฉพาะเลขาในแอป (tool รุ่นแรก) | point_adjust รุ่นแรก — ในแอปเท่านั้น MCP ไม่เห็น |
| A029 | `points/expiring` | กรองแต้มใกล้หมดอายุ | points.expiring | ได้ | member_points_expiring |
| A030 | `points/settings` | บันทึก | points.settings.set | ได้ | member_point_settings_set |
| A031 | `points/settings` | + เพิ่ม / แก้ไข กฎแต้ม | points.rules.upsert | ได้ | member_point_rule_save |
| A032 | `points/settings` | เปิด/ปิดกฎ | points.rules.toggle | ได้ | member_point_rule_toggle |
| A033 | `points/settings` | ลบ | ไม่มี | ไม่ได้ |  |
| A034 | `stamps` | เปิด/ปิดการ์ด | stamps.cards.toggle | ได้ | member_stamp_card_toggle |
| A035 | `stamps/new` | บันทึก | stamps.cards.create | ได้ | member_stamp_card_create |
| A036 | `stamps/[cardId]` | บันทึก | stamps.cards.update | ได้ | member_stamp_card_update |
| A037 | `stamps/[cardId]` | ดูสถิติของการ์ด | stamps.stats | ได้ | member_stamp_stats |
| A038 | `rewards/new` | บันทึก | rewards.create | ได้ | member_reward_create |
| A039 | `rewards/[rewardId]` | บันทึก | rewards.update (+ rewards.toggle) | ได้ | member_reward_update · member_reward_toggle |
| A040 | `rewards/fulfil` | สแกน QR / พิมพ์รหัส | rewards.redemptions.lookup | ได้ | member_reward_lookup |
| A041 | `rewards/fulfil` | ส่งมอบแล้ว | rewards.fulfil | ได้ | member_reward_fulfil |
| A042 | `rewards/fulfil` | ยกเลิก | rewards.cancel | ได้ | member_reward_cancel |
| A043 | `rewards/redemptions` | ดูประวัติการแลก | rewards.redemptions.list | ได้เฉพาะเลขาในแอป (tool รุ่นแรก) | reward_list_redemptions รุ่นแรก — ในแอปเท่านั้น |
| A044 | `promotions/giftcards` | ขาย Gift Card | giftcards.sell | ได้ | member_giftcards_sell |
| A045 | `promotions/giftcards` | เลือกการคิด VAT | giftcards.preRegVat | ได้ | member_giftcards_prereg_vat |
| A046 | `promotions/giftcards` | ดูรายการบัตร · กรอง ทั้งหมด/ยังไม่ได้เลือก | giftcards.list | ไม่ได้ | giftcard_lane — ตั้งใจไม่เปิด |
| A047 | `promotions/giftcards/settings` | บันทึกอายุบัตรและมูลค่า | giftcards.settings.set | ได้ | member_giftcards_settings_set |
| A048 | `promotions/vouchers` | ออก voucher | vouchers.issue | ได้ | member_vouchers_issue |
| A049 | `promotions/vouchers` | ดู/กรองรายการ voucher | vouchers.list | ได้ | member_vouchers_list |
| A050 | `promotions/vouchers/templates` | บันทึกแบบ | vouchers.templates.create | ได้ | member_voucher_template_create |
| A051 | `promotions/vouchers/templates` | เปิด/ปิดแบบ | vouchers.templates.toggle | ได้ | member_voucher_template_toggle |
| A052 | `segments` | ลบกลุ่ม | segments.delete (danger) | ได้ | segment_delete ยืนยัน 2 ชั้น |
| A053 | `segments/[segmentId]` | นับจำนวนสดขณะแก้เงื่อนไข | segments.count | ได้ | segment_count |
| A054 | `segments/[segmentId]` | บันทึกเป็น Segment | segments.create / segments.update | ได้ | segment_save · segment_update |
| A055 | `campaigns` | ดูรายการแคมเปญ | campaigns.list | ได้ | campaign_list |
| A056 | `campaigns/new` | เลือกกลุ่ม + นับผู้รับ | segments.count · campaigns.preview | ได้ | segment_count · campaign_preview |
| A057 | `campaigns/new` | บันทึกร่าง | campaigns.create | ได้ | campaign_draft_message |
| A058 | `campaigns/new` | ทดสอบส่งหาตัวเอง | campaigns.testSend | ได้ | campaign_test_send |
| A059 | `campaigns/new` | ส่งแคมเปญ | campaigns.create + campaigns.send (danger) | ไม่ได้ | bulk_send — ตั้งใจไม่เปิด |
| A060 | `campaigns/[campaignId]` | ดูสถิติ | campaigns.get · campaigns.stats | ได้ | campaign_get · campaign_stats |
| A061 | `campaigns/[campaignId]` | ยกเลิกแคมเปญ | campaigns.cancel | ได้ | campaign_cancel |
| A062 | `journeys` | เปิด/หยุด journey | journeys.toggle | ได้ | journey_toggle |
| A063 | `journeys/[journeyId]` | ทำสำเนา | ไม่มี | ไม่ได้ | (ทำอ้อมได้: journey_get + journey_create) |
| A064 | `journeys/[journeyId]` | ดูสถิติ + รายการรันล่าสุด | journeys.get · journeys.stats · journeys.runs | ได้ | journey_get · journey_stats · journey_runs |
| A065 | `journeys/new · [journeyId]?edit=1` | บันทึก Journey | journeys.create / journeys.update | ได้ | journey_create · journey_update |
| A066 | `journeys/new · [journeyId]?edit=1` | ทดลองรัน | ไม่มี | ไม่ได้ |  |
| A067 | `reviews` | กรองรีวิว | reviews.list · reviews.stats | ได้ | review_list · review_stats |
| A068 | `reviews` | ให้ AI ร่างคำตอบ | ไม่มี | ไม่ได้ | ผู้ช่วยร่างเองในแชทได้ |
| A069 | `reviews` | ส่งคำตอบ | reviews.reply | ได้ | review_reply |
| A070 | `reviews` | ซ่อนรีวิวนี้ → ยืนยันซ่อน | reviews.hide | ได้ | review_hide |
| A071 | `reviews` | เลิกซ่อน | ไม่มี | ไม่ได้ |  |
| A072 | `reviews` | สรุปใหม่ | บางส่วน: reviews.summary (อ่านอย่างเดียว) | บางส่วน | review_summary |
| A073 | `reviews` | บันทึกตั้งค่า | reviews.settings.set | ได้ | review_settings_set |
| A074 | `referrals` | เปิด/ปิดโปรแกรมแนะนำเพื่อน | referrals.program.set | ได้ | referral_program_set |
| A075 | `referrals` | บันทึกการตั้งค่า | referrals.program.set | ได้ | referral_program_set |
| A076 | `referrals` | ปฏิเสธ | referrals.reject | ได้ | referral_reject |
| A077 | `referrals` | ดูแดชบอร์ด/อันดับ/รายการล่าสุด | referrals.stats · referrals.leaderboard · referrals.list | ได้ | referral_stats · referral_leaderboard · referral_list |
| A078 | `reports` | ดูรายงาน | reports.overview/rfm/tiers/points/promotions/sources/cohort | ได้ | report_* 6 ตัว + member_source_report |
| A079 | `reports` | ส่งออก CSV | reports.export (GET /reports/{tab}/csv) | ไม่ได้ | dup_report_csv — ตั้งใจไม่เปิด |
| A080 | `reports` | ตั้งเวลาส่งอีเมลรายงาน → บันทึก | settings.set (ก้อนรวม) | ไม่ได้ | settings_blob — ตั้งใจไม่เปิด |
| A081 | `settings/fields` | เพิ่มส่วน | fields.sections.create | ได้ | member_field_section_create |
| A082 | `settings/fields` | แก้ชื่อส่วน | fields.sections.update | ได้ | member_field_section_update |
| A083 | `settings/fields` | ลากเรียงส่วน | fields.sections.reorder | ไม่ได้ | layout |
| A084 | `settings/fields` | ลบส่วน | fields.sections.delete | ไม่ได้ | layout |
| A085 | `settings/fields` | เพิ่มฟิลด์ | fields.create | ได้ | member_field_create |
| A086 | `settings/fields` | บันทึก | fields.update (+ fields.choices.replace) | ได้ | member_field_update (แทนตัวเลือกทั้งชุด = ไม่เปิด) |
| A087 | `settings/fields` | ลากเรียงฟิลด์ | fields.reorder | ไม่ได้ | layout |
| A088 | `settings/fields` | เก็บฟิลด์เข้าคลัง | fields.archive | ได้ | member_field_archive |
| A089 | `settings/fields` | กู้คืน | ไม่มี | ไม่ได้ |  |
| A090 | `settings/fields` | ดูตัวอย่างเทมเพลตธุรกิจ | ไม่มี | ไม่ได้ |  |
| A091 | `settings/fields` | ใช้เทมเพลต | fields.templates.apply | ได้ | member_field_template_apply |
| A092 | `settings/privacy` | บันทึกเป็นร่าง / บันทึกและบังคับใช้ทันที | privacy.policies.create | ไม่ได้ | policy_text — ตั้งใจไม่เปิด |
| A093 | `settings/privacy` | เผยแพร่ | privacy.policies.publish | ไม่ได้ | policy_text |
| A094 | `settings/privacy` | ตั้งใครเห็นข้อมูลอ่อนไหว | privacy.sensitive.set | ไม่ได้ | access — ตั้งใจไม่เปิด |
| A095 | `settings/privacy` | คืนค่าปริยาย | ไม่มี | ไม่ได้ |  |
| A096 | `settings/privacy` | ดูบันทึกการเข้าถึง | privacy.accessLog · privacy.requests.list | ไม่ได้ | pdpa — ตั้งใจไม่เปิด |
| A097 | `settings/privacy` | ขอส่งออกข้อมูล | privacy.export | ไม่ได้ | pdpa |
| A098 | `settings/privacy` | ขอลบข้อมูล | privacy.erase (danger) | ไม่ได้ | pdpa |
| A099 | `settings/privacy` | ตั้งจำนวนปีก่อนลบข้อมูลลูกค้าที่ไม่เคลื่อนไหว | ไม่มี | ไม่ได้ |  |
| A100 | `settings/sources` | สร้างลิงก์ + QR | sources.links.create | ได้ | member_source_link_create |
| A101 | `settings/sources` | เปิด/ปิดลิงก์ | sources.links.toggle | ได้ | member_source_link_toggle |
| A102 | `settings/sources` | คัดลอกลิงก์ · ดาวน์โหลด QR | ไม่ต้องมี (ทำบนเครื่อง) | ไม่เกี่ยว |  |
| A103 | `settings/sources` | ดูรายงานที่มา | sources.report | ได้ | member_source_report |
| A104 | `settings/notifications` | บันทึก | notifications.templates.set + notifications.settings.set | ได้ | notification_template_set · notification_settings_set |
| A105 | `settings/notifications` | ทดสอบส่งหาตัวเอง | notifications.testSend | ได้ | notification_test_send |
| A106 | `settings/api` | สร้างคีย์ | apikeys.create | ไม่ได้ | credentials — ตั้งใจไม่เปิด |
| A107 | `settings/api` | เพิกถอน | apikeys.revoke (danger) | ไม่ได้ | credentials |
| A108 | `settings/api` | เพิ่ม URL → บันทึกปลายทาง | webhooks.create | ไม่ได้ | developer — ตั้งใจไม่เปิด |
| A109 | `settings/api` | พัก/เปิดปลายทาง | webhooks.update | ไม่ได้ | developer |
| A110 | `settings/api` | ลบ | webhooks.delete (danger) | ไม่ได้ | developer |
| A111 | `settings/api` | ทดสอบ | webhooks.test | ไม่ได้ | developer |
| A112 | `assistant` | ส่ง | ไม่มีใน /api/v1/member (มือถือ: /api/mobile/chat) | ไม่เกี่ยว | เป็นตัวผู้ช่วยเอง |
| A113 | `assistant` | ยืนยัน / ยืนยันอีกครั้ง | ไม่มีใน /api/v1/member (มือถือ: /api/mobile/proposals/confirm) | ไม่เกี่ยว | ด่านคน — AI ยืนยันเองไม่ได้โดยเจตนา |
| A114 | `assistant` | ยกเลิก | ไม่มีใน /api/v1/member (มือถือ: /api/mobile/proposals/reject) | ไม่เกี่ยว |  |
| A115 | `plans (v1)` | เพิ่มแพ็กเกจใหม่ | ไม่มี | ไม่ได้ |  |
| A116 | `plans (v1)` | เปิดขาย/ปิดขาย | ไม่มี | ไม่ได้ |  |
| A117 | `subscribe (v1)` | สมัครแพ็กเกจให้ลูกค้า | ไม่มี | ไม่ได้ |  |
| A118 | `subscribe (v1)` | ยกเลิกแพ็กเกจ | ไม่มี | ไม่ได้ |  |

**ช่องว่าง REST (19 แถว):** A004 A005 (มุมมองที่บันทึก) · A015 (อ่านไฟล์/จับคู่คอลัมน์) · A033 (ลบกฎแต้ม) · A063 (ทำสำเนา journey) · A066 (ทดลองรัน journey) · A068 (AI ร่างคำตอบรีวิว) · A071 (เลิกซ่อนรีวิว) · A089 (กู้คืนฟิลด์) · A090 (ดูตัวอย่างเทมเพลต) · A095 (คืนค่าปริยายสิทธิ์ข้อมูลอ่อนไหว) · A099 (ปีลบอัตโนมัติ) · A112–A114 (หน้าผู้ช่วย — มีทางมือถือ) · A115–A118 (แพ็กเกจสมาชิก v1)
**บางส่วน (4):** A002 แท็กหลายคน · A007 QR LIFF · A026 สมุดแต้มทั้งร้าน · A072 สรุปรีวิวใหม่

### 3.3 กลับด้าน: REST op ฝั่งพนักงานที่ **ไม่มีปุ่มบนเว็บ** (native ต้องมีจอให้ ไม่งั้น "คนทำไม่ได้แต่ API ทำได้")

| กลุ่ม | op | มี AI tool ไหม |
|---|---|---|
| แก้สมาชิกรายคน | `members.update` · `members.setStatus` · `members.setTags` (รายคน) · `members.setOwner` | มีครบ |
| ช่องทาง/ยินยอม | `members.identities.link` / `.unlink` · `consents.set` · `members.resolve` | มีครบ |
| ระดับ | `tiers.setManual` (danger) | มี (ยืนยัน 2 ชั้น) |
| สแตมป์ | `stamps.add` · `stamps.void` · `stamps.progress` | มีครบ |
| รางวัล | `rewards.redeem` (พนักงานแลกให้สมาชิก) · `rewards.toggle` | มีครบ |
| voucher | `vouchers.cancel` · `vouchers.templates.update` · `vouchers.validate` / `.redeem` / `.release` | 2 ตัวแรกมี · 3 ตัวหลังไม่เปิด (`checkout`) |
| คูปอง | `coupons.list/create/update/toggle/validate/issuePerMember/saveToWallet` (ทั้ง 7 — หมวดคูปองในสมาชิก v2 ยังไม่มีหน้า) | `update`/`toggle` มี · `list/create/validate` ผ่าน tool รุ่นแรก · 2 ตัวท้ายไม่เปิด |
| gift card | `giftcards.balance` · `.use` · `.reload` · `.transfer` · `.suspend` | มีแค่ `balance` |
| กระเป๋าสิทธิ์ | `wallet.quote` · `wallet.apply` | `quote` มี · `apply` ไม่เปิด |
| แต้ม | `points.quoteEarn` · `points.quoteBurn` · `points.reverse` · `points.transfer` (ปฏิเสธคีย์ร้านโดยเจตนา) | quote มี · ที่เหลือไม่เปิด |
| รีวิว | `reviews.request` · `reviews.escalate` | มีครบ |
| ลิงก์สมัคร | `sources.links.update` | มี |
| แคมเปญ | `campaigns.update` (แก้ร่างที่บันทึกแล้ว — ตัวสร้างบนเว็บสร้างใหม่อย่างเดียว) | มี |
| ข้อมูลเชิงลึก | `members.summary` · `members.recommendOffer` · `members.activity` | มีครบ |

---

## 4. AI tool / MCP — กลไกที่เจอในโค้ด [อ่านโค้ดแล้ว]

### 4.1 กลไก

1. **ทะเบียนเดียว หลายทางออก** — `MEMBER_OPS` (`api/registry.ts`) เป็นแหล่งเดียวของ REST, OpenAPI และ AI tool · op ใดประกาศ `tool: { name, hint }` จะกลายเป็นเครื่องมือโดยอัตโนมัติผ่าน `memberToolInfos()` (`src/lib/modules/member/api/tools.ts`) สคีมาอาร์กิวเมนต์สร้างจาก zod ของ op เดียวกัน (`parametersOf`) · `src/lib/ai/tools-member.ts` เป็นแค่ตัวห่อบาง ๆ ไม่มีตรรกะของโมดูล
2. **อ่าน = ทำทันที · เขียน = ข้อเสนอ** — `runMemberTool` รันทันทีเฉพาะ `op.kind === "read"` ด้วย actor `assistant` (scope = `ASSISTANT_READ_SCOPES` ∩ สิทธิ์จริงของคนถาม · บทบาทถูกกดเป็น STAFF เสมอ ⇒ **ไม่เห็นข้อมูลอ่อนไหว**) · op write/danger ไม่ถูกรัน แต่สร้าง `createProposal` ชนิด `member.<op id>` (`tools-member.ts:62-73`) แล้วรอคนกดยืนยัน ตอนยืนยันจึงรันด้วยสิทธิ์ Membership ของคนกด · op danger และ op ที่ติด `tool.risk: "DESTRUCTIVE"` ต้องยืนยัน 2 ชั้น (`memberDestructiveKinds`)
3. **MCP ใช้รายชื่อเครื่องมือชุดเดียวกัน** — ปลายทางเดียว `POST /api/v1/mcp` (`src/lib/mcp/server.ts`, stateless JSON-RPC) · `src/lib/mcp/tools.ts` `surfaceVerdict` = ด่านของ REST gateway `/api/v1/ai/tools/<name>` ตัวเดียวกัน ลำดับเดียวกัน แล้วตัดให้แคบลง (ระบบที่ร้านไม่ได้เปิด · `?skills=` · `?mode=read`) · เครื่องมือของสมาชิกต้องใช้ **คีย์ของระบบสมาชิก** (สร้างที่ `/member/settings/api` แล้วเปิดสวิตช์ MCP) — คีย์กลางของร้านไม่เห็น (`docs/api/MCP.md` §1) · อีกทางคือ OAuth ของ "คน" (`personSurfaceVerdict`) ที่ใช้สิทธิ์ของคนนั้น + ขอบเขต `leka:read` / `leka:propose`
4. **ผ่าน MCP ก็ยังเป็นข้อเสนอ** — คำอธิบายเครื่องมือเขียนถูกต่อท้าย `WRITE_NOTE` ("Creates a proposal only — a person in the shop must confirm it in the Leka mobile app (Approvals)…", `mcp/tools.ts`) ข้อเสนอถูกเก็บในบทสนทนาของคีย์ (`k~<keyId>~…`) และคนยืนยันผ่าน `/api/mobile/proposals/confirm`
5. **ไม่มีสะพานทั่วไป** — ค้น `src/lib/ai` ไม่พบเครื่องมือแบบ "เรียก op ใดก็ได้" (`api_call`/`run_op` ฯลฯ) ⇒ คำตอบ "via generic bridge" ของงานนี้ = **ไม่มี** มีแต่ "ผ่านเครื่องมืออื่น" 5 op ใน `MEMBER_OPS_VIA_TOOL` (`assistant-coverage.ts:103-109`)
6. **ด่านกันหลุด** — `assistant-coverage.ts` บังคับให้ op ทุกตัวต้อง (ก) มี tool (ข) ผ่าน tool อื่น หรือ (ค) มีเหตุผลที่ไม่เปิด · ตารางสร้างอัตโนมัติอยู่ที่ `ledger/wo-notes/MEMBER-AI-coverage.md`: เปิดเอง 144 · ผ่านตัวอื่น 5 · ไม่เปิด 64 · ยังไม่ตัดสิน 0

### 4.2 รายการเครื่องมือ

- **จากทะเบียน 144 ตัว** (คอลัมน์ "AI tool" ในข้อ 3.1): อ่าน 71 · เขียน 70 · danger 3 (`member_merge`, `member_tier_set_manual`, `segment_delete`) — ไฟล์ coverage นับ "ยืนยันสองชั้น 5" เพราะรวม `review_request` และ `journey_toggle` ที่ติด `risk: "DESTRUCTIVE"` (ยืนยันด้วย grep ใน `ops/reviews.ts`, `ops/journeys.ts`) · กระจายใน 6 สกิล: `members` 64 · `members_loyalty` 21 · `members_offers` 16 · `members_marketing` 19 · `members_setup` 19 · `members_records` 13
- **รุ่นแรกเขียนมือ 8 ตัว** (`src/lib/ai/tools.ts`): อ่าน `member_count`(258) · `customer_search`(275) · `reward_list_redemptions`(398) · `customer_points`(2206) · เขียน `member_create`(556) · `reward_redeem`(589) · `coupon_create`(780) · `point_adjust`(2357) — **ใช้ได้เฉพาะเลขาในแอป** คีย์ API/MCP ถูกปฏิเสธทุกใบ (`LEGACY_MEMBER_TOOLS`, `api/tools.ts:334-353`)
- **สกิล `coupons` 4 ตัว** (`skills.ts:785`, ผูกกับระบบ `COUPON`): `coupon_list` · `coupon_get` · `coupon_validate` (`tools-coupon.ts:58,103,132`) · `coupon_set_active`
- **ตั้งใจไม่เปิด 64 op** ตามเหตุผลใน `MEMBER_NOT_EXPOSED_REASON_TH`: เลนลูกค้า 14 · เลนสาธารณะ 4 · คีย์ API 3 · webhook 6 · PDPA 4 · สิทธิ์ข้อมูลอ่อนไหว 3 · ข้อความนโยบาย 3 · gift card 6 · ขั้นตอนตอนคิดเงิน 4 · จัดเรียง/ลากวาง 5 · ส่งออกรายชื่อ 1 · ส่งแคมเปญจริง 1 · อื่น ๆ 10

### 4.3 ผลต่อเป้า "เสียงสั่งได้ทุกอย่าง"

จาก 118 การกระทำบนจอ: ได้ 71 · บางส่วน 4 · เฉพาะในแอป 2 · ไม่ได้ 37 · ไม่เกี่ยว 4 (รายแถวอยู่ในตาราง 3.2)
37 ที่ไม่ได้ แบ่งเป็น **ตั้งใจปิดด้วยเหตุผลความเสี่ยง 21** (คีย์ API 2 · webhook 4 · PDPA/นโยบาย/สิทธิ์ 6 · ส่งออก 2 · ส่งแคมเปญจริง 1 · จัดเรียง 4 · gift card 1 · ตั้งค่าก้อนรวม 1) กับ **ยังไม่มี op/เครื่องมือเลย 16** (มุมมอง 2 · อ่านไฟล์นำเข้า 1 · ลบกฎแต้ม 1 · journey สำเนา/ทดลองรัน 2 · รีวิว ร่าง/เลิกซ่อน 2 · ฟิลด์ กู้คืน/ตัวอย่างเทมเพลต 2 · สิทธิ์คืนค่าปริยาย 1 · ปีลบอัตโนมัติ 1 · แพ็กเกจ v1 4)
ถ้าเป้าคือ "AI ทำได้ทุกอย่าง" จริง ต้องมีการตัดสินของเจ้าของว่ากลุ่ม 21 ตัวจะเปิดเป็นข้อเสนอ (ยืนยัน 2 ชั้น) หรือคงเป็น "คนกดเองเท่านั้น" — ทะเบียน `assistant-coverage.ts` และด่าน fitness F13.24 ถูกออกแบบให้ห้ามเปิดหมวดเหล่านี้อยู่

---

## 5. มือถือวันนี้ [อ่านโค้ดแล้ว]

### 5.1 จอ native 3 จอ (`apps/mobile/app/(app)/member/`)

| ไฟล์ | จอ | ทำอะไรได้ | endpoint |
|---|---|---|---|
| `index.tsx` (326 บรรทัด) | ค้นสมาชิก / สแกน QR | พิมพ์ค้น (≤20 คน · เบอร์ปิดบัง) · "สแกน QR บัตรสมาชิก" · ช่องพิมพ์รหัสบัตรแทนกล้อง → "เปิดการ์ดสมาชิก" | `GET /api/mobile/member/search?q=` · `POST /api/mobile/member/scan {token}` |
| `[customerId].tsx` (225) | การ์ดสรุปสมาชิก | หัวการ์ด · ตัวเลข แต้ม/voucher/สแตมป์ · ประวัติ 3 รายการ · ปุ่ม 4 ปุ่ม | `GET /api/mobile/member/summary?id=` |
| `stamp.tsx` (245) | ประทับสแตมป์ | เลือกการ์ด · เหตุผล/บริการ · PIN พนักงาน (ถ้าการ์ดตั้งไว้) · "ประทับแล้ว" | `GET /api/mobile/member/stamp?customerId=` · `POST /api/mobile/member/stamp {customerId, cardId, pin?, note?, requestId}` |

### 5.2 ปุ่มที่ยังเปิดเว็บ (WebView)

`[customerId].tsx:79` `openWeb(path)` = `router.navigate({ pathname: "/", params: { open: path } })` พาไปจอ WebView · ลิงก์มาจาก `staff-app.ts:189-193`:

| ปุ่ม | ไปที่ | หมายเหตุ |
|---|---|---|
| ใช้สิทธิ์ (`:93`) | `/member/members/{id}?tab=wallet` | หน้าเว็บนั้นอ่านอย่างเดียว — ไม่มีปุ่ม "ใช้" จริง |
| ให้แต้ม (`:94`) | `/member/points/adjust` | ไม่ส่ง id สมาชิกไปด้วย ต้องเลือกใหม่ |
| ออก voucher (`:95`) | `/member/promotions/vouchers` | ไม่ส่ง id สมาชิกไปด้วย |

มีเฉพาะ "ประทับสแตมป์" (`:90-91`) ที่เป็น native ครบ

### 5.3 `/api/mobile/member/*` เทียบ `/api/v1/member/*`

| เรื่อง | `/api/mobile/member` (4 route · 6 method) | `/api/v1/member` (213 op) |
|---|---|---|
| ยืนยันตัว | `Authorization: Bearer <mobile session>` + `X-Tenant-Id` → `requireMobile` (`src/lib/mobile/auth.ts:74`) ตรวจ membership สดทุกครั้ง = **สิทธิ์ของคน** (role · unitAccess · permissions) | คีย์ API ของระบบ `shark_…` + scope ต่อ op · หรือเซสชันลูกค้า · หรือสาธารณะ = **สิทธิ์ของคีย์** ไม่มี "คน" |
| เลือกระบบ | หาเองจากร้าน (`mobileMemberScope`) | คีย์ผูกกับ systemId / หัว `X-Shark-System` |
| รูปคำตอบ | JSON ตรง ๆ ตามจอ (`{ items }`, `{ member }`, `{ cards }`) · ผิดพลาด `{ error, message }` ข้อความไทย | envelope มาตรฐาน + รหัสผิดพลาด · รองรับ `Accept: text/csv` บาง op |
| กันซ้ำ | `requestId` ใน body (เฉพาะ stamp) | หัว `Idempotency-Key` บังคับทุก op เขียน |
| audit | ผ่านชั้นบริการ (`staffStamp` → `addStamp`) | บันทึกทุก op เขียนพร้อมชื่อคีย์ |
| ตรรกะ | ฟังก์ชันเฉพาะ `staffSearch/staffScan/staffSummary/staffStampCards/staffStamp` (`member/staff-app.ts`) — **ไม่ผ่านทะเบียน op** | handler ใน `ops/*.ts` |

ผลต่อแผน: แอปมือถือ **เรียก `/api/v1/member` ตรง ๆ ไม่ได้** (ไม่มีคีย์ และไม่ควรฝังคีย์) ⇒ ต้องเลือกระหว่าง (ก) เขียน `/api/mobile/member/*` เพิ่มทีละจอแบบที่ทำอยู่ (ข) ทำประตูเดียวที่รับ mobile session แล้วรัน op ในทะเบียนด้วย actor ของคน — โค้ดมีตัวรันแบบนี้อยู่แล้วสำหรับตอนยืนยันข้อเสนอ (`userActor` + `runOpAsActor`, `api/tools.ts`) **[อนุมาน: ยังไม่ได้ตรวจว่าเปิดใช้นอกเส้นข้อเสนอได้โดยไม่แก้]**

---

## 6. จุดยากหรือต่างเมื่อทำ native

| เรื่อง | สถานะ/ความยาก | อ้างอิง |
|---|---|---|
| กล้องสแกน QR | `expo-camera` **ไม่อยู่ใน `apps/mobile/package.json`** (มีแต่ `expo-image-picker`, `expo-document-picker`) · จอค้นโหลดแบบ `require` ใน try/catch แล้วถอยไปช่องพิมพ์รหัส ⇒ ต้องเพิ่ม native module + build ใหม่ (OTA ไม่ได้) และปักรุ่นให้ตรง expo-modules-core · ใช้ซ้ำได้ 3 ที่: บัตรสมาชิก, รหัสรับของรางวัล, เลข gift card | `apps/mobile/app/(app)/member/index.tsx:5-46,254-272` · `RewardFulfilPanel.tsx:111` |
| PIN | มี 2 แบบ: PIN ของการ์ดสแตมป์ (มีจอ native แล้ว `stamp.tsx:178-199`) และ PIN ของ gift card ที่แสดงครั้งเดียวตอนขาย "เขียน/พิมพ์ PIN ลงบัตรตอนนี้" ต้องกันจับภาพหน้าจอ/ไม่เก็บลง log | `GiftCardsBoard.tsx:528` |
| ตัวสร้างกลุ่มลูกค้า | กลุ่มเงื่อนไข AND/OR ซ้อน · ชนิดค่าตามฟิลด์ · นับสดทุกครั้งที่แก้ (486 บรรทัด) — บนจอเล็กต้องออกแบบใหม่เป็นรายการ + แผ่นล่าง | `SegmentBuilder.tsx` · `segments-shared.ts` |
| ตัวสร้าง journey | ทริกเกอร์ + เงื่อนไข + การกระทำซ้อน (`thenActions` หลังรอ) + preset + ทดลองรัน (666 บรรทัด) · ยากสุดของระบบ | `JourneyBuilder.tsx:370-464,495,652` · `journeys-shared.ts` (476) |
| ตัวสร้างแคมเปญ | 3 ขั้น · A/B 50/50 · holdout · ตั้งเวลา · ตัวแปรในข้อความ + ตัวอย่างสด · ปุ่มส่งจริงย้อนไม่ได้ | `CampaignWizard.tsx:192-196,350-384,457` |
| ตัวแก้ข้อความ | นโยบายความเป็นส่วนตัวเก็บเป็น `bodyHtml` (ต้องมีตัวแก้ rich text หรือยอมให้แก้บนเว็บ) · แม่แบบแจ้งเตือน/แคมเปญเป็นข้อความ + ตัวแปร | `PrivacySettings.tsx:148` · `NotificationsSettings.tsx:94` |
| ตัวออกแบบฟิลด์ | ลากวางเรียงส่วน/ฟิลด์ · 17 เทมเพลตธุรกิจ · ตัวอย่างมือถือ (1,298 บรรทัด — ไฟล์ใหญ่สุด) และใช้ร่วมกับ CRM/บอร์ดงาน | `FieldDesigner.tsx:935,963` |
| กราฟรายงาน | 7 แท็บ + ตาราง RFM + cohort · แอปมี `react-native-svg` แต่ไม่มีไลบรารีกราฟ ต้องวาดเองหรือเพิ่มแพ็กเกจ | `ReportOverview.tsx` · `ReportRfmGrid.tsx` · `ReportCards.tsx` |
| นำเข้า CSV | ตัวอ่านไฟล์อยู่ฝั่งเบราว์เซอร์ (`type="file"`, 574 บรรทัด) · native ใช้ `expo-document-picker` ได้ แต่ต้องมีตัวแยก CSV/Excel บนเครื่อง · REST รับ "แถวที่แยกแล้ว" + `dryRun` | `MembersImportWizard.tsx:245` · `ops/members.ts:527` |
| ส่งออก CSV | เว็บได้ไฟล์จาก action · native ต้องเขียนไฟล์ + แผ่นแชร์ (ไม่พบ `expo-file-system`/`expo-sharing` ใน package.json ด้วย grep ที่ใช้ — **ควรตรวจซ้ำ**) และเป็นข้อมูลบุคคลจำนวนมากออกนอกเครื่อง | `MembersTable.tsx:77` · `ReportActions.tsx:46` |
| PDPA | คำขอส่งออก/ลบรายคน · ลบถาวรใช้คีย์แยก `member.customer.delete` · บันทึกการเข้าถึงข้อมูลอ่อนไหว (ทุกครั้งที่ native เปิดดูฟิลด์อ่อนไหวต้องผ่านทางที่บันทึก) · ฟิลด์อ่อนไหวต้องปิดบังตามตำแหน่ง HR | `PrivacySettings.tsx:612-635` · `privacy.ts` (1,715) |
| รวมสมาชิกซ้ำ | เทียบ 2 คนข้างกัน + ต้องพิมพ์ `MERGE` | `MembersDuplicates.tsx:347` |
| QR ลิงก์สมัคร | สร้าง/ดาวน์โหลด QR บนเครื่อง | `SourcesSettings.tsx:358` |
| ขอบเขตสาขา | พนักงานสาขาเดียวต้องเห็นเฉพาะสมาชิกของสาขา (`coversUnit`, `isUnitScoped`) — ทุกจอ native ต้องใช้ทางที่บังคับเรื่องนี้ | `access.ts:62-80` |
| เงิน | ขาย gift card (ลงบัญชี/ภาษี · VAT ก่อนจด) และแพ็กเกจสมาชิก v1 (รับเงินสด/พร้อมเพย์) เป็นธุรกรรมเงินจริง | `GiftCardsBoard.tsx:322,476` · `subscription-ui.tsx:116-150` |

---

## 7. รายการจอ native ที่เสนอ

ขนาด: **S** ≈ รายการ/ฟอร์มเดียว · **M** = ฟอร์มหลายส่วนหรือรายการ+แผ่นล่างหลายแบบ · **L** = ตัวสร้าง/ตัวออกแบบ · "A…" อ้างแถวในข้อ 2.1 · "+op" = op จากข้อ 3.3 ที่เว็บยังไม่มีปุ่ม

| # | จอ | การกระทำที่รองรับ | ขนาด | สถานะ |
|---|---|---|---|---|
| N01 | ค้น/สแกนสมาชิก | ค้น · สแกน QR | S | **มีแล้ว** (ขาด native module กล้อง) |
| N02 | การ์ดสรุปสมาชิก | สรุป + ปุ่มลัด | S | **มีแล้ว** (3 ปุ่มยังเปิดเว็บ) |
| N03 | ประทับสแตมป์ | +op `stamps.add` · เพิ่ม `stamps.void` | S | **มีแล้ว** (ยังไม่มียกเลิกตรา) |
| N04 | รายชื่อสมาชิก | A001–A005 (กรอง · แท็กหลายคน · ส่งออก · มุมมอง) | M | ใหม่ |
| N05 | สมัครสมาชิก | A006–A008 | M | ใหม่ |
| N06 | โปรไฟล์ 360 (5 แท็บ) | A009 A010 · +op แก้ไข/สถานะ/แท็ก/ผู้ดูแล/ช่องทาง/ยินยอม/ตั้งระดับเอง · สรุป/แนะนำข้อเสนอ | L | ใหม่ (ขยายจาก N02) |
| N07 | แผ่น "ให้/หักแต้ม" | A027 A028 (เปิดจาก N06/N04 พร้อม id) | S | ใหม่ |
| N08 | แผ่น "ออก voucher" | A048 · +op `vouchers.cancel` | S | ใหม่ |
| N09 | สมาชิกซ้ำ | A011–A014 | M | ใหม่ |
| N10 | นำเข้าสมาชิก | A015–A018 | L | ใหม่ (พิจารณาคงไว้บนเว็บ) |
| N11 | ระดับสมาชิก | A019–A023 | M | ใหม่ |
| N12 | แก้ระดับ: สิทธิประโยชน์ + กฎ | A024 A025 | L | ใหม่ |
| N13 | สมุดแต้ม + ใกล้หมดอายุ | A026 A029 | S | ใหม่ |
| N14 | ตั้งค่าแต้ม + กฎ | A030–A033 | L | ใหม่ |
| N15 | บัตรสะสมตรา (รายการ + สถิติ) | A034 A037 | S | ใหม่ |
| N16 | ตัวออกแบบบัตรสะสมตรา | A035 A036 | M | ใหม่ |
| N17 | ของรางวัล (รายการ + ฟอร์ม) | A038 A039 · +op `rewards.toggle` | M | ใหม่ |
| N18 | รับของรางวัล (สแกน) + แลกให้สมาชิก | A040–A042 · +op `rewards.redeem` | S | ใหม่ (ใช้กล้องร่วม N01) |
| N19 | ประวัติการแลก | A043 | S | ใหม่ |
| N20 | Gift Card (รายการ · ขาย · VAT) | A044–A046 · +op ยอด/ใช้/เติม/โอน/ระงับ | L | ใหม่ |
| N21 | ตั้งค่า Gift Card | A047 | S | ใหม่ |
| N22 | Voucher (รายการ) + แบบ voucher | A049–A051 · +op แก้แบบ | M | ใหม่ |
| N23 | คูปอง (หมวดที่เว็บยังไม่มีหน้า) | +op `coupons.*` 7 ตัว | M | ใหม่ |
| N24 | กลุ่มลูกค้า (รายการ) | A052 | S | ใหม่ |
| N25 | ตัวสร้างกลุ่มลูกค้า | A053 A054 | L | ใหม่ |
| N26 | แคมเปญ (รายการ + รายละเอียด/สถิติ) | A055 A060 A061 | M | ใหม่ |
| N27 | ตัวสร้างแคมเปญ | A056–A059 · +op แก้ร่าง | L | ใหม่ |
| N28 | Journey (รายการ + รายละเอียด) | A062–A064 | M | ใหม่ |
| N29 | ตัวสร้าง Journey | A065 A066 | L | ใหม่ |
| N30 | กล่องรีวิว | A067–A072 · +op ขอรีวิว/ส่งต่อ | M | ใหม่ |
| N31 | ตั้งค่ารีวิว | A073 | S | ใหม่ |
| N32 | แนะนำเพื่อน (แดชบอร์ด + ตั้งค่า) | A074–A077 | M | ใหม่ |
| N33 | รายงาน (7 แท็บ) | A078–A080 | L | ใหม่ |
| N34 | ตัวออกแบบฟิลด์ | A081–A091 | L | ใหม่ (พิจารณาคงไว้บนเว็บ) |
| N35 | ความเป็นส่วนตัว/PDPA | A092–A099 | L | ใหม่ |
| N36 | ช่องทางที่มา + QR | A100–A103 · +op แก้ลิงก์ | M | ใหม่ |
| N37 | แจ้งเตือนสมาชิก | A104 A105 | M | ใหม่ |
| N38 | API และ webhook | A106–A111 | M | ใหม่ (พิจารณาคงไว้บนเว็บ) |
| N39 | ผู้ช่วย AI ของสมาชิก | A112–A114 | S | มีจอแชท/อนุมัติของแอปอยู่แล้ว (`apps/mobile/app/(app)/chat`, `/api/mobile/proposals/*`) — **[อนุมาน]** ว่าใช้แทนได้ ยังไม่ได้ตรวจว่ากรองเฉพาะระบบสมาชิกได้ |
| N40 | แพ็กเกจสมาชิก (v1) | A115–A118 | M | ใหม่ — ต้องตัดสินก่อนว่าจะคง v1 ไหม |

รวม 40 จอ: มีแล้ว 3 (+1 ใช้ของกลาง) · ใหม่ 36 = S 9 · M 16 · L 11

---

## 8. สิ่งที่ยังตัดสินไม่ได้ / ไม่ได้ตรวจ

1. op `coupons.*` ของ `/api/v1/member` ใช้กับระบบ `COUPON` ที่แยกออกมาได้หรือเฉพาะคูปองใต้ระบบสมาชิก — เห็นแค่ว่าเรียกบริการ `coupon` ตัวเดียวกันด้วย `sys.systemId`
2. `findDuplicatesAction` เขียนคู่ซ้ำลงฐานหรือคำนวณสด (ทำเครื่องหมาย "อ่าน*")
3. คีย์สิทธิ์ที่แน่นอนของ `canManageSegments` / `canManageCampaigns` / `canManageJourneys` (ไม่ได้เปิดดูตัวฟังก์ชัน)
4. ฟอร์ม v1 `MemberTiersForm` (`member/tier-form.tsx` → `saveTierConfigAction`) และ `customer-form.tsx` (`updateCustomerAction`) ยังถูกเรนเดอร์ที่หน้าไหนหรือเป็นโค้ดค้าง — ไม่นับใน 118
5. จอแชท/อนุมัติของแอปมือถือรองรับข้อเสนอชนิด `member.*` ครบและแสดง "ก่อน → หลัง" หรือไม่ — ไม่ได้เปิดอ่าน `apps/mobile/app/(app)/chat`
6. พิมพ์เขียว `docs/modules/06-member-v2.md` ไม่ได้อ่านเทียบทีละข้อ — รายการนี้ยึดโค้ดจริงเป็นหลัก
7. ไม่ได้รันอะไรเลย ⇒ ไม่ได้ยืนยันพฤติกรรมตอนรันจริง (เช่น หน้าไหน 404 สำหรับบทบาทไหน) ยืนยันจากเงื่อนไขในโค้ดเท่านั้น
