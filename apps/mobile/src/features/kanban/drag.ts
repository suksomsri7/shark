// แกนของท่าลาก — ค่าร่วมบนเธรด UI (สูตรตำแหน่งอยู่ใน geometry.ts)
//
// 🔴 กติกาความลื่น
//   1. ทุกอย่างที่เปลี่ยนต่อเฟรม (ตำแหน่งตามนิ้ว · ช่องวาง · เลื่อนอัตโนมัติ) อยู่ใน geometry.ts/BoardCanvas ฝั่ง worklet · React รู้แค่ ยก / เปลี่ยนคอลัมน์ / วาง
//   2. ความสูงการ์ดมาจาก onLayout ครั้งเดียวตอนวาด (Geo) — ระหว่างลากไม่มีการวัดใหม่
//   3. การ์ดทุกใบวางแบบ absolute ด้วย translateY ⇒ เลื่อนหลบ = transform ล้วน ไม่มี layout
//   4. ห้ามจับ `DragUi` ทั้งก้อนเข้า worklet ของ useAnimatedStyle/Reaction — ต้องแกะเฉพาะตัวที่ใช้ ไม่งั้นทุกใบทำงานใหม่ทุกเฟรมที่นิ้วขยับ
import { useMemo } from "react";
import { makeMutable, type SharedValue } from "react-native-reanimated";
import type { Geo, Scrolls } from "./geometry";

export * from "./geometry";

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
  /** ขอบที่ใช้งานได้แล้ว (armEdges) */
  armed: SharedValue<number>;
  /** id คอลัมน์ตามลำดับบนจอ — แปลงลำดับ (src/over) เป็นคีย์ของ geo/scrolls */
  ids: SharedValue<string[]>;
  geo: SharedValue<Geo>;
  /** ตำแหน่งเลื่อนแนวตั้งต่อ id คอลัมน์ — เขียนแบบไม่ปลุกผู้ฟัง */
  scrolls: SharedValue<Scrolls>;
  /** สั่งคอลัมน์ให้เลื่อน (เลื่อนอัตโนมัติ) */
  scrollReq: SharedValue<{ id: string; y: number }>;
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
      armed: makeMutable(0),
      ids: makeMutable<string[]>([]),
      geo: makeMutable<Geo>({}),
      scrolls: makeMutable<Scrolls>({}),
      scrollReq: makeMutable({ id: "", y: 0 }),
      hx: makeMutable(0),
      w: makeMutable(0),
      h: makeMutable(0),
    }),
    [],
  );
}
