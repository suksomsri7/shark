# INVENTORY — ระบบ "คูปอง" (COUPON) · "แต้ม" (POINT) · "รางวัล" (REWARD) สำหรับแผนทำจอ native

> สำรวจแบบอ่านอย่างเดียวจาก `/root/projects/shark-native-plan` (main `2c6318859`) วันที่ 23 ธ.ค. · ไม่ได้รัน build/typecheck/test/dev server
> ตัวเลขนับด้วยคำสั่ง (`find` / `grep` / สคริปต์อ่านทะเบียน op) ไม่ได้ประมาณ
> ป้าย: **[อ่านโค้ดแล้ว]** = ยืนยันจากไฟล์ · **[อนุมาน]** = สรุปจากโครงสร้าง ยังไม่ได้รันพิสูจน์
> อ่านคู่กับ `ledger/native-plan/INVENTORY-member.md` (ข้อ 1.3 และข้อ 8.1 ของไฟล์นั้นถูกตอบในข้อ 5 ของไฟล์นี้)

## 0. ข้อสรุปสั้น (อ่านก่อน)

1. **สามระบบนี้ไม่ใช่ "ระบบเก่าที่ถูกแทน" และไม่ใช่ "ข้อมูลคนละชุด" กับสมาชิก v2** — เป็น **ที่เก็บข้อมูลตัวจริง** ของแต้ม/รางวัล/คูปอง ที่สมาชิก v2 ใช้อยู่ทุกวัน [อ่านโค้ดแล้ว]
   - ตาราง `PointLedger` / `PointBalance` / `PointLot` / `PointRule` ผูกกับ `systemId` ของ `AppSystem` ชนิด `POINT` · `Reward` / `RewardRedemption` ผูกกับชนิด `REWARD` · `Coupon` / `CouponRedemption` ผูกกับชนิด `COUPON` (`prisma/schema/point.prisma`, `reward.prisma`, `coupon.prisma`)
   - REST ของสมาชิก v2 (`/api/v1/member`) **ไม่มีตารางของตัวเอง** สำหรับสามเรื่องนี้ — แปลง "ระบบสมาชิก + สาขา" เป็น `systemId` ของระบบ POINT/REWARD/COUPON ผ่าน `src/lib/modules/member/api/loyalty.ts:26-52` แล้วเรียกบริการตัวเดียวกัน · ถ้าร้านไม่ได้เปิดระบบนั้น op ตอบ 422 "ร้านนี้ยังไม่ได้เปิดระบบแต้ม/รางวัล/คูปอง" (`loyalty.ts:74-99`, `ops/coupons.ts:26-33`)
2. **สิ่งที่ "รุ่นแรก" จริง ๆ คือจอ 7 หน้า + server action 10 ตัว + AI tool เขียนมือ 5 ตัว** ที่เข้าข้อมูลชุดเดียวกันผ่านทางเดินรุ่นแรก (v1) ซึ่งข้ามกติกาของ v2 (ล็อตแต้ม · เพดานอนุมัติ · เงื่อนไขของรางวัล) — เป็นความเสี่ยงข้อมูลเพี้ยน ไม่ใช่แค่จอซ้ำ (ข้อ 5.3)
3. **ไม่มี REST ของตัวเองเลยทั้งสามระบบ** (0 op) — REST ที่ใช้ได้คือ op ของสมาชิก v2 จำนวน 30 op (`points.*` 14 · `rewards.*` 9 · `coupons.*` 7) ซึ่งต้องมีระบบ MEMBER + คีย์ของระบบสมาชิก
4. **มือถือ**: ไม่มีจอ native และไม่มี endpoint `/api/mobile/*` ของสามระบบนี้ — ไอคอนบนแถบระบบเปิด WebView
5. **คำแนะนำ**: ไม่สร้างเป็นระบบ native แยก 3 ชุด — ทำเป็น "มุมมอง" บนจอ native ของสมาชิก v2 (N07 N13 N14 N17 N18 N19 N23 ในแผนสมาชิก) โดยมีกรณีเดียวที่ต้องแยกเส้น คือ **คูปองของร้านที่ไม่มีระบบสมาชิก** (ข้อ 6)

### ตัวเลขรวมต่อระบบ

| รายการ | COUPON | POINT | REWARD | วิธีนับ |
|---|---|---|---|---|
| สถานะใน `SYSTEM_DEFS` | `available` (`systems.ts:36`) | `available` (`:37`) | `available` (`:35`) | อ่านไฟล์ |
| หน้าย่อย (`page.tsx`) | 1 | 3 | 3 | `find src/app/app/sys/[id]/{coupon,point,reward}` = 7 |
| หน้า hub (ใช้ `sys/[id]/page.tsx` ร่วม) | 1 (`CouponHub`) | 1 (`PointHub`) | 1 (`RewardHub`) | `sys/[id]/page.tsx:107-110` |
| การกระทำบนจอ (แถวในตารางข้อ 1–3) | 6 | 7 | 9 | นับแถว |
| — เปลี่ยนข้อมูล | 3 | 3 | 5 | นับแถว |
| — อ่าน | 3 | 4 | 4 | นับแถว |
| server action ที่ export | 3 (`coupon/actions.ts`) | 2 (`actions/systems.ts`) | 5 (`actions/systems.ts`) | `grep "^export async function"` |
| REST op ของระบบเอง | **0** | **0** | **0** | `find src/app/api -ipath "*coupon*" …` ไม่พบ |
| REST op ของสมาชิก v2 ที่ทำงานกับข้อมูลชุดเดียวกัน | 7 (`coupons.*`) | 14 (`points.*`) | 9 (`rewards.*`) | สคริปต์อ่าน `defineMemberOp({` |
| AI tool ที่แตะข้อมูลชุดนี้ | 7 | 13 | 10 | ข้อ 1.4 / 2.4 / 3.4 |
| การกระทำที่ **ไม่มี REST op เลย** (ร้านมีระบบสมาชิก) | 0 | 0 (+1 ได้บางส่วน: สมุดแต้มทั้งร้าน) | 0 | เทียบตาราง |
| การกระทำที่ **ไม่มี REST op เลย** (ร้านไม่มีระบบสมาชิก) | 5 จาก 5 (ทุกตัว) | ใช้งานไม่ได้อยู่แล้ว* | ใช้งานไม่ได้อยู่แล้ว* | ข้อ 5.2 |
| การกระทำที่ **ไม่มีทาง AI/MCP เลย** | 0 | 0 (+1 บางส่วน) | 0 | เทียบตาราง |
| การกระทำที่ **คีย์ API ผ่าน MCP ทำไม่ได้** (ได้เฉพาะคนในแอป/OAuth) | 1 (สร้างคูปอง) | 1 (หักแต้ม) | 1 (ดูประวัติการแลก) | ข้อ 4 |
| จอ native วันนี้ | 0 | 0 | 0 | `apps/mobile/app/(app)` ไม่มีโฟลเดอร์ของสามระบบ |

