# K7e — ใบงาน: บอร์ดในคลัง · กู้บอร์ด · เก็บบอร์ดเข้าคลัง + ข้อค้างเล็กของ K7d
27 ธ.ค. 2569 · ผู้คุมบอร์ดงาน · สาขา `wip/native-kanban-k4` ที่ `/root/projects/shark-native-kanban-app` · JS ล้วน
มติเจ้าของ 26 ธ.ค.: กู้บอร์ดจากคลัง = ผู้ดูแลบอร์ด + เจ้าของร้าน (เกณฑ์เก็บ = เกณฑ์กู้) · ฝั่งคำสั่งทำแล้วในใบ K3k (ยังไม่ขึ้น production)

## อ่านก่อน
1. `CONTRACT.md` ข้อ 3 · 4 · 4ก · 5 · 8.1
2. เซิร์ฟเวอร์รุ่นถัดไป (อ่านอย่างเดียว) `/root/projects/shark-native-kanban`: `ledger/native-plan/kanban-briefs/K3k-notes.md` (หัวข้อ "สิ่งที่แอปต้องอ่าน") · `src/lib/modules/kanban/api/ops/boards.ts` (`boards.archive` — ต้องส่ง `confirm`/`reason` อะไร · `boards.restore` → `{ok, boardId, status, changed}` · `boards.archivedList` → `[{id, name, archivedAt, archivedByName, cardCount}]` · `viewerCan.archiveBoard` `viewerCan.restoreBoard` ใน `boards.get` และ `boards.list`) · `api/app-access.ts` · เซิร์ฟเวอร์ production = โค้ดใน worktree นี้ (**ยังไม่มี** `boards.archivedList`/ช่อง `viewerCan` ใหม่ และ `boards.restore` ปิดในประตูแอป)
3. แบบ: `kanban-mockups/png/BoardSettings.png` (แถว/ปุ่มเก็บบอร์ด) `Archive.png` `TabArchive.png` (แบบแผนคลังเก็บของการ์ด) `Boards.png` `SysMenu.png` + README (มติปุ่ม · แท็บเล็ต)
4. โค้ดแอป: จอตั้งค่าบอร์ด `settings/[boardId].tsx` + `settingsStore.ts` `settingsUi.tsx` · คลังเก็บของการ์ด `archive/[boardId].tsx` `archiveStore.ts` · หน้าแรก/แท็บบอร์ด `HomeBody.tsx` `homeStore.ts` · เมนูระบบ `index.tsx` · `gate.ts` · `frame.tsx` · บทเรียนใน `K7b-review.md` `K7c-review.md` `K7d-review.md`

## ต้องทำ
- **เก็บบอร์ดเข้าคลัง**: แถวท้ายจอตั้งค่าบอร์ด (สีแดง ตามแบบ) แสดงเฉพาะเมื่อ `viewerCan.archiveBoard === true` · แตะ → แผ่นถามยืนยัน (บอกชื่อบอร์ด · จำนวนการ์ด · "ทุกคนจะไม่เห็นบอร์ดนี้จนกว่าจะกู้คืน · กฎและใบเตือนของบอร์ดหยุด" · ใครกู้ได้) ปุ่มเด่น = "ยังไม่เก็บ" ปุ่มรองแดง = "เก็บบอร์ด" · ระหว่างรอผลล็อกปุ่มปิด/ย้อน · สำเร็จ → ออกไปแท็บบอร์ด พร้อมแถบ "เก็บ ‘…’ เข้าคลังแล้ว" + **"ย้อนกลับ"** (= `boards.restore`) · ล้ม → ข้อความในแผ่น · ออกจากจอด้วย `router` เฉพาะเมื่อจอมีโฟกัส
- **บอร์ดในคลัง** `kanban/archived-boards.tsx`: เข้าจากท้ายแท็บ "บอร์ด" (แถว "บอร์ดในคลัง" — แสดงเมื่อคำสั่งรายการตอบได้และไม่ว่าง หรือเมื่อเพิ่งเก็บบอร์ด) และเมนู ⋯ ของระบบ · รายการ: ชื่อ · "เก็บเมื่อ … โดย …" · จำนวนการ์ด (≤ 3 ชิ้นต่อแถว) · แตะ → แผ่น: รายละเอียด + ปุ่มหลัก "กู้บอร์ดคืน" → `boards.restore` → แถวหายทันที ล้มแล้วกลับ · สำเร็จมีแถบ + "เปิดบอร์ด" · จอว่าง = คำอธิบายหนึ่งบรรทัด · 403/ไม่มีคำสั่ง = ซ่อนทางเข้า (แบบแผน `gate.ts`/`isUnknownOp`) · ชื่อคนผ่าน `people.ts`
- **เซิร์ฟเวอร์ production วันนี้** (ไม่มีช่อง/คำสั่งใหม่): ไม่มีแถวเก็บบอร์ด ไม่มีทางเข้าบอร์ดในคลัง จอเดิมไม่เปลี่ยน — ข้อสอบยืนยัน
- **หลังกู้/เก็บ**: รายการบอร์ดหน้าแรก จอบอร์ดที่เปิดค้าง ภาพรวม ปฏิทินรวม ต้องไม่แสดงของค้าง (ใช้ bus เดิม) · บอร์ดถูกคนอื่นเก็บขณะเราเปิดอยู่ = จอบอร์ดแสดงข้อความและทางกลับ ไม่ค้าง/ไม่วน (ดูว่าเซิร์ฟเวอร์ตอบอะไรกับบอร์ดในคลัง แล้วทำให้ตรง)
- **ข้อค้างเล็กของ K7d** (หัวข้อ "ตรวจซ้ำรอบ R1" ท้าย `K7d-review.md`): น1 แถบ "ลองอีกครั้ง" มีกากบาทปิดได้ · น2 การอ่านก่อนเขียนลองซ้ำหนึ่งครั้งเมื่อเน็ตสะดุด · น3 เริ่มแก้ใบเดิมใหม่ = ปิดแถบย้อนของใบนั้น · น4 ตั้งวันสำเร็จจากจอการ์ด = แถบล้มของใบนั้นในปฏิทินหาย · น5 เปลี่ยนตัวกรองคนระหว่างรอผลไม่โชว์งานคนอื่นแวบ · เพิ่มข้อสอบ "อ่านล้มแล้วห้ามเขียนต่อแบบตาบอด" + เทียบเวลาเป็นค่าไม่ใช่ข้อความ + ปุ่มบนแถบ
- **ตรวจและแก้**: ข้อความ "ลองเปิดแบบเว็บแทน" ของจอกฎและจอรายงาน (K7b) มีปุ่ม "เปิดแบบเว็บ" แบบเดียวกับที่ K7d ทำ

