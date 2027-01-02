// activity-staff.ts — แถวประวัตินัดเก็บชื่อช่างไว้ใน `data.staffName` และต่อท้าย `summary` (`lib/member-bridges.ts`)
// ชื่อช่างพิมพ์เองหรือคัดลอกจากทะเบียนพนักงาน ⇒ เป็นอีเมล/เบอร์ได้ · ทางที่ออกนอกหน้าเว็บของร้าน (ลูกค้า · คีย์ API · แอป · สำเนาข้อมูล) ต้องผ่านตัวนี้
// ชื่อจริงคงไว้ (เป็นชื่อเดียวกับที่หน้าจองสาธารณะแสดง) · เทียบตรงตัวกับค่าที่แถวเก็บ ไม่เดารูปข้อความ

import { shownStaffName, staffNameOrNull } from "@/lib/core/staff-name";

export function withoutStaffContact<T extends { summary: string; data?: unknown }>(row: T): T {
  const d = row.data;
  if (typeof d !== "object" || d === null || Array.isArray(d)) return row;
  const raw = (d as Record<string, unknown>).staffName;
  if (typeof raw !== "string" || !raw.trim() || staffNameOrNull(raw) !== null) return row;
  const shown = shownStaffName(raw);
  return { ...row, summary: row.summary.replaceAll(raw.trim(), shown), data: { ...d, staffName: shown } };
}
