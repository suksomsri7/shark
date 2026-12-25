# INVENTORY — ระบบหอพัก (DORM) สำหรับแผนทำจอ native

> สำรวจแบบอ่านอย่างเดียวจาก `/root/projects/shark-native-plan` (main ล่าสุด) · 23 ธ.ค. 2569
> ไม่ได้รัน build / typecheck / test — ทุกข้อมาจากการอ่านโค้ด เว้นแต่ระบุว่า "อนุมาน"
> ตัวย่อ path: **D/** = `src/app/app/u/[unitSlug]/dorm/` · **C/** = `src/components/dorm/` · **M/** = `src/lib/modules/dorm/` · **P/** = `src/lib/platform/`

## 0. สรุปตัวเลข (ข้อ 8)

| รายการ | จำนวน | วิธีนับ |
|---|---|---|
| หน้าเว็บฝั่งพนักงาน | **22** หน้า (+1 route ดาวน์โหลดแม่แบบ) | `find D/ -name page.tsx \| wc -l` = 22 · `route.ts` = 1 |
| หน้าฝั่งผู้เช่า (สาธารณะ ลิงก์เซ็น) | **6** หน้า (+1 route ไฟล์) | `find "src/app/(store)/d/[token]" "src/app/(store)/dp/[token]" -name page.tsx` = 6 |
| การกระทำฝั่งพนักงาน (แถว A### ในข้อ 2) | **113** | `grep -c '^| A[0-9]' ไฟล์นี้` |
| — ในนั้นที่แก้ข้อมูล | **77** | แถว A### ที่คอลัมน์ "แก้" = ✔ |
| การกระทำฝั่งผู้เช่า (แถว T##) | **8** | `grep -c '^| T[0-9]' ไฟล์นี้` |
| server action ที่ export ใต้ D/ | 71 (ในนั้น 6 ตัวเป็นตัวห่อฟอร์ม `*FormAction`) | `grep -rhE "^export async function \w+Action" D/ \| wc -l` |
| REST op ของหอ (`/api/v1`) | **0** | `/api/v1` มี 38 route.ts · ไม่มีตัวใดชื่อ/อ้าง dorm, rooms, lease, meter · ไม่มี `M/api/` |
| AI tool ของหอ | **0** (มี 1 ตัวของระบบบัญชีที่อ่านเงินประกันหอ: `account_dorm_deposit_check`) | grep `src/lib/ai/**` + ทะเบียน op ทุกโมดูล |
| การกระทำพนักงานที่ไม่มี REST op | **113 จาก 113 (100%)** | |
| การกระทำพนักงานที่ AI/MCP ทำไม่ได้วันนี้ | **113 จาก 113 (100%)** — มีทางอ้อมแบบ "อ่านบางส่วน" 3 จุด (ข้อ 4.3) | |
| สถานะเปิดให้บริการ | **ยังไม่เปิดให้ร้านสร้าง** — `DORM` อยู่ใน enum `UnitType` แต่ **ไม่มีใน `SYSTEM_DEFS`** (ไม่ใช่ทั้ง available และ coming_soon) | ดูข้อ 0.1 |

### 0.1 สถานะการเปิดให้บริการ (ยืนยันจากโค้ด)

- `prisma/schema/core.prisma:77` — `DORM // หอพัก/อพาร์ตเมนต์ (SVC R0.1)` อยู่ใน enum `UnitType`
- `src/lib/systems.ts:25-52` — `SYSTEM_DEFS` มี HOTEL (available), RENTAL (coming_soon) ฯลฯ แต่ **ไม่มีแถว DORM** → ไม่ขึ้นในหน้าต่าง "เพิ่มระบบ" ทั้งแบบเปิดและแบบ "เร็ว ๆ นี้"
- `src/lib/actions/systems.ts:53-56` — `createSystem` ปฏิเสธรหัสที่ `systemDef(code)` ไม่พบ ("ระบบนี้ยังไม่เปิดให้บริการ")
- `src/lib/mobile/system-catalog.ts:42-44` — แอปก็ใช้ `systemDef` ตัวเดียวกัน → `unknown`
- หน่วย DORM ที่มีอยู่จึงเกิดจากสคริปต์/ฐานข้อมูลโดยตรงเท่านั้น (เช่น `scripts/qc-svc-d.5.mts:450`) · ถ้ามีหน่วยอยู่แล้ว หน้า `src/app/app/u/[unitSlug]/page.tsx:44-53` แสดงทางเข้า 8 ลิงก์
- **อนุมาน:** เจ้าของยังไม่ได้สั่งเปิด (HOTEL/POS/HR มีคอมเมนต์ "23 ธ.ค. เจ้าของสั่ง: เปิดให้บริการ" แต่ DORM ไม่มี) · ledger `SVC-RESUME.md` ระบุ RUN SVC 42/53 ณ 31 ต.ค. — ไม่พบบันทึกปิด RUN ในไฟล์ที่อ่าน
- แอปมือถือ: "dorm" เป็นแค่ **ประเภทกิจการ** ตอนสร้างร้าน (`apps/mobile/app/(app)/business/new.tsx:33` ติ๊ก ACCOUNT/CHAT/KANBAN ให้) — ไม่ได้สร้างหน่วย DORM

### 0.2 ขอบเขตโมดูล

- `M/` 32 ไฟล์ `.ts` (22,000+ บรรทัดรวม rooms/rental) · facade `M/index.ts` (60 บรรทัด export) · UI ทั้งหมดอยู่ใน `C/` (28 ไฟล์ รวม `portal/` 3 ไฟล์) + `src/components/rooms/RoomBoard.tsx`
- แกนห้องร่วมกับโรงแรม: `src/lib/modules/rooms/` (`service.ts`, `occupancy.ts`) — ใช้ `roomBoard()` ทั้งสองระบบ
- `src/lib/modules/rental/` = ระบบ **เช่าสินทรัพย์ (รถ/อุปกรณ์ · UnitType RENTAL)** ไม่ใช่หอพัก — ไม่นับในเอกสารนี้ (มี AI tool `rental_active`, `rental_create_booking` ของตัวเอง)
- งานเบื้องหลังของหอ (ไม่มีปุ่ม): `P/minute-jobs.ts:665-700` — `dorm.billing` (ส่งบิลตามเวลา), `dorm.dunning` (เตือน/ทวง), `dorm.line`, `dorm.parcel`
- งานข้ามระบบ: คำขออนุมัติ (ยกเว้นค่าปรับ · หักประกันเกินวงเงิน · ข้ามคำเตือนกฎหมายสัญญา) ตัดสินในระบบอนุมัติ → `src/lib/approval-effects.ts:177` · รายงานเงินประกันฝั่งบัญชี `src/app/app/sys/[id]/account/reports/dorm-deposits/page.tsx`

---

## 1. ผังเมนู / หน้า

สิทธิ์จริงในระบบ = OWNER / MANAGER (ทุกข้อในหน่วยที่คุม) / STAFF + คีย์ `dorm.*` · ชุดติ๊กของ STAFF มี 3 แบบ (`M/access.ts:36-61`): **ผู้ดูแล** (CARETAKER) · **ช่าง** (TECH) · **บัญชี** (ACCOUNTANT)
ทุกหน้าเรียก `requireUnit` + ตรวจ `unit.type === "DORM"` · ไม่ผ่านสิทธิ์ = 404 · ผู้ดูแลที่ถูกจำกัดอาคารเห็นเฉพาะอาคารตัวเอง (`rooms.access.buildingAssignments`)

แถบแท็บ (`D/layout.tsx` + `C/dorm-home-shared.ts:10-74`): ผังห้อง · ผู้เช่า/สัญญา · จดมิเตอร์ · ตั้งค่า · บิล/รับเงิน · แจ้งซ่อม · ประกาศ · รายงาน
หน้าที่ **ไม่มีแท็บ** เข้าจากลิงก์หน้าแรกของหน่วยหรือปุ่มในหน้าอื่น: รอบบิล · ค้างชำระ · ย้ายออก · พัสดุ · นำเข้า

### 1.1 ฝั่งพนักงาน (22 หน้า)

| # | เส้นทาง (ต่อจาก `/app/u/<slug>`) | ใช้ทำอะไร | ด่านสิทธิ์ของหน้า | ใครเห็น (ชุดติ๊ก) |
|---|---|---|---|---|
| P01 | `/dorm` | ผังห้อง + KPI + ต้องทำวันนี้ + สรุปรอบบิล | `dorm.view` (`D/page.tsx:23`) · เงินเฉพาะผู้ถือคีย์เงิน | เจ้าของ ผู้ดูแล บัญชี |
| P02 | `/dorm/tenants` | รายชื่อสัญญา 5 แท็บ + แผงสัญญา | `dorm.lease.manage` หรือ `dorm.view` (`leaseAccess().view`) | เจ้าของ ผู้ดูแล บัญชี |
| P03 | `/dorm/tenants/new` | ทำสัญญาใหม่ 6 ขั้น (ฟอร์ม HTML ล้วน) | `dorm.lease.manage` | เจ้าของ ผู้ดูแล |
| P04 | `/dorm/tenants/[leaseId]/print` | หน้าพิมพ์สัญญา (ข้อความล็อกตอนทำสัญญา) | `leaseAccess().view` | เจ้าของ ผู้ดูแล บัญชี |
| P05 | `/dorm/tenants/[leaseId]/line` | ออกรหัส/QR ผูก LINE ผู้เช่า + ตั้งเมนู LINE | `dorm.lease.manage` (ตั้งเมนู = `dorm.settings.edit`) | เจ้าของ ผู้ดูแล |
| P06 | `/dorm/tenants/import` | นำเข้า Excel/CSV ทะเบียนหอ | `dorm.import` | เจ้าของ |
| — | `/dorm/tenants/import/template` (GET) | ดาวน์โหลดแม่แบบ CSV | `dorm.import` | เจ้าของ |
| P07 | `/dorm/meter` | จดมิเตอร์มือถือ + ตรวจค่าผิดปกติ | `dorm.meter.read` | เจ้าของ ผู้ดูแล ช่าง |
| P08 | `/dorm/billing` | รอบบิลเดือน: เตรียม ตรวจ ส่ง แก้หลังส่ง ใบกำกับ | `dorm.view` (ปุ่ม = `dorm.bill.run` / `dorm.bill.send` ตรวจใน facade) | เจ้าของ ผู้ดูแล บัญชี |
| P09 | `/dorm/billing/[billId]/print` | พิมพ์ใบแจ้งหนี้ A5 | `dorm.view` | เจ้าของ ผู้ดูแล บัญชี |
| P10 | `/dorm/billing/[billId]/tax-invoice` | พิมพ์ใบกำกับภาษีเต็มรูป A4 (`?copy=1`, `?doc=`) | `dorm.view` | เจ้าของ ผู้ดูแล บัญชี |
| P11 | `/dorm/payments` | รับเงิน: ตรวจสลิป เงินสด ยกเลิกใบเสร็จ สลิปจากแชท | `dorm.slip.review` หรือ `dorm.payment.manual` | เจ้าของ ผู้ดูแล บัญชี |
| P12 | `/dorm/overdue` | ค้างชำระ ทวง ค่าปรับ นัดจ่าย | `dorm.view` + คีย์เงิน | เจ้าของ ผู้ดูแล บัญชี |
| P13 | `/dorm/overdue/[leaseId]/notice` | พิมพ์หนังสือบอกเลิกสัญญา A4 | `dorm.view` + คีย์เงิน (+สิทธิ์สัญญาใน facade) | เจ้าของ ผู้ดูแล |
| P14 | `/dorm/moveout` | (ก) จอเริ่ม `?lease=`: แจ้งย้ายออก/ต่อสัญญา/ย้ายห้อง (ข) ตรวจห้อง-สรุปเงิน-คืนประกัน | `dorm.moveout.manage` · จอเริ่มเปิดได้ด้วย `dorm.lease.manage` | เจ้าของ ผู้ดูแล |
| P15 | `/dorm/parcels` | พัสดุ: รับเข้า ส่งมอบ ตีกลับ | `dorm.parcel.manage` | เจ้าของ ผู้ดูแล |
| P16 | `/dorm/repairs` | รายการแจ้งซ่อม | `dorm.repair.manage` | เจ้าของ ผู้ดูแล ช่าง |
| P17 | `/dorm/repairs/[repairId]` | มือถือช่าง: งานซ่อม 1 งาน ปิดงาน | `dorm.repair.manage` | เจ้าของ ผู้ดูแล ช่าง |
| P18 | `/dorm/announce` | ประกาศถึงผู้เช่า | `dorm.announce` | เจ้าของ ผู้ดูแล |
| P19 | `/dorm/reports` | รายงานหอ (เข้าพัก ลูกหนี้ รายได้) | `dorm.view` + คีย์เงิน | เจ้าของ ผู้ดูแล บัญชี |
| P20 | `/dorm/settings` | นโยบาย ข้อความ สิทธิ์ (9 การ์ด) | โหลดฟอร์มค่าตั้ง (แก้ = `dorm.settings.edit`) | เจ้าของ (คนอื่นดูอย่างเดียว) |
| P21 | `/dorm/settings/utility` | ค่าน้ำไฟ กฎหมาย VAT | `dorm.view` (ใส่บิล = `dorm.bill.run` · โหมดกฎหมาย = เจ้าของ) | เจ้าของ ผู้ดูแล บัญชี |
| P22 | `/dorm/settings/rooms` | อาคาร ชั้น ห้อง ประเภทห้อง ค่าเช่า | ดู `dorm.view` · แก้ `dorm.settings.edit` | เจ้าของ (คนอื่นดูอย่างเดียว) |

### 1.2 ฝั่งผู้เช่า (สาธารณะ ไม่มี session · ลิงก์เซ็นใน LINE/SMS)

| # | เส้นทาง | ใช้ทำอะไร | ไฟล์ |
|---|---|---|---|
| TP1 | `/d/<token>[?bill=]` | พอร์ทัลผู้เช่า: บิล + QR พร้อมเพย์ + แนบสลิป | `src/app/(store)/d/[token]/page.tsx` · `C/portal/DormPortal.tsx` |
| TP2 | `/d/<token>/lease` | อ่านสัญญา + รูปห้อง/เอกสาร (ไม่มีบัตร/ลายเซ็น) | `.../lease/page.tsx` + `GET /d/<token>/f/<fileId>` |
| TP3 | `/d/<token>/receipt?bill=` | หลักฐานรับชำระ (พิมพ์ A5) | `.../receipt/page.tsx` |
| TP4 | `/d/<token>/news[?a=]` | อ่านประกาศ | `.../news/page.tsx` · `C/portal/DormPortalNews.tsx` |
| TP5 | `/d/<token>/repair[?r=]` | แจ้งซ่อม + ให้คะแนนงานซ่อม | `.../repair/page.tsx` · `C/portal/DormPortalRepair.tsx` |
| TP6 | `/dp/<token>` | QR รับพัสดุ (อ่านอย่างเดียว ใช้ครั้งเดียว) | `src/app/(store)/dp/[token]/page.tsx` · `C/DormParcelPickup.tsx` |

ช่องทาง LINE ของผู้เช่า (ไม่ใช่หน้าเว็บ): ผูกห้องด้วยรหัสในแชท · rich menu 6 ช่อง (บิลของฉัน/แจ้งซ่อม/ประกาศ/สัญญา/พัสดุ/ติดต่อหอ) · postback `dorm.*` (`P/postback-routes.ts:44`) · ส่งรูปสลิปในแชท (`src/app/api/chat/webhook/[connectionId]/route.ts` → `P/dorm-pay.ts`) — ฝั่งผู้เช่าทั้งหมด **ควรคงเป็นเว็บ/LINE** ไม่อยู่ในขอบเขต native ของพนักงาน

---

## 2. การกระทำทุกตัว ต่อหน้า (+ คอลัมน์ REST และ AI/MCP = ตารางครอบคลุมของข้อ 3 และ 4)

คอลัมน์ "อ่อนไหว": **ง** = เงิน · **ส** = สิทธิ์/การเข้าถึง · **บ** = ข้อมูลส่วนบุคคล · **ก** = เอกสารทางกฎหมาย (สัญญา ใบเสร็จ ใบกำกับ หนังสือ)
คอลัมน์ REST / AI: "ไม่มี" = ไม่มี op / ไม่มี tool ใด ๆ วันนี้

### 2.1 ฝั่งพนักงาน

| ID | หน้า | ป้ายใน UI | เรียกอะไร (file:line) | แก้ | อ่อนไหว | REST | AI/MCP |
|---|---|---|---|---|---|---|---|
| A001 | P01 | สลับมุมมอง "ตามชั้น / รายการ" | สถานะในจอ `src/components/rooms/RoomBoard.tsx:207` (ข้อมูล `roomBoard` + `dormHomeModel` `D/page.tsx:30-31`) | – | บ | ไม่มี | ไม่มี |
| A002 | P01 | ค้นห้อง / ชื่อ | กรองในจอ `RoomBoard.tsx:219` | – | บ | ไม่มี | ไม่มี |
| A003 | P01 | กรองตามสถานะห้อง | `RoomBoard.tsx:227` | – | – | ไม่มี | ไม่มี |
| A004 | P01 | กรองตามการเงิน (ค้าง/สลิปรอตรวจ/ยังไม่จ่าย/จ่ายแล้ว) | `RoomBoard.tsx:241` | – | ง | ไม่มี | ไม่มี |
| A005 | P01 | ปุ่ม "รอบบิล" / "นำเข้า" / "ประกาศ" (ลิงก์) | `C/DormHome.tsx:76,81,87` | – | – | ไม่มี | ไม่มี |
| A006 | P01 | รายการ "ต้องทำวันนี้" 7 ชนิด (ดูยอดค้าง/ตรวจสลิป/ดูห้องปิดซ่อม/ทำสัญญา/ดูสัญญา/คืนเงินประกัน) | ลิงก์ `C/DormHome.tsx:171` (สร้างใน `M/home.ts:297`) | – | ง | ไม่มี | อ่านบางส่วน (ปฏิทิน — ข้อ 4.3) |
| A007 | P02 | ค้นชื่อ / ห้อง / เบอร์ | ฟอร์ม GET `C/TenantsScreen.tsx:71` → `listLeases` `D/tenants/page.tsx:43` | – | บ | ไม่มี | ไม่มี |
| A008 | P02 | แท็บ ผู้เช่าปัจจุบัน / จอง-รอเข้า / สัญญาใกล้หมด / แจ้งย้ายออก / ย้ายออกแล้ว | ลิงก์ `C/TenantsScreen.tsx:93-100` | – | – | ไม่มี | ไม่มี |
| A009 | P02 | แตะแถว → แผงสัญญา (ค่าเช่า ประกัน เอกสาร) | `getLease` `D/tenants/page.tsx:48` | – | ง บ ก | ไม่มี | ไม่มี |
| A010 | P02 | "ทำสัญญาใหม่" / "นำเข้า" (ลิงก์) | `C/TenantsScreen.tsx:83,87` | – | – | ไม่มี | ไม่มี |
| A011 | P02,P03 | "เปิดสัญญาสำหรับพิมพ์" | ลิงก์ → P04 `C/TenantsScreen.tsx:244` | – | ก | ไม่มี | ไม่มี |
| A012 | P02 | "ต่อสัญญา" / "ย้ายห้อง" / "แจ้งย้ายออก·ดูการย้ายออก" (ลิงก์ไป P14) | `C/TenantsScreen.tsx:261-268` | – | – | ไม่มี | ไม่มี |
| A013 | P03 | "ค้นหา" ผู้เช่าเดิมด้วยเบอร์/เลขบัตร | `findTenantCandidatesAction` `D/tenants/actions.ts:250` | – | บ | ไม่มี | ไม่มี |
| A014 | P03 | เลือก "ผู้เช่าใหม่ / ผู้เช่าเดิม" (radio) | `C/TenantSearch.tsx:38-42` (ค่าในฟอร์ม) | – | บ | ไม่มี | ไม่มี |
| A015 | P03 | "ทำสัญญาร่าง (กันห้อง)" | `createLeaseFormAction` `D/tenants/actions.ts:223` → `createLeaseAction` `:102` → `createLease` | ✔ | ง บ ก | ไม่มี | ไม่มี |
| A016 | P03 | "รับเงินจอง ฿…" (โอน/พร้อมเพย์/เงินสด) | `receiveBookingFeeFormAction` `:227` → `:140` | ✔ | ง ก | ไม่มี | ไม่มี |
| A017 | P03 | "แนบไฟล์" (รูปห้องวันเข้า / สำเนาบัตร / เอกสารอื่น) | `addLeaseFilesFormAction` `:231` → `:150` | ✔ | บ ก | ไม่มี | ไม่มี |
| A018 | P03 | "บันทึกการลงชื่อ" (สแกนสัญญา หรือ รูปลายเซ็น) | `signLeaseFormAction` `:235` → `:164` | ✔ | บ ก | ไม่มี | ไม่มี |
| A019 | P03 | "ยืนยันเข้าอยู่ · รับประกันอีก ฿…" | `moveInFormAction` `:239` → `:177` | ✔ | ง ก | ไม่มี | ไม่มี |
| A020 | P03 | "ยกเลิกสัญญา" (ต้องมีเหตุผล) | `cancelLeaseFormAction` `:243` → `:189` | ✔ | ง ก | ไม่มี | ไม่มี |
| A021 | P04 | พิมพ์สัญญา / บันทึก PDF (คำสั่งพิมพ์ของเบราว์เซอร์) | `leaseContract` `D/tenants/[leaseId]/print/page.tsx:18` | – | บ ก | ไม่มี | ไม่มี |
| A022 | P05 | "ออกรหัสผูกห้อง" / "ออกรหัสใหม่" | `issueDormLinkCodeAction` `D/tenants/[leaseId]/line/actions.ts:16` | ✔ | ส บ | ไม่มี | ไม่มี |
| A023 | P05 | พิมพ์ QR ผูกห้อง | `window.print()` `C/DormLineCard.tsx:43` | – | ส | ไม่มี | ไม่มี |
| A024 | P05 | ตั้งเมนูล่าง LINE ของหอ | `syncDormRichMenuAction` `D/tenants/[leaseId]/line/actions.ts:23` | ✔ | ส | ไม่มี | ไม่มี |
| A025 | P06 | "ดาวน์โหลดแม่แบบ" | `GET D/tenants/import/template/route.ts:8` | – | – | ไม่มี | ไม่มี |
| A026 | P06 | อัปโหลดไฟล์ .xlsx/.csv (ระบบเดาคอลัมน์ + ตรวจให้) | `uploadImportAction` `D/tenants/import/actions.ts:55` → `guessColumnsAction` `:71` → `previewImportAction` `:79` (`C/ImportScreen.tsx:134-137`) | ✔ | บ | ไม่มี | ไม่มี |
| A027 | P06 | "ใช้ชีต" + "เปลี่ยนไฟล์ / เลือกไฟล์เดิม" | `uploadImportAction` `:55` (`C/ImportScreen.tsx:201-213`) | ✔ | บ | ไม่มี | ไม่มี |
| A028 | P06 | จับคู่คอลัมน์ + รูปแบบวันที่ + วันที่จดมิเตอร์ + บัญชีรับเงินประกัน → "ยืนยันการจับคู่และตรวจ" | `previewImportAction` `:79` (`C/ImportScreen.tsx:384`) | ✔ | ง บ | ไม่มี | ไม่มี |
| A029 | P06 | ตัดสินรายแถว: "รวมเป็นผู้เช่าคนเดียว" / "แยกคน" / "สร้างผู้เช่ารายใหม่" / "ข้ามแถว" | `decide()` `C/ImportScreen.tsx:122` → ส่งพร้อม `previewImportAction` | ✔ | บ | ไม่มี | ไม่มี |
| A030 | P06 | "นำเข้าทั้งชุด" (+เหตุผลเมื่อประกันเกินคำแนะนำ) | `createImportAction` `:94` (`C/ImportScreen.tsx:498`) | ✔ | ง บ ก | ไม่มี | ไม่มี |
| A031 | P06 | "ทำต่อ" / "ข้ามแถว N แล้วทำต่อ" (นำเข้าหยุดกลางทาง) | `createImportAction` `:94` (`C/ImportScreen.tsx:230,239`) | ✔ | ง บ | ไม่มี | ไม่มี |
| A032 | P06 | "ย้อนกลับทั้งชุด" / "ย้อนต่อ" (ถามเหตุผล) | `undoImportAction` `:105` | ✔ | ง บ | ไม่มี | ไม่มี |
| A033 | P07 | เลือกชั้น / เลือกห้อง | สถานะในจอ `C/MeterWalk.tsx:671,693` (ข้อมูล `meterWalk` `D/meter/page.tsx:33`) | – | – | ไม่มี | ไม่มี |
| A034 | P07 | กรอกเลขไฟ/น้ำ → "บันทึก · ไปห้อง … ›" (มีคิวออฟไลน์) | `submitMeterReadingsAction` `D/meter/actions.ts:37` | ✔ | ง | ไม่มี | ไม่มี |
| A035 | P07 | "ถ่ายรูปมิเตอร์" (แนบรูปกับเลข) | รูปไปกับ `submitMeterReadingsAction` `:37` (`C/MeterWalk.tsx:614`) | ✔ | – | ไม่มี | ไม่มี |
| A036 | P07 | "ถ่ายรูป ระบบอ่านเลข" + ติ๊ก "ตรวจกับรูปแล้ว" | `proposeMeterReadingAction` `D/meter/actions.ts:91` (ใช้เครดิต AI · เฉพาะเมื่อ `meterAiStatus.enabled`) | ✔ | ง | ไม่มี | ไม่มี |
| A037 | P07 | ปุ่ม "ผิดปกติ N" → จอ "ตรวจค่าผิดปกติ" | สลับมุมมอง `C/MeterWalk.tsx:642` (`meterFlags`) | – | – | ไม่มี | ไม่มี |
| A038 | P07 | "ยืนยันค่านี้" | `confirmMeterReadingAction` (ACCEPT) `D/meter/actions.ts:60` | ✔ | ง | ไม่มี | ไม่มี |
| A039 | P07 | "จดใหม่" / "จดผิด แก้" → "บันทึก" | `confirmMeterReadingAction` (REREAD) `:60` | ✔ | ง | ไม่มี | ไม่มี |
| A040 | P07 | "เปลี่ยนมิเตอร์" → "ยืนยันเปลี่ยนมิเตอร์" | `replaceMeterAction` `:75` | ✔ | ง | ไม่มี | ไม่มี |
| A041 | P07 | "สร้างงานตรวจ" (ห้องว่างมีการใช้ → การ์ดบอร์ดงาน) | `submitMeterReadingsAction` `:37` (`C/MeterWalk.tsx:185`) | ✔ | – | ไม่มี | ไม่มี |
| A042 | P08 | "เตรียมรอบบิล" / "บันทึกร่าง" (คำนวณใหม่) | `prepareBillRunAction` `D/billing/actions.ts:35` | ✔ | ง | ไม่มี | ไม่มี |
| A043 | P08 | แตะห้อง → ตัวอย่างบิลที่ผู้เช่าเห็น | ลิงก์ `?room=` → `billRunModel` `D/billing/page.tsx:42` | – | ง บ | ไม่มี | ไม่มี |
| A044 | P08 | "ปล่อยบิล" (บิลที่พักไว้) | `releaseHeldBillAction` `:60` | ✔ | ง | ไม่มี | ไม่มี |
| A045 | P08 | "เพิ่มรายการ" (ค่าปรับ/รายการอื่น) | `setBillExtraLinesAction` `:44` | ✔ | ง | ไม่มี | ไม่มี |
| A046 | P08 | "ล้างรายการเพิ่ม" | `setBillExtraLinesAction` `:44` (lines ว่าง) | ✔ | ง | ไม่มี | ไม่มี |
| A047 | P08 | "ตั้งเวลาส่ง" | `scheduleBillRunAction` `:69` | ✔ | ง | ไม่มี | ไม่มี |
| A048 | P08 | "ส่งบิล N ใบตอนนี้" (ออกใบแจ้งหนี้ในบัญชี + ส่ง LINE/SMS · วนเรียกจนครบ) | `sendBillRunAction` `:81` | ✔ | ง บ ก | ไม่มี | ไม่มี |
| A049 | P08 | "ส่งออก Excel" (CSV รอบบิล) | `exportBillRunCsvAction` `:121` | – | ง บ | ไม่มี | ไม่มี |
| A050 | P08→P09 | "พิมพ์ใบแจ้งหนี้ (A5)" | ลิงก์ `C/BillingRunScreen.tsx:365` → `getBill` | – | ง ก | ไม่มี | ไม่มี |
| A051 | P08 | "ออกใบกำกับภาษี (ยังไม่มีใบของบิลนี้)" | `issueTaxInvoiceAction` `:132` | ✔ | ง ก | ไม่มี | ไม่มี |
| A052 | P08 | "ออกใบใหม่แทน" (ใบกำกับฉบับแทน ต้องมีเหตุผล) | `reissueTaxInvoiceAction` `:141` | ✔ | ง ก | ไม่มี | ไม่มี |
| A053 | P08→P10 | ใบกำกับภาษี "ดู/พิมพ์ต้นฉบับ" / "สำเนา" | ลิงก์ `C/BillingRunScreen.tsx:351,355` → `billTaxInvoice` | – | ง บ ก | ไม่มี | ไม่มี |
| A054 | P08 | "ออกเอกสาร" ใบลดหนี้ / ใบเพิ่มหนี้ (แก้หลังส่ง) | `adjustSentBillAction` `:98` | ✔ | ง ก | ไม่มี | ไม่มี |
| A055 | P08 | ลิงก์แก้ด่านค่าน้ำไฟตามกฎหมาย (ไป P21) | `C/BillingRunScreen.tsx:136,155` | – | ก | ไม่มี | ไม่มี |
| A056 | P11 | แท็บ รอตรวจ / รับแล้ว / ยังไม่จ่าย / ค้างเกินกำหนด | สถานะในจอ `C/DormPayments.tsx:267` (`dormPaymentsModel`) | – | ง | ไม่มี | ไม่มี |
| A057 | P11 | แตะสลิป → แผงตรวจ (ผลตรวจอัตโนมัติ 4 ข้อ) / "ข้าม" | ลิงก์ `&slip=` `C/DormPayments.tsx:280,144` | – | ง บ | ไม่มี | ไม่มี |
| A058 | P11 | "ยืนยัน · ส่งใบเสร็จ" — เลือก รับ / รับไว้ก่อนยกยอด / ขอให้โอนเพิ่ม / ไม่รับสลิป | `reviewSlipAction` `D/payments/actions.ts:25` | ✔ | ง ก | ไม่มี | ไม่มี |
| A059 | P11 | สลิปที่พักไว้: "เก็บเป็นเงินรับล่วงหน้า" / "ต้องโอนคืนผู้เช่า" | `resolveHeldAction` `:33` | ✔ | ง ก | ไม่มี | ไม่มี |
| A060 | P11 | "บันทึกรับเงินสด" → "บันทึกรับเงิน" | `recordCashAction` `:41` | ✔ | ง ก | ไม่มี | ไม่มี |
| A061 | P11 | "ยกเลิกใบเสร็จ" (ต้องมีเหตุผล) | `voidReceiptAction` `:57` | ✔ | ง ก | ไม่มี | ไม่มี |
| A062 | P11 | สลิปจากแชท "แนบเข้าบิล" | `attachChatAction` `:65` | ✔ | ง | ไม่มี | ไม่มี |
| A063 | P11 | สลิปจากแชท "ทิ้งรูปนี้" | `dismissChatAction` `:73` | ✔ | – | ไม่มี | ไม่มี |
| A064 | P11 | "จับคู่รายการธนาคาร" (ลิงก์ไประบบบัญชี) / "ทวงที่ยังไม่จ่าย (N)" (ไป P12) | `C/DormPayments.tsx:253,254` | – | ง | ไม่มี | ไม่มี (ฝั่งบัญชีมี REST/AI ของตัวเอง) |
| A065 | P12 | "ทวงที่ยังไม่จ่าย (N)" (ทำทีละบิลทั้งรายการ) | วน `sendDunningNowAction` `D/overdue/actions.ts:22` (`C/OverdueScreen.tsx:86`) | ✔ | ง บ | ไม่มี | ไม่มี |
| A066 | P12 | "ส่งข้อความติดตาม" (ต่อบิล) | `sendDunningNowAction` `:22` | ✔ | ง บ | ไม่มี | ไม่มี |
| A067 | P12 | "ยกเว้นค่าปรับ" → "ยืนยันยกเว้น" (ผู้ถือ `dorm.latefee.waive`) | `waiveLateFeeAction` `:31` | ✔ | ง ส | ไม่มี | ไม่มี |
| A068 | P12 | "ขอยกเว้นค่าปรับ" → "ส่งคำขอ" (เข้าระบบอนุมัติ) | `waiveLateFeeAction` `:31` | ✔ | ง ส | ไม่มี | ไม่มี |
| A069 | P12 | "นัดจ่าย" → บันทึกวันนัด / เว้นว่าง = ยกเลิกนัด | `setPaymentPromiseAction` `:40` | ✔ | ง | ไม่มี | ไม่มี |
| A070 | P12→P13 | "หนังสือบอกเลิกสัญญา" (พิมพ์ A4) | ลิงก์ `C/OverdueScreen.tsx:210` → `terminationNotice` | – | บ ก | ไม่มี | ไม่มี |
| A071 | P14 | "บันทึกการแจ้งย้ายออก" (วันออก + เหตุผลถ้าแจ้งสั้น) | `giveMoveOutNoticeAction` `D/moveout/actions.ts:37` | ✔ | ก | ไม่มี | ไม่มี |
| A072 | P14 | "ต่อสัญญา" (เดือน + ค่าห้องใหม่) | `renewLeaseAction` `:129` | ✔ | ง ก | ไม่มี | ไม่มี |
| A073 | P14 | "ย้ายห้อง" (ห้องใหม่ วันมีผล ค่าห้อง เลขมิเตอร์ 2 ห้อง) | `transferRoomAction` `:112` | ✔ | ง ก | ไม่มี | ไม่มี |
| A074 | P14 | "ยกเลิกการแจ้งย้ายออก" (ถามเหตุผล) | `cancelMoveOutAction` `:46` | ✔ | ก | ไม่มี | ไม่มี |
| A075 | P14 | ตรวจห้องรายจุด: ปกติ/เสียหาย · รายการค่าเสียหายมาตรฐาน · ยอดหัก · หมายเหตุ · เพิ่มรายการตรวจ · เลขมิเตอร์วันออก → "บันทึกผลตรวจห้อง" | `recordMoveOutInspectionAction` `:66` | ✔ | ง ก | ไม่มี | ไม่มี |
| A076 | P14 | แนบหลักฐาน (รูป/ใบเสร็จ) ต่อจุดตรวจ | `addMoveOutFilesAction` `:55` (`C/MoveOutScreen.tsx:353`) | ✔ | ก | ไม่มี | ไม่มี |
| A077 | P14 | ดูรูปวันเข้า / เปิดไฟล์หลักฐาน | ลิงก์ไฟล์ส่วนตัว `C/MoveOutScreen.tsx:335,345` | – | บ | ไม่มี | ไม่มี |
| A078 | P14 | "ส่งใบสรุปให้ดูก่อน" / "ส่งใบสรุปเดิมให้ผู้เช่าอีกครั้ง" (ตรึงยอด) | `sendMoveOutSummaryAction` `:84` | ✔ | ง ก | ไม่มี | ไม่มี |
| A079 | P14 | "ยืนยัน · โอนคืน" (เลือกช่องทาง · ลงบัญชีล้างเงินประกัน) | `settleMoveOutAction` `:93` | ✔ | ง ก | ไม่มี | ไม่มี |
| A080 | P14 | "เปิดใบสรุปใหม่" (ถามเหตุผล) | `reopenMoveOutSummaryAction` `:103` | ✔ | ง ก | ไม่มี | ไม่มี |
| A081 | P15 | "บันทึกรับพัสดุ" (ห้อง ขนส่ง เลขพัสดุ + ถ่ายรูปบังคับ) | `receiveParcelAction` `D/parcels/actions.ts:30` | ✔ | บ | ไม่มี | ไม่มี |
| A082 | P15 | "สแกน/วางลิงก์รับพัสดุ" (QR ของผู้เช่า) | `pickupParcelAction` `:47` | ✔ | – | ไม่มี | ไม่มี |
| A083 | P15 | "เซ็นรับแทนการสแกน" → วาดลายเซ็น → "บันทึกลายเซ็นรับพัสดุ" | `pickupParcelAction` `:47` (`C/DormParcels.tsx:53-121`) | ✔ | บ | ไม่มี | ไม่มี |
| A084 | P15 | "ตีกลับพัสดุ" → "ยืนยันตีกลับ" (ต้องมีเหตุผล) | `returnParcelAction` `:65` | ✔ | – | ไม่มี | ไม่มี |
| A085 | P15 | กรอง รอรับ / รับแล้ว / ตีกลับ / ทั้งหมด | ลิงก์ `?s=` `C/DormParcels.tsx:339` (`listParcels`) | – | – | ไม่มี | ไม่มี |
| A086 | P16 | กรอง ยังไม่เสร็จ / เสร็จแล้ว / ทั้งหมด + แตะงาน | ลิงก์ `C/DormRepairs.tsx:45,63` (`listDormRepairs`) | – | – | ไม่มี | อ่านบางส่วน (การ์ดบอร์ดงาน — ข้อ 4.3 · อนุมาน) |
| A087 | P17 | ดูรูปจากผู้เช่า / รูปหลังซ่อม | ลิงก์ไฟล์ `C/DormRepairJob.tsx:57` (`dormRepairJob`) | – | บ | ไม่มี | ไม่มี |
| A088 | P17 | "+ รูปหลังซ่อม" → "ซ่อมเสร็จ · แจ้งผู้เช่าทาง LINE" | `completeRepairAction` `D/repairs/actions.ts:12` | ✔ | ง (ผู้เช่าจ่าย → เรียกเก็บ) | ไม่มี | ไม่มี |
| A089 | P18 | "บันทึกร่าง" (หัวเรื่อง เนื้อหา ส่งถึง ทั้งหอ/อาคาร/ชั้น/ห้อง) | `createAnnouncementAction` `D/announce/actions.ts:42` | ✔ | – | ไม่มี | ไม่มี |
| A090 | P18 | "ส่งประกาศ" | `publishAnnouncementAction` `:56` | ✔ | บ (ส่ง LINE) | ไม่มี | ไม่มี |
| A091 | P18 | "ส่งซ้ำให้คนที่ยังไม่ได้รับ" | `resendAnnouncementAction` `:66` | ✔ | บ | ไม่มี | ไม่มี |
| A092 | P19 | เลือกช่วง เดือนนี้ / 6 เดือน / ปีนี้ | ลิงก์ `?range=` `C/DormReports.tsx:120-127` (`dormReportModel`) | – | ง | ไม่มี | อ่านบางส่วน (`account_dorm_deposit_check` เฉพาะเงินประกัน) |
| A093 | P19 | "ส่งออก Excel · ลูกหนี้ / เข้าพัก / รายได้" (3 ปุ่ม) | `exportDormReportCsvAction` `D/reports/actions.ts:12` | – | ง บ | ไม่มี | ไม่มี |
| A094 | P20 | การ์ด 9 ใบ → "แก้" → ฟอร์มค่าตั้ง → บันทึก | `saveSettingsAction` `src/lib/core/settings/actions.ts:45` (`C/DormPolicySettings.tsx:39,114`) | ✔ | ง ก | ไม่มี | ไม่มี |
| A095 | P20 | คืนค่าเริ่มต้นของค่าตั้ง | `resetSettingAction` `src/lib/core/settings/actions.ts:59` | ✔ | ง ก | ไม่มี | ไม่มี |
| A096 | P20 | ปุ่มแบ่งส่วน ชนิดค่าปรับจ่ายช้า (`rooms.lateFee.kind`) | `saveSettingsAction` `:45` (`C/DormPolicySettings.tsx:203-212`) | ✔ | ง | ไม่มี | ไม่มี |
| A097 | P20 | "ใช้ชุดสิทธิ์" ตามบทบาท (ผู้ดูแล/ช่าง/บัญชี) กับพนักงาน | `applyDormRolePresetAction` `D/settings/actions.ts:14` | ✔ | ส | ไม่มี | ไม่มี |
| A098 | P20 | ติ๊กอาคารที่ผู้ดูแลแต่ละคนเห็น | `setDormBuildingAssignmentAction` `D/settings/scope-actions.ts:10` (เจ้าของเท่านั้น) | ✔ | ส | ไม่มี | ไม่มี |
| A099 | P20-22 | เมนูหมวดตั้งค่า 5 ลิงก์ (รวม "ศูนย์เชื่อมต่อ ›") | `C/DormSettingsNav.tsx:10-14` | – | – | ไม่มี | ไม่มี |
| A100 | P21 | เปลี่ยนงวด ‹ › | ลิงก์ `?period=` `C/UtilityLawSettings.tsx:96,98` | – | – | ไม่มี | ไม่มี |
| A101 | P21 | เลือกวิธีคิดค่าไฟ/น้ำ (ต้นทุนจริง / อัตราคงที่ / เหมาจ่าย / ตามอัตราการไฟฟ้า-ประปา) | `saveSettingsAction` `:45` (`C/UtilityLawSettings.tsx:238`) | ✔ | ง ก | ไม่มี | ไม่มี |
| A102 | P21 | "บันทึก" อัตราคงที่ / เหมาจ่าย (ต่อคน-ต่อห้อง) / อ้างอิงอัตรา | `saveSettingsAction` `:45` (`C/UtilityLawSettings.tsx:251,262,280`) | ✔ | ง ก | ไม่มี | ไม่มี |
| A103 | P21 | "บันทึกบิลงวด …" (ยอดบิลการไฟฟ้า/ประปา + รูปบิล) | `recordAuthorityBillAction` `D/settings/utility/actions.ts:56` | ✔ | ง ก | ไม่มี | ไม่มี |
| A104 | P21 | ค่าขั้นต่ำ "เปิดใช้" / ปิด | `saveSettingsAction` `:45` (`C/UtilityLawSettings.tsx:353,362`) | ✔ | ง | ไม่มี | ไม่มี |
| A105 | P21 | เลือกโหมดตามกฎหมาย + "บันทึกโหมดนอกขอบเขต" (เหตุผล + หลักฐานสูงสุด 3 ไฟล์) | `setDormLegalModeAction` `:97` (เจ้าของ · `dorm.settings.legal`) | ✔ | ส ก | ไม่มี | ไม่มี |
| A106 | P21 | "ยอมรับคำเตือน" ผลตรวจค่าน้ำไฟ (เหตุผล ≥10 ตัวอักษร) | `acceptUtilityLegalAction` `:78` (เจ้าของ) | ✔ | ส ก | ไม่มี | ไม่มี |
| A107 | P21 | สวิตช์ค่าตั้ง VAT/แยกบรรทัด | `saveSettingsAction` `:45` (`C/UtilityLawSettings.tsx:541-547`) | ✔ | ง ก | ไม่มี | ไม่มี |
| A108 | P22 | "เพิ่มอาคาร" / "แก้ไข" อาคาร (ชื่อ จำนวนชั้น) | `saveDormBuildingAction` `D/settings/rooms/actions.ts:51` | ✔ | – | ไม่มี | ไม่มี |
| A109 | P22 | ลบอาคาร | `removeDormBuildingAction` `:58` | ✔ | – | ไม่มี | ไม่มี |
| A110 | P22 | "เพิ่มประเภท" / "แก้ไข" ประเภทห้อง + ค่าเช่า | `saveDormRoomTypeAction` `:64` | ✔ | ง | ไม่มี | ไม่มี |
| A111 | P22 | ลบประเภทห้อง | `archiveDormRoomTypeAction` `:71` | ✔ | – | ไม่มี | ไม่มี |
| A112 | P22 | "เพิ่มห้อง" (เลขห้อง อาคาร ชั้น ประเภท เลขไฟ/น้ำเริ่มต้น) / "แก้ไข" ห้อง | `saveDormRoomAction` `:77` | ✔ | – | ไม่มี | ไม่มี |
| A113 | P22 | ปิดห้อง | `archiveDormRoomAction` `:86` | ✔ | – | ไม่มี | ไม่มี |

ข้อสังเกตจากการอ่าน (ยืนยันจากโค้ด):
- `updateLeaseOccupantsAction` (`D/tenants/actions.ts:199` — แก้ผู้พักร่วม/ทะเบียนรถหลังทำสัญญา) **มี action แต่ไม่มีจอใดเรียก** (grep ทุก `.tsx` ไม่พบ) — จอ native ควรเติมให้
- ผังห้อง P01 ไม่ส่ง `hrefTemplate` ให้ `RoomBoard` (`D/page.tsx:42`) → **แตะห้องในผังแล้วไม่ไปไหน** (`RoomBoard.tsx:194` คืน `undefined`)
- หน้า P05 (ผูก LINE) **ไม่มีลิงก์เข้าจากจอใด** ใน `C/` หรือ `D/` — เข้าได้ด้วย URL ตรงเท่านั้น
- ฟอร์มเข้าอยู่ของ P03 ไม่มีช่องเลขมิเตอร์ แม้ `moveInAction` รับ `meterReadings` (`D/tenants/actions.ts:182`)
- จอช่าง P17 แสดง "ใครจ่ายค่าซ่อม" เป็นป้ายอ่านอย่างเดียว (`C/DormRepairJob.tsx:94-103`) — ไม่พบปุ่ม "เริ่มซ่อม" ในจอ แม้มี event `dorm.repair.started`

### 2.2 ฝั่งผู้เช่า (บันทึกแยก — ไม่อยู่ในขอบเขตจอ native ของพนักงาน)

| ID | หน้า | ป้าย/การกระทำ | เรียกอะไร | แก้ | อ่อนไหว |
|---|---|---|---|---|---|
| T01 | TP1 | ดูบิล + QR พร้อมเพย์ | `P/dorm-portal.ts` (โหลดผ่าน `src/app/(store)/d/[token]/page.tsx`) | – | ง บ |
| T02 | TP1 | แนบสลิป | `submitPortalSlipAction` `src/app/(store)/d/[token]/actions.ts:15` | ✔ | ง |
| T03 | TP2 | อ่านสัญญา + เปิดไฟล์รูปห้อง/เอกสาร | `GET src/app/(store)/d/[token]/f/[fileId]/route.ts:13` | – | บ ก |
| T04 | TP3 | พิมพ์หลักฐานรับชำระ | `src/app/(store)/d/[token]/receipt/page.tsx` | – | ง ก |
| T05 | TP4 | อ่านประกาศ (นับอ่าน) | `markAnnouncementReadAction` `src/app/(store)/d/[token]/news/actions.ts:9` | ✔ | – |
| T06 | TP5 | ส่งเรื่องแจ้งซ่อม (รูป เวลาสะดวก อนุญาตเข้าห้อง) | `submitRepairAction` `src/app/(store)/d/[token]/repair/actions.ts:17` | ✔ | บ |
| T07 | TP5 | ให้คะแนนงานซ่อม | `rateRepairAction` `src/app/(store)/d/[token]/repair/actions.ts:41` | ✔ | – |
| T08 | TP6 | แสดง QR รับพัสดุ | `loadParcelPickup` (`src/app/(store)/dp/[token]/page.tsx`) | – | – |

---

## 3. REST API

- **มี 0 op** · ยืนยันแล้ว: `find src/app/api/v1 -name route.ts` = 38 ไฟล์ ใน 19 โฟลเดอร์ (account ai appointments chat crm customers hr inventory kanban mcp me member pos queue reservations sales shop teams tickets) — ไม่มี dorm / rooms / lease / meter
- ไม่มีโฟลเดอร์ `M/api/` · โมดูลที่มีทะเบียน op: `src/lib/modules/{account,crm,hr,kanban,member,pos}/api` เท่านั้น
- ไฟล์ใต้ `src/app/api` ที่แตะหอมีตัวเดียว: `src/app/api/chat/webhook/[connectionId]/route.ts` (LINE webhook → สลิป/postback ของผู้เช่า) — ไม่ใช่ API ให้พนักงาน
- **ตารางครอบคลุม = คอลัมน์ "REST" ของตารางข้อ 2.1: ทุกแถว A001–A113 = "ไม่มี"**

สิ่งที่ต้องทำให้เทียบ kanban (รูปแบบ "ทะเบียนเดียว หลายทางออก" — `src/lib/modules/kanban/api/registry.ts:1-8`):
1. สร้าง `M/api/` = `op.ts` `registry.ts` `actor.ts` `serialize.ts` `openapi.ts` + `ops/*.ts` แยกหมวด (แนะนำ: rooms-setup · leases · meter · billing · payments · overdue · moveout · parcels · repairs · announce · reports · settings · import)
2. route รวม `src/app/api/v1/dorm/[...path]/route.ts` + `openapi.json/route.ts` (kanban ใช้ 2 ไฟล์นี้พอดี)
3. op แต่ละตัวห่อ facade เดิมใน `M/index.ts` (ด่านสิทธิ์ + ขอบเขตอาคารอยู่ใน facade อยู่แล้ว — action ปัจจุบันบางมาก แค่แปลง input) → งานส่วนใหญ่คือ สคีมา zod + serialize + scope ของคีย์ API
4. ใส่ `tool: { name, hint }` ให้ op ที่จะเปิดให้ AI → ได้ AI tool + MCP อัตโนมัติ (ดูข้อ 4)
5. เพิ่มสกิล `dorm` ใน `src/lib/ai/skills.ts` (`systems: ["DORM"]`) + ลง DORM ใน `SYSTEM_DEFS`
6. ไฟล์ (รูปมิเตอร์ สลิป หลักฐาน ลายเซ็น สัญญาสแกน): action วันนี้รับ dataURL/FormData — REST ต้องกำหนดทางอัปโหลด (multipart หรืออัปก่อนแล้วส่ง fileId)

---

## 4. AI tool / MCP

### 4.1 กลไกที่พบจริงในโค้ด

- ทะเบียน AI tool กลาง = `toolRegistry()` ใน `src/lib/ai/tools.ts` · ประกอบจาก (ก) tool เขียนมือ (ข) tool ที่ **สร้างจากทะเบียน op ของ REST** ของ 6 โมดูล (`tools-account` `tools-kanban` `tools-member` `tools-crm` `tools-pos` `tools-hr` — `src/lib/ai/tools.ts:24-32`)
- สะพาน op → tool (`src/lib/ai/kanban-ops.ts:1-12`): op ที่ประกาศ `tool` เท่านั้นที่กลายเป็น tool · **อ่าน = รันทันที** ด้วย actor ผู้ช่วย · **เขียน/อันตราย = ไม่ทำ แต่คืน "ข้อเสนอ" ให้คนกดยืนยัน** แล้วจึงรันด้วยสิทธิ์ของคนกด · สคีมา/สิทธิ์/audit ตัวเดียวกับ REST
- MCP (`src/lib/mcp/tools.ts:1-9`, `src/app/api/v1/mcp/route.ts`): พื้นผิว MCP = ทะเบียน tool ตัวเดียวกัน กรองด้วยด่านชุดเดียวกับ `/api/v1/ai/tools/<name>` แล้วตัดเพิ่ม: ระบบที่ร้านยังไม่เปิด (`skillsForTenant`) + ตัวกรอง `?skills=` / `?mode=read` · MCP ไม่มีวันกว้างกว่า REST ของคีย์ใบเดียวกัน
- ระดับต่อระบบของเลขา (OFF/READ/DRAFT): `src/lib/ai/secretary/access-rules.ts:17` มี `"dorm"` อยู่ใน `AI_MODULES` แล้ว (ป้าย "หอพัก" `:49`) — **มีสวิตช์ แต่ไม่มี tool ให้สวิตช์คุม**

### 4.2 สิ่งที่มีของหอวันนี้

- AI tool ที่ชื่อ/สกิลเป็นของหอ: **0** · `src/lib/ai/skills.ts` ไม่มีสกิล `dorm` (มี `hotel` 1 tool, `rental` 2 tool)
- `grep -i dorm src/lib/mcp/*.ts docs/api/MCP.md` = ไม่พบ

### 4.3 ทางอ้อมที่ "อ่านได้บางส่วน" (ไม่ใช่การทำงานแทนจอ)

| ทาง | ได้อะไร | หลักฐาน |
|---|---|---|
| `account_dorm_deposit_check` (สกิล `account_tax`) | รายงานเงินประกันหอที่เกิน 6 เท่าค่าเช่า / สัญญาเกิน 3 ปี — อ่านอย่างเดียว ต้องมีระบบบัญชี | `src/lib/modules/account/api/ops/compliance.ts:287-299` |
| tool ปฏิทิน (สกิล `calendar`) | รายการรอบบิลหอในวาระงาน (แหล่ง `dorm`) สำหรับผู้ถือ `dorm.view` | `src/lib/modules/calendar/agenda.ts:570-597` · `src/lib/ai/tools-calendar.ts:493` |
| REST/AI ของบัญชีและบอร์ดงาน | **อนุมาน:** ใบแจ้งหนี้/ใบเสร็จที่หอลงบัญชี และการ์ดงานซ่อม/งานตรวจมิเตอร์ที่หอสร้าง อ่านได้ผ่าน tool ของบัญชี/บอร์ดงาน — ไม่ได้ไล่ยืนยันทีละ tool | `M/account-bridge.ts` · `C/DormRepairJob.tsx:46` |

**ตารางครอบคลุม = คอลัมน์ "AI/MCP" ของตารางข้อ 2.1: ไม่มีแถวใดที่ AI/MCP "ทำ" ได้ · 3 แถว (A006, A086, A092) อ่านได้บางส่วนทางอ้อม**

---

## 5. แอปมือถือวันนี้

- จอ native ของหอ: **ไม่มี** · `apps/mobile/app/(app)/` มีแค่ business chat crm customers member secretary sessions
- `/api/mobile/*` ของหอ: **ไม่มี** (โฟลเดอร์: auth chat conversations crm dna inbox me member plans proposals push secretary tenants usage webview-exchange webview-session) · `secretary/rooms` = ห้องแชทของเลขา ไม่ใช่ห้องพัก
- จุดที่ "dorm" โผล่ในแอป:
  - ปฏิทิน native: แหล่ง `dorm` + สี (`apps/mobile/src/api/calendar.ts:13,100,226` · `apps/mobile/app/(app)/secretary/calendar/settings.tsx:27`) ดึงผ่าน `/api/mobile/secretary/calendar` · รายการชี้ `deepLink { kind: "web", path: "/app/u/<slug>/dorm/billing" }` (`agenda.ts:597`)
  - ประเภทกิจการ `dorm` ตอนสร้างร้าน (`apps/mobile/app/(app)/business/new.tsx:33,91` · `src/lib/mobile/tenants.ts:32,44`)
  - สี/ป้ายระบบ (`apps/mobile/src/components/secretary/sys.ts:33-35` · `LevelGrid.tsx:25`)
- วิธีเปิดเว็บ: `useOpenSystem` (`apps/mobile/src/components/secretary/openSystem.ts`) — ระบบที่ไม่อยู่ใน `NATIVE_CODES` (`navSystems.ts:30` = TEAM, CALENDAR เท่านั้น) → `router.navigate("/", { open: <href>, t })` → WebView หน้าแรกเปิด path ที่ผ่าน `OPEN_PATH_RE` (`apps/mobile/app/(app)/index.tsx:34`) · session เว็บได้จาก `/api/mobile/webview-exchange` / `webview-session`
- **อนุมาน:** เพราะ DORM ไม่อยู่ใน `SYSTEM_DEFS` หน่วยหอจึงไม่ขึ้นในตารางเปิดระบบของแอป — ไม่ได้ยืนยันด้วยการรันจริง

---

## 6. จุดที่ยาก/ต่างใน native

| เรื่อง | ทำไมยาก | อ้างอิง |
|---|---|---|
| ผังห้อง (ตามชั้น/รายการ) | กริดหลายอาคาร-หลายชั้น สถานะ 6 แบบ ใช้รูปทรงขอบ (ทึบ/ประ/ลายขีด) + ป้ายเงิน 4 โทน + ค้น/กรอง 2 ชั้น ต้องลื่นกับ 100+ ห้อง · ใช้ร่วมกับโรงแรม | `src/components/rooms/RoomBoard.tsx:36-60,153-300` · `M/home.ts` |
| จดมิเตอร์ทั้งตึก | ไล่ห้องทีละชั้น บันทึกแล้วกระโดดห้องถัดไป · **คิวออฟไลน์** + `clientKey` กันซ้ำ · ผลรายตัว (รับ/ไม่รับ) · เลขถอยหลัง/ผิดปกติ → พักบิล | `C/MeterWalk.tsx:320-520` · `M/meter-queue.ts` · `D/meter/actions.ts:37` |
| รูปมิเตอร์ + อ่านเลขด้วย AI | เว็บย่อรูปด้วย `createImageBitmap` แล้วส่ง dataURL ≤5 MB (`image/heic` รับได้) · native ต้องใช้กล้อง + ย่อรูป + อัปแบบไฟล์ · ข้อเสนอ AI ต้องติ๊กยืนยันเมื่อไม่มั่นใจ · ใช้เครดิต | `C/MeterWalk.tsx:104,492-515` · `D/meter/actions.ts:27-35,91` · `M/meter-ai.ts` |
| เอกสารพิมพ์ 5 แบบ | สัญญา · ใบแจ้งหนี้ A5 · ใบกำกับภาษี A4 (ต้นฉบับ/สำเนา) · หนังสือบอกเลิก A4 · QR ผูกห้อง — ทั้งหมดเป็น **HTML + คำสั่งพิมพ์ของเบราว์เซอร์** "ไม่มีไลบรารี PDF ในโปรเจกต์" · native ต้องเลือก: เปิด WebView พิมพ์ / `expo-print` จาก HTML เดิม / ทำ PDF ฝั่งเซิร์ฟเวอร์ | `D/tenants/[leaseId]/print/page.tsx:5-6` · `D/billing/[billId]/print/page.tsx` · `C/TaxInvoicePrint.tsx` · `D/overdue/[leaseId]/notice/page.tsx:60` · `C/DormLineCard.tsx:43` |
| ส่งออก CSV | action คืนข้อความ CSV ให้เบราว์เซอร์สร้างไฟล์ดาวน์โหลด · native ต้องเขียนไฟล์ + แผ่นแชร์ | `C/BillingRunScreen.tsx:460-466` · `C/DormReports.tsx:95-104` |
| สลิป | รูปสลิปมาจากผู้เช่า (พอร์ทัล/แชท LINE) ไม่ใช่พนักงานอัป · จอพนักงานต้องแสดงรูป + ผลตรวจอัตโนมัติ 4 ข้อ + ทางเลือก 4–6 แบบที่มีผลบัญชีต่างกัน (ใบเสร็จ/เงินรับล่วงหน้า/คืนเงิน) | `C/DormPayments.tsx:29-39,85-150` · `P/dorm-pay.ts` (1,686 บรรทัด) |
| สัญญา + ลายเซ็น | 6 ขั้นแบบฟอร์ม HTML redirect ทีละขั้น · ลงชื่อ = อัปไฟล์สแกน PDF หรือรูปลายเซ็น (ไม่มีแผ่นเซ็นบนจอในขั้นสัญญา) · ข้อความสัญญาล็อกตามแม่แบบ สคบ. มีด่านคำต้องห้าม · เพดานเงินประกันมีโหมดเตือน/ขออนุมัติ · เลขบัตรประชาชนต้องไม่ลง URL/log | `D/tenants/new/page.tsx` · `D/tenants/actions.ts:102-196,250` · `M/lease.ts` · `M/law.ts` |
| ลายเซ็นรับพัสดุ | มีแผ่นเซ็นบน canvas (pointer events → PNG) — native ต้องใช้ไลบรารีลายเซ็น · รับเข้าบังคับถ่ายรูป · สแกน QR ของผู้เช่า (เว็บให้ "วางลิงก์" native ควรใช้กล้องสแกน) | `C/DormParcels.tsx:53-121,320,329-335` |
| ย้ายออก/คืนประกัน | จอเดียวยาว 800 บรรทัด: ตรวจรายจุด + หลักฐานต่อจุด + มิเตอร์วันออก + สรุปเงินสด ๆ + สถานะ 3 ขั้น + รหัสบล็อก 13 แบบ + ขออนุมัติหักเกินวงเงิน + นับถอยหลังวันคืนเงินตามกฎหมาย · ใช้ `window.prompt` ถามเหตุผล | `C/MoveOutScreen.tsx:62-77,168-600` · `M/moveout.ts` (2,476 บรรทัด) |
| รอบบิล | ตารางกว้าง 7 คอลัมน์ต่อห้อง + แผงตัวอย่างบิล + ส่งแบบวนเรียกจนครบ (หน้าต่าง 45 วิ/ครั้ง) + ด่านกฎหมายบล็อกปุ่มส่ง + ใบลด/เพิ่มหนี้ ใบกำกับแทน (ต้องมี idempotencyKey) | `C/BillingRunScreen.tsx:429-620` · `D/billing/actions.ts:26,81-96` |
| ตั้งค่ายาว | P20 = 9 การ์ด ผูกเครื่องยนต์ค่าตั้งกลาง (`loadSettingsForm` 3 โดเมน) + ตัวอย่างข้อความแม่แบบ + ตารางสิทธิ์ 11 แถว × 4 บทบาท + ตารางติ๊กอาคาร · P21 = วิธีคิดค่าน้ำไฟ 4 แบบ + ผลตรวจกฎหมายรายอาคาร + ยอมรับคำเตือนด้วย fingerprint | `C/DormPolicySettings.tsx` · `C/dorm-policy-shared.ts:27-37` · `C/UtilityLawSettings.tsx` (600 บรรทัด) · `M/access.ts:48-60` |
| นำเข้า Excel | อัปไฟล์ ≤10 MB เป็น dataURL · จับคู่คอลัมน์ · ตัดสินรายแถว · พรีวิวแฮช · ทำต่อ/ย้อนกลับ — เหมาะกับจอใหญ่ **แนะนำคงเป็นเว็บ** หรือทำแค่ติดตามสถานะใน native | `C/ImportScreen.tsx` (539 บรรทัด) · `M/import.ts` (2,074 บรรทัด) |
| ไฟล์ส่วนตัว | รูปผู้เช่า/หลักฐานเป็นลิงก์ `/api/files` ผูกผู้ดู หมดอายุ ≤15 นาที — native ต้องส่ง session/โทเคนไปกับคำขอรูป | `D/repairs/[repairId]/page.tsx:9` |
| ขอบเขตอาคาร + ซ่อนเงิน | ทุกรายการต้องตัดตามอาคารที่ได้รับมอบ และซ่อนตัวเลขเงินจากคนจดมิเตอร์/ช่าง — ต้องทำที่เซิร์ฟเวอร์ (facade ทำอยู่แล้ว) ห้ามทำซ้ำในแอป | `M/scope.ts` · `M/access.ts:9-23` · `D/meter/page.tsx:35` |

---

## 7. รายการจอ native ที่เสนอ (ครอบคลุมการกระทำพนักงาน 100%)

ขนาด: **S** ≤ 1 รายการ/ฟอร์มสั้น · **M** = รายการ + แผ่นรายละเอียด/ฟอร์มหลายช่อง · **L** = หลายขั้น/ออฟไลน์/เงิน-กฎหมายหนัก

| # | จอ native | การกระทำที่อยู่ในจอ | ขนาด |
|---|---|---|---|
| N01 | หน้าแรกหอ: KPI + ต้องทำวันนี้ + สรุปรอบบิล + ทางลัด | A005 A006 | M |
| N02 | ผังห้อง (ตามชั้น/รายการ · ค้น · กรอง) + แตะห้อง → แผ่นห้อง (เติมจากเว็บที่แตะไม่ได้) | A001 A002 A003 A004 | L |
| N03 | ผู้เช่าและสัญญา (5 แท็บ + ค้น) | A007 A008 A010 | M |
| N04 | รายละเอียดสัญญา (เงิน เอกสาร ปุ่มต่อ/ย้าย/แจ้งออก/พิมพ์/ผูก LINE) + แก้ผู้พักร่วม-รถ (เติม `updateLeaseOccupants`) | A009 A011 A012 A021 | M |
| N05 | ทำสัญญาใหม่ (ตัวช่วย 6 ขั้น: หาผู้เช่า → สัญญา → เงินจอง → รูป/บัตร → ลงชื่อ → เข้าอยู่) | A013–A020 | L |
| N06 | ผูก LINE ผู้เช่า (รหัส/QR + แชร์/พิมพ์ + ตั้งเมนู) | A022 A023 A024 | S |
| N07 | จดมิเตอร์ (ชั้น → ห้อง → เลข + กล้อง + AI อ่านเลข · ออฟไลน์) | A033 A034 A035 A036 | L |
| N08 | ตรวจค่าผิดปกติ (ยืนยัน/จดใหม่/เปลี่ยนมิเตอร์/สร้างงานตรวจ) | A037 A038 A039 A040 A041 | M |
| N09 | รอบบิล (ขั้น + KPI + รายการห้อง + เตรียม/ตั้งเวลา/ส่ง/ส่งออก + ด่านกฎหมาย) | A042 A044 A047 A048 A049 A055 | L |
| N10 | บิลรายห้อง (ตัวอย่างบิล + รายการเพิ่ม + ใบลด/เพิ่มหนี้ + ใบกำกับ + พิมพ์/แชร์ PDF) | A043 A045 A046 A050 A051 A052 A053 A054 | L |
| N11 | รับเงิน (KPI + 4 แท็บ + สลิปจากแชท + ทางลัดไปบัญชี/ค้างชำระ) | A056 A062 A063 A064 | M |
| N12 | ตรวจสลิป (รูปสลิป + ผลตรวจ + ทางเลือก + เหตุผล · สลิปพักไว้) | A057 A058 A059 | L |
| N13 | รับเงินสด + ยกเลิกใบเสร็จ (แผ่นฟอร์ม) | A060 A061 | M |
| N14 | ค้างชำระ · ทวง · ค่าปรับ · นัดจ่าย · หนังสือบอกเลิก | A065–A070 | M |
| N15 | เริ่มเปลี่ยนสัญญา (แจ้งย้ายออก / ต่อสัญญา / ย้ายห้อง) | A071 A072 A073 | M |
| N16 | ย้ายออก: ตรวจห้อง (รายจุด + หลักฐานจากกล้อง + มิเตอร์วันออก) | A074 A075 A076 A077 | L |
| N17 | ย้ายออก: สรุปเงิน + ส่งใบสรุป + คืนประกัน + เปิดใบสรุปใหม่ | A078 A079 A080 | L |
| N18 | พัสดุ (รายการ + รับเข้าพร้อมถ่ายรูป + สแกน QR + ลายเซ็น + ตีกลับ) | A081–A085 | M |
| N19 | แจ้งซ่อม (รายการ + กรอง) | A086 | S |
| N20 | งานซ่อม 1 งาน (รูป + ปิดงานพร้อมรูปหลังซ่อม) | A087 A088 | M |
| N21 | ประกาศ (เขียนร่าง + เลือกผู้รับ + ส่ง/ส่งซ้ำ + สถิติอ่าน) | A089 A090 A091 | M |
| N22 | รายงานหอ (ช่วง + กราฟ + ลูกหนี้ตามอายุ + ส่งออก) | A092 A093 | M |
| N23 | ตั้งค่า: เมนูหมวด + นโยบาย 9 การ์ด (ฟอร์มจากเครื่องยนต์ค่าตั้ง) | A094 A095 A096 A099 | L |
| N24 | ตั้งค่า: สิทธิ์ผู้ใช้ + ขอบเขตอาคาร | A097 A098 | M |
| N25 | ตั้งค่า: ค่าน้ำไฟ · กฎหมาย · VAT (+บิลการไฟฟ้า/ประปารายงวด) | A100–A107 | L |
| N26 | ตั้งค่า: อาคาร · ประเภทห้อง · ห้อง | A108–A113 | M |
| N27 | นำเข้าข้อมูล (แนะนำ: จอสถานะ + ปุ่มเปิดเว็บ · ถ้าต้อง native เต็ม = L) | A025–A032 | L |

รวม 27 จอ: S 2 · M 14 · L 11
ตรวจการครอบคลุม: ทุก ID A001–A113 ปรากฏในคอลัมน์ "การกระทำ" อย่างน้อย 1 จอ (ช่วง "A013–A020" ฯลฯ นับรวมทุกตัวในช่วง)

ลำดับที่แนะนำ (อนุมานจากการใช้งานหน้างาน): N07/N08 (จดมิเตอร์ — เว็บออกแบบเป็นมือถืออยู่แล้ว) → N18 N20 (พัสดุ/ช่าง) → N01 N02 N03 N04 → N11 N12 N13 N14 → N09 N10 → N15 N16 N17 → ที่เหลือ

---

## 8. สิ่งที่ยังไม่ได้ยืนยัน

- ไม่ได้รันระบบ — ไม่ได้ดูหน้าจอจริง ป้ายปุ่มบางตัวอ่านจากโค้ดเป็นช่วง ๆ (ไม่ได้เปิดทุกบรรทัดของ `C/` 6,500 บรรทัด)
- จำนวน AI tool ทั้งระบบไม่ได้นับ (ต้องรัน `toolRegistry()`); ยืนยันได้แค่ว่าไม่มี tool ชื่อ/สกิลของหอ
- RUN SVC จบหรือยัง / มีร้านจริงที่มีหน่วย DORM ใน prod หรือไม่ — ดูจากโค้ดไม่ได้
- พฤติกรรมฝั่ง LINE (rich menu, postback, สลิปในแชท) อ่านแค่หัวไฟล์ `P/dorm-line.ts` `P/dorm-pay.ts` ไม่ได้ไล่ทุกทาง
- ทางอ้อมผ่าน tool บัญชี/บอร์ดงาน (ข้อ 4.3 แถวสุดท้าย) เป็นการอนุมาน
