# ส่งไม้ HR V2 RUN (20 พ.ย. 2026) — บัญชี A หยุดเพราะ weekly limit 99%

ผู้ส่ง: session ผู้คุมของบัญชี A (รอบ 19–20 พ.ย.) · เครื่อง: VPS นี้ (ห้ามทำ SHARK บน studio)
อ่านไฟล์นี้จบแล้วเริ่มได้ · รายละเอียดเต็ม: `ledger/HR-RESUME.md` ตั้งแต่บล็อก "🤝 รับไม้ — 2026-11-19" ถึงท้ายไฟล์ · กติกา/บทเรียนเดิม: `ledger/HR-HANDOFF-A-1119.md` §0 §4 (ยังใช้ทั้งหมด) + `hr-briefs/hr-brief-COMMON.md`

## 1. สถานะ: 40/44 (91%) — ตัวเลขขยับเมื่อด่านรวมผ่าน
- **`session/hr` ในเครื่อง** (ทรี `/root/projects/shark-hr-merge`) มีแล้ว: VIS-5c · VIS-5d · ฐาน VIS-5e (C0 ช่องวันที่/เวลา + `qc-hr-vis-5e` + VIS5E_ALLOW + เครื่องมือ walker ใหม่) · **นำ origin ~230 commit · ยังไม่ผ่านด่านรวม → ห้าม push** · typecheck 0 ตอนรวมฐาน VIS-5e · ยังไม่เคยรันชุดข้อสอบบน session/hr ตัวจริง (จำลอง HEAD==session/hr แล้วเขียว)
- **HF-TENANT ขึ้น production แล้ว** (เจ้าของ GO ทั้ง 2 ขั้น 20 พ.ย.): `origin/main` = **3700aad0c** · Vercel READY/PROMOTED · migration `20261229000000_hr_hf_tenant_unique_keys` ลงแล้ว · ตรวจก่อนขึ้นบน prod (อ่านอย่างเดียว) ไม่พบร่องรอยข้ามร้าน · prod ยังไม่มีข้อมูลเงินเดือน · **รอเจ้าของลองเปิดหน้าเงินเดือน + บันทึกโปรไฟล์ในร้านจริง** (ยังไม่ยืนยัน)
- **VIS-5e กำลังทำ 3 เลน (ข้อสอบเสร็จ · ผู้สร้างถูกสั่งหยุดกลางทาง 20 พ.ย. เพราะโควตา → ดู "PAUSED" ท้ายบันทึกของแต่ละเลน)**

| เลน | ทรี | สาขา | ข้อสอบ (หัวก่อนผู้สร้าง) | บันทึก (บนสาขานั้น) |
|---|---|---|---|---|
| A โครงหน้า·ภาษา·หน้ารวม | `/root/projects/shark-hr` (ฐาน ep-nameless-sea · พอร์ต 3271) | `wip/hr-vis-5e-a` | 1d1705614 | `ledger/wo-notes/hr-VIS-5e-A-{oracle,build}.md` |
| B เงินเดือน·เอกสาร·รายงาน | `/root/projects/shark-hr-b` (ep-orange-dust · 3272) | `wip/hr-vis-5e-b` | 60ed530a7 | `hr-VIS-5e-B-{oracle,build}.md` |
| C ลงเวลา·กะ·ตู้·ของฉัน·ฟอร์มพนักงาน | `/root/projects/shark-hr-l3` (ep-ancient-truth · 3273) | `wip/hr-vis-5e-c` | 058b539e3 | `hr-VIS-5e-C-{oracle,build}.md` |

หัวล่าสุด + สิ่งที่ผู้สร้างทำไปแล้ว: ดูบรรทัด "PAUSED" ที่ผู้คุมจดต่อท้าย `HR-RESUME.md` (ถ้าไม่มี = ตัวแทนไม่ทันรายงาน → `git -C <ทรี> log --oneline -5` + `git status` + อ่านท้าย `*-build.md` · ตรวจว่าไม่มี server ค้างที่พอร์ต 3271–3273 และ seed-hr-walk ถูกถอน: รัน `seed-hr-walk --down` ผ่านตัวห่อของเลนได้เสมอ)

