// นาฬิกาเลื่อนได้ของข้อสอบบอร์ดงาน (K7i R1): ผลข้อสอบต้องไม่ขึ้นกับว่ารันตอนกี่โมง · ตัวจับเวลา (setTimeout) เดินตามจริง
//   CLOCK_AT=05:00 (เวลาไทย) = ทั้งชุดคิดว่าเป็นเวลานั้นของวันนี้ · ข้อที่พึ่งเวลาของวันตรึงเองด้วย clockTo("19:30") — คืนด้วย clockBack()
//   🔴 import ก่อนไฟล์อื่น (ของที่โหลดทีหลังต้องเห็น Date ตัวนี้) · new Date() ยังได้ Date จริง: instanceof / structuredClone ใช้ได้ตามปกติ
const Real = Date, realNow = Real.now.bind(Real), BKK = 7 * 3_600_000, DAY = 86_400_000;
let shift = 0;
Real.now = () => realNow() + shift;
globalThis.Date = new Proxy(Real, { construct: (T, a) => (a.length ? new T(...a) : new T(T.now())) });
/** "HH:MM" เวลาไทยของวันนี้ (วันไทยจริง) */
export const clockTo = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); shift = Math.floor((realNow() + BKK) / DAY) * DAY - BKK + (h * 60 + m) * 60_000 - realNow(); };
export const clockBack = () => { if (process.env.CLOCK_AT) clockTo(process.env.CLOCK_AT); else shift = 0; };
/** เช้ามืด · กลางวัน · หลังเวลาเตือนของกำหนดส่ง 18:00 */
export const HOURS = ["05:00", "11:30", "19:30"];
clockBack();
