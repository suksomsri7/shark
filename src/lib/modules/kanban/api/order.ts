// api/order.ts — ตรวจ "รายการ id ที่ส่งมาเรียงใหม่" ก่อนเข้า service (K2a)
//
// service เดิม (`reorderFields`/`reorderCardTemplates`) ข้าม id แปลกปลอมและเติมตัวที่ขาดให้เงียบ ๆ — พอสำหรับปุ่ม ↑↓ บนเว็บ
// ที่ส่งครบเสมอ แต่ผู้เชื่อมต่อจะนึกว่าลำดับเป็นตามที่สั่ง ⇒ ที่ชั้น REST ไม่ครบ/ซ้ำ/มีของที่อื่นปน = 422 ทั้งคำสั่ง
import { ApiError } from "@/lib/api/respond";

function orderError(path: string, th: string, en: string): ApiError {
  return new ApiError(422, "validation", th, en, undefined, [{ path, message: th }]);
}

export function assertNoDuplicates(path: string, sent: readonly string[]): void {
  if (new Set(sent).size !== sent.length) throw orderError(path, "มีรายการซ้ำในลำดับที่ส่งมา", "The list contains the same id more than once.");
}

/** ต้องเป็นชุดเดียวกับที่มีอยู่จริงบนบอร์ดพอดี (ครบ · ไม่เกิน · ไม่ซ้ำ) */
export function assertCompleteOrder(path: string, existing: readonly string[], sent: readonly string[]): void {
  assertNoDuplicates(path, sent);
  const have = new Set(existing);
  if (sent.length !== have.size || sent.some((id) => !have.has(id))) {
    throw orderError(path, "ต้องส่งรายการให้ครบทุกตัวของบอร์ดนี้ และเฉพาะของบอร์ดนี้", "Send every id of this board exactly once, and nothing else.");
  }
}
