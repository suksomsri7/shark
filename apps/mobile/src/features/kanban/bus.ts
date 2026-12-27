// จอบอร์ดกับจอการ์ดเก็บสถานะคนละชุด — ฝั่งไหนบันทึกที่เซิร์ฟเวอร์สำเร็จ บอกอีกฝั่งให้โหลดใหม่ (ล้วน ไม่แตะ React)
type Source = "board" | "card" | "home";
const subs = new Set<{ from: Source; boardId: string | null; fn: () => void; me?: object }>();

/** ฟังการบันทึกที่มาจาก `from` ของบอร์ดนี้ (null = ทุกบอร์ด · หน้าแรก) · คืนตัวเลิกฟัง · `me` = ไม่ฟังเสียงของตัวเอง (จอบอร์ดกับจอรายการของบอร์ดเดียวกันประกาศชนิดเดียวกัน) */
export function onChanged(from: Source, boardId: string | null, fn: () => void, me?: object): () => void {
  const s = { from, boardId, fn, me };
  subs.add(s);
  return () => void subs.delete(s);
}

export function emitChanged(from: Source, boardId: string, by?: object): void {
  for (const s of [...subs]) if (s.from === from && !(by && s.me === by) && (s.boardId === null || s.boardId === boardId)) s.fn();
}

/** กู้คืนจากคลังแล้ว: จอบอร์ดข้างหลังฟัง "card" · แผงการ์ดที่เปิดอยู่ข้าง ๆ (แท็บเล็ต) ฟัง "board" */
export function emitRestored(boardId: string): void {
  emitChanged("card", boardId);
  emitChanged("board", boardId);
}

/** การ์ดที่ปิดจอไปแล้วคำสั่งเพิ่งล้ม · owner = คน+ร้าน */
export type Late = { owner: string; cardId: string; title: string; /** ข้อความเต็ม (งานหลายใบของบอร์ด) */ text?: string; /** ตั้งวันไม่สำเร็จ: เหตุสั้น ("" = ไม่มี) — หลายใบรวมเป็นข้อความเดียวที่บอกครบทุกใบ */ dates?: string };
type Ear = { owner: string; cardId: string | null; fn: (l: Late[]) => void };
let waiting: Late[] = [];
const ears = new Set<Ear>();
/** จอของการ์ดใบนั้นได้ก่อน · ไม่มีใครฟังอยู่ = เก็บไว้จนมีจอมาฟัง */
function hand(): void {
  for (const e of [...ears].sort((a, b) => Number(!a.cardId) - Number(!b.cardId))) {
    const mine = waiting.filter((x) => x.owner === e.owner && (!e.cardId || x.cardId === e.cardId));
    if (!mine.length) continue;
    waiting = waiting.filter((x) => !mine.includes(x));
    e.fn(mine);
  }
}
export function emitLate(x: Late): void {
  waiting = [...waiting.filter((w) => w.owner !== x.owner || w.cardId !== x.cardId), x];
  hand();
}
export function onLate(owner: string, cardId: string | null, fn: (l: Late[]) => void): () => void {
  const e: Ear = { owner, cardId, fn };
  ears.add(e);
  hand();
  return () => void ears.delete(e);
}
