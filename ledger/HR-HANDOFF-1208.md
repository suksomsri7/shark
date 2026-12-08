# ส่งไม้ HR V2 RUN (8 ธ.ค. 2026) → บัญชี B — เจ้าของสั่ง "จบงาน เตรียมส่งไม้ต่อให้บัญชี B"

อ่านไฟล์นี้ก่อน · รายละเอียดทุกขั้น = `ledger/HR-RESUME.md` ตั้งแต่บล็อก "▶ เดินต่อ — 2026-12-07" · กติกา = `hr-briefs/hr-brief-COMMON.md` (§H = วิธีทำงานแบบเบา ที่เจ้าของเห็นชอบ 7 ธ.ค. — **ต้องทำตาม**)
ใบก่อนหน้า `HR-HANDOFF-1204.md` (บทเรียนเครื่อง/โควตา §5 ยังใช้)

## 1. สถานะ: 41/44 (93%)
- **`session/hr` = origin/session/hr** (push แล้ว · ทรี `/root/projects/shark-hr-merge`) มี: VIS-5e ครบ · TENANT-V2 · main รอบ 1 (58c828d82) · LEAVE-CAP (เพดานวันลา 10 ปี) · main รอบ 2 (cdaa9b39f = hotfix หน้าแรก + HOME-SALES)
- **ด่าน pm-full QC4 ผ่าน** ที่ 770eb1a91 (7 ธ.ค. · ~90 ชุดเขียว · typecheck 0 · แดงเดียว = nav S5 เมนู HOTEL/BOOKING ของเดิม) → ผล `wo-notes/hr-MAIN-MERGE-postmerge.txt` · **ของที่เข้าหลังด่าน (LEAVE-CAP · main รอบ 2) ตรวจบนฐานเลนเท่านั้น ยังไม่ผ่านด่าน QC4**
- **production (main) ตอนนี้ = cdaa9b39f** · Vercel READY + PROMOTED ทั้ง 1269774f4 (hotfix `/app` 500) และ cdaa9b39f (การ์ดหน้าแรกตามสิทธิ์) · ตรวจด้วย `ledger/hr-ctl-scripts/vercel-status.sh` (เจ้าของอนุญาต 8 ธ.ค.) · ยังไม่มีใครลองหน้าจริงด้วยบัญชีพนักงานบน prod
- **ซ้อม migration บนสำเนา prod ผ่าน** (8 ธ.ค. · `wo-notes/hr-PROD-REHEARSAL-1208.txt`): ลง 29 โฟลเดอร์ V2 exit 0 · prod มี HR: พนักงาน 8 · ใบลา 0 · รอบจ่าย 0 · โปรไฟล์ 0 · รอบจ่ายซ้ำ 0 · แถวตกค้างข้ามร้าน 0 · สาขา Neon ชั่วคราวลบแล้ว · สคริปต์ `hr-ctl-scripts/rehearse-prod-branch.sh` (รันซ้ำได้ในวันขึ้นจริง — เจ้าของอนุญาตวิธีนี้)

## 2. ⚠ ของที่ยังเดินอยู่บนเครื่องตอนส่งไม้ (ไม่มีตัวแทนคุม — ต้องเก็บ)
- **การเดินหน้าจอทั้งระบบยังรันอยู่** (ไม่ขึ้นกับ session): unit `walk1208-walk-*` ในทรี `/root/projects/shark-hr-l4` สาขา `wip/hr-walk-1208` (= session/hr cd417974a · **ก่อน main รอบ 2** → หน้าแรก `/app` ใน build นี้ยังเป็นของเก่า · หน้า HR ไม่ต่าง) · ถึง 886/1709 ช่องตอนส่งไม้ (~13 วิ/ช่อง) · ภาพ `/root/qc/hr-walk-1208/` · log `scratchpad/walk1208/log/walk.txt`
- **server ยังเปิดอยู่ที่พอร์ต 3275** (next-server จาก build `yi4j8HYgN5jIuFBZpITfS` · หา PID ด้วย `ss -ltnp | grep 3275`) · **seed-hr-walk ยัง up บนฐานเลน ep-ancient-truth**
- สิ่งที่ต้องทำเมื่อรับไม้: (1) ดูว่า walk จบหรือยัง (`ALL` / บรรทัดสรุปท้าย walk.txt · `systemctl status 'walk1208-walk-*'`) (2) ถ้าจะเก็บหลักฐานต่อ: สคริปต์กดเตรียมไว้แล้วแต่**ยังไม่เคยรัน** `scratchpad/walk1208/press/ev1–ev4.mts` + `cmp.py` (เทียบตาราง FAIL กับรอบก่อน) · รายการหลักฐานที่ต้องได้ = `scratchpad/walk1208/REPORT.md` + HANDOFF-A-1119 §2 ข้อ 6 (3) จบแล้ว **ต้อง** `seed-hr-walk --down` (residue 0) + ปิด server ด้วย PID + ตรวจพอร์ตปิด
- seed ถูกสร้างวันที่ 8 ธ.ค. — ถ้ากดต่อข้ามวัน ผลที่ขึ้นกับวันที่อาจเพี้ยน (บันทึกผู้สร้างเดิม: "วันใหม่ต้อง reseed ก่อน")

