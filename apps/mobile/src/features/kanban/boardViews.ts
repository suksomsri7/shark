// มุมมองที่บันทึกไว้ของบอร์ด (K7h) — แปลง config ↔ สถานะของจอรายการ + ตัวเก็บรายการมุมมอง · ล้วน ไม่แตะ React (ข้อสอบ: apps/mobile/qc/kanban-k7h-logic.mjs)
//   รูป config = ViewConfig ของเซิร์ฟเวอร์ (src/lib/modules/kanban/types.ts): { view, filters?, sort?, group?, zoom? } — หน้าเว็บเขียนชุดเดียวกัน
//   🔴 อัปเดตมุมมอง = อ่านของจริงก่อน แล้วเปลี่ยนเฉพาะช่องที่ผู้ใช้เปลี่ยน · ช่องที่แอปไม่รองรับ/ไม่รู้จักส่งกลับไปเท่าเดิม (views.update แทน config ทั้งก้อน)
import type { Person } from "./cardStore";
import { blockOf } from "./gate";
import { LIST_START, type GroupBy, type ListOpts, type SortBy } from "./listView";
import { inProgress, sendKeyed, unanswered } from "./net";
import type { KbKey } from "./strings";

/** เพดานของเซิร์ฟเวอร์ (views.ts NAME_MAX) */
export const VIEW_NAME_MAX = 60;
export type ViewConfig = Record<string, unknown> & { filters?: Record<string, unknown> };
export type BoardView = { id: string; name: string; /** ทุกคนในบอร์ดเห็น · ไม่ใช่ = ของฉันคนเดียว (เซิร์ฟเวอร์ไม่ส่งของคนอื่นมา) */ team: boolean; config: ViewConfig };
export type ApiBoardView = { id: string; name: string; scope: string; config?: ViewConfig | null };
export const boardViewOf = (v: ApiBoardView): BoardView => ({ id: v.id, name: v.name, team: v.scope === "BOARD", config: v.config ?? {} });
/** แก้/ลบได้: ของฉัน = ได้เสมอ · ของทั้งบอร์ด = ผู้ดูแลบอร์ด (views.ts loadEditableView) */
export const mayEditView = (v: Pick<BoardView, "team">, role: string): boolean => !v.team || role === "ADMIN";

export type DueKey = "overdue" | "today" | "week" | "none";
export const DUES: readonly DueKey[] = ["overdue", "today", "week", "none"];
/** ตัวกรองของจอรายการ · who "none" / label "none" = ไม่มีคน / ไม่มีป้าย · doneOnly = เฉพาะงานเสร็จ (ตั้งได้จากหน้าเว็บ) */
export type Narrow = { who: "me" | "none" | Person | null; due: DueKey | null; label: string | null; column: string | null; q: string | null; doneOnly: boolean };
export const NO_NARROW: Narrow = { who: null, due: null, label: null, column: null, q: null, doneOnly: false };
export type ListState = ListOpts & { narrow: Narrow };
export const STATE_START: ListState = { ...LIST_START, narrow: NO_NARROW };

const FILTERS = ["assignee", "label", "due", "status", "q", "column"] as const;
type FilterKey = (typeof FILTERS)[number];
/** หน้าเว็บจัดกลุ่มด้วยคำเหล่านี้ (column · assignee · label) · "due" และ "none" มีเฉพาะแอป หน้าเว็บข้ามคำที่ไม่รู้จัก (b/[boardId]/page.tsx GROUP_VALUES)
 *  "none" ต้องเขียนออกไปจริง: มุมมองที่ไม่ใช่ตารางไม่มี group = จัดตามคอลัมน์ ลบช่องทิ้งจึงไม่ใช่ "ไม่จัดกลุ่ม" */
const GROUP_OUT: Record<GroupBy, string> = { column: "column", person: "assignee", due: "due", none: "none" };
const SORT_OUT: Record<SortBy, string> = { due: "due", board: "position" };
const text = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
const whoId = (w: Narrow["who"]): string | null => (w && typeof w === "object" ? w.userId : w);

