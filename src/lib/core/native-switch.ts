// native-switch — สวิตช์ WebView ↔ native ต่อระบบ ต่อร้าน (B4/F3 · ledger/NATIVE-APP-PLAN.md ข้อ 4)
// ที่เก็บ: `AppSystem.settings.native = { enabled: true }` (ไม่มี migration) · ไม่มีคีย์/ค่าอื่นใด = WebView (ค่าเริ่มต้นของทุกร้าน)
// 🔴 ไฟล์นี้ "อ่านอย่างเดียว" โดยตั้งใจ — ตัวเขียนมีที่เดียวคือ scripts/native-switch.mts ของทีมแพลตฟอร์ม
//    ห้ามเพิ่มทางเขียนใน src (ร้าน · คีย์ API · MCP · ประตูแอปตั้งเองไม่ได้ · ตรวจโดย scripts/qc-native-switch.mts NSW-3.x)
//    ผู้เขียน settings คนอื่นต้องคงคีย์ `native` ไว้ (NSW-4.x)
// ระบบแบบสาขา (BusinessUnit) ยังไม่รองรับ — ภายหลังเพิ่มตัวอ่านของสาขาที่นี่ แล้วรวมคีย์ `u-<id>` เข้า Set เดียวกัน
import { tenantDb } from "@/lib/core/db";

/** คีย์เมนู (`NavSystem.key`) ของระบบที่แพลตฟอร์มเปิดจอ native ให้ร้านนี้ — ถามเฉพาะ id ที่เปิด ไม่ดึง settings ออกมา */
export async function nativeNavKeys(tenantId: string): Promise<Set<string>> {
  const rows = await tenantDb({ tenantId }).appSystem.findMany({
    where: { tenantId, active: true, settings: { path: ["native", "enabled"], equals: true } },
    select: { id: true },
  });
  return new Set(rows.map((r) => `s-${r.id}`));
}
