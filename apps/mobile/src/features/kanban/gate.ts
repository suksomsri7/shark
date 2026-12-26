// ทางเข้าที่ประตูแอปปิดให้คนนี้ (K7b: กฎอัตโนมัติ · รายงาน) — จำไว้จนปิดแอป · ล้วน ไม่แตะ React (ข้อสอบ: apps/mobile/qc/kanban-k7b-logic.mjs)
//   🔴 แอปรู้ไม่ได้ล่วงหน้าว่าคนนี้มีสิทธิ์ "ตั้งกฎ" / "ดูรายงาน" (ช่อง viewerCan ของ boards.get ไม่มีสองข้อนี้) ⇒ แสดงทางเข้าตามบทบาทที่รู้
//   แล้วซ่อนเมื่อเซิร์ฟเวอร์ปฏิเสธ (403) หรือไม่รู้จักคำสั่ง (รุ่นเซิร์ฟเวอร์ก่อน) · ออกจากจอแล้วเข้าใหม่ ทางเข้าไม่กลับมา
import { isUnknownOp, statusOf } from "./net";

export type Block = "denied" | "missing";
/** 403 = คนนี้ไม่มีสิทธิ์ · ไม่รู้จักคำสั่ง = เซิร์ฟเวอร์รุ่นนี้ไม่มี · อย่างอื่น (เน็ต · 5xx) = ไม่ใช่การปิด ลองใหม่ได้ */
export function blockOf(e: unknown): Block | null {
  if (isUnknownOp(e)) return "missing";
  return statusOf(e) === 403 ? "denied" : null;
}

const shut = new Set<string>();
/** `owner` = ผู้ใช้:ร้าน · `what` = "reports" หรือ "rules:<boardId>" · "rules:*" = ทุกบอร์ด */
const keyOf = (owner: string, what: string) => `${owner}|${what}`;
export const shutEntry = (owner: string, what: string): void => void shut.add(keyOf(owner, what));
export const isShut = (owner: string, what: string): boolean => shut.has(keyOf(owner, what)) || (what.startsWith("rules:") && shut.has(keyOf(owner, "rules:*")));
/** ปิดทางเข้าตามเหตุ: เซิร์ฟเวอร์ไม่มีคำสั่ง = ทุกบอร์ดของร้านนี้ · ไม่มีสิทธิ์ = เฉพาะที่ถูกปฏิเสธ */
export function shutBy(owner: string, what: string, why: Block): void {
  shutEntry(owner, why === "missing" && what.startsWith("rules:") ? "rules:*" : what);
}
/** ข้อสอบเท่านั้น */
export const resetGate = (): void => shut.clear();
