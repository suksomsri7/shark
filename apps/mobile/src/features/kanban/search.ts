// ค้นหาและกรองงานข้ามบอร์ด — สูตรล้วน (ข้อสอบ: apps/mobile/qc/kanban-k5c-logic.mjs)
//   ตัวกรองมีเท่าที่คำสั่ง `search` รับ: คำค้น · คนเดียว · ป้ายเดียว · กำหนดส่งช่วงเดียว · สถานะ
import type { Person } from "./cardStore";
import { statusOf } from "./net";

export type Filters = { q: string; /** "me" = ชิป "ของฉัน" */ who: "me" | Person | null; due: "overdue" | "week" | null; open: boolean; label: string | null };
export const NO_FILTER: Filters = { q: "", who: null, due: null, open: false, label: null };
export type Hit = { id: string; title: string; boardId: string; boardName: string; columnName: string; dueAt: string | null; completedAt: string | null; systemId: string };
/** total = จำนวนที่ตรงทั้งหมด (มากกว่า hits = แสดงไม่ครบ) */
export type Found = { hits: Hit[]; total: number };
export type SearchQuery = Record<string, string>;

export const isBlank = (f: Filters): boolean => !f.q.trim() && !f.who && !f.due && !f.open && !f.label;

/** เพดานต่อคำขอของเซิร์ฟเวอร์ */
export const TAKE = 100;
/** "สัปดาห์นี้" ของเซิร์ฟเวอร์ไม่รวมวันนี้ (filters.ts dueBucketOf) แต่คนอ่านว่ารวม ⇒ ถามสองช่วงแล้วรวมกัน */
export function queriesOf(f: Filters): SearchQuery[] {
  const q = f.q.trim().slice(0, 200);
  const base: SearchQuery = {
    take: String(TAKE),
    ...(q ? { q } : {}),
    ...(f.who ? { assignee: f.who === "me" ? "me" : f.who.userId } : {}),
    ...(f.label ? { label: f.label } : {}),
    ...(f.open ? { status: "open" } : {}),
  };
  if (f.due === "overdue") return [{ ...base, due: "overdue" }];
  return f.due === "week" ? [{ ...base, due: "today" }, { ...base, due: "week" }] : [base];
}

/** ยังไม่เสร็จก่อน → กำหนดส่งใกล้สุดก่อน → ไม่กำหนดวัน */
export function sortHits(hits: readonly Hit[]): Hit[] {
  const at = (h: Hit) => (h.dueAt ? Date.parse(h.dueAt) : Infinity);
  const seen = new Set<string>();
  return hits
    .filter((h) => !seen.has(h.id) && seen.add(h.id))
    .sort((a, b) => Number(!!a.completedAt) - Number(!!b.completedAt) || (at(a) === at(b) ? 0 : at(a) - at(b)));
}

/** ทุกระบบบอร์ดงานของร้าน × ทุกช่วงวัน · หลายระบบ = ระบบที่คนนี้เข้าไม่ได้ข้ามไป */
export async function runSearch(systems: readonly { id: string }[], f: Filters, get: (systemId: string, q: SearchQuery) => Promise<{ items: Omit<Hit, "systemId">[]; total: number }>): Promise<Found> {
  const parts = await Promise.all(
    systems.flatMap((s) =>
      queriesOf(f).map(async (q) => {
        try {
          const r = await get(s.id, q);
          return { hits: r.items.map((x) => ({ ...x, systemId: s.id })), total: r.total };
        } catch (e) {
          if (systems.length > 1 && (statusOf(e) === 403 || statusOf(e) === 404)) return { hits: [], total: 0 };
          throw e;
        }
      }),
    ),
  );
  return { hits: sortHits(parts.flatMap((p) => p.hits)), total: parts.reduce((n, p) => n + p.total, 0) };
}

/** ป้ายชื่อเดียวกันของหลายบอร์ด = ตัวเลือกเดียว (คำสั่งค้นรับชื่อป้าย) */
export function mergeLabels<L extends { name: string }>(lists: readonly (readonly L[])[]): L[] {
  const out = new Map<string, L>();
  for (const l of lists.flat()) if (!out.has(l.name)) out.set(l.name, l);
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name, "th"));
}
