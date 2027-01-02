// shop-morning.ts — "เวลาเช้าของร้าน" ในวันหนึ่ง (K3s · มติเจ้าของ 28 ธ.ค.: ใบงานซ้ำที่เลยเวลาเตือนตั้งแต่เกิด ไม่เตือนตีสี่ ให้เตือนตอนร้านเปิด)
//
// ค่าที่ใช้ เรียงตามลำดับ (ตัวแรกที่มีและยังไม่เลยกำหนดส่ง — K3t: ร้านเปิดสายกว่ากำหนดส่ง ใบเตือนต้องไม่หาย · เลยทุกตัว = ไม่มีเวลาเช้าให้เตือน):
//   1) เวลาเปิดของวันนั้นใน "เวลาทำการ" ของตั้งค่ากิจการ — แหล่งเดียวของทั้งระบบ (`Tenant` ไม่เก็บซ้ำ) อ่านผ่าน `getBusinessProfile` ซึ่งตรวจรูปและเลือกระบบแชทหลักให้
//   2) เวลาสิ้นสุด "ช่วงเวลางดส่งข้อความ" ของร้าน (`messaging.quietHours`) เฉพาะช่วงที่ข้ามคืน — ไม่เคยตั้ง = ค่าเริ่มต้นของระบบ 08:00
//   3) 08:00
// เวลาเปิดก่อนตีห้า (ร้าน 24 ชม. เปิด 00:00) ไม่ใช่ "เช้า" ⇒ ใช้ตัวถัดไป · เขตเวลา = ของเวลาทำการ ไม่ได้ตั้ง = ไทย (ระบบไม่มีเขตเวลาของร้านที่อื่น)

//
// "ค่ำของร้าน" (K4a · มติเจ้าของ 2 ม.ค.: ใบตอนเช้าที่ส่งไม่ทันจนค่ำ เลิกส่ง) = เวลาเริ่ม "ช่วงเวลางดส่งข้อความ" ที่ข้ามคืน (ค่าเริ่มต้นของระบบ 21:00) · ร้านปิดช่วงนี้หรือตั้งไม่ข้ามคืน = 21:00
// ไม่ใช้เวลาปิดร้าน: ร้านที่ปิดบ่ายสามยังต้องได้ใบที่ค้าง และหลายร้านไม่ได้ตั้งเวลาทำการ

import { logOps } from "@/lib/core/ops";
import { errKind } from "./hr-cards";

const DEFAULT_TZ = "Asia/Bangkok";
const DEFAULT_MORNING = 8 * 60;
const EARLIEST = 5 * 60;
const DEFAULT_EVENING = 21 * 60;
/** ร้านที่เปิดเย็นกว่าเวลาค่ำยังได้ส่งอย่างน้อยเท่านี้หลังเวลาเช้าของมัน (ตัวส่งวิ่งชั่วโมงละครั้ง) */
const MIN_WINDOW_MS = 3 * 3_600_000;
const DAY_MS = 86_400_000;

/** นาทีจากเที่ยงคืนของ "HH:MM" (รูปผิด = null) */
function minutesOf(v: unknown): number | null {
  const m = typeof v === "string" ? /^([01]\d|2[0-3]):([0-5]\d)$/.exec(v) : null;
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** เวลาบนนาฬิกาของเขตนั้น เขียนเป็น ms เหมือนเป็น UTC (อ่านต่อด้วย getUTC* ได้) */
function wallClock(ms: number, tz: string): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" }).formatToParts(ms);
  const n = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(n("year"), n("month") - 1, n("day"), n("hour"), n("minute"), n("second"));
}

/** เวลาบนนาฬิกาของเขต → เวลาจริง: หักส่วนต่างของเขต แล้วหักซ้ำด้วยส่วนต่าง ณ เวลานั้น (วันที่เปลี่ยนเวลาออมแสง) */
function realTime(wall: number, tz: string): number {
  const guess = wall - (wallClock(wall, tz) - wall);
  return wall - (wallClock(guess, tz) - guess);
}

/**
 * เวลาเช้าของร้าน (ms จริง) ในวันที่ครอบ `due` ตามเขตเวลาของร้าน · `null` = ทุกค่าอยู่หลัง `due`
 * `orFirstOf` (K3v) = ใบที่ต้องออกแน่แม้ไม่ทันกำหนดส่ง: แทน `null` ด้วยค่าที่เร็วที่สุดของวันที่ครอบเวลานี้
 */
export type ShopMorning = (due: Date, orFirstOf?: Date) => number | null;

