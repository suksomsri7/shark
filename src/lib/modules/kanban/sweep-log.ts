// sweep-log.ts — บรรทัดสรุปหนึ่งบรรทัดต่อรอบของตัวกวาดบอร์ดงาน (K3y) ไว้อ่านจาก log ของ Vercel
//
// 🔴 มีแต่ตัวเลข: ห้ามใส่ชื่อหรือรหัสของร้าน บอร์ด การ์ด กฎ หรือคน (รายละเอียดที่มีรหัสอยู่ใน `OpsEvent`) · ไม่มีงาน = ยังพิมพ์ เพื่อรู้ว่ารอบทำงาน
// ความหมายต่อตัว: `done`/`skipped`/`failed`/`left` = การ์ด (งานประจำ · ใกล้ถึงกำหนด · เลยกำหนด · ใบมอบหมายตอนเช้า) หรือครั้งที่กฎทำงาน (กฎสองชนิด · ใบของกฎตอนเช้า)
//   `left` = ที่รู้ว่ายังไม่ได้ทำ (กฎสองชนิดนับเป็นจำนวนกฎ) · `leftShops` = ร้านที่ยังไม่จบ รวมร้านที่ยังไม่ได้เปิดดูซึ่งไม่รู้จำนวน · `shops` = ร้านที่มีงานในรอบนี้

export type SweepName = "recurring" | "due-soon" | "overdue" | "morning-assigned" | "scheduled-rules" | "due-date-rules" | "morning-rules";
export type SweepTally = { done: number; skipped: number; failed: number; left: number; leftShops: number; shops: Set<string> };

/** ทำรอบกวาดแล้วพิมพ์สรุป — คืน/โยนตามที่ `run` ทำ ไม่เปลี่ยนอะไร */
export async function withSweepLine<T>(name: SweepName, run: (tally: SweepTally) => Promise<T>): Promise<T> {
  const t: SweepTally = { done: 0, skipped: 0, failed: 0, left: 0, leftShops: 0, shops: new Set() };
  const startedAt = Date.now();
  let crashed = " crashed=1";
  try {
    const out = await run(t);
    crashed = "";
    return out;
  } finally {
    console.log(`[kanban-sweep] ${name} done=${t.done} skipped=${t.skipped} failed=${t.failed} left=${t.left} leftShops=${t.leftShops} shops=${t.shops.size} ms=${Date.now() - startedAt}${crashed}`);
  }
}
