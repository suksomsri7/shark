# INVENTORY — ระบบ CRM (CRM v2) สำหรับแผนทำจอ native

อ่านจาก `/root/projects/shark-native-plan` (main ล่าสุด) เมื่อ 23 ธ.ค. 2569 · อ่านอย่างเดียว ไม่ได้รัน build/typecheck/test
ตัวย่อทางเดินไฟล์: `M/` = `src/lib/modules/crm/` · `R/` = `src/app/app/sys/[id]/crm/` · `C/` = `src/components/crm/`

## 0. ตัวเลขรวม

| รายการ | จำนวน | นับอย่างไร |
|---|---|---|
| หน้าเว็บของ CRM | **45** | `page.tsx` ใต้ `R/` = 44 (คำสั่ง `find … -name page.tsx \| wc -l`) + หน้าแรกของระบบ `/app/sys/[id]` (วาดโดย `M/home.tsx`) · มีหน้า core ที่เกี่ยวข้องอีก 1 หน้า (`/app/settings/teams`) และพอร์ทัลลูกค้า `/b/[slug]/**` 11 หน้า (นอกขอบเขตพนักงาน) |
| การกระทำของผู้ใช้ (แถวในตารางข้อ 2) | **262** | 253 บนหน้า CRM + 9 บนหน้าทีมขาย (core) · 203 แถวเปลี่ยนข้อมูล · 59 แถวอ่าน/ส่งออก |
| server action ที่ export ในไฟล์ `"use server"` ของ CRM | 235 | `grep "^export async function"` (รวมตัวห่อซ้ำชั้น route 30 ตัว เช่น `R/emails/actions.ts` ห่อ `M/emails-actions.ts`) |
| REST op (`CRM_OPS`) | **130** | `grep -c "defineCrmOp("` ใน `M/api/ops/*.ts` · read 58 · write 56 · danger 16 · GET 55 / POST 43 / PUT 20 / PATCH 8 / DELETE 4 · เลนพอร์ทัลลูกค้า `PORTAL_OPS` อีก 16 op (ไม่นับ) |
| AI tool ของ CRM | **90** | op ที่ประกาศ `tool:` · อ่าน 43 · เขียน(ข้อเสนอ) 47 · + เครื่องมือเขียนมือของสกิล `crm` อีก 3 ตัว (`recent_leads` `marketing_create_campaign` `growth_recommendations`) |
| การกระทำที่ **ไม่มี REST op** | **117** | อีก 21 แถวมีแบบ "บางส่วน" (เช่น ทำทีละรายการแทน bulk) · ครบ 124 |
| การกระทำที่ **ไม่มีทาง AI/MCP** | **151** | = 117 ที่ไม่มี REST + 34 ที่มี REST แต่จงใจไม่เปิดเป็น tool (`M/api/assistant-coverage.ts`) · ทำได้ครบ 93 · บางส่วน 18 |
| แถวที่แตะ เงิน / สิทธิ์ / ข้อมูลส่วนบุคคล | 25 / 39 / 52 | คอลัมน์ "ง ส บ" ในตารางข้อ 2 (ตัดสินโดยผู้ทำ inventory) |

สิ่งที่ **ยืนยันจากโค้ด**: รายชื่อ route · server action + บรรทัด · op ทั้ง 130 ตัว · ชื่อ tool · กลไก MCP · endpoint มือถือ
สิ่งที่ **อนุมาน**: การจับคู่ "ปุ่ม → REST op" (จับจากชื่อ/สคีมา input ไม่ได้รันเทียบผล) · ป้าย ง/ส/บ · ขนาด S/M/L ของจอ

## 1. แผนผังเมนู / หน้า

เมนูมาจากทะเบียนเดียว `M/nav.ts` (`CRM_NAV` = แถบแท็บ 7 หมวด · `CRM_DEEP_NAV` = หน้าลึกใน drawer ☰) · ทุกหน้าใช้ด่าน "ไม่มีสิทธิ์ = 404" (`notFound()`) ในหน้าเอง · `R/layout.tsx` แค่คิดว่าแท็บไหนโชว์
บทบาท (`M/access.ts`): OWNER = ทุกคีย์ · MANAGER = ทุกคีย์ยกเว้น 5 คีย์ตั้งค่า (`crm.settings.manage` `crm.api.manage` `crm.object.manage` `crm.visibility.manage` `crm.team.manage`) จนกว่าเจ้าของให้ · STAFF = ชุดเริ่มต้น `STAFF_DEFAULT` (อ่าน/สร้าง/แก้ ผู้ติดต่อ บริษัท ดีล กิจกรรม เรคคอร์ด · ส่ง/อ่านอีเมล · ใส่ลำดับ · ดูรายงาน) + คีย์ที่ได้รายคน · ทั้งหมดต้องเป็นระบบ CRM `uiVersion 2`

| รหัส | เส้นทาง (ต่อจาก `/app/sys/[id]`) | ใช้ทำอะไร | ใครเห็น (คีย์ที่หน้าเช็ก) |
|---|---|---|---|
| P00 | (ราก — หน้าแรกของระบบ) | ภาพรวม: KPI · ดีลของฉัน · งาน · อันดับ · ดีล/ผู้ติดต่อไม่มีผู้ดูแล · เลือกเทมเพลตธุรกิจครั้งแรก | ทุกคนที่เข้า CRM · วิดเจ็ตตามสิทธิ์ |
| P01 | `/crm/deals` | ดีล 3 มุมมอง: กระดาน · ตาราง · พยากรณ์ | `crm.deal.read` (ปุ่มตาม `deal.create/move/reassign/update/export`) |
| P02 | `/crm/deals/new` | ฟอร์มเปิดดีล | `crm.deal.create` |
| P03 | `/crm/deals/[dealId]` | ดีล 360 | `crm.deal.read` + การมองเห็น · ปุ่มตาม `deal.update/move/lines/quote/reassign/forecast/delete` |
| P04 | `/crm/pipelines` | รายการ pipeline ทั้งหมด | `crm.deal.read` (ลิงก์ตั้งค่า = `crm.settings.manage`) |
| P05 | `/crm/activities` | งานติดตาม/กิจกรรม (ของฉัน · ทีม) | `crm.activity.read` · ทีม = MANAGER/OWNER |
| P06 | `/crm/calendar` | ปฏิทินกิจกรรม วัน/สัปดาห์/เดือน | `crm.activity.read` |
| P07 | `/crm/contacts` | รายชื่อผู้ติดต่อ + เครื่องมือกลุ่ม | `crm.contact.read` (ปุ่มตาม `contact.create/update/import/export`) |
| P08 | `/crm/contacts/new` | ฟอร์มเพิ่มผู้ติดต่อ | `crm.contact.create` |
| P09 | `/crm/contacts/[contactId]` | ผู้ติดต่อ 360 | `crm.contact.read` + การมองเห็น |
| P10 | `/crm/contacts/import` | นำเข้า CSV จับคู่คอลัมน์ | `crm.contact.import` |
| P11 | `/crm/contacts/duplicates` | ผู้ติดต่อที่น่าจะซ้ำ + รวม | `crm.contact.merge` |
| P12 | `/crm/companies` | รายชื่อบริษัท | `crm.company.read` |
| P13 | `/crm/companies/new` | ฟอร์มเพิ่มบริษัท | `crm.company.create` |
| P14 | `/crm/companies/[companyId]` | บริษัท 360 (+ พอร์ทัล · เอกสาร/ยอดค้าง) | `crm.company.read` |
| P15 | `/crm/companies/duplicates` | บริษัทที่น่าจะซ้ำ + รวม | `crm.company.merge` |
| P16 | `/crm/emails` | กล่องจดหมาย + เขียนอีเมล | `crm.email.read` (ส่ง = `crm.email.send`) |
| P17 | `/crm/emails/[threadKey]` | เธรดอีเมล + ตอบ | `crm.email.read` |
| P18 | `/crm/objects` | สารบัญข้อมูลกำหนดเอง | `crm.record.read` |
| P19 | `/crm/objects/[key]` | รายการของวัตถุ | `crm.record.read` (เพิ่ม = `record.create`) |
| P20 | `/crm/objects/[key]/[recordId]` | รายการเดี่ยว | `crm.record.read` (`record.update/delete`) |
| P21 | `/crm/reports` | ส่งต่อไปแท็บแรก (ไม่มีการกระทำ) | `crm.report.view` |
| P22 | `/crm/reports/[tab]` | รายงาน 8 แท็บ: overview forecast funnel reps activities lost sources scores | `crm.report.view` (ทั้งร้าน = `crm.report.all`) |
| P23 | `/crm/commissions` | คอมมิชชันของฉัน | พนักงาน CRM ทุกคน (ไม่ใช่ CUSTOMER) |
| P24 | `/crm/settings` | หน้ารวมการ์ดตั้งค่า + รุ่นหน้าจอ + ห้องแชททีม + ความเป็นส่วนตัว/ส่งออกทั้งร้าน | `crm.settings.manage` (บางบล็อก OWNER / `crm.contact.export`) |
| P25 | `/crm/settings/pipelines` | ตั้งค่า pipeline | `crm.settings.manage` |
| P26 | `/crm/settings/stages` | ตั้งค่าขั้นของดีล | `crm.settings.manage` |
| P27 | `/crm/settings/lost-reasons` | เหตุผลที่แพ้ | `crm.settings.manage` |
| P28 | `/crm/settings/visibility` | การมองเห็นข้อมูล | `crm.visibility.manage` |
| P29 | `/crm/settings/objects` | วัตถุกำหนดเอง + ตัวออกแบบฟิลด์ | `crm.object.manage` |
| P30 | `/crm/settings/api` | คีย์ API + webhook + ประวัติส่ง | `crm.api.manage` |
| P31 | `/crm/settings/automation` | กฎอัตโนมัติ | `crm.automation.manage` |
| P32 | `/crm/settings/sequences` | ลำดับการติดตาม | `crm.sequence.manage` (หรือ `sequence.enroll` ดูอย่างเดียว) |
| P33 | `/crm/settings/sequences/[sequenceId]` | ตัวแก้ไขลำดับ + ผู้ที่อยู่ในลำดับ | เหมือน P32 |
| P34 | `/crm/settings/holidays` | วันทำการและวันหยุด | `crm.sequence.manage` |
| P35 | `/crm/settings/assignment` | มอบหมาย lead อัตโนมัติ | `crm.assignment.manage` |
| P36 | `/crm/settings/email` | ตั้งค่าอีเมล + โดเมน + แม่แบบ | `crm.email.settings` (บล็อก "ของฉัน" = `crm.email.send`) |
| P37 | `/crm/settings/tracking` | ติดตามเว็บ + ลิงก์ติดตาม | `crm.tracking.manage` |
| P38 | `/crm/settings/forms` | ฟอร์มรับลูกค้า → CRM | `crm.tracking.manage` |
| P39 | `/crm/settings/scoring` | คะแนนผู้ติดต่อ | `crm.score.manage` |
| P40 | `/crm/settings/commissions` | กฎคอมมิชชัน + อนุมัติ + ส่ง payroll | `crm.settings.manage` หรือ `crm.commission.approve` |
| P41 | `/crm/settings/notifications` | การแจ้งเตือน (ร้าน + ของฉัน) | ร้าน = `crm.settings.manage` · แท็บ "ของฉัน" = ทุกคน |
| P42 | `/crm/settings/quotas` | โควตา | `crm.quota.manage` |
| P43 | `/crm/settings/portal` | ตั้งค่าพอร์ทัลลูกค้า | `crm.portal.manage` |
| P44 | `/crm/settings/integrations` | เชื่อมต่อทุกระบบ | `crm.settings.manage` |
| X1 | `/app/settings/teams` (หน้า core นอก `/crm`) | ทีมขาย (`C/settings/TeamsManager.tsx`) | `crm.team.manage` |
| X2 | `/b/[slug]/**` (11 หน้า) | พอร์ทัลลูกค้าบริษัท (คนนอกร้าน · token `cp_…`) | ลูกค้าที่ได้รับเชิญ — **ไม่ได้ไล่การกระทำในเอกสารนี้** |

## 2. การกระทำของผู้ใช้ทีละหน้า

คอลัมน์ "ง ส บ" = เงิน · สิทธิ์/การเข้าถึง · ข้อมูลส่วนบุคคล · แถวที่หน้า = หลายรหัส คือคอมโพเนนต์เดียวที่ฝังหลายหน้า (นับครั้งเดียว)
ไม่นับ: ลิงก์นำทางล้วน ๆ · ปุ่ม "ยกเลิก/ปิด" · การย่อ/ขยาย · server action ที่ไม่พบปุ่มเรียกใน UI (`updateActivityAction` `R/activities/_components/actions.ts:106` · `setCollaboratorsAction` `M/deals-actions.ts:202` · ชุด v1 เดิมใน `M/actions.ts`)

