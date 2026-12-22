// ขอบบนของคีย์บอร์ดบนจอ (พิกัดหน้าต่าง) · null = ปิดอยู่ — ใช้หักส่วนของช่องอ่านที่คีย์บอร์ดบังอยู่ (FullCardSheet)
//   อ่านค่าตั้งแต่ mount (เปิดชีตทั้งที่คีย์บอร์ดยังค้าง ไม่มี event ให้ฟัง) · เว็บไม่มีคีย์บอร์ดของระบบ = null เสมอ
import { useEffect, useState } from "react";
import { Keyboard } from "react-native";

const now = (): number | null => (Keyboard.isVisible?.() ? (Keyboard.metrics?.()?.screenY ?? 0) : null);

export function useKeyboardTop(): number | null {
  const [top, setTop] = useState<number | null>(now);
  useEffect(() => {
    setTop(now());
    const show = Keyboard.addListener("keyboardDidShow", (e) => setTop(e.endCoordinates?.screenY ?? 0));
    const hide = Keyboard.addListener("keyboardDidHide", () => setTop(null));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return top;
}
