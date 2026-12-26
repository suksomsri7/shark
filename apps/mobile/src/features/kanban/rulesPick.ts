// เลือกบอร์ดของจอกฎอัตโนมัติ + ผลของการลบกฎ — ล้วน ไม่แตะ React (ข้อสอบ: apps/mobile/qc/kanban-k7b-logic.mjs)
import type { Block } from "./gate";

export type PickBoard = { id: string; name: string };
/** `note` = ข้อความแทนจอกฎ: denied = ไม่มีสิทธิ์ · missing = เซิร์ฟเวอร์รุ่นนี้ไม่มีคำสั่ง · none = ร้านนี้ยังไม่มีบอร์ด · null = แสดงกฎของ `current` ได้ (หรือยังโหลดรายชื่อบอร์ดอยู่) */
export type RulesPick = { open: PickBoard[]; current: string | null; note: "denied" | "missing" | "none" | null; /** โหมด pick แต่ทุกบอร์ดถูกปฏิเสธแล้ว ⇒ ปิดแถวเมนูด้วย */ allShut: boolean };

/** `first` = พารามิเตอร์ boardId ของจอ ("pick" = เลือกบอร์ดแรกที่เปิดกฎได้) · `why(what)` = เหตุที่ gate.ts ปิดไว้ (null = ยังเปิด) */
export function rulesPick({ boards, first, picked, why }: { boards: readonly PickBoard[] | null; first: string; picked: string | null; why: (what: string) => Block | null }): RulesPick {
  const open = (boards ?? []).filter((b) => !why(`rules:${b.id}`));
  const explicit = first === "pick" ? null : first;
  const current = picked ?? explicit ?? open[0]?.id ?? null;
  const star = why("rules:*");
  const live = !!current && !why(`rules:${current}`);
  const allShut = first === "pick" && !!boards?.length && !open.length && !star;
  if (live) return { open, current, note: null, allShut: false };
  // ไม่ใช่เพราะบอร์ดหมด: ปิดทั้งร้าน = บอกเหตุตามจริง (ไม่มีคำสั่ง / ขาดสิทธิ์) · บอร์ดทุกใบถูกปฏิเสธ = ไม่มีสิทธิ์ ไม่ใช่ "ไม่มีบอร์ด"
  const note = star ? (star === "missing" ? "missing" : "denied") : current ? "denied" : boards === null ? null : boards.length ? "denied" : "none";
  return { open, current: null, note, allShut };
}

/** ลบกฎเสร็จแล้ว (e = null สำเร็จ · ไม่งั้นข้อผิดพลาด) · `shown` = รหัสกฎที่แผ่นเปิดอยู่ตอนนี้ (null = ปิดแล้ว) ⇒ บอกว่าจะ: ปิดแผ่นไหม · แจ้งผลล้มที่แผ่นหรือที่แถบ */
export type DropEnd = { close: boolean; fail: null | "sheet" | "bar" };
export function dropEnd(e: unknown | null, id: string, shown: string | null): DropEnd {
  const here = shown === id;
  return e === null ? { close: here, fail: null } : { close: false, fail: here ? "sheet" : "bar" };
}
