// immediate-shops — ร้านที่แพลตฟอร์มอนุญาตให้เปิด "AI ทำทันที" (native B2-R3 · ชั้นที่สี่ของการเปิด) · ค่าเริ่มต้น = ไม่มีร้านใด
// ที่เก็บ: `AppSystem.settings.mcpImmediate = { enabled: true }` ต่อใบของระบบ (ไม่มี migration) · ไม่มีคีย์/ค่าอื่นใด = ไม่อนุญาต
// 🔴 ไฟล์นี้ "อ่านอย่างเดียว" โดยตั้งใจ — ตัวเขียนมีที่เดียวคือ scripts/immediate-shop.mts ของทีมแพลตฟอร์ม
//    ร้าน · คีย์ API · แอป · AI ตั้งเองไม่ได้ (ตรวจโดย scripts/qc-b2-r3.mts S.5) · ผู้เขียน settings คนอื่นทำคีย์นี้หาย = กลับเป็นไม่อนุญาต
import type { Prisma, SystemType } from "@prisma/client";

/** ใบของระบบชนิดนี้ที่อนุญาตในร้านนี้ (เฉพาะใบที่เปิดใช้อยู่) */
export async function allowedImmediateSystems(db: Pick<Prisma.TransactionClient, "appSystem">, tenantId: string, module: string): Promise<string[]> {
  const rows = await db.appSystem.findMany({
    where: { tenantId, active: true, type: module.toUpperCase() as SystemType, settings: { path: ["mcpImmediate", "enabled"], equals: true } },
    select: { id: true },
  });
  return rows.map((r) => r.id);
}
