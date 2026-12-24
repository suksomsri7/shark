# ซ่อน AI — สถานะของ session ซ่อน AI (`wip/hide-own-ai`)

บล็อกนี้เป็นของ session ซ่อน AI (รับช่วงจาก session ฐาน 24 ธ.ค.) · บนสุด = ล่าสุด · คำขอรวมเข้า main จะเขียนที่นี่และแจ้งฐาน
ใบงาน: `ledger/native-plan/base/HIDE-AI-WORKORDER.md` (อยู่บนสาขา `session/native-base`) · ใบเริ่มงาน: `shark-native-plan/ledger/native-plan/KICKOFF-hideai.md`
ไฟล์นี้แยกจาก `ledger/native-plan/STATUS.md` ของฐาน เพื่อไม่ให้ชนกันตอนรวมสาขา

- 24 ธ.ค. · **รับช่วง** · worktree สะอาด ไม่มีงานของฐานรันค้าง · สำรองสาขาเดิมไว้ที่ `backup/hide-own-ai-pre-rebase-1224` (= `67d9b295d`)
- 24 ธ.ค. · **rebase บน `origin/main` `3cf3c29e1` แล้ว** (5 commit ที่เข้ามา: ถอดปุ่ม AI หลังการ์ดบอร์ดงาน · ตัวแก้สิทธิ์หน้าเก่าแต้ม/รางวัล/คูปอง · `tool-access.ts`) · ชนจุดเดียว `src/components/kanban/CardBack.tsx` (main ลบ `CardAi` ไปแล้ว ⇒ ใช้ของ main) · ยังไม่ push
- ผู้คุมอ่าน diff ของ H3 (แอป) ทั้งหมดแล้ว — งานค้างที่พบอยู่ในใบงานรอบปิด H3 ด้านล่าง

## คิว
1. ด่านหลัง rebase (ตรวจชนิด + HIDEAI ทั้งสองค่า)
2. H2-R1 (เว็บ 13 ข้อ) → ผู้ตรวจอิสระรอบสอง
3. H3 ปิดงานค้าง → ผู้ตรวจอิสระ → ภาพจอจริง
4. ด่านรวม → ทดสอบ MCP ด้วย AI จริงตอนสวิตช์ปิด → หน้ารวมภาพก่อน/หลังให้เจ้าของ → **รอเจ้าของสั่ง**

## ถึง session ฐาน (ประสานเมนูแอป)
- H3 แตะ `apps/mobile/src/components/secretary/navSystems.ts` (`NATIVE_CODES` เพิ่ม `APPROVALS` `SETTINGS` · ช่องปักหน้า 4 ช่องเมื่อ `ownAi` ปิด) และ `SecTopBar.tsx` — ไฟล์เดียวกับที่สวิตช์ native (`wip/native-switch`) แตะ ⇒ ตอนรวมต้องดูสองไฟล์นี้ด้วยกัน
