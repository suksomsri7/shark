// people.ts — ชื่อพนักงานที่โมดูลบอร์ดงานแสดง/ส่งออก: ที่มาเดียว (K3b)
//
// 🔴 ห้ามใช้อีเมล/เบอร์แทนชื่อ: ชื่อออกไปกับการ์ด ความเห็น ประวัติ แจ้งเตือน API และเครื่องมือของผู้ช่วยภายนอก
//    จุดที่ตั้งใจให้เห็นอีเมล (หน้าตั้งค่าสมาชิกบอร์ด) มีช่อง `email` ของตัวเอง
// K3w — สองกติกา แยกตามผู้เรียก:
//    · หน้าเว็บของร้าน = `personName` แบบเดิมทุกตัวอักษร
//    · นอกหน้าเว็บ (คีย์ API · ประตูแอป · ผู้ช่วย/MCP · ใบแจ้งถึงคนอื่น) = กติกากลาง `core/staff-name.ts` ซึ่งจับเพิ่ม "boss @ shop.co" · เบอร์ที่แทรกตัวล่องหน · ชื่อล่องหนล้วน
//    คำสั่ง API ทุกตัววิ่งใต้ `outwardNames` (ครอบที่ `defineKanbanOp` ที่เดียว) ⇒ service ตัวเดียวกันได้กติกาตามผู้เรียกโดยไม่ต้องร้อยค่าผ่าน
// ไฟล์นี้ไม่แตะ prisma · ใช้ฝั่งเซิร์ฟเวอร์เท่านั้น (`node:async_hooks`)

import { AsyncLocalStorage } from "node:async_hooks";
import { shownStaffName, staffLabel } from "@/lib/core/staff-name";

const NAMELESS = "พนักงานที่ยังไม่ตั้งชื่อ";
const outward = new AsyncLocalStorage<true>();

/** ทุกชื่อที่อ่านระหว่าง `run` กำลังจะออกนอกหน้าเว็บของร้าน */
export const outwardNames = <T>(run: () => Promise<T>): Promise<T> => outward.run(true, run);

/** ชื่อที่ออกนอกหน้าเว็บเสมอ ไม่ว่าใครเรียก (ใบแจ้งถึงคนอื่น) */
export const outwardPersonName = (userId: string, name: string | null | undefined): string => staffLabel(userId, name, NAMELESS);

/** ชื่อในทะเบียนพนักงาน HR (ไม่มีรหัสผู้ใช้) — หน้าเว็บ = ตามทะเบียน · นอกหน้าเว็บ = กติกากลาง */
export const employeeName = (name: string): string => (outward.getStore() ? shownStaffName(name, "พนักงาน") : name);

/** `@[ชื่อ](userId)` ในความเห็น: ชื่อถูกพิมพ์ติดเนื้อความไว้ตอนเขียน (ความเห็นเก่ามีอีเมลได้) — กติกาเดียวกับ `MENTION_RE` ของ comments.ts */
const MENTION_NAME = /@\[([^\]\n]{1,80})\]\(([A-Za-z0-9_-]{1,64})\)/g;
export const outwardMentions = (body: string): string => body.replace(MENTION_NAME, (_m, name: string, userId: string) => `@[${outwardPersonName(userId, name)}](${userId})`);
/** เนื้อความเห็นที่อ่านออก: หน้าเว็บ = ตามที่เก็บ · นอกหน้าเว็บ = ชื่อใน @[…] ผ่านกติกากลาง */
export const commentText = (body: string): string => (outward.getStore() ? outwardMentions(body) : body);

/** ชื่อที่มีอีเมล หรือเป็นเบอร์โทรทั้งช่อง (ล็อกอินบางทางใส่มาแทนชื่อ) = ถือว่ายังไม่ตั้งชื่อ · "นิด @ป่าตอง" ไม่ใช่อีเมล */
const CONTACT_AS_NAME = /[^\s@]@[^\s@]|^[\d\s().+-]{6,}$/;
/** เลขไทย/เลขเต็มความกว้าง → เลขอารบิก (ใช้ตัดสินเท่านั้น ไม่เปลี่ยนชื่อที่แสดง) */
const plainDigits = (s: string): string => s.normalize("NFKC").replace(/[๐-๙]/g, (d) => String(d.charCodeAt(0) - 0x0e50));

/** ชื่อที่ตั้งไว้ · ยังไม่ตั้ง = ชื่อแทน + ท้าย id ให้แยกคนออกจากกันได้ */
export function personName(userId: string, name: string | null | undefined): string {
  if (outward.getStore()) return outwardPersonName(userId, name);
  const n = name?.trim() ?? "";
  return n && !CONTACT_AS_NAME.test(plainDigits(n)) ? n : `${NAMELESS} (${userId.slice(-4)})`;
}
