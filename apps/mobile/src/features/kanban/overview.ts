// ภาพรวมข้ามบอร์ด (K6a · Overview.png) — ตัวกรอง คำขอ รวมผลหลายระบบ มุมมองที่บันทึกไว้ (ข้อสอบ: apps/mobile/qc/kanban-k6a-logic.mjs)
//   คำขอเดียวต่อระบบ: เรียงตามกำหนด + จัดกลุ่มตามกำหนด ⇒ ยอดจริงของทุกกลุ่ม (นับทุกหน้า) กับ 200 ใบที่ด่วนสุด
//   ตัวเลขบนสุดใช้ยอดหลังกรอง ไม่ใช่ `totals` ของคำสั่ง (อันนั้นไม่ขึ้นกับตัวกรอง — ตัวเลขกับรายการจะคนละเรื่อง)
import type { CalLang } from "@/src/lib/cal-date";
import type { Person } from "./cardStore";
import { rowChip, taskChip } from "./home";
import type { Section } from "./listView";
import { inProgress, sendKeyed, statusOf, unanswered } from "./net";
import { kbTranslate } from "./strings";

export type OvBoard = { id: string; name: string; systemId: string };
/** view = มาจากมุมมองที่บันทึกไว้ (ชื่อคน/บอร์ดในนั้นอาจไม่รู้ ⇒ จอแสดงชื่อมุมมองแทน) */
export type OvFilter = { who: "me" | Person | null; board: OvBoard | null; view?: { id: string; name: string } };
export const OV_ALL: OvFilter = { who: null, board: null };
export const ovBlank = (f: OvFilter): boolean => !f.who && !f.board;

export type OvRow = { id: string; title: string; boardName: string; people: string[]; dueAt: string | null; systemId: string };
/** late/today = ยอดจริง · more = แถวที่แสดงไม่ครบ */
export type OvData = { open: number; late: number; today: number; lateRows: OvRow[]; todayRows: OvRow[]; more: boolean; boards: OvBoard[]; /** กรองบอร์ดที่เปิดไม่ได้แล้ว (ถูกเก็บ/ไม่ได้อยู่ในบอร์ด) — ศูนย์ไม่ได้แปลว่าไม่มีงาน */ gone: boolean };
export type OvPage = { rows: Omit<OvRow, "systemId">[]; total: number; groups: Partial<Record<string, string[]>>; /** เซิร์ฟเวอร์บอกยอดหลังกรองเอง (K3f) · ไม่มี = นับจากกลุ่ม */ totals?: { open: number; late: number; today: number }; boards: { id: string; name: string }[] };

const PAGE = "200";
/** ช่องของมุมมองที่บันทึก = ช่องเดียวกับคำขอ */
export const filtersOf = (f: OvFilter): Record<string, string> => ({ ...(f.who ? { assignee: f.who === "me" ? "me" : f.who.userId } : {}), ...(f.board ? { board: f.board.id } : {}) });
export const overviewQuery = (f: OvFilter): Record<string, string> => ({ group: "due", sort: "due", pageSize: PAGE, ...filtersOf(f) });

