// permission-display.ts — ป้ายสิทธิ์สำหรับหน้าจอ (H2) · ทะเบียน/คีย์/การตรวจสิทธิ์อยู่ที่ permissions.ts เหมือนเดิมทุกตัว
//   AI ของเราเองปิด ⇒ ป้ายไม่เรียกว่า "ผู้ช่วย AI" (คีย์ยังอยู่ครบ ไม่ตัดแถว — ตัดแล้วกดบันทึกจะถอดสิทธิ์เดิมของคนนั้น) · เปิด ⇒ ป้ายเดิม
//   เรียกฝั่งเซิร์ฟเวอร์เท่านั้น
import { ownAiEnabled } from "./own-ai";
import { permissionLabel, permissionModulesByGroup } from "./permissions";

const OFF_LABELS: Record<string, string> = {
  "ai.*": "ทุกอย่างของ AI ภายนอก",
  "ai.chat.send": "เชื่อมและใช้ AI ภายนอกในนามของตัวเอง",
  "ai.schedule.create": "ตั้งงานประจำให้ AI (ยังไม่เปิดใช้)",
  "chat.ai.suggest": "ร่างคำตอบแชทด้วย AI (ยังไม่เปิดใช้)",
  "chat.translate.use": "แปลข้อความแชท (ยังไม่เปิดใช้)",
  "chat.example.manage": "จัดการคลังตัวอย่างคำตอบ (ยังไม่เปิดใช้)",
};
const neutral = (label: string) => label.replaceAll("ผู้ช่วย AI", "AI ภายนอก");
const labelOf = (key: string, label: string) => OFF_LABELS[key] ?? neutral(label);

export const displayPermissionLabel = (key: string): string => (ownAiEnabled() ? permissionLabel(key) : labelOf(key, permissionLabel(key)));

export function displayPermissionModules(): ReturnType<typeof permissionModulesByGroup> {
  const groups = permissionModulesByGroup();
  if (ownAiEnabled()) return groups;
  return groups.map((g) => ({
    ...g,
    modules: g.modules.map((m) => ({ ...m, label: neutral(m.label), actions: m.actions.map((a) => ({ ...a, label: labelOf(a.key, a.label) })) })),
  }));
}