/** ค่าของแต่ละช่องที่สถานะนี้หมายถึง (undefined = ไม่มีช่อง) */
function partsOf(s: ListState): Record<FilterKey | "sort" | "group", string | undefined> {
  const { who, due, label, column, q, doneOnly } = s.narrow;
  return { assignee: whoId(who) ?? undefined, label: label ?? undefined, due: due ?? undefined, status: doneOnly ? "done" : s.done ? undefined : "open", q: q ?? undefined, column: column ?? undefined, sort: SORT_OUT[s.sort], group: GROUP_OUT[s.group] };
}
const clean = <T extends Record<string, unknown>>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
/** มุมมองใหม่ = สิ่งที่เห็นบนจอรายการ */
export function configOf(s: ListState): ViewConfig {
  const { sort, group, ...f } = partsOf(s);
  const filters = clean(f);
  return clean({ view: "table", filters: Object.keys(filters).length ? filters : undefined, sort, group: s.group === "none" ? undefined : group }) as ViewConfig; // ตารางไม่มี group = ไม่จัดกลุ่ม
}
/** ความหมายเดียวกับหน้าเว็บ: ไม่มี status = แสดงทั้งเสร็จและไม่เสร็จ · ตารางที่ไม่มี group = ไม่จัดกลุ่ม · ไม่มี sort = ลำดับบนบอร์ด */
export function stateOf(c: ViewConfig): ListState {
  const f = c.filters ?? {};
  const status = text(f.status);
  const who = text(f.assignee);
  const due = DUES.find((d) => d === f.due) ?? null;
  const group: GroupBy = c.group === "assignee" ? "person" : c.group === "column" ? "column" : c.group === "due" ? "due" : c.group === "none" || c.view === "table" ? "none" : "column";
  return { group, sort: c.sort === "due" ? "due" : "board", done: status !== "open", narrow: { who: who === "me" || who === "none" ? who : who ? { userId: who, name: "" } : null, due, label: text(f.label), column: text(f.column), q: text(f.q), doneOnly: status === "done" } };
}
export const sameState = (a: ListState, b: ListState): boolean => JSON.stringify(partsOf(a)) === JSON.stringify(partsOf(b));

export type Gap = "calendar" | "summary" | "timeline" | "label" | "created" | "updated" | "filter" | "other";
export const GAP_KEY: Record<Gap, KbKey> = { calendar: "gapCalendar", summary: "gapSummary", timeline: "gapTimeline", label: "gapLabel", created: "gapCreated", updated: "gapUpdated", filter: "gapFilter", other: "gapOther" };
/** ส่วนของมุมมองที่จอรายการทำตามไม่ได้ ⇒ บอกผู้ใช้ */
export function gapsOf(c: ViewConfig): Gap[] {
  const out: Gap[] = [];
  if (c.view === "calendar" || c.view === "summary" || c.view === "timeline") out.push(c.view);
  if (c.group === "label") out.push("label");
  if (c.sort === "created" || c.sort === "updated") out.push(c.sort);
  const f = c.filters ?? {};
  if (Object.entries(f).some(([k, v]) => v !== undefined && v !== null && !((FILTERS as readonly string[]).includes(k) && text(v) && (k !== "due" || DUES.includes(v as DueKey)) && (k !== "status" || v === "open" || v === "done")))) out.push("filter");
  const known = (c.group === undefined || ["column", "assignee", "due", "label", "none"].includes(String(c.group))) && (c.sort === undefined || ["due", "position", "created", "updated"].includes(String(c.sort)));
  if (!known || Object.keys(c).some((k) => !["view", "filters", "sort", "group", "zoom"].includes(k))) out.push("other");
  return out;
}
/** มุมมองที่ดูเป็นบอร์ดบนเว็บกรองจากข้อมูลคนละชุดกับ boards.table ที่แอปถาม:
 *  การ์ดสะท้อนใช้คน/ป้าย/วัน/สถานะของต้นฉบับ (service.ts) แต่ตารางอ่านแถวของตัวเองซึ่งว่าง (table.ts) · คำค้นบนเว็บดูแค่ชื่อ ตารางดูรายละเอียดด้วย */
export function webDiffers(c: ViewConfig, hasMirror: boolean): ("mirror" | "q")[] {
  if (c.view !== "board") return [];
  const f = c.filters ?? {};
  return [...(hasMirror && (["assignee", "label", "due", "status"] as const).some((k) => text(f[k])) ? (["mirror"] as const) : []), ...(text(f.q) ? (["q"] as const) : [])];
}

