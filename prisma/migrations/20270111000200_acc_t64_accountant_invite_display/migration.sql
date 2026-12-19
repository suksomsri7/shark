-- ACC T6.4 (เลน 2 · T6b): ชื่อ/เบอร์ปิดเลขกลางของคำเชิญนักบัญชี (คำเชิญที่ยกเลิกถูกลบจาก StaffInvite — รายการยังอ่านออก) · additive
ALTER TABLE "AccountAccountantInvite" ADD COLUMN "displayName" TEXT;
ALTER TABLE "AccountAccountantInvite" ADD COLUMN "phoneMasked" TEXT;
