// ตำแหน่ง/เงื่อนไขของแผงการ์ดเลื่อนข้าง (แท็บเล็ต) + ปุ่มกลม + — ฟังก์ชันล้วน ไม่ import อะไร (ข้อสอบ: qc/kanban-tabfix-logic.mjs)
//   ระยะทุกค่านับในพื้นที่เนื้อหา = ขวาของรางไอคอน

/** แผงกว้างครึ่งจอ แต่อ่านสบาย (≥ 400) และไม่กว้างเกิน */
export const PANEL_MIN = 400;
export const PANEL_MAX = 600;
/** ข้างซ้ายต้องเหลือให้เห็นคอลัมน์เต็มหนึ่งคอลัมน์ (20 + 262 + 12) */
export const LIST_MIN = 294;
/** หน้าแรกแบบรายการ: กว้างกว่านี้อ่านยาก */
export const LIST_MAX = 720;

export function panelWidth(area: number): number {
  return Math.min(Math.max(PANEL_MIN, Math.min(PANEL_MAX, Math.round(area / 2))), Math.max(0, area - LIST_MIN));
}

/** คอลัมน์รายการของหน้าแรก: กลางที่ว่างที่เหลือจากแผง */
export function listBox(area: number, cover: number): { left: number; width: number } {
  const free = Math.max(0, area - cover);
  const width = Math.min(LIST_MAX, free);
  return { left: Math.round((free - width) / 2), width };
}

/** ระยะเลื่อนแนวนอนของบอร์ดที่ทำให้คอลัมน์ [left, left+width] ไม่ถูกแผงบัง · เห็นครบอยู่แล้ว = ไม่ขยับ · เลื่อนน้อยที่สุด */
export function revealX(x: number, left: number, width: number, gap: number, view: number): number {
  const need = left + width + gap - view;
  if (left - gap < x) return Math.max(0, left - gap);
  return need > x ? Math.max(0, Math.min(need, left - gap)) : x;
}

/** ปุ่ม + แสดงเมื่อไหร่ · แผ่นล่างบนแท็บเล็ตไม่เต็มจอ ปุ่มจะโผล่ข้าง ๆ ใต้ม่าน ⇒ ซ่อนระหว่างแผ่นเปิด */
export function fabShown(s: { canAdd: boolean; panelOpen: boolean; dragging?: boolean; wide: boolean; sheetOpen: boolean }): boolean {
  return s.canAdd && !s.panelOpen && !s.dragging && !(s.wide && s.sheetOpen);
}

export type Slide<T> = { item: T | null; /** กำลังเลื่อนออก — เนื้อหายังอยู่จนพ้นจอ */ closing: boolean };
export const slideOpen = <T>(item: T): Slide<T> => ({ item, closing: false });
/** จอแคบไม่มีแผง ⇒ ปิดทันที */
export const slideClose = <T>(s: Slide<T>, wide: boolean): Slide<T> => (wide && s.item ? { ...s, closing: true } : { item: null, closing: false });
/** เลื่อนออกจบแล้ว · เปิดใบใหม่ระหว่างทาง = ไม่ใช่การปิดอีกต่อไป */
export const slideDone = <T>(s: Slide<T>): Slide<T> => (s.closing ? { item: null, closing: false } : s);
