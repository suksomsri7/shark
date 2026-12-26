// ตำแหน่งบนกระดานดีล: ค่าคงที่ + worklet ล้วน (ไม่ import อะไร ⇒ ข้อสอบหน่วยรันบน node ได้) · ค่าท่าลากชุดเดียวกับ features/kanban/geometry.ts
//   พิกัด "กรอบรายการ" = มุมซ้ายบนของพื้นที่การ์ด (ใต้แถบชื่อขั้นและแถวตัวกรอง) ⇒ แถบชื่อขั้นอยู่ที่ y ติดลบ

export const PAGE_PAD = 20;
export const CARD_GAP = 10;
/** ชิปขั้นสูง 39 ตามแบบ + เผื่อแตะบน/ล่าง = เป้าแตะ 45 (โทรศัพท์) */
export const TAB_HIT = 3;
/** แท็บเล็ต (kb.css .kcol): กว้าง 262 · ขอบใน 10 · ห่างกัน 12 */
export const COL_W = 262;
export const COL_PAD = 10;
export const COL_STRIDE = COL_W + 12;
export const COL_TOP = 12;
export const COL_HEAD = 39;
export const COL_BOTTOM = 16;

export const HOLD_MS = 300;
/** ขยับน้อยกว่านี้แล้วปล่อย = ไม่ได้ลาก */
export const TAP_SLOP = 10;
export const MOVE_MS = 160;

/** ตำแหน่งการ์ดที่วาดอยู่ของขั้นหนึ่ง (พิกัดในเนื้อหาที่เลื่อนได้) */
export type ColGeo = { ids: string[]; tops: number[]; hs: number[]; end: number; pad: number };
/** 🔴 เก็บตาม **id** ขั้น ไม่ใช่ลำดับ — ขั้นถูกแทรก/สลับจากเว็บแล้ว ScrollView ตาม id ไป ค่าต้องตามไปด้วย */
export type Geo = Record<string, ColGeo>;
export type Scrolls = Record<string, number>;
/** ชิปชื่อขั้นในแถบบน (พิกัดในเนื้อหาของแถบ) ตามลำดับขั้น */
export type Tab = { x: number; w: number };

/** ขอบซ้ายของการ์ดในขั้น c (โทรศัพท์ = หน้าที่นิ่งแล้ว) */
export function cardX(c: number, wide: boolean, hx: number): number {
  "worklet";
  return wide ? PAGE_PAD + c * COL_STRIDE + COL_PAD - hx : PAGE_PAD;
}
export function listTop(wide: boolean): number {
  "worklet";
  return wide ? COL_TOP + COL_HEAD : 0;
}
export function listH(wide: boolean, h: number): number {
  "worklet";
  return wide ? h - COL_TOP - COL_HEAD - COL_BOTTOM : h;
}

/** การ์ดใต้นิ้ว · ไม่โดนการ์ด หรือขั้นนั้นปิดแล้ว (ชนะ/แพ้ ลากออกไม่ได้) = null */
export function hitCard(x: number, y: number, wide: boolean, w: number, hx: number, ids: readonly string[], closed: readonly boolean[], geo: Geo, scrolls: Scrolls): { c: number; i: number } | null {
  "worklet";
  const c = wide ? Math.floor((x + hx - PAGE_PAD) / COL_STRIDE) : Math.round(hx / Math.max(1, w));
  if (c < 0 || c >= ids.length || closed[c]) return null;
  const id = ids[c]!;
  const g = geo[id];
  if (!g) return null;
  const left = cardX(c, wide, hx);
  const cw = wide ? COL_W - COL_PAD * 2 : w - PAGE_PAD * 2;
  const top = listTop(wide);
  if (x < left || x > left + cw || y < top) return null;
  const cy = y - top + (scrolls[id] ?? 0);
  for (let i = 0; i < g.tops.length; i++) {
    if (cy >= g.tops[i]! && cy <= g.tops[i]! + g.hs[i]!) return { c, i };
  }
  return null;
}

