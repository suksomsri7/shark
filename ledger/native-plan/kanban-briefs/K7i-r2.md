# K7i R2 — ใบงาน (จอ): ซ่อนปุ่มบันทึกเป็นแม่แบบสำหรับการ์ดงานบุคคล (มติเจ้าของ 31 ธ.ค. ข้อ 2)
31 ธ.ค. 2569 · worktree `/root/projects/shark-native-kanban-app` สาขา `wip/native-kanban-k7i` (ห้ามสลับสาขา) · เซิร์ฟเวอร์รุ่นถัดไป (อ่านอย่างเดียว) `/root/projects/shark-native-kanban` หัว `9563f4bb7` — อ่าน `ledger/native-plan/kanban-briefs/K3v-notes.md` หัวข้อ "ช่องใหม่ที่แอปต้องอ่าน" และ `OWNER-DECISIONS-1231.md`

## ต้องทำ (ข้อสอบก่อนโค้ด — log แดง `/root/native-runs/k7i/r2-red.log`)
1. `viewerCan.saveAsTemplate === false` (จาก `cards.get`/`cards.detail`) ⇒ ไม่แสดงทาง "บันทึกเป็นแม่แบบ" ของการ์ดใบนั้น (เมนูการ์ด + ทุกทางเข้าอื่น) · ไม่มีช่อง (เซิร์ฟเวอร์บน main) = เดิมทุกประการ
2. คำสั่งบันทึกแม่แบบตอบ 409 `state_conflict` ด้วยเหตุนี้ ⇒ แสดง `message_th`/ข้อความของเซิร์ฟเวอร์ตรง ๆ ("การ์ดนี้มาจากงานบุคคล จึงบันทึกเป็นเทมเพลตไม่ได้" · อังกฤษตามแบบแผนของจอเมื่อเครื่องเป็นอังกฤษ) ไม่ใช่ "มีคนแก้ไปแล้ว" · ไม่ลองส่งซ้ำเอง · แผ่นปิด/คงค้างตามแบบแผนของแผ่นนั้น
3. ไม่บอกเหตุ "งานบุคคล" บนจอของคนที่ไม่ควรรู้เกินกว่าที่เซิร์ฟเวอร์ตอบ (จอไม่เดาเอง)

## ด่าน
k7h k7i (ทั้งเซิร์ฟเวอร์ของ worktree และ `SERVER_ROOT=/root/projects/shark-native-kanban TSX_TSCONFIG_PATH=/root/projects/shark-native-kanban/tsconfig.json` ที่ `CLOCK_AT=05:00` และ `19:30`) + ชุดจออีก 16 ชุด + yoga · `typecheck-app` ผ่านสคริปต์ kfix (75/"ยังไม่ได้รันคำสั่ง" = ไม่ได้รัน รอแล้วลองใหม่) · บั๊กจงใจแดงทุกตัว · ภาพ 2–4 ใบ (เมนูการ์ดงานบุคคลไม่มีปุ่ม · แถบ 409 ไทย/อังกฤษ) `/root/native-runs/k7i/r2s*.png` เปิดดูเอง
commit ระบุไฟล์ · ไม่ใส่ชื่อรุ่นโมเดล ไม่ใส่ trailer · **ห้าม push** · ต่อท้าย `K7i-notes.md` หัวข้อ R2

## ข้อห้าม
เขตไฟล์ `apps/mobile/app/(app)/kanban/**` `apps/mobile/src/features/kanban/**` `apps/mobile/qc/kanban-*` `shoot-kanban-k4.mjs` ledger บอร์ดงาน · ห้ามแตะไฟล์กลาง ท่าลาก `apps/mobile/node_modules` · ไม่มีฐานข้อมูล · ห้าม cat/grep เนื้อ env · **ห้ามใช้ `pkill` ทุกรูปแบบ** · `kill`/`systemctl stop` เฉพาะ pid/unit ที่ตัวเองสร้าง · ห้ามกวาด `/tmp` · ห้าม `rm` ด้วยตัวแปรเส้นทาง/ใน `bash -c` · ห้าม `git stash` · ห้ามแก้ `/root/projects/shark-native-kanban` (มีผู้ตรวจใส่บั๊กจงใจชั่วคราวเป็นช่วง ๆ — เช็ก `git -C … status --short` สะอาดก่อนรันด้วย SERVER_ROOT)
