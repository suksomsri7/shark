# จุดต่องาน session ฐาน (อัปเดต 24 ธ.ค. — อ่านไฟล์นี้ก่อนถ้าบริบทถูกย่อ/เปิด session ใหม่)

ผู้คุม = Fable · ตัวแทน Opus ใช้ชนิด `native-opus56` เท่านั้น · ตอบเจ้าของเป็นภาษาไทย · กติกา `ledger/native-plan/CONTRACT.md`

## ลำดับที่เจ้าของสั่งล่าสุด (24 ธ.ค.)
ลองจอลากการ์ดบอร์ดงานบนเครื่องจริงให้เร็วที่สุด — ทำก่อนงานอื่นรวมงานซ่อน AI
1. สวิตช์ WebView↔native ต่อระบบต่อร้าน (ค่าเริ่มต้น WebView) แล้วเปิดบอร์ดงาน native เฉพาะร้านทดสอบของเจ้าของ (**ร้านทดสอบของเจ้าของบน production = "SIAM DIVE CENTER"** — เจ้าของตอบ 24 ธ.ค. · หา tenantId ตอนรันสคริปต์ ต้องได้คำสั่งเจ้าของก่อนแตะฐานจริง · ถ้าชื่อซ้ำหลายร้านให้ถามยืนยัน)
2. เตรียม B1 + งานเซิร์ฟเวอร์บอร์ดงานขึ้น production → **ก่อน push สรุปให้เจ้าของ: ผลชุดตรวจทั้งหมด + ข้อที่ยังไม่ได้ตรวจ · สิ่งที่เปลี่ยนสำหรับผู้ใช้ API เดิม (ท้าย `kanban-briefs/K2c-notes.md` 12 ข้อ + 5 ข้อที่ผู้ตรวจพบว่าตกหล่น) · ผลผู้ตรวจอิสระรอบสอง → รอเจ้าของสั่ง push**
ตัวเรียก API กลาง (B5) · ชิ้นส่วนจอกลาง (B6) · ข้อความสองภาษา ทำตามหลัง

## worktree / สาขา
| ที่ | สาขา | อะไร |
|---|---|---|
| `/root/projects/shark-native-base` | `session/native-base` (push แล้ว) | สาขารวม: B1 + งานบอร์ดงาน K2a–K2c (merge `4f92c65af`) + ledger · **รอบแก้ B1-R2 กำลังทำ** (ใบงานท้าย `base/B1-WORKORDER.md`) รวมรันชุดตรวจทั้งหมด |
| `/root/projects/shark-native-switch` | `wip/native-switch` | สวิตช์ B4/F3 กำลังสร้าง (ข้อสอบ `scripts/qc-native-switch.mts` NSW-n · สคริปต์ `scripts/native-switch.mts`) → ต้องมีผู้ตรวจอิสระ แล้ว merge เข้าสาขาฐาน |
| `/root/projects/shark-native-kfix` | `wip/kanban-prod-fix` | แก้ข้อของผู้ตรวจรอบสองงานบอร์ดงาน: H1 (หลังการ์ดเว็บ escape ซ้อน — เงื่อนไขก่อนขึ้นจริง) · M1 (เพดานมุมมองข้ามร้าน) · L1 L3 L5 → merge เข้าสาขาฐาน |
| `/root/projects/shark-native-hideai` | `wip/hide-own-ai` `67d9b295d` (ยังไม่ push) | **งานซ่อน AI พักไว้**: H1 ✅ (ตรวจแล้ว) · H2 เว็บ รอรอบแก้ H2-R1 · H3 แอป ทำเกือบจบ ยังไม่ตรวจ · ใบงาน `base/HIDE-AI-WORKORDER.md` · ฐานเป็น main เก่า `2c6318859` ต้อง rebase บน main ใหม่ |
ฐาน QC ของ session: Neon `wo-native-qc` (`.env.qc` ทุก worktree ข้างบน)

## ผลผู้ตรวจอิสระรอบสองงานบอร์ดงาน (สรุป)
ไม่พบวิกฤต · ไม่พบ op ที่คนในแอปทำได้เกินปุ่มเว็บ · พร้อมขึ้นโดยมีเงื่อนไข H1 · พฤติกรรมที่เปลี่ยน: 12 ข้อของบันทึกตรง + ตกหล่น 5 (cards.update ส่งค่าเดิม = ไม่เขียน/ไม่มีประวัติ · `cards.archive` คืน `undoToken` · ผลค้นหาในรายละเอียดเปลี่ยนตาม HTML · หลังการ์ดเว็บเพี้ยนกับการ์ดจาก API (H1) · ข้อเสนอรุ่นเก่า `<ชื่อ@โดเมน>` หายถาวร) · งานค้างของ session บอร์ดงาน: M2 (กฎ create_card ไปบอร์ดลับ) L2 L4 L6

## ขั้นถัดไปของผู้คุม
1. รอ 3 ตัวแทน (B1-R2 · สวิตช์ · kfix) → ตรวจ diff เอง + รันชุดสำคัญซ้ำ
2. ผู้ตรวจอิสระ: สวิตช์ (งานแยกร้าน) · อ่าน diff ของ kfix และ B1-R2 (เล็ก)
3. merge `wip/kanban-prod-fix` + `wip/native-switch` เข้า `session/native-base` → รันชุดตรวจรวมอีกรอบ (typecheck · fitness · qc-app-gateway · k2a/k2b/k2c · k1.15 · NSW) → **ดู `git log HEAD..origin/main` ก่อน** (ห้าม merge+push คำสั่งเดียว)
4. ทำหน้าสรุปให้เจ้าของ (artifact) → รอสั่ง push main → หลัง push: อัปเดตทรี VPS `/root/projects/shark-in-th` (worker) · ไม่ต้องตั้ง env · เปิดสวิตช์ร้านทดสอบด้วย `scripts/native-switch.mts` เมื่อเจ้าของสั่ง · OTA ต้องสั่งแยก (2 ช่อง: iOS production + Android preview)
5. แจ้ง session บอร์ดงาน (REQUESTS/STATUS): วิธีเปิดจอ K4 ผ่านทะเบียน native-systems · งานค้าง M2 L2 L4 L6
6. หลังจากนั้นกลับงานซ่อน AI: H2-R1 → ตรวจ H3 → หน้ารวมภาพ → ขอเจ้าของยืนยัน

## เรื่องรอเจ้าของ
อนุญาต 2 สายสร้างงานพร้อมกัน (ผู้คุมเปิดแล้วตามคำสั่ง "เร็วที่สุด") · หน้านโยบาย/ข้อตกลง: เปลี่ยนชื่อเป็น Lekha.plus + ข้อความเรื่องบทสนทนา AI เก่า (ร่าง: `shark-native-hideai/ledger/hide-ai/LEGAL-TEXT-DRAFT.md`) · MANAGER อนุมัติข้อเสนอห้องคีย์ (แนะนำคง OWNER)
