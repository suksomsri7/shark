// แท็บของหน้าแรกเมื่อจออื่นพากลับมา (K7e) — ข้อสอบ: qc/kanban-k7e-logic.mjs
import { useEffect, useState } from "react";

let n = 0;
/** ปลายทาง "หน้ารวมบอร์ด" · `at` ไม่ซ้ำกันสักครั้ง: หน้าแรกที่ผู้ใช้สลับแท็บเองไปแล้วได้ค่า `tab` เดิม ต้องมีอะไรเปลี่ยนถึงจะรู้ว่าถูกพามาอีกครั้ง */
export const boardsTab = (sys: string | null | undefined) => ({ pathname: "/kanban" as const, params: { tab: "boards", at: String(++n), ...(sys ? { sys } : {}) } });
/** แท็บที่เปิดอยู่ · `first` = จาก ?tab · เปลี่ยน `first` หรือ `at` = ไปแท็บนั้น */
export function useHomeTab<T extends string>(first: T, at: string) {
  const [tab, setTab] = useState<T>(first);
  useEffect(() => setTab(first), [first, at]);
  return [tab, setTab] as const;
}
