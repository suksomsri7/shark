// จอที่ถามคำถามเดียวข้ามบอร์ด (ภาพรวม · ค้นหา) ถามซ้ำเมื่อการ์ดถูกแก้ในแผงข้าง ๆ หรือทั้งบอร์ดถูกเก็บ/กู้ — ข้อสอบ: qc/kanban-k7e-logic.mjs
import { useEffect } from "react";
import { onChanged } from "./bus";

export function useLookAgain(look: { again(): Promise<void> }): void {
  useEffect(() => {
    const again = () => void look.again();
    const offs = [onChanged("card", null, again), onChanged("shelf", null, again)];
    return () => offs.forEach((off) => off());
  }, [look]);
}