## 3. งานที่ค้าง (เรียงตามลำดับ)
1. **เดินหน้าจอทั้งระบบให้จบ → ผู้ตรวจภาพอิสระ → 42/44** (ข้อ 2 ข้างบน) · ตัวเลขรอบก่อนไว้เทียบ: `wo-notes/hr-VIS-5e-FIX-build.md` (ช่อง FAIL 389 · ส่วนใหญ่ EN-THAI ที่รู้)
2. **ใบ HOME-V2** (`hr-briefs/hr-brief-HOME-V2.md` · ทรี `/root/projects/shark-hr` สาขา `wip/hr-home-v2` = session/hr · **ผู้เขียนข้อสอบถูกหยุดก่อนเขียนไฟล์ใด ๆ — เริ่มใหม่จากใบสั่ง**): F1 `countPending` ไม่เท่า `listPending().length` บน V2 (ตัวกรอง W6) = **ต้องแก้ก่อน production** · รันชุด `qc-home-sales` / `qc-home-no-calendar` บนโค้ด V2 (ยังไม่เคยรัน · คาดว่าแดงเพราะคำ «ใบลารออนุมัติ» ใน catalogue) · ที่มา `wo-notes/hr-MAIN-MERGE-2.md` (บนสาขา wip/hr-main-merge-2 และใน session/hr)
3. **ด่าน pm-full QC4 อีกรอบ** บน session/hr หลัง HOME-V2 (ทรี shark-hr-c · สาขา `gate/session-hr-1207` ต้องเลื่อนเป็น session/hr ปัจจุบัน · QC4 มี migration ของ main แล้ว)
4. **ขั้น production = 43/44**: ต้องมีคำสั่งเจ้าของทีละขั้น · ก่อน deploy รันสคริปต์ซ้อมอีกครั้ง + คำสั่ง S1 ต้องได้ 0 แถว · ค้างจากเจ้าของ: นักบัญชี 85 ข้อ · ปกส. 17,500 · GO ทีละ migration

## 4. สิทธิ์ที่เจ้าของให้ (8 ธ.ค.) และขอบเขตที่ผู้คุมถือ
- push สาขางาน HR (`session/hr` ฯลฯ) = ทำได้เลย · ตรวจสถานะ deploy = ทำได้ · **push ขึ้น `main` และทุกขั้น production = ขอยืนยันรายครั้ง** ("GO" ลอย ๆ ต้องถามขอบเขต)
- ระบบสิทธิ์ของ session อาจปฏิเสธ push/คำสั่งที่ใช้กุญแจโปรเจกต์อื่นเป็นครั้ง ๆ — ถ้าถูกปฏิเสธ ห้ามเลี่ยง ให้แจ้งเจ้าของ (รอบนี้: คำสั่งเดี่ยว ๆ ผ่าน · คำสั่งพ่วงยาวถูกปฏิเสธ)
- ห้ามแตกสาขา Neon จากฐานหลักนอกเหนือจากสคริปต์ซ้อม (ก๊อปข้อมูลจริง)

## 5. รอเจ้าของ / ใบติดตาม
- การ์ด «ใบลารออนุมัติ» บนหน้าแรกเป็นตัวเลขทั้งร้านสำหรับผู้มี `hr.leave.read` แม้ถูกจำกัดสาขา (F2 · ยังไม่ได้รันยืนยัน) — ถามเจ้าของ
- ข้อความ «ยังไม่ได้เลือกการ์ด — กด "ปรับแต่ง"» เมื่อการ์ดถูกซ่อนหมด (เสนอซ่อนกล่อง · เจ้าของให้แก้ทีหลัง) · เช็กลิสต์เริ่มร้านแสดงแก่แคชเชียร์ · เมนูข้างแสดงระบบของสาขาอื่น
- เพดานวันลาแบบแน่น (สิ้นปีการลาถัดไป) = ใบแยกหลัง production ถ้าเจ้าของต้องการ (ต้องแก้ข้อสอบ ~20 ชุด)
- TRIPS ใช้เครื่องร่วม ภาระ ~23 บน 8 คอร์ → งานหนักช้า 3–4 เท่า · เจ้าของเคยให้ HR ได้คิวก่อน (21 พ.ย.) แต่ยังรันพร้อมกัน · ผู้คุมหยุด session อื่นเองไม่ได้
- ใบติดตามอื่น: `HR-HANDOFF-1204.md` §4 + ท้ายรายงานผู้ตรวจแต่ละใบ (`wo-notes/*-review.md`)

## 6. ทรี/สาขาที่ใช้รอบนี้
`shark-hr-merge` session/hr (สมุดคุม) · `shark-hr` wip/hr-home-v2 (เลน A · ฐาน ep-nameless-sea มี migration main แล้ว) · `shark-hr-b` wip/hr-tenant-v2 (รวมแล้ว) · `shark-hr-l4` wip/hr-walk-1208 (ฐาน ep-ancient-truth · กำลังเดิน) · `shark-hr-c` gate/session-hr-1207 (QC4) · `shark-hr-hf` hotfix/home-sales-by-permission = main cdaa9b39f (ฐาน hf_tenant ยังเป็น schema ของ main)
สาขาที่รวมแล้ว ทิ้งได้: wip/hr-vis-5e-merge · wip/hr-integ-1204 · wip/hr-main-merge · wip/hr-main-merge-oracle-wip · wip/hr-leave-cap · wip/hr-main-merge-2 · hotfix/app-home-calendar