\* ระบบ POINT/REWARD เลือกสมาชิกจาก `Customer.memberSystemId` ของระบบ MEMBER ที่ผูกสาขาเดียวกัน (`point/service.ts:349-371`, `reward/service.ts:133-147`) ⇒ ไม่มีระบบสมาชิก = รายชื่อว่าง ฟอร์มไม่ขึ้น

---

## 1. ระบบคูปอง (COUPON)

### 1.1 ผังหน้า [อ่านโค้ดแล้ว]

| เส้นทาง | ไฟล์ | ด่านของหน้า |
|---|---|---|
| `/app/sys/{id}` (hub) | `sys/[id]/page.tsx:110` → `coupon/ui.tsx:120 CouponHub` | `requireTenant()` เท่านั้น |
| `/app/sys/{id}/coupon/list` | `sys/[id]/coupon/list/page.tsx` → `coupon/ui.tsx:31 CouponContent` + `coupon/forms.tsx` | `requireTenant()` + `AppSystem.type === "COUPON"` (`page.tsx:14`) — **ไม่มีด่านสิทธิ์ระดับหน้า** คนในร้านทุกคนเห็นรายการ รวมโค้ดเฉพาะคน (`perMemberCode`) ที่ AI tool ตั้งใจปิดบัง (`tools-coupon.ts:23-31`) |

แท็บเมนู: `couponTabs` (`coupon/ui.tsx:22`) ต้องตรงกับ `childrenFor("COUPON")` ใน `src/app/app/layout.tsx:303`
หน้าฝั่งลูกค้าของระบบคูปองเอง: **ไม่มี** · ลูกค้าใช้คูปองผ่านจุดขายของระบบอื่น — หน้าขาย POS (`pos/register.ts:151,1879`) · เว็บจองโรงแรม (`platform/hotel-web.ts:557-562`) · กระเป๋าสิทธิ์ของสมาชิก (`member/wallet.ts:263,503`)

### 1.2 การกระทำบนจอ

| # | หน้า | ป้าย/ปุ่ม | ฟังก์ชัน (ไฟล์:บรรทัด) | เปลี่ยนข้อมูล | เงิน/แต้ม/ข้อมูลบุคคล |
|---|---|---|---|---|---|
| C0 | hub | การ์ด "คูปอง N รายการ · เปิดใช้ M" | `coupon/ui.tsx:127 listCoupons` | อ่าน | — |
| C1 | `coupon/list` | ดูรายการคูปอง (โค้ด · ส่วนลด · ขั้นต่ำ · ใช้แล้ว/จำกัด · ต่อคน · หมดเขต · หน่วยที่ใช้ได้) | `coupon/ui.tsx:39 listCoupons` | อ่าน | เงิน (มูลค่าส่วนลด) |
| C2 | `coupon/list` | "+ สร้างคูปอง" (โค้ด · ชื่อ · % หรือบาท · ขั้นต่ำ · ลดสูงสุด · ใช้รวม · ต่อคน · เริ่ม/หมดอายุ · หน่วย) | `coupon/actions.ts:50 createCouponAction` (สิทธิ์ `coupon.coupon.create`) | เขียน | เงิน |
| C3 | `coupon/list` | "ปิด" → ยืนยัน "ยืนยันปิด" | `coupon/actions.ts:83 toggleCouponAction` (สิทธิ์ `coupon.coupon.toggle`) | เขียน | เงิน (ลูกค้าใช้โค้ดไม่ได้ทันที) |
| C4 | `coupon/list` | "เปิด" | `coupon/actions.ts:83 toggleCouponAction` | เขียน | เงิน |
| C5 | `coupon/list` | "เช็คส่วนลด" (โค้ด · ยอดบิล · รหัสสมาชิก · หน่วย) | `coupon/actions.ts:98 testValidateAction` — **ไม่มี `assertCan`** มีแค่ `requireTenant` | อ่าน | เงิน · รับ `memberId` |

สิ่งที่บริการมีแต่จอนี้ไม่มีปุ่ม: แก้ไขคูปอง (`coupon/service.ts:150 updateCoupon`) · ออกโค้ดเฉพาะคน (`:206 issuePerMemberCodes`) · ดูประวัติการใช้ (`:404 listRedemptions`) — มีใน REST แล้วสองตัวแรก

### 1.3 REST

REST ของระบบเอง: **ไม่มี** (ไม่มีเส้นทางใต้ `src/app/api/v1` ที่มีคำว่า coupon)
op ของสมาชิก v2 ที่ทำงานกับตาราง `Coupon` ชุดเดียวกัน (`member/api/ops/coupons.ts`, 7 op):

| การกระทำ | op | เส้นทาง | ชนิด | สิทธิ์ | ครอบคลุม |
|---|---|---|---|---|---|
| C0 C1 | `coupons.list` | GET `/coupons` | read | `member.promo.manage` | ได้ |
| C2 | `coupons.create` | POST `/coupons` | write | `member.promo.manage` | ได้ |
| C3 C4 | `coupons.toggle` | POST `/coupons/{id}/toggle` (`active` ระบุชัด) | write | `member.promo.manage` | ได้ |
| C5 | `coupons.validate` | POST `/coupons/validate` | read | `member.promo.read` | ได้ |
| (ไม่มีปุ่ม) | `coupons.update` | PATCH `/coupons/{id}` | write | `member.promo.manage` | เกินจอ |
| (ไม่มีปุ่ม) | `coupons.issuePerMember` | POST `/coupons/{id}/per-member` | write | `member.promo.issue` | เกินจอ |
| (ไม่มีปุ่ม) | `coupons.saveToWallet` | POST `/members/{id}/coupons` | write | `member.promo.issue` | เกินจอ |

เงื่อนไข: ต้องเรียกด้วยคีย์ของ **ระบบสมาชิก** (คีย์ผูก `AppSystem` ชนิด MEMBER) · ระบบคูปองที่ถูกเลือก = ระบบ COUPON ที่ผูกสาขาเดียวกับระบบสมาชิก ถ้าไม่มีให้ใช้ระบบ COUPON ตัวแรกของร้าน (`loyalty.ts:48-52`) ⇒ **ร้านที่เปิดแต่คูปอง ไม่มีระบบสมาชิก = ไม่มี REST ทางไหนเลย**
ขาด: op อ่านคูปองใบเดียว และ op ประวัติการใช้ (`listRedemptions`) — ไม่มีทั้งใน REST และบนจอ

### 1.4 AI / MCP

