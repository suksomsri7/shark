# ใบงาน C2a — คำสั่งที่จอ CRM ใช้ทุกวันเรียก (ราง ก · ชุดแรก)

ผู้คุม: session CRM · worktree `/root/projects/shark-native-crm` · สาขา `session/native-crm` · ตอบ/บันทึกเป็นภาษาไทย
อ่านก่อน: `/root/projects/shark-native-base/ledger/native-plan/CONTRACT.md` ข้อ 3 · 4 · 5 · 8.1 · 8.6 · `…/base/RISK-TIERS-HOWTO.md` · `…/kanban-briefs/K2c.md` + `K2c-notes.md` + `K2c-review.md` (งานแบบเดียวกันของบอร์ดงาน = ต้นแบบ) · `…/INVENTORY-crm.md` ข้อ 3 · `ledger/native-plan/crm/mockups/README.md` (จอที่จะเรียกคำสั่งเหล่านี้) · `ledger/native-plan/crm/C0-web-check.md` (ถ้ามีแล้ว)

## เป้า
ให้จอรอบ 1 (วันนี้ · ดีล · ดีลรายตัว · ลูกค้า · บริษัท · บันทึกสาย · เพิ่มลูกค้า/ดีล/งาน · ค้นหา) เรียกทะเบียนกลางผ่านประตูแอป `/api/mobile/v1/crm/*` ได้ครบ โดยสิทธิ์ ขอบเขตแถว และการปิดข้อมูลส่วนบุคคล **เท่ากับปุ่มเว็บของงานเดียวกัน** — ไม่มากกว่า

## งาน
### ก. ตัดสินแถวประตูแอป (`src/lib/modules/crm/api/app-access.ts`) ของ op เดิม
ผู้สมัครลง `open` (ตรวจทีละตัวตามเกณฑ์ CONTRACT 8.1 ก–ค · ใส่หลักฐาน `web: "<ไฟล์>:<บรรทัด> <ฟังก์ชัน>"` · ไม่ตรง ใช้ `can`/`requires`/`fields`/`guard` ในตาราง **ห้ามแก้ op เดิม**):
- ดีล: `deals.list` `deals.board` `deals.get` `deals.create` `deals.update` `deals.move` `deals.reassign` `deals.nextStep.set` `deals.lines.set` `deals.quote` `deals.invoice` `deals.delete` `pipelines.list` `deals.stale.list`
- งาน/กิจกรรม: `activities.list` `activities.due.list` `activities.get` `activities.log` `activities.update` `activities.complete` `activities.reschedule` `activities.delete` `activities.taskCard.open`
- ลูกค้า: `search` `contacts.search` `contacts.brief` `contacts.setLeadStatus` `contacts.assign` `contacts.setOptOut` `contacts.setTrackingOptOut` `contacts.convert`
- บริษัท: `companies.list` `companies.get` `companies.create` `companies.update` `companies.setOwner` `companies.contacts.add` `companies.contacts.remove` `companies.archive`
ตัวใดเทียบแล้วเปิดไม่ได้ ให้ลง `closed` พร้อมเหตุผล หรือคง `undecided` พร้อมบันทึกว่าติดอะไร — **ห้ามเปิดเพราะ "จอต้องใช้"**

