// own-ai.ts — สวิตช์กลางตัวเดียวของ "AI ของเราเอง" (มติเจ้าของ 23 ธ.ค. 2026 · ใบงาน H1)
//
//   env `LEKHA_OWN_AI` = "1" ⇒ เปิด (ทุกอย่างทำงานเหมือนก่อนมีสวิตช์) · ค่าอื่น/ไม่ตั้ง ⇒ ปิด (ค่าเริ่มต้น)
//   ปิด = ไม่เรียกโมเดลของเราเลย (`resolveProvider()` คืน null ก่อนทุกกรณี) + งานที่พูดในนามผู้ช่วยหยุดส่ง ·
//   ข้อมูล/ค่าตั้งเดิมอยู่ครบ เปิดกลับได้ · AI ภายนอกผ่าน MCP ไม่ขึ้นกับสวิตช์นี้
// 🔴 อ่าน env นี้ที่ไฟล์นี้ที่เดียว (ข้อสอบ HIDEAI-1.3) · ไฟล์นี้ห้าม import อะไร (ทุกโมดูลใช้ได้ รวมโมดูลที่ห้าม import ชั้น AI เช่น POS)
// 🔴 ค่านี้มีเฉพาะฝั่งเซิร์ฟเวอร์ — คอมโพเนนต์ "use client" ห้ามเรียกเอง (จะได้ false เสมอ) ให้ layout/page ฝั่งเซิร์ฟเวอร์ส่ง `appFeatures()` ลงไป

/** AI ของเราเองเปิดอยู่ไหม — อ่านสดทุกครั้ง */
export function ownAiEnabled(): boolean {
  return process.env.LEKHA_OWN_AI === "1";
}

export type AppFeatures = { ownAi: boolean };
/** ค่าสวิตช์ที่หน้าจอใช้ (แอป: `GET /api/mobile/me` → features · เว็บ: layout/AppShell ฝั่งเซิร์ฟเวอร์ส่งต่อเป็น props) */
export function appFeatures(): AppFeatures {
  return { ownAi: ownAiEnabled() };
}

/** รหัสปฏิเสธเมื่อสวิตช์ปิด (คำเดียวกับที่ห้องเลขาใช้เมื่อไม่มีผู้ให้บริการ) */
export const OWN_AI_OFF_CODE = "ai_disabled";
/** ข้อความถึงผู้ใช้เมื่อสวิตช์ปิด — ไม่อ้างว่าระบบมีผู้ช่วยของตัวเอง */
export const OWN_AI_OFF_TH = "ส่วนนี้ปิดใช้งานอยู่ — ถ้าต้องการให้ AI ช่วย ให้เชื่อม AI ภายนอกกับร้านนี้ที่ ตั้งค่า › API";

/**
 * เครื่องมือที่มีความหมายเฉพาะกับ AI ของเราเอง — สวิตช์ปิด = ไม่อยู่ในรายการ และเรียกไม่ได้ทุกประตู (tool-access.ts `toolVerdict`)
 *   account_read_bill_image = เรียกโมเดลของเรา · schedule_task = งานประจำที่ AI ของเราเป็นคนทำ · remember_fact/forget_fact/list_memories = ความจำใน prompt ของ AI ของเรา ·
 *   ask_clarify = ปุ่มตัวเลือกในแผงแชทของ AI ของเรา
 */
export const OWN_AI_ONLY_TOOLS: ReadonlySet<string> = new Set(["account_read_bill_image", "schedule_task", "remember_fact", "forget_fact", "list_memories", "ask_clarify"]);
/** ชนิดข้อเสนอคู่กัน — สวิตช์ปิด = ยืนยันไม่ได้ (คง PENDING ตีกลับได้ · tool-access.ts `kindAllowedByAccess`) */
export const OWN_AI_ONLY_KINDS: ReadonlySet<string> = new Set(["ai_schedule_task", "account.inbox.read"]);