| tool | ชนิด | ที่มา | คีย์กลางผ่าน MCP | คีย์ระบบสมาชิกผ่าน MCP | คนในแอป / OAuth |
|---|---|---|---|---|---|
| `coupon_list` | อ่าน | `ai/tools-coupon.ts:58` (สกิล `coupons`, `skills.ts:783`) | ได้ | — | ได้ |
| `coupon_get` | อ่าน | `tools-coupon.ts:103` | ได้ | — | ได้ |
| `coupon_validate` | อ่าน | `tools-coupon.ts:132` | ได้ | — | ได้ |
| `coupon_set_active` | เขียน (ข้อเสนอ) | `ai/tools-write-misc.ts:74` → `proposals-batch-b.ts:470` (สิทธิ์ `coupon.coupon.toggle`) | ได้ | — | ได้ |
| `coupon_create` | เขียน (ข้อเสนอ) | `ai/tools.ts:780` → `proposals.ts:949` (รับแค่ โค้ด/ชนิด/มูลค่า/จำนวนครั้ง — ไม่มีขั้นต่ำ ต่อคน วันหมดอายุ หน่วย) | **ไม่ได้** (`LEGACY_MEMBER_TOOLS`, `member/api/tools.ts:334`) | ไม่ได้ | ได้ |
| `member_coupon_update` | เขียน (ข้อเสนอ) | op `coupons.update` | ไม่ได้ | ได้ | ได้ |
| `member_coupon_toggle` | เขียน (ข้อเสนอ) | op `coupons.toggle` | ไม่ได้ | ได้ | ได้ |

ครอบคลุมการกระทำ: C0–C5 มีทาง AI ครบ · ช่องโหว่: **สร้างคูปองเต็มเงื่อนไข (C2) ทำผ่านคีย์ API ไม่ได้** (`coupons.create` ไม่ประกาศ `tool`) และตัวรุ่นแรก `coupon_create` รับเงื่อนไขไม่ครบเท่าฟอร์ม
กลไก: เหมือนทุกระบบ — อ่านรันทันที · เขียนสร้างข้อเสนอให้คนกดยืนยันในแอป (ดู `INVENTORY-member.md` ข้อ 4.1) · สกิล `coupons` ผูก `systems: ["COUPON"]` จึงเห็นเมื่อร้านเปิดระบบคูปอง แม้ไม่มีระบบสมาชิก (`skills.ts:849 skillsForTenant`) · คีย์กลางเห็นสกิลนี้ตาม `docs/api/MCP.md:18`

### 1.5 มือถือวันนี้

ไม่มีจอ native · ไม่มี `/api/mobile/*` · ไอคอน `COUPON` บนแถบระบบ (`apps/mobile/src/components/secretary/navSystems.ts:46`) เปิด WebView เพราะ `NATIVE_CODES` มีแค่ `TEAM` และ `CALENDAR` (`navSystems.ts:30`) · ระดับการเข้าถึงของเลขา: โมดูล `coupon` มีระดับ ปิด/ใช้ (`LevelGrid.tsx:34`)

### 1.6 จอ native ที่เสนอ

| # | จอ | การกระทำ | ขนาด |
|---|---|---|---|
| CP1 | รายการคูปอง (ค้น · กรองสถานะ · สวิตช์เปิด/ปิด) | C0 C1 C3 C4 | S |
| CP2 | ฟอร์มคูปอง (สร้าง + แก้ไข) | C2 · +op `coupons.update` | M |
| CP3 | แผ่น "เช็คส่วนลด" | C5 | S |
| CP4 | ออกโค้ดเฉพาะคน / บันทึกเข้ากระเป๋าสมาชิก | +op `coupons.issuePerMember` `coupons.saveToWallet` | S |

รวม S 3 · M 1 — ตรงกับ N23 ของแผนสมาชิก (ไม่ต้องทำซ้ำ)

---

## 2. ระบบแต้ม (POINT)

### 2.1 ผังหน้า [อ่านโค้ดแล้ว]

| เส้นทาง | ไฟล์ | ด่านของหน้า |
|---|---|---|
| `/app/sys/{id}` (hub) | `sys/[id]/page.tsx:107` → `point/ui.tsx:61 PointHub` | `requireTenant()` |
| `/app/sys/{id}/point/settings` | `point/settings/page.tsx` → `point/ui.tsx:24` + `point/forms.tsx:16` | `requireTenant()` + `type === "POINT"` |
| `/app/sys/{id}/point/adjust` | `point/adjust/page.tsx` → `point/ui.tsx:43` + `point/forms.tsx:74` | เหมือนกัน — รายชื่อสมาชิก (ชื่อ · รหัส · **เบอร์เต็ม**) แสดงกับทุกคนในร้าน |
| `/app/sys/{id}/point/ledger` | `point/ledger/page.tsx:22` (อ่าน `prisma.pointLedger` ตรง) | เหมือนกัน |

แท็บ: `pointTabs` (`point/ui.tsx:13`) = `childrenFor("POINT")` (`layout.tsx:314`) · หน้าฝั่งลูกค้าของระบบแต้มเอง: ไม่มี (ลูกค้าเห็นแต้มใน `/m/[slug]/wallet` ของสมาชิก v2)

### 2.2 การกระทำบนจอ

| # | หน้า | ป้าย/ปุ่ม | ฟังก์ชัน | เปลี่ยนข้อมูล | เงิน/แต้ม/ข้อมูลบุคคล |
|---|---|---|---|---|---|
| P0 | hub | การ์ด อัตรา "X บ./แต้ม" หรือ "ปิดสะสม" · จำนวนสมาชิก | `point/ui.tsx:64-67` | อ่าน | แต้ม |
| P1 | `point/settings` | ดูอัตราปัจจุบัน | `point/service.ts:245 getPointSettings` | อ่าน* | เงิน/แต้ม |
| P2 | `point/settings` | "บันทึกอัตราสะสม" (บาทต่อ 1 แต้ม + สวิตช์เปิดการสะสม) | `actions/systems.ts:252 setPointSettingsAction` (สิทธิ์ `point.settings.update`) → `setPointSettings(tenantId)` | เขียน | เงิน/แต้ม — **มีผลทั้งร้าน** (`PointSettings.tenantId @unique`) ไม่ใช่เฉพาะระบบแต้มตัวนี้ |
| P3 | `point/adjust` | เลือกสมาชิกจากรายการ (≤200 คนล่าสุด) | `point/service.ts:349 listPointCustomers` | อ่าน | ข้อมูลบุคคล (ชื่อ · เบอร์) |
| P4 | `point/adjust` | "บันทึกการปรับแต้ม" — แจกแต้ม (+) | `actions/systems.ts:281 adjustPointsAction` (สิทธิ์ `point.adjust.create`) → `point/service.ts:306 adjustPoints` (v1) | เขียน | แต้ม (มีมูลค่าเงิน) |
| P5 | `point/adjust` | "บันทึกการปรับแต้ม" — หักแต้ม (−) | ตัวเดียวกัน | เขียน | แต้ม |
| P6 | `point/ledger` | ดูรายการแต้มล่าสุด 30 รายการ (ทุกคน · ไม่มีตัวกรอง · ไม่แสดงชื่อ) | `point/ledger/page.tsx:22` | อ่าน | แต้ม |