### ข. คำสั่งใหม่ที่จอรอบ 1 ต้องใช้แต่ยังไม่มีในทะเบียน
ตรวจในโค้ดก่อนว่าขาดจริง (รายการนี้ผู้คุมอนุมานจาก INVENTORY ยังไม่ได้รัน) แล้วสร้างด้วย `defineCrmOp` เรียก**บริการเดิมตัวเดียวกับ server action ของเว็บ** (ไม่เขียนตรรกะซ้ำ):
1. บันทึกสาย + ข้อมูลเปิดแผ่นบันทึกสาย — ย้ายของ `/api/mobile/crm/call-log` (GET/POST) เข้าทะเบียน (`logCallAction` `M/calls-actions.ts:92`) · **ไม่รวม** ไฟล์เสียง/ถอดเสียง
2. ยกเลิก "เสร็จ" ของงาน (สำหรับปุ่มย้อนกลับ) — ถ้าบริการไม่มี ให้รายงาน อย่าประดิษฐ์
3. ปักหมุด/เลิกปักหมุดโน้ต (`setPinnedAction`)
4. ย้ายดีลไป pipeline อื่น (`changePipelineAction`) · ตั้งหมวดพยากรณ์ (`setForecastCategoryAction`) ถ้า `deals.update` ยังไม่ครอบ
5. เหตุผลที่แพ้ + ข้อมูลที่ขั้นบังคับ ให้จออ่านได้ (ตรวจก่อนว่า `pipelines.list`/`deals.get` คืนแล้วหรือยัง)
6. รายชื่อคนที่เป็นผู้ดูแลได้ (ตัวเลือกของ "เปลี่ยนผู้ดูแล") — ต้องไม่คืนเบอร์/อีเมลพนักงาน
7. กู้คืนผู้ติดต่อ/บริษัทที่เก็บถาวร (`restore…Action`) · ความยินยอมรายช่องทาง (`setConsentAction`) · ตั้งบริษัทแม่ (`setParentAction`)
ทุกตัวใหม่: มีแถวใน `app-access.ts` · ตัดสินการเป็นเครื่องมือใน `assistant-coverage.ts` (ไม่มีเครื่องมือที่ "คิดแทน") · มีแถวชั้นความเสี่ยงในตาราง ค. · รับรหัสกันกดซ้ำ · audit ใช้ `actorVia(actor)`
ทางเขียนมือเดิม `/api/mobile/crm/*` **ยังไม่ลบ** (จอเดิมยังเรียกอยู่ — ลบในใบจอ) · ห้ามเพิ่มเส้นเขียนมือใหม่

### ค. ตารางชั้นความเสี่ยง → `ledger/native-plan/crm/RISK-TIERS.md`
ทุก op ของ CRM (ของเดิมทั้งหมด + ของใหม่): ชั้น 1–4 ตาม CONTRACT ข้อ 3 · เหตุผลหนึ่งบรรทัด · คำสั่งย้อนคู่ (ชั้น 2) · `byInput`/`byState` ที่ควรมี (เช่น `deals.move` ไปขั้นชนะ/แพ้ · ออกจากชนะ/แพ้) · ไม่แน่ใจ = ชั้นสูงกว่า + จดคำถาม
ไฟล์โค้ด `risk-tiers.ts` ของ CRM มีอยู่บนสาขา `wip/native-b2`/`session/native-base` (ยังไม่เข้า main) — **รอบนี้ทำเป็นเอกสารเท่านั้น** เทียบกับของฐานแล้วระบุแถวที่เห็นต่าง

