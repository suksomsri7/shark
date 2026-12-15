-- audit 1214 S2-A (S4-M1) — การอนุมัติผูกกับเนื้อหาเอกสาร (additive · nullable · แถวเดิม = null = นับตามกติกาเดิม)
ALTER TABLE "AccountDocApproval" ADD COLUMN IF NOT EXISTS "contentHash" TEXT;
