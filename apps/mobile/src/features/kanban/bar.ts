// แถบข้อความล่างจอบอร์ด: แถบไหนแทนแถบไหน (ล้วน ทดสอบได้)
import type { Notice, Undo } from "./boardStore";
import type { KbKey } from "./strings";

export type Bar<U = Undo> = { id: number; text: string; bad?: boolean; undo?: U; /** ปุ่มของ `undo` เขียนว่า "ลองอีกครั้ง" */ again?: boolean; /** ข้อความหลายเรื่อง = ค้างนานขึ้น */ long?: boolean; /** อยู่จนมีแถบใหม่หรือกดปิด */ sticky?: boolean; /** ผลของคำสั่งจากจอที่ปิดไปแล้ว (บอกครั้งเดียว) */ late?: boolean; /** คำบนปุ่มของ `undo` ที่ไม่ใช่การย้อน (เช่น "เปิดบอร์ด") */ word?: KbKey; /** บอกว่าบอร์ดอยู่ในคลัง — หายเมื่ออ่านได้ว่าบอร์ดกลับมาใช้งานแล้ว */ shelf?: true; /** บอกว่ารายละเอียดของการ์ดบันทึกแล้ว/เอากลับแล้ว — หายเมื่อรู้ว่ายังไม่ได้บันทึก */ detail?: true; /** บอกว่ามีชื่อ/รายละเอียดที่ยังไม่ได้บันทึก */ unsent?: true; /** กำลังส่งคำสั่ง = ไม่มีปุ่มเลย (กากบาท/ย้อนกลับจะดูเหมือนยกเลิกคำสั่งได้) */ busy?: boolean };

/** ปุ่มบนแถบ · แถบที่ค้าง ("ลองอีกครั้ง" · "เปิดบอร์ด") มีกากบาทด้วยเสมอ — ไม่งั้นผู้ใช้ที่ไม่มีเน็ตปิดแถบไม่ได้ */
export function barButtons(bar: Pick<Bar<unknown>, "undo" | "again" | "word" | "busy">, canUndo: boolean): { act: KbKey | null; close: boolean } {
  if (bar.busy) return { act: null, close: false };
  if (!bar.undo || !canUndo) return { act: null, close: true };
  return { act: bar.word ?? (bar.again ? "tryAgain" : "undo"), close: !!bar.again || !!bar.word };
}

export function nextBar(old: Bar | null, n: Notice, next: Omit<Bar, "id">, id: number): Bar {
  // โหลดบอร์ดไม่ได้ ไม่ทับผลของคำสั่งที่บอกครั้งเดียว · สิ่งที่ผู้ใช้เพิ่งทำแล้วล้ม ต้องขึ้นเสมอ
  if (old?.late && n.kind === "failed" && n.load) return old;
  // รู้ผลแล้วข้อความเดิม = แถบเดิม แค่เริ่มนับเวลา (โปรแกรมอ่านจอไม่อ่านซ้ำ)
  return { ...next, id: old?.sticky && old.text === next.text ? old.id : id };
}
