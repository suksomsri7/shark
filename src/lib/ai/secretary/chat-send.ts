// chat-send.ts — ค่าคงที่ของข้อความถึงลูกค้าจากเลขา (S1.12 · R-K15 · RESOLUTIONS §M) · pure (import แค่ core/own-ai ที่ไม่ import อะไร)
//   แยกจาก proposals.ts เพราะ tools.ts ใช้ตอนโหลดโมดูล (คำอธิบายเครื่องมือ) — proposals ↔ tools เป็นวงโหลด

// H1-R1 (23 ธ.ค.) ▸ สวิตช์ AI ของเราเองปิด: คนเป็นผู้ตรวจและส่ง ระบบไม่พูดในนาม AI ⇒ ไม่ตั้ง senderName (ลูกค้าเห็นชื่อฝั่งร้านแบบเดียวกับที่พนักงานตอบเอง ·
//   ทีมเห็นชื่อคนที่อนุมัติจาก senderUserId) · ไม่ต่อท้ายลายเซ็น · ใช้ได้เต็ม CHAT_SEND_MAX_CHARS — ผู้เรียกใช้ chatSendSignature()/chatSendBodyMax() (อ่านสวิตช์สด)
import { ownAiEnabled } from "@/lib/core/own-ai";

// 17 พ.ย. (เจ้าของสั่ง): ผู้ช่วยชื่อ Lekaa — ข้อความไทยที่ลูกค้าเห็นเรียก "เลขา" (เดิม "Shark") · ข้อความเก่าที่ส่งไปแล้วไม่แก้
export const CHAT_SEND_SENDER_NAME = "เลขา (ผู้ช่วย AI)";
export const CHAT_SEND_MAX_CHARS = 1000;
/** R-S1.12c (K-3): บรรทัดลงชื่อคงที่ต่อท้ายทุกข้อความ (ช่องทางที่ไม่แสดง senderName ลูกค้าก็ยังเห็นว่า AI เขียน) */
export const CHAT_SEND_SIGNATURE = "\n— ข้อความนี้ส่งโดยเลขา ผู้ช่วย AI ของร้าน";
/** ความยาวสูงสุดของข้อความที่ผู้สั่งเขียน — สำรองที่ให้บรรทัดลงชื่อ (รวมแล้ว ≤ CHAT_SEND_MAX_CHARS) */
export const CHAT_SEND_BODY_MAX = CHAT_SEND_MAX_CHARS - CHAT_SEND_SIGNATURE.length;
/** บรรทัดลงชื่อที่จะต่อท้ายจริง ณ ตอนนี้ ("" = สวิตช์ปิด) */
export const chatSendSignature = (): string => (ownAiEnabled() ? CHAT_SEND_SIGNATURE : "");
/** เพดานของข้อความที่ผู้สั่งเขียน ณ ตอนนี้ */
export const chatSendBodyMax = (): number => (ownAiEnabled() ? CHAT_SEND_BODY_MAX : CHAT_SEND_MAX_CHARS);
/** R-S1.12e: คีย์กันส่งซ้ำของข้อความจากเลขา (namespace "ai:" ไม่ชนคีย์ของ webchat ขาเข้า) */
export const chatSendClientMessageId = (proposalId: string): string => `ai:${proposalId}`;
