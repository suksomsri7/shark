// settings-lookup.ts — ผลกระทบของค่าตั้งที่จะเปลี่ยน เพื่อบอกบนการ์ดยืนยันและใช้เป็น basis (ใบ HRAPI-5-FIX) — อ่านอย่างเดียว ไม่เขียนอะไร
//   ทุกแถวอ่านผ่าน tenantDb ของ (ร้าน, ระบบ HR) · คืนจำนวน/รหัสเท่านั้น (ไม่มีชื่อพนักงาน) · ตอนลงมือ บริการตรวจเองทั้งหมดอีกครั้ง
import { tenantDb } from "@/lib/core/db";
import { addDays, bkkDayKey } from "../time-rules";

export type SettingsCtx = { tenantId: string; systemId: string };
const dbDate = (day: string): Date => new Date(`${day}T00:00:00Z`);
const monthOf = (d: Date): string => d.toISOString().slice(0, 7);

/** เดือนที่อนุมัติหรือจ่ายเงินเดือนแล้ว — ค่าตั้งใหม่ไม่เปลี่ยนเงินของเดือนเหล่านี้ (กติกาเดียวกับ leave.ts leavePolicyPaidLockedInTx) */
export async function settledMonths(ctx: SettingsCtx): Promise<Set<string>> {
  const rows = await tenantDb(ctx).hrPayrollRun.findMany({ where: { status: { in: ["APPROVED", "PAID"] } }, select: { periodKey: true }, take: 1_000 });
  return new Set(rows.map((r) => r.periodKey));
}

const DAYS_BACK = 400;
const CHUNK = 5_000;
/**
 * วันที่ปิดผลแล้วของกะนี้ (เดือนที่ยังไม่อนุมัติ · ย้อนหลังไม่เกิน 400 วัน) ที่ผล "สาย" จะไม่ตรงกับเวลาผ่อนผันใหม่ ⇒ ต้องคิดผลใหม่ก่อนอนุมัติเงินเดือน
 *   ผ่อนผันเพิ่ม = นับได้พอดี (แถวที่สายไม่เกินค่าใหม่) · ผ่อนผันลด = นาทีที่มาช้าของแถว "ตรงเวลา" ไม่ได้เก็บไว้ ⇒ คืนเพดาน (`exact: false`)
 */
export async function closedDaysChanged(ctx: SettingsCtx, shiftId: string, graceMin: number): Promise<{ days: number; exact: boolean }> {
  const db = tenantDb(ctx);
  const from = dbDate(addDays(bkkDayKey(new Date()), -DAYS_BACK));
  const entries = await db.hrRosterEntry.findMany({ where: { shiftId, date: { gte: from } }, select: { id: true } });
  const done = await settledMonths(ctx);
  let [days, exact] = [0, true];
  for (let i = 0; i < entries.length; i += CHUNK) {
    const rows = await db.hrAttendanceDay.findMany({
      where: { rosterEntryId: { in: entries.slice(i, i + CHUNK).map((e) => e.id) }, inAttendanceId: { not: null }, status: { not: "LEAVE" }, graceMin: { not: graceMin } },
      select: { date: true, graceMin: true, lateMin: true },
    });
    for (const r of rows) {
      if (done.has(monthOf(r.date))) continue;
      const lower = graceMin < (r.graceMin ?? 0);
      if (lower ? r.lateMin === 0 : r.lateMin > 0 && r.lateMin <= graceMin) {
        days++;
        if (lower) exact = false;
      }
    }
  }
  return { days, exact };
}

/** แถวตารางกะตั้งแต่วันนี้เป็นต้นไปที่ยังใช้กะนี้ */
export const comingEntries = (ctx: SettingsCtx, shiftId: string): Promise<number> => tenantDb(ctx).hrRosterEntry.count({ where: { shiftId, date: { gte: dbDate(bkkDayKey(new Date())) } } });

/** ใบลาที่ยังรออนุมัติของประเภทนี้ */
export const pendingLeaves = (ctx: SettingsCtx, policyId: string): Promise<number> => tenantDb(ctx).hrLeave.count({ where: { policyId, status: "PENDING" } });

/** รหัสใบลาที่อนุมัติแล้วของประเภทนี้ ซึ่งมีวันอยู่ในเดือนที่ยังไม่อนุมัติเงินเดือน (เรียงแล้ว — ใช้เป็น basis ได้) */
export async function openApprovedLeaves(ctx: SettingsCtx, policyId: string): Promise<string[]> {
  const [rows, done] = [await tenantDb(ctx).hrLeave.findMany({ where: { policyId, status: "APPROVED" }, select: { id: true, fromDate: true, toDate: true } }), await settledMonths(ctx)];
  const open = (from: Date, to: Date): boolean => {
    for (let d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1)); d <= to; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) if (!done.has(monthOf(d))) return true;
    return false;
  };
  return rows.filter((r) => open(r.fromDate, r.toDate)).map((r) => r.id).sort();
}

/** วันหยุดของวันนั้นทุกสาขา (รวมทั้งร้าน) — basis ของการเพิ่มวันหยุด */
export const holidaysOn = (ctx: SettingsCtx, day: string) => tenantDb(ctx).hrHoliday.findMany({ where: { date: dbDate(day) }, select: { id: true, unitId: true, name: true, kind: true, shopOpen: true }, orderBy: { id: "asc" } });