\* `getPointSettings` สร้างแถวค่าปริยายให้ถ้ายังไม่มี (`point/internal.ts:126-130`) — เป็นการเขียนแฝงตอนเปิดหน้าครั้งแรก

### 2.3 REST

REST ของระบบเอง: **ไม่มี** · op ของสมาชิก v2 ที่ทำงานกับตารางชุดเดียวกัน (`member/api/ops/points.ts`, 14 op):

| การกระทำ | op | ครอบคลุม | หมายเหตุ |
|---|---|---|---|
| P0 P1 | `points.settings.get` GET `/points/settings` | ได้ | อ่านแถว `PointSettings` ของร้านตัวเดียวกัน (`ops/points.ts:391`) |
| P2 | `points.settings.set` PUT `/points/settings` | ได้ (เกินจอ: 15 ช่อง จอเดิมมี 2) | `ops/points.ts:426` เรียก `setPointSettings` ตัวเดียวกับจอเดิม |
| P3 | `members.search` / `members.list` (ทะเบียนสมาชิก) | ได้ | ไม่ใช่ op ของแต้ม |
| P4 | `points.credit` POST `/members/{id}/points/credit` | ได้ | ผ่าน `adjustWithApproval` (v2 — มีล็อต + เพดานอนุมัติ) ไม่ใช่ `adjustPoints` v1 |
| P5 | `points.adjust` POST `/members/{id}/points/adjust` (`danger`, ต้อง `confirm: true` + เหตุผล ≥5 ตัว) | ได้ | v2 เหมือนกัน |
| P6 | — | **บางส่วน** | มีแค่รายคน `points.ledger` และรายงาน `reports.points` · ไม่มี op สมุดแต้มทั้งร้าน (บริการมี `listPointLedgerForMemberSystem` แต่ไม่ได้เปิดเป็น op) |
| (เกินจอ) | `points.balance` · `points.quoteEarn` · `points.quoteBurn` · `points.transfer` · `points.reverse` · `points.expiring` · `points.rules.list/upsert/toggle` | — | 9 op ที่จอรุ่นแรกไม่มี |

### 2.4 AI / MCP

| tool | ชนิด | ที่มา | คีย์ API ผ่าน MCP | คนในแอป / OAuth |
|---|---|---|---|---|
| `customer_points` | อ่าน | `ai/tools.ts:2206` (รุ่นแรก) | ไม่ได้ (`LEGACY_MEMBER_TOOLS`) | ได้ |
| `point_adjust` | เขียน (ข้อเสนอ · บวกหรือลบ) | `ai/tools.ts:2357` → `proposals.ts:1522` → `adjustPoints` **v1** | ไม่ได้ | ได้ |
| `member_points_balance` · `member_points_ledger` · `member_points_expiring` · `member_points_quote_earn` · `member_points_quote_burn` · `member_point_rules` · `member_point_settings` | อ่าน 7 ตัว | ทะเบียน op | คีย์ระบบสมาชิก | ได้ |
| `member_points_credit` · `member_point_rule_save` · `member_point_rule_toggle` · `member_point_settings_set` | เขียน (ข้อเสนอ) 4 ตัว | ทะเบียน op | คีย์ระบบสมาชิก | ได้ |

รวม 13 ตัว (+ `report_points` ของรายงาน) · ช่องโหว่:
- **หักแต้ม (P5)**: op `points.adjust` เป็น `danger` และไม่ประกาศ `tool` ⇒ คีย์ API ทำผ่าน MCP ไม่ได้ · ทางเดียวคือ `point_adjust` รุ่นแรก (คนในแอป/OAuth) ซึ่งเดินทาง v1
- **สมุดแต้มทั้งร้าน (P6)**: ได้บางส่วน (รายคน + รายงาน)
- ลบกฎแต้ม: ไม่มี op (บันทึกไว้แล้วใน `INVENTORY-member.md` A033)

### 2.5 มือถือวันนี้

ไม่มีจอ native ของระบบแต้ม · ปุ่ม "ให้แต้ม" บนการ์ดสมาชิก native (`apps/mobile/app/(app)/member/[customerId].tsx:94`) เปิด WebView ไปหน้า `/member/points/adjust` ของสมาชิก v2 (ไม่ใช่หน้า `point/adjust` รุ่นแรก) · ระดับของเลขา: โมดูล `point` มีระดับเดียวคือ ปิด (`LevelGrid.tsx:32` ค่า `"O"`) [อ่านโค้ดแล้ว — ความหมายเชิงผลิตภัณฑ์ยังไม่ได้ไล่]

### 2.6 จอ native ที่เสนอ

| # | จอ | การกระทำ | ขนาด | ตรงกับแผนสมาชิก |
|---|---|---|---|---|
| PT1 | แผ่น "ให้/หักแต้ม" (เปิดจากการ์ดสมาชิกพร้อม id) | P3 P4 P5 | S | N07 |
| PT2 | สมุดแต้มทั้งร้าน + ใกล้หมดอายุ | P6 · +op `points.expiring` | S | N13 (ต้องเพิ่ม op สมุดแต้มทั้งร้าน) |
| PT3 | ตั้งค่าแต้ม + กฎ | P0 P1 P2 · +op กฎ 3 ตัว | L (ถ้าเอาแค่ 2 ช่องของจอเดิม = S) | N14 |

---

## 3. ระบบรางวัล (REWARD)

### 3.1 ผังหน้า [อ่านโค้ดแล้ว]

| เส้นทาง | ไฟล์ | ด่านของหน้า |
|---|---|---|
| `/app/sys/{id}` (hub) | `sys/[id]/page.tsx:109` → `reward/ui.tsx:172 RewardHub` | `requireTenant()` |
| `/app/sys/{id}/reward/rewards` | `reward/rewards/page.tsx` → `reward/ui.tsx:46` | `requireTenant()` + `type === "REWARD"` |
| `/app/sys/{id}/reward/redeem` | `reward/redeem/page.tsx` → `reward/ui.tsx:84` + `reward/forms.tsx:10` | เหมือนกัน — รายชื่อสมาชิกพร้อมเบอร์เต็ม |
| `/app/sys/{id}/reward/history` | `reward/history/page.tsx` → `reward/ui.tsx:120` | เหมือนกัน — ชื่อลูกค้า + **โค้ดรับของ** แสดงกับทุกคนในร้าน |

แท็บ: `rewardTabs` (`reward/ui.tsx:35`) = `childrenFor("REWARD")` (`layout.tsx:322`) · หน้าฝั่งลูกค้าของระบบรางวัลเอง: ไม่มี

### 3.2 การกระทำบนจอ

