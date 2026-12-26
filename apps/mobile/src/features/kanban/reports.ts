// รายงาน (K7b · N25 · Reports.png) — ตัวเลขทั้งหมดคิดที่เซิร์ฟเวอร์ (reports.*) แอปแปลงเป็นแถบ/แถวเท่านั้น · ล้วน ไม่แตะ React (ข้อสอบ: apps/mobile/qc/kanban-k7b-logic.mjs)
//   แท็บ "ค้าง": ไม่มีคำสั่ง reports.open ในประตูแอป ⇒ ใช้ตัวเลขที่ boards.list ส่งมากับแต่ละบอร์ด (openCount/overdueCount · K3) ไม่มี = บอกตรง ๆ ไม่เดาตัวเลข
import type { CalLang } from "@/src/lib/cal-date";
import type { Bar } from "./summary";
import { weekLabel } from "./summary";
import { named, personName } from "./people";
import { kbTranslate, type KbKey } from "./strings";

export const REPORT_TABS = ["open", "overdue", "workload", "throughput", "aging"] as const;
export type ReportTab = (typeof REPORT_TABS)[number];
export const TAB_KEY: Record<ReportTab, KbKey> = { open: "repOpen", overdue: "repLate", workload: "repLoad", throughput: "repDone", aging: "repAge" };
/** ผลงานรายสัปดาห์ย้อนหลังกี่สัปดาห์ */
export const WEEKS = 8;

// ───────── รูปคำตอบของเซิร์ฟเวอร์ (เฉพาะช่องที่จอใช้) ─────────
export type ApiOverdue = { total: number; rows: { cardId: string; title: string; boardName: string; columnName: string; daysOverdue: number; assignees?: { userId?: string; name: string }[] }[] };
export type ApiWorkload = { rows: { userId: string; name: string; open: number; overdue: number; dueWeek: number; done30d: number }[] };
export type ApiThroughput = { weeks: { weekStart: string; created: number; completed: number }[] };
export type ApiAging = { buckets: { key: string; count: number }[]; byColumn: { boardName: string; columnName: string; open: number; avgDays: number; maxDays: number }[] };

// ───────── ค้าง (จากรายการบอร์ด) ─────────
export type OpenBoard = { id: string; name: string; open: number; late: number };
/** null = เซิร์ฟเวอร์ไม่ส่งจำนวนมากับรายการบอร์ด (รุ่นก่อน) ⇒ จอบอกตรง ๆ */
export function openRows(boards: readonly { id: string; name: string; openCount?: number; overdueCount?: number }[], only: string | null): OpenBoard[] | null {
  const pick = only ? boards.filter((b) => b.id === only) : boards;
  if (!pick.length || pick.some((b) => typeof b.openCount !== "number")) return null;
  return pick.map((b) => ({ id: b.id, name: b.name, open: b.openCount!, late: b.overdueCount ?? 0 }));
}
export const openBars = (rows: readonly OpenBoard[]): Bar[] => {
  const most = Math.max(1, ...rows.map((r) => r.open));
  return rows.map((r) => ({ key: r.id, label: r.name, n: r.open, part: r.open / most }));
};

// ───────── เลยกำหนด ─────────
export type LateRow = { id: string; title: string; sub: string; days: number };
export const lateRows = (r: ApiOverdue): LateRow[] => r.rows.map((x) => ({ id: x.cardId, title: x.title, sub: [x.boardName, x.columnName, ...(x.assignees ?? []).map((p) => (p.userId ? named({ userId: p.userId, name: p.name }).name : personName(p.name)))].filter(Boolean).join(" · "), days: x.daysOverdue }));

// ───────── ภาระงาน ─────────
export type Person = { key: string; userId: string | null; name: string; open: number; late: number; week: number; done: number };
/** `userId: "none"` = ยังไม่มอบหมาย (ไม่แตะชื่อได้ — ไม่มีรายการของ "ไม่มีคน") */
export function people(r: ApiWorkload, lang: CalLang): Person[] {
  return r.rows.map((x) => {
    const none = x.userId === "none";
    return { key: x.userId, userId: none ? null : x.userId, name: none ? kbTranslate(lang, "noOwner") : personName(x.name, x.userId), open: x.open, late: x.overdue, week: x.dueWeek, done: x.done30d };
  });
}
export const loadBars = (p: readonly Person[]): Bar[] => {
  const most = Math.max(1, ...p.map((x) => x.open));
  return p.map((x) => ({ key: x.key, label: x.name, n: x.open, part: x.open / most }));
};

// ───────── ผลงานรายสัปดาห์ ─────────
export type Week = { key: string; label: string; created: number; completed: number; partCreated: number; partCompleted: number };
export function weeks(r: ApiThroughput, lang: CalLang): Week[] {
  const last = r.weeks.slice(-WEEKS);
  const most = Math.max(1, ...last.flatMap((w) => [w.created, w.completed]));
  return last.map((w, i) => ({ key: w.weekStart, label: i === last.length - 1 ? kbTranslate(lang, "thisWeek") : weekLabel(w.weekStart, lang), created: w.created, completed: w.completed, partCreated: w.created / most, partCompleted: w.completed / most }));
}

// ───────── อายุงาน ─────────
const BUCKET: Record<string, KbKey> = { "0-7": "ageB0", "8-14": "ageB1", "15-30": "ageB2", "31+": "ageB3" };
export function ageBars(r: ApiAging, lang: CalLang): Bar[] {
  const most = Math.max(1, ...r.buckets.map((b) => b.count));
  return r.buckets.flatMap((b) => (BUCKET[b.key] ? [{ key: b.key, label: kbTranslate(lang, BUCKET[b.key]!), n: b.count, part: b.count / most }] : []));
}
export type AgeCol = { key: string; title: string; open: number; line: string };
export const ageCols = (r: ApiAging, lang: CalLang): AgeCol[] => r.byColumn.map((c, i) => ({ key: `${i}`, title: `${c.boardName} · ${c.columnName}`, open: c.open, line: kbTranslate(lang, "ageAvg", { avg: Math.round(c.avgDays * 10) / 10, max: c.maxDays }) }));
