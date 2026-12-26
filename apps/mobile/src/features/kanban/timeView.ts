// ไทม์ไลน์แบบรายการช่วงวัน (K7d · N14 · Timeline.png) — สูตรล้วน ไม่แตะ React/เครือข่าย (ข้อสอบ: apps/mobile/qc/kanban-k7d-logic.mjs)
//   🔴 boards.timeline คืนเฉพาะการ์ดที่ "กำหนดส่ง" อยู่ในช่วงที่ถาม และเริ่มช่วงที่วันจันทร์เสมอ ⇒ จอถามช่วงกว้างสุด (quarter = 91 วัน) ตั้งแต่ต้นช่วงที่เห็น
//      แล้วแสดงใบที่คาบเกี่ยวกับช่วงที่เห็น — งานยาวที่เริ่มสัปดาห์นี้แต่ส่งเดือนหน้าจึงไม่หาย (ส่งไกลกว่านั้น = ยังไม่เห็น · คำขอเซิร์ฟเวอร์ใน K7d-notes)
import { addDays, addMonths, dateNum, dayOfIso, dayStartMs, isoAt, monthYear, shortDate, wdShortOf, weekdayOf, weekStart, ymOf, type CalLang } from "@/src/lib/cal-date";
import { spanTitle, whoParam, type Who } from "./calView";
import { personName } from "./people";
import type { Edit } from "./planStore";
import { kbTranslate, type KbKey } from "./strings";

export type ApiBar = { cardId: string; title: string; startAt: string | null; dueAt: string; startDay: string; endDay: string; isOverdue: boolean; isDone: boolean; columnName: string; assignees: { userId: string; name: string }[] };
/** op boards.timeline */
export type ApiTimeline = { rows: { key: string; label: string; bars: ApiBar[] }[]; unscheduled: number };

export type TimeZoom = "week" | "month" | "quarter";
export type TimeGroup = "none" | "column" | "assignee" | "label";
export const ZOOMS: [TimeZoom, KbKey][] = [["week", "tlWeek"], ["month", "tlMonth"], ["quarter", "tlQuarter"]];
export const TIME_GROUPS: [TimeGroup, KbKey][] = [["none", "tlNoGroup"], ["column", "byColumn"], ["assignee", "byPerson"], ["label", "labelRow"]];
/** ช่วงของคำสั่งที่กว้างที่สุด (วัน) */
export const SPAN = 91;

/** วันสุดท้ายที่คำตอบของช่วงนี้ครอบ (นับจากวันจันทร์ที่เซิร์ฟเวอร์เริ่ม) — งานที่กำหนดส่งหลังจากนั้นไม่มีในคำตอบ จอต้องบอก */
export const lastDue = (w: Pick<TimeWin, "from">): string => addDays(monday(w.from), SPAN - 1);

const daysBetween = (a: string, b: string): number => Math.round((dayStartMs(b) - dayStartMs(a)) / 86_400_000);
const monday = (day: string): string => addDays(day, -((weekdayOf(day) + 6) % 7));
export type TimeWin = { zoom: TimeZoom; from: string; to: string; days: number };
/** ช่วงที่เห็นรอบวัน `at`: สัปดาห์ อา–ส · เดือนปฏิทิน · 13 สัปดาห์ (เริ่มจันทร์ = ช่วงเดียวกับที่เซิร์ฟเวอร์คืน) */
export function timeWin(zoom: TimeZoom, at: string): TimeWin {
  const from = zoom === "week" ? weekStart(at) : zoom === "month" ? `${ymOf(at)}-01` : monday(at);
  const to = zoom === "week" ? addDays(from, 6) : zoom === "month" ? addDays(`${addMonths(ymOf(at), 1)}-01`, -1) : addDays(from, SPAN - 1);
  return { zoom, from, to, days: daysBetween(from, to) + 1 };
}
export const timeShift = (zoom: TimeZoom, at: string, by: 1 | -1): string => (zoom === "month" ? `${addMonths(ymOf(at), by)}-01` : addDays(at, (zoom === "week" ? 7 : SPAN) * by));
export const winTitle = (w: TimeWin, today: string, lang: CalLang): string => (w.zoom === "month" ? monthYear(ymOf(w.from), lang) : spanTitle(w.from, w.to, today, lang));

