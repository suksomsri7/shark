// ค้นหาและกรองงานข้ามบอร์ด — สูตรล้วน (ข้อสอบ: apps/mobile/qc/kanban-k5c-logic.mjs)
//   ตัวกรองมีเท่าที่คำสั่ง `search` รับ: คำค้น · คนเดียว · ป้ายเดียว · กำหนดส่งช่วงเดียว · สถานะ
import type { Person } from "./cardStore";
import { statusOf } from "./net";
import type { KbKey } from "./strings";

export type Filters = { q: string; /** "me" = ชิป "ของฉัน" */ who: "me" | Person | null; due: "overdue" | "week" | null; open: boolean; label: string | null; /** เฉพาะบอร์ดนี้ (เซิร์ฟเวอร์ที่กรองด้วย id ได้เท่านั้น) */ board: { id: string; name: string } | null };
export const NO_FILTER: Filters = { q: "", who: null, due: null, open: false, label: null, board: null };
export type Hit = { id: string; title: string; boardId: string; boardName: string; columnName: string; dueAt: string | null; completedAt: string | null; systemId: string };
/** total = จำนวนที่ตรงทั้งหมด · more = มีมากกว่าที่แสดง */
export type Found = { hits: Hit[]; total: number; more: boolean };
export type Page = { items: Omit<Hit, "systemId">[]; total: number; /** ไม่มี = เซิร์ฟเวอร์รุ่นก่อน */ truncated?: boolean };
export type SearchQuery = Record<string, string>;

export const isBlank = (f: Filters): boolean => !f.q.trim() && !f.who && !f.due && !f.open && !f.label; // ชิปบอร์ดอย่างเดียว = ยังไม่ได้ถามอะไร

/** เพดานต่อคำขอของเซิร์ฟเวอร์ */
export const TAKE = 100;
/** `byId` = เซิร์ฟเวอร์รับ boardId · sort · due=this_week (K3d) ⇒ คำขอเดียว 100 ใบแรกคือใบที่ด่วนสุด
 *  รุ่นก่อน: ช่วง week ไม่รวมวันนี้ แต่คนอ่านว่ารวม ⇒ ถามสองช่วงแล้วรวมกัน */
export function queriesOf(f: Filters, byId = false): SearchQuery[] {
  const q = f.q.trim().slice(0, 200);
  const base: SearchQuery = {
    take: String(TAKE),
    ...(q ? { q } : {}),
    ...(f.who ? { assignee: f.who === "me" ? "me" : f.who.userId } : {}),
    ...(f.label ? { label: f.label } : {}),
    ...(f.open ? { status: "open" } : {}),
    ...(byId ? { sort: "due" } : {}),
    ...(byId && f.board ? { boardId: f.board.id } : {}),
  };
  if (f.due === "overdue") return [{ ...base, due: "overdue" }];
  if (f.due === "week" && byId) return [{ ...base, due: "this_week" }];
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

/** ทุกระบบบอร์ดงานของร้าน × ทุกช่วงวัน · หลายระบบ = ระบบที่คนนี้เข้าไม่ได้ข้ามไป
 *  เซิร์ฟเวอร์ถอยรุ่นระหว่างแอปเปิดค้าง: ช่องใหม่ได้ 422 ⇒ ถามแบบเดิม แล้วกรองบอร์ดเอง */
export async function runSearch(systems: readonly { id: string }[], f: Filters, get: (systemId: string, q: SearchQuery) => Promise<Page>, byId: () => boolean = () => false): Promise<Found> {
  const ask = async (sys: string, modern: boolean) => {
    const pages = await Promise.all(queriesOf(f, modern).map((q) => get(sys, q)));
    if (modern || !f.board) return pages;
    // กรองบอร์ดที่จอ ⇒ ยอดของเซิร์ฟเวอร์นับทุกบอร์ด ใช้จำนวนที่เหลือแทน
    return pages.map((p) => {
      const items = p.items.filter((x) => x.boardId === f.board!.id);
      return { items, total: items.length, truncated: p.truncated ?? p.total > p.items.length };
    });
  };
  const parts = await Promise.all(
    systems.map(async (s) => {
      const modern = byId();
      try {
        const pages = await ask(s.id, modern).catch((e) => {
          if (modern && statusOf(e) === 422) return ask(s.id, false);
          throw e;
        });
        return pages.map((p) => ({ ...p, hits: p.items.map((x) => ({ ...x, systemId: s.id })) }));
      } catch (e) {
        if (systems.length > 1 && (statusOf(e) === 403 || statusOf(e) === 404)) return [];
        throw e;
      }
    }),
  );
  const all = parts.flat();
  return { hits: sortHits(all.flatMap((p) => p.hits)), total: all.reduce((n, p) => n + p.total, 0), more: all.some((p) => p.truncated ?? p.total > p.items.length) };
}

/** ประโยคใต้ผลค้น = ขอบเขตที่ค้นจริง · `only` = ค้นเฉพาะระบบบอร์ดงานใบนี้ทั้งที่ร้านมีหลายใบ (เปิดจากไอคอนของระบบ/จากบอร์ด) */
export function scopeWords(inBoard: boolean, only: string | null): { note: KbKey; none: KbKey; vars: { name: string } } {
  const vars = { name: only ?? "" };
  if (only === null) return { note: inBoard ? "searchNoteBoard" : "searchNote", none: "noHitsSub", vars };
  return { note: inBoard ? "searchNoteBoardIn" : "searchNoteIn", none: inBoard ? "noHitsSub" : "noHitsIn", vars };
}
/** ชื่อระบบที่จำกัดอยู่ · null = ไม่ได้ตัดระบบไหนออก */
export const limitedTo = (all: readonly unknown[], shown: readonly { label: string }[]): string | null => (shown.length < all.length ? (shown[0]?.label ?? null) : null);

/** ป้ายชื่อเดียวกันของหลายบอร์ด = ตัวเลือกเดียว (คำสั่งค้นรับชื่อป้าย) */
export function mergeLabels<L extends { name: string }>(lists: readonly (readonly L[])[]): L[] {
  const out = new Map<string, L>();
  for (const l of lists.flat()) if (!out.has(l.name)) out.set(l.name, l);
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name, "th"));
}
