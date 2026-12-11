// ─────────────────────────────────────────────────────────────
// ticket/validity.ts — ช่วงใช้ได้ของตั๋ว (K1.2 a2v · D6 · ใบ K1.2-current §8.2 สูตรวัน) · ฟังก์ชันบริสุทธิ์ ไม่แตะฐาน
// 🔴 ที่เดียวของสูตร — a3 (เส้นขาย/เช็กอิน) ต้องเรียกตัวนี้ ห้ามเขียนสูตรสองที่
//
// เขตเวลาร้าน Asia/Bangkok (UTC+7 คงที่ ไม่มีเวลาออมแสง) · เก็บ UTC · คิดวันด้วยปฏิทิน (ไม่บวก ms):
//   D = วันไทยของ now · F = วันไทยของ startsAt · L = วันไทยของ (endsAt − 1 ms) นับรวม (endsAt 00:00 = ไม่รวมวันนั้น)
//   เริ่ม = max(D, F) · เริ่ม > L ⇒ null (ขายหลังช่วงจบ)
//   วันสุดท้าย = validDays null ? L : min(เริ่ม + validDays − 1, L)   (validDays นับจากวันซื้อ)
//   validFrom = 00:00 ไทยของเริ่ม · validTo = 00:00 ไทยของวันถัดจากวันสุดท้าย (ปลายเปิด: validFrom <= t < validTo)
//   endsAt null (รอบแบบ SESSION ที่ไม่ได้ตั้งเวลาจบ) ⇒ L = F (วันเดียว)
// ─────────────────────────────────────────────────────────────

const TH_OFFSET_MS = 7 * 3_600_000;
const DAY_MS = 86_400_000;

export type Validity = { validFrom: Date; validTo: Date; lastDay: string };
export type ValidityInput = { now: Date; startsAt: Date; endsAt: Date | null; validDays: number | null };

/** วันไทย (เลขวันนับจาก epoch ของปฏิทิน) */
const thDay = (d: Date): number => Math.floor((d.getTime() + TH_OFFSET_MS) / DAY_MS);
/** 00:00 ไทยของเลขวัน */
const thMidnight = (day: number): Date => new Date(day * DAY_MS - TH_OFFSET_MS);
const ymd = (day: number): string => new Date(day * DAY_MS).toISOString().slice(0, 10);

/** ช่วงใช้ได้ของตั๋วที่ซื้อตอน now · ขายหลังช่วงจบ ⇒ null */
export function validityOf(input: ValidityInput): Validity | null {
  const { now, startsAt, endsAt, validDays } = input;
  const D = thDay(now);
  const F = thDay(startsAt);
  const L = endsAt ? thDay(new Date(endsAt.getTime() - 1)) : F;
  const start = Math.max(D, F);
  if (start > L) return null;
  const last = validDays === null ? L : Math.min(start + Math.max(1, Math.trunc(validDays)) - 1, L);
  return { validFrom: thMidnight(start), validTo: thMidnight(last + 1), lastDay: ymd(last) };
}