/** วางเฉพาะสิ่งที่ผู้ใช้เปลี่ยน (was → now) ลงบน config ล่าสุดของเซิร์ฟเวอร์ */
export function mergeConfig(latest: ViewConfig, was: ListState, now: ListState): ViewConfig {
  const a = partsOf(was);
  const b = partsOf(now);
  const out: ViewConfig = { ...latest };
  const filters: Record<string, unknown> = { ...latest.filters };
  for (const k of FILTERS) {
    if (a[k] === b[k]) continue;
    if (b[k] === undefined) delete filters[k];
    else filters[k] = b[k];
  }
  for (const k of ["sort", "group"] as const) {
    if (a[k] === b[k]) continue;
    if (b[k] === undefined) delete out[k];
    else out[k] = b[k];
  }
  if (Object.keys(filters).length || latest.filters) out.filters = filters;
  return out;
}

/** ตัวกรองที่ต้องถามเซิร์ฟเวอร์ (คนที่สองของการ์ด คำในรายละเอียด — จอไม่มีข้อมูลพอ) · null = ไม่มีตัวกรอง */
export function askOf(n: Narrow): Record<string, string> | null {
  const q = clean({ assignee: whoId(n.who) ?? undefined, label: n.label ?? undefined, due: n.due ?? undefined, status: n.doneOnly ? "done" : undefined, q: n.q ?? undefined, column: n.column ?? undefined }) as Record<string, string>;
  return Object.keys(q).length ? q : null;
}
export const DUE_KEY: Record<DueKey, KbKey> = { overdue: "overdue", today: "today", week: "restOfWeek", none: "noDate" };
/** คำสั้นของตัวกรองแต่ละข้อ · `name` = ชื่อคน/คอลัมน์จากรหัส (ไม่รู้ = null ⇒ คำกลาง ห้ามขึ้นรหัส) */
export function narrowWords(n: Narrow, t: (k: KbKey, v?: Record<string, string>) => string, name: { person(id: string): string | null; column(id: string): string | null }): string[] {
  const out: string[] = [];
  if (n.who === "me") out.push(t("mine"));
  else if (n.who === "none") out.push(t("noOwner"));
  else if (n.who) out.push(n.who.name || name.person(n.who.userId) || t("somePerson"));
  if (n.due) out.push(t(DUE_KEY[n.due]));
  if (n.label) out.push(n.label === "none" ? t("unlabelled") : n.label);
  if (n.column) out.push(name.column(n.column) ?? t("someColumn"));
  if (n.q) out.push(`“${n.q}”`);
  if (n.doneOnly) out.push(t("onlyDone"));
  return out;
}