| # | หน้า | การกระทำ (ป้ายบนจอ) | server action / ฟังก์ชัน (ไฟล์:บรรทัด) | เปลี่ยนข้อมูล | เงิน/สิทธิ์/ข้อมูลบุคคล | หมายเหตุ |
|---|---|---|---|---|---|---|
| A001 | P00 | ดูภาพรวม (KPI · ดีลของฉัน · งานวันนี้ · อันดับทีม · แหล่งที่มา) | `M/home-data.ts (อ่าน)` | ไม่ | - | ไม่มี op "home" ตรงตัว ต้องประกอบจาก reports.get + deals.list + activities.due.list |
| A002 | P00 | ค้นดีล ผู้ติดต่อ บริษัท | `C/home/HomeFilters.tsx:43 (GET form)` | ไม่ | บ |  |
| A003 | P00 | กรอง ผู้ดูแล / ช่วงเวลา | `C/home/HomeFilters.tsx:60` | ไม่ | - |  |
| A004 | P00 | เปิดมุมมองที่บันทึกไว้ | `C/home/HomeFilters.tsx:105` | ไม่ | - | มุมมองที่บันทึก (CrmView) ไม่มี REST |
| A005 | P00 | เลือกเทมเพลตธุรกิจ → "ใช้แบบนี้" | `M/templates-actions.ts:40 applyBusinessTemplateAction` | ใช่ | - | ครั้งแรกเท่านั้น (OWNER/ผู้มี crm.settings.manage) |
| A006 | P00 | "ไม่ใช้เทมเพลต" | `M/templates-actions.ts:58 skipBusinessTemplateAction` | ใช่ | - |  |
| A007 | P00 | "โอนดีลเป็นกลุ่ม" — ดีลที่ไม่มีผู้ดูแล (เลือกผู้รับ + เหตุผล) | `M/deals-actions.ts:237 bulkReassignAction` | ใช่ | ส | REST ทำได้ทีละดีล |
| A008 | P00 | AI "ถามผู้ช่วย" — ดีลเสี่ยงเดือนนี้ | `R/_actions/ai.ts:40 runAssistAction(home.atRisk)` | ไม่ | - |  |
| A009 | P01 | ดูกระดานดีล (คอลัมน์ต่อขั้น) | `M/deals.ts (อ่าน)` | ไม่ | ง |  |
| A010 | P01 | ดูตารางดีล + กรอง (ชื่อ/ผู้ดูแล/ทีม/ขั้น/วันปิด/นิ่ง/แท็ก/ฟิลด์กำหนดเอง) + เรียง + หน้าถัดไป | `R/deals/page.tsx:239` | ไม่ | ง |  |
| A011 | P01 | ดูพยากรณ์ (จัดกลุ่ม เดือน/… · หมวดพยากรณ์) | `R/deals/page.tsx:406` | ไม่ | ง |  |
| A012 | P01 | ลากการ์ดย้ายขั้น (drag) | `M/deals-actions.ts:92 moveDealAction` | ใช่ | ง | R/deals/_components/DealBoard.tsx:134 |
| A013 | P01 | ปิดดีลเป็น "แพ้" (เลือกเหตุผลที่แพ้ + โน้ต) | `M/deals-actions.ts:92 moveDealAction` | ใช่ | - | DealMoveDialogs.tsx:229 |
| A014 | P01 | กรอกข้อมูลที่ขั้นบังคับ แล้วย้าย | `M/deals-actions.ts:92 moveDealAction` | ใช่ | - | DealMoveDialogs.tsx:286 (409 stage_requirements) |
| A015 | P01 | "เปิดดีลใหม่" (ออกจากชนะ/แพ้ · ยืนยัน + เหตุผล) | `M/deals-actions.ts:103 reopenDealAction` | ใช่ | ส | REST ไม่มี op reopen แยก — deals.move ออกจาก WON/LOST = เปิดใหม่ (deals.ts:841) |
| A016 | P01 | เลือกหลายดีล → "ย้ายขั้น" | `M/deals-actions.ts:224 bulkMoveAction` | ใช่ | - | REST ทีละดีล |
| A017 | P01 | เลือกหลายดีล → "โอนผู้ดูแล" | `M/deals-actions.ts:237 bulkReassignAction` | ใช่ | ส | REST ทีละดีล |
| A018 | P01 | เลือกหลายดีล → "ติดแท็ก" | `M/deals-actions.ts:248 bulkTagAction` | ใช่ | - | REST ทีละดีล |
| A019 | P01 | "ส่งออก CSV" ดีล | `M/deals-actions.ts:259 exportDealsAction` | ไม่ | ง บ | ไม่มี deals.export ใน REST |
| A020 | P01 | "บันทึกมุมมองนี้" | `M/views-actions.ts:39 createCrmViewAction` | ใช่ | - |  |
| A021 | P01 | "ลบมุมมอง" | `M/views-actions.ts:55 deleteCrmViewAction` | ใช่ | - |  |
| A022 | P02 | ค้นผู้ติดต่อหลัก / บริษัทของผู้ติดต่อ | `M/deals-actions.ts:269,279` | ไม่ | บ |  |
| A023 | P02 | "บันทึก" เปิดดีลใหม่ | `M/deals-actions.ts:75 createDealAction` | ใช่ | ง |  |
| A024 | P03 | ดูดีล 360 (หัว · ขั้น · รายการสินค้า · เอกสาร · กิจกรรม · ไฟล์ · วัตถุที่ผูก) | `M/deals.ts getDeal360` | ไม่ | ง บ |  |
| A025 | P03 | แก้ชื่อดีล | `M/deals-actions.ts:125 updateDealAction` | ใช่ | - |  |
| A026 | P03 | แก้มูลค่าดีล | `M/deals-actions.ts:125 updateDealAction` | ใช่ | ง |  |
| A027 | P03 | แก้วันปิดคาด | `M/deals-actions.ts:125 updateDealAction` | ใช่ | - |  |
| A028 | P03 | เปลี่ยนผู้ดูแลดีล | `M/deals-actions.ts:169 reassignDealAction` | ใช่ | ส |  |
| A029 | P03 | ตั้งหมวดพยากรณ์ | `M/deals-actions.ts:180 setForecastCategoryAction` | ใช่ | - |  |
| A030 | P03 | ตั้ง "ขั้นถัดไป" | `M/deals-actions.ts:191 setNextStepAction` | ใช่ | - |  |
| A031 | P03 | แก้รายการสินค้า + ส่วนลด → "บันทึก" | `M/deals-actions.ts:136 setLinesAction` | ใช่ | ง |  |
| A032 | P03 | "ออกใบเสนอราคา" | `M/deals-actions.ts:147 issueQuotationAction` | ใช่ | ง |  |
| A033 | P03 | "ออกใบแจ้งหนี้" | `M/deals-actions.ts:158 issueInvoiceAction` | ใช่ | ง |  |
| A034 | P03 | ปุ่มขั้น (ย้ายขั้น/ชนะ) และ "แพ้ (ระบุเหตุผล)" | `M/deals-actions.ts:92 moveDealAction` | ใช่ | ง |  |
| A035 | P03 | "เปิดดีลใหม่" | `M/deals-actions.ts:103 reopenDealAction` | ใช่ | ส |  |
| A036 | P03 | เมนู ⋯ → ย้ายไป pipeline อื่น | `M/deals-actions.ts:114 changePipelineAction` | ใช่ | - |  |
| A037 | P03 | เมนู ⋯ → "ลบดีลนี้" (ยืนยัน + เหตุผล) | `M/deals-actions.ts:213 deleteDealAction` | ใช่ | ส | op ชนิด danger — ไม่เป็น AI tool |
| A038 | P03,P09 | "โทร" (tel:) แล้ว "บันทึกสาย" (ผล · ทิศทาง · ระยะเวลา · โน้ต · งานถัดไป) | `M/calls-actions.ts:92 logCallAction` | ใช่ | บ | REST บันทึกเป็นกิจกรรม CALL ได้ แต่แนบไฟล์เสียงไม่ได้ · มือถือมี /api/mobile/crm/call-log |
| A039 | P03,P09 | แนบไฟล์เสียงของสาย + "ถอดเสียง/สรุปด้วย AI" | `M/calls-actions.ts:121 transcribeCallAction` | ใช่ | บ | ไฟล์เสียง = ข้อมูลส่วนบุคคล |
| A040 | P03,P09 | "บันทึกผลนี้" (รับสรุป AI ของสาย) | `M/calls-actions.ts:131 acceptCallAiAction` | ใช่ | - |  |
| A041 | P03,P09 | "ไม่ใช้ผลนี้" (ทิ้งสรุป AI ของสาย) | `M/calls-actions.ts:146 rejectCallAiAction` | ใช่ | - |  |
| A042 | P03,P09 | "ฟังไฟล์เสียง" | `M/calls-actions.ts:172 getRecordingAction` | ไม่ | บ |  |
| A043 | P03,P09 | ลบไฟล์บันทึกเสียง (ยืนยัน + เหตุผล) | `M/calls-actions.ts:156 removeRecordingAction` | ใช่ | บ |  |
| A044 | P03,P09,P14,P20 | "โน้ต" / "บันทึกกิจกรรม" จากหน้า 360 | `R/activities/_components/actions.ts:64 logActivityAction` | ใช่ | - |  |
| A045 | P03,P09,P14,P20 | แนบไฟล์ (อัปโหลด) | `R/activities/_components/actions.ts:152 attachFileAction` | ใช่ | บ | ไม่มี op ไฟล์ใน REST CRM |
| A046 | P03,P09,P14,P20 | ลบไฟล์แนบ | `R/activities/_components/actions.ts:173 removeFileAction` | ใช่ | - |  |
| A047 | P03 | AI "สรุปดีล" | `R/_actions/ai.ts:40 runAssistAction(deal.summary)` | ไม่ | - |  |
| A048 | P03 | AI "ทำไมเสี่ยง" | `R/_actions/ai.ts:40 runAssistAction(deal.risk)` | ไม่ | - |  |
| A049 | P03 | AI "เสนอขั้นถัดไป" (ได้ข้อเสนอ) | `R/_actions/ai.ts:40 runAssistAction(deal.nextStep)` | ใช่ | - |  |
| A050 | P03 | AI "ร่างอีเมลติดตาม" + คัดลอกร่าง | `R/_actions/ai.ts:40 runAssistAction(deal.draftEmail)` | ไม่ | บ |  |
| A051 | P03,P09,P14 | การ์ดข้อเสนอ AI: "ยืนยัน" / แก้ก่อนยืนยัน | `R/_actions/ai.ts:52 confirmAssistProposalAction` | ใช่ | ส | ทางมือถือ = /api/mobile/proposals/confirm (ไม่ใช่ /api/v1/crm) |
| A052 | P03,P09,P14 | การ์ดข้อเสนอ AI: "ยกเลิก" | `R/_actions/ai.ts:64 cancelAssistProposalAction` | ใช่ | - | ทางมือถือ = /api/mobile/proposals/reject |
| A053 | P04 | ดู pipeline ทั้งหมด (ขั้น · จำนวนดีล) | `R/pipelines/page.tsx` | ไม่ | - |  |
| A054 | P05 | ดูรายการกิจกรรม + กรอง (ของฉัน/ทีม · ชนิด · เป้าหมาย) + หน้าถัดไป | `R/activities/page.tsx:122` | ไม่ | บ |  |
| A055 | P05 | "บันทึกกิจกรรม" (ชนิด · เรื่อง · เวลา · ผู้เข้าร่วม · งานถัดไป · @กล่าวถึง) | `R/activities/_components/actions.ts:64 logActivityAction` | ใช่ | - |  |
| A056 | P05 | ค้นเป้าหมายของกิจกรรม (ผู้ติดต่อ/บริษัท/ดีล) | `R/activities/_components/actions.ts:185 searchActivityTargetsAction` | ไม่ | บ |  |
| A057 | P05,P03,P09,P14 | ปักหมุด / เลิกปักหมุดโน้ต | `R/activities/_components/actions.ts:117 setPinnedAction` | ใช่ | - |  |
| A058 | P05,P03,P09,P14 | "เสร็จ" (ปิดงาน) | `R/activities/_components/actions.ts:84 completeActivityAction` | ใช่ | - |  |
| A059 | P05,P03,P09,P14 | "เลื่อน" (เลื่อนนัด/กำหนดส่ง) | `R/activities/_components/actions.ts:95 rescheduleActivityAction` | ใช่ | - |  |
| A060 | P05,P03,P09,P14 | "เปิดการ์ดงาน" (เลือกบอร์ด) | `R/activities/_components/actions.ts:140 openTaskCardAction` | ใช่ | - |  |
| A061 | P05,P03,P09,P14 | "ลบ" กิจกรรม (ยืนยัน + เหตุผล) | `R/activities/_components/actions.ts:128 deleteActivityAction` | ใช่ | - | danger — ไม่เป็น AI tool |
| A062 | P06 | ดูปฏิทิน วัน/สัปดาห์/เดือน · ของฉัน/ทีม · วันนี้/ก่อนหน้า/ถัดไป | `R/calendar/page.tsx:77` | ไม่ | - |  |
| A063 | P07 | ดูรายชื่อผู้ติดต่อ + กรอง + หน้าถัดไป | `R/contacts/page.tsx:273` | ไม่ | บ | ไม่เป็น AI tool (ใช้ crm_search แทน) |
| A064 | P07 | "บันทึกมุมมองนี้" | `M/views-actions.ts:39 createCrmViewAction` | ใช่ | - |  |
| A065 | P07 | "ลบมุมมอง" | `M/views-actions.ts:55 deleteCrmViewAction` | ใช่ | - |  |
| A066 | P07 | เลือกหลายคน → "โอนให้ผู้ดูแลคนใหม่" (ยืนยัน + เหตุผล) | `M/contacts-actions.ts:175 bulkAssignAction` | ใช่ | ส บ | REST ทีละคน |
| A067 | P07 | "ส่งออก CSV" (ยืนยัน + เหตุผล) | `M/contacts-actions.ts:258 exportContactsAction` | ไม่ | บ | คีย์ crm.admin เท่านั้น · ไม่เป็น AI tool |
| A068 | P07 | "นำเข้า CSV" (แผ่นย่อ) | `M/contacts-actions.ts:232 importContactsAction` | ใช่ | บ |  |
| A069 | P07 | เลือกหลายคน → "ใส่เข้าลำดับ" (ยืนยัน + เหตุผล) | `R/settings/sequences/actions.ts:139 bulkEnrollContactsAction` | ใช่ | บ | danger — ไม่เป็น AI tool |
| A070 | P07 | "สแกนนามบัตร" (อัปโหลดรูป) | `M/calls-actions.ts:181 scanBusinessCardAction` | ใช่ | บ | มือถือมี /api/mobile/crm/scan-card |
| A071 | P07 | ผลสแกน → "เพิ่มเป็นผู้ติดต่อ" | `M/calls-actions.ts:193 acceptLeadProposalAction` | ใช่ | บ | มือถือมี …/accept |
| A072 | P07 | ผลสแกน → "ทิ้งผลนี้" | `M/calls-actions.ts:205 rejectLeadProposalAction` | ใช่ | - | มือถือมี …/reject |
| A073 | P08 | ค้นบริษัทให้ผู้ติดต่อใหม่ | `M/contacts-actions.ts:279 searchCompaniesAction` | ไม่ | - |  |
| A074 | P08 | "บันทึก" ผู้ติดต่อใหม่ (+ "ไม่ใช่คนเดียวกัน — บันทึกต่อ" เมื่อเจอซ้ำ) | `M/contacts-actions.ts:76 createContactAction` | ใช่ | บ |  |
| A075 | P09 | ดูผู้ติดต่อ 360 (ข้อมูล · คะแนน · ดีล · กิจกรรม · อีเมล · เว็บ · ไฟล์ · การเชื่อมต่อ) | `M/contacts.ts getContact360` | ไม่ | บ |  |
| A076 | P09 | เมนู … → "แก้ไขข้อมูลติดต่อ" (+ ย้ายบริษัทหลัก) | `M/contacts-actions.ts:96 updateContactAction` | ใช่ | บ |  |
| A077 | P09 | เมนู … → "เปลี่ยนผู้ดูแล" | `M/contacts-actions.ts:164 assignContactAction` | ใช่ | ส |  |
| A078 | P09 | เมนู … → "ขั้น / สถานะ lead" | `M/contacts-actions.ts:107 setStatusAction` | ใช่ | - |  |
| A079 | P09 | เมนู … → "แท็ก" | `M/contacts-actions.ts:119 setTagsAction` | ใช่ | - |  |
| A080 | P09 | เมนู … → "รวมกับผู้ติดต่อที่ซ้ำ" (เลือกค่าต่อฟิลด์ · ยืนยัน + เหตุผล) | `M/contacts-actions.ts:216 mergeContactsAction` | ใช่ | บ | danger — ไม่เป็น AI tool |
| A081 | P09 | เมนู … → "เก็บถาวร" / "กู้คืนผู้ติดต่อ" | `M/contacts-actions.ts:186 archiveContactAction` | ใช่ | บ | danger · REST ไม่มี op กู้คืน |
| A082 | P09 | "แปลง lead" (สร้างบริษัท/ดีลพร้อมกัน) | `M/contacts-actions.ts:199 convertContactAction` | ใช่ | - |  |
| A083 | P09 | ติ๊ก "ไม่รับข่าวสาร" | `M/contacts-actions.ts:130 setOptOutAction` | ใช่ | บ |  |
| A084 | P09 | ติ๊ก "ไม่ให้ติดตามการเปิดอ่าน/กดลิงก์" | `M/contacts-actions.ts:142 setTrackingOptOutAction` | ใช่ | บ |  |
| A085 | P09 | ความยินยอมรายช่องทาง "ให้" / "ถอน" | `M/contacts-actions.ts:153 setConsentAction` | ใช่ | บ | PDPA — ไม่มี REST ใน CRM |
| A086 | P09 | "ดูเหตุผลคะแนนทั้งหมด" | `C/scoring/ContactScoreBadge.tsx:44` | ไม่ | - |  |
| A087 | P09 | "ใส่เข้าลำดับ" (เลือกลำดับ · แทนของเดิม) | `R/settings/sequences/actions.ts:117 enrollContactAction` | ใช่ | - |  |
| A088 | P09 | "ส่งออกข้อมูลของผู้ติดต่อนี้" (ไฟล์ JSON) | `M/privacy-actions.ts:73 exportContactAction` | ไม่ | บ | สิทธิ์เจ้าของข้อมูล (PDPA) |
| A089 | P09 | "ลบข้อมูลส่วนบุคคล" (ยืนยัน + เหตุผล) | `M/privacy-actions.ts:45 eraseContactAction` | ใช่ | บ ส | ย้อนกลับไม่ได้ |
| A090 | P09 | AI "ทำไมคะแนนร้อน" | `R/_actions/ai.ts:40 runAssistAction(contact.whyHot)` | ไม่ | - |  |
| A091 | P09 | AI "ร่างข้อความปิดการขาย" | `R/_actions/ai.ts:40 runAssistAction(contact.closingMessage)` | ไม่ | บ |  |
| A092 | P10 | เลือกไฟล์ CSV → จับคู่คอลัมน์ → เลือกวิธีเมื่อซ้ำ → "นำเข้า" | `M/contacts-actions.ts:232 importContactsAction` | ใช่ | บ | R/contacts/_components/ContactImportPanel.tsx:77 |
| A093 | P11 | ดูคู่ผู้ติดต่อที่น่าจะซ้ำ | `R/contacts/duplicates/page.tsx` | ไม่ | บ |  |
| A094 | P11 | "รวม" (เลือกตัวที่เก็บ + ค่าต่อฟิลด์ · ยืนยัน + เหตุผล) | `M/contacts-actions.ts:216 mergeContactsAction` | ใช่ | บ | R/_components/MergePairSheet.tsx:57 |
| A095 | P12 | ดูรายชื่อบริษัท + กรอง + หน้า | `R/companies/page.tsx:194` | ไม่ | - | ไม่เป็น AI tool (ใช้ crm_search) |
| A096 | P12 | "บันทึกมุมมองนี้" | `M/views-actions.ts:39 createCrmViewAction` | ใช่ | - |  |
| A097 | P12 | "ลบมุมมอง" | `M/views-actions.ts:55 deleteCrmViewAction` | ใช่ | - |  |
| A098 | P12 | "นำเข้า CSV" บริษัท | `M/companies-actions.ts:272 importCompaniesAction` | ใช่ | - | ไม่มี companies.import ใน REST |
| A099 | P12 | "ส่งออก CSV" บริษัท | `M/companies-actions.ts:286 exportCompaniesAction` | ไม่ | - | ไม่มี companies.export ใน REST |
| A100 | P13 | "บันทึก" บริษัทใหม่ (+ เลือกบริษัทแม่) | `M/companies-actions.ts:88 createCompanyAction` | ใช่ | - |  |
| A101 | P13 | เจอบริษัทที่เก็บถาวรไว้ → "กู้คืน" (ยืนยัน + เหตุผล) | `M/companies-actions.ts:239 restoreCompanyAction` | ใช่ | - |  |
| A102 | P14 | ดูบริษัท 360 (ผู้ติดต่อ · ดีล · เอกสาร/ยอดค้าง · กิจกรรม · พอร์ทัล) | `M/companies.ts getCompany360` | ไม่ | ง บ |  |
| A103 | P14 | เมนู … → "แก้ไขข้อมูลบริษัท" | `M/companies-actions.ts:111 updateCompanyAction` | ใช่ | - |  |
| A104 | P14 | เมนู … → "เปลี่ยนผู้ดูแล" | `M/companies-actions.ts:146 setOwnerAction` | ใช่ | ส |  |
| A105 | P14 | เมนู … → "ตั้งบริษัทแม่" | `M/companies-actions.ts:157 setParentAction` | ใช่ | - | REST ตั้ง parentCompanyId ได้ตอนสร้างเท่านั้น |
| A106 | P14 | เมนู … → "รวมกับบริษัทที่ซ้ำ" | `M/companies-actions.ts:218 mergeCompaniesAction` | ใช่ | - | danger — ไม่เป็น AI tool |
| A107 | P14 | เมนู … → "เก็บถาวร" (ยืนยัน + เหตุผล) | `M/companies-actions.ts:122 archiveCompanyAction` | ใช่ | - | danger — ไม่เป็น AI tool |
| A108 | P14 | "แก้ขั้นเป็น ลูกค้าเป้าหมาย" (แก้ lifecycle) | `M/companies-actions.ts:135 setCompanyLifecycleAction` | ใช่ | - |  |
| A109 | P14 | "เพิ่มผู้ติดต่อ" เข้าบริษัท (บทบาท · ตำแหน่ง · เป็นหลัก) | `M/companies-actions.ts:169 addContactAction` | ใช่ | - |  |
| A110 | P14 | เปลี่ยนบทบาทของผู้ติดต่อในบริษัท | `M/companies-actions.ts:206 setRoleAction` | ใช่ | - | ไม่ได้ยืนยันว่า contacts.add ทับแถวเดิมได้ |
| A111 | P14 | "เป็นผู้ติดต่อหลัก" | `M/companies-actions.ts:195 setPrimaryAction` | ใช่ | - | เช่นเดียวกัน |
| A112 | P14 | "ออกจากบริษัท" | `M/companies-actions.ts:184 removeContactAction` | ใช่ | - |  |
| A113 | P14 | "เชิญเข้าพอร์ทัล" | `M/portal-actions.ts:39 inviteToPortalAction` | ใช่ | ส บ |  |
| A114 | P14 | "ถอนสิทธิ์" พอร์ทัล | `M/portal-actions.ts:54 revokePortalAccessAction` | ใช่ | ส | danger — ไม่เป็น AI tool |
| A115 | P14 | คำขอจากพอร์ทัล "อนุมัติ" / "ไม่อนุมัติ" | `M/portal-actions.ts:66 decidePortalRequestAction` | ใช่ | ส |  |
| A116 | P14 | AI "สรุปบริษัท" | `R/_actions/ai.ts:40 runAssistAction(company.summary)` | ไม่ | - |  |
| A117 | P14 | AI "โอกาสต่อยอด" | `R/_actions/ai.ts:40 runAssistAction(company.upsell)` | ไม่ | - |  |
| A118 | P15 | ดูคู่บริษัทที่น่าจะซ้ำ | `R/companies/duplicates/page.tsx` | ไม่ | - |  |
| A119 | P15 | "รวม" บริษัท (เลือกค่าต่อฟิลด์ · ยืนยัน + เหตุผล) | `M/companies-actions.ts:218 mergeCompaniesAction` | ใช่ | - |  |
| A120 | P16 | ดูกล่องจดหมาย + "ค้นหา" + กล่อง "ยังไม่จับคู่" | `C/emails/EmailInbox.tsx:53` | ไม่ | บ |  |
| A121 | P16,P17 | เขียน/ตอบอีเมล → "ส่ง" (ผู้รับ · หัวข้อ · เนื้อหา · แม่แบบ) | `M/emails-actions.ts:61 sendCrmEmailAction` | ใช่ | บ |  |
| A122 | P16,P17 | แนบไฟล์ในอีเมล | `M/emails-actions.ts:61 sendCrmEmailAction` | ใช่ | บ | sendInput ของ REST ไม่มี attachments (C/emails/EmailComposer.tsx:91) |
| A123 | P16,P17 | ตั้งเวลาส่ง | `M/emails-actions.ts:61 sendCrmEmailAction` | ใช่ | บ |  |
| A124 | P16,P17 | เลือกแม่แบบอีเมลมาเติม | `M/emails-actions.ts:265 getCrmEmailTemplateAction` | ไม่ | - |  |
| A125 | P16 | การ์ด "การส่งของฉัน" (ชื่อผู้ส่ง · ลายเซ็น) → "บันทึก" | `M/emails-actions.ts:176 saveCrmEmailUserSettingAction` | ใช่ | บ | ไม่เป็น AI tool |
| A126 | P17 | ดูเธรดอีเมล | `C/emails/EmailThread.tsx` | ไม่ | บ |  |
| A127 | P17 | เปิด/ดาวน์โหลดไฟล์แนบของอีเมล | `M/emails-actions.ts:118 crmEmailAttachmentUrlAction` | ไม่ | บ |  |
| A128 | P17 | จับคู่อีเมลที่ยังไม่จับคู่กับผู้ติดต่อ ("ค้นหา" → เลือก) | `M/emails-actions.ts:140 attachCrmEmailToContactAction` | ใช่ | บ |  |
| A129 | P18 | ดูสารบัญ "ข้อมูลกำหนดเอง" | `R/objects/page.tsx` | ไม่ | - |  |
| A130 | P19 | ดูรายการของวัตถุ + "กรอง" + มุมมอง + หน้า | `R/objects/[key]/page.tsx:141` | ไม่ | บ |  |
| A131 | P19 | "เพิ่ม" รายการ | `M/objects-actions.ts:302 createRecordAction` | ใช่ | - |  |
| A132 | P19 | "นำเข้า CSV" รายการ | `M/objects-actions.ts:350 importRecordsAction` | ใช่ | - |  |
| A133 | P19 | "บันทึกมุมมอง" (ส่วนตัว/ทีม) | `M/objects-actions.ts:373 saveObjectViewAction` | ใช่ | - |  |
| A134 | P19 | เปลี่ยนชื่อมุมมอง | `M/objects-actions.ts:441 renameObjectViewAction` | ใช่ | - |  |
| A135 | P19 | ลบมุมมอง | `M/objects-actions.ts:457 deleteObjectViewAction` | ใช่ | - |  |
| A136 | P20 | ดูรายการเดี่ยว (ฟิลด์ · ไฟล์ · กิจกรรม) | `R/objects/[key]/[recordId]/page.tsx` | ไม่ | บ |  |
| A137 | P20 | "แก้ไขข้อมูล" → "บันทึก" | `M/objects-actions.ts:322 updateRecordAction` | ใช่ | - |  |
| A138 | P20 | "เก็บถาวร" รายการ | `M/objects-actions.ts:338 archiveRecordAction` | ใช่ | - |  |
| A139 | P22 | ดูรายงาน 8 แท็บ (ภาพรวม · พยากรณ์ · กรวย · พนักงาน · กิจกรรม · เหตุผลแพ้ · แหล่งที่มา · คะแนน) + กรอง งวด/ทีม/pipeline | `C/reports/ReportsView.tsx:393` | ไม่ | ง |  |
| A140 | P22 | "ส่งออก CSV" รายงาน (เริ่มงาน → รอ → ดาวน์โหลด) | `R/reports/reports-actions.ts:43,55` | ไม่ | ง | + reports.export.get · ไม่เป็น AI tool |
| A141 | P22 | "ส่งรายงานตามรอบ" → "บันทึก" (ความถี่ · ผู้รับ) | `R/reports/reports-actions.ts:72 saveCrmReportScheduleAction` | ใช่ | - |  |
| A142 | P22 | ลบรอบส่งรายงาน | `R/reports/reports-actions.ts:93 deleteCrmReportScheduleAction` | ใช่ | - |  |
| A143 | P23 | ดู "คอมมิชชันของฉัน" | `C/commissions/CrmMyCommissions.tsx` | ไม่ | ง |  |
| A144 | P24 | สลับรุ่นหน้าจอ CRM (v1 ↔ v2) | `M/switch-actions.ts:20 setCrmUiVersionAction` | ใช่ | ส | settings.set ของ REST รับแค่ chatToLead/bridgesEnabled |
| A145 | P24 | ผูกห้องแชทของทีม → "บันทึก" | `R/_actions/ai.ts:75 setTeamRoomAction` | ใช่ | - |  |
| A146 | P24 | "เลิกผูก" ห้องแชทของทีม | `R/_actions/ai.ts:75 setTeamRoomAction` | ใช่ | - |  |
| A147 | P24 | ระยะเก็บข้อมูล (วันเก็บไฟล์ส่งออก · เดือนเก็บ lead) → "บันทึก" | `M/privacy-actions.ts:127 saveRetentionAction` | ใช่ | บ ส |  |
| A148 | P24 | "ขอไฟล์ CSV" / "ขอไฟล์ JSON" (ส่งออกทั้งร้าน · เหตุผล) | `M/privacy-actions.ts:91 startTenantExportAction` | ใช่ | บ ส |  |
| A149 | P24 | "ดูสถานะล่าสุด" / "ดาวน์โหลด" ไฟล์ส่งออกทั้งร้าน | `M/privacy-actions.ts:104,113` | ไม่ | บ |  |
| A150 | P25 | "สร้าง pipeline" (ชื่อ + เทมเพลตขั้น) | `M/pipelines-actions.ts:63 createPipelineAction` | ใช่ | - |  |
| A151 | P25 | เปลี่ยนชื่อ pipeline | `M/pipelines-actions.ts:75 updatePipelineAction` | ใช่ | - |  |
| A152 | P25 | "ตั้งเป็นค่าเริ่มต้น" | `M/pipelines-actions.ts:75 updatePipelineAction` | ใช่ | - |  |
| A153 | P25 | ตั้งขั้นเมื่อใบเสนอราคาถูกตอบรับ/ปฏิเสธ | `M/pipelines-actions.ts:75 updatePipelineAction` | ใช่ | - |  |
| A154 | P25 | "เก็บถาวร" pipeline (ยืนยัน + เหตุผล) | `M/pipelines-actions.ts:86 archivePipelineAction` | ใช่ | - |  |
| A155 | P25 | "กู้คืน" pipeline | `M/pipelines-actions.ts:97 restorePipelineAction` | ใช่ | - |  |
| A156 | P26 | "เพิ่มขั้น" | `M/pipelines-actions.ts:108 addStageAction` | ใช่ | - |  |
| A157 | P26 | แก้ขั้น (ชื่อ · ชนิด · % · วันนิ่ง · ฟิลด์บังคับ) → "บันทึก" | `M/pipelines-actions.ts:123 updateStageAction` | ใช่ | - |  |
| A158 | P26 | "ขึ้น" / "ลง" เรียงขั้น | `M/pipelines-actions.ts:134 reorderStagesAction` | ใช่ | - |  |
| A159 | P26 | "ลบ" ขั้น | `M/pipelines-actions.ts:145 deleteStageAction` | ใช่ | - |  |
| A160 | P27 | "เพิ่ม" เหตุผลที่แพ้ | `M/lost-reasons-actions.ts:39 createLostReasonAction` | ใช่ | - |  |
| A161 | P27 | แก้ชื่อเหตุผลที่แพ้ | `M/lost-reasons-actions.ts:52 updateLostReasonAction` | ใช่ | - |  |
| A162 | P27 | เปิด/ปิดใช้เหตุผลที่แพ้ | `M/lost-reasons-actions.ts:52 updateLostReasonAction` | ใช่ | - |  |
| A163 | P28 | ตั้งการมองเห็น (บทบาท × ชนิดข้อมูล) | `R/settings/visibility/actions.ts:41 setVisibilityPolicyAction` | ใช่ | ส |  |
| A164 | P28 | กลับไปใช้ค่าเริ่มต้น | `R/settings/visibility/actions.ts:66 removeVisibilityPolicyAction` | ใช่ | ส |  |
| A165 | P28 | "เพิ่มการตั้งทับ" (ต่อทีม/pipeline) | `R/settings/visibility/actions.ts:41 setVisibilityPolicyAction` | ใช่ | ส |  |
| A166 | P28 | ลบการตั้งทับ | `R/settings/visibility/actions.ts:66 removeVisibilityPolicyAction` | ใช่ | ส |  |
| A167 | P29 | "สร้าง" วัตถุกำหนดเอง (จากเทมเพลต/เปล่า) | `M/objects-actions.ts:86 createObjectAction` | ใช่ | - |  |
| A168 | P29 | "แก้ไข" วัตถุ | `M/objects-actions.ts:115 updateObjectAction` | ใช่ | - |  |
| A169 | P29 | "เก็บถาวร" วัตถุ (พิมพ์ key + เหตุผล) | `M/objects-actions.ts:145 archiveObjectAction` | ใช่ | - |  |
| A170 | P29 | กู้คืนวัตถุ | `M/objects-actions.ts:157 restoreObjectAction` | ใช่ | - |  |
| A171 | P29 | เพิ่มหมวดฟิลด์ | `M/objects-actions.ts:187 createObjectSectionAction` | ใช่ | - |  |
| A172 | P29 | แก้หมวดฟิลด์ | `M/objects-actions.ts:201 updateObjectSectionAction` | ใช่ | - |  |
| A173 | P29 | เรียงหมวดฟิลด์ | `M/objects-actions.ts:212 reorderObjectSectionsAction` | ใช่ | - |  |
| A174 | P29 | ลบหมวดฟิลด์ | `M/objects-actions.ts:223 deleteObjectSectionAction` | ใช่ | - |  |
| A175 | P29 | เพิ่มฟิลด์ (ชนิด · ตัวเลือก · บังคับ) | `M/objects-actions.ts:234 createObjectFieldAction` | ใช่ | - |  |
| A176 | P29 | แก้ฟิลด์ | `M/objects-actions.ts:253 updateObjectFieldAction` | ใช่ | - |  |
| A177 | P29 | เรียงฟิลด์ | `M/objects-actions.ts:264 reorderObjectFieldsAction` | ใช่ | - |  |
| A178 | P29 | เก็บฟิลด์ | `M/objects-actions.ts:275 archiveObjectFieldAction` | ใช่ | - |  |
| A179 | P29 | กู้คืนฟิลด์ | `M/objects-actions.ts:286 restoreObjectFieldAction` | ใช่ | - |  |
| A180 | P30 | "สร้างคีย์" API (ชุดสิทธิ์ · ตัวกรอง · วันหมดอายุ) | `R/settings/api/actions.ts:69 createCrmApiKeyAction` | ใช่ | ส | ข้อมูลรับรอง |
| A181 | P30 | "เพิกถอน" คีย์ | `R/settings/api/actions.ts:102 revokeCrmApiKeyAction` | ใช่ | ส |  |
| A182 | P30 | "เพิ่ม URL" webhook → "บันทึกปลายทาง" | `R/settings/api/actions.ts:126 createCrmWebhookAction` | ใช่ | ส |  |
| A183 | P30 | "พักไว้" / เปิด webhook | `R/settings/api/actions.ts:150 toggleCrmWebhookAction` | ใช่ | - |  |
| A184 | P30 | ลบ webhook | `R/settings/api/actions.ts:174 deleteCrmWebhookAction` | ใช่ | - |  |
| A185 | P31 | ดูกฎอัตโนมัติ + บันทึกการทำงาน | `C/automation/CrmAutomationBuilder.tsx` | ไม่ | - |  |
| A186 | P31 | สร้างกฎ (เมื่อ… ถ้า… ให้ทำ… · รอ · เงื่อนไข) → "บันทึกกฎ" | `R/settings/automation/actions.ts:47 createCrmRuleAction` | ใช่ | - |  |
| A187 | P31 | "แก้" กฎ → "บันทึกกฎ" | `R/settings/automation/actions.ts:59 updateCrmRuleAction` | ใช่ | - |  |
| A188 | P31 | เปิด/ปิดกฎ | `R/settings/automation/actions.ts:71 toggleCrmRuleAction` | ใช่ | - |  |
| A189 | P31 | "ลบ" กฎ (เหตุผล) | `R/settings/automation/actions.ts:83 deleteCrmRuleAction` | ใช่ | - |  |
| A190 | P31 | "ทดลองรัน" | `R/settings/automation/actions.ts:95 dryRunCrmRuleAction` | ไม่ | - |  |
| A191 | P31 | "ใช้กฎเริ่มต้น 6 กฎ" | `R/settings/automation/actions.ts:109 applyCrmStarterRulesAction` | ใช่ | - |  |
| A192 | P32 | ดูรายการลำดับการติดตาม | `C/sequences/SequenceListView.tsx` | ไม่ | - |  |
| A193 | P32 | "บันทึกลำดับ" (สร้างใหม่) | `R/settings/sequences/actions.ts:79 createSequenceAction` | ใช่ | - |  |
| A194 | P33 | ดูลำดับ + ผู้ที่อยู่ในลำดับ + สถิติ | `R/settings/sequences/[sequenceId]/page.tsx` | ไม่ | บ | + sequences.stats |
| A195 | P33 | แก้ลำดับ (ชื่อ · "เพิ่มขั้น" · "ขึ้น"/"ลง" · เนื้อหาขั้น) → "บันทึก" | `R/settings/sequences/actions.ts:91 updateSequenceAction` | ใช่ | - |  |
| A196 | P33 | "เก็บลำดับ" (ยืนยัน + เหตุผล) | `R/settings/sequences/actions.ts:104 archiveSequenceAction` | ใช่ | - |  |
| A197 | P33 | "พักไว้" ผู้ติดต่อในลำดับ | `R/settings/sequences/actions.ts:177 pauseEnrollmentAction` | ใช่ | - |  |
| A198 | P33 | "เดินต่อ" | `R/settings/sequences/actions.ts:189 resumeEnrollmentAction` | ใช่ | - |  |
| A199 | P33 | "หยุด" ผู้ติดต่อในลำดับ | `R/settings/sequences/actions.ts:165 stopEnrollmentAction` | ใช่ | - |  |
| A200 | P34 | บันทึกวันทำการ | `R/settings/sequences/actions.ts:203 setBusinessDaysAction` | ใช่ | - |  |
| A201 | P34 | "เพิ่มวันหยุด" | `R/settings/sequences/actions.ts:215 addHolidayAction` | ใช่ | - |  |
| A202 | P34 | ลบวันหยุด | `R/settings/sequences/actions.ts:229 removeHolidayAction` | ใช่ | - |  |
| A203 | P34 | นำเข้าวันหยุดราชการของปี | `R/settings/sequences/actions.ts:241 importThaiHolidaysAction` | ใช่ | - |  |
| A204 | P35 | ดูกฎแจก lead | `C/assignment/CrmAssignmentManager.tsx` | ไม่ | - |  |
| A205 | P35 | "เพิ่มกฎ" → "บันทึกกฎ" | `R/settings/assignment/actions.ts:49 createCrmAssignRuleAction` | ใช่ | ส |  |
| A206 | P35 | แก้กฎ → "บันทึกกฎ" | `R/settings/assignment/actions.ts:61 updateCrmAssignRuleAction` | ใช่ | ส |  |
| A207 | P35 | เปิด/ปิดกฎ | `R/settings/assignment/actions.ts:73 toggleCrmAssignRuleAction` | ใช่ | - |  |
| A208 | P35 | ลบกฎ (เหตุผล) | `R/settings/assignment/actions.ts:85 deleteCrmAssignRuleAction` | ใช่ | - |  |
| A209 | P35 | "ขึ้น" / "ลง" เรียงกฎ | `R/settings/assignment/actions.ts:97 reorderCrmAssignRulesAction` | ใช่ | - |  |
| A210 | P35 | ตั้งผู้รับสำรอง | `R/settings/assignment/actions.ts:109 setCrmAssignFallbackAction` | ใช่ | ส |  |
| A211 | P35 | "ทดลอง" แจก lead | `R/settings/assignment/actions.ts:142 simulateCrmAssignAction` | ไม่ | - |  |
| A212 | P36 | บันทึกเส้นทางส่ง/รับ · สำเนา · การติดตามเปิดอ่าน | `M/emails-actions.ts:153 saveCrmEmailSettingsAction` | ใช่ | บ | ไม่เป็น AI tool |
| A213 | P36 | "หมุนกุญแจกล่องขาเข้า" (เหตุผล) | `M/emails-actions.ts:165 rotateCrmInboundKeyAction` | ใช่ | ส | ข้อมูลรับรอง · ไม่เป็น AI tool |
| A214 | P36 | เพิ่มโดเมนผู้ส่ง | `M/emails-actions.ts:193 addCrmEmailDomainAction` | ใช่ | - |  |
| A215 | P36 | ตรวจสถานะโดเมน (DNS) | `M/emails-actions.ts:204 refreshCrmEmailDomainAction` | ใช่ | - |  |
| A216 | P36 | ส่งอีเมลทดสอบ | `M/emails-actions.ts:216 sendCrmEmailTestAction` | ใช่ | - |  |
| A217 | P36 | ทับค่าผู้ส่งต่อผู้ใช้ "แก้ไข" → บันทึก | `M/emails-actions.ts:176 saveCrmEmailUserSettingAction` | ใช่ | บ |  |
| A218 | P36 | "เพิ่มแม่แบบ" / "แก้ไข" แม่แบบ → บันทึก (HTML) | `M/emails-actions.ts:228 saveCrmEmailTemplateAction` | ใช่ | - |  |
| A219 | P36 | ลบแม่แบบ | `M/emails-actions.ts:249 deleteCrmEmailTemplateAction` | ใช่ | - | danger — ไม่เป็น AI tool |
| A220 | P37 | ดูลิงก์ติดตาม + สถิติคลิก | `C/tracking/TrackingSettingsForm.tsx` | ไม่ | - | + tracking.links.stats |
| A221 | P37 | บันทึกการติดตามเว็บ (เปิด/ปิด · แบนเนอร์ยินยอม) + "ดูตัวอย่างแบนเนอร์" | `M/tracking-actions.ts:65 saveCrmTrackingWebAction` | ใช่ | บ |  |
| A222 | P37 | "ตรวจผลกระทบ" โดเมนปลายทาง | `M/tracking-actions.ts:80 previewCrmLinkHostsAction` | ไม่ | - |  |
| A223 | P37 | "บันทึกโดเมนปลายทาง" | `M/tracking-actions.ts:89 saveCrmLinkHostsAction` | ใช่ | - |  |
| A224 | P37 | "สร้างลิงก์" ติดตาม | `M/tracking-actions.ts:100 createCrmTrackedLinkAction` | ใช่ | - |  |
| A225 | P37 | เปิด/"ปิด" ลิงก์ | `M/tracking-actions.ts:114 updateCrmTrackedLinkAction` | ใช่ | - |  |
| A226 | P37 | ลบลิงก์ ("ยืนยันลบ" + เหตุผล) | `M/tracking-actions.ts:129 deleteCrmTrackedLinkAction` | ใช่ | - |  |
| A227 | P37 | QR ของลิงก์ | `M/tracking-actions.ts:140 crmTrackedLinkQrAction` | ไม่ | - |  |
| A228 | P38 | ตั้งปลายทางฟอร์ม (ระบบ CRM · กฎมอบหมาย · คะแนน · กันสแปม) + "รีเฟรชค่า" | `M/tracking-actions.ts:150 saveCrmFormTargetAction` | ใช่ | - |  |
| A229 | P39 | ดูกฎคะแนน | `C/scoring/CrmScoringManager.tsx` | ไม่ | - |  |
| A230 | P39 | สร้างกฎเริ่มต้น | `R/settings/scoring/actions.ts:51 seedCrmScoreRulesAction` | ใช่ | - |  |
| A231 | P39 | เพิ่มกฎคะแนน → "บันทึก" | `R/settings/scoring/actions.ts:62 createCrmScoreRuleAction` | ใช่ | - |  |
| A232 | P39 | แก้กฎคะแนน | `R/settings/scoring/actions.ts:73 updateCrmScoreRuleAction` | ใช่ | - |  |
| A233 | P39 | เปิด/ปิดกฎคะแนน | `R/settings/scoring/actions.ts:84 toggleCrmScoreRuleAction` | ใช่ | - |  |
| A234 | P39 | ลบกฎคะแนน ("ยืนยันลบ" + เหตุผล) | `R/settings/scoring/actions.ts:96 deleteCrmScoreRuleAction` | ใช่ | - |  |
| A235 | P39 | บันทึกระดับคะแนน ร้อน/อุ่น/เย็น + อายุแต้ม | `R/settings/scoring/actions.ts:107 saveCrmScoreBandsAction` | ใช่ | - |  |
| A236 | P39 | ดูผลก่อนคำนวณใหม่ | `R/settings/scoring/actions.ts:119 previewCrmScoreRecomputeAction` | ไม่ | - |  |
| A237 | P39 | คำนวณคะแนนใหม่ทั้งร้าน (เหตุผล) | `R/settings/scoring/actions.ts:130 applyCrmScoreRecomputeAction` | ใช่ | - | danger — ไม่เป็น AI tool |
| A238 | P40 | ดูกฎคอมมิชชัน + รายการรออนุมัติ | `C/commissions/CrmCommissionSettings.tsx` | ไม่ | ง | + commissions.list |
| A239 | P40 | เพิ่มกฎคอมมิชชัน → "บันทึกกฎ" | `R/settings/commissions/actions.ts:54 createCrmCommissionRuleAction` | ใช่ | ง |  |
| A240 | P40 | แก้กฎคอมมิชชัน | `R/settings/commissions/actions.ts:65 updateCrmCommissionRuleAction` | ใช่ | ง |  |
| A241 | P40 | "อนุมัติที่เลือก" | `R/settings/commissions/actions.ts:77 approveCrmCommissionsAction` | ใช่ | ง ส | REST ทีละรายการ |
| A242 | P40 | "ยืนยันไม่อนุมัติ" (เหตุผล) | `R/settings/commissions/actions.ts:88 rejectCrmCommissionAction` | ใช่ | ง ส | danger — ไม่เป็น AI tool |
| A243 | P40 | ส่งคอมมิชชันที่อนุมัติแล้วไป payroll | `R/settings/commissions/actions.ts:100 sendCrmCommissionsToPayrollAction` | ใช่ | ง ส |  |
| A244 | P40 | "บันทึกค่าตั้ง" คอมมิชชันของร้าน | `R/settings/commissions/actions.ts:113 saveCrmCommissionSettingsAction` | ใช่ | ง |  |
| A245 | P41 | ตั้งช่องทางของแต่ละเรื่อง (เทมเพลต × 3 ช่องทาง) ของร้าน | `R/settings/notifications/actions.ts:38 setCrmNotifyChannelAction` | ใช่ | - |  |
| A246 | P41 | ช่วงห้ามรบกวนของร้าน → "บันทึก" | `R/settings/notifications/actions.ts:50 setCrmNotifyShopAction` | ใช่ | - |  |
| A247 | P41 | แท็บ "ของฉัน": เปิด/ปิดช่องทาง | `R/settings/notifications/actions.ts:65 setCrmNotifyMyChannelAction` | ใช่ | - | ไม่เป็น AI tool |
| A248 | P41 | แท็บ "ของฉัน": ช่วงเงียบ → "บันทึกค่าของฉัน" | `R/settings/notifications/actions.ts:77 setCrmNotifyMyQuietAction` | ใช่ | - | ไม่เป็น AI tool |
| A249 | P42 | ดูตารางโควตา + ความคืบหน้า + "เปิดงวดนี้" | `R/settings/quotas/page.tsx:81` | ไม่ | ง |  |
| A250 | P42 | ตั้งเป้าพนักงาน/ทีม → "บันทึก" | `R/settings/quotas/actions.ts:19 setQuotaAction` | ใช่ | ง |  |
| A251 | P43 | ตั้งค่าพอร์ทัล (เปิด/ปิด · วิธีเข้า · บอร์ดรับเรื่อง · โชว์ดีล) → "บันทึก" | `M/portal-actions.ts:78 savePortalSettingsAction` | ใช่ | ส |  |
| A252 | P44 | ดูแผนผังการเชื่อมต่อ + สถานะ + งานเบื้องหลัง | `C/integrations/IntegrationsOverview.tsx` | ไม่ | - | ไม่เป็น AI tool |
| A253 | P44 | ตั้งระบบปลายทาง (สมาชิก/บัญชี/บอร์ดงาน/แชท/คลัง) → "บันทึก" | `M/integrations-actions.ts:19 saveIntegrationTargetsAction` | ใช่ | ส | ไม่เป็น AI tool |
| A254 | X1 | "สร้างทีม" (ชื่อ · สาขา) | `src/app/app/settings/teams/actions.ts:54 createTeamAction` | ใช่ | ส | หน้า core นอก /crm · ไม่เป็น AI tool ("access") |
| A255 | X1 | เปลี่ยนชื่อทีม | `src/app/app/settings/teams/actions.ts:62 renameTeamAction` | ใช่ | - |  |
| A256 | X1 | บันทึกสาขาของทีม | `src/app/app/settings/teams/actions.ts:66 setTeamUnitsAction` | ใช่ | ส |  |
| A257 | X1 | ตั้ง/เอาออกหัวหน้าทีม | `src/app/app/settings/teams/actions.ts:90 setLeadAction` | ใช่ | ส | ผ่าน role LEAD ของ members.set |
| A258 | X1 | "เพิ่ม" สมาชิกทีม | `src/app/app/settings/teams/actions.ts:78 addMemberAction` | ใช่ | ส | REST = แทนทั้งชุด |
| A259 | X1 | "ออกจากทีม" | `src/app/app/settings/teams/actions.ts:86 removeMemberAction` | ใช่ | ส |  |
| A260 | X1 | เปิด/ปิด "รับ lead" ของสมาชิก | `src/app/app/settings/teams/actions.ts:94 setAcceptingLeadsAction` | ใช่ | - |  |
| A261 | X1 | "เก็บทีมถาวร" | `src/app/app/settings/teams/actions.ts:70 archiveTeamAction` | ใช่ | ส |  |
| A262 | X1 | "กู้คืนทีม" | `src/app/app/settings/teams/actions.ts:74 restoreTeamAction` | ใช่ | - |  |

