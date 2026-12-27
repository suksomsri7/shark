// ปฏิทินของบอร์ด · ปฏิทินงานรวม (K7d · N13 N22 · Calendar.png) — สูตรล้วน ไม่แตะ React/เครือข่าย (ข้อสอบ: apps/mobile/qc/kanban-k7d-logic.mjs)
//   🔴 งานอยู่วันไหน = คีย์ `days` ที่เซิร์ฟเวอร์จัดมา (วันไทย UTC+7 คงที่ ไม่ใช่เขตเวลาของเครื่อง) — แอปจัดเองเฉพาะใบที่เพิ่งตั้งวันและยังรอผล ด้วยสูตรเดียวกัน (dayOfIso)
//   ตารางเริ่มวันอาทิตย์ตามแบบ · ช่วงที่ถาม = ช่องแรกถึงช่องสุดท้ายของตารางพอดี
import { addDays, addMonths, dateNum, dayOfIso, dayOfMs, dayStartMs, hhmm, longDate, monthYear, shortDate, weekDays, weekStart, ymOf, yearLabel, type CalLang } from "@/src/lib/cal-date";
import { dueChip } from "./due";
import type { Line } from "./listView";
import { personName } from "./people";
import type { Edit } from "./planStore";
import { kbTranslate, type KbKey } from "./strings";

// ───────── รูปคำตอบของเซิร์ฟเวอร์ (เฉพาะช่องที่จอใช้) ─────────
export type ApiCalCard = { id: string; title: string; dueAt: string | null; columnName: string; assignees: { userId: string; name: string }[]; isOverdue: boolean; isDone: boolean };
export type CalExternal = { id: string; kind: string; title: string; startAt: string; endAt: string };
/** op boards.calendar */
export type ApiBoardCal = { days: Record<string, { cards: ApiCalCard[]; external: CalExternal[] }>; unscheduled: ApiCalCard[] };
/** op calendar */
export type ApiAllCal = { days: Record<string, { cards: (ApiCalCard & { boardId: string; boardName: string })[] }>; boards: { id: string; name: string }[] };

export type CalCard = { id: string; title: string; dueAt: string | null; column: string; people: string[]; late: boolean; done: boolean; boardId?: string; board?: string };
export type CalDay = { cards: CalCard[]; external: CalExternal[] };
export type CalData = { days: Record<string, CalDay>; tray: CalCard[]; /** ช่วงนี้ยังโหลดไม่เสร็จ มีแต่ใบที่เพิ่งตั้งวัน — ห้ามบอกว่าวันอื่น "ไม่มีงาน" */ partial?: true };

// 🔴 ตัดช่องที่ไม่ใช้ทิ้งที่นี่ · ชื่อคนผ่าน personName (รุ่น production ใส่อีเมลมาแทนชื่อได้)
const cardIn = (x: ApiCalCard & { boardId?: string; boardName?: string }): CalCard => ({ id: x.id, title: x.title, dueAt: x.dueAt, column: x.columnName, people: x.assignees.map((p) => personName(p.name, p.userId)), late: x.isOverdue, done: x.isDone, ...(x.boardId ? { boardId: x.boardId, board: x.boardName ?? "" } : {}) });
export function boardCalOf(r: ApiBoardCal): CalData {
  const days = Object.fromEntries(Object.entries(r.days).map(([k, d]) => [k, { cards: d.cards.map(cardIn), external: (d.external ?? []).map((e) => ({ id: e.id, kind: e.kind, title: e.title, startAt: e.startAt, endAt: e.endAt })) }]));
  return { days, tray: r.unscheduled.map(cardIn).filter((x) => !x.done) }; // งานเสร็จที่ไม่มีวัน ไม่ต้องตั้งวันแล้ว
}
export type AllCal = CalData & { boards: { id: string; name: string }[] };
export const allCalOf = (r: ApiAllCal): AllCal => ({ days: Object.fromEntries(Object.entries(r.days).map(([k, d]) => [k, { cards: d.cards.map(cardIn), external: [] }])), tray: [], boards: r.boards.map((b) => ({ id: b.id, name: b.name })) });
/** เลือกบอร์ด / ซ่อนงานเสร็จ ที่จอ (คำสั่ง calendar ไม่รับสถานะ · เลือกบอร์ดแล้วไม่ต้องถามใหม่) */
export function narrow(d: CalData, board: string | null, done: boolean): CalData {
  return { days: Object.fromEntries(Object.entries(d.days).map(([k, x]) => [k, { ...x, cards: x.cards.filter((c) => (!board || c.boardId === board) && (done || !c.done)) }])), tray: d.tray };
}

