// จอบอร์ดกับจอการ์ดเก็บสถานะคนละชุด — ฝั่งไหนบันทึกที่เซิร์ฟเวอร์สำเร็จ บอกอีกฝั่งให้โหลดใหม่ (ล้วน ไม่แตะ React)
type Source = "board" | "card" | "home";
const subs = new Set<{ from: Source; boardId: string | null; fn: () => void }>();

/** ฟังการบันทึกที่มาจาก `from` ของบอร์ดนี้ (null = ทุกบอร์ด · หน้าแรก) · คืนตัวเลิกฟัง */
export function onChanged(from: Source, boardId: string | null, fn: () => void): () => void {
  const s = { from, boardId, fn };
  subs.add(s);
  return () => void subs.delete(s);
}

export function emitChanged(from: Source, boardId: string): void {
  for (const s of [...subs]) if (s.from === from && (s.boardId === null || s.boardId === boardId)) s.fn();
}