| # | หน้า | ป้าย/ปุ่ม | ฟังก์ชัน | เปลี่ยนข้อมูล | เงิน/แต้ม/ข้อมูลบุคคล |
|---|---|---|---|---|---|
| R0 | hub | การ์ด จำนวนรางวัล · จำนวนรายการแลก | `reward/ui.tsx:173-176` | อ่าน | — |
| R1 | `reward/rewards` | ดูรายการรางวัล (เฉพาะที่เปิดอยู่ · ชื่อ · แต้ม · สต็อก) | `reward/service.ts:17 listRewards` | อ่าน | แต้ม |
| R2 | `reward/rewards` | "+ เพิ่ม" (ชื่อ · แต้ม — ฟอร์มไม่มีช่องสต็อก แม้ action อ่าน `stock`) | `actions/systems.ts:162 addRewardAction` (สิทธิ์ `systems.reward.create`) | เขียน | แต้ม |
| R3 | `reward/rewards` | "ลบ" → "ยืนยันลบ" | `actions/systems.ts:180 removeRewardAction` (สิทธิ์ `systems.reward.delete`) — จริง ๆ คือ `active: false` (`reward/service.ts:42`) | เขียน | — |
| R4 | `reward/redeem` | เลือกรางวัล + เลือกสมาชิก | `reward/service.ts:133 listRewardCustomers` | อ่าน | ข้อมูลบุคคล |
| R5 | `reward/redeem` | "แลกรางวัล" → แสดงโค้ดรับของ 6 ตัว | `actions/systems.ts:207 redeemRewardAction` (สิทธิ์ `reward.redemption.create`) → `reward/service.ts:47 redeem` (v1) | เขียน | แต้ม (หัก) · สต็อก |
| R6 | `reward/history` | ดูประวัติการแลก 30 รายการล่าสุด | `reward/service.ts:160 listRedemptions` | อ่าน | ข้อมูลบุคคล · โค้ดรับของ |
| R7 | `reward/history` | "รับแล้ว" | `actions/systems.ts:315 fulfillRedemptionAction` (สิทธิ์ `reward.redemption.fulfill`) | เขียน | สต็อก |
| R8 | `reward/history` | "ยกเลิก+คืนแต้ม" → "ยืนยันยกเลิก + คืนแต้ม" | `actions/systems.ts:327 cancelRedemptionAction` (สิทธิ์ `reward.redemption.cancel`) | เขียน | แต้ม (คืน) · สต็อก |

### 3.3 REST

REST ของระบบเอง: **ไม่มี** · op ของสมาชิก v2 (`member/api/ops/rewards.ts`, 9 op):

| การกระทำ | op | ครอบคลุม |
|---|---|---|
| R0 R1 R4 | `rewards.list` GET `/rewards` | ได้ |
| R2 | `rewards.create` POST `/rewards` | ได้ (เกินจอ: ชนิด · สต็อก · สแตมป์ · ระดับ · ช่วงเวลา · สาขา ฯลฯ) |
| R3 | `rewards.toggle` POST `/rewards/{id}/toggle` | ได้ (ผลเท่ากัน = ปิดการแสดง) |
| R5 | `rewards.redeem` POST `/members/{id}/rewards/redeem` | ได้ — เดิน `redeemV2` (ตัดล็อต FIFO · QR · วันหมดอายุรับของ) |
| R6 | `rewards.redemptions.list` GET `/rewards/redemptions` | ได้ |
| R7 | `rewards.fulfil` POST `/rewards/redemptions/{id}/fulfil` | ได้ |
| R8 | `rewards.cancel` POST `/rewards/redemptions/{id}/cancel` | ได้ |
| (เกินจอ) | `rewards.update` · `rewards.redemptions.lookup` | — |

### 3.4 AI / MCP

| tool | ชนิด | ที่มา | คีย์ API ผ่าน MCP | คนในแอป / OAuth |
|---|---|---|---|---|
| `reward_list_redemptions` | อ่าน | `ai/tools.ts:398` (รุ่นแรก) | ไม่ได้ | ได้ |
| `reward_redeem` | เขียน (ข้อเสนอ) | `ai/tools.ts:589` → `proposals.ts:1480` → `redeem` **v1** | ไม่ได้ | ได้ |
| `member_rewards_list` · `member_reward_lookup` | อ่าน | ทะเบียน op | คีย์ระบบสมาชิก | ได้ |
| `member_reward_create` · `member_reward_update` · `member_reward_toggle` · `member_rewards_redeem` · `member_reward_fulfil` · `member_reward_cancel` | เขียน (ข้อเสนอ) 6 ตัว | ทะเบียน op | คีย์ระบบสมาชิก (คีย์ชุดอ่านอย่างเดียวถูกกัน `member_rewards_redeem`, `member/api/tools.ts:355`) | ได้ |

รวม 10 ตัว · ช่องโหว่: **ดูประวัติการแลก (R6)** — op `rewards.redemptions.list` ไม่ประกาศ `tool` ⇒ คีย์ API เห็นผ่าน MCP ไม่ได้ (มีแค่ค้นทีละโค้ดด้วย `member_reward_lookup`) · คนในแอป/OAuth ใช้ตัวรุ่นแรกได้

### 3.5 มือถือวันนี้

ไม่มีจอ native · ไม่มี `/api/mobile/*` · ไอคอน `REWARD` เปิด WebView · โมดูล `reward` ของเลขามีระดับ ปิด/ใช้ (`LevelGrid.tsx:33`)

### 3.6 จอ native ที่เสนอ

| # | จอ | การกระทำ | ขนาด | ตรงกับแผนสมาชิก |
|---|---|---|---|---|
| RW1 | ของรางวัล (รายการ + ฟอร์มเพิ่ม/แก้ + สวิตช์แสดง) | R0 R1 R2 R3 · +op `rewards.update` | M | N17 |
| RW2 | แลกให้สมาชิก + รับของด้วยการสแกน/พิมพ์โค้ด | R4 R5 R7 R8 · +op `rewards.redemptions.lookup` | S | N18 |
| RW3 | ประวัติการแลก | R6 (+ R7 R8 จากแถว) | S | N19 |

---

## 4. กลไก AI/MCP ที่ใช้ร่วมกันทั้งสามระบบ [อ่านโค้ดแล้ว — ระดับด่านในโค้ด ไม่ได้ยิงจริง]

