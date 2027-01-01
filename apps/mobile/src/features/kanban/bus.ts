// จอบอร์ดกับจอการ์ดเก็บสถานะคนละชุด — ฝั่งไหนบันทึกที่เซิร์ฟเวอร์สำเร็จ บอกอีกฝั่งให้โหลดใหม่ (ล้วน ไม่แตะ React)
/** shelf = เก็บ/กู้ทั้งบอร์ด (K7e): หน้าแรก ภาพรวม ปฏิทินรวม รายงาน จอของบอร์ดนั้น ต้องไม่มีของค้าง */
type Source = "board" | "card" | "home" | "shelf";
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

/** ข้อความที่ยังไม่ได้บันทึกของการ์ด (`notes` = ตัวเก็บของการ์ดใบนั้น) เปลี่ยน ⇒ ทุกจอที่เปิดใบนี้วาดใหม่ (จอที่เริ่มบันทึกอาจปิดไปแล้ว) */
const noted = new Set<{ notes: object; fn: () => void }>();
export function onNoted(notes: object, fn: () => void): () => void {
  const s = { notes, fn };
  noted.add(s);
  return () => void noted.delete(s);
}
export function emitNoted(notes: object): void {
  for (const s of [...noted]) if (s.notes === notes) s.fn();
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
/** ตั้งวันของการ์ดใบนี้สำเร็จแล้ว (จอไหนก็ได้) ⇒ ข้อความ "ยังไม่ได้เปลี่ยนวัน" ของใบนั้นไม่จริงแล้ว */
const dated = new Set<(cardId: string) => void>();
export function onDated(fn: (cardId: string) => void): () => void {
  dated.add(fn);
  return () => void dated.delete(fn);
}
export function emitDated(cardId: string): void {
  waiting = waiting.filter((x) => x.dates === undefined || !x.cardId.endsWith(`:${cardId}`));
  for (const fn of [...dated]) fn(cardId);
}
export function onLate(owner: string, cardId: string | null, fn: (l: Late[]) => void): () => void {
  const e: Ear = { owner, cardId, fn };
  ears.add(e);
  hand();
  return () => void ears.delete(e);
}