/** หลายระบบ = ระบบที่คนนี้เข้าไม่ได้ข้ามไป (แบบเดียวกับค้นหา) · เลือกบอร์ด = ถามเฉพาะระบบของบอร์ด */
export async function runOverview(systems: readonly { id: string }[], f: OvFilter, get: (systemId: string, q: Record<string, string>) => Promise<OvPage>): Promise<OvData> {
  const ask = f.board ? [{ id: f.board.systemId }] : systems;
  let shut: unknown = null;
  const parts = await Promise.all(
    ask.map(async (s) => {
      try {
        return { sys: s.id, p: await get(s.id, overviewQuery(f)) };
      } catch (e) {
        if (ask.length > 1 && (statusOf(e) === 403 || statusOf(e) === 404)) {
          shut = e;
          return null;
        }
        throw e;
      }
    }),
  );
  const ok = parts.flatMap((x) => (x ? [x] : []));
  if (!ok.length && shut) throw shut; // เข้าไม่ได้สักระบบ ≠ ไม่มีงาน
  const at = (r: OvRow) => (r.dueAt ? Date.parse(r.dueAt) : Infinity);
  const of = (key: "overdue" | "today") => ({
    n: ok.reduce((n, x) => n + (x.p.totals?.[key === "overdue" ? "late" : "today"] ?? x.p.groups[key]?.length ?? 0), 0),
    rows: ok.flatMap((x) => {
      const ids = new Set(x.p.groups[key]);
      return x.p.rows.filter((r) => ids.has(r.id)).map((r) => ({ ...r, systemId: x.sys }));
    }).sort((a, b) => (at(a) === at(b) ? 0 : at(a) - at(b))),
  });
  const [late, today] = [of("overdue"), of("today")];
  const seen = new Set(ok.flatMap((x) => x.p.boards.map((b) => b.id)));
  const gone = !!f.board && !f.board.id.split(",").some((id) => seen.has(id));
  return { gone, open: ok.reduce((n, x) => n + (x.p.totals?.open ?? x.p.total), 0), late: late.n, today: today.n, lateRows: late.rows, todayRows: today.rows, more: late.rows.length + today.rows.length < late.n + today.n, boards: ok.flatMap((x) => x.p.boards.map((b) => ({ ...b, systemId: x.sys }))) };
}

export function overviewSections(d: OvData, now: number, lang: CalLang): Section[] {
  const rows = (l: OvRow[], today: boolean): Section["rows"] => l.map((r) => ({ id: r.id, title: r.title, sub: [r.boardName, ...r.people].filter(Boolean).join(" · "), chip: today ? taskChip(r.dueAt, now, lang) : rowChip(r.dueAt, null, now, lang), done: false }));
  return [
    { key: "overdue", title: kbTranslate(lang, "overdue"), n: d.late, late: true, rows: rows(d.lateRows, false) },
    { key: "today", title: kbTranslate(lang, "dueToday"), n: d.today, rows: rows(d.todayRows, true) },
  ];
}

// ───────── มุมมองที่บันทึกไว้ ─────────
export type ApiView = { id: string; name: string; scope: string; config: { filters?: Record<string, unknown> } & Record<string, unknown> };
export type SavedView = { id: string; name: string; /** ของฉันเอง = ลบได้ (ของทั้งทีมลบที่หน้าเว็บ) */ mine: boolean; systemId: string; filter: OvFilter; config: Record<string, unknown> };
export const viewConfig = (f: OvFilter): Record<string, unknown> => ({ view: "table", sort: "due", filters: filtersOf(f) });
/** มุมมองจากหน้าเว็บที่กรองด้วยอย่างอื่น (ป้าย คำค้น คอลัมน์ …) แอปแสดงตามนั้นไม่ได้ ⇒ ไม่แสดงในรายการ ดีกว่าแสดงแล้วผลไม่ตรงชื่อ */
export function viewsOf(rows: readonly ApiView[], systemId: string): SavedView[] {
  return rows.flatMap((v) => {
    const f = Object.fromEntries(Object.entries(v.config.filters ?? {}).filter(([, x]) => typeof x === "string" && x)) as Record<string, string>;
    if (!f.assignee && !f.board) return [];
    if (Object.keys(f).some((k) => k !== "assignee" && k !== "board")) return [];
    const filter: OvFilter = { who: f.assignee ? (f.assignee === "me" ? "me" : { userId: f.assignee, name: "" }) : null, board: f.board ? { id: f.board, name: "", systemId } : null, view: { id: v.id, name: v.name } };
    return [{ id: v.id, name: v.name, mine: v.scope === "PRIVATE", systemId, filter, config: v.config }];
  });
}

export type ViewsApi = {
  list(systemId: string): Promise<ApiView[]>;
  save(systemId: string, name: string, config: Record<string, unknown>, key: string): Promise<ApiView>;
  drop(systemId: string, viewId: string, key: string): Promise<unknown>;
};
export type ViewsNotice = { kind: "saved"; view: SavedView } | { kind: "dropped"; view: SavedView } | { kind: "back" } | { kind: "failed"; error: unknown };
type ViewsDeps = { api: ViewsApi; newKey(): string; sleep(ms: number): Promise<void>; onData(l: SavedView[] | null): void; onNotice(n: ViewsNotice): void };