// ───────── รายการมุมมองของบอร์ด ─────────
export type BoardViewsApi = {
  /** op views.list */
  list(): Promise<BoardView[]>;
  /** op views.create */
  create(v: { name: string; team: boolean; config: ViewConfig }, key: string): Promise<BoardView>;
  /** op views.update (config ทั้งก้อน) */
  update(id: string, config: ViewConfig, key: string): Promise<BoardView>;
};
/** มุมมองไม่อยู่แล้ว (คนอื่นลบ) — ยังไม่ได้ส่งอะไร */
export class ViewGoneError extends Error {}
/** มีคนแก้มุมมองนี้หลังจากที่เปิด — ยังไม่ได้ส่งอะไร · latest = ค่าที่อ่านได้ */
export class ViewClashError extends Error {
  constructor(readonly latest: ViewConfig) {
    super("view changed");
  }
}
/** เซิร์ฟเวอร์ตอบสำเร็จ แต่สิ่งที่เก็บไม่ตรงกับที่ส่งไป — ห้ามบอกว่าอัปเดตแล้ว */
export class ViewUnkeptError extends Error {}
const canon = (v: unknown): string => JSON.stringify(v, (_, x: unknown) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
export const sameConfig = (a: ViewConfig, b: ViewConfig): boolean => canon(a) === canon(b);

export type BoardViewsDeps = { api: BoardViewsApi; newKey(): string; sleep(ms: number): Promise<void>; onData(l: BoardView[] | null): void };
/** null = อ่านไม่ได้ หรือเซิร์ฟเวอร์ไม่ให้ ⇒ จอไม่แสดงแถวป้ายและปุ่มบันทึก */
export class BoardViews {
  rows: BoardView[] | null = null;
  private seq = 0;
  private alive = true;
  /** ส่งแล้วไม่ได้คำตอบ: เนื้อหาเดิม = คีย์เดิม */
  private keys = new Map<string, string>();
  constructor(private readonly deps: BoardViewsDeps) {}
  setAlive(on: boolean): void {
    this.alive = on;
  }
  private put(rows: BoardView[] | null): void {
    this.rows = rows;
    this.seq++; // การอ่านที่ส่งไปก่อนหน้านี้ใช้ไม่ได้แล้ว
    if (this.alive) this.deps.onData(rows);
  }
  async load(): Promise<void> {
    const my = ++this.seq;
    try {
      const rows = await this.deps.api.list();
      if (my === this.seq) this.put(rows);
    } catch (e) {
      if (my === this.seq && (blockOf(e) || !this.rows)) this.put(null); // เน็ตสะดุดชั่วคราว = รายการเดิมอยู่ต่อ
    }
  }
  /** again = ใช้คีย์ของครั้งก่อนที่ไม่รู้ผล ⇒ คำตอบอาจเป็นผลเก่า ไม่ใช่ค่าบนเซิร์ฟเวอร์ตอนนี้ */
  private async send(sig: string, run: (key: string) => Promise<BoardView>): Promise<{ view: BoardView; again: boolean }> {
    const kept = this.keys.get(sig);
    const key = kept ?? this.deps.newKey();
    this.keys.delete(sig);
    try {
      return { view: await sendKeyed(() => run(key), this.deps.sleep), again: kept !== undefined };
    } catch (e) {
      if (unanswered(e) || inProgress(e)) this.keys.set(sig, key);
      throw e;
    }
  }
  /** อ่านก่อน/หลังเขียน · มีการเปลี่ยนรายการระหว่างรอ (เพิ่งบันทึกมุมมองใหม่) = ไม่เอาของเก่ามาทับ มุมมองใหม่จะหายจากแถว */
  private async read(): Promise<BoardView[]> {
    const my = this.seq;
    const rows = await this.deps.api.list();
    if (my === this.seq) this.put(rows);
    return rows;
  }
  /** รู้แล้วว่าบนเซิร์ฟเวอร์เป็นอะไร ⇒ คีย์ที่ค้างของมุมมองนี้เลิกใช้ทุกตัว ไม่งั้นตั้งค่าเดิมอีกครั้งจะได้ผลเก่าโดยไม่ได้เขียน */
  private forget(id: string): void {
    for (const k of this.keys.keys()) if (k.startsWith(`${id}|`)) this.keys.delete(k);
  }
  /** โยน error ให้แผ่น */
  async create(v: { name: string; team: boolean; config: ViewConfig }): Promise<BoardView> {
    const { view: made } = await this.send(`new|${canon(v)}`, (key) => this.deps.api.create(v, key));
    this.put([...(this.rows ?? []).filter((x) => x.id !== made.id), made].sort((a, b) => Number(b.team) - Number(a.team)));
    return made;
  }
  /** `seen` = config ที่ผู้ใช้เห็นตอนเปิดมุมมอง (หรือหลังบอกว่าชนกัน) · อ่านไม่ได้ = โยน ไม่ส่ง · ทีละคำสั่ง (ผู้เรียกปิดปุ่มจนรู้ผล)
   *  sent = false: ของบนเซิร์ฟเวอร์เป็นแบบที่ต้องการอยู่แล้ว ไม่ได้ส่งอะไร */
  async update(id: string, seen: ViewConfig, was: ListState, now: ListState): Promise<{ view: BoardView; sent: boolean }> {
    const fresh = await this.read();
    const cur = fresh.find((x) => x.id === id);
    if (!cur) throw new ViewGoneError();
    const config = mergeConfig(seen, was, now);
    // เทียบกับที่จะเขียนก่อนเทียบกับที่เคยเห็น: ครั้งก่อนเขียนลงแล้วแต่คำตอบหาย = ของเราเอง ไม่ใช่คนอื่นแก้
    if (sameConfig(config, cur.config)) {
      this.forget(id);
      return { view: cur, sent: false };
    }
    if (!sameConfig(cur.config, seen)) throw new ViewClashError(cur.config);
    const { view: done, again } = await this.send(`${id}|${canon(config)}`, (key) => this.deps.api.update(id, config, key));
    this.forget(id);
    if (again) {
      const real = (await this.read()).find((x) => x.id === id);
      if (!real) throw new ViewGoneError();
      if (!sameConfig(real.config, done.config)) throw new ViewClashError(real.config); // เขียนไปตั้งแต่ครั้งก่อน แล้วมีคนเปลี่ยนต่อ
    } else this.put((this.rows ?? []).map((x) => (x.id === id ? done : x)));
    if (!sameState(stateOf(done.config), stateOf(config))) throw new ViewUnkeptError();
    return { view: done, sent: true };
  }
}
