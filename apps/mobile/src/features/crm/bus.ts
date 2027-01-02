// จอดีล · ดีลรายตัว · วันนี้ · ลูกค้า เก็บสถานะคนละชุด — ฝั่งไหนบันทึกสำเร็จ บอกฝั่งอื่นเท่าที่เกี่ยว · และข้อความข้ามจอ (ล้วน ไม่แตะ React)
//   deals = ย้ายขั้นจากจอดีล · deal = แก้จากดีลรายตัว · today = ติ๊กงานจากจอวันนี้ · tasks = เพิ่มงาน/บันทึกสาย · contact = สถานะ/ผู้ดูแล/ชื่อลูกค้าเปลี่ยน · people = เพิ่มลูกค้า/บริษัทใหม่
type Source = "deals" | "deal" | "today" | "tasks" | "contact" | "people";
const subs = new Set<{ from: Source; shop: string; fn: () => void }>();

/** ฟังการบันทึกที่มาจาก `from` ของร้านนี้ · คืนตัวเลิกฟัง */
export function onChanged(from: Source | readonly Source[], shop: string, fn: () => void): () => void {
  const mine = (typeof from === "string" ? [from] : from).map((x) => ({ from: x, shop, fn }));
  mine.forEach((s) => subs.add(s));
  return () => mine.forEach((s) => subs.delete(s));
}
export function emitChanged(from: Source, shop: string): void {
  for (const s of [...subs]) if (s.from === from && s.shop === shop) s.fn();
}

/** ลูกค้า/บริษัทหนึ่งใบมีค่าใหม่ (null = มองไม่เห็นแล้ว) — รายการเปลี่ยนเฉพาะแถวนั้น ไม่ต้องถามเซิร์ฟเวอร์ใหม่ */
export type RowNews = { kind: "people" | "firms"; id: string; row: object | null };
const rowSubs = new Set<{ shop: string; fn: (n: RowNews) => void }>();
export function onRow(shop: string, fn: (n: RowNews) => void): () => void {
  const s = { shop, fn };
  rowSubs.add(s);
  return () => void rowSubs.delete(s);
}
export function emitRow(shop: string, n: RowNews): void {
  for (const s of [...rowSubs]) if (s.shop === shop) s.fn(n);
}

/** ข้อความที่จอเดิมไม่อยู่แสดงแล้ว (เปิดดีลใหม่สำเร็จ · คำสั่งล้มหลังปิดจอ/ปิดแผ่น) — จอที่ได้โฟกัสเป็นคนแสดง · owner = คน+ร้าน
 *  `leaving` = จอ/แผงรายตัวที่ส่งข้อความนี้กำลังปิดตัวเอง ⇒ จอรายตัวไม่รับ (แสดงแล้วหายไปพร้อมจอ) รอจอถัดไป */
export type Say = { owner: string; text: string; bad: boolean; leaving?: true };
type Waiting = Say & { at: number };
let waiting: Waiting[] = [];
/** ค้างนานกว่านี้ = ข่าวเก่า ไม่แสดงแล้ว (ออกจาก CRM ไปนาน) */
const SAY_KEEP_MS = 10 * 60_000;
/** `top` = จอที่ทับจออื่นอยู่ในหน้าเดียวกัน (รายการรอลบ) ได้ยินก่อน */
const ears = new Set<{ owner: string; fn: (s: Say) => void; single: boolean; top: boolean }>();
export function say(s: Say, now = Date.now()): void {
  const can = [...ears].filter((e) => e.owner === s.owner && !(s.leaving && e.single));
  const ear = can.find((e) => e.top) ?? can[0];
  if (ear) return ear.fn(s);
  // แถบเดียว ⇒ เก็บข้อความล่าสุดของคนนั้น · ข้อความ "สำเร็จ" ไม่ทับข้อความ "ล้ม" ที่ยังไม่มีใครเห็น
  const had = waiting.find((x) => x.owner === s.owner && now - x.at < SAY_KEEP_MS);
  if (had?.bad && !s.bad) return;
  waiting = [...waiting.filter((x) => x.owner !== s.owner), { ...s, at: now }];
}
/** `single` = จอรายตัวเต็มจอ (ปิดตัวเองได้เมื่อของหาย) */
export function onSay(owner: string, fn: (s: Say) => void, single = false, now = Date.now(), top = false): () => void {
  const e = { owner, fn, single, top };
  ears.add(e);
  const mine = waiting.find((x) => x.owner === owner);
  waiting = waiting.filter((x) => x !== mine);
  if (mine && now - mine.at < SAY_KEEP_MS) {
    const { at: _at, ...s } = mine;
    fn(s);
  }
  return () => void ears.delete(e);
}
