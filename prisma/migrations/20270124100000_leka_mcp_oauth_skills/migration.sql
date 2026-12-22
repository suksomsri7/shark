-- Leka MCP phase 2 รอบแก้ (20 ธ.ค. · B1): ระบบ (สกิล) ที่คนเลือกต่อการเชื่อมบนหน้าความยินยอม
--   additive · คอลัมน์ nullable 2 คอลัมน์ · แถวเดิม = null (การเชื่อมรุ่นก่อนมีตัวเลือก = ไม่จำกัดเพิ่ม) · โค้ดที่ไม่รู้จักคอลัมน์ทำงานเหมือนเดิม

-- AlterTable
ALTER TABLE "McpOAuthCode" ADD COLUMN "skills" JSONB;

-- AlterTable
ALTER TABLE "McpOAuthGrant" ADD COLUMN "skills" JSONB;