/** ข้อมูลของเซิร์ฟเวอร์ + วันที่เพิ่งตั้งและยังรอผล · ไม่แก้ก้อนเดิม */
export function applyCal<D extends CalData>(d: D, edits: readonly Edit[], now: number): D {
  if (!edits.length) return d;
  let { days, tray } = d;
  for (const e of edits) {
    if (e.to.dueAt === undefined) continue;
    const { dueAt } = e.to;
    const card = [...tray, ...Object.values(days).flatMap((x) => x.cards)].find((x) => x.id === e.cardId);
    if (!card) continue;
    const next: CalCard = { ...card, dueAt, late: !!dueAt && !card.done && Date.parse(dueAt) < now };
    days = Object.fromEntries(Object.entries(days).map(([k, x]) => [k, x.cards.some((c) => c.id === card.id) ? { ...x, cards: x.cards.filter((c) => c.id !== card.id) } : x]));
    tray = tray.filter((x) => x.id !== card.id);
    if (!dueAt) tray = [...tray, next];
    else {
      const k = dayOfIso(dueAt);
      const at = days[k] ?? { cards: [], external: [] };
      days = { ...days, [k]: { ...at, cards: [...at.cards, next] } };
    }
  }
  return { ...d, days, tray };
}
/** เดือน/สัปดาห์ที่ยังไม่ได้โหลด แต่ใบที่เพิ่งตั้งวันอยู่ในช่วงนั้น (ตั้งวันข้ามเดือน) ⇒ ตารางว่างที่วางใบนั้นได้ทันที */
export function earlyCal<D extends CalData>(last: D, edits: readonly Edit[], q: Pick<CalQuery, "from" | "to"> & { who?: Who }, lastQ: { who?: Who } = q): D | null {
  if (whoKey(q.who) !== whoKey(lastQ.who)) return null; // กรองคนละคน: ที่จำไว้เป็นงานของคนอื่น รอโหลดของจริง
  const inside = edits.filter((e) => e.to.dueAt && Date.parse(e.to.dueAt) >= Date.parse(q.from) && Date.parse(e.to.dueAt) < Date.parse(q.to));
  const known = [...last.tray, ...Object.values(last.days).flatMap((x) => x.cards)];
  const cards = inside.flatMap((e) => known.find((x) => x.id === e.cardId) ?? []);
  return cards.length ? { ...last, days: {}, tray: [...last.tray.filter((x) => !cards.includes(x)), ...cards], partial: true } : null;
}

// ───────── เดินวัน/เดือน/สัปดาห์ ─────────
export type CalMode = "month" | "week";
/** `day` = วันที่เลือก (อยู่ในช่วงที่เห็นเสมอ) */
export type CalNav = { mode: CalMode; ym: string; day: string };
export const navStart = (today: string, mode: CalMode = "month"): CalNav => ({ mode, ym: ymOf(today), day: today });
export const navPick = (n: CalNav, day: string): CalNav => ({ ...n, day, ym: ymOf(day) });
export const navMode = (n: CalNav, mode: CalMode): CalNav => ({ ...n, mode, ym: ymOf(n.day) });
/** ก่อน/ถัดไป: เดือนที่มีวันนี้ = เลือกวันนี้ · เดือนอื่น = วันที่ 1 · สัปดาห์ = วันเดิมของสัปดาห์นั้น (มีวันนี้ = วันนี้) */
export function navShift(n: CalNav, by: 1 | -1, today: string): CalNav {
  if (n.mode === "week") {
    const day = addDays(n.day, 7 * by);
    return navPick(n, weekStart(day) === weekStart(today) ? today : day);
  }
  const ym = addMonths(n.ym, by);
  return { ...n, ym, day: ymOf(today) === ym ? today : `${ym}-01` };
}
/** ช่องของตาราง: เดือน = เต็มสัปดาห์ (มีวันของเดือนข้างเคียงเป็นสีจาง) · สัปดาห์ = 7 วัน */
export function gridDays(n: Pick<CalNav, "mode" | "ym" | "day">): string[] {
  if (n.mode === "week") return weekDays(n.day);
  const first = weekStart(`${n.ym}-01`);
  const last = addDays(`${addMonths(n.ym, 1)}-01`, -1);
  const out: string[] = [];
  for (let d = first; d <= last || out.length % 7; d = addDays(d, 1)) out.push(d);
  return out;
}
/** [from, to) แบบที่ boards.calendar รับ: เที่ยงคืนไทยของช่องแรก ถึงเที่ยงคืนหลังช่องสุดท้าย */
export function windowOf(days: readonly string[]): { from: string; to: string } {
  return { from: new Date(dayStartMs(days[0]!)).toISOString(), to: new Date(dayStartMs(addDays(days[days.length - 1]!, 1))).toISOString() };
}