## กติกา
ไทย/อังกฤษ · สว่าง/มืด · แท็บเล็ตคอลัมน์เดียวกลางจอ · ห้าม Alert · เป้าแตะ ≥ 44 · ตัวหนังสือ ≥ 16 · ไม่มี AI ของเราเอง · เขตไฟล์: `apps/mobile/app/(app)/kanban/**` `apps/mobile/src/features/kanban/**` `apps/mobile/qc/kanban-*` `apps/mobile/qc/shoot-kanban-k4.mjs` `ledger/native-plan/kanban-briefs/K7e-notes.md` · ห้ามแตะ `drag.ts` `geometry.ts` `BoardCanvas.tsx` `apps/mobile/src/components/**` ไฟล์กลาง โค้ดเซิร์ฟเวอร์

## ลำดับและด่าน
1. ข้อสอบก่อน `apps/mobile/qc/kanban-k7e-logic.mjs`: คำขอเทียบทะเบียนจริงของรุ่นถัดไป · คำตอบจำลองจากโค้ดเซิร์ฟเวอร์จริง (ทั้งสองรุ่น) · ตาราง `viewerCan` × สิ่งที่จอแสดง · เก็บ→ย้อน · กู้ล้มแล้วกลับ · กดรัว · ออกจากจอระหว่างรอ · รุ่น production ไม่มีทางเข้า · hook หลักรันด้วย React จริง (`kanban-react-host.mjs`) · บั๊กจงใจแดง · ชุดเดิม 13 ชุดเขียว (k3wire k4 k5a k5b k5c k5d k6a k6b k7a k7b k7c k7d tabfix · `pnpm exec tsx` · k7b–k7e กับรุ่นถัดไปด้วย `SERVER_ROOT=/root/projects/shark-native-kanban TSX_TSCONFIG_PATH=/root/projects/shark-native-kanban/tsconfig.json`) + `node apps/mobile/qc/kanban-yoga.mjs`
2. `bash /root/projects/shark-native-kfix/scripts/studio-run.sh typecheck-app` = 0 (ไม่ห่อ iso.sh)
3. ภาพ — **คืนนี้คิวเครื่องแน่น ด่านรวมของห้องฐานได้คิวก่อน: ถ่ายรอบเดียวตอนท้าย แก้เฉพาะใบด้วย `QC_SKIP_EXPORT`/`SHOTS` เจาะจง คิวรอให้รอ ไม่ข้าม** · `ISO_MEM=8G bash scripts/iso.sh bash scripts/with-gate-lock.sh env QC_PREPARE=1 QC_COPY=/root/qc-shark-mobile-k7e QC_PORT=4761 SHOTS=<…> node apps/mobile/qc/shoot-kanban-k4.mjs` : ตั้งค่าบอร์ด (มี/ไม่มีแถวเก็บ) · แผ่นถามเก็บ (ปกติ · กำลังเก็บ · ล้ม) · หลังเก็บ + แถบย้อน · บอร์ดในคลัง (มี · ว่าง · แผ่นรายละเอียด · กู้สำเร็จ/ล้ม · ไม่มีสิทธิ์) · แท็บบอร์ดที่มีแถวคลัง · รุ่น production · มืด · อังกฤษ · แท็บเล็ต · สถานะของ น1 · จอกฎ/รายงานที่มีปุ่มเปิดเว็บ · เปิดดูเองทุกใบที่ขนาดอ่านออก
4. commit ระบุไฟล์ · ห้าม push · ไม่ใส่ชื่อรุ่นโมเดล · `K7e-notes.md` (ทำอะไร · ต่างจากแบบ · คำขอเซิร์ฟเวอร์ · ตาราง MCP: เก็บ = ชั้น 4 · กู้ = ชั้น 3 · รายการ = ชั้น 1 · สถานะเครื่องมือ · ยังไม่ได้ตรวจ)

## ข้อห้ามของเครื่อง
ห้าม `pkill -f` · ห้ามหยุด unit `iso-*` แบบ wildcard · ห้ามกวาด `/tmp` · ห้าม `rm` ด้วยตัวแปรเส้นทางหรือใน `bash -c` · ห้าม cat/grep เนื้อไฟล์ env · ห้ามลบ/ติดตั้งทับ `apps/mobile/node_modules` · ห้ามติดตั้งแพ็กเกจเพิ่ม · งานหนักทีละงาน
