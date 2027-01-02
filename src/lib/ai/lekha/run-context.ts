// run-context.ts — "ตอนนี้กำลังทำงานแถวไหนของ Lekha AI" (ใบ W03a) · ส่งผ่าน AsyncLocalStorage แบบเดียวกับ ../tool-call-key.ts
//
//   เครื่องยนต์คำสั่ง (W07) ครอบการรันเครื่องมือด้วย `withLekhaTask` ⇒ ผู้สร้างข้อเสนอรู้ว่าใบนี้เป็นของงานไหนโดยไม่ต้องร้อยผ่านเครื่องมือทุกตัว
//   🔴 ค่ามาจากแถวงานที่เซิร์ฟเวอร์เปิดเอง (`startTask`) เท่านั้น ห้ามรับจากแอป · เป็นแค่ตัวชี้ — ตัวตัดสินคือแถวงานในฐาน (lekha-proposal.ts)
import { AsyncLocalStorage } from "node:async_hooks";

export type LekhaTaskRef = Readonly<{ tenantId: string; userId: string; taskId: string }>;
const store = new AsyncLocalStorage<LekhaTaskRef>();

/** รัน `fn` ในบริบทของงานนี้ */
export function withLekhaTask<T>(task: LekhaTaskRef, fn: () => Promise<T>): Promise<T> {
  return store.run(Object.freeze({ tenantId: task.tenantId, userId: task.userId, taskId: task.taskId }), fn);
}

/** งานที่กำลังทำ (นอก `withLekhaTask` = null) */
export function currentLekhaTask(): LekhaTaskRef | null {
  return store.getStore() ?? null;
}
