// บอร์ดในคลัง (K7e) — รายการบอร์ดที่คนนี้กู้ได้ + คำสั่งกู้ · ไม่แตะ React/เครือข่าย (ข้อสอบ: apps/mobile/qc/kanban-k7e-logic.mjs)
//   ที่เห็น = ผลโหลดล่าสุด + ที่เพิ่งเก็บเอง (`fresh`) − ที่กดกู้ไปแล้ว (`gone`) ⇒ กู้ล้มก็แค่เอาออกจาก gone
//   🔴 ผลที่เริ่มอ่านก่อนกู้/เก็บสำเร็จยังเป็นของเก่า ⇒ ล้าง gone/fresh ได้เมื่อผลที่ **เริ่มอ่านหลังจากนั้น** มาถึงเท่านั้น (`clock`)
//   🔴 เซิร์ฟเวอร์ก่อน K3k ไม่มี boards.archivedList และจับ /boards/archived เป็น "บอร์ดรหัส archived" ⇒ 404 "ไม่พบบอร์ดนี้" = ไม่มีคำสั่ง · 404 แบบอื่น (ตัวกลางตอบแทน) = ยังไม่รู้ ถามใหม่ครั้งถัดไป
//   ผลล้มถึงผู้ใช้เสมอ: จออยู่ข้างหน้า = แถบ · ไม่อยู่ = ส่งต่อ (`onLate`)
import { blockOf, type Block } from "./gate";
import { codeOf, inProgress, sendKeyed, statusOf, unanswered } from "./net";

export type ShelfRef = { id: string; name: string; systemId: string };
/** `at`/`by` null = เซิร์ฟเวอร์ไม่รู้ · `cards` = การ์ดที่ยังใช้งานอยู่ในบอร์ด */
export type ShelfBoard = ShelfRef & { at: string | null; by: string | null; cards: number };
export type ShelfApi = {
  systems(): Promise<{ id: string; label: string }[]>;
  list(systemId: string): Promise<Omit<ShelfBoard, "systemId">[]>;
  restore(systemId: string, boardId: string, key: string): Promise<unknown>;
};
export type ShelfNotice =
  | { kind: "working"; board: ShelfRef }
  | { kind: "back"; board: ShelfRef }
  /** ล้ม · again = เพราะเน็ต/เซิร์ฟเวอร์ ลองอีกครั้งได้ */
  | { kind: "failed"; board: ShelfRef; error: unknown; again: boolean }
  /** โหลดใหม่ไม่ได้ (ของเดิมยังอยู่บนจอ) */
  | { kind: "stale"; error: unknown }
  /** ผลไปขึ้นที่จออื่นแล้ว: เอาแถบ "กำลังกู้" ออก */
  | { kind: "moved"; board: ShelfRef };
/** rows null = ยังไม่รู้ · blocked = ทุกระบบปฏิเสธ/ไม่มีคำสั่ง */
export type ShelfData = { systems: { id: string; label: string }[] | null; rows: ShelfBoard[] | null; error: unknown | null; blocked: Block | null; /** บอร์ดที่กำลังรอผลการกู้ */ busy: readonly string[] };
export type ShelfDeps = {
  api: ShelfApi;
  /** จอนี้ดูระบบเดียว · ไม่มี = ทุกระบบของร้าน */
  only?: string | null;
  newKey(): string;
  sleep(ms: number): Promise<void>;
  /** จอนี้อยู่ข้างหน้าผู้ใช้ไหม */
  front(): boolean;
  /** ระบบที่เคยถูกปฏิเสธในรอบที่เปิดแอปนี้ · "*" = ทั้งร้าน (ไม่มีคำสั่ง/ขาดสิทธิ์ระดับร้าน) */
  shut(systemId: string): Block | null;
  onShut(systemId: string, why: Block): void;
  onData(d: ShelfData): void;
  onNotice(n: ShelfNotice): void;
  onLate(n: Extract<ShelfNotice, { kind: "failed" }>): void;
  onWritten(boardId: string): void;
};
/** คำตอบของ boards.get ในเซิร์ฟเวอร์ก่อน K3k (KanbanNotFoundError) */
const oldServer = (e: unknown): boolean => statusOf(e) === 404 && codeOf(e) === "not_found" && (e as { detail?: unknown }).detail === "ไม่พบบอร์ดนี้";
export const shelfBlock = (e: unknown): Block | null => (oldServer(e) ? "missing" : blockOf(e));

export class ShelfStore {
  data: ShelfData = { systems: null, rows: null, error: null, blocked: null, busy: [] };
  private base: ShelfBoard[] | null = null;
  private fresh = new Map<string, { board: ShelfBoard; at: number }>();
  /** null = ยังไม่รู้ผล */
  private gone = new Map<string, number | null>();
  /** ส่งแล้วไม่รู้ผล — กดซ้ำใช้คีย์เดิม */
  private keys = new Map<string, string>();
  private clock = 0;
  private seq = 0;
  private alive = true;
  constructor(private readonly deps: ShelfDeps) {}

  setAlive(on: boolean): void {
    this.alive = on;
  }
  private emit(more: Partial<ShelfData> = {}): void {
    const all = [...[...this.fresh.values()].map((x) => x.board).filter((b) => !this.base?.some((y) => y.id === b.id)), ...(this.base ?? [])];
    this.data = { ...this.data, ...more, rows: this.base || all.length ? all.filter((b) => !this.gone.has(b.id)) : null, busy: [...this.gone].flatMap(([id, t]) => (t === null ? [id] : [])) };
    if (this.alive) this.deps.onData(this.data);
  }

