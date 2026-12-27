// ช่องพิมพ์ที่กำลังโฟกัสต้องไม่จมใต้คีย์บอร์ด/ปุ่มล่างจอ (ตัวสร้างกฎ) — KeyboardFrame ย่อพื้นที่ให้แล้ว ที่นี่เลื่อนเนื้อให้ช่องอยู่ในพื้นที่ที่เหลือ
import { createContext, useContext, useRef } from "react";
import type { View } from "react-native";

type Box = { top: number; bottom: number };
/** ต้องเลื่อนลงอีกกี่จุด (ติดลบ = เลื่อนขึ้น · 0 = เห็นเต็มอยู่แล้ว) · สูงกว่าพื้นที่ = ชิดบน */
export function revealBy(field: Box, view: Box, gap = 12): number {
  const over = field.bottom + gap - view.bottom;
  const room = field.top - gap - view.top;
  return over > 0 ? Math.min(over, room) : room < 0 ? room : 0;
}

/** จอที่มีเนื้อเลื่อนได้รับช่องที่โฟกัสอยู่ (null = เลิกโฟกัส) */
export const RevealCtx = createContext<(field: View | null) => void>(() => {});
/** ใส่ `ref` ที่กรอบของช่อง (รวมหัวข้อ) และ onFocus/onBlur ที่ช่องพิมพ์ */
export function useReveal() {
  const show = useContext(RevealCtx);
  const ref = useRef<View>(null);
  return { ref, onFocus: () => show(ref.current), onBlur: () => show(null) };
}