## 3. REST API

ประตูเดียว `src/app/api/v1/crm/[...path]/route.ts` → `M/api/dispatch.ts` → ทะเบียน `CRM_OPS` ใน `M/api/registry.ts` (ทีมขายออกซ้ำที่ `/api/v1/teams/*`) · เอกสาร `docs/api/CRM-API.md` · `GET /api/v1/crm/openapi.json` · `manifest.json`
**รวม 130 op** (`grep -c "defineCrmOp(" M/api/ops/*.ts` รวมกันได้ 130 · ตรงกับตัวแยกวิเคราะห์ที่ดึง id/method/path ได้ 130 แถว)

ข้อสำคัญที่อ่านจากโค้ด (`M/api/config.ts`, `M/api/op.ts`):
- ยืนยันตัวด้วย **คีย์ API ของร้าน** (`Authorization: Bearer shark_…` ผูกระบบ CRM หรือส่ง `X-Shark-System`) เท่านั้น — ไม่รับ session ของคน/Bearer ของแอปมือถือ · token พอร์ทัล `cp_…` ใช้ได้เฉพาะ `/portal/*`
- คีย์มี 3 ระดับ (readonly / operate / admin) · คีย์ readonly ยิง write/danger ไม่ได้ · ส่งออกทั้งชุดต้องคีย์ admin (`assertAdminKeyForExport`)
- op ชนิด `danger` ต้องส่ง confirm + reason · write/danger รองรับ `Idempotency-Key` · ระบบที่ยัง `uiVersion 1` ตอบ 409 `crm_v2_disabled` ทุก op ยกเว้น `ping`
- คีย์ตายเมื่อคนที่ออกคีย์หมดสิทธิ์ (`M/api/key-guard.ts`) · เพดาน body 1 MB (นำเข้าผู้ติดต่อ 10 MB)

