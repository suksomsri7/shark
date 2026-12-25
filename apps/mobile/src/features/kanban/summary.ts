// ตัวเลขสรุปของบอร์ด (K6a · Summary.png) — สูตรล้วน
//   งานค้าง (ค้าง เลยกำหนด ไม่มีคนรับ ตามคอลัมน์) = op overview ของบอร์ดนี้ ⇒ ไม่นับใบสะท้อน เท่ากับหน้าแรกและภาพรวม · ที่เสร็จ = boards.get
//   ทำไมไม่ใช้ op boards.summary: ไม่มีรายสัปดาห์ และ "ไม่มีคนรับ" นับงานที่เสร็จแล้วด้วย (คำขอใน K6a-notes)
//   สัปดาห์ = จันทร์–อาทิตย์ เวลาไทย (สูตรเดียวกับ reports.ts throughput ของเซิร์ฟเวอร์) · ไม่นับการ์ดที่เก็บเข้าคลังแล้ว
import { addDays, dateNum, dayOfMs, shortDate, weekdayOf, type CalLang } from "@/src/lib/cal-date";
import type { KbColumn } from "./model";
import { kbTranslate } from "./strings";

export const WEEKS = 4;
/** งานค้างหนึ่งใบจากภาพรวม · owned = มีผู้รับผิดชอบ */
export type OpenCard = { id: string; columnId: string; dueAt: string | null; owned: boolean };
export type Bar = { key: string; label: string; n: number; /** 0–1 */ part: number };
export type BoardSummary = { open: number; late: number; doneWeek: number; noOwner: number; weeks: Bar[]; columns: Bar[] };

/** "7–13 ธ.ค." · ข้ามเดือน "30 ธ.ค.–5 ม.ค." */
export function weekLabel(monday: string, lang: CalLang): string {
  const sunday = addDays(monday, 6);
  const dm = (day: string) => shortDate(day, lang).split(" ").slice(1).join(" ");
  return monday.slice(0, 7) === sunday.slice(0, 7) ? `${dateNum(monday)}–${dm(sunday)}` : `${dm(monday)}–${dm(sunday)}`;
}

/** ช่องของ boards.summary ที่จอใช้ (K3f) · รุ่นก่อนไม่มี openCount/throughput */
export type ApiSummary = { openCount?: number; overdueCount: number; unassignedOpenCount?: number; columns: { id: string; name: string; openCount?: number; isDoneColumn: boolean }[]; throughput?: { weekStart: string; completed: number }[] };
/** ตัวเลขจากเซิร์ฟเวอร์ → รูปเดียวกับที่คิดเอง · null = เซิร์ฟเวอร์รุ่นก่อน · รายสัปดาห์รวมงานที่เก็บเข้าคลังแล้ว (คิดเองนับไม่ได้) */
export function summaryOf(r: ApiSummary, lang: CalLang): BoardSummary | null {
  if (r.openCount === undefined || r.unassignedOpenCount === undefined || !r.throughput) return null;
  const weeks = r.throughput.slice(-WEEKS);
  const most = Math.max(1, ...weeks.map((w) => w.completed));
  const open = r.openCount;
  return {
    open,
    late: r.overdueCount,
    doneWeek: weeks.at(-1)?.completed ?? 0,
    noOwner: r.unassignedOpenCount,
    weeks: weeks.map((w, i) => ({ key: w.weekStart, label: i === weeks.length - 1 ? kbTranslate(lang, "thisWeek") : weekLabel(w.weekStart, lang), n: w.completed, part: w.completed / most })),
    columns: r.columns.filter((c) => !c.isDoneColumn).map((c) => ({ key: c.id, label: c.name, n: c.openCount ?? 0, part: open ? (c.openCount ?? 0) / open : 0 })),
  };
}

export function summarize(cols: readonly KbColumn[], open: readonly OpenCard[], now: number, lang: CalLang): BoardSummary {
  const all = cols.flatMap((c) => c.cards);
  const today = dayOfMs(now);
  const monday = addDays(today, -((weekdayOf(today) + 6) % 7));
  const starts = Array.from({ length: WEEKS }, (_, i) => addDays(monday, (i - WEEKS + 1) * 7));
  const doneDays = all.flatMap((k) => (k.completedAt ? [dayOfMs(Date.parse(k.completedAt))] : []));
  const counts = starts.map((s) => doneDays.filter((d) => d >= s && d < addDays(s, 7)).length);
  const most = Math.max(1, ...counts);
  return {
    open: open.length,
    late: open.filter((k) => k.dueAt && Date.parse(k.dueAt) < now).length,
    doneWeek: counts[WEEKS - 1]!,
    noOwner: open.filter((k) => !k.owned).length,
    weeks: starts.map((s, i) => ({ key: s, label: i === WEEKS - 1 ? kbTranslate(lang, "thisWeek") : weekLabel(s, lang), n: counts[i]!, part: counts[i]! / most })),
    // คอลัมน์งานเสร็จไม่มีงานค้างให้ดู
    columns: cols.filter((c) => !c.isDoneColumn).map((c) => {
      const n = open.filter((k) => k.columnId === c.id).length;
      return { key: c.id, label: c.name, n, part: open.length ? n / open.length : 0 };
    }),
  };
}