- ปลายทางเดียว `POST /api/v1/mcp` มี 2 ทางเข้า: **คีย์ API** (`mcp/tools.ts:138 surfaceVerdict` → `gatewayVerdict`) และ **คนที่เชื่อมด้วย OAuth** (`mcp/tools.ts:189 personSurfaceVerdict` = ชุดเครื่องมือเดียวกับแผงผู้ช่วยในแอป ตัดตัวที่เขียนทันทีออก)
- tool รุ่นแรก 5 ตัวของสามระบบนี้ (`coupon_create` · `point_adjust` · `customer_points` · `reward_redeem` · `reward_list_redemptions`) อยู่ใน `LEGACY_MEMBER_TOOLS` ⇒ **คีย์ API ทุกใบถูกปฏิเสธ** (`member/api/tools.ts:334-353`) · ทาง OAuth ยังได้ เพราะด่านนั้นใช้กับคีย์เท่านั้น [อนุมานจากลำดับด่าน — ไม่ได้ทดสอบ]
- tool `member_*` ต้องใช้คีย์ของระบบสมาชิก · คีย์กลางได้ `key_not_general`
- สกิล `coupons` (4 ตัว) เป็นชุดเดียวที่คีย์กลางเห็น และเป็นชุดเดียวที่ทำงานได้เมื่อร้านไม่มีระบบสมาชิก
- เขียนทุกตัว = ข้อเสนอ รอคนกดยืนยันในแอป (`/api/mobile/proposals/confirm`) — ไม่มี tool เขียนทันที
- ไม่มีสะพานทั่วไปเรียก op ใดก็ได้ ⇒ op ที่ไม่ประกาศ `tool` (เช่น `coupons.create` · `coupons.list` · `points.adjust` · `rewards.redemptions.list`) คีย์ API ทำผ่าน MCP ไม่ได้ ต้องยิง REST เอง

---

## 5. ความสัมพันธ์กับสมาชิก v2

### 5.1 ตารางเดียวกันหรือไม่ — **เดียวกัน** [อ่านโค้ดแล้ว]

| เรื่อง | ตาราง | ผูกกับ | จอรุ่นแรกเข้าทาง | สมาชิก v2 (เว็บ + REST) เข้าทาง |
|---|---|---|---|---|
| ตั้งค่าแต้ม | `PointSettings` | `tenantId` (ทั้งร้าน แถวเดียว) | `setPointSettings(tenantId)` | `setPointSettings({tenantId})` — **ฟังก์ชันเดียวกัน** (`point/service.ts:286`) |
| สมุด/ยอดแต้ม | `PointLedger` `PointBalance` `PointLot` | `systemId` ของระบบ POINT | `adjustPoints` v1 | `adjustWithApproval` v2 (`point/adjust.ts`) — ตารางเดียวกัน คนละทางเดิน |
| กฎแต้ม | `PointRule` | ระบบ POINT | ไม่มีจอ | `upsertRule` ฯลฯ |
| ของรางวัล | `Reward` | ระบบ REWARD | `createReward` / `removeReward` v1 | `createRewardV2` / `toggleReward` (`reward/v2.ts`) |
| การแลก | `RewardRedemption` | ระบบ REWARD | `redeem` / `fulfillRedemption` / `cancelRedemption` v1 | `redeemV2` / `fulfilV2` / `cancelV2` |
| คูปอง | `Coupon` `CouponRedemption` | ระบบ COUPON | `createCoupon` / `toggleCoupon` | `createCoupon` / `setCouponActive` — **บริการเดียว ไม่มี v1/v2** |

ตัวเชื่อม: ตาราง `AppSystemUnit` (`@@unique([tenantId, unitId, type])` — 1 สาขามีได้ 1 ระบบต่อชนิด) · สมาชิก v2 หา "ระบบแต้ม/รางวัล/คูปองของสาขาเดียวกัน" ด้วย `resolveLoyaltySystems` (`member/api/loyalty.ts:26`), `resolvePointSystemIds` (`point/service.ts:454`), `resolveRewardCtx` (`reward/v2.ts:833`)
คอมเมนต์ในโค้ดยืนยันเจตนา: "op ของ REST อยู่ที่ระบบสมาชิก แต่ของจริงอยู่คนละระบบ … แต้ม สแตมป์ รางวัล คูปอง และบัตรกำนัลอยู่คนละระบบ (POINT · REWARD · COUPON · POS) ที่ผูกกันผ่านสาขา" (`loyalty.ts:1-5`) · "หน้า /member/points/* ทุกหน้ารู้จักระบบสมาชิก ไม่ใช่ระบบแต้ม (คนละ AppSystem)" (`point/service.ts:450-451`)

ส่วนที่อยู่ "ในระบบสมาชิก" จริง ๆ (ไม่เกี่ยวกับสามระบบนี้): สแตมป์ · voucher · gift card (`loyalty.ts:111-128` ใช้ `systemId` ของ MEMBER) — โฟลเดอร์ `src/lib/modules/{stamp,voucher,giftcard}` ไม่มีจอใต้ `coupon/` `point/` `reward/` ป้าย "คูปอง & Voucher" ใน `systems.ts:36` จึงเกินจริง: voucher ไม่ได้อยู่ในระบบคูปอง

### 5.2 ร้านมีทั้งคู่ได้ไหม · ตัวไหนแทนตัวไหน

- **มีทั้งคู่ได้ และต้องมีทั้งคู่** ถ้าจะใช้แต้ม/รางวัล/คูปองในสมาชิก v2 — ระบบสมาชิกไม่เปิดระบบ POINT/REWARD/COUPON ให้เอง: `ensureUnitSystems` (`system/service.ts:22`) ที่ออกแบบให้ provision MEMBER+POINT+POS+REWARD **ไม่มีผู้เรียกใน `src/` และ `apps/`** (`grep` พบแค่ตัวประกาศ) ร้านต้องเปิดเองจากรายการระบบ (`actions/systems.ts:96`, `mobile/system-catalog.ts:85`, `mobile/tenants.ts:92`) [อ่านโค้ดแล้ว]
- **ไม่มีตัวไหนถูกออกแบบให้แทนอีกตัวในระดับข้อมูล** — ที่ถูกแทนคือ "จอ + ทางเดิน v1" ของแต้มและรางวัล: พิมพ์เขียว `06-member-v2.md:36-48` เรียกของเดิมว่า v1 และ v2 ต่อยอดบนตารางเดิม · `reward/index.ts:4-6` เขียนไว้ว่า v1 "ยังใช้งานอยู่จริง" และห้ามย้ายในใบงานนั้น ⇒ ยังไม่มีการตัดสินเลิก v1 [อ่านโค้ดแล้ว]
- **คูปองกลับด้าน**: สมาชิก v2 ยังไม่มีหน้าคูปองบนเว็บ (`member/promotions/page.tsx:55-59` `href: null`, รอ WO M3.2) ⇒ หน้า `coupon/list` รุ่นแรกเป็นจอเว็บ **ตัวเดียว** ของคูปองวันนี้
- การพึ่งพา: POINT และ REWARD ใช้ไม่ได้ถ้าไม่มีระบบ MEMBER ผูกสาขาเดียวกัน (รายชื่อสมาชิกว่าง) · REWARD ยังต้องมี POINT ผูกสาขาเดียวกัน (`reward/service.ts:99`, ข้อความบนจอ `reward/ui.tsx:109`) · **COUPON เป็นระบบเดียวที่ยืนเองได้** (โค้ดสาธารณะ ใช้ที่ POS/เว็บจองโรงแรมโดยไม่ต้องมีสมาชิก)
- พิมพ์เขียว `07-reward.md` `08-coupon.md` `09-point.md` บรรยายแบบที่ **ไม่ตรงกับโค้ดจริง** (เช่น `CouponCampaign`/`CouponCode`, เส้นทาง `/api/rewards/*`, `/app/point/rules`) — ไม่พบตาราง/เส้นทางเหล่านั้น ให้ยึดโค้ด

