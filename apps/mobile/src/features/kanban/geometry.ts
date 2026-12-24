// ตำแหน่งบนกระดาน: ค่าคงที่ + worklet ล้วน (ไม่ import อะไร ⇒ ข้อสอบหน่วยรันบน node ได้ · apps/mobile/qc/kanban-k4-logic.mjs)

export const PAGE_PAD = 20;
export const CARD_GAP = 10;
/** ชิปคอลัมน์สูง 39 ตามแบบ + เผื่อแตะบน/ล่างข้างละเท่านี้ = เป้าแตะ 45 (โทรศัพท์) */
export const TAB_HIT = 3;
/** แท็บเล็ต (kb.css .kcol): กว้าง 262 · ขอบใน 10 · ห่างกัน 12 */
export const COL_W = 262;
export const COL_PAD = 10;
export const COL_STRIDE = COL_W + 12;
export const COL_TOP = 12;
export const COL_HEAD = 39;
export const COL_BOTTOM = 16;

export const HOLD_MS = 300;
/** ขยับน้อยกว่านี้แล้วปล่อย = "กดค้างแล้วปล่อย" ⇒ เปิดแผ่นย้าย */
export const TAP_SLOP = 10;
export const MOVE_MS = 160;

/** ตำแหน่งการ์ดที่วาดอยู่ของคอลัมน์หนึ่ง (พิกัดในเนื้อหาที่เลื่อนได้) */
export type ColGeo = { epoch: number; ids: string[]; tops: number[]; hs: number[]; first: number; end: number; pad: number };
/** 🔴 ตำแหน่งการ์ดและระยะเลื่อนเก็บตาม **id** คอลัมน์ ไม่ใช่ลำดับ — คอลัมน์ถูกแทรก/สลับจากเว็บแล้ว ScrollView ตาม id ไป ค่าต้องตามไปด้วย */
export type Geo = Record<string, ColGeo>;
export type Scrolls = Record<string, number>;

/** ขอบซ้ายของการ์ดในคอลัมน์ c (พิกัดกรอบบอร์ด · โทรศัพท์ = หน้าที่นิ่งแล้ว) */
export function cardX(c: number, wide: boolean, hx: number): number {
  "worklet";
  return wide ? PAGE_PAD + c * COL_STRIDE + COL_PAD - hx : PAGE_PAD;
}
/** ขอบบนของช่องรายการ (พิกัดกรอบบอร์ด) */
export function listTop(wide: boolean): number {
  "worklet";
  return wide ? COL_TOP + COL_HEAD : 0;
}
export function listH(wide: boolean, h: number): number {
  "worklet";
  return wide ? h - COL_TOP - COL_HEAD - COL_BOTTOM : h;
}

/** การ์ดใต้นิ้ว · ไม่โดนการ์ด = null */
export function hitCard(x: number, y: number, wide: boolean, w: number, hx: number, ids: readonly string[], geo: Geo, scrolls: Scrolls): { c: number; i: number } | null {
  "worklet";
  const c = wide ? Math.floor((x + hx - PAGE_PAD) / COL_STRIDE) : Math.round(hx / Math.max(1, w));
  if (c < 0 || c >= ids.length) return null;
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

/** ช่องวางจากขอบบนของการ์ดลอย (พิกัดเนื้อหา) — ข้ามเมื่อเลยครึ่งใบของเพื่อนบ้าน · ไม่ขึ้นกับช่องปัจจุบัน จึงไม่สั่นไปมา · คืนขอบบนของช่องด้วย */
export function slotAt(g: ColGeo | undefined, skip: number, dist: number, top: number): { slot: number; y: number } {
  "worklet";
  if (!g) return { slot: 0, y: 0 };
  let slot = 0;
  let end = g.first;
  for (let i = 0; i < g.tops.length; i++) {
    if (i === skip) continue;
    const t = g.tops[i]! - (skip >= 0 && i > skip ? dist : 0);
    if (top <= t + (g.hs[i]! + CARD_GAP) / 2) return { slot, y: t };
    slot++;
    end = t + g.hs[i]! + CARD_GAP;
  }
  return { slot, y: end };
}

// ───────── เขตชิดขอบ (เปลี่ยนคอลัมน์/เลื่อนอัตโนมัติ) ─────────
/** นิ้วห่างขอบจอไม่เกินนี้ = จะเปลี่ยนคอลัมน์ (โทรศัพท์) / เลื่อนแนวนอน (แท็บเล็ต) */
export const EDGE_X = 44;
export const EDGE_Y = 72;
/** จับการ์ดในเขตขอบตั้งแต่แรก: ต้องเลื่อนเข้าหาขอบเท่านี้ก่อนเขตนั้นจึงทำงาน (จับชิดขอบมาก = ลดตามที่เหลือ แต่ต้องเกินระยะสั่นของนิ้ว) */
export const EDGE_PUSH = 24;
const EDGE_PUSH_MIN = 12;
export const EDGE_LEFT = 1;
export const EDGE_RIGHT = 2;
export const EDGE_TOP = 4;
export const EDGE_BOTTOM = 8;

/** ขอบไหนใช้งานได้แล้วบ้าง (บิตรวม) — นิ้วเคยอยู่นอกเขตนั้น หรือเคลื่อนเข้าหาขอบชัดเจนจากจุดที่ยก · ได้แล้วได้เลยจนวาง */
export function armEdges(armed: number, px: number, py: number, fx: number, fy: number, w: number, h: number): number {
  "worklet";
  const push = (room: number) => Math.max(EDGE_PUSH_MIN, Math.min(EDGE_PUSH, room * 0.6));
  let m = armed;
  if (px >= EDGE_X || fx - px >= push(fx)) m |= EDGE_LEFT;
  if (px <= w - EDGE_X || px - fx >= push(w - fx)) m |= EDGE_RIGHT;
  if (py >= EDGE_Y || fy - py >= push(fy)) m |= EDGE_TOP;
  if (py <= h - EDGE_Y || py - fy >= push(h - fy)) m |= EDGE_BOTTOM;
  return m;
}
