-- ACC T7.6 รั้วของเลขาบัญชี: วงเงินที่เลขาเสนอรายการเงินได้ต่อบทบาทบัญชี (additive · ค่าเริ่ม {} = ใช้เพดานอนุมัติเดิมของแต่ละคน)
ALTER TABLE "AccountSettings" ADD COLUMN "assistantLimits" JSONB NOT NULL DEFAULT '{}';
