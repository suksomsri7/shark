// ตรรกะของแผ่นเมนูบอร์ด/คอลัมน์ และแผ่นสร้างบอร์ด — ล้วน ไม่แตะ React (ข้อสอบ: apps/mobile/qc/kanban-k5c-logic.mjs)
import type { BoardData, Manage } from "./boardStore";
import type { KbColumn } from "./model";
import type { KbKey } from "./strings";
import type { AccessPreview, Template } from "./wire";

/** TODO(K5c-notes คำขอ 7): เปิดเมื่อ `boards.restore` เปิดในประตูแอปและมีที่ให้กู้บอร์ด — วันนี้เก็บแล้วเอากลับจากที่ไหนไม่ได้เลย จึงไม่แสดงแถว */
export const BOARD_RESTORABLE: boolean = false;

/** มีอะไรให้ทำกับคอลัมน์ไหม */
export const canColumns = (m: Manage): boolean => m.addColumn || m.renameColumn || m.moveColumn || m.doneColumn || m.dropColumn;

export type BoardRow = "list" | "calendar" | "timeline" | "summary" | "star" | "watch" | "columns" | "archived" | "settings" | "archive";
/** แถวของเมนู ⋯ ตามลำดับในแบบ BoardMenu.png · `open` = ทางเข้าปฏิทิน/ไทม์ไลน์ยังไม่ถูกเซิร์ฟเวอร์ปิด (gate.ts) */
export function boardRows({ manage, role, starred, watching }: Pick<BoardData, "manage" | "role" | "starred" | "watching">, open: (row: "calendar" | "timeline") => boolean = () => true): BoardRow[] {
  const on: [BoardRow, boolean][] = [
    ["list", true],
    ["calendar", open("calendar")],
    ["timeline", open("timeline")],
    ["summary", true],
    ["star", starred !== null],
    ["watch", watching !== null], // ขึ้นเมื่อเซิร์ฟเวอร์บอกสถานะปัจจุบันเท่านั้น
    ["columns", canColumns(manage)],
    ["archived", true],
    ["settings", role !== "VIEWER"], // ผู้ดูไม่มีอะไรให้ตั้ง · เปลี่ยนชื่อบอร์ดอยู่ในนี้ (ต้องเป็นผู้ดูแล จึงเข้าได้เสมอ)
    ["archive", manage.archive && BOARD_RESTORABLE],
  ];
  return on.flatMap(([id, show]) => (show ? [id] : []));
}

export type ColumnRow = "rename" | "left" | "right" | "done" | "add" | "archive";
/** แถวของเมนูคอลัมน์ตามลำดับในแบบ ColumnMenu.png · เซิร์ฟเวอร์รับเก็บเฉพาะคอลัมน์ว่างที่ไม่ใช่คอลัมน์สุดท้าย */
export function columnRows({ manage: m, columns }: Pick<BoardData, "manage" | "columns">, index: number): ColumnRow[] {
  const on: [ColumnRow, boolean][] = [
    ["rename", m.renameColumn],
    ["left", m.moveColumn && index > 0],
    ["right", m.moveColumn && index < columns.length - 1],
    ["done", m.doneColumn],
    ["add", m.addColumn],
    ["archive", m.dropColumn && columns.length > 1 && !columns[index]?.cards.length],
  ];
  return on.flatMap(([id, show]) => (show ? [id] : []));
}
/** สลับธงเสร็จแล้วกระทบการ์ดที่อยู่ในคอลัมน์ ⇒ ถามก่อนพร้อมจำนวน (null = ไม่ต้องถาม)
 *  เปิด = การ์ดที่ยังไม่เสร็จนับว่าเสร็จทันที · ปิด = วันที่ทำเสร็จหายถาวร (เปิดกลับได้วันใหม่) */
export function doneAsk(col: KbColumn): { on: boolean; n: number } | null {
  const on = !col.isDoneColumn;
  const n = on ? col.cards.filter((k) => !k.completedAt).length : col.cards.length;
  return n ? { on, n } : null;
}

/** แม่แบบที่ใช้ได้ทุกธุรกิจ (scripts/seed-kanban-templates) */
const GENERAL = "weekly";
/** `picked`: undefined = ยังไม่ได้เลือกเอง · null = บอร์ดเปล่า · `blank` = คนนี้สร้างบอร์ดเปล่าได้
 *  ไม่มีแม่แบบให้เลือก: เจ้าของร้านยังสร้างบอร์ดเปล่าได้ คนอื่นต้องรอแม่แบบ */
export function templatePick(list: Template[] | null | "bad", picked: string | null | undefined, blank: boolean): { all: Template[]; chosen: Template | null; ready: boolean } {
  const all = Array.isArray(list) ? list : [];
  const auto = all.find((x) => x.key === GENERAL) ?? all[0];
  const chosen = picked === null ? null : (all.find((x) => x.id === picked) ?? auto ?? null);
  return { all, chosen, ready: list !== null && (!!chosen || blank) };
}
/** แม่แบบใส่อะไรลงบอร์ดบ้าง — บอกจำนวนงานตัวอย่างตรง ๆ · เซิร์ฟเวอร์ไม่บอกจำนวน = "มีงานตัวอย่าง" */
export function templateWords(x: Template): { note: KbKey; sub: KbKey; vars: { cols: number; n: number } } {
  const vars = { cols: x.columns ?? 0, n: x.cards ?? 0 };
  if (!x.columns || x.cards === undefined) return { note: "templateNoteSome", sub: "templateSubSome", vars };
  return x.cards ? { note: "templateNote", sub: "templateSub", vars } : { note: "templateNoteNone", sub: "templateSubNone", vars };
}

/** จำนวนคนที่กระทบ ต่อท้ายคำถามก่อนเปลี่ยนว่าใครเห็นบอร์ด · null = ไม่รู้จำนวน (คำถามเดิม) */
export function accessWords(p: AccessPreview | null): { key: KbKey; n: number }[] {
  if (!p) return [];
  const out: { key: KbKey; n: number }[] = [];
  if (p.losing) out.push({ key: "accessLose", n: p.losing });
  if (p.losingAssignees) out.push({ key: "accessLoseBusy", n: p.losingAssignees });
  if (p.gaining) out.push({ key: "accessGain", n: p.gaining });
  if (!out.length) out.push({ key: "accessSame", n: 0 });
  if (p.losing && p.mirrorsElsewhere) out.push({ key: "accessMirror", n: p.mirrorsElsewhere });
  return out;
}
