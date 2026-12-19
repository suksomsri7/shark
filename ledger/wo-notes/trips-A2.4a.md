# TRIPS A2.4a — คลังสื่อการขาย · บันทึกผู้สร้าง + หนี้

ใบ: `ledger/trips-briefs/A2.4-current.md` §2 ข้อ 12 · `A2.4.md` §2 · OQ280 · ระดับเบา (ชุดของผู้สร้าง `scripts/qc-trips-a2.4a.mts`)

## สิ่งที่ทำ
- บริการ `src/lib/modules/agency/media.ts` (ร้าน: โหลดจอ · เพิ่ม · แก้/ซ่อน · เลื่อน · ลบ · เอเจนซี่: `agentMediaListOf`) · action `media-actions.ts` (ด่าน `assertCan agency.media.manage` ชั้นแรก + บริการตรวจซ้ำ)
- พอร์ทัล `portalMediaOf` (agent-portal.ts) → `portalMedia` (agent-auth.ts) → `/agent/[shop]/media` · ร้าน `/app/u/[unitSlug]/trips/agents/media` + แท็บใน `AgentsSubNav`
- สิทธิ์ใหม่ `agency.media.manage` · ไม่มี migration (ตาราง `AgentMediaAsset` จาก A1.1)

## รอบแก้ (ผู้ตรวจโค้ดอิสระ · ผ่านมีเงื่อนไข MAJOR 1)
- MAJOR: `moveAgentMedia` — ผู้ใช้จำกัดหน่วยเลื่อนข้ามสื่อทั่วไปไม่ได้ (ข้างเคียงเป็นสื่อทั่วไป ⇒ FORBIDDEN · เลือกทางปฏิเสธ ไม่ข้ามแถว: ง่ายและอธิบายได้ — ลำดับรอบสื่อทั่วไปเป็นของผู้ดูแลทุกหน่วย) · สลับ sortOrder แค่สองแถว (ไม่เขียนเลขใหม่ทั้งหน้า) · ค่าเท่ากัน ⇒ ดันแถวหลัง +1
- ไฟล์อันตรายแบบถูก ๆ ⇒ `INVALID_FILE`: ภาพที่อ่านมิติไม่ได้/ด้านใด > 10,000 px (PNG IHDR · JPEG SOFn · WebP VP8/VP8L/VP8X) · PDF ที่มี `/JavaScript` `/JS` `/OpenAction` `/Launch`
- ลบไฟล์ของคำขอที่แพ้เพดานล้ม ⇒ `logOps WARN` (ไม่เงียบ) · หมายเหตุ action แก้ให้ตรง: Next อ่าน body ทั้งก้อนก่อน (bodySizeLimit 12mb)
- ป้าย/ปุ่ม "ซ่อน" = "ซ่อนจากพอร์ทัล (ลิงก์เดิมยังเปิดได้)" · เพดาน 8 MB (ผู้คุมรับรอง)

## หนี้ (ยอมรับ ไม่กักใบ)
1. **URL สื่อเป็น CDN สาธารณะถาวร** — ระงับเอเจนซี่ / ซ่อนสื่อ / ลบแล้วลบไฟล์ล้ม ⇒ ลิงก์ที่เคยคัดลอกไปยังเปิดได้ (ยอมรับตาม Q7 · OQ280: สื่อสำหรับเผยแพร่ · จอร้านเตือนห้ามใส่ข้อมูลลูกค้า/ราคาเน็ต)
2. **ไม่มีตัวกวาดไฟล์กำพร้า** — ไฟล์ที่ลบไม่สำเร็จ (ทั้งตอนลบสื่อและตอนคำขอแพ้เพดาน) เหลือใน FileAsset/ที่เก็บ · มีแค่ WARN ใน ops log
3. **ยังไม่ได้ตรวจหัว `X-Content-Type-Options: nosniff` ที่ CDN ส่งจริง** — กันเบราว์เซอร์ตีความไฟล์ .jpg ที่ต่อท้ายด้วย HTML (ข้อสอบ T-5 บันทึกพฤติกรรม: รับเป็น image/jpeg นามสกุล .jpg)
4. **อัปโหลดทดสอบด้วยที่เก็บจำลอง** (ตัวฉีด put/del/purge) — ไม่ได้ยิง Bunny จริง
5. ตัวตรวจ PDF ค้นชื่อตรงตัว — ชื่อที่เข้ารหัส `#xx` (เช่น `/J#61vaScript`) หรืออยู่ใน object stream ที่บีบอัดไม่ถูกจับ (กันแบบถูก ๆ ตามสั่ง)
6. ฐานยอม `currency` USD เฉพาะ Liveaboard (`TripProduct_thb_unless_liveaboard_check`) ⇒ ข้อสอบ "สื่อสินค้า USD ไม่โผล่" ใช้ Liveaboard USD (ตัวกรองสกุลเงินจึงซ้อนกับตัวกรอง Liveaboard)
