// แกนของท่าลาก — ค่าร่วมบนเธรด UI (สูตรตำแหน่งอยู่ใน geometry.ts)
//
// 🔴 กติกาความลื่น (ชุดเดียวกับบอร์ดงานที่ลองเครื่องจริงแล้ว)
//   1. ทุกอย่างที่เปลี่ยนต่อเฟรมอยู่ฝั่ง worklet · React รู้แค่ ยก / เปลี่ยนหน้า / วาง
//   2. ความสูงการ์ดมาจาก onLayout ครั้งเดียวตอนวาด — ระหว่างลากไม่มีการวัดใหม่
//   3. การ์ดทุกใบวาง absolute ด้วย translateY
//   4. ห้ามจับ `DragUi` ทั้งก้อนเข้า worklet — แกะเฉพาะตัวที่ใช้ ไม่งั้นทุกใบทำงานใหม่ทุกเฟรมที่นิ้วขยับ
import { useMemo } from "react";
import { makeMutable, type SharedValue } from "react-native-reanimated";
import type { Geo, Scrolls, Tab } from "./geometry";

export * from "./geometry";

export type DragUi = {
  /** 0 = ว่าง · 1 = ยกอยู่ · 2 = กำลังวาง */
  active: SharedValue<number>;
  /** การ์ดลอยวาดแล้ว ⇒ ซ่อนใบจริง (สลับในเฟรมเดียวกัน) */
  overlayOn: SharedValue<number>;
  cardId: SharedValue<string>;
  src: SharedValue<number>;
  /** ขั้นที่จะวาง · -1 = ไม่มี */
  over: SharedValue<number>;
  /** จุดเริ่มของการ์ดลอย + ระยะนิ้ว */
  ox: SharedValue<number>;
  oy: SharedValue<number>;
  tx: SharedValue<number>;
  ty: SharedValue<number>;
  /** ตำแหน่งนิ้วตอนเริ่ม (ในกรอบรายการ) */
  fx: SharedValue<number>;
  fy: SharedValue<number>;
  maxD: SharedValue<number>;
  lift: SharedValue<number>;
  /** 0 → 1 = การ์ดลอยหดเข้าชื่อขั้น · จางหาย */
  suck: SharedValue<number>;
  fade: SharedValue<number>;
  /** ตัวสะสมเวลาที่นิ้วค้างชิดขอบ (โทรศัพท์) */
  dwell: SharedValue<number>;
  armed: SharedValue<number>;
  /** id / ปิดแล้ว ของขั้นตามลำดับบนจอ */
  ids: SharedValue<string[]>;
  closed: SharedValue<boolean[]>;
  geo: SharedValue<Geo>;
  /** ตำแหน่งเลื่อนแนวตั้งต่อ id ขั้น — เขียนแบบไม่ปลุกผู้ฟัง */
  scrolls: SharedValue<Scrolls>;
  /** สั่งขั้นให้เลื่อน */
  scrollReq: SharedValue<{ id: string; y: number }>;
  hx: SharedValue<number>;
  w: SharedValue<number>;
  h: SharedValue<number>;
  /** แถบชื่อขั้น (โทรศัพท์): ชิป · ระยะเลื่อน · กว้างเนื้อหา · ขอบล่างของแถบในพิกัดกรอบรายการ */
  tabs: SharedValue<Tab[]>;
  tabX: SharedValue<number>;
  tabsW: SharedValue<number>;
  tabEdge: SharedValue<number>;
};

export function useDragUi(): DragUi {
  return useMemo(
    () => ({
      active: makeMutable(0),
      overlayOn: makeMutable(0),
      cardId: makeMutable(""),
      src: makeMutable(-1),
      over: makeMutable(-1),
      ox: makeMutable(0),
      oy: makeMutable(0),
      tx: makeMutable(0),
      ty: makeMutable(0),
      fx: makeMutable(0),
      fy: makeMutable(0),
      maxD: makeMutable(0),
      lift: makeMutable(0),
      suck: makeMutable(0),
      fade: makeMutable(0),
      dwell: makeMutable(0),
      armed: makeMutable(0),
      ids: makeMutable<string[]>([]),
      closed: makeMutable<boolean[]>([]),
      geo: makeMutable<Geo>({}),
      scrolls: makeMutable<Scrolls>({}),
      scrollReq: makeMutable({ id: "", y: 0 }),
      hx: makeMutable(0),
      w: makeMutable(0),
      h: makeMutable(0),
      tabs: makeMutable<Tab[]>([]),
      tabX: makeMutable(0),
      tabsW: makeMutable(0),
      tabEdge: makeMutable(-1000),
    }),
    [],
  );
}
