// settings-lock.ts — ค่าตั้งของระบบสมาชิก (`AppSystem.settings`) สำหรับแก้แล้วเขียนกลับ (รอบ 17)
//
// ค่าตั้งทุกเรื่องของระบบอยู่ก้อน JSON เดียว (แจ้งเตือน · รายงาน · ความเป็นส่วนตัว · แต้ม · สวิตช์เห็นทุกสาขา · สวิตช์ native)
// 🔴 ทุกจุดที่เขียนกลับต้องอ่านผ่านตัวนี้ในธุรกรรมเดียวกัน แล้วเขียนทับเฉพาะคีย์ของตัวเองบนค่าที่ได้ — อ่านโดยไม่ล็อก = ลบค่าที่คนอื่นเพิ่งบันทึกเงียบ ๆ
//    คำสั่งเขียนอยู่ที่แต่ละเรื่อง (ข้อสอบ NSW-4.3 นับจุดเขียนรายไฟล์)
//    ยกเว้นได้เฉพาะการเขียนที่ค่าใหม่ไม่ได้คิดจากค่าที่อ่านมาก่อน และทับคีย์ย่อยด้วยคำสั่ง SQL เดียว (แคชสรุปรีวิวรายเดือนใน `reviews.ts`)
// ไฟล์ปลายทาง: ไม่ import อะไรของโมดูล — โมดูลแต้มใช้ร่วมได้โดยไม่เกิดวงโหลด

import type { Prisma } from "@prisma/client";

/** ล็อกแถวของระบบสมาชิกนี้จนจบธุรกรรม แล้วคืนค่าล่าสุด · `null` = ไม่มีระบบสมาชิกนี้ในร้านนี้ (ยังไม่ได้เขียนอะไร) */
export async function lockMemberSettings(tx: Prisma.TransactionClient, ctx: { tenantId: string; systemId: string }): Promise<{ root: Record<string, unknown>; member: Record<string, unknown> } | null> {
  const [row] = await tx.$queryRaw<{ settings: unknown }[]>`SELECT "settings" FROM "AppSystem" WHERE "id" = ${ctx.systemId} AND "tenantId" = ${ctx.tenantId} AND "type" = 'MEMBER' FOR UPDATE`;
  if (!row) return null;
  const root = obj(row.settings);
  return { root, member: obj(root.member) };
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
