// บอร์ดเดียวกันแบบรายการ (K6a · ListView.png) — สูตรล้วน (ข้อสอบ: apps/mobile/qc/kanban-k6a-logic.mjs)
//   ข้อมูล = คอลัมน์ชุดเดียวกับจอบอร์ด (BoardStore) แค่จัดกลุ่ม/เรียงใหม่ · รายการแบนหนึ่งชั้น (หัวกลุ่ม+แถว) ให้ FlatList วาดเฉพาะที่เห็น
import type { CalLang } from "@/src/lib/cal-date";
import type { DueChip } from "./due";
import { groupOf, rowChip, type GroupKey } from "./home";
import type { KbCard, KbColumn } from "./model";
import { kbTranslate, type KbKey } from "./strings";

export type GroupBy = "column" | "due" | "person" | "none";
export type SortBy = "due" | "board";
export type ListOpts = { group: GroupBy; sort: SortBy; done: boolean };
export const LIST_START: ListOpts = { group: "column", sort: "due", done: false };

export type RowLine = { kind: "row"; key: string; id: string; title: string; sub: string; chip: DueChip | null; done: boolean; first: boolean; last: boolean };
export type Line = { kind: "head"; key: string; title: string; /** จำนวน หรือคำ ("2 งาน") */ n: number | string; late: boolean } | RowLine;
export type Section = { key: string; title: string; /** ปริยาย = จำนวนแถว */ n?: number; late?: boolean; rows: Omit<RowLine, "kind" | "key" | "first" | "last">[] };

export function linesOf(sections: readonly Section[]): Line[] {
  return sections.flatMap((s): Line[] =>
    s.rows.length ? [{ kind: "head", key: `h:${s.key}`, title: s.title, n: s.n ?? s.rows.length, late: !!s.late }, ...s.rows.map((r, i): Line => ({ ...r, kind: "row", key: `r:${r.id}`, first: i === 0, last: i === s.rows.length - 1 }))] : [],
  );
}

const DUE_GROUPS: [GroupKey, KbKey][] = [["overdue", "overdue"], ["today", "today"], ["week", "thisWeek"], ["later", "later"], ["none", "noDate"]];
type Item = { card: KbCard; col: KbColumn };

/** งานเสร็จอยู่ท้ายเสมอ · เรียงตามกำหนด: ใกล้สุดก่อน ไม่กำหนดอยู่ท้าย เท่ากัน = ลำดับบนบอร์ด */
function sorted(rows: Item[], sort: SortBy): Item[] {
  const at = (x: Item) => (sort === "due" && x.card.dueAt ? Date.parse(x.card.dueAt) : Infinity);
  return [...rows].sort((a, b) => Number(!!a.card.completedAt) - Number(!!b.card.completedAt) || (at(a) === at(b) ? 0 : at(a) - at(b)));
}

export function listSections(cols: readonly KbColumn[], o: ListOpts, people: Readonly<Record<string, string>>, now: number, lang: CalLang, /** ใบที่ผ่านตัวกรอง (ไม่ส่ง = ไม่ได้กรอง) */ only?: ReadonlySet<string>): Section[] {
  const t = (k: KbKey) => kbTranslate(lang, k);
  const all = sorted(cols.flatMap((col) => col.cards.map((card) => ({ card, col }))).filter((x) => (o.done || !x.card.completedAt) && (!only || only.has(x.card.id))), o.sort);
  const nameOf = (x: Item) => (x.card.assigneeUserId ? (people[x.card.assigneeUserId] ?? "") : "");
  const rows = (l: Item[]): Section["rows"] =>
    l.map((x) => ({
      id: x.card.id,
      title: x.card.title,
      sub: [o.group === "column" ? "" : x.col.name, o.group === "person" ? "" : nameOf(x), ...x.card.labels].filter(Boolean).join(" · "),
      chip: rowChip(x.card.dueAt, x.card.completedAt, now, lang),
      done: !!x.card.completedAt,
    }));
  if (o.group === "none") return [{ key: "all", title: t("allTasks"), rows: rows(all) }];
  if (o.group === "column") return cols.map((c) => ({ key: c.id, title: c.name, rows: rows(all.filter((x) => x.col === c)) }));
  if (o.group === "due") {
    const open = all.filter((x) => !x.card.completedAt);
    return [
      ...DUE_GROUPS.map(([key, title]) => ({ key, title: t(title), late: key === "overdue", rows: rows(open.filter((x) => groupOf(x.card.dueAt, now) === key)) })),
      { key: "done", title: t("doneGroup"), rows: rows(all.filter((x) => x.card.completedAt)) },
    ];
  }
  const ids = [...new Set(all.flatMap((x) => (x.card.assigneeUserId ? [x.card.assigneeUserId] : [])))].sort((a, b) => (people[a] ?? "").localeCompare(people[b] ?? "", "th"));
  return [...ids.map((id) => ({ key: id, title: people[id] ?? t("someone"), rows: rows(all.filter((x) => x.card.assigneeUserId === id)) })), { key: "none", title: t("noOwner"), rows: rows(all.filter((x) => !x.card.assigneeUserId)) }];
}