/** `evening(at)` = ค่ำ (ms จริง) ของวันที่ครอบเวลาเช้า `at` ตามเขตเวลาของร้าน */
export type ShopHours = { morning: ShopMorning; evening: (at: number) => number };

function hoursOf(tz: string, open: Map<number, number>, quiet: { from: number; to: number } | null): ShopHours {
  const evening = (at: number) => Math.max(realTime(Math.floor(wallClock(at, tz) / DAY_MS) * DAY_MS + (quiet?.from ?? DEFAULT_EVENING) * 60_000, tz), at + MIN_WINDOW_MS);
  return { morning: morningOf(tz, open, quiet?.to ?? null), evening };
}

function morningOf(tz: string, open: Map<number, number>, quietEnd: number | null): ShopMorning {
  const timesOf = (day: Date): number[] => {
    const midnight = Math.floor(wallClock(day.getTime(), tz) / DAY_MS) * DAY_MS;
    const times: number[] = [];
    for (const minutes of [open.get(new Date(midnight).getUTCDay()), quietEnd, DEFAULT_MORNING]) {
      if (typeof minutes !== "number" || minutes < EARLIEST) continue;
      times.push(realTime(midnight + minutes * 60_000, tz));
    }
    return times;
  };
  return (due, orFirstOf) => timesOf(due).find((at) => at <= due.getTime()) ?? (orFirstOf ? Math.min(...timesOf(orFirstOf)) : null);
}

/** วันไทย "YYYY-MM-DD" */
export const bkkDay = (d: Date): string => new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);

/**
 * เวลาเช้าของใบลูกงานซ้ำในวันที่เกิด (K3v/K3y · ใบมอบหมายและใบของกฎใช้เวลาเดียวกัน) — ได้ค่าเสมอ แม้ทุกเวลาเช้าเลยกำหนดส่ง
 * คนย้ายกำหนดส่งไปวันอื่นหรือเอาออก: ยังเป็นเรื่องของเช้าวันที่เกิด (วันอยู่ท้าย `recurrenceKey`)
 */
export function birthMorning(morning: ShopMorning, c: { dueAt: Date | null; recurrenceKey: string | null; createdAt: Date }): number {
  return dayMorning(morning, c.recurrenceKey?.slice(-10) ?? "", c.dueAt, c.createdAt);
}

/** เวลาเช้าของรอบรายวันในวันไทย `day` (K4a · กฎเลยกำหนด/วันครบกำหนด) — ได้ค่าเสมอ · การ์ดที่ครบกำหนดวันนั้นเองเลือกเวลาที่ไม่เลยกำหนดส่งก่อน */
export function dayMorning(morning: ShopMorning, day: string, dueAt: Date | null, orFirstOf = new Date(`${day}T12:00:00+07:00`)): number {
  return morning(dueAt && bkkDay(dueAt) === day ? dueAt : new Date(`${day}T23:59:59+07:00`), orFirstOf)!;
}

/** อ่านไม่ได้ = 08:00 เวลาไทย + ลงบันทึก (ร้านยังต้องได้ใบเตือน และต้องไม่ใช่กลางดึก) */
export async function shopHours(tenantId: string): Promise<ShopHours> {
  try {
    // โหลดตอนใช้: สองตัวนี้ลากกราฟของบัญชี/แชท/ทะเบียนค่าตั้ง และมีงานซ้ำที่ต้องเลื่อนเท่านั้นจึงต้องรู้
    const [{ getBusinessProfile }, { resolveSettings }] = await Promise.all([import("@/lib/mobile/business-profile"), import("@/lib/core/settings")]);
    const [{ hours }, set] = await Promise.all([getBusinessProfile(tenantId), resolveSettings({ tenantId }, ["messaging.quietHours"], { unitId: "" })]);
    const open = new Map(hours.days.flatMap((d) => { const m = minutesOf(d.open); return m === null ? [] : [[d.d, m] as const]; }));
    const q = set["messaging.quietHours"]?.value as { start?: unknown; end?: unknown } | null | undefined;
    const [from, to] = [minutesOf(q?.start), minutesOf(q?.end)];
    return hoursOf(hours.tz ?? DEFAULT_TZ, open, from !== null && to !== null && from > to ? { from, to } : null);
  } catch (e) {
    await logOps("WARN", "kanban.notice", "อ่านเวลาเปิดร้านไม่ได้ — ใบเตือนของงานซ้ำใช้ 08:00", { tenantId, detail: errKind(e) });
    return hoursOf(DEFAULT_TZ, new Map(), null);
  }
}

export const shopMorning = async (tenantId: string): Promise<ShopMorning> => (await shopHours(tenantId)).morning;