## 2. ลำดับงานที่เหลือ
1. **จบ VIS-5e เลน A/B/C**: เปิดผู้สร้างใหม่ต่อเลน (ตัวแทนเดิมเรียกต่อไม่ได้) ด้วยใบสั่ง `ledger/hr-briefs/hr-brief-VIS-5e-LANES.md` "Step 2" + บันทึก oracle ของเลน (มี "Rulings 20 Nov" = คำตัดสินผู้คุมครบแล้ว) + บล็อก PAUSED · build ทีละเลน (แรม 32 GB · typecheck ≥15 GB · build ≥17 GB · session TRIPS ใช้เครื่องร่วม)
2. รวม 3 สาขาเลนเข้าด้วยกัน (ไฟล์ข้อสอบ `qc-hr-vis-5e.mts` + `-lib.mts` = union · บรรทัดย้าย `hr/payroll/page.tsx` ไปเลน B ต้องคงไว้) → ผู้เขียนข้อสอบ: re-gold `qc-hr-priv-3` (P5/P6/P7 ที่ขยับ — **ห้าม re-snapshot เฉย ๆ** ทำแบบ union + พิสูจน์ hash ตาม `hr-VIS-5e-C-oracle.md` §6 / `hr-VIS-5e-A-oracle.md` R9) · re-pin vis-5b S3 (Y10 การ์ดค่าแรง) ถ้าเลน A แก้ · **re-pin `qc-hr-h0.1` S4.2** (ค่าตรึง payroll.prisma แดงบนฐานตั้งแต่ PRIV-3 r2 2fea7f599)
3. build + เดินหน้าจอด้วย walker ใหม่ (97 สถานะ · MK/MKB/MP · 1280/1366/1536) → ผู้ตรวจภาพอิสระ → merge เข้า session/hr
4. **เลน D** (B2/B11: `cancelLeaveAction` ที่ throw → คืนรหัส) ยังไม่เปิด — จะชน `qc-hr-vis-5a` S4 (ตรึง actions.ts ทุกไบต์) ต้องตัดสิน + ORACLE-EDIT
5. **รวม `origin/main` (3700aad0c มี hotfix แล้ว) เข้า session/hr** ตาม runbook `ledger/wo-notes/hr-MAIN-MERGE-rehearsal.md`: ชน 3 ไฟล์เล็ก (ดู commit be5c14518 บน `tmp/hr-main-rehearsal` ทรี shark-hr-l4) + `git apply` patch `hr-MAIN-MERGE-hf-resolution.patch` (**เติมตัวกันข้ามร้าน 10 ปุ่มของ hotfix เข้า V2 — ห้ามใช้กติกา "เลือกฝั่ง V2 ทุกครั้ง" กับ actions.ts**) + `hr-MAIN-MERGE-item4-migrations.patch` + ORACLE-EDIT priv-3 S6 (ค่าตรึงใหม่ d93dd4f6a52e73d9 · ไม่นับโฟลเดอร์ที่มีบน origin/main) · ตรวจ `_prisma_migrations` ของ QC4 + ฐานเลนก่อน deploy: main เปลี่ยนชื่อโฟลเดอร์ secretary `20261228000000_*` → `…000100/000200` (ADD COLUMN ไม่มี IF NOT EXISTS) · ซ้อม R2–R4 · ผู้ตรวจอิสระ + hunter ดูการย้ายตัวกัน · patch ซ้อมกับ session/hr ก่อน VIS-5c/5d/5e → อาจต้องปรับ
6. เปิดใบ **TENANT-V2** (ก่อน production): ปุ่ม V2 ที่ยังไม่มีตัวกันระบบ (`attachLeaveFileAction` `cancelLeaveAction` `leaveAttachmentLinkAction`) + `ot-actions` / `swap-actions` / `self-actions` ที่รับ id ตรงไม่มี typeof
7. ด่าน pm-full บน QC4 (ทรี shark-hr-c checkout `session/hr`): `seed-hr-walk --down` ก่อน · `MIGRATE=1` · EXTRA ตามใบส่งไม้ 19 พ.ย. ข้อ 2.5 **+ qc-hr-vis-5e** → HANDOVER-H4 → push session/hr → **41/44**
8. เดินหน้าจอทั้งระบบ + ภาพคู่กับแบบ (รายการค้างดู: ใบส่งไม้ 19 พ.ย. ข้อ 2.6 + "หลักฐานที่ยังขาด" ในใบ VIS-5e) → **42/44** · 9. H5.3 production (GO ทีละ migration · นักบัญชี 85 ข้อ · ปกส. 17,500) → **43/44**