### 5.3 ฟีเจอร์ที่ซ้ำกัน และความต่างที่เป็นความเสี่ยง

| จอรุ่นแรก | จอสมาชิก v2 ที่ทำเรื่องเดียวกัน | ความต่างของทางเดิน |
|---|---|---|
| `point/settings` (2 ช่อง) | `/member/points/settings` (15 ช่อง + กฎ) | แถวเดียวกัน · สิทธิ์ต่างกัน: `point.settings.update` กับ `member.settings.manage` |
| `point/adjust` | `/member/points/adjust` | **v1 ไม่แตะล็อต** (`point/adjust.ts:4` บันทึกเป็นหนี้: "`adjustPoints` v1 ยังไม่แตะล็อต") ⇒ ยอดคงเหลือกับผลรวมล็อตไม่เท่ากัน · v1 ไม่ผ่านเพดานอนุมัติ `adjustApprovalOver` · สิทธิ์ `point.adjust.create` กับ `member.point.adjust` |
| `point/ledger` (30 แถว) | `/member/points` (กรองได้ + KPI) + `/member/points/expiring` | อ่านอย่างเดียว |
| `reward/rewards` | `/member/rewards` + `/rewards/new` + `/rewards/[id]` | v1 สร้างได้แค่ ชื่อ+แต้ม · สิทธิ์ `systems.reward.*` กับ `member.loyalty.manage` |
| `reward/redeem` | REST `rewards.redeem` (เว็บ v2 ไม่มีปุ่มแลกให้สมาชิก — เป็น "+op" ใน N18) | **v1 ตรวจแค่ เปิดอยู่ + สต็อก** (`reward/service.ts:57-61`) ไม่ตรวจ ระดับสมาชิก · โควตาต่อเดือน · ช่วงเวลา · สาขา · ราคาเป็นสแตมป์ ที่ v2 ตั้งไว้ในแถวเดียวกัน · หักแต้มด้วย `point.burn` ที่ไม่ตัดล็อต · ไม่สร้าง `qrCode`/`expiresAt` |
| `reward/history` (รับแล้ว · ยกเลิก) | `/member/rewards/fulfil` + `/rewards/redemptions` | v1 ไม่บันทึกผู้ส่งมอบ/สาขา/เหตุผลยกเลิก |
| `coupon/list` | — (v2 ยังไม่มีหน้า) | บริการเดียวกัน ไม่มีความต่าง |
| AI `point_adjust` · `reward_redeem` (รุ่นแรก) | `member_points_credit` · `member_rewards_redeem` | รุ่นแรกเดิน v1 เหมือนจอรุ่นแรก และเลือก "ระบบตัวแรกของร้าน" (`proposals.ts:1482,1524`) ไม่ได้เลือกตามสาขา |

ผลต่อแผน native: ถ้าพอร์ตจอรุ่นแรกตรง ๆ จะพา v1 ไปอยู่บนมือถือด้วย และเพิ่มจุดที่ทำให้ยอดแต้มกับล็อตเพี้ยน [ความเพี้ยนของข้อมูลจริงในฐาน = อนุมานจากโค้ด ไม่ได้ตรวจฐานข้อมูล]

---

## 6. คำแนะนำ: ทำเป็นมุมมองบนจอ native ของสมาชิก v2 — ไม่ทำเป็น 3 ระบบแยก

เหตุผล
1. **ข้อมูลชุดเดียวกันอยู่แล้ว** — จอแยกจะเป็นจอที่สองของแถวเดียวกัน ไม่ได้เพิ่มความสามารถ
2. **REST และ AI tool มีอยู่ฝั่งสมาชิก v2 เท่านั้น** (30 op) — เป้า "ทุกปุ่มมี REST + MCP" ถึงได้ทันทีโดยไม่เขียน op ใหม่เกือบเลย ถ้าทำแยกต้องสร้างทะเบียน op ใหม่ 3 ชุดที่ทำเรื่องเดิม
3. **จอรุ่นแรกเดินทาง v1** ที่ข้ามล็อต/เพดาน/เงื่อนไข — ไม่ควรขยายไปอีกแพลตฟอร์ม
4. **POINT และ REWARD ใช้ไม่ได้โดยไม่มีสมาชิก** อยู่แล้ว ⇒ ไม่มีผู้ใช้กลุ่ม "เปิดแต้มแต่ไม่เปิดสมาชิก" ให้ต้องรองรับ
5. แผนสมาชิกมีจอรองรับครบแล้ว: N07 (ให้/หักแต้ม) · N13 (สมุดแต้ม) · N14 (ตั้งค่าแต้ม) · N17–N19 (รางวัล) · N23 (คูปอง)

รูปแบบที่เสนอ: ไอคอน POINT / REWARD / COUPON บนแถบระบบเปิด **จอ native ชุดเดียวกับของสมาชิก** โดยเข้าที่แท็บของเรื่องนั้น (ทางลัด ไม่ใช่ระบบ) · ฝั่งเซิร์ฟเวอร์ต้องมีตัวแปลง "id ของระบบ POINT/REWARD/COUPON → ระบบสมาชิกที่ผูกสาขาเดียวกัน" (วันนี้มีแต่ทิศกลับ)

**ข้อยกเว้นเดียว — คูปองของร้านที่ไม่มีระบบสมาชิก**: จอ CP1–CP4 ต้องทำงานได้ด้วย `systemId` ของระบบ COUPON โดยตรง ซึ่งวันนี้ไม่มี REST รองรับ ต้องเลือกหนึ่งใน
- (ก) เพิ่มทะเบียน op เล็กของคูปอง 5–7 ตัว (`/api/v1/coupon`) ที่เรียกบริการเดิม แล้วให้ op `coupons.*` ของสมาชิกชี้มาที่ตัวเดียวกัน หรือ
- (ข) ประกาศว่าคูปองบนมือถือต้องเปิดระบบสมาชิกก่อน (ง่ายกว่า แต่ร้านที่ใช้แต่คูปองกับ POS/โรงแรมจะไม่มีจอ native)

### สิ่งที่ซ้ำ ถ้าเลือกแต่ละทาง