## เกณฑ์ผ่าน — เขียนข้อสอบก่อนลงมือ (`scripts/qc-crm-native-c2a.mts` · รูปแบบเดียวกับ `qc-kanban-native-k2c.mts`)
- T1 ปิดเป็นค่าเริ่มต้น: op ที่ยัง `undecided`/`closed` ผ่านประตู = 404 · op ใหม่ทุกตัวมีแถว (F13.40 เขียว)
- T2 สิทธิ์เท่าเว็บ: ทุก op ที่เปิด — คนไม่มีคีย์สิทธิ์ของปุ่มเว็บ = 403 · STAFF ค่าเริ่มต้นทำได้เท่าที่ปุ่มเว็บให้
- T3 ขอบเขตแถว: พนักงานทีม ก อ่าน/แก้ ดีล · ผู้ติดต่อ · บริษัท · กิจกรรม ที่การมองเห็นไม่ถึง = 404 (ทั้งอ่านตรง · ผ่านรายการ · ผ่านค้นหา · ผ่าน id ในคำสั่งเขียน เช่น เปิดดีลให้ผู้ติดต่อที่มองไม่เห็น · บันทึกสายให้คนที่มองไม่เห็น) · id ของร้านอื่น = 404 · id ของระบบ CRM อีกใบในร้านเดียวกัน = 404
- T4 ข้อมูลส่วนบุคคล: เบอร์/อีเมล/ไลน์ ของผู้ติดต่อที่คนเรียกดูไม่ได้ ถูกปิดในคำตอบของ**ทุก** op ที่เปิด รวมคำตอบของคำสั่งเขียน · ค้นด้วยเบอร์บางส่วนต้องไม่ใช้ยืนยันเบอร์ที่ถูกปิดได้ · รายชื่อผู้ดูแลไม่คืนเบอร์/อีเมลพนักงาน
- T5 เงิน: ยอดรวม/ส่วนลด/ภาษีของ `deals.lines.set` `deals.quote` `deals.invoice` คิดที่เซิร์ฟเวอร์ ค่ายอดที่ไคลเอนต์ส่งมาไม่มีผล · รหัสกันกดซ้ำเดิม = เอกสารใบเดิม ไม่ออกซ้ำ · สิทธิ์ออกเอกสารเท่าปุ่มเว็บ · มูลค่าดีลของคนอื่นไม่โผล่ในยอดรวมของคอลัมน์ที่คนเรียกมองไม่เห็น
- T6 ย้ายขั้น: ไปขั้นแพ้ไม่มีเหตุผล = ปฏิเสธ · ขั้นบังคับข้อมูล = 409 `stage_requirements` พร้อมรายการช่อง · ออกจากชนะ/แพ้ ต้องการสิทธิ์และ ยืนยัน+เหตุผล เท่า `reopenDealAction`
- T7 โอนผู้ดูแล: ผู้รับต้องเป็นสมาชิกร้านที่ใช้ CRM ได้ · คนนอกร้าน/ถูกถอน = 422 · สิทธิ์เท่าปุ่มเว็บ
- T8 ไม่ถดถอย: ชุด `qc-crm-*` ของ REST คีย์ผ่านเท่าเดิม · `qc-app-gateway` ผ่าน · fitness ผ่าน · ตรวจชนิดผ่าน · ไม่มีไฟล์หน้าเว็บหรือไฟล์กลางใน diff
- T9 audit: ทุกคำสั่งเขียนผ่านประตูบันทึก `via: "app"` + ผู้กระทำจริง

## ลำดับ
ข้อสอบ (แดง) → โค้ด → `bash /root/projects/shark-native-kfix/scripts/studio-run.sh typecheck` → `… qc <ชุด>` ทีละชุด (ห้ามห่อ iso/gate-lock ซ้ำ · รหัส 75 = ไม่ได้รัน) → บันทึก `ledger/native-plan/crm/briefs/C2a-notes.md` (สิ่งที่ทำ · หลักฐานราย op · ผลที่เปลี่ยนสำหรับผู้ใช้ REST เดิม ถ้ามี · สิ่งที่ไม่ได้ตรวจ) → commit ระบุไฟล์ (ไม่ push)

## เขตไฟล์และข้อห้าม
- แก้ได้: `src/lib/modules/crm/**` · `src/app/api/v1/crm/**` · `scripts/qc-crm-native-c2a.mts` (+ seed ของตัวเองถ้าจำเป็น ชื่อขึ้นต้น `seed-crm-native-`) · `ledger/native-plan/crm/**`
- **ห้าม**: ไฟล์กลาง (`src/lib/api/**` `src/lib/mcp/**` `src/lib/ai/tools.ts` `skills.ts` `src/lib/core/**` `prisma/schema` `package.json` ไฟล์ภาษากลาง `src/lib/systems.ts`) — ถ้าด่านใดบังคับให้แตะ ให้หยุดและเขียนเป็นคำขอใน notes · หน้าเว็บและ server action เดิม (พฤติกรรมปุ่มเว็บต้องเหมือนเดิม) · migration · push · build แอป · OTA · ฐานข้อมูลจริง
- ฐาน QC ใช้ร่วม: seed ผ่านโหมด `qc` ของ studio-run เท่านั้น (ถือล็อก) · ไม่ลบข้อมูลที่ไม่ได้สร้างเอง · ห้าม cat/grep ค่าในไฟล์ env
- ห้าม `rm` ที่พาธมีตัวแปร / `rm` ใน `bash -c` · ห้ามหยุด unit `iso-*` แบบ wildcard — หยุดเฉพาะของตัวเองโดยระบุชื่อ
- ห้ามขยายขอบเขต: เจอช่องโหว่/บั๊กนอกรายการ ให้จดใน notes (บั๊กหน้าเว็บ → `ledger/native-plan/crm/WEB-BUGS.md`) ไม่แก้เอง
- ชื่อรุ่นโมเดลไม่เขียนลงโค้ด/commit · commit ลงท้าย `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`
