// แถวของตารางวัน: แถวละ 7 ช่องเสมอ — ใช้ทุกตารางวันของบอร์ดงาน (DayGrid.tsx) · ข้อสอบรันตัวจัดวาง Yoga จริงของ React Native (qc/kanban-yoga.mjs)
//   🔴 ห้าม flexWrap + กว้างเป็นเปอร์เซ็นต์: Yoga บวก 7 ช่องแล้วเกินความกว้างไปเศษเดียว (334.00002 > 334) ช่องที่ 7 ตกบรรทัด วันไม่ตรงชื่อวัน — เป็นบางความกว้างจอ และเบราว์เซอร์ไม่แสดงอาการ
import type { ViewStyle } from "react-native";

/** ตัดเป็นแถวละ 7 · แถวสุดท้ายเติม null จนครบ */
export function weekRows<T>(cells: readonly (T | null)[]): (T | null)[][] {
  const out: (T | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) {
    const row = cells.slice(i, i + 7);
    while (row.length < 7) row.push(null);
    out.push(row);
  }
  return out;
}
export const WEEK: ViewStyle = { flexDirection: "row" };
/** หนึ่งช่อง: แบ่งแถวเท่ากัน ไม่ขึ้นกับเนื้อใน · ห้ามใส่ padding แนวนอนที่ช่อง (Yoga นับเป็นฐานของช่อง แถวที่มีช่องว่างจะเหลื่อมกับแถวอื่น) — ใส่ที่ชิ้นข้างใน */
export const DAY: ViewStyle = { flex: 1, minWidth: 0 };
