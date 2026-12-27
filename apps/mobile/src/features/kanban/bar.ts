// แถบข้อความล่างจอบอร์ด: แถบไหนแทนแถบไหน (ล้วน ทดสอบได้)
import type { Notice, Undo } from "./boardStore";

export type Bar<U = Undo> = { id: number; text: string; bad?: boolean; undo?: U; /** ปุ่มของ `undo` เขียนว่า "ลองอีกครั้ง" */ again?: boolean; /** ข้อความหลายเรื่อง = ค้างนานขึ้น */ long?: boolean; /** อยู่จนมีแถบใหม่หรือกดปิด */ sticky?: boolean; /** ผลของคำสั่งจากจอที่ปิดไปแล้ว (บอกครั้งเดียว) */ late?: boolean };

export function nextBar(old: Bar | null, n: Notice, next: Omit<Bar, "id">, id: number): Bar {
  // โหลดบอร์ดไม่ได้ ไม่ทับผลของคำสั่งที่บอกครั้งเดียว · สิ่งที่ผู้ใช้เพิ่งทำแล้วล้ม ต้องขึ้นเสมอ
  if (old?.late && n.kind === "failed" && n.load) return old;
  // รู้ผลแล้วข้อความเดิม = แถบเดิม แค่เริ่มนับเวลา (โปรแกรมอ่านจอไม่อ่านซ้ำ)
  return { ...next, id: old?.sticky && old.text === next.text ? old.id : id };
}
