-- TRIPS L1.2 a1 — migration liveaboard_l12 (ใบ ledger/trips-briefs/L1.2.md §2.0 · OQ10 · มติผู้คุม รอบ 1–2)
-- เพิ่มอย่างเดียว: VesselDeckPlanVersion + revision (CAS ของร่าง) · lastIdemKey / lastIdemHash (คีย์กันซ้ำของ saveDraft/applyTemplate/publishVersion)
--   ไม่แตะตาราง/ฟังก์ชัน/trigger อื่น · คอลัมน์ใหม่ = "โครง" ของตัวกัน vessel_plan_version_guard โดยปริยาย ⇒ หลังเผยแพร่ถูกแช่แข็ง (MJ-4 · 23001 VESSEL_PLAN_LOCKED)
--   บริการเขียนสามคอลัมน์นี้ได้เฉพาะตอนเป็นร่าง หรือใน UPDATE เดียวกับ DRAFT→PUBLISHED · ชนิด integer/text มีตัวดำเนินการ `=` (ตัวกันเทียบทั้งแถว)
-- ถอย: down.sql (รันมือ · มีบล็อก DO กันถอยเมื่อมีแถว Vessel)

-- AlterTable
ALTER TABLE "VesselDeckPlanVersion" ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "lastIdemKey" TEXT,
ADD COLUMN "lastIdemHash" TEXT;
