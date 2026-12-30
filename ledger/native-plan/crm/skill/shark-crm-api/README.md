# คู่มือ skill `shark-crm-api` (ฉบับที่ git ตามได้)

`.claude/` ถูก gitignore จึงเก็บต้นฉบับ `SKILL.md` ไว้ที่นี่ · เขียนจากทะเบียนคำสั่ง CRM ที่ `ce84ebcd8` (98 เครื่องมือ)

ติดตั้งในทรีที่จะตรวจ (รันที่รากของทรีนั้น):

1. คัดลอก `SKILL.md` ไปที่ `.claude/skills/shark-crm-api/SKILL.md`
2. รัน `pnpm exec tsx scripts/gen-crm-api-docs.mts` — สร้าง `.claude/skills/shark-crm-api/references/endpoints.md` ให้ตรงทะเบียน (เขียนทับ `docs/api/CRM-API.md` ด้วย ปกติต้องไม่มี diff)

- `references/endpoints.md` สร้างด้วยสคริปต์เท่านั้น ไม่แก้มือ จึงไม่เก็บสำเนาไว้ที่นี่
- เพิ่มเครื่องมือ CRM ใหม่ = เพิ่มหนึ่งบรรทัดในหมวด "AI tools" ของ `SKILL.md` แล้วติดตั้งใหม่ · ข้อสอบ C3.8-S7.1 จับชื่อที่ขาด
