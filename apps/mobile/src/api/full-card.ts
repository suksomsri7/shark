// กติกา "ต้องเปิดใบเต็มก่อนอนุมัติ" ฝั่งแอป (MOBILE-CARDS 22 ธ.ค. 2026) — ไฟล์ล้วน ไม่มี import ตอนรัน ให้ข้อสอบเทียบกับเซิร์ฟเวอร์ได้ตรง ๆ
//   กระจกของ src/lib/ai/full-view.ts (แอปอ่านโค้ดเซิร์ฟเวอร์ไม่ได้ · ข้อสอบ V1 ใน scripts/qc-mobile-inbox-mcp.mts เทียบค่าขอบทั้งสองฝั่ง)
//   ค่าต่างกันได้โดยไม่พัง: เซิร์ฟเวอร์ตอบ needsFullView แล้วแอปเปิดใบเต็มให้เอง
import type { ApprovalItem } from "./secretary";

const FULL_MAX_LINES = 2;
const FULL_MAX_CHARS = 120;
export function textNeedsFullCard(text: string): boolean {
  const s = text.trim();
  return s.length > FULL_MAX_CHARS || s.split(/\r\n|\r|\n/).length > FULL_MAX_LINES;
}
/** รายการนี้ต้องเปิดใบเต็ม (เลื่อนอ่านถึงท้าย) ก่อนอนุมัติ — ข้อเสนอหลายบรรทัด/ยาว · แผนทุกใบ (ตรงกับด่านของเซิร์ฟเวอร์) */
export function needsFullCard(item: ApprovalItem): boolean {
  return item.type === "plan" || textNeedsFullCard(item.summary);
}