### 3.1 รายการ op แยกตามไฟล์ทรัพยากร
**`api/ops/activities.ts`** — 7 op

| op id | method path | ชนิด | สิทธิ์ | ป้าย | AI tool |
|---|---|---|---|---|---|
| `activities.list` | GET `/activities` | read | `crm.activity.read` | รายการกิจกรรม | `crm_list_activities` |
| `calendar.list` | GET `/calendar` | read | `crm.activity.read` | ปฏิทินกิจกรรม | `crm_calendar` |
| `activities.get` | GET `/activities/{id}` | read | `crm.activity.read` | กิจกรรม | `crm_activity_get` |
| `activities.log` | POST `/activities` | write | `crm.activity.create` | บันทึกกิจกรรม | `crm_log_activity` |
| `activities.complete` | POST `/activities/{id}/complete` | write | `crm.activity.complete` | ปิดกิจกรรม | `crm_complete_activity` |
| `activities.reschedule` | PUT `/activities/{id}/schedule` | write | `crm.activity.complete` | เลื่อนนัด/กำหนดส่ง | `crm_reschedule_activity` |
| `activities.delete` | DELETE `/activities/{id}` | danger | `crm.activity.delete` | ลบกิจกรรม | — |

**`api/ops/ai-coverage.ts`** — 7 op

| op id | method path | ชนิด | สิทธิ์ | ป้าย | AI tool |
|---|---|---|---|---|---|
| `deals.invoice` | POST `/deals/{id}/invoice` | write | `crm.deal.quote` | ออกใบแจ้งหนี้จากดีล | `crm_issue_invoice` |
| `pipelines.create` | POST `/pipelines` | write | `crm.settings.manage` | สร้าง pipeline | `crm_create_pipeline` |
| `pipelines.update` | PATCH `/pipelines/{id}` | write | `crm.settings.manage` | แก้ pipeline | `crm_update_pipeline` |
| `stages.add` | POST `/pipelines/{id}/stages` | write | `crm.settings.manage` | เพิ่มขั้นในไปป์ไลน์ | `crm_add_stage` |
| `stages.update` | PATCH `/stages/{id}` | write | `crm.settings.manage` | แก้ขั้น | `crm_update_stage` |
| `stages.reorder` | PUT `/pipelines/{id}/stage-order` | write | `crm.settings.manage` | เรียงขั้น | `crm_reorder_stages` |
| `activities.update` | PATCH `/activities/{id}` | write | `crm.activity.create` | แก้กิจกรรม | `crm_update_activity` |

**`api/ops/assignment.ts`** — 3 op

| op id | method path | ชนิด | สิทธิ์ | ป้าย | AI tool |
|---|---|---|---|---|---|
| `assignment.rules.list` | GET `/assignment/rules` | read | `crm.assignment.manage` | รายการกฎแจกลีด | `crm_assignment_rules` |
| `assignment.rules.create` | POST `/assignment/rules` | write | `crm.assignment.manage` | เพิ่มกฎแจกลีด | `crm_create_assignment_rule` |
| `assignment.simulate` | POST `/assignment/simulate` | read | `crm.assignment.manage` | ทดลองแจกลีด | `crm_assignment_simulate` |

**`api/ops/assist.ts`** — 5 op

| op id | method path | ชนิด | สิทธิ์ | ป้าย | AI tool |
|---|---|---|---|---|---|
| `deals.atRisk.list` | GET `/deals/at-risk` | read | `crm.deal.read` | ดีลเสี่ยงเดือนนี้ | `crm_deals_at_risk` |
| `activities.taskCard.open` | POST `/activities/{id}/task-card` | write | `crm.activity.create` | เปิดการ์ดบอร์ดงานจากกิจกรรม | `crm_create_task_card` |
| `reports.get` | GET `/reports/{tab}` | read | `crm.report.view` | รายงาน CRM | `crm_reports` |
| `quotas.progress` | GET `/quotas/progress` | read | `crm.report.view` | ความคืบหน้าโควตา | `crm_quota_progress` |
| `commissions.mine` | GET `/commissions/mine` | read | `crm.commission.view` | คอมมิชชันของฉัน | `crm_commissions_mine` |

**`api/ops/automation.ts`** — 2 op

| op id | method path | ชนิด | สิทธิ์ | ป้าย | AI tool |
|---|---|---|---|---|---|
| `automation.rules.list` | GET `/automation/rules` | read | `crm.automation.manage` | รายการกฎอัตโนมัติ | `crm_automation_rules` |
| `automation.dryRun` | POST `/automation/dry-run` | read | `crm.automation.manage` | ทดลองกฎอัตโนมัติ | `crm_automation_dry_run` |

**`api/ops/companies.ts`** — 10 op

| op id | method path | ชนิด | สิทธิ์ | ป้าย | AI tool |
|---|---|---|---|---|---|
| `companies.list` | GET `/companies` | read | `crm.company.read` | รายชื่อบริษัท | — |
| `companies.get` | GET `/companies/{id}` | read | `crm.company.read` | บริษัท 360 | `crm_company_360` |
| `companies.create` | POST `/companies` | write | `crm.company.create` | เพิ่มบริษัท | `crm_create_company` |
| `companies.update` | PATCH `/companies/{id}` | write | `crm.company.update` | แก้ไขบริษัท | `crm_update_company` |
| `companies.setOwner` | PUT `/companies/{id}/owner` | write | `crm.company.update` | ตั้งผู้ดูแลบริษัท | `crm_set_company_owner` |
| `companies.contacts.add` | POST `/companies/{id}/contacts` | write | `crm.company.update` | เพิ่มผู้ติดต่อเข้าบริษัท | `crm_company_add_contact` |
| `companies.contacts.remove` | DELETE `/companies/{id}/contacts/{contactId}` | write | `crm.company.update` | นำผู้ติดต่อออกจากบริษัท | `crm_company_remove_contact` |
| `companies.archive` | POST `/companies/{id}/archive` | danger | `crm.company.delete` | เก็บถาวรบริษัท | — |
| `companies.duplicates.list` | GET `/companies/duplicates` | read | `crm.company.merge` | บริษัทที่อาจซ้ำ | `crm_company_duplicates` |
| `companies.merge` | POST `/companies/{id}/merge` | danger | `crm.company.merge` | รวมบริษัท | — |

**`api/ops/contacts.ts`** — 18 op

| op id | method path | ชนิด | สิทธิ์ | ป้าย | AI tool |
|---|---|---|---|---|---|
| `contacts.list` | GET `/contacts` | read | `crm.contact.read` | รายชื่อผู้ติดต่อ | — |
| `contacts.search` | GET `/contacts/search` | read | `crm.contact.read` | ค้นหาผู้ติดต่อ | — |
| `contacts.brief` | GET `/contacts/brief` | read | `crm.contact.read` | การ์ดย่อผู้ติดต่อ | — |
| `contacts.byParty` | GET `/contacts/by-party/{partyId}` | read | `crm.contact.read` | ผู้ติดต่อจากตัวตนลูกค้า | — |
| `contacts.get` | GET `/contacts/{id}` | read | `crm.contact.read` | ผู้ติดต่อ 360 | `crm_contact_360` |
| `contacts.create` | POST `/contacts` | write | `crm.contact.create` | เพิ่มผู้ติดต่อ (lead) | `crm_create_lead` |
| `contacts.update` | PATCH `/contacts/{id}` | write | `crm.contact.update` | แก้ไขผู้ติดต่อ | `crm_update_contact` |
| `contacts.setLeadStatus` | PUT `/contacts/{id}/lead-status` | write | `crm.contact.update` | ตั้งสถานะ lead | `crm_set_lead_status` |
| `contacts.assign` | PUT `/contacts/{id}/owner` | write | `crm.contact.update` | มอบผู้ติดต่อให้ผู้ดูแล | `crm_assign` |
| `contacts.setTags` | PUT `/contacts/{id}/tags` | write | `crm.contact.update` | ตั้งแท็กผู้ติดต่อ | `crm_set_contact_tags` |
| `contacts.setOptOut` | PUT `/contacts/{id}/opt-out` | write | `crm.contact.update` | ตั้งไม่รับข่าวสาร | `crm_set_contact_opt_out` |
| `contacts.setTrackingOptOut` | PUT `/contacts/{id}/tracking-opt-out` | write | `crm.contact.update` | ตั้งไม่ให้ติดตาม | `crm_set_tracking_opt_out` |
| `contacts.archive` | POST `/contacts/{id}/archive` | danger | `crm.contact.delete` | เก็บถาวรผู้ติดต่อ | — |
| `contacts.convert` | POST `/contacts/{id}/convert` | write | `crm.contact.convert` | แปลง lead | `crm_convert` |
| `contacts.duplicates.list` | GET `/contacts/duplicates` | read | `crm.contact.merge` | ผู้ติดต่อที่อาจซ้ำ | `crm_contact_duplicates` |
| `contacts.merge` | POST `/contacts/{id}/merge` | danger | `crm.contact.merge` | รวมผู้ติดต่อ | — |
| `contacts.import.start` | POST `/contacts/import` | write | `crm.contact.import` | นำเข้าผู้ติดต่อ | `crm_import_contacts` |
| `contacts.export` | POST `/contacts/export` | danger | `crm.contact.export` | ส่งออกผู้ติดต่อ | — |

**`api/ops/core.ts`** — 2 op

| op id | method path | ชนิด | สิทธิ์ | ป้าย | AI tool |
|---|---|---|---|---|---|
| `ping` | GET `/ping` | read | `crm.contact.read` | ทดสอบการเชื่อมต่อ | — |
| `search` | GET `/search` | read | `crm.contact.read` | ค้นหาใน CRM | `crm_search` |

**`api/ops/deals.ts`** — 12 op

| op id | method path | ชนิด | สิทธิ์ | ป้าย | AI tool |
|---|---|---|---|---|---|
| `deals.list` | GET `/deals` | read | `crm.deal.read` | รายการดีล | `crm_list_deals` |
| `deals.board` | GET `/deals/board` | read | `crm.deal.read` | กระดานดีล | `crm_pipeline_summary` |
| `deals.forecast` | GET `/deals/forecast` | read | `crm.report.view` | พยากรณ์ยอดขาย | `crm_forecast` |
| `deals.get` | GET `/deals/{id}` | read | `crm.deal.read` | ดีล 360 | `crm_deal_360` |
| `deals.create` | POST `/deals` | write | `crm.deal.create` | เปิดดีล | `crm_create_deal` |
| `deals.update` | PATCH `/deals/{id}` | write | `crm.deal.update` | แก้ไขดีล | `crm_update_deal` |
| `deals.move` | PUT `/deals/{id}/stage` | write | `crm.deal.move` | ย้ายขั้นดีล | `crm_move_deal` |
| `deals.reassign` | PUT `/deals/{id}/owner` | write | `crm.deal.reassign` | โอนดีล | `crm_reassign_deal` |
| `deals.lines.set` | PUT `/deals/{id}/lines` | write | `crm.deal.lines` | ตั้งรายการสินค้าในดีล | `crm_set_deal_lines` |
| `deals.quote` | POST `/deals/{id}/quotation` | write | `crm.deal.quote` | ออกใบเสนอราคาจากดีล | `crm_issue_quotation` |
| `deals.delete` | DELETE `/deals/{id}` | danger | `crm.deal.delete` | ลบดีล | — |
| `pipelines.list` | GET `/pipelines` | read | `crm.deal.read` | pipeline และขั้น | `crm_pipelines` |

**`api/ops/emails.ts`** — 14 op

| op id | method path | ชนิด | สิทธิ์ | ป้าย | AI tool |
|---|---|---|---|---|---|
| `emails.threads.list` | GET `/emails/threads` | read | `crm.email.read` | รายการเธรดอีเมล | `crm_email_thread` |
| `emails.thread.get` | GET `/emails/threads/{threadKey}` | read | `crm.email.read` | เธรดอีเมล | `crm_email_thread_get` |
| `emails.send` | POST `/emails/send` | write | `crm.email.send` | ส่งอีเมล | `crm_send_email` |
| `emails.sendBulk` | POST `/emails/send-bulk` | danger | `crm.email.send` | ส่งอีเมลเป็นกลุ่ม | — |
| `emails.schedule` | POST `/emails/schedule` | write | `crm.email.send` | ตั้งเวลาส่งอีเมล | `crm_schedule_email` |
| `emails.draft` | POST `/emails/draft` | read | `crm.email.read` | ร่างอีเมล | `crm_draft_email` |
| `emails.userSettings.get` | GET `/emails/user-settings` | read | `crm.email.settings` | ตั้งค่าผู้ส่งรายคน | — |
| `emails.userSettings.set` | PUT `/emails/user-settings` | write | `crm.email.settings` | แก้ตั้งค่าผู้ส่งรายคน | — |
| `emails.routing.get` | GET `/emails/routing` | read | `crm.email.settings` | ที่อยู่ส่ง/รับอีเมลของร้าน | — |
| `emails.routing.set` | PUT `/emails/routing` | write | `crm.email.settings` | แก้ที่อยู่ส่ง/รับอีเมลของร้าน | — |
| `emails.inbound.rotate` | POST `/emails/inbound/rotate-key` | danger | `crm.email.settings` | หมุนกุญแจกล่องอีเมล | — |
| `emails.templates.list` | GET `/emails/templates` | read | `crm.email.read` | รายการแม่แบบอีเมล | `crm_email_templates` |
| `emails.templates.upsert` | PUT `/emails/templates` | write | `crm.email.settings` | บันทึกแม่แบบอีเมล | `crm_save_email_template` |
| `emails.templates.delete` | DELETE `/emails/templates/{id}` | danger | `crm.email.settings` | ลบแม่แบบอีเมล | — |

**`api/ops/insights.ts`** — 3 op

| op id | method path | ชนิด | สิทธิ์ | ป้าย | AI tool |
|---|---|---|---|---|---|
| `deals.stale.list` | GET `/deals/stale` | read | `crm.deal.read` | ดีลที่นิ่ง | `crm_stale_deals` |
| `activities.due.list` | GET `/activities/due` | read | `crm.activity.read` | งานที่ถึงกำหนด | `crm_activities_due` |
| `deals.nextStep.set` | PUT `/deals/{id}/next-step` | write | `crm.deal.update` | ตั้งขั้นถัดไปของดีล | `crm_set_next_step` |

**`api/ops/integrations.ts`** — 3 op

| op id | method path | ชนิด | สิทธิ์ | ป้าย | AI tool |
|---|---|---|---|---|---|
| `integrations.status` | GET `/integrations` | read | `crm.settings.manage` | สถานะการเชื่อมต่อ | — |
| `integrations.targets.get` | GET `/integrations/targets` | read | `crm.settings.manage` | ระบบปลายทางของ CRM | — |
| `integrations.targets.set` | PUT `/integrations/targets` | write | `crm.settings.manage` | ตั้งระบบปลายทางของ CRM | — |

**`api/ops/notifications.ts`** — 2 op

| op id | method path | ชนิด | สิทธิ์ | ป้าย | AI tool |
|---|---|---|---|---|---|
| `notifications.prefs.get` | GET `/notifications/prefs` | read | `crm.contact.read` | การแจ้งเตือนของฉัน | — |
| `notifications.prefs.set` | PUT `/notifications/prefs` | write | `crm.contact.read` | แก้การแจ้งเตือนของฉัน | — |

**`api/ops/objects.ts`** — 7 op