export type TimeQuery = { from: string; group: TimeGroup; who: Who; done: boolean };
/** op boards.timeline · ไม่จัดกลุ่ม = ขอตามคอลัมน์ (การ์ดอยู่กลุ่มเดียวเสมอ) แล้วรวมที่จอ */
export const timelineQuery = (q: TimeQuery): Record<string, string> => ({ zoom: "quarter", from: q.from, group: q.group === "none" ? "column" : q.group, ...whoParam(q.who), ...(q.done ? {} : { status: "open" }) });

export type TimeBar = { id: string; title: string; startAt: string | null; dueAt: string; startDay: string; endDay: string; late: boolean; done: boolean; people: string[] };
export type TimeData = { rows: { key: string; label: string; bars: TimeBar[] }[]; unscheduled: number };
export const timelineOf = (r: ApiTimeline): TimeData => ({
  unscheduled: r.unscheduled,
  rows: r.rows.map((x) => ({ key: x.key, label: x.label, bars: x.bars.map((b) => ({ id: b.cardId, title: b.title, startAt: b.startAt, dueAt: b.dueAt, startDay: b.startDay, endDay: b.endDay, late: b.isOverdue, done: b.isDone, people: b.assignees.map((p) => personName(p.name, p.userId)) })) })),
});

/** ข้อมูลของเซิร์ฟเวอร์ + ช่วงวันที่เพิ่งแก้และยังรอผล · จัดวันด้วยสูตรเดียวกับเซิร์ฟเวอร์ (วันไทย · ไม่มีวันเริ่ม = วันเดียว) */
export function applyTime<D extends TimeData>(d: D, edits: readonly Edit[], now: number): D {
  if (!edits.length) return d;
  const to = new Map(edits.map((e) => [e.cardId, e.to]));
  const fix = (b: TimeBar): TimeBar => {
    const e = to.get(b.id);
    if (!e) return b;
    const startAt = e.startAt === undefined ? b.startAt : e.startAt;
    const dueAt = e.dueAt ?? b.dueAt;
    return { ...b, startAt, dueAt, startDay: dayOfIso(startAt ?? dueAt), endDay: dayOfIso(dueAt), late: !b.done && Date.parse(dueAt) < now };
  };
  return { ...d, rows: d.rows.map((r) => (r.bars.some((b) => to.has(b.id)) ? { ...r, bars: r.bars.map(fix) } : r)) };
}

/** `left`/`width` = สัดส่วน 0–1 ของแถบ · cutL/cutR = งานเริ่มก่อน/ส่งหลังช่วงที่เห็น (ปลายแท่งไม่มน) */
export type TimeRow = { kind: "row"; key: string; id: string; title: string; when: string; late: boolean; done: boolean; people: string[]; left: number; width: number; cutL: boolean; cutR: boolean; first: boolean; last: boolean; bar: TimeBar };
export type TimeLine = { kind: "head"; key: string; title: string; n: number } | TimeRow;

