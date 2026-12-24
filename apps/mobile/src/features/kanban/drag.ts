// แกนของท่าลาก — ค่าร่วมบนเธรด UI + ฟังก์ชัน worklet ล้วน (ไม่มี React)
//
// 🔴 กติกาความลื่น
//   1. ทุกอย่างที่เปลี่ยนต่อเฟรม (ตำแหน่งตามนิ้ว · ช่องวาง · เลื่อนอัตโนมัติ) อยู่ในไฟล์นี้/BoardCanvas ฝั่ง worklet · React รู้แค่ ยก / เปลี่ยนคอลัมน์ / วาง
//   2. ความสูงการ์ดมาจาก onLayout ครั้งเดียวตอนวาด (Geo) — ระหว่างลากไม่มีการวัดใหม่
//   3. การ์ดทุกใบวางแบบ absolute ด้วย translateY ⇒ เลื่อนหลบ = transform ล้วน ไม่มี layout
//   4. ห้ามจับ `DragUi` ทั้งก้อนเข้า worklet ของ useAnimatedStyle/Reaction — ต้องแกะเฉพาะตัวที่ใช้ ไม่งั้นทุกใบทำงานใหม่ทุกเฟรมที่นิ้วขยับ
import { useMemo } from "react";
import { makeMutable, type SharedValue } from "react-native-reanimated";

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
export type Geo = Record<number, ColGeo>;

export type DragUi = {
  /** 0 = ว่าง · 1 = ยกอยู่ · 2 = กำลังวาง */
  active: SharedValue<number>;
  /** การ์ดลอยวาดแล้ว ⇒ ซ่อนใบจริง (สลับในเฟรมเดียวกัน) */
  overlayOn: SharedValue<number>;
  cardId: SharedValue<string>;
  dragEpoch: SharedValue<number>;
  src: SharedValue<number>;
  srcIdx: SharedValue<number>;
  over: SharedValue<number>;
  slot: SharedValue<number>;
  slotY: SharedValue<number>;
  /** ความสูงการ์ดที่ยก + ช่องไฟ */
  dist: SharedValue<number>;
  /** จุดเริ่มของการ์ดลอย + ระยะนิ้ว */
  ox: SharedValue<number>;
  oy: SharedValue<number>;
  tx: SharedValue<number>;
  ty: SharedValue<number>;
  /** ตำแหน่งนิ้วตอนเริ่ม (ในกรอบบอร์ด) */
  fx: SharedValue<number>;
  fy: SharedValue<number>;
  maxD: SharedValue<number>;
  lift: SharedValue<number>;
  /** ตัวสะสมเวลาที่นิ้วค้างชิดขอบ (โทรศัพท์) */
  dwell: SharedValue<number>;
  geo: SharedValue<Geo>;
  /** ตำแหน่งเลื่อนแนวตั้งต่อคอลัมน์ — เขียนแบบไม่ปลุกผู้ฟัง */
  scrolls: SharedValue<Record<number, number>>;
  /** สั่งคอลัมน์ให้เลื่อน (เลื่อนอัตโนมัติ) */
  scrollReq: SharedValue<{ c: number; y: number }>;
  hx: SharedValue<number>;
  w: SharedValue<number>;
  h: SharedValue<number>;
};

export function useDragUi(): DragUi {
  return useMemo(
    () => ({
      active: makeMutable(0),
      overlayOn: makeMutable(0),
      cardId: makeMutable(""),
      dragEpoch: makeMutable(-1),
      src: makeMutable(-1),
      srcIdx: makeMutable(-1),
      over: makeMutable(-1),
      slot: makeMutable(-1),
      slotY: makeMutable(0),
      dist: makeMutable(0),
      ox: makeMutable(0),
      oy: makeMutable(0),
      tx: makeMutable(0),
      ty: makeMutable(0),
      fx: makeMutable(0),
      fy: makeMutable(0),
      maxD: makeMutable(0),
      lift: makeMutable(0),
      dwell: makeMutable(0),
      geo: makeMutable<Geo>({}),
      scrolls: makeMutable<Record<number, number>>({}),
      scrollReq: makeMutable({ c: -1, y: 0 }),
      hx: makeMutable(0),
      w: makeMutable(0),
      h: makeMutable(0),
    }),
    [],
  );
}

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
export function hitCard(x: number, y: number, wide: boolean, w: number, hx: number, count: number, geo: Geo, scrolls: Record<number, number>): { c: number; i: number } | null {
  "worklet";
  const c = wide ? Math.floor((x + hx - PAGE_PAD) / COL_STRIDE) : Math.round(hx / Math.max(1, w));
  const g = geo[c];
  if (c < 0 || c >= count || !g) return null;
  const left = cardX(c, wide, hx);
  const cw = wide ? COL_W - COL_PAD * 2 : w - PAGE_PAD * 2;
  const top = listTop(wide);
  if (x < left || x > left + cw || y < top) return null;
  const cy = y - top + (scrolls[c] ?? 0);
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