// ───────── คำขอ ─────────
export type Who = "me" | { userId: string; name: string } | null;
export type CalQuery = { from: string; to: string; who: Who; done: boolean; ext: boolean };
export const whoKey = (w: Who | undefined): string => (w === "me" ? "me" : (w?.userId ?? ""));
export const whoParam = (w: Who): Record<string, string> => (w ? { assignee: w === "me" ? "me" : w.userId } : {});
/** op boards.calendar */
export const boardCalQuery = (q: CalQuery): Record<string, string> => ({ from: q.from, to: q.to, ...whoParam(q.who), ...(q.done ? {} : { status: "open" }), ...(q.ext ? { includeExternal: "true" } : {}) });
/** op calendar — ช่วงของคำสั่งนี้ปิดทั้งสองฝั่ง (dueAt <= to) ⇒ ถอยท้าย 1 ms ไม่ให้งานเที่ยงคืนวันถัดไปหลุดเข้ามา */
export const allCalQuery = (q: Pick<CalQuery, "from" | "to">): Record<string, string> => ({ from: q.from, to: new Date(Date.parse(q.to) - 1).toISOString() });

// ───────── คำบนจอ ─────────
/** "2 งาน" / "1 task" / "2 tasks" */
export const tasksWord = (n: number, lang: CalLang): string => kbTranslate(lang, n === 1 ? "calTask1" : "calTasks", { n });
/** "พุธ 23 ธ.ค." / "Wednesday 23 Dec" */
export function dayTitle(day: string, lang: CalLang): string {
  const wd = longDate(day, lang).split(" ")[0]!;
  const s = shortDate(day, lang);
  return `${lang === "th" ? wd.replace(/^วัน/, "") : wd} ${s.slice(s.indexOf(" ") + 1)}`;
}
/** "21 – 27 ธ.ค." · "28 ธ.ค. – 3 ม.ค." · คนละปีกับวันนี้หรือคร่อมปี = มีปี */
export function spanTitle(from: string, to: string, today: string, lang: CalLang): string {
  const word = (d: string) => shortDate(d, lang).split(" ").slice(1);
  const [a, b] = [word(from), word(to)];
  const years = from.slice(0, 4) !== to.slice(0, 4) || from.slice(0, 4) !== today.slice(0, 4);
  const y = (d: string) => (years ? ` ${yearLabel(ymOf(d), lang)}` : "");
  if (ymOf(from) === ymOf(to)) return `${a[0]} – ${b.join(" ")}${y(to)}`;
  return `${a.join(" ")}${from.slice(0, 4) === to.slice(0, 4) ? "" : y(from)} – ${b.join(" ")}${y(to)}`;
}
export function navTitle(n: CalNav, today: string, lang: CalLang): string {
  if (n.mode === "month") return monthYear(n.ym, lang);
  const w = weekDays(n.day);
  return spanTitle(w[0]!, w[6]!, today, lang);
}