// ───────── วางบนชื่อขั้น (โทรศัพท์) ─────────
/** การ์ดลอยหยุดใต้แถบชื่อขั้นเท่านี้ (เผื่อมุมที่เอียงขึ้น ~8) ⇒ ชื่อขั้นไม่ถูกการ์ดบัง · ระยะตามแบบ DealDrag */
export const TAB_CLEAR = 15;
/** ขอบบนการ์ดเข้าใกล้แถบเท่านี้ = กำลังเล็งชื่อขั้น */
export const TAB_NEAR = 16;
/** ต้องลากขึ้นอย่างน้อยเท่านี้ก่อน (การ์ดใบบนสุดอยู่ใกล้แถบอยู่แล้ว) */
const TAB_PULL = 24;

/** กำลังเล็งแถบชื่อขั้นไหม · `edge` = ขอบล่างของแถบ · oy = ขอบบนการ์ดตอนยก (การ์ดที่เลื่อนพ้นขอบบนไปบางส่วน นับจากขอบรายการ) */
export function nearTabs(oy: number, ty: number, fy: number, edge: number): boolean {
  "worklet";
  return -ty >= TAB_PULL && (Math.max(0, oy) + ty <= edge + TAB_NEAR || fy + ty <= edge);
}
/** ชิปใต้นิ้ว (x ในเนื้อหาของแถบ) · ช่องไฟระหว่างชิปนับให้ชิปใกล้สุด · นอกแถบ = -1 */
export function tabAt(tabs: readonly (Tab | undefined)[], x: number): number {
  "worklet";
  for (let i = 0; i < tabs.length; i++) {
    const b = tabs[i];
    if (b && x >= b.x - 4 && x < b.x + b.w + 4) return i;
  }
  return -1;
}
/** ที่ที่วาดการ์ดลอยแนวตั้ง — ไม่ขึ้นไปทับแถบ */
export function liftY(oy: number, ty: number, edge: number): number {
  "worklet";
  return Math.max(Math.min(oy, edge + TAB_CLEAR), oy + ty);
}

// ───────── เขตชิดขอบ (เปลี่ยนขั้น/เลื่อนอัตโนมัติ) ─────────
/** นิ้วห่างขอบจอไม่เกินนี้ = เปลี่ยนขั้น (โทรศัพท์) / เลื่อนแนวนอน (แท็บเล็ต · แถบชื่อขั้น) */
export const EDGE_X = 44;
/** จับการ์ดในเขตขอบตั้งแต่แรก: ต้องเลื่อนเข้าหาขอบเท่านี้ก่อนเขตนั้นจึงทำงาน (จับชิดขอบมาก = ลดตามที่เหลือ แต่ต้องเกินระยะสั่นของนิ้ว) */
const EDGE_PUSH = 24;
const EDGE_PUSH_MIN = 12;
export const EDGE_LEFT = 1;
export const EDGE_RIGHT = 2;

/** ขอบไหนใช้งานได้แล้วบ้าง (บิตรวม) — นิ้วเคยอยู่นอกเขตนั้น หรือเคลื่อนเข้าหาขอบชัดเจนจากจุดที่ยก · ได้แล้วได้เลยจนวาง */
export function armEdges(armed: number, px: number, fx: number, w: number): number {
  "worklet";
  const push = (room: number) => Math.max(EDGE_PUSH_MIN, Math.min(EDGE_PUSH, room * 0.6));
  let m = armed;
  if (px >= EDGE_X || fx - px >= push(fx)) m |= EDGE_LEFT;
  if (px <= w - EDGE_X || px - fx >= push(w - fx)) m |= EDGE_RIGHT;
  return m;
}
/** แรงเลื่อนที่ขอบ −1…1 · 0 = ไม่อยู่ในเขต/ยังไม่พร้อม */
export function edgePull(armed: number, px: number, w: number): number {
  "worklet";
  if (px < EDGE_X && (armed & EDGE_LEFT) !== 0) return Math.max(-1, (px - EDGE_X) / EDGE_X);
  if (px > w - EDGE_X && (armed & EDGE_RIGHT) !== 0) return Math.min(1, (px - w + EDGE_X) / EDGE_X);
  return 0;
}

/** รายการเลื่อนยังมีต่อข้างล่างไหม (ขึ้นส่วนจางที่ขอบล่าง) — เผื่อเศษพิกเซล 4 */
export const moreBelow = (x: { y: number; view: number; all: number }): boolean => x.view > 0 && x.y + x.view < x.all - 4;
