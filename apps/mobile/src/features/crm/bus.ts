// จอดีลกับดีลรายตัวเก็บสถานะคนละชุด — ฝั่งไหนบันทึกสำเร็จ บอกอีกฝั่งให้โหลดใหม่ · และข้อความข้ามจอ (ล้วน ไม่แตะ React)
type Source = "deals" | "deal" | "today" | "contact" | "people";
const subs = new Set<{ from: Source; shop: string; fn: () => void }>();

/** ฟังการบันทึกที่มาจาก `from` ของร้านนี้ · คืนตัวเลิกฟัง */
export function onChanged(from: Source, shop: string, fn: () => void): () => void {
  const s = { from, shop, fn };
  subs.add(s);
  return () => void subs.delete(s);
}
export function emitChanged(from: Source, shop: string): void {
  for (const s of [...subs]) if (s.from === from && s.shop === shop) s.fn();
}

/** ข้อความที่จอเดิมไม่อยู่แสดงแล้ว (เปิดดีลใหม่สำเร็จ · คำสั่งล้มหลังปิดจอ) — จอที่ได้โฟกัสเป็นคนแสดง · owner = คน+ร้าน */
export type Say = { owner: string; text: string; bad: boolean };
let waiting: Say[] = [];
const ears = new Set<{ owner: string; fn: (s: Say) => void }>();
export function say(s: Say): void {
  const ear = [...ears].find((e) => e.owner === s.owner);
  if (ear) ear.fn(s);
  else waiting = [...waiting.filter((x) => x.owner !== s.owner), s]; // แถบเดียว ⇒ เก็บข้อความล่าสุดของคนนั้น
}
export function onSay(owner: string, fn: (s: Say) => void): () => void {
  const e = { owner, fn };
  ears.add(e);
  const mine = waiting.find((x) => x.owner === owner);
  waiting = waiting.filter((x) => x !== mine);
  if (mine) fn(mine);
  return () => void ears.delete(e);
}
