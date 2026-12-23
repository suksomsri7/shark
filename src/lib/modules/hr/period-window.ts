// period-window.ts — หน้าต่างของงวดเงินเดือนที่รับจากคน/ผู้ช่วย (HRAPI-78 · F5 → HR-SCREENFIX-1223 · B24) — กติกาเดียวของหน้าจอและ API
//   งวดต้องอยู่ไม่เกิน 12 เดือนจากเดือนนี้ (เวลาไทย) — จับปี พ.ศ. (2569-12) และงวดที่ไม่มีวันมีรอบจ่าย · ไม่ import อะไร
export const PERIOD_REACH_MONTHS = 12;
/** ข้อความปฏิเสธเมื่อห่างเกิน · อยู่ในหน้าต่าง = null (ผู้เรียกตรวจรูปแบบ YYYY-MM มาก่อน) */
export function periodTooFarText(period: string, now = new Date()): string | null {
  const [y, m] = period.split("-").map(Number) as [number, number];
  const today = new Date(now.getTime() + 7 * 3_600_000);
  const far = Math.abs(y * 12 + m - (today.getUTCFullYear() * 12 + today.getUTCMonth() + 1));
  if (far <= PERIOD_REACH_MONTHS) return null;
  const ce = `${y - 543}-${String(m).padStart(2, "0")}`;
  const buddhist = Math.abs(y - 543 - today.getUTCFullYear()) <= 5;
  return buddhist ? `งวด ${period} เป็นปี พ.ศ. — ส่งงวดเป็นปี ค.ศ. เช่น ${ce}` : `งวด ${period} ห่างจากเดือนนี้เกิน ${PERIOD_REACH_MONTHS} เดือน — ตรวจปีและเดือนอีกครั้ง (ใช้ปี ค.ศ.) · ถ้าเป็นเงินของงวดเก่าจริง ให้ยื่นในงวดปัจจุบันแล้วเขียนหมายเหตุว่าเป็นของงวดไหน`;
}
/** วันตามปฏิทินจริงจากช่อง YYYY-MM-DD ("2026-02-31" = ไม่ใช่ ไม่ปัดเป็น 3 มี.ค.) */
export const isCalendarDay = (v: unknown): v is string => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === v;
};