| | ทำแยก 3 ระบบ | ทำเป็นมุมมองบนสมาชิก v2 (แนะนำ) |
|---|---|---|
| จอ | ซ้ำ 10 จอ (CP1–4 · PT1–3 · RW1–3) กับ N07 N13 N14 N17 N18 N19 N23 | ไม่ซ้ำ — ใช้ 7 จอของสมาชิก |
| REST | ต้องเขียน op ใหม่ ~19 ตัว (ครอบ 22 การกระทำ) ซ้ำกับ 30 op ที่มี | ใช้ 30 op เดิม · เพิ่ม 1 op (สมุดแต้มทั้งร้าน) + กรณีคูปองไม่มีสมาชิก |
| AI tool | ชุดที่สามของเรื่องเดียวกัน (มีรุ่นแรก 5 + `member_*` อยู่แล้ว) | ไม่เพิ่มชุด · ควรประกาศ `tool` ให้ `coupons.create` `coupons.list` `rewards.redemptions.list` และตัดสินเรื่องหักแต้ม |
| สิทธิ์ | คง 2 ชุด (`point.*` `reward.*` `coupon.*` `systems.reward.*` กับ `member.*`) บนข้อมูลเดียว | ใช้ `member.*` ชุดเดียวบนมือถือ — **ต้องตัดสิน**ว่าพนักงานที่ได้แค่ `point.adjust.create` (ไม่มี `member.point.adjust`) จะเสียความสามารถหรือจับคู่สิทธิ์ให้ |
| ทางเดิน v1 | ถูกพาไปมือถือ | ไม่ถูกพาไป · จอเว็บรุ่นแรกยังอยู่จนกว่าจะตัดสินเลิก |
| สิ่งที่ยังซ้ำอยู่ดี | — | จอเว็บรุ่นแรก 7 หน้า + tool รุ่นแรก 5 ตัว ยังเขียนข้อมูลชุดเดียวกันด้วย v1 จนกว่าจะปิดหรือสลับไปเรียก v2 |

งานเซิร์ฟเวอร์ที่ต้องมีก่อนจอ (เรียงตามความสำคัญ)
1. ตัดสินชะตา v1: ให้ `adjustPointsAction` / `redeemRewardAction` / tool รุ่นแรก 2 ตัว เรียกทาง v2 หรือปิดจอรุ่นแรกของแต้มและรางวัล
2. op สมุดแต้มทั้งร้าน (P6) + `tool`
3. `tool` ของ `coupons.create` · `coupons.list` · `coupons.validate` · `rewards.redemptions.list` สำหรับคีย์ระบบสมาชิก (วันนี้ได้เฉพาะสกิล `coupons` ของคีย์กลาง หรือ tool รุ่นแรกในแอป)
4. ตัดสินทางหักแต้มผ่าน AI ภายนอก (`points.adjust` เป็น `danger` ไม่มี tool)
5. ทางของคูปองเมื่อไม่มีระบบสมาชิก (ก หรือ ข)
6. ตัวแปลง id ระบบ POINT/REWARD/COUPON → ระบบสมาชิก สำหรับทางลัดจากแถบระบบ

---

## 7. ช่องโหว่และความเสี่ยงที่เจอระหว่างสำรวจ

| # | เรื่อง | หลักฐาน | ระดับ |
|---|---|---|---|
| 1 | ปรับแต้ม v1 ไม่ต่อล็อต + ไม่ผ่านเพดานอนุมัติ ยังเรียกได้จากจอเว็บและ AI รุ่นแรก | `point/adjust.ts:4` · `actions/systems.ts:299` · `proposals.ts:1544` | อ่านโค้ดแล้ว |
| 2 | แลกรางวัล v1 ข้ามเงื่อนไขของ v2 และหักแต้มโดยไม่ตัดล็อต | `reward/service.ts:57-75` | อ่านโค้ดแล้ว |
| 3 | หน้ารุ่นแรกทุกหน้าไม่มีด่านสิทธิ์ระดับหน้า — ทุกคนในร้านเห็นชื่อ+เบอร์สมาชิก โค้ดรับของ และโค้ดคูปองเฉพาะคน | `page.tsx` ทั้ง 7 มีแค่ `requireTenant()` | อ่านโค้ดแล้ว |
| 4 | "ตั้งค่าแต้ม" ของระบบ POINT ตัวหนึ่ง มีผลทั้งร้าน (ร้านหลายสาขาหลายระบบแต้มใช้อัตราเดียว) | `PointSettings.tenantId @unique` | อ่านโค้ดแล้ว |
| 5 | สิทธิ์สองชุดบนข้อมูลเดียวกัน (`point.*`/`reward.*`/`coupon.*`/`systems.reward.*` กับ `member.*`) | `core/permissions` บรรทัด 467-493 · `member/access.ts` | อ่านโค้ดแล้ว |
| 6 | ร้านหลายสาขา: tool รุ่นแรกเลือกระบบตัวแรกของร้าน · REST สมาชิกเลือกตามสาขาแรกของระบบสมาชิก ⇒ อาจชี้คนละระบบ | `proposals.ts:1482,1524` กับ `loyalty.ts:27-31` | อนุมาน |
| 7 | คูปองของร้านที่ไม่มีระบบสมาชิก ไม่มี REST เลย | `loyalty.ts` · ไม่มี `/api/v1/coupon` | อ่านโค้ดแล้ว |
| 8 | พิมพ์เขียว 07/08/09 ไม่ตรงกับโค้ด | เทียบหัวข้อ §4–§6 ของแต่ละไฟล์กับ `prisma/schema` | อ่านโค้ดแล้ว (ระดับหัวข้อ) |

## 8. สิ่งที่ยังตัดสินไม่ได้ / ไม่ได้ตรวจ

1. ฐานข้อมูลจริงมียอดแต้มที่เพี้ยนจากล็อตเพราะทาง v1 แล้วหรือยัง และมีร้านกี่ร้านที่เปิด COUPON โดยไม่มี MEMBER — ไม่ได้แตะฐานข้อมูล
2. tool รุ่นแรก 5 ตัวเรียกได้จริงทาง OAuth หรือไม่ — สรุปจากลำดับด่านใน `mcp/tools.ts:189-208` ไม่ได้ยิงจริง
3. เจตนาของเจ้าของ: จะเลิกจอรุ่นแรกของแต้ม/รางวัลเมื่อไร — ในโค้ดมีแต่ "ยังใช้งานอยู่ ห้ามย้ายในใบนี้" ไม่มีแผนเลิก
4. ความหมายของระดับ `point: "O"` (มีแค่ระดับปิด) ใน `LevelGrid.tsx:32` ต่อการที่เลขาแตะแต้มได้
5. พฤติกรรม `cancelV2` กับรายการที่ส่งมอบแล้ว เทียบกับ v1 ที่ยกเลิกได้ทั้ง PENDING และ FULFILLED (`reward/service.ts:229-236`) — ไม่ได้เปิดอ่าน `v2.ts` ส่วนนั้น
6. หน้า `/m/[slug]/wallet` แสดงคูปอง/รางวัลรอรับครบแค่ไหน — ยึดตาม `INVENTORY-member.md` ข้อ 1.2 ไม่ได้อ่านซ้ำ
7. ไม่ได้รันอะไรเลย ⇒ ทุกข้อยืนยันจากเงื่อนไขในโค้ด ไม่ใช่พฤติกรรมตอนรัน
