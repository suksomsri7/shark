// ชื่อคนที่จอบอร์ดงานแสดง: ที่มาเดียว (กติกาเดียวกับ people.ts ของเซิร์ฟเวอร์)
//   🔴 เซิร์ฟเวอร์บางคำสั่งใส่อีเมล เบอร์ หรือรหัสผู้ใช้มาในช่อง `name` เมื่อคนนั้นยังไม่ตั้งชื่อ — ห้ามถึงจอ
import { getLang } from "@/src/i18n";
import { kbTranslate } from "./strings";

/** มีอีเมลอยู่ในชื่อ หรือเป็นเบอร์โทรทั้งช่อง · "นิด @ป่าตอง" ไม่ใช่อีเมล */
const CONTACT = /[^\s@]@[^\s@]|^[\d\s().+-]{6,}$/;
const plainDigits = (s: string): string => s.normalize("NFKC").replace(/[๐-๙]/g, (d) => String(d.charCodeAt(0) - 0x0e50));

/** ชื่อที่ตั้งไว้ · ยังไม่ตั้ง = คำแทน + ท้ายรหัสให้แยกคนออกจากกัน (คำตอบบางตัวไม่มีรหัส = คำแทนล้วน) */
export function personName(name: string | null | undefined, userId?: string): string {
  const n = name?.trim() ?? "";
  if (n && n !== userId && !CONTACT.test(plainDigits(n))) return n;
  const word = kbTranslate(getLang(), "noName");
  return userId ? `${word} (${userId.slice(-4)})` : word;
}
/** คนในคำตอบของเซิร์ฟเวอร์ → คนที่ขึ้นจอได้ */
export const named = <P extends { userId: string; name: string }>(p: P): P => ({ ...p, name: personName(p.name, p.userId) });
