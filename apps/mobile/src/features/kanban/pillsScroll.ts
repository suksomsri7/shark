// แถบป้ายเลื่อนข้าง (Pills) — ล้วน ไม่แตะ React (ข้อสอบ: apps/mobile/qc/kanban-k7b-logic.mjs · น7)
/** เลื่อนไปที่ไหน (null = ไม่ต้องเลื่อน) — เลื่อนเฉพาะเมื่อป้ายที่เลือกไม่อยู่ในจอเต็มใบ · ป้ายที่ซ้ายสุด/อยู่ในจออยู่แล้ว = ไม่ขยับ (ป้ายอื่นไม่ถูกตัดครึ่ง) */
export function pillScrollTo({ x, w, view, offset }: { x: number; w: number; view: number; offset: number }): number | null {
  if (view <= 0) return null; // ยังไม่รู้ความกว้างของจอ
  if (x >= offset && x + w <= offset + view) return null;
  return Math.max(0, x - 20);
}