export type Cell = { day: string; num: number; on: boolean; off: boolean; today: boolean; /** จุดใต้วัน: มีงาน · มีงานเลยกำหนด · มีแต่งานจากระบบอื่น */ dot: "none" | "task" | "late" | "other"; label: string };
export function cellsOf(d: CalData | null, n: CalNav, today: string, lang: CalLang): Cell[] {
  const t = (k: KbKey, v?: Record<string, string | number>) => kbTranslate(lang, k, v);
  return gridDays(n).map((day) => {
    const at = d?.days[day];
    const cards = at?.cards.length ?? 0;
    const late = at?.cards.filter((x) => x.late).length ?? 0;
    const other = at?.external.length ?? 0;
    // โปรแกรมอ่านจอได้ครบโดยไม่ต้องเห็นสีของจุด
    const label = [day === today ? t("today") : "", dayTitle(day, lang), d && !d.partial ? (cards ? tasksWord(cards, lang) : t("calNoTasks")) : "", late ? t("lateCount", { n: late }) : "", other ? t("calOtherN", { n: other }) : ""].filter(Boolean).join(" ");
    return { day, num: dateNum(day), on: day === n.day, off: n.mode === "month" && ymOf(day) !== n.ym, today: day === today, dot: late ? "late" : cards ? "task" : other ? "other" : "none", label };
  });
}

/** ป้ายท้ายแถว: วันเดียวกันหมดแล้ว จึงบอกแค่เวลา · ตั้งแค่วัน (23:59) = "วันนี้" ถ้าเป็นวันนี้ ไม่งั้นไม่มีป้าย */
function chipOf(x: CalCard, now: number, lang: CalLang): Extract<Line, { kind: "row" }>["chip"] {
  if (x.done) return { text: kbTranslate(lang, "doneGroup"), tone: "done" };
  if (x.late) return dueChip(x.dueAt, null, Math.max(now, Date.parse(x.dueAt!) + 1), lang);
  const h = hhmm(x.dueAt);
  if (h && h !== "23:59") return { text: h, tone: "plain" };
  return dayOfIso(x.dueAt) === dayOfMs(now) ? { text: kbTranslate(lang, "today"), tone: "plain" } : null;
}
/** งานของวันที่เลือก: ยังไม่เสร็จก่อน แล้วตามเวลา (เท่ากัน = ลำดับของเซิร์ฟเวอร์) */
export function dayLines(d: CalData, day: string, now: number, lang: CalLang): Line[] {
  const cards = d.days[day]?.cards ?? [];
  if (!cards.length) return [];
  const rows = [...cards].sort((a, b) => Number(a.done) - Number(b.done) || Date.parse(a.dueAt ?? "") - Date.parse(b.dueAt ?? ""));
  return [
    { kind: "head", key: `h:${day}`, title: dayTitle(day, lang), n: d.partial ? "" : tasksWord(rows.length, lang), late: false },
    ...rows.map((x, i): Line => ({ kind: "row", key: `r:${x.id}`, id: x.id, title: x.title, sub: [x.board ?? "", x.column, ...x.people].filter(Boolean).join(" · "), chip: chipOf(x, now, lang), done: x.done, first: i === 0, last: i === rows.length - 1 })),
  ];
}
const KIND: Record<string, KbKey> = { APPOINTMENT: "calKindAppointment", HOTEL_STAY: "calKindStay", HR_LEAVE: "calKindLeave" };
/** งานจากระบบอื่น: ชื่อตามที่เซิร์ฟเวอร์ส่ง (เซิร์ฟเวอร์ปิดบังตามสิทธิ์แล้ว) + ป้ายบอกที่มา · เวลาบอกเฉพาะนัดหมายที่เริ่มวันนี้ (อย่างอื่นเป็นช่วงวัน) */
export const externalRows = (d: CalData, day: string, lang: CalLang): { id: string; title: string; kind: string; time: string }[] =>
  (d.days[day]?.external ?? []).map((e) => ({ id: `${e.kind}:${e.id}`, title: e.title, kind: kbTranslate(lang, KIND[e.kind] ?? "calKindOther"), time: e.kind === "APPOINTMENT" && dayOfIso(e.startAt) === day ? hhmm(e.startAt) : "" }));