/** "จ. 22 – พฤ. 25 · 4 วัน" · "พ. 23 · วันเดียว" · คร่อมเดือนหรือนอกเดือนที่เห็น = มีชื่อเดือน */
export function whenOf(b: Pick<TimeBar, "startDay" | "endDay">, w: TimeWin, lang: CalLang): string {
  const n = daysBetween(b.startDay, b.endDay) + 1;
  const plain = w.zoom === "week" && ymOf(b.startDay) === ymOf(b.endDay) && ymOf(w.from) === ymOf(w.to) && ymOf(b.endDay) === ymOf(w.from);
  const word = (d: string) => (plain ? shortDate(d, lang).split(" ").slice(0, 2).join(" ") : shortDate(d, lang));
  return n === 1 ? `${word(b.endDay)} · ${kbTranslate(lang, "tlOneDay")}` : `${word(b.startDay)} – ${word(b.endDay)} · ${kbTranslate(lang, "tlDays", { n })}`;
}
export function timeLines(d: TimeData, w: TimeWin, group: TimeGroup, lang: CalLang): TimeLine[] {
  const row = (g: string, b: TimeBar, i: number, all: TimeBar[]): TimeRow => {
    const a = Math.max(0, daysBetween(w.from, b.startDay));
    const z = Math.min(w.days, daysBetween(w.from, b.endDay) + 1);
    return { kind: "row", key: `${g}:${b.id}`, id: b.id, title: b.title, when: whenOf(b, w, lang), late: b.late, done: b.done, people: b.people, left: a / w.days, width: (z - a) / w.days, cutL: b.startDay < w.from, cutR: b.endDay > w.to, first: i === 0, last: i === all.length - 1, bar: b };
  };
  const seen = (l: readonly TimeBar[]) => l.filter((b) => b.startDay <= w.to && b.endDay >= w.from).sort((a, b) => Number(a.done) - Number(b.done) || (a.startDay < b.startDay ? -1 : a.startDay > b.startDay ? 1 : Date.parse(a.dueAt) - Date.parse(b.dueAt)));
  if (group === "none") return seen(d.rows.flatMap((r) => r.bars)).map((b, i, all) => row("all", b, i, all));
  // ชื่อกลุ่ม "ไม่มี…" ของเซิร์ฟเวอร์เป็นไทยเสมอ และชื่อคนของรุ่น production เป็นอีเมลได้
  const name = (r: { key: string; label: string }) => (group === "column" ? r.label : r.key === "none" ? kbTranslate(lang, group === "label" ? "tlNoLabel" : "noOwner") : group === "assignee" ? personName(r.label, r.key) : r.label);
  return d.rows.flatMap((r): TimeLine[] => {
    const l = seen(r.bars);
    return l.length ? [{ kind: "head", key: `h:${r.key}`, title: name(r), n: l.length }, ...l.map((b, i) => row(r.key, b, i, l))] : [];
  });
}
/** ตัวหนังสือเหนือแถบ: สัปดาห์ = ชื่อวัน 7 ช่อง · เดือน = เลขวันของทุกวันอาทิตย์ · ไตรมาส = ชื่อเดือนที่วันที่ 1 */
export function ticksOf(w: TimeWin, today: string, lang: CalLang): { key: string; text: string; at: number; on: boolean }[] {
  const all = Array.from({ length: w.days }, (_, i) => addDays(w.from, i));
  if (w.zoom === "week") return all.map((d, i) => ({ key: d, text: wdShortOf(i, lang), at: (i + 0.5) / 7, on: d === today }));
  if (w.zoom === "month") return all.flatMap((d, i) => (weekdayOf(d) === 0 ? [{ key: d, text: String(dateNum(d)), at: (i + 0.5) / w.days, on: d === today }] : []));
  return all.flatMap((d, i) => (dateNum(d) === 1 && i < w.days - 5 ? [{ key: d, text: shortDate(d, lang).split(" ")[2]!, at: i / w.days, on: false }] : []));
}

// ───────── แผ่น "วันเริ่ม · กำหนดส่ง" ─────────
export type RangePick = { start?: string | null; end?: string };
/** ค่าบนการ์ด + ข้อที่แตะแล้ว · เวลาเดิมคงไว้ (วันเริ่มใหม่ = เที่ยงคืน) · `bad` = วันเริ่มอยู่หลังกำหนดส่ง ไม่ให้ส่ง */
export function rangeDraft(b: Pick<TimeBar, "startAt" | "dueAt">, p: RangePick): { start: string | null; end: string; startAt: string | null; dueAt: string; bad: boolean; changed: boolean } {
  const start = p.start === undefined ? (b.startAt ? dayOfIso(b.startAt) : null) : p.start;
  const end = p.end ?? dayOfIso(b.dueAt);
  const at = (day: string, iso: string | null) => (iso ? new Date(dayStartMs(day) + (Date.parse(iso) - dayStartMs(dayOfIso(iso)))).toISOString() : isoAt(day, 0));
  const dueAt = at(end, b.dueAt);
  let startAt = start && at(start, b.startAt);
  // วันเดียวกันแต่เวลาเริ่มเดิมช้ากว่าเวลาส่ง: คนเลือกแค่วัน ⇒ เริ่มต้นวัน
  if (startAt && start === end && startAt > dueAt) startAt = isoAt(start!, 0);
  return { start, end, startAt, dueAt, bad: !!start && start > end, changed: startAt !== b.startAt || dueAt !== b.dueAt };
}