## 3. คำตัดสินเจ้าของรอบนี้ (จดเต็มท้าย `hr-briefs/hr-brief-VIS-5e.md` + `HR-OWNER-LIST.md`)
วันที่ไทย พ.ศ. + 24 ชม. ทุกฟอร์ม · ปีภาษีกรอก พ.ศ. (ส่ง ค.ศ.) · หน้าอังกฤษใช้ ค.ศ. · แท็บใบลาพาไปหน้าคำขอ · หัวคอลัมน์เอกสารราชการคงไทย · แบนเนอร์รอบร่าง "ต้องแก้ N · เตือน N" · หน้าอนุมัติร้านแสดงจำนวนคำขอ HR + ลิงก์ · เงิน "฿x.00" · ป้ายร่างตารางกฎหมายคง «ร่าง · รอนักบัญชียืนยัน» · เร่งงานขนานได้
**เจ้าของพิมพ์ "GO" ลอย ๆ = ถามยืนยันขอบเขตก่อนแตะ prod/push main เสมอ** (ครั้งแรกหมายถึงเดินต่อ ครั้งที่สองหมายถึง hotfix)
ยังรอเจ้าของ: ลองกดหน้าเงินเดือนบน prod หลัง hotfix · อยากได้ 3 คอลัมน์หน้าตั้งค่าบนจอกว้างไหม (ต้องปลดเพดาน max-w-7xl + ORACLE-EDIT vis-5d S6) · ให้ HR ได้คิวงานหนักก่อน TRIPS / เพิ่มแรม 64 GB (ยังไม่ตอบ) · ปกส. 17,500 · GO production ทีละ migration

## 4. บทเรียนรอบ 19–20 พ.ย. (เพิ่มจากใบ 19 พ.ย. §4)
- ข้อสอบที่ตรวจ "ใบนี้เปลี่ยน X จากฐาน" จะแดงหลังรวมเพราะ merge-base ขยับ → ตรึงฐานของใบ (`TICKET_BASE` ใน `qc-hr-vis-5-lib.mts` · vis-5d K1 `VIS5D_TICKET_BASE` · vis-5e 747095210 · เลน C e2831c861) เฉพาะข้อนั้น · ข้อ "ไฟล์แปลกปลอม" คงใช้ merge-base
- ไฟล์ `.mts/.ts` ใต้ `ledger/` เข้า typecheck (tsconfig `**/*.mts`) → เก็บสคริปต์ผู้คุมเป็น `.txt` · scratch `.mts` ในทรีก็ทำ typecheck แดง
- สถานะ deploy SHARK: Vercel API ด้วย `SHARK_VERCEL_*` ใน `/root/projects/shark-crm/.env` เทียบ SHA (curl 200 ไม่พอ) · prod DB = ep-royal-night (`/root/projects/shark-in-th/.env` DIRECT_URL) — อ่านอย่างเดียวใน `BEGIN READ ONLY` และเฉพาะเมื่อเจ้าของ GO
- ผู้ตรวจภาพเปิดดูเองได้แค่ ~1/3 ของภาพต่อรอบ → ให้เทียบพิกเซลกับรอบก่อน + ระบุจำนวนที่เปิด · ภาพความกว้าง 1280/1366/1536 จับปัญหาที่ 1440 ไม่เห็น
- ตัวแทน oracle-writer ถูก permission guard ห้ามแก้ `src/` แม้ชั่วคราว → live negative control ทำใน git worktree ใต้ /tmp หรือให้ผู้สร้างรัน
- อย่าเขียนทับ `MEMORY.md` ด้วยสคริปต์ (รอบนี้ไฟล์ว่าง ต้องกู้จากสำเนาใน context) — ใช้ Edit ทีละบรรทัด

## 5. ทรี/สาขาอื่น
`tmp/hr-main-rehearsal` (shark-hr-l4 · ทิ้งได้หลังรวม main จริง · มี `prisma generate` ของสาขานั้นใน node_modules → generate ใหม่ก่อนใช้เลน) · `hotfix/hr-hf-tenant` (shark-hr-hf) = origin/main · ป้ายสำรองในเครื่อง `backup-1120/hr-hf-tenant-pre-rebase` · `wip/hr-vis-5bc` `wip/hr-vis-5d` `wip/hr-vis-5e-c0` `wip/hr-vis-5e-tools` merged แล้ว · ภาพ: `/root/qc/hr-vis5c-r2` `hr-vis5d-r2..r4` `hr-vis5e-<เลน>` · ผลตรวจ prod: `/root/qc/precheck-*.txt`
**ยังไม่มีสาขาใดของรอบ 19–20 พ.ย. ขึ้น origin** (ยกเว้น main จาก hotfix) → ถ้าจะย้ายเครื่อง/พักยาว ให้ push ป้ายสำรอง `backup-1120/*` ก่อน (ไม่ทับ `session/hr` บน origin)