  /** op boards.archivedList ของทุกระบบ · `quiet` = ไม่ได้มาจากการกดของผู้ใช้ */
  async load(quiet = false): Promise<void> {
    const my = ++this.seq;
    const at = ++this.clock;
    const rows: ShelfBoard[] = [];
    let systems: { id: string; label: string }[];
    let why: Block | null = null;
    let open = 0;
    // รู้แล้วว่าปิด = ไม่ถามอะไรเลย แม้แต่รายการระบบ (หน้าแรกถูกสร้างใหม่บ่อย)
    const shut = this.deps.shut(this.deps.only ?? "*");
    if (shut) return this.emit({ error: null, blocked: shut });
    try {
      systems = this.data.systems ?? (await this.deps.api.systems());
      const lists = await Promise.all(
        systems.map(async (s) => {
          const old = this.deps.shut(s.id);
          if (old) return { why: old };
          try {
            return { rows: await this.deps.api.list(s.id) };
          } catch (e) {
            const no = shelfBlock(e);
            if (!no) throw e;
            this.deps.onShut(s.id, no);
            return { why: no };
          }
        }),
      );
      lists.forEach((l, i) => {
        if (l.rows) {
          open++;
          rows.push(...l.rows.map((b) => ({ ...b, systemId: systems[i]!.id })));
        } else why ??= l.why!;
      });
    } catch (e) {
      if (!this.alive || my !== this.seq) return;
      if (!this.base) this.emit({ error: e });
      else if (!quiet) this.deps.onNotice({ kind: "stale", error: e });
      return;
    }
    if (!this.alive || my !== this.seq) return;
    if (systems.length && !open) return this.emit({ systems, error: null, blocked: why });
    for (const [id, t] of this.gone) if (t !== null && at > t) this.gone.delete(id);
    for (const [id, x] of this.fresh) if (at > x.at) this.fresh.delete(id);
    // ไม่อยู่ในคลังแล้ว = ครั้งนั้นสำเร็จ · ถูกเก็บใหม่ทีหลังต้องเป็นคีย์ใหม่
    for (const id of this.keys.keys()) if (!rows.some((b) => b.id === id)) this.keys.delete(id);
    this.base = rows;
    this.emit({ systems, error: null, blocked: null });
  }

  /** เพิ่งเก็บบอร์ดนี้เอง: ขึ้นรายการทันทีระหว่างรอผลโหลด */
  add(board: ShelfBoard): void {
    this.gone.delete(board.id);
    this.fresh.set(board.id, { board, at: ++this.clock });
    this.emit();
  }

  /** op boards.restore — แถวหายทันที ล้มแล้วกลับมา · บอร์ดเดิมที่ยังรอผล = คำสั่งเดิม */
  restore(b: ShelfRef): void {
    const board: ShelfRef = { id: b.id, name: b.name, systemId: b.systemId };
    if (this.gone.get(b.id) === null) return;
    const key = this.keys.get(b.id) ?? this.deps.newKey();
    this.gone.set(b.id, null);
    this.emit();
    if (this.alive) this.deps.onNotice({ kind: "working", board });
    void sendKeyed(() => this.deps.api.restore(b.systemId, b.id, key), this.deps.sleep)
      .then(
        () => {
          this.keys.delete(b.id);
          this.gone.set(b.id, ++this.clock);
          this.emit();
          this.deps.onWritten(b.id);
          if (this.alive) this.deps.onNotice({ kind: "back", board });
        },
        (e: unknown) => {
          const lost = unanswered(e) || inProgress(e);
          this.gone.delete(b.id);
          if (lost) this.keys.set(b.id, key);
          else this.keys.delete(b.id);
          this.emit();
          if (lost) this.deps.onWritten(b.id); // อาจกู้ไปแล้วแต่คำตอบไม่ถึง
          if (this.seq) void this.load(true); // จอที่มีรายการ: ดูของจริง (บทบาทเปลี่ยน · บอร์ดถูกกู้ไปแล้ว)
          const s = statusOf(e);
          const n: Extract<ShelfNotice, { kind: "failed" }> = { kind: "failed", board, error: e, again: lost || (s !== null && (s >= 500 || s === 429)) };
          if (this.alive && this.deps.front()) this.deps.onNotice(n);
          else {
            if (this.alive) this.deps.onNotice({ kind: "moved", board });
            this.deps.onLate(n);
          }
        },
      )
      .catch(() => {});
  }
}

// ───────── ส่งข่าว "เพิ่งเก็บบอร์ด" จากจอตั้งค่าไปหน้าแรก ─────────
/** `mine` = คำสั่งนี้เป็นตัวที่เก็บจริง (มีคนเก็บไปก่อนแล้ว = ไม่มีปุ่มย้อนกลับ ไม่ย้อนของเขา) */
export type ShelfNews = { board: ShelfBoard; mine: boolean };
export const NEWS_MS = 5 * 60_000;
let news: { owner: string; at: number; x: ShelfNews } | null = null;
export const leaveNews = (owner: string, x: ShelfNews, at = Date.now()): void => void (news = { owner, at, x });
export function takeNews(owner: string, now = Date.now()): ShelfNews | null {
  if (news?.owner !== owner) return null;
  const { at, x } = news;
  news = null;
  return now - at > NEWS_MS ? null : x;
}
