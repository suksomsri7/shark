// staff-name.ts — ชื่อพนักงานที่ออกนอกหน้าเว็บของร้าน (AI ภายนอก · คีย์ API · ประตูแอป · ลูกค้า) ต้องไม่เป็นอีเมล/เบอร์ของเขา
//
// พนักงานที่ไม่ได้ตั้งชื่อมักถูกแสดงด้วยอีเมล (`name ?? email`) และคนตั้งชื่อตัวเองเป็นอีเมลได้ ⇒ ทุกจุดที่ส่งชื่อออกเรียกตัวใดตัวหนึ่งในไฟล์นี้
//   `staffLabel` = ที่ที่ต้องแยกคนออกจากกัน (การ์ดยืนยัน · ตัวเลือก · บันทึก) · `shownStaffName` = ที่ที่มีรหัสคนอยู่ข้าง ๆ แล้ว · `staffNameOrNull` = ผู้เรียกมีทางของตัวเอง
// 🔴 ไฟล์บริสุทธิ์: ไม่ import อะไร · รับแต่ชื่อ — อย่าส่ง `name ?? email` เข้ามา ให้ส่ง `name`

/** คำแทนชื่อของคนที่ไม่มีชื่อให้แสดง */
export const NAMELESS_STAFF = "ผู้ใช้";

/** ตัวที่มองไม่เห็น (ZW* · BOM · ตัวคุมทิศ · ช่องว่างอักษรเบรลล์) */
const INVISIBLE = /[\p{Default_Ignorable_Code_Point}\p{Cf}\p{Cc}⠀]/gu;
/** รูปที่ใช้ตัดสินเท่านั้น (ชื่อที่แสดงไม่ถูกเปลี่ยน): ＠ ﹫ → @ · เว้นวรรคทุกแบบ/ขึ้นบรรทัด → ช่องว่างธรรมดา · เลขไทย → เลขอารบิก */
const plain = (s: string): string =>
  s.normalize("NFKC").replace(/\s/g, " ").replace(INVISIBLE, "").replace(/[๐-๙]/g, (d) => String(d.charCodeAt(0) - 0x0e50)).trim();

/** ติดกันทั้งสองข้าง (a@b) — ยอมจับเกิน: "นก@สาขา2" ถือเป็นรูปอีเมล */
const EMAIL_TIGHT = /[^\s@]@+[^\s@]/;
/** เว้นวรรครอบ @ ข้างใดข้างหนึ่งหรือทั้งสอง (boss @ shop.co) — ต้องลงท้ายแบบโดเมน ไม่งั้น "นก @สาขา2" โดนด้วย */
const EMAIL_SPACED = /[^\s@] *(?:@ *)+[^\s@]+\.[a-z]{2,}/i;
/** เบอร์โทรทั้งช่อง (ล็อกอินบางทางใส่มาแทนชื่อ) — กติกาเดียวกับ `kanban/people.ts` */
const PHONE_ONLY = /^[\d\s().+-]{6,}$/;

/** ในข้อความมีรูปอีเมล */
export const looksLikeEmail = (s: string | null | undefined): boolean => {
  const t = plain(s ?? "");
  return EMAIL_TIGHT.test(t) || EMAIL_SPACED.test(t);
};

/** ชื่อที่แสดงได้ · null = ไม่มีชื่อ ชื่อว่าง/ล่องหนล้วน มีรูปอีเมล หรือเป็นเบอร์โทรทั้งช่อง */
export const staffNameOrNull = (name: string | null | undefined): string | null => {
  const t = plain(name ?? "");
  return !t || looksLikeEmail(t) || PHONE_ONLY.test(t) ? null : name!.trim();
};

/** ชื่อที่แสดงได้ หรือคำแทน (จอที่มีคำของตัวเอง เช่น "คนในร้าน" ส่ง `nameless`) */
export const shownStaffName = (name: string | null | undefined, nameless: string = NAMELESS_STAFF): string => staffNameOrNull(name) ?? nameless;

/** เหมือน `shownStaffName` แต่คนไม่มีชื่อได้ท้ายรหัส 4 ตัวต่อท้าย ("ผู้ใช้ (ab12)") ให้แยกคนออกจากกันได้ — รูปเดียวกับ `personName` ของบอร์ดงาน */
export const staffLabel = (userId: string, name: string | null | undefined, nameless: string = NAMELESS_STAFF): string => staffNameOrNull(name) ?? `${nameless} (${userId.slice(-4)})`;