| op id | method path | ชนิด | สิทธิ์ | ป้าย | AI tool |
|---|---|---|---|---|---|
| `objects.list` | GET `/objects` | read | `crm.record.read` | วัตถุกำหนดเอง | `crm_objects` |
| `records.list` | GET `/objects/{key}/records` | read | `crm.record.read` | รายการของวัตถุ | `crm_records_query` |
| `records.get` | GET `/objects/{key}/records/{id}` | read | `crm.record.read` | รายการ 1 รายการ | `crm_record_get` |
| `records.create` | POST `/objects/{key}/records` | write | `crm.record.create` | เพิ่มรายการ | `crm_create_record` |
| `records.update` | PATCH `/objects/{key}/records/{id}` | write | `crm.record.update` | แก้ไขรายการ | `crm_update_record` |
| `records.archive` | POST `/objects/{key}/records/{id}/archive` | write | `crm.record.delete` | เก็บถาวรรายการ | `crm_archive_record` |
| `records.export` | POST `/objects/{key}/records/export` | danger | `crm.record.read` | ส่งออกรายการ | — |

**`api/ops/portal-staff.ts`** — 3 op

| op id | method path | ชนิด | สิทธิ์ | ป้าย | AI tool |
|---|---|---|---|---|---|
| `portal.access.list` | GET `/companies/{id}/portal-access` | read | `crm.portal.manage` | สิทธิ์พอร์ทัลของบริษัท | `crm_portal_access` |
| `portal.invite` | POST `/companies/{id}/portal-invites` | write | `crm.portal.manage` | เชิญเข้าพอร์ทัลลูกค้า | `crm_portal_invite` |
| `portal.revoke` | POST `/portal-access/{id}/revoke` | danger | `crm.portal.manage` | ถอนสิทธิ์พอร์ทัล | — |

**`api/ops/records-dynamic.ts`** — 1 op

| op id | method path | ชนิด | สิทธิ์ | ป้าย | AI tool |
|---|---|---|---|---|---|
| `objects.schema.get` | GET `/objects/{key}/schema` | read | `crm.record.read` | รูปแบบข้อมูลของวัตถุ | `crm_object_schema` |

**`api/ops/sales.ts`** — 9 op

| op id | method path | ชนิด | สิทธิ์ | ป้าย | AI tool |
|---|---|---|---|---|---|
| `reports.export.start` | POST `/reports/{tab}/export` | danger | `crm.report.view` | ส่งออกรายงานเป็นไฟล์ | — |
| `reports.export.get` | GET `/reports/exports/{jobId}` | read | `crm.report.view` | ไฟล์ส่งออกรายงาน | — |
| `quotas.list` | GET `/quotas` | read | `crm.report.view` | โควตา | `crm_quotas` |
| `quotas.set` | PUT `/quotas` | write | `crm.quota.manage` | ตั้งโควตา | `crm_set_quota` |
| `quotas.board` | GET `/quotas/board` | read | `crm.quota.manage` | ตารางโควตา | `crm_quota_board` |
| `commissions.list` | GET `/commissions` | read | `crm.commission.view` | คอมมิชชัน | `crm_commissions` |
| `commissions.pending` | GET `/commissions/pending` | read | `crm.commission.approve` | คอมมิชชันรออนุมัติ | `crm_commissions_pending` |
| `commissions.approve` | POST `/commissions/{id}/approve` | write | `crm.commission.approve` | อนุมัติคอมมิชชัน | `crm_approve_commission` |
| `commissions.reject` | POST `/commissions/{id}/reject` | danger | `crm.commission.approve` | ไม่อนุมัติคอมมิชชัน | — |

**`api/ops/scoring.ts`** — 4 op

| op id | method path | ชนิด | สิทธิ์ | ป้าย | AI tool |
|---|---|---|---|---|---|
| `scoring.rules.list` | GET `/scoring/rules` | read | `crm.score.manage` | รายการกฎคะแนน | `crm_scoring_rules` |
| `scoring.rules.create` | POST `/scoring/rules` | write | `crm.score.manage` | เพิ่มกฎคะแนน | `crm_create_scoring_rule` |
| `scoring.explain` | GET `/contacts/{id}/score` | read | `crm.contact.read` | เหตุผลของคะแนนผู้ติดต่อ | `crm_score_explain` |
| `scoring.recompute` | POST `/scoring/recompute` | danger | `crm.score.manage` | คิดคะแนนใหม่ | — |

**`api/ops/sequences.ts`** — 7 op

| op id | method path | ชนิด | สิทธิ์ | ป้าย | AI tool |
|---|---|---|---|---|---|
| `sequences.list` | GET `/sequences` | read | `crm.sequence.manage` | รายการลำดับการติดตาม | `crm_sequences` |
| `sequences.get` | GET `/sequences/{id}` | read | `crm.sequence.manage` | ลำดับการติดตาม | `crm_sequence_get` |
| `sequences.create` | POST `/sequences` | write | `crm.sequence.manage` | สร้างลำดับการติดตาม | `crm_create_sequence` |
| `sequences.enroll` | POST `/sequences/{id}/enroll` | write | `crm.sequence.enroll` | ใส่ผู้ติดต่อเข้าลำดับ | `crm_enroll_sequence` |
| `sequences.bulkEnroll` | POST `/sequences/{id}/bulk-enroll` | danger | `crm.sequence.enroll` | ใส่ผู้ติดต่อเข้าลำดับเป็นกลุ่ม | — |
| `sequences.stop` | POST `/sequences/enrollments/{id}/stop` | write | `crm.sequence.enroll` | หยุดลำดับของผู้ติดต่อ | `crm_stop_sequence` |
| `sequences.stats` | GET `/sequences/{id}/stats` | read | `crm.sequence.manage` | สถิติลำดับการติดตาม | `crm_sequence_stats` |

**`api/ops/settings.ts`** — 2 op

| op id | method path | ชนิด | สิทธิ์ | ป้าย | AI tool |
|---|---|---|---|---|---|
| `settings.get` | GET `/settings` | read | `crm.settings.manage` | ตั้งค่า CRM | — |
| `settings.set` | PUT `/settings` | write | `crm.settings.manage` | แก้ตั้งค่า CRM | — |

**`api/ops/teams.ts`** — 6 op

| op id | method path | ชนิด | สิทธิ์ | ป้าย | AI tool |
|---|---|---|---|---|---|
| `teams.list` | GET `/teams` | read | `crm.contact.read` | ทีมขาย | — |
| `teams.get` | GET `/teams/{id}` | read | `crm.contact.read` | ทีมขาย 1 ทีม | — |
| `teams.create` | POST `/teams` | write | `crm.team.manage` | สร้างทีมขาย | — |
| `teams.update` | PATCH `/teams/{id}` | write | `crm.team.manage` | แก้ไขทีมขาย | — |
| `teams.members.set` | PUT `/teams/{id}/members` | write | `crm.team.manage` | ตั้งสมาชิกทีม | — |
| `teams.archive` | POST `/teams/{id}/archive` | write | `crm.team.manage` | เก็บถาวรทีมขาย | — |

**`api/ops/tracking.ts`** — 3 op

| op id | method path | ชนิด | สิทธิ์ | ป้าย | AI tool |
|---|---|---|---|---|---|
| `tracking.links.list` | GET `/tracking/links` | read | `crm.tracking.manage` | รายการลิงก์ติดตาม | `crm_tracking_links` |
| `tracking.links.create` | POST `/tracking/links` | write | `crm.tracking.manage` | สร้างลิงก์ติดตาม | `crm_create_tracking_link` |
| `tracking.links.stats` | GET `/tracking/links/{id}/stats` | read | `crm.tracking.manage` | สถิติลิงก์ติดตาม | `crm_tracking_link_stats` |

### 3.2 ตารางความครอบคลุม: การกระทำบนจอ → REST op → AI/MCP

"บางส่วน" = มี op ใกล้เคียงแต่ไม่เท่าปุ่มบนจอ (เช่น bulk ต้องยิงทีละรายการ · ไม่มีไฟล์แนบ · ไม่มีกู้คืน) · คอลัมน์ AI/MCP ได้จากการที่ op นั้นประกาศ `tool:` หรือไม่ (ดูกลไกข้อ 4)

