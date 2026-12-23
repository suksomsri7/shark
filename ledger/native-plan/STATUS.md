# สถานะรวม — โครงการ native + API/MCP ครบ

แต่ละ session แก้เฉพาะบล็อกของตัวเอง · บนสุดของบล็อก = ล่าสุด · คำขอรวมเข้า main เขียนที่นี่

## ฐาน (`session/native-base`)
- ยังไม่เริ่ม

## บอร์ดงาน (`session/native-kanban`)
- 23 ธ.ค. · เปิด session · worktree `/root/projects/shark-native-kanban` (ฐาน `abe5da2e4`)
  - K1 ✅ ร่างภาพจอ 48 ภาพ **เจ้าของอนุมัติครบทั้งรอบ 1 และ 2 (23 ธ.ค.)** → `ledger/native-plan/kanban-mockups/README.md` (แบบอ้างอิงของ K4–K7)
  - K0 ✅ เปิดเว็บจริง 146 ภาพ (OWNER + พนักงาน 1 คน + มือถือ 390) → `ledger/native-plan/K0-kanban-web-check.md` · เห็นบนจอ 120/146 · ไม่มีการกระทำเขียนข้อมูลตกหล่นจากรายการ (ที่ตกหล่น 14 กลุ่มเป็นการนำทาง/ตัวควบคุมอ่าน) · **บั๊กเว็บ: ตั้งค่าบอร์ด › ป้ายกำกับ ล้ม 500** (`tagColorVar` ฝั่ง client ถูก server component เรียก) · ยังไม่ได้ตรวจ: ลาก/ปัด · MANAGER · ปุ่มที่ต้องมีข้อมูลก่อน
  - 23 ธ.ค. เจ้าของสั่ง "Push และทำแทนผม รันงานยาว" — ผู้คุมตีความ: push การถอดปุ่มผู้ช่วย AI ขึ้น production ได้เมื่อผ่านด่าน · เรื่องอื่นตัดสินตาม CONTRACT แล้วสรุปให้
  - K2: ใบงาน `ledger/native-plan/kanban-briefs/K2-COMMON.md` `K2a.md` `K2b.md` · K2a สร้างเสร็จ 21 op (88 → 109 · `c421e25fd` · ข้อสอบ 96/96) กำลังให้ผู้ตรวจอิสระอ่าน · ตัด A146 (ปุ่มลัดคีย์บอร์ด) เพิ่ม ⇒ เหลือ 37 แถว
  - ✅ ถอดปุ่มผู้ช่วย AI หลังการ์ดบนเว็บ (A074–A076 · มติเจ้าของ) **ขึ้น production แล้ว 23 ธ.ค.** — main `668f48e0b` (2 commit: ลบ `CardAi.tsx` + 4 server action · แก้ข้อสอบ k3.5 S6.1/S6.3) · เจ้าของสั่ง push เอง ผู้คุมบอร์ดงาน push ตรง (ไม่ผ่าน session ฐาน — **ฐานและ session อื่นต้อง rebase บน main ใหม่**) · Vercel READY `dpl_2zHkhrJVUWBBZdvqf6bUefGzcJKp` และ /login บน shark.in.th เสิร์ฟ deployment นี้ · ด่าน: typecheck ผ่าน · fitness 72/72 · k3.5 20/21 (ข้อที่ล้ม S6.4 นับภาพใน .qc-shots ที่ git ไม่เก็บ) · ภาพหลังการ์ดก่อน/หลังที่ 1440 ผู้คุมดูเอง · ไม่ได้เปิดหน้าจริงบน production (ไม่มีบัญชีทดสอบบน prod) · ชั้น service `kanban/ai.ts` ยังอยู่ ไม่มีทางเข้าจากจอ

## สมาชิก + คูปอง แต้ม รางวัล (`session/native-member`)
- ยังไม่เริ่ม

## ยังไม่เปิด
CRM · บัญชี · จองคิว · หอพัก + โรงแรม — เปิดเมื่อฐานนิ่งและเจ้าของสั่ง
