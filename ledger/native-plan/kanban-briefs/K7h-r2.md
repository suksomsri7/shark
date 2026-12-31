# K7h R2 — ใบงาน (จอ): ปิดข้อพบผู้ตรวจรอบ R1
30 ธ.ค. 2569 · ผู้คุมบอร์ดงาน · worktree `/root/projects/shark-native-kanban-app` สาขา `wip/native-kanban-k4` หัว `c234fc7d1`
อ่านก่อน: `K7h-review-r1.md` (ทั้งใบ) · `K7h.md` · `K7h-notes.md` · ตัวพิมพ์ผลของผู้ตรวจ `/root/native-runs/k7h/review-r1/probe.mjs`

## ต้องทำ (ข้อสอบก่อนโค้ดทุกข้อ — เก็บ log แดง `/root/native-runs/k7h/r2-red.log`)
1. **N1** ล้างคีย์กันซ้ำของมุมมอง (`id|…` ทุกตัว) เมื่อรู้ผลแล้ว (เขียนสำเร็จ หรือ `sent:false`) · ข้อสอบเดินตามขั้นทำซ้ำใน review ให้ครบ: หลังขั้นสุดท้าย ฐานต้องเป็นค่าที่จอบอก · ยังคงกติกา "ไม่รู้ผล = คีย์เดิม" (X11 ต้องแดง)
2. **N2** แม่แบบ: คำตอบที่ id มีอยู่บนบอร์ดแล้ว/เป็นผลเก่า ⇒ ห้ามบอก "เพิ่มแล้ว" ให้บอกความจริง ("การ์ดนี้ถูกเพิ่มไว้แล้ว" ไทย/อังกฤษ) · คีย์ที่ไม่รู้ผลหมดอายุในไม่กี่นาที (เลือกค่า อธิบายใน notes) และล้างเมื่อรู้ว่าล้ม (X5) · คีย์แยกตามคอลัมน์ (X4 ต้องแดง) · ห้ามทำให้การ์ดซ้ำกลับมา (ข้อสอบ M3 เดิมต้องเขียว)
3. **N3** ของบนเซิร์ฟเวอร์เท่ากับที่เราจะเขียน ⇒ "เป็นแบบนี้อยู่แล้ว" ไม่โทษคนอื่น
4. **N4** แก้คำเตือนกำหนดส่งให้จริงกับทุกชนิดมุมมอง (ไทย/อังกฤษ) · X10: คำเตือนดูจากค่าที่บันทึก
5. **N5** เหตุของมุมมอง A ต้องมีชื่อ A เมื่อผู้ใช้อยู่มุมมองอื่นแล้ว (รวมมุมมองที่เพิ่งบันทึกใหม่)
6. ข้อสอบเพิ่มสำหรับ X7 (เตือนใบสะท้อนเมื่อกรองสถานะอย่างเดียว) · ป้าย "กรอง: …" เลื่อนให้เห็นเต็มเมื่อความกว้างแถวเปลี่ยน (ไม่ใช่เฉพาะคำกรองเปลี่ยน) + X13
7. ไม่ทำ: N6 · ชื่อมุมมองยาว (`Pills` เป็นชิ้นร่วมของฐาน — จดเป็นคำขอ) · ไม่แตะท่าลาก `drag.ts` `geometry.ts` `BoardCanvas.tsx` · ไม่แตะ `apps/mobile/src/components/**`

## ด่าน
- `pnpm exec tsx apps/mobile/qc/kanban-k7h-logic.mjs` (+ `TZ=America/Los_Angeles` `TZ=Pacific/Auckland`) · ชุดเดิม 16 ชุด (k3wire k4 k5a k5b k5c k5d k6a k6b k7a k7b k7c k7d k7e k7f k7g tabfix) + `node apps/mobile/qc/kanban-yoga.mjs` · `bash /root/projects/shark-native-kfix/scripts/studio-run.sh typecheck-app` (รหัส 75 = ไม่ได้รัน รอแล้วลองใหม่ · เก็บ log เต็ม ไม่ pipe ผ่าน tail)
- บั๊กจงใจ: X4 X5 X7 X10 X11 X13 + ของ N1 N2 N3 N5 ต้องแดงทุกตัว
- ถ่ายภาพเฉพาะจอที่คำ/แถบเปลี่ยน (ผ่าน iso.sh + with-gate-lock ตามที่ตัวถ่าย `shoot-kanban-k4.mjs` ใช้) ทำแผ่นรวม `/root/native-runs/k7h/r2s*.png` แล้วเปิดดูเอง
- commit ระบุไฟล์ · ไม่ใส่ชื่อรุ่นโมเดล ไม่ใส่ Co-Authored-By/trailer · **ห้าม push** · ต่อท้าย `K7h-notes.md` หัวข้อ R2

## ข้อห้าม
เขตไฟล์: `apps/mobile/app/(app)/kanban/**` `apps/mobile/src/features/kanban/**` `apps/mobile/qc/kanban-*` `apps/mobile/qc/shoot-kanban-k4.mjs` ledger บอร์ดงาน · `apps/mobile/node_modules` (untracked) ห้ามแตะ/ห้าม add · ไม่มีฐานข้อมูล · ห้าม cat/grep เนื้อไฟล์ env · ห้าม `pkill -f` · หยุด unit `iso-*` ได้เฉพาะของตัวเองโดยระบุชื่อ · ห้ามกวาด `/tmp` · ห้าม `rm` ด้วยตัวแปรเส้นทางหรือใน `bash -c` · ห้าม `git stash` · ห้ามแตะ `/root/projects/shark-native-kanban` (ตัวแทนอื่นทำงาน)
