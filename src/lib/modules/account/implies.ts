// implies.ts — ตาราง "สิทธิ์ที่กว้างกว่า → สิทธิ์ที่แคบกว่าที่ได้ตามมาเอง" ของโมดูลบัญชี (ไฟล์บริสุทธิ์ ไม่แตะฐาน — ตารางสิทธิ์ฝั่งหน้าจอ import ได้)
// ความเป็นมา/กติกาอยู่ที่หัวตาราง `IMPLIES` ใน access.ts (ย้ายมาที่นี่ตอน audit 1214 A2 เพื่อให้ permissions-matrix อ่านตารางเดียวกันได้)
//   กติกา: ทิศ **กว้าง → แคบ** เท่านั้น · ไม่ไล่ต่อเป็นทอด (1 ชั้น)

export const IMPLIES: Readonly<Record<string, readonly string[]>> = {
  "account.doc.create": ["account.doc.view"],
  "account.doc.issue": ["account.doc.view"],
  "account.doc.approve": ["account.doc.view"],
  // WO 5.3: `account.reconcile` เป็น action ใหม่ที่เพิ่งมีหน้าใช้จริง — คนที่เจ้าของติ๊ก
  // `account.finance.manage` ไว้แล้ว (ผู้ดูแลบัญชีธนาคาร) ต้องกระทบยอดได้ทันทีโดยไม่ต้องไล่ติ๊กใหม่
  "account.finance.manage": ["account.reconcile"],
  // audit 1214 รอบ 2 (A) ▸ ฝั่งรายจ่ายแยกคีย์ — กติกาเดียวกับฝั่งรายรับ: สร้าง/ออก/อนุมัติได้ ⇒ ดูได้ ◂
  "account.expense.create": ["account.expense.view"],
  "account.expense.issue": ["account.expense.view"],
  "account.expense.approve": ["account.expense.view"],
  // audit 1214 A2 (H-09b) ▸ ผู้ติดต่อ/สินค้า: จัดการ (หรือรวมผู้ติดต่อ) ได้ ⇒ ดูได้ — ผู้ถือคีย์ manage เดิมไม่เสียการเปิดหน้า/อ่าน REST ◂
  "account.contact.manage": ["account.contact.view"],
  "account.contact.merge": ["account.contact.view"],
  "account.product.manage": ["account.product.view"],
};

/** มีคีย์นี้ (ตรงตัว หรือผ่านคีย์ที่กว้างกว่าใน IMPLIES) — จากชุดคีย์ที่ถืออยู่ (has = ถือคีย์ตรงตัวไหม) */
export function holdsWithImplies(has: (key: string) => boolean, key: string): boolean {
  if (has(key)) return true;
  for (const [broad, narrow] of Object.entries(IMPLIES)) if (narrow.includes(key) && has(broad)) return true;
  return false;
}