| # | หน้า | การกระทำ | REST op | AI tool | AI/MCP ทำได้วันนี้ | จอ native |
|---|---|---|---|---|---|---|
| A001 | P00 | ดูภาพรวม (KPI · ดีลของฉัน · งานวันนี้ · อันดับทีม · แหล่งที่มา) | บางส่วน: `reports.get` | `crm_reports` | บางส่วน — ได้ (อ่านทันที) | N01 |
| A002 | P00 | ค้นดีล ผู้ติดต่อ บริษัท | `search` | `crm_search` | ได้ (อ่านทันที) | N01 |
| A003 | P00 | กรอง ผู้ดูแล / ช่วงเวลา | บางส่วน: `reports.get` | `crm_reports` | บางส่วน — ได้ (อ่านทันที) | N01 |
| A004 | P00 | เปิดมุมมองที่บันทึกไว้ | **ไม่มี** | — | **ไม่ได้** | N01 |
| A005 | P00 | เลือกเทมเพลตธุรกิจ → "ใช้แบบนี้" | **ไม่มี** | — | **ไม่ได้** | N01 |
| A006 | P00 | "ไม่ใช้เทมเพลต" | **ไม่มี** | — | **ไม่ได้** | N01 |
| A007 | P00 | "โอนดีลเป็นกลุ่ม" — ดีลที่ไม่มีผู้ดูแล (เลือกผู้รับ + เหตุผล) | บางส่วน: `deals.reassign` | `crm_reassign_deal` | บางส่วน — ได้ (ข้อเสนอ → คนกดยืนยัน) | N01 |
| A008 | P00 | AI "ถามผู้ช่วย" — ดีลเสี่ยงเดือนนี้ | `deals.atRisk.list` | `crm_deals_at_risk` | ได้ (อ่านทันที) | N01 |
| A009 | P01 | ดูกระดานดีล (คอลัมน์ต่อขั้น) | `deals.board` | `crm_pipeline_summary` | ได้ (อ่านทันที) | N02 |
| A010 | P01 | ดูตารางดีล + กรอง (ชื่อ/ผู้ดูแล/ทีม/ขั้น/วันปิด/นิ่ง/แท็ก/ฟิลด์กำหนดเอ | `deals.list` | `crm_list_deals` | ได้ (อ่านทันที) | N02 |
| A011 | P01 | ดูพยากรณ์ (จัดกลุ่ม เดือน/… · หมวดพยากรณ์) | `deals.forecast` | `crm_forecast` | ได้ (อ่านทันที) | N02 |
| A012 | P01 | ลากการ์ดย้ายขั้น (drag) | `deals.move` | `crm_move_deal` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N02 |
| A013 | P01 | ปิดดีลเป็น "แพ้" (เลือกเหตุผลที่แพ้ + โน้ต) | `deals.move` | `crm_move_deal` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N02 |
| A014 | P01 | กรอกข้อมูลที่ขั้นบังคับ แล้วย้าย | `deals.move` | `crm_move_deal` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N02 |
| A015 | P01 | "เปิดดีลใหม่" (ออกจากชนะ/แพ้ · ยืนยัน + เหตุผล) | บางส่วน: `deals.move` | `crm_move_deal` | บางส่วน — ได้ (ข้อเสนอ → คนกดยืนยัน) | N02 |
| A016 | P01 | เลือกหลายดีล → "ย้ายขั้น" | บางส่วน: `deals.move` | `crm_move_deal` | บางส่วน — ได้ (ข้อเสนอ → คนกดยืนยัน) | N02 |
| A017 | P01 | เลือกหลายดีล → "โอนผู้ดูแล" | บางส่วน: `deals.reassign` | `crm_reassign_deal` | บางส่วน — ได้ (ข้อเสนอ → คนกดยืนยัน) | N02 |
| A018 | P01 | เลือกหลายดีล → "ติดแท็ก" | บางส่วน: `deals.update` | `crm_update_deal` | บางส่วน — ได้ (ข้อเสนอ → คนกดยืนยัน) | N02 |
| A019 | P01 | "ส่งออก CSV" ดีล | **ไม่มี** | — | **ไม่ได้** | N02 |
| A020 | P01 | "บันทึกมุมมองนี้" | **ไม่มี** | — | **ไม่ได้** | N02 |
| A021 | P01 | "ลบมุมมอง" | **ไม่มี** | — | **ไม่ได้** | N02 |
| A022 | P02 | ค้นผู้ติดต่อหลัก / บริษัทของผู้ติดต่อ | `contacts.search` | — | **ไม่ได้** | N04 |
| A023 | P02 | "บันทึก" เปิดดีลใหม่ | `deals.create` | `crm_create_deal` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N04 |
| A024 | P03 | ดูดีล 360 (หัว · ขั้น · รายการสินค้า · เอกสาร · กิจกรรม · ไฟล์ · วัตถุ | `deals.get` | `crm_deal_360` | ได้ (อ่านทันที) | N03 |
| A025 | P03 | แก้ชื่อดีล | `deals.update` | `crm_update_deal` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N03 |
| A026 | P03 | แก้มูลค่าดีล | `deals.update` | `crm_update_deal` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N03 |
| A027 | P03 | แก้วันปิดคาด | `deals.update` | `crm_update_deal` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N03 |
| A028 | P03 | เปลี่ยนผู้ดูแลดีล | `deals.reassign` | `crm_reassign_deal` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N03 |
| A029 | P03 | ตั้งหมวดพยากรณ์ | `deals.update` | `crm_update_deal` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N03 |
| A030 | P03 | ตั้ง "ขั้นถัดไป" | `deals.nextStep.set` | `crm_set_next_step` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N03 |
| A031 | P03 | แก้รายการสินค้า + ส่วนลด → "บันทึก" | `deals.lines.set` | `crm_set_deal_lines` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N03 |
| A032 | P03 | "ออกใบเสนอราคา" | `deals.quote` | `crm_issue_quotation` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N03 |
| A033 | P03 | "ออกใบแจ้งหนี้" | `deals.invoice` | `crm_issue_invoice` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N03 |
| A034 | P03 | ปุ่มขั้น (ย้ายขั้น/ชนะ) และ "แพ้ (ระบุเหตุผล)" | `deals.move` | `crm_move_deal` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N03 |
| A035 | P03 | "เปิดดีลใหม่" | บางส่วน: `deals.move` | `crm_move_deal` | บางส่วน — ได้ (ข้อเสนอ → คนกดยืนยัน) | N03 |
| A036 | P03 | เมนู ⋯ → ย้ายไป pipeline อื่น | **ไม่มี** | — | **ไม่ได้** | N03 |
| A037 | P03 | เมนู ⋯ → "ลบดีลนี้" (ยืนยัน + เหตุผล) | `deals.delete` | — | **ไม่ได้** | N03 |
| A038 | P03,P09 | "โทร" (tel:) แล้ว "บันทึกสาย" (ผล · ทิศทาง · ระยะเวลา · โน้ต · งานถัดไ | บางส่วน: `activities.log` | `crm_log_activity` | บางส่วน — ได้ (ข้อเสนอ → คนกดยืนยัน) | N06 |
| A039 | P03,P09 | แนบไฟล์เสียงของสาย + "ถอดเสียง/สรุปด้วย AI" | **ไม่มี** | — | **ไม่ได้** | N06 |
| A040 | P03,P09 | "บันทึกผลนี้" (รับสรุป AI ของสาย) | **ไม่มี** | — | **ไม่ได้** | N06 |
| A041 | P03,P09 | "ไม่ใช้ผลนี้" (ทิ้งสรุป AI ของสาย) | **ไม่มี** | — | **ไม่ได้** | N06 |
| A042 | P03,P09 | "ฟังไฟล์เสียง" | **ไม่มี** | — | **ไม่ได้** | N06 |
| A043 | P03,P09 | ลบไฟล์บันทึกเสียง (ยืนยัน + เหตุผล) | **ไม่มี** | — | **ไม่ได้** | N06 |
| A044 | P03,P09,P14,P20 | "โน้ต" / "บันทึกกิจกรรม" จากหน้า 360 | `activities.log` | `crm_log_activity` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N06 |
| A045 | P03,P09,P14,P20 | แนบไฟล์ (อัปโหลด) | **ไม่มี** | — | **ไม่ได้** | N03 |
| A046 | P03,P09,P14,P20 | ลบไฟล์แนบ | **ไม่มี** | — | **ไม่ได้** | N03 |
| A047 | P03 | AI "สรุปดีล" | บางส่วน: `deals.get` | `crm_deal_360` | บางส่วน — ได้ (อ่านทันที) | N03 |
| A048 | P03 | AI "ทำไมเสี่ยง" | บางส่วน: `deals.atRisk.list` | `crm_deals_at_risk` | บางส่วน — ได้ (อ่านทันที) | N03 |
| A049 | P03 | AI "เสนอขั้นถัดไป" (ได้ข้อเสนอ) | `deals.nextStep.set` | `crm_set_next_step` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N03 |
| A050 | P03 | AI "ร่างอีเมลติดตาม" + คัดลอกร่าง | `emails.draft` | `crm_draft_email` | ได้ (อ่านทันที) | N03 |
| A051 | P03,P09,P14 | การ์ดข้อเสนอ AI: "ยืนยัน" / แก้ก่อนยืนยัน | **ไม่มี** | — | **ไม่ได้** | N03 |
| A052 | P03,P09,P14 | การ์ดข้อเสนอ AI: "ยกเลิก" | **ไม่มี** | — | **ไม่ได้** | N03 |
| A053 | P04 | ดู pipeline ทั้งหมด (ขั้น · จำนวนดีล) | `pipelines.list` | `crm_pipelines` | ได้ (อ่านทันที) | N24 |
| A054 | P05 | ดูรายการกิจกรรม + กรอง (ของฉัน/ทีม · ชนิด · เป้าหมาย) + หน้าถัดไป | `activities.list` | `crm_list_activities` | ได้ (อ่านทันที) | N05 |
| A055 | P05 | "บันทึกกิจกรรม" (ชนิด · เรื่อง · เวลา · ผู้เข้าร่วม · งานถัดไป · @กล่า | `activities.log` | `crm_log_activity` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N06 |
| A056 | P05 | ค้นเป้าหมายของกิจกรรม (ผู้ติดต่อ/บริษัท/ดีล) | `search` | `crm_search` | ได้ (อ่านทันที) | N06 |
| A057 | P05,P03,P09,P14 | ปักหมุด / เลิกปักหมุดโน้ต | `activities.update` | `crm_update_activity` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N05 |
| A058 | P05,P03,P09,P14 | "เสร็จ" (ปิดงาน) | `activities.complete` | `crm_complete_activity` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N05 |
| A059 | P05,P03,P09,P14 | "เลื่อน" (เลื่อนนัด/กำหนดส่ง) | `activities.reschedule` | `crm_reschedule_activity` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N05 |
| A060 | P05,P03,P09,P14 | "เปิดการ์ดงาน" (เลือกบอร์ด) | `activities.taskCard.open` | `crm_create_task_card` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N05 |
| A061 | P05,P03,P09,P14 | "ลบ" กิจกรรม (ยืนยัน + เหตุผล) | `activities.delete` | — | **ไม่ได้** | N05 |
| A062 | P06 | ดูปฏิทิน วัน/สัปดาห์/เดือน · ของฉัน/ทีม · วันนี้/ก่อนหน้า/ถัดไป | `calendar.list` | `crm_calendar` | ได้ (อ่านทันที) | N07 |
| A063 | P07 | ดูรายชื่อผู้ติดต่อ + กรอง + หน้าถัดไป | `contacts.list` | — | **ไม่ได้** | N08 |
| A064 | P07 | "บันทึกมุมมองนี้" | **ไม่มี** | — | **ไม่ได้** | N08 |
| A065 | P07 | "ลบมุมมอง" | **ไม่มี** | — | **ไม่ได้** | N08 |
| A066 | P07 | เลือกหลายคน → "โอนให้ผู้ดูแลคนใหม่" (ยืนยัน + เหตุผล) | บางส่วน: `contacts.assign` | `crm_assign` | บางส่วน — ได้ (ข้อเสนอ → คนกดยืนยัน) | N08 |
| A067 | P07 | "ส่งออก CSV" (ยืนยัน + เหตุผล) | `contacts.export` | — | **ไม่ได้** | N08 |
| A068 | P07 | "นำเข้า CSV" (แผ่นย่อ) | `contacts.import.start` | `crm_import_contacts` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N12 |
| A069 | P07 | เลือกหลายคน → "ใส่เข้าลำดับ" (ยืนยัน + เหตุผล) | `sequences.bulkEnroll` | — | **ไม่ได้** | N08 |
| A070 | P07 | "สแกนนามบัตร" (อัปโหลดรูป) | **ไม่มี** | — | **ไม่ได้** | N11 |
| A071 | P07 | ผลสแกน → "เพิ่มเป็นผู้ติดต่อ" | **ไม่มี** | — | **ไม่ได้** | N11 |
| A072 | P07 | ผลสแกน → "ทิ้งผลนี้" | **ไม่มี** | — | **ไม่ได้** | N11 |
| A073 | P08 | ค้นบริษัทให้ผู้ติดต่อใหม่ | บางส่วน: `search` | `crm_search` | บางส่วน — ได้ (อ่านทันที) | N10 |
| A074 | P08 | "บันทึก" ผู้ติดต่อใหม่ (+ "ไม่ใช่คนเดียวกัน — บันทึกต่อ" เมื่อเจอซ้ำ) | `contacts.create` | `crm_create_lead` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N10 |
| A075 | P09 | ดูผู้ติดต่อ 360 (ข้อมูล · คะแนน · ดีล · กิจกรรม · อีเมล · เว็บ · ไฟล์  | `contacts.get` | `crm_contact_360` | ได้ (อ่านทันที) | N09 |
| A076 | P09 | เมนู … → "แก้ไขข้อมูลติดต่อ" (+ ย้ายบริษัทหลัก) | `contacts.update` | `crm_update_contact` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N09 |
| A077 | P09 | เมนู … → "เปลี่ยนผู้ดูแล" | `contacts.assign` | `crm_assign` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N09 |
| A078 | P09 | เมนู … → "ขั้น / สถานะ lead" | `contacts.setLeadStatus` | `crm_set_lead_status` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N09 |
| A079 | P09 | เมนู … → "แท็ก" | `contacts.setTags` | `crm_set_contact_tags` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N09 |
| A080 | P09 | เมนู … → "รวมกับผู้ติดต่อที่ซ้ำ" (เลือกค่าต่อฟิลด์ · ยืนยัน + เหตุผล) | `contacts.merge` | — | **ไม่ได้** | N13 |
| A081 | P09 | เมนู … → "เก็บถาวร" / "กู้คืนผู้ติดต่อ" | บางส่วน: `contacts.archive` | — | **ไม่ได้** | N09 |
| A082 | P09 | "แปลง lead" (สร้างบริษัท/ดีลพร้อมกัน) | `contacts.convert` | `crm_convert` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N09 |
| A083 | P09 | ติ๊ก "ไม่รับข่าวสาร" | `contacts.setOptOut` | `crm_set_contact_opt_out` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N09 |
| A084 | P09 | ติ๊ก "ไม่ให้ติดตามการเปิดอ่าน/กดลิงก์" | `contacts.setTrackingOptOut` | `crm_set_tracking_opt_out` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N09 |
| A085 | P09 | ความยินยอมรายช่องทาง "ให้" / "ถอน" | **ไม่มี** | — | **ไม่ได้** | N09 |
| A086 | P09 | "ดูเหตุผลคะแนนทั้งหมด" | `scoring.explain` | `crm_score_explain` | ได้ (อ่านทันที) | N09 |
| A087 | P09 | "ใส่เข้าลำดับ" (เลือกลำดับ · แทนของเดิม) | `sequences.enroll` | `crm_enroll_sequence` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N09 |
| A088 | P09 | "ส่งออกข้อมูลของผู้ติดต่อนี้" (ไฟล์ JSON) | **ไม่มี** | — | **ไม่ได้** | N09 |
| A089 | P09 | "ลบข้อมูลส่วนบุคคล" (ยืนยัน + เหตุผล) | **ไม่มี** | — | **ไม่ได้** | N09 |
| A090 | P09 | AI "ทำไมคะแนนร้อน" | `scoring.explain` | `crm_score_explain` | ได้ (อ่านทันที) | N09 |
| A091 | P09 | AI "ร่างข้อความปิดการขาย" | บางส่วน: `emails.draft` | `crm_draft_email` | บางส่วน — ได้ (อ่านทันที) | N09 |
| A092 | P10 | เลือกไฟล์ CSV → จับคู่คอลัมน์ → เลือกวิธีเมื่อซ้ำ → "นำเข้า" | `contacts.import.start` | `crm_import_contacts` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N12 |
| A093 | P11 | ดูคู่ผู้ติดต่อที่น่าจะซ้ำ | `contacts.duplicates.list` | `crm_contact_duplicates` | ได้ (อ่านทันที) | N13 |
| A094 | P11 | "รวม" (เลือกตัวที่เก็บ + ค่าต่อฟิลด์ · ยืนยัน + เหตุผล) | `contacts.merge` | — | **ไม่ได้** | N13 |
| A095 | P12 | ดูรายชื่อบริษัท + กรอง + หน้า | `companies.list` | — | **ไม่ได้** | N14 |
| A096 | P12 | "บันทึกมุมมองนี้" | **ไม่มี** | — | **ไม่ได้** | N14 |
| A097 | P12 | "ลบมุมมอง" | **ไม่มี** | — | **ไม่ได้** | N14 |
| A098 | P12 | "นำเข้า CSV" บริษัท | **ไม่มี** | — | **ไม่ได้** | N12 |
| A099 | P12 | "ส่งออก CSV" บริษัท | **ไม่มี** | — | **ไม่ได้** | N14 |
| A100 | P13 | "บันทึก" บริษัทใหม่ (+ เลือกบริษัทแม่) | `companies.create` | `crm_create_company` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N16 |
| A101 | P13 | เจอบริษัทที่เก็บถาวรไว้ → "กู้คืน" (ยืนยัน + เหตุผล) | **ไม่มี** | — | **ไม่ได้** | N16 |
| A102 | P14 | ดูบริษัท 360 (ผู้ติดต่อ · ดีล · เอกสาร/ยอดค้าง · กิจกรรม · พอร์ทัล) | `companies.get` | `crm_company_360` | ได้ (อ่านทันที) | N15 |
| A103 | P14 | เมนู … → "แก้ไขข้อมูลบริษัท" | `companies.update` | `crm_update_company` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N15 |
| A104 | P14 | เมนู … → "เปลี่ยนผู้ดูแล" | `companies.setOwner` | `crm_set_company_owner` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N15 |
| A105 | P14 | เมนู … → "ตั้งบริษัทแม่" | **ไม่มี** | — | **ไม่ได้** | N15 |
| A106 | P14 | เมนู … → "รวมกับบริษัทที่ซ้ำ" | `companies.merge` | — | **ไม่ได้** | N13 |
| A107 | P14 | เมนู … → "เก็บถาวร" (ยืนยัน + เหตุผล) | `companies.archive` | — | **ไม่ได้** | N15 |
| A108 | P14 | "แก้ขั้นเป็น ลูกค้าเป้าหมาย" (แก้ lifecycle) | **ไม่มี** | — | **ไม่ได้** | N15 |
| A109 | P14 | "เพิ่มผู้ติดต่อ" เข้าบริษัท (บทบาท · ตำแหน่ง · เป็นหลัก) | `companies.contacts.add` | `crm_company_add_contact` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N15 |
| A110 | P14 | เปลี่ยนบทบาทของผู้ติดต่อในบริษัท | บางส่วน: `companies.contacts.add` | `crm_company_add_contact` | บางส่วน — ได้ (ข้อเสนอ → คนกดยืนยัน) | N15 |
| A111 | P14 | "เป็นผู้ติดต่อหลัก" | บางส่วน: `companies.contacts.add` | `crm_company_add_contact` | บางส่วน — ได้ (ข้อเสนอ → คนกดยืนยัน) | N15 |
| A112 | P14 | "ออกจากบริษัท" | `companies.contacts.remove` | `crm_company_remove_contact` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N15 |
| A113 | P14 | "เชิญเข้าพอร์ทัล" | `portal.invite` | `crm_portal_invite` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N15 |
| A114 | P14 | "ถอนสิทธิ์" พอร์ทัล | `portal.revoke` | — | **ไม่ได้** | N15 |
| A115 | P14 | คำขอจากพอร์ทัล "อนุมัติ" / "ไม่อนุมัติ" | **ไม่มี** | — | **ไม่ได้** | N15 |
| A116 | P14 | AI "สรุปบริษัท" | บางส่วน: `companies.get` | `crm_company_360` | บางส่วน — ได้ (อ่านทันที) | N15 |
| A117 | P14 | AI "โอกาสต่อยอด" | บางส่วน: `companies.get` | `crm_company_360` | บางส่วน — ได้ (อ่านทันที) | N15 |
| A118 | P15 | ดูคู่บริษัทที่น่าจะซ้ำ | `companies.duplicates.list` | `crm_company_duplicates` | ได้ (อ่านทันที) | N13 |
| A119 | P15 | "รวม" บริษัท (เลือกค่าต่อฟิลด์ · ยืนยัน + เหตุผล) | `companies.merge` | — | **ไม่ได้** | N13 |
| A120 | P16 | ดูกล่องจดหมาย + "ค้นหา" + กล่อง "ยังไม่จับคู่" | `emails.threads.list` | `crm_email_thread` | ได้ (อ่านทันที) | N17 |
| A121 | P16,P17 | เขียน/ตอบอีเมล → "ส่ง" (ผู้รับ · หัวข้อ · เนื้อหา · แม่แบบ) | `emails.send` | `crm_send_email` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N18 |
| A122 | P16,P17 | แนบไฟล์ในอีเมล | **ไม่มี** | — | **ไม่ได้** | N18 |
| A123 | P16,P17 | ตั้งเวลาส่ง | `emails.schedule` | `crm_schedule_email` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N18 |
| A124 | P16,P17 | เลือกแม่แบบอีเมลมาเติม | `emails.templates.list` | `crm_email_templates` | ได้ (อ่านทันที) | N18 |
| A125 | P16 | การ์ด "การส่งของฉัน" (ชื่อผู้ส่ง · ลายเซ็น) → "บันทึก" | `emails.userSettings.set` | — | **ไม่ได้** | N31 |
| A126 | P17 | ดูเธรดอีเมล | `emails.thread.get` | `crm_email_thread_get` | ได้ (อ่านทันที) | N18 |
| A127 | P17 | เปิด/ดาวน์โหลดไฟล์แนบของอีเมล | **ไม่มี** | — | **ไม่ได้** | N18 |
| A128 | P17 | จับคู่อีเมลที่ยังไม่จับคู่กับผู้ติดต่อ ("ค้นหา" → เลือก) | **ไม่มี** | — | **ไม่ได้** | N18 |
| A129 | P18 | ดูสารบัญ "ข้อมูลกำหนดเอง" | `objects.list` | `crm_objects` | ได้ (อ่านทันที) | N19 |
| A130 | P19 | ดูรายการของวัตถุ + "กรอง" + มุมมอง + หน้า | `records.list` | `crm_records_query` | ได้ (อ่านทันที) | N19 |
| A131 | P19 | "เพิ่ม" รายการ | `records.create` | `crm_create_record` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N20 |
| A132 | P19 | "นำเข้า CSV" รายการ | **ไม่มี** | — | **ไม่ได้** | N12 |
| A133 | P19 | "บันทึกมุมมอง" (ส่วนตัว/ทีม) | **ไม่มี** | — | **ไม่ได้** | N19 |
| A134 | P19 | เปลี่ยนชื่อมุมมอง | **ไม่มี** | — | **ไม่ได้** | N19 |
| A135 | P19 | ลบมุมมอง | **ไม่มี** | — | **ไม่ได้** | N19 |
| A136 | P20 | ดูรายการเดี่ยว (ฟิลด์ · ไฟล์ · กิจกรรม) | `records.get` | `crm_record_get` | ได้ (อ่านทันที) | N20 |
| A137 | P20 | "แก้ไขข้อมูล" → "บันทึก" | `records.update` | `crm_update_record` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N20 |
| A138 | P20 | "เก็บถาวร" รายการ | `records.archive` | `crm_archive_record` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N20 |
| A139 | P22 | ดูรายงาน 8 แท็บ (ภาพรวม · พยากรณ์ · กรวย · พนักงาน · กิจกรรม · เหตุผลแ | `reports.get` | `crm_reports` | ได้ (อ่านทันที) | N21 |
| A140 | P22 | "ส่งออก CSV" รายงาน (เริ่มงาน → รอ → ดาวน์โหลด) | `reports.export.start` | — | **ไม่ได้** | N21 |
| A141 | P22 | "ส่งรายงานตามรอบ" → "บันทึก" (ความถี่ · ผู้รับ) | **ไม่มี** | — | **ไม่ได้** | N21 |
| A142 | P22 | ลบรอบส่งรายงาน | **ไม่มี** | — | **ไม่ได้** | N21 |
| A143 | P23 | ดู "คอมมิชชันของฉัน" | `commissions.mine` | `crm_commissions_mine` | ได้ (อ่านทันที) | N22 |
| A144 | P24 | สลับรุ่นหน้าจอ CRM (v1 ↔ v2) | **ไม่มี** | — | **ไม่ได้** | N23 |
| A145 | P24 | ผูกห้องแชทของทีม → "บันทึก" | **ไม่มี** | — | **ไม่ได้** | N23 |
| A146 | P24 | "เลิกผูก" ห้องแชทของทีม | **ไม่มี** | — | **ไม่ได้** | N23 |
| A147 | P24 | ระยะเก็บข้อมูล (วันเก็บไฟล์ส่งออก · เดือนเก็บ lead) → "บันทึก" | **ไม่มี** | — | **ไม่ได้** | N23 |
| A148 | P24 | "ขอไฟล์ CSV" / "ขอไฟล์ JSON" (ส่งออกทั้งร้าน · เหตุผล) | **ไม่มี** | — | **ไม่ได้** | N23 |
| A149 | P24 | "ดูสถานะล่าสุด" / "ดาวน์โหลด" ไฟล์ส่งออกทั้งร้าน | **ไม่มี** | — | **ไม่ได้** | N23 |
| A150 | P25 | "สร้าง pipeline" (ชื่อ + เทมเพลตขั้น) | `pipelines.create` | `crm_create_pipeline` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N24 |
| A151 | P25 | เปลี่ยนชื่อ pipeline | `pipelines.update` | `crm_update_pipeline` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N24 |
| A152 | P25 | "ตั้งเป็นค่าเริ่มต้น" | `pipelines.update` | `crm_update_pipeline` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N24 |
| A153 | P25 | ตั้งขั้นเมื่อใบเสนอราคาถูกตอบรับ/ปฏิเสธ | `pipelines.update` | `crm_update_pipeline` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N24 |
| A154 | P25 | "เก็บถาวร" pipeline (ยืนยัน + เหตุผล) | **ไม่มี** | — | **ไม่ได้** | N24 |
| A155 | P25 | "กู้คืน" pipeline | **ไม่มี** | — | **ไม่ได้** | N24 |
| A156 | P26 | "เพิ่มขั้น" | `stages.add` | `crm_add_stage` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N24 |
| A157 | P26 | แก้ขั้น (ชื่อ · ชนิด · % · วันนิ่ง · ฟิลด์บังคับ) → "บันทึก" | `stages.update` | `crm_update_stage` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N24 |
| A158 | P26 | "ขึ้น" / "ลง" เรียงขั้น | `stages.reorder` | `crm_reorder_stages` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N24 |
| A159 | P26 | "ลบ" ขั้น | **ไม่มี** | — | **ไม่ได้** | N24 |
| A160 | P27 | "เพิ่ม" เหตุผลที่แพ้ | **ไม่มี** | — | **ไม่ได้** | N24 |
| A161 | P27 | แก้ชื่อเหตุผลที่แพ้ | **ไม่มี** | — | **ไม่ได้** | N24 |
| A162 | P27 | เปิด/ปิดใช้เหตุผลที่แพ้ | **ไม่มี** | — | **ไม่ได้** | N24 |
| A163 | P28 | ตั้งการมองเห็น (บทบาท × ชนิดข้อมูล) | **ไม่มี** | — | **ไม่ได้** | N25 |
| A164 | P28 | กลับไปใช้ค่าเริ่มต้น | **ไม่มี** | — | **ไม่ได้** | N25 |
| A165 | P28 | "เพิ่มการตั้งทับ" (ต่อทีม/pipeline) | **ไม่มี** | — | **ไม่ได้** | N25 |
| A166 | P28 | ลบการตั้งทับ | **ไม่มี** | — | **ไม่ได้** | N25 |
| A167 | P29 | "สร้าง" วัตถุกำหนดเอง (จากเทมเพลต/เปล่า) | **ไม่มี** | — | **ไม่ได้** | N26 |
| A168 | P29 | "แก้ไข" วัตถุ | **ไม่มี** | — | **ไม่ได้** | N26 |
| A169 | P29 | "เก็บถาวร" วัตถุ (พิมพ์ key + เหตุผล) | **ไม่มี** | — | **ไม่ได้** | N26 |
| A170 | P29 | กู้คืนวัตถุ | **ไม่มี** | — | **ไม่ได้** | N26 |
| A171 | P29 | เพิ่มหมวดฟิลด์ | **ไม่มี** | — | **ไม่ได้** | N26 |
| A172 | P29 | แก้หมวดฟิลด์ | **ไม่มี** | — | **ไม่ได้** | N26 |
| A173 | P29 | เรียงหมวดฟิลด์ | **ไม่มี** | — | **ไม่ได้** | N26 |
| A174 | P29 | ลบหมวดฟิลด์ | **ไม่มี** | — | **ไม่ได้** | N26 |
| A175 | P29 | เพิ่มฟิลด์ (ชนิด · ตัวเลือก · บังคับ) | **ไม่มี** | — | **ไม่ได้** | N26 |
| A176 | P29 | แก้ฟิลด์ | **ไม่มี** | — | **ไม่ได้** | N26 |
| A177 | P29 | เรียงฟิลด์ | **ไม่มี** | — | **ไม่ได้** | N26 |
| A178 | P29 | เก็บฟิลด์ | **ไม่มี** | — | **ไม่ได้** | N26 |
| A179 | P29 | กู้คืนฟิลด์ | **ไม่มี** | — | **ไม่ได้** | N26 |
| A180 | P30 | "สร้างคีย์" API (ชุดสิทธิ์ · ตัวกรอง · วันหมดอายุ) | **ไม่มี** | — | **ไม่ได้** | N27 |
| A181 | P30 | "เพิกถอน" คีย์ | **ไม่มี** | — | **ไม่ได้** | N27 |
| A182 | P30 | "เพิ่ม URL" webhook → "บันทึกปลายทาง" | **ไม่มี** | — | **ไม่ได้** | N27 |
| A183 | P30 | "พักไว้" / เปิด webhook | **ไม่มี** | — | **ไม่ได้** | N27 |
| A184 | P30 | ลบ webhook | **ไม่มี** | — | **ไม่ได้** | N27 |
| A185 | P31 | ดูกฎอัตโนมัติ + บันทึกการทำงาน | `automation.rules.list` | `crm_automation_rules` | ได้ (อ่านทันที) | N28 |
| A186 | P31 | สร้างกฎ (เมื่อ… ถ้า… ให้ทำ… · รอ · เงื่อนไข) → "บันทึกกฎ" | **ไม่มี** | — | **ไม่ได้** | N28 |
| A187 | P31 | "แก้" กฎ → "บันทึกกฎ" | **ไม่มี** | — | **ไม่ได้** | N28 |
| A188 | P31 | เปิด/ปิดกฎ | **ไม่มี** | — | **ไม่ได้** | N28 |
| A189 | P31 | "ลบ" กฎ (เหตุผล) | **ไม่มี** | — | **ไม่ได้** | N28 |
| A190 | P31 | "ทดลองรัน" | `automation.dryRun` | `crm_automation_dry_run` | ได้ (อ่านทันที) | N28 |
| A191 | P31 | "ใช้กฎเริ่มต้น 6 กฎ" | **ไม่มี** | — | **ไม่ได้** | N28 |
| A192 | P32 | ดูรายการลำดับการติดตาม | `sequences.list` | `crm_sequences` | ได้ (อ่านทันที) | N29 |
| A193 | P32 | "บันทึกลำดับ" (สร้างใหม่) | `sequences.create` | `crm_create_sequence` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N29 |
| A194 | P33 | ดูลำดับ + ผู้ที่อยู่ในลำดับ + สถิติ | `sequences.get` | `crm_sequence_get` | ได้ (อ่านทันที) | N29 |
| A195 | P33 | แก้ลำดับ (ชื่อ · "เพิ่มขั้น" · "ขึ้น"/"ลง" · เนื้อหาขั้น) → "บันทึก" | **ไม่มี** | — | **ไม่ได้** | N29 |
| A196 | P33 | "เก็บลำดับ" (ยืนยัน + เหตุผล) | **ไม่มี** | — | **ไม่ได้** | N29 |
| A197 | P33 | "พักไว้" ผู้ติดต่อในลำดับ | **ไม่มี** | — | **ไม่ได้** | N29 |
| A198 | P33 | "เดินต่อ" | **ไม่มี** | — | **ไม่ได้** | N29 |
| A199 | P33 | "หยุด" ผู้ติดต่อในลำดับ | `sequences.stop` | `crm_stop_sequence` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N29 |
| A200 | P34 | บันทึกวันทำการ | **ไม่มี** | — | **ไม่ได้** | N29 |
| A201 | P34 | "เพิ่มวันหยุด" | **ไม่มี** | — | **ไม่ได้** | N29 |
| A202 | P34 | ลบวันหยุด | **ไม่มี** | — | **ไม่ได้** | N29 |
| A203 | P34 | นำเข้าวันหยุดราชการของปี | **ไม่มี** | — | **ไม่ได้** | N29 |
| A204 | P35 | ดูกฎแจก lead | `assignment.rules.list` | `crm_assignment_rules` | ได้ (อ่านทันที) | N30 |
| A205 | P35 | "เพิ่มกฎ" → "บันทึกกฎ" | `assignment.rules.create` | `crm_create_assignment_rule` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N30 |
| A206 | P35 | แก้กฎ → "บันทึกกฎ" | **ไม่มี** | — | **ไม่ได้** | N30 |
| A207 | P35 | เปิด/ปิดกฎ | **ไม่มี** | — | **ไม่ได้** | N30 |
| A208 | P35 | ลบกฎ (เหตุผล) | **ไม่มี** | — | **ไม่ได้** | N30 |
| A209 | P35 | "ขึ้น" / "ลง" เรียงกฎ | **ไม่มี** | — | **ไม่ได้** | N30 |
| A210 | P35 | ตั้งผู้รับสำรอง | **ไม่มี** | — | **ไม่ได้** | N30 |
| A211 | P35 | "ทดลอง" แจก lead | `assignment.simulate` | `crm_assignment_simulate` | ได้ (อ่านทันที) | N30 |
| A212 | P36 | บันทึกเส้นทางส่ง/รับ · สำเนา · การติดตามเปิดอ่าน | บางส่วน: `emails.routing.set` | — | **ไม่ได้** | N31 |
| A213 | P36 | "หมุนกุญแจกล่องขาเข้า" (เหตุผล) | `emails.inbound.rotate` | — | **ไม่ได้** | N31 |
| A214 | P36 | เพิ่มโดเมนผู้ส่ง | **ไม่มี** | — | **ไม่ได้** | N31 |
| A215 | P36 | ตรวจสถานะโดเมน (DNS) | **ไม่มี** | — | **ไม่ได้** | N31 |
| A216 | P36 | ส่งอีเมลทดสอบ | **ไม่มี** | — | **ไม่ได้** | N31 |
| A217 | P36 | ทับค่าผู้ส่งต่อผู้ใช้ "แก้ไข" → บันทึก | `emails.userSettings.set` | — | **ไม่ได้** | N31 |
| A218 | P36 | "เพิ่มแม่แบบ" / "แก้ไข" แม่แบบ → บันทึก (HTML) | `emails.templates.upsert` | `crm_save_email_template` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N31 |
| A219 | P36 | ลบแม่แบบ | `emails.templates.delete` | — | **ไม่ได้** | N31 |
| A220 | P37 | ดูลิงก์ติดตาม + สถิติคลิก | `tracking.links.list` | `crm_tracking_links` | ได้ (อ่านทันที) | N32 |
| A221 | P37 | บันทึกการติดตามเว็บ (เปิด/ปิด · แบนเนอร์ยินยอม) + "ดูตัวอย่างแบนเนอร์" | **ไม่มี** | — | **ไม่ได้** | N32 |
| A222 | P37 | "ตรวจผลกระทบ" โดเมนปลายทาง | **ไม่มี** | — | **ไม่ได้** | N32 |
| A223 | P37 | "บันทึกโดเมนปลายทาง" | **ไม่มี** | — | **ไม่ได้** | N32 |
| A224 | P37 | "สร้างลิงก์" ติดตาม | `tracking.links.create` | `crm_create_tracking_link` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N32 |
| A225 | P37 | เปิด/"ปิด" ลิงก์ | **ไม่มี** | — | **ไม่ได้** | N32 |
| A226 | P37 | ลบลิงก์ ("ยืนยันลบ" + เหตุผล) | **ไม่มี** | — | **ไม่ได้** | N32 |
| A227 | P37 | QR ของลิงก์ | **ไม่มี** | — | **ไม่ได้** | N32 |
| A228 | P38 | ตั้งปลายทางฟอร์ม (ระบบ CRM · กฎมอบหมาย · คะแนน · กันสแปม) + "รีเฟรชค่า | **ไม่มี** | — | **ไม่ได้** | N32 |
| A229 | P39 | ดูกฎคะแนน | `scoring.rules.list` | `crm_scoring_rules` | ได้ (อ่านทันที) | N33 |
| A230 | P39 | สร้างกฎเริ่มต้น | **ไม่มี** | — | **ไม่ได้** | N33 |
| A231 | P39 | เพิ่มกฎคะแนน → "บันทึก" | `scoring.rules.create` | `crm_create_scoring_rule` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N33 |
| A232 | P39 | แก้กฎคะแนน | **ไม่มี** | — | **ไม่ได้** | N33 |
| A233 | P39 | เปิด/ปิดกฎคะแนน | **ไม่มี** | — | **ไม่ได้** | N33 |
| A234 | P39 | ลบกฎคะแนน ("ยืนยันลบ" + เหตุผล) | **ไม่มี** | — | **ไม่ได้** | N33 |
| A235 | P39 | บันทึกระดับคะแนน ร้อน/อุ่น/เย็น + อายุแต้ม | **ไม่มี** | — | **ไม่ได้** | N33 |
| A236 | P39 | ดูผลก่อนคำนวณใหม่ | **ไม่มี** | — | **ไม่ได้** | N33 |
| A237 | P39 | คำนวณคะแนนใหม่ทั้งร้าน (เหตุผล) | `scoring.recompute` | — | **ไม่ได้** | N33 |
| A238 | P40 | ดูกฎคอมมิชชัน + รายการรออนุมัติ | `commissions.pending` | `crm_commissions_pending` | ได้ (อ่านทันที) | N34 |
| A239 | P40 | เพิ่มกฎคอมมิชชัน → "บันทึกกฎ" | **ไม่มี** | — | **ไม่ได้** | N34 |
| A240 | P40 | แก้กฎคอมมิชชัน | **ไม่มี** | — | **ไม่ได้** | N34 |
| A241 | P40 | "อนุมัติที่เลือก" | `commissions.approve` | `crm_approve_commission` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N34 |
| A242 | P40 | "ยืนยันไม่อนุมัติ" (เหตุผล) | `commissions.reject` | — | **ไม่ได้** | N34 |
| A243 | P40 | ส่งคอมมิชชันที่อนุมัติแล้วไป payroll | **ไม่มี** | — | **ไม่ได้** | N34 |
| A244 | P40 | "บันทึกค่าตั้ง" คอมมิชชันของร้าน | **ไม่มี** | — | **ไม่ได้** | N34 |
| A245 | P41 | ตั้งช่องทางของแต่ละเรื่อง (เทมเพลต × 3 ช่องทาง) ของร้าน | **ไม่มี** | — | **ไม่ได้** | N35 |
| A246 | P41 | ช่วงห้ามรบกวนของร้าน → "บันทึก" | **ไม่มี** | — | **ไม่ได้** | N35 |
| A247 | P41 | แท็บ "ของฉัน": เปิด/ปิดช่องทาง | `notifications.prefs.set` | — | **ไม่ได้** | N35 |
| A248 | P41 | แท็บ "ของฉัน": ช่วงเงียบ → "บันทึกค่าของฉัน" | `notifications.prefs.set` | — | **ไม่ได้** | N35 |
| A249 | P42 | ดูตารางโควตา + ความคืบหน้า + "เปิดงวดนี้" | `quotas.board` | `crm_quota_board` | ได้ (อ่านทันที) | N36 |
| A250 | P42 | ตั้งเป้าพนักงาน/ทีม → "บันทึก" | `quotas.set` | `crm_set_quota` | ได้ (ข้อเสนอ → คนกดยืนยัน) | N36 |
| A251 | P43 | ตั้งค่าพอร์ทัล (เปิด/ปิด · วิธีเข้า · บอร์ดรับเรื่อง · โชว์ดีล) → "บัน | **ไม่มี** | — | **ไม่ได้** | N37 |
| A252 | P44 | ดูแผนผังการเชื่อมต่อ + สถานะ + งานเบื้องหลัง | `integrations.status` | — | **ไม่ได้** | N38 |
| A253 | P44 | ตั้งระบบปลายทาง (สมาชิก/บัญชี/บอร์ดงาน/แชท/คลัง) → "บันทึก" | `integrations.targets.set` | — | **ไม่ได้** | N38 |
| A254 | X1 | "สร้างทีม" (ชื่อ · สาขา) | `teams.create` | — | **ไม่ได้** | N39 |
| A255 | X1 | เปลี่ยนชื่อทีม | `teams.update` | — | **ไม่ได้** | N39 |
| A256 | X1 | บันทึกสาขาของทีม | `teams.update` | — | **ไม่ได้** | N39 |
| A257 | X1 | ตั้ง/เอาออกหัวหน้าทีม | บางส่วน: `teams.members.set` | — | **ไม่ได้** | N39 |
| A258 | X1 | "เพิ่ม" สมาชิกทีม | `teams.members.set` | — | **ไม่ได้** | N39 |
| A259 | X1 | "ออกจากทีม" | `teams.members.set` | — | **ไม่ได้** | N39 |
| A260 | X1 | เปิด/ปิด "รับ lead" ของสมาชิก | `teams.members.set` | — | **ไม่ได้** | N39 |
| A261 | X1 | "เก็บทีมถาวร" | `teams.archive` | — | **ไม่ได้** | N39 |
| A262 | X1 | "กู้คืนทีม" | **ไม่มี** | — | **ไม่ได้** | N39 |

## 4. AI tool / MCP

### 4.1 กลไกที่พบจริงในโค้ด
1. **ทะเบียนเดียว** — AI tool ของ CRM ไม่ได้เขียนมือ: `M/api/tools.ts` `crmToolInfos()` สร้างจาก `CRM_OPS.filter(o => o.tool)` (ชื่อ tool + สคีมา JSON มาจาก zod ของ op ตัวเดียวกับ REST) · `src/lib/ai/tools-crm.ts` เป็นตัวห่อบาง ๆ ใส่เข้าทะเบียน `src/lib/ai/tools.ts` · รายชื่อในสกิล `crm` อยู่ที่ `src/lib/ai/skills.ts:637`
2. **อ่าน** (op kind read) → รันทันทีด้วย actor `assistant` = สิทธิ์ของ "คนที่ถาม" ∩ `ASSISTANT_READ_SCOPES` (`M/api/tools.ts`) + การมองเห็นตามทีม/สาขาของคนนั้น · ไม่รู้ว่าใครถาม = ปฏิเสธ · ผลถูกตัดเหลือ 20 แถวและตัดค่าอ่อนไหว (`present()`)
3. **เขียน** (write/danger) → **ไม่ทำเอง** สร้าง "ข้อเสนอ" kind `crm.<op id>` (`createProposal`) ให้คนกดยืนยัน · ตอนยืนยันรัน op เดิมด้วยสิทธิ์ของคนกด (`dispatchCrmKind`) · op ที่ `tool.risk: "DESTRUCTIVE"` ยืนยัน 2 ชั้น · ข้อเสนอหมดอายุ 24 ชม.
4. **ไม่มี generic bridge** สำหรับ CRM: `CRM_OPS_VIA_TOOL = {}` (`M/api/assistant-coverage.ts`) และไม่มี tool แบบ "เรียก op ใดก็ได้" ⇒ สิ่งที่ไม่มี `tool:` = AI ทำไม่ได้ · op 40 ตัวถูกประกาศ "ไม่เปิด" พร้อมเหตุผล 13 กลุ่ม (ด่าน fitness F13.21 บังคับให้ทุก op ต้องถูกตัดสิน): danger ทั้งหมด (ลบ/รวม/เก็บ/ปฏิเสธคอมมิชชัน/คิดคะแนนใหม่) · ส่งออกไฟล์ · ส่งหลายคนพร้อมกัน · ตั้งค่าอีเมล/กุญแจ · การเชื่อมระบบ · ทีมขาย (การควบคุมสิทธิ์) · settings ก้อนรวม · การแจ้งเตือนส่วนตัว · ซ้ำกับ `crm_search`
5. **MCP** (`src/lib/mcp/server.ts`, `src/lib/mcp/tools.ts`, `docs/api/MCP.md`) ยื่นทะเบียน tool ชุดเดียวกัน 2 ทาง:
   - **คีย์ API** (`shark_…`): ผ่านด่านชุดเดียวกับ `/api/v1/ai/tools/<name>` · **tool อ่านของ CRM ถูกปฏิเสธเสมอ** (`DENY_KEY_CRM_READ` ใน `src/lib/ai/tool-access.ts:361` — คีย์ไม่ใช่คน ให้ไปอ่านทาง REST) · tool เขียนใช้ได้ตาม scope ของคีย์ และออกมาเป็นข้อเสนอให้เจ้าของร้านกดยืนยันในแอปเลขา
   - **OAuth ของคน** (`leka_at_…`): พื้นผิว = สิ่งที่แผงผู้ช่วยในแอปยื่นให้คนนั้น (`personSurfaceVerdict` → `toolVerdict` ด้วย `crmCan`) ⇒ อ่านได้ตามสิทธิ์ของคน · เขียนต้องมี scope `leka:propose` และยังเป็นข้อเสนอ · กรองเพิ่มด้วยสกิลที่ติ๊กตอนเชื่อม / `?skills=` / `?mode=read`
6. ผู้ช่วยในแอป (เลขา) ใช้ทางเดียวกับข้อ 2–3 โดย actor = คนที่ login · ข้อเสนอยืนยันในแอปผ่าน `/api/mobile/proposals/confirm|reject` (กล่องรออนุมัติ) · บนเว็บมีปุ่ม AI เฉพาะจุด (`runAssistAction` → `M/ai-bridges.ts`) และการ์ดข้อเสนอ (`C/ai/CrmAiProposalCard.tsx`)

ผลต่อเป้าหมาย "AI เสียงทำได้ทุกอย่างที่คนทำได้": วันนี้ AI **เขียนตรงไม่ได้เลย** (ทุก write = ข้อเสนอ) และ 151 จาก 262 การกระทำยังไม่มีทางเลย

### 4.2 รายชื่อ AI tool (90)

อ่าน (43): `crm_list_activities` · `crm_calendar` · `crm_activity_get` · `crm_assignment_rules` · `crm_assignment_simulate` · `crm_deals_at_risk` · `crm_reports` · `crm_quota_progress` · `crm_commissions_mine` · `crm_automation_rules` · `crm_automation_dry_run` · `crm_company_360` · `crm_company_duplicates` · `crm_contact_360` · `crm_contact_duplicates` · `crm_search` · `crm_list_deals` · `crm_pipeline_summary` · `crm_forecast` · `crm_deal_360` · `crm_pipelines` · `crm_email_thread` · `crm_email_thread_get` · `crm_draft_email` · `crm_email_templates` · `crm_stale_deals` · `crm_activities_due` · `crm_objects` · `crm_records_query` · `crm_record_get` · `crm_portal_access` · `crm_object_schema` · `crm_quotas` · `crm_quota_board` · `crm_commissions` · `crm_commissions_pending` · `crm_scoring_rules` · `crm_score_explain` · `crm_sequences` · `crm_sequence_get` · `crm_sequence_stats` · `crm_tracking_links` · `crm_tracking_link_stats`

เขียน/ข้อเสนอ (47): `crm_log_activity` · `crm_complete_activity` · `crm_reschedule_activity` · `crm_issue_invoice` · `crm_create_pipeline` · `crm_update_pipeline` · `crm_add_stage` · `crm_update_stage` · `crm_reorder_stages` · `crm_update_activity` · `crm_create_assignment_rule` · `crm_create_task_card` · `crm_create_company` · `crm_update_company` · `crm_set_company_owner` · `crm_company_add_contact` · `crm_company_remove_contact` · `crm_create_lead` · `crm_update_contact` · `crm_set_lead_status` · `crm_assign` · `crm_set_contact_tags` · `crm_set_contact_opt_out` · `crm_set_tracking_opt_out` · `crm_convert` · `crm_import_contacts` · `crm_create_deal` · `crm_update_deal` · `crm_move_deal` · `crm_reassign_deal` · `crm_set_deal_lines` · `crm_issue_quotation` · `crm_send_email` · `crm_schedule_email` · `crm_save_email_template` · `crm_set_next_step` · `crm_create_record` · `crm_update_record` · `crm_archive_record` · `crm_portal_invite` · `crm_set_quota` · `crm_approve_commission` · `crm_create_scoring_rule` · `crm_create_sequence` · `crm_enroll_sequence` · `crm_stop_sequence` · `crm_create_tracking_link`

## 5. มือถือวันนี้

### 5.1 จอ native ที่มีแล้ว 4 จอ (`apps/mobile/app/(app)/crm/` — ใบ C3.7 · รวม 740 บรรทัด)
| ไฟล์ | จอ | ทำอะไรได้ | endpoint |
|---|---|---|---|
| `index.tsx` (179) | "ดีลของฉัน" | รายการดีล OPEN ของตัวเอง · ชิปกรองตามขั้น · ปุ่มโทร (`Linking tel:`) · เปิดจากแจ้งเตือน `?dealId=` — **อ่านอย่างเดียว** ไม่มีย้ายขั้น/แก้ดีล | `GET /api/mobile/crm/deals` · `GET …/deals/[id]` |
| `tasks.tsx` (185) | "งานวันนี้" | งานวันนี้/เลยกำหนด/เสร็จแล้ว · ติ๊กเสร็จ · ทางเข้าสแกนนามบัตร | `GET /api/mobile/crm/tasks` · `POST …/tasks/[id]/complete` |
| `call-log.tsx` (187) | "บันทึกสาย" | เด้งเองหลังวางสาย (`useCallPrompt`) · ผลสาย · ทิศทาง · ระยะเวลา · โน้ต · งานถัดไป — ไม่มีไฟล์เสียง/ถอดเสียง | `GET/POST /api/mobile/crm/call-log` (บังคับ `idempotencyKey`) |
| `scan-card.tsx` (178) | "สแกนนามบัตร" | ถ่าย/เลือกรูป (`expo-image-picker`) → ร่างผู้ติดต่อ → รับ/ทิ้ง | `POST /api/mobile/crm/scan-card` · `…/[proposalId]/accept` · `…/reject` |

ครอบคลุมการกระทำในข้อ 2 เพียงบางส่วนของ: A009–A010 (อ่าน, เฉพาะของตัวเอง) · A058 (เสร็จ) · A038 (บันทึกสาย ไม่มีไฟล์เสียง) · A070–A072 (สแกนนามบัตร) ≈ 7 จาก 262

### 5.2 `/api/mobile/crm/*` (8 route) เทียบกับ `/api/v1/crm`
| เรื่อง | `/api/mobile/crm/*` | `/api/v1/crm/*` |
|---|---|---|
| ตัวตน | **คน**: `Authorization: Bearer <session แอป>` + `X-Tenant-Id` → `requireMobile` (`src/lib/mobile/auth.ts:74`) → Membership จริง → `toMemberActor` | **คีย์ API ของร้าน** `shark_…` (scope `crm.*`) — ไม่มีทางของคน |
| ระบบ CRM | `?systemId=` หรือระบบ v2 ใบแรก (`M/mobile.ts resolveSystem`) · v1 = 409 `CRM_V2_DISABLED` | คีย์ผูกระบบ หรือ `X-Shark-System` · v1 = 409 `crm_v2_disabled` |
| สิทธิ์ | `crmCan` + การมองเห็นของคนนั้น (มองไม่เห็น = 404) | scope ของคีย์ + ระดับคีย์ (readonly/operate/admin) |
| รูปข้อมูล | DTO เฉพาะจอ เขียนมือ (`MobileDealDto` `MobileTaskDto` ใน `M/mobile.ts`) · error `{ error, message }` ไทย | ซองมาตรฐานของ `src/lib/api/respond.ts` + สคีมา zod ต่อ op + OpenAPI |
| กันซ้ำ | `idempotencyKey` ใน body (เฉพาะ call-log) | header `Idempotency-Key` |
| เพดาน | 120 ครั้ง/นาที **ต่อผู้ใช้** (สแกน 10/นาที) — `src/lib/mobile/crm-routes.ts` | ถังต่อคีย์ (`M/api/rate.ts`) |
| ทะเบียน | ไม่มี — route ละไฟล์ เรียกบริการผ่าน facade | ทะเบียน op เดียว (REST + OpenAPI + AI tool) |

ผลที่ตามมา: จอ native ใหม่ **เรียก `/api/v1/crm` ด้วย session ของผู้ใช้ไม่ได้** ในสภาพปัจจุบัน — ต้องเลือกระหว่าง (ก) เพิ่มทางเข้าแบบ "คน" ให้ทะเบียน op เดิม (แกน `runOpAsActor` ใน `src/lib/api/run.ts` รองรับ actor ชนิด `user` อยู่แล้ว — ใช้ตอนยืนยันข้อเสนอ) หรือ (ข) เขียน route มือถือเพิ่มทีละเส้นแบบ 8 เส้นที่มี

### 5.3 ส่วนที่เหลือเปิดเว็บอย่างไร
- แอปไม่มี WebView แยกของ CRM: หน้าแรกของแอป `apps/mobile/app/(app)/index.tsx` คือ WebView ของ `/app` ทั้งกิจการ เปิดด้วยรหัสใช้ครั้งเดียว 60 วินาที (`POST /api/mobile/webview-session` → `/api/mobile/webview-exchange?code=`) — ห้ามส่ง Bearer ใน URL · จอ native อื่นสั่งเปิดพาธเว็บผ่าน `navigate("/", { open: <href> })`
- ลิงก์จากแจ้งเตือน CRM แปลงเป็นจอ native ด้วย `apps/mobile/src/lib/crm-link.ts` (`/crm/deals/<id>` → ดีลของฉัน · `/crm/activities` → งานวันนี้ · อย่างอื่น → `/crm`)
- ดังนั้นวันนี้หน้าที่เหลือทั้งหมดใช้บนมือถือได้ผ่าน WebView เท่านั้น (ข้อนี้อนุมานจากการไม่มีจอ native อื่นใต้ `apps/mobile/app/(app)/crm/`)

## 6. จุดที่ยาก/ต่างใน native

| เรื่อง | บนเว็บทำอย่างไร (ไฟล์) | ข้อสังเกตสำหรับ native |
|---|---|---|
| ลากการ์ดกระดานดีล | `R/deals/_components/DealBoard.tsx:134` ใช้ hook กลาง `src/components/shared/usePointerBoardDrag.ts` (pointer events · กดค้างบนมือถือ) · ย้ายแบบ optimistic แล้วคืนที่เดิมถ้าบริการปฏิเสธ · มี 3 กล่องแทรก (แพ้/เปิดใหม่/ข้อมูลบังคับ) `DealMoveDialogs.tsx` | ต้องใช้ gesture ของ RN (reanimated/gesture-handler) เขียนใหม่ · จอแคบควรใช้ "คอลัมน์ทีละขั้น + แผ่นเลือกขั้น" แทนการลากข้ามคอลัมน์ · ต้องรองรับ 409 `stage_requirements` |
| ตารางกว้าง | ตารางดีล `DealTable.tsx` (เลือกหลายแถว + แถบ bulk) · ผู้ติดต่อ `ContactListTools.tsx` · บริษัท · รายการวัตถุ (คอลัมน์ตามฟิลด์กำหนดเอง `R/objects/[key]/page.tsx`) · รายงานต่อพนักงาน | เปลี่ยนเป็นการ์ดรายการ + โหมดเลือกหลายรายการ · กรองหลายช่อง (รวม `f.<key>` ของฟิลด์กำหนดเอง) ต้องเป็นแผ่นกรอง · bulk ไม่มีใน REST (ยิงทีละรายการ) |
| กราฟ/รายงาน | `C/reports/ReportsView.tsx` (472 บรรทัด · server component · แท่งทำจาก `<i style width%>` ไม่มีไลบรารีกราฟ) · 8 แท็บ | วาดแท่ง/กรวยเองด้วย View ได้ (ไม่ต้องพึ่งไลบรารี) · ข้อมูลมีครบใน `reports.get` · ส่งออก CSV เป็นงาน async 2 จังหวะ (`reports.export.start/get`) |
| เขียนอีเมล | `C/emails/EmailComposer.tsx` — เนื้อหาเป็น `<textarea>` ธรรมดา (ไม่ใช่ rich text) · แม่แบบเป็น HTML (`bodyHtml`) · แนบไฟล์ส่งเป็น base64 ใน server action · ตั้งเวลาส่ง | ตัวเขียนไม่ยาก แต่ **REST `emails.send` ไม่รับไฟล์แนบ** · การแสดงเธรด HTML ขาเข้า (`EmailThread.tsx`) ต้องใช้ WebView ย่อยหรือแปลงเป็นข้อความ · แก้แม่แบบ HTML (`EmailSettingsForm.tsx:594`) ไม่เหมาะกับจอเล็ก |
| นำเข้า/ส่งออก CSV | นำเข้า: อ่านไฟล์ฝั่ง client แล้วจับคู่คอลัมน์ (`ContactImportPanel.tsx` · ≤ 5,000 แถว inline / 50,000 ผ่านงาน · 10 MB) · บริษัท/เรคคอร์ดส่งข้อความ CSV ตรง ๆ · ส่งออก: สร้าง Blob ดาวน์โหลด (`ContactListTools.tsx:254`) | ต้องใช้ document picker + แยก CSV ในเครื่อง + share sheet สำหรับไฟล์ออก · REST มีเฉพาะ `contacts.import.start` `contacts.export` `records.export` `reports.export.*` — **ไม่มี** นำเข้า/ส่งออกบริษัท · ส่งออกดีล · นำเข้าเรคคอร์ด · ส่งออกผ่าน REST ต้องคีย์ admin |
| ตัวสร้างวัตถุกำหนดเอง | `R/settings/objects/_components/ObjectsAdmin.tsx` (525) + ตัวออกแบบฟิลด์ที่ยืมจากระบบสมาชิก `src/components/member/FieldDesigner.tsx` (1,298 บรรทัด · หมวด · ฟิลด์ · เรียง · เก็บ/กู้คืน) | ไม่มี REST เลย (13 การกระทำ) · ฟอร์มเรคคอร์ดต้องเรนเดอร์ตามสคีมา (`objects.schema.get` · `M/object-schema.ts` รวมชนิด FILE) = ต้องมีตัวเรนเดอร์ฟอร์มไดนามิกใน native |
| ตัวสร้างกฎอัตโนมัติ | `C/automation/CrmAutomationBuilder.tsx` (595) — ประโยคไทย "เมื่อ… ถ้า… ให้ทำ…" · เงื่อนไข ≤ 20 · การกระทำ ≤ 20 · ขั้น "รอ" · ทดลองรัน (`M/automation-shared.ts`) | REST มีแค่อ่านรายการ + dry-run · สร้าง/แก้/เปิดปิด/ลบ ไม่มี · UI หลายชั้นซ้อนควรทำเป็นตัวช่วยทีละขั้น · ตัวแก้ลำดับติดตาม (`SequenceEditor.tsx` 432) และกฎแจก lead (`CrmAssignmentManager.tsx` 590) ลักษณะเดียวกัน |
| อัปโหลดไฟล์ | ไฟล์แนบ `R/activities/_components/FilesPanel.tsx:53` (FormData → `attachFileAction` · ตารางชนิดไฟล์อนุญาต + เพดาน `CRM_FILE_MAX_BYTES` ใน `M/files.ts`) · ไฟล์เสียงสาย `C/call/CrmCallLogModal.tsx:222` · รูปนามบัตร · ไฟล์แนบอีเมล | ไม่มี op ไฟล์ใน REST CRM เลย · มือถือมีทางอัปโหลดเฉพาะนามบัตร · ต้องออกแบบทางอัปโหลด (multipart/presigned) + ทางเปิดไฟล์ private |
| ยืนยัน + เหตุผล | การกระทำอันตราย (ลบดีล · รวม · เก็บถาวร · โอนกลุ่ม · ส่งออก · ลบข้อมูลส่วนบุคคล) ใช้รูป `{ confirm, reason }` สองจังหวะในทุก server action | ทำเป็นแผ่นยืนยันกลางตัวเดียว · ถ้าให้ AI เสียงทำ ต้องตัดสินใจว่าจะรับ "ยืนยันด้วยเสียง" อย่างไร (วันนี้ op danger ไม่เป็น tool เลย) |
| มุมมองที่บันทึก | `C/views/SavedViewControls.tsx` + `M/views.ts` (ดีล/ผู้ติดต่อ/บริษัท) และมุมมองของวัตถุ (`saveObjectViewAction`) | ไม่มี REST · ถ้าไม่ทำใน native ตัวกรองที่ทีมบันทึกไว้จะหายบนมือถือ |
| โทร + บันทึกเสียง | `C/call/CrmClickToCall.tsx` (`tel:`) · อัปโหลดไฟล์เสียงเอง · ถอดเสียง AI (`M/transcriber.ts`) | แอปบันทึกเสียงสายโทรศัพท์เองไม่ได้ (ข้อจำกัดของ OS) ⇒ คงแบบ "แนบไฟล์เสียง" · จอ call-log เดิมยังไม่มีส่วนนี้ |

## 7. รายการจอ native ที่เสนอ (ครอบคลุม 262 การกระทำ)

ขนาด: S ≈ ฟอร์ม/รายการเดียว · M ≈ รายการ + แผ่นย่อย 2–4 แผ่น · L ≈ หลายแท็บ/ตัวสร้าง/ท่าทางพิเศษ · คอลัมน์ "การกระทำ" อ้างรหัสในข้อ 2

| จอ | ชื่อ | ขนาด | มีแล้ว? | จำนวน | การกระทำที่อยู่ในจอ |
|---|---|---|---|---|---|
| N01 | ภาพรวม CRM | M | ไม่มี | 8 | A001 A002 A003 A004 A005 A006 A007 A008 |
| N02 | ดีล: รายการ · กระดาน · พยากรณ์ (+ เลือกหลายรายการ · มุมมอง) | L | บางส่วน — `index.tsx` "ดีลของฉัน" อ่านอย่างเดียว | 13 | A009 A010 A011 A012 A013 A014 A015 A016 A017 A018 A019 A020 A021 |
| N03 | ดีล 360 (+ รายการสินค้า · เอกสาร · ไฟล์ · แผง AI · การ์ดข้อเสนอ) | L | ไม่มี | 22 | A024 A025 A026 A027 A028 A029 A030 A031 A032 A033 A034 A035 A036 A037 A045 A046 A047 A048 A049 A050 A051 A052 |
| N04 | ฟอร์มเปิดดีล | S | ไม่มี | 2 | A022 A023 |
| N05 | งานติดตาม/กิจกรรม | M | บางส่วน — `tasks.tsx` (ดู + ติ๊กเสร็จ) | 6 | A054 A057 A058 A059 A060 A061 |
| N06 | แผ่นบันทึกกิจกรรม / บันทึกสาย (+ ไฟล์เสียง · สรุป AI) | M | บางส่วน — `call-log.tsx` (ไม่มีไฟล์เสียง/AI) | 9 | A038 A039 A040 A041 A042 A043 A044 A055 A056 |
| N07 | ปฏิทินกิจกรรม | M | ไม่มี | 1 | A062 |
| N08 | ผู้ติดต่อ: รายการ + กรอง + เลือกหลายคน | M | ไม่มี | 6 | A063 A064 A065 A066 A067 A069 |
| N09 | ผู้ติดต่อ 360 (+ ความยินยอม · คะแนน · ลำดับ · ความเป็นส่วนตัว) | L | ไม่มี | 16 | A075 A076 A077 A078 A079 A081 A082 A083 A084 A085 A086 A087 A088 A089 A090 A091 |
| N10 | ฟอร์มเพิ่มผู้ติดต่อ | S | ไม่มี | 2 | A073 A074 |
| N11 | สแกนนามบัตร | S | **มีแล้ว** — `scan-card.tsx` | 3 | A070 A071 A072 |
| N12 | ตัวช่วยนำเข้า CSV (ผู้ติดต่อ · บริษัท · เรคคอร์ด) | M | ไม่มี | 4 | A068 A092 A098 A132 |
| N13 | รายการซ้ำ + แผ่นรวม (ผู้ติดต่อ/บริษัท) | M | ไม่มี | 6 | A080 A093 A094 A106 A118 A119 |
| N14 | บริษัท: รายการ | M | ไม่มี | 4 | A095 A096 A097 A099 |
| N15 | บริษัท 360 (+ ผู้ติดต่อในบริษัท · พอร์ทัล) | L | ไม่มี | 15 | A102 A103 A104 A105 A107 A108 A109 A110 A111 A112 A113 A114 A115 A116 A117 |
| N16 | ฟอร์มเพิ่มบริษัท | S | ไม่มี | 2 | A100 A101 |
| N17 | กล่องจดหมาย | M | ไม่มี | 1 | A120 |
| N18 | เธรดอีเมล + ตัวเขียน | L | ไม่มี | 7 | A121 A122 A123 A124 A126 A127 A128 |
| N19 | ข้อมูลกำหนดเอง: สารบัญ + รายการ + มุมมอง | M | ไม่มี | 5 | A129 A130 A133 A134 A135 |
| N20 | รายการเดี่ยว + ฟอร์มไดนามิก | M | ไม่มี | 4 | A131 A136 A137 A138 |
| N21 | รายงาน 8 แท็บ + ส่งออก + ตั้งรอบส่ง | L | ไม่มี | 4 | A139 A140 A141 A142 |
| N22 | คอมมิชชันของฉัน | S | ไม่มี | 1 | A143 |
| N23 | ตั้งค่า CRM (หน้ารวม · รุ่นหน้าจอ · ห้องแชททีม · ระยะเก็บ/ส่งออกทั้งร้าน) | M | ไม่มี | 6 | A144 A145 A146 A147 A148 A149 |
| N24 | pipeline · ขั้น · เหตุผลที่แพ้ | M | ไม่มี | 14 | A053 A150 A151 A152 A153 A154 A155 A156 A157 A158 A159 A160 A161 A162 |
| N25 | การมองเห็นข้อมูล | M | ไม่มี | 4 | A163 A164 A165 A166 |
| N26 | วัตถุกำหนดเอง + ตัวออกแบบฟิลด์ | L | ไม่มี | 13 | A167 A168 A169 A170 A171 A172 A173 A174 A175 A176 A177 A178 A179 |
| N27 | คีย์ API + webhook | M | ไม่มี | 5 | A180 A181 A182 A183 A184 |
| N28 | กฎอัตโนมัติ (ตัวสร้างกฎ) | L | ไม่มี | 7 | A185 A186 A187 A188 A189 A190 A191 |
| N29 | ลำดับการติดตาม: รายการ · ตัวแก้ไข · วันหยุด | L | ไม่มี | 12 | A192 A193 A194 A195 A196 A197 A198 A199 A200 A201 A202 A203 |
| N30 | มอบหมาย lead อัตโนมัติ | M | ไม่มี | 8 | A204 A205 A206 A207 A208 A209 A210 A211 |
| N31 | ตั้งค่าอีเมล + โดเมน + แม่แบบ | L | ไม่มี | 9 | A125 A212 A213 A214 A215 A216 A217 A218 A219 |
| N32 | ติดตามเว็บ · ลิงก์ติดตาม · ฟอร์มรับลูกค้า | M | ไม่มี | 9 | A220 A221 A222 A223 A224 A225 A226 A227 A228 |
| N33 | คะแนนผู้ติดต่อ | M | ไม่มี | 9 | A229 A230 A231 A232 A233 A234 A235 A236 A237 |
| N34 | คอมมิชชัน: กฎ · อนุมัติ · payroll | M | ไม่มี | 7 | A238 A239 A240 A241 A242 A243 A244 |
| N35 | การแจ้งเตือน (ร้าน + ของฉัน) | S | ไม่มี | 4 | A245 A246 A247 A248 |
| N36 | โควตา | S | ไม่มี | 2 | A249 A250 |
| N37 | ตั้งค่าพอร์ทัลลูกค้า | S | ไม่มี | 1 | A251 |
| N38 | เชื่อมต่อทุกระบบ | S | ไม่มี | 2 | A252 A253 |
| N39 | ทีมขาย (หน้า core) | M | ไม่มี | 9 | A254 A255 A256 A257 A258 A259 A260 A261 A262 |

รวม 39 จอ: S 9 · M 20 · L 10 · มีแล้วเต็มรูป 1 (N11) · มีบางส่วน 3 (N02 N05 N06) · ผลรวมการกระทำ = 262 (ตรวจด้วยสคริปต์)

ข้อเสนอการจัดลำดับ (ความเห็นของผู้ทำ inventory ไม่ใช่ข้อเท็จจริงจากโค้ด):
- กลุ่มงานประจำวันของพนักงานขาย (N01–N11, N14–N18, N22) REST ครอบคลุมเกือบครบ — ช่องว่างหลักคือ ไฟล์แนบ · ไฟล์เสียง · มุมมองที่บันทึก · bulk · เปลี่ยน pipeline · ความยินยอมรายช่องทาง
- กลุ่มตั้งค่า (N23–N39) REST ขาดเป็นส่วนใหญ่ (สร้างได้แต่แก้/ลบ/เปิดปิดไม่ได้ในหลายทรัพยากร: กฎแจก lead · กฎคะแนน · ลิงก์ติดตาม · ลำดับ · กฎอัตโนมัติ) ⇒ ต้องเพิ่ม op ก่อนทำจอ
- จอ L ที่เป็นตัวสร้าง (N26 N28 N29 N31) ใช้น้อยครั้งและเหมาะกับจอใหญ่ — ควรตัดสินใจแยกว่าจะทำ native จริงหรือคง WebView

## 8. สิ่งที่ยังตัดสินไม่ได้ / ไม่ได้ตรวจ
- ไม่ได้รันอะไรเลย: การจับคู่ปุ่ม → op มาจากการอ่านชื่อและสคีมา input · แถว "บางส่วน" 21 แถวควรให้คนที่รู้บริการยืนยัน (เช่น `companies.contacts.add` ทับบทบาท/ผู้ติดต่อหลักของแถวเดิมได้หรือไม่ · `deals.move` ออกจากชนะ/แพ้ผ่าน REST ต้องการ confirm+reason แบบหน้าจอหรือไม่)
- ด่านสิทธิ์ของหน้าอ่าน (P01 P04 P05 P06 P07 P09) เขียนตามคีย์อ่านโดยนัยใน `M/access.ts` — ไม่ได้ไล่ `requireCrmV2Page` ทีละหน้า
- ป้ายบางปุ่มเป็นไอคอน/ข้อความประกอบจากตัวแปร (เช่น ปุ่มขั้นของดีล · ปุ่ม QR · ปุ่มเปิด/ปิดกฎ) จึงบรรยายแทนการคัดลอกตรงตัว
- พอร์ทัลลูกค้า `/b/[slug]/**` (11 หน้า · `PORTAL_OPS` 16 op) และหน้า CRM รุ่นเดิม (uiVersion 1: `ContactsV1Page` `DealsV1Page` `ActivitiesV1Page` + `M/actions.ts`) ไม่ได้ไล่การกระทำ
- ไม่ได้ตรวจว่าเครื่องมือเขียนมือ 3 ตัวของสกิล `crm` (`recent_leads` ฯลฯ) ทำงานกับ CRM v2 อย่างไร และไม่ได้เทียบ `docs/api/CRM-API.md` / `ledger/wo-notes/CRM-AI-coverage.md` กับทะเบียนว่าตรงกันทุกบรรทัด
- ช่องว่างของ REST ไม่ได้แปลว่าบริการไม่มี — ฟังก์ชันบริการมีครบ (server action เรียกอยู่) ขาดเฉพาะการประกาศ op
