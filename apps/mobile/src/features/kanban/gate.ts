// ทางเข้าที่ประตูแอปปิดให้คนนี้ (K7b: กฎอัตโนมัติ · รายงาน) — จำไว้จนปิดแอป · ล้วน ไม่แตะ React (ข้อสอบ: apps/mobile/qc/kanban-k7b-logic.mjs)
//   🔴 แอปรู้ไม่ได้ล่วงหน้าว่าคนนี้มีสิทธิ์ "ตั้งกฎ" / "ดูรายงาน" (ช่อง viewerCan ของ boards.get ไม่มีสองข้อนี้) ⇒ แสดงทางเข้าตามบทบาทที่รู้
//   แล้วซ่อนเมื่อเซิร์ฟเวอร์ปฏิเสธ (403) หรือไม่รู้จักคำสั่ง (รุ่นเซิร์ฟเวอร์ก่อน) · ออกจากจอแล้วเข้าใหม่ ทางเข้าไม่กลับมา
import { isUnknownOp, statusOf } from "./net";

/** `denied` = 403 เฉพาะเรื่องนี้ (เช่น ไม่ใช่ผู้ดูแลบอร์ดนี้) · `scope` = 403 `scope_missing` ของประตูแอป = ขาดสิทธิ์ระดับร้านของคำสั่ง ทุกบอร์ดเหมือนกันหมด · `missing` = เซิร์ฟเวอร์รุ่นนี้ไม่มีคำสั่ง */
export type Block = "denied" | "scope" | "missing";
const codeOf = (e: unknown): string => String((e as { code?: unknown } | null)?.code ?? "");
/** 403 = คนนี้ไม่มีสิทธิ์ · ไม่รู้จักคำสั่ง = เซิร์ฟเวอร์รุ่นนี้ไม่มี · อย่างอื่น (เน็ต · 5xx) = ไม่ใช่การปิด ลองใหม่ได้ */
export function blockOf(e: unknown): Block | null {
  if (isUnknownOp(e)) return "missing";
  if (statusOf(e) !== 403) return null;
  return codeOf(e) === "scope_missing" ? "scope" : "denied";
}

const shut = new Map<string, Block>();
/** `owner` = ผู้ใช้:ร้าน · `what` = "reports" · "shelf:<ระบบ>" (บอร์ดในคลัง) หรือ "rules:<boardId>" · "rules:*" = ทุกบอร์ด */
const keyOf = (owner: string, what: string) => `${owner}|${what}`;
export const shutEntry = (owner: string, what: string, why: Block = "denied"): void => void shut.set(keyOf(owner, what), why);
/** ทางเข้าที่ปิดได้ทั้งรายบอร์ด (`<เรื่อง>:<boardId>`) และทุกบอร์ดของร้าน (`<เรื่อง>:*`) */
const FAMILIES = ["rules", "calendar", "timeline", "calendarAll", "shelf"];
const allOf = (what: string): string | null => {
  const f = what.slice(0, what.indexOf(":"));
  return FAMILIES.includes(f) ? `${f}:*` : null;
};
/** เหตุที่ปิด (null = ยังเปิด) · "rules:*" ที่ปิดไว้ครอบทุกบอร์ด */
export const shutWhy = (owner: string, what: string): Block | null => shut.get(keyOf(owner, what)) ?? shut.get(keyOf(owner, allOf(what) ?? what)) ?? null;
export const isShut = (owner: string, what: string): boolean => shutWhy(owner, what) !== null;
/** ปิดทางเข้าตามเหตุ: ไม่มีคำสั่ง หรือขาดสิทธิ์ระดับร้าน = ทุกบอร์ดของร้านนี้ (ลองอีกบอร์ดก็ได้ผลเดิม) · ไม่ใช่ผู้ดูแลบอร์ด = เฉพาะที่ถูกปฏิเสธ */
export function shutBy(owner: string, what: string, why: Block): void {
  shutEntry(owner, (why !== "denied" && allOf(what)) || what, why);
}
/** แถวเมนู "กฎอัตโนมัติ" ของระบบ (ต่อระบบ) — แยกจากแถวกฎในตั้งค่าบอร์ด `rules:<boardId>` (ต่อบอร์ด) · ปิดเมื่อไม่มีบอร์ดใดของระบบนี้ที่คนนี้เปิดกฎได้ */
export const rulesMenuKey = (sys: string): string => `rulesMenu:${sys}`;
export const closeRulesMenu = (owner: string, sys: string, why: Block = "denied"): void => shutEntry(owner, rulesMenuKey(sys), why);
/** ซ่อนแถวเมนูกฎ? — ปิดเฉพาะระบบนี้ หรือทั้งร้าน (ไม่มีคำสั่ง/ขาดสิทธิ์ระดับร้าน = `rules:*`) */
export const rulesMenuShut = (owner: string, sys: string): boolean => isShut(owner, rulesMenuKey(sys)) || isShut(owner, "rules:*");
/** ข้อสอบเท่านั้น */
export const resetGate = (): void => shut.clear();