/** null = อ่านไม่ได้ (เน็ต · เซิร์ฟเวอร์ไม่มีคำสั่งนี้) ⇒ จอไม่แสดงทั้งรายการและปุ่มบันทึก */
export class SavedViews {
  private rows: SavedView[] | null = null;
  /** ลบจากจอแล้ว ยังไม่รู้ผลหรือลบสำเร็จ */
  private gone = new Set<string>();
  private keys = new Map<string, string>();
  private queue: Promise<void> = Promise.resolve();
  private seq = 0;
  private alive = true;
  constructor(private readonly deps: ViewsDeps) {}
  setAlive(on: boolean): void {
    this.alive = on;
  }
  private emit(): void {
    if (this.alive) this.deps.onData(this.rows && this.rows.filter((v) => !this.gone.has(v.id)));
  }
  private say(n: ViewsNotice): void {
    if (this.alive) this.deps.onNotice(n);
  }
  /** op views.system.list ทุกระบบ */
  async load(systems: readonly { id: string }[]): Promise<void> {
    const my = ++this.seq;
    const got = await Promise.all(systems.map((s) => this.deps.api.list(s.id).then((l) => viewsOf(l, s.id), () => null)));
    if (my !== this.seq) return; // บันทึก/ลบไประหว่างอ่าน
    const ok = got.flatMap((x) => (x ? [x] : []));
    if (ok.length || !this.rows) this.rows = ok.length ? ok.flat() : null;
    this.emit();
  }
  /** op views.system.create — แผ่นตั้งชื่อค้างจนรู้ผล (โยน error ให้แผ่น) */
  async save(systemId: string, name: string, f: OvFilter, key: string): Promise<SavedView> {
    const v = await this.make(systemId, name, viewConfig(f), key);
    this.say({ kind: "saved", view: v });
    return v;
  }
  private async make(systemId: string, name: string, config: Record<string, unknown>, key: string): Promise<SavedView> {
    const [v] = viewsOf([await sendKeyed(() => this.deps.api.save(systemId, name, config, key), this.deps.sleep)], systemId);
    this.seq++;
    this.rows = [...(this.rows ?? []).filter((x) => x.id !== v!.id), v!];
    this.emit();
    return v!;
  }
  /** op views.delete — หายจากจอทันที ล้ม = กลับมา · ถูกลบไปแล้ว (404) = สำเร็จ */
  drop(v: SavedView): void {
    if (!v.mine || this.gone.has(v.id)) return;
    const key = this.keys.get(v.id) ?? this.deps.newKey();
    this.gone.add(v.id);
    this.seq++;
    this.emit();
    this.say({ kind: "dropped", view: v });
    this.queue = this.queue.then(async () => {
      try {
        await sendKeyed(() => this.deps.api.drop(v.systemId, v.id, key), this.deps.sleep);
        this.keys.delete(v.id);
      } catch (e) {
        if (statusOf(e) === 404) return;
        if (unanswered(e) || inProgress(e)) this.keys.set(v.id, key);
        else this.keys.delete(v.id);
        this.gone.delete(v.id);
        this.emit();
        this.say({ kind: "failed", error: e });
      }
    });
  }
  /** ย้อนการลบ = บันทึกใหม่ด้วยชื่อและตัวกรองเดิม (เซิร์ฟเวอร์ลบถาวร) */
  back(v: SavedView): void {
    const key = this.deps.newKey();
    this.queue = this.queue.then(async () => {
      if (!this.gone.has(v.id)) return; // การลบล้มไปแล้ว ของเดิมยังอยู่
      try {
        await this.make(v.systemId, v.name, v.config, key);
        this.say({ kind: "back" });
      } catch (e) {
        this.say({ kind: "failed", error: e });
      }
    });
  }
}
