// staff-name.ts — ชื่อพนักงานที่ออกนอกหน้าเว็บของร้าน (AI ภายนอก · คีย์ API · ประตูแอป · ลูกค้า) ต้องไม่เป็นอีเมลของเขา
//
// พนักงานที่ไม่ได้ตั้งชื่อมักถูกแสดงด้วยอีเมล (`name ?? email`) และคนตั้งชื่อตัวเองเป็นอีเมลได้ ⇒ ทุกจุดที่ส่งชื่อออกเรียกตัวนี้ตัวเดียว
// 🔴 ไฟล์บริสุทธิ์: ไม่ import อะไร · รับแต่ชื่อ — อย่าส่ง `name ?? email` เข้ามา ให้ส่ง `name`

/** คำแทนชื่อของคนที่ไม่มีชื่อให้แสดง */
export const NAMELESS_STAFF = "ผู้ใช้";

/** `@` ที่มีอักขระติดทั้งสองข้าง (a@b · boss@shop.co) — "นก @สาขา2" เป็นชื่อเล่น ไม่ใช่อีเมล */
const EMAIL_LIKE = /\S@\S/;

/** ในข้อความมีรูปอีเมล */
export const looksLikeEmail = (s: string | null | undefined): boolean => EMAIL_LIKE.test(s ?? "");

/** ไม่มีชื่อ · ชื่อว่าง · ในชื่อมีรูปอีเมล = คำแทน (จอที่มีคำของตัวเอง เช่น "คนในร้าน" ส่ง `nameless`) */
export const shownStaffName = (name: string | null | undefined, nameless: string = NAMELESS_STAFF): string => {
  const n = name?.trim();
  return !n || looksLikeEmail(n) ? nameless : n;
};