/** ใบที่เลือกแล้วยังแสดงอยู่จริง (โหลดใหม่/เปลี่ยนตัวกรองแล้วบางใบหาย) */
export const stillShown = (picked: ReadonlySet<string>, lines: readonly Line[]): string[] => lines.flatMap((l) => (l.kind === "row" && picked.has(l.id) ? [l.id] : []));

export type PickAction = "move" | "assign" | "label" | "due" | "done" | "drop";
/** ทำอะไรกับใบที่เลือกได้บ้าง ตามลำดับในแบบ ListSelect.png — เฉพาะที่ทำได้และมีผล · `team` = มีรายชื่อคนให้มอบ (เซิร์ฟเวอร์รุ่นใหม่) */
export function pickActions(cols: readonly KbColumn[], ids: readonly string[], bulk: { many: boolean; drop: boolean }, team: boolean): PickAction[] {
  if (!ids.length) return [];
  const want = new Set(ids);
  const open = cols.some((c) => c.cards.some((k) => want.has(k.id) && !k.completedAt));
  const on: [PickAction, boolean][] = [
    ["move", bulk.many && cols.length > 1],
    ["assign", bulk.many && team],
    ["label", bulk.many],
    ["due", bulk.many],
    ["done", bulk.many && open && cols.some((c) => c.isDoneColumn)],
    ["drop", bulk.drop],
  ];
  return on.flatMap(([id, show]) => (show ? [id] : []));
}
/** คอลัมน์ที่ทุกใบอยู่ร่วมกัน (แผ่นย้ายทำเครื่องหมาย "อยู่ที่นี่") · คละ = null */
export function sameColumn(cols: readonly KbColumn[], ids: readonly string[]): string | null {
  const want = new Set(ids);
  const at = cols.filter((c) => c.cards.some((k) => want.has(k.id)));
  return at.length === 1 ? at[0]!.id : null;
}
/** งานที่ยังไม่เสร็จและจะนับว่าเสร็จเมื่อย้ายไปคอลัมน์นี้ (ผลเท่า "ทำเสร็จ" ⇒ ถามแบบเดียวกัน) */
export function becomesDone(cols: readonly KbColumn[], ids: readonly string[], toColumnId: string): number {
  if (!cols.find((c) => c.id === toColumnId)?.isDoneColumn) return 0;
  const want = new Set(ids);
  return cols.reduce((n, c) => n + c.cards.filter((k) => want.has(k.id) && !k.completedAt).length, 0);
}
/** ใบสะท้อนในชุด (ป้าย/คนอยู่ที่ต้นฉบับ แก้จากที่นี่ไม่ได้) · เซิร์ฟเวอร์ก่อน K3f ไม่บอก ⇒ งานค้างที่ไม่อยู่ในภาพรวม (`open`) */
export function mirrorsIn(cols: readonly KbColumn[], ids: readonly string[], open: ReadonlySet<string> | null): Set<string> {
  const want = new Set(ids);
  return new Set(cols.flatMap((c) => c.cards.filter((k) => want.has(k.id) && (k.mirror || (open !== null && !k.completedAt && !open.has(k.id) && bare(k)))).map((k) => k.id)));
}
/** ใบสะท้อนไม่มีวัน ป้าย คน ของตัวเอง ⇒ มีอย่างใดอย่างหนึ่ง = การ์ดจริงแน่ */
const bare = (k: KbCard): boolean => !k.dueAt && !k.labels.length && !k.assigneeUserId;
/** ใบที่กำหนดส่งเดิมเชื่อได้ (ย้อนได้) — เหลือเฉพาะงานเสร็จที่ไม่มีข้อมูลอะไรเลยที่แยกจากใบสะท้อนไม่ได้ */
export const knownDue = (cols: readonly KbColumn[], open: ReadonlySet<string>): Set<string> => new Set(cols.flatMap((c) => c.cards.filter((k) => open.has(k.id) || !bare(k)).map((k) => k.id)));
/** งานเสร็จที่จะกลับเป็นยังไม่เสร็จเมื่อย้ายไปคอลัมน์นี้ (วันที่ทำเสร็จหายถาวร ⇒ ถามก่อน) */
export function losesDone(cols: readonly KbColumn[], ids: readonly string[], toColumnId: string): number {
  if (cols.find((c) => c.id === toColumnId)?.isDoneColumn) return 0;
  const want = new Set(ids);
  return cols.reduce((n, c) => n + (c.id === toColumnId ? 0 : c.cards.filter((k) => want.has(k.id) && k.completedAt).length), 0);
}
