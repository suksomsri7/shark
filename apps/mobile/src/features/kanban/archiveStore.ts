// ตัวเก็บสถานะของคลังเก็บของบอร์ดหนึ่งใบ — ไม่แตะ React/เครือข่าย (ข้อสอบ: apps/mobile/qc/kanban-k5c-logic.mjs)
//   จอ = ผลที่โหลดล่าสุด − แถวที่กดกู้คืนไปแล้ว (`gone`) ⇒ ล้มก็แค่เอาออกจาก gone
//   🔴 ผลที่อ่านก่อนกู้คืนสำเร็จยังมีแถวนั้นอยู่ ⇒ แถวออกจาก `gone` ได้เมื่อผลที่ **เริ่มอ่านหลังกู้สำเร็จ** มาถึงเท่านั้น
import type { BoardFetch } from "./boardStore";
import { Lookup, type LookDeps } from "./lookup";
import { codeOf, sendKeyed, statusOf } from "./net";

export type ArchCard = { id: string; title: string; at: string | null; by: string | null; column: string | null };
export type ArchColumn = { id: string; name: string; at: string | null; cards: number };
export type ArchRows = { cards: ArchCard[]; columns: ArchColumn[] };
export type ArchData = { board: string; q: string; busy: boolean; rows: ArchRows | null; error: unknown | null; /** กู้คืนได้ไหม: การ์ด = ผู้แก้ไข · คอลัมน์ = ผู้ดูแลบอร์ด */ can: { cards: boolean; columns: boolean } };
export type ArchNotice = { kind: "cardBack"; col: string | null } | { kind: "columnBack" } | { kind: "denied"; what: "cards" | "columns" } | { kind: "failed"; error: unknown };
export type ArchApi = {
  board(): Promise<BoardFetch>;
  list(q: string, signal: AbortSignal): Promise<ArchRows>;
  restoreCard(id: string, key: string): Promise<{ columnId?: string }>;
  restoreColumn(id: string, key: string): Promise<unknown>;
};
export type ArchDeps = { api: ArchApi; newKey(): string; sleep(ms: number): Promise<void>; after: LookDeps<string, ArchRows>["after"]; onData(d: ArchData): void; onNotice(n: ArchNotice): void; onWritten(): void };

export class ArchiveStore {
  data: ArchData = { board: "", q: "", busy: false, rows: null, error: null, can: { cards: false, columns: false } };
  private readonly look: Lookup<string, { rows: ArchRows; at: number }>;
  private info: BoardFetch | null = null;
  private denied = { cards: false, columns: false };
  private alive = true;
  private clock = 0;
  /** id → เวลาที่กู้สำเร็จ (null = ยังไม่รู้ผล) */
  private gone = new Map<string, number | null>();

  constructor(private readonly deps: ArchDeps) {
    this.look = new Lookup({
      after: deps.after,
      run: async (q, signal) => {
        const at = ++this.clock;
        return { rows: await deps.api.list(q, signal), at };
      },
      onState: (s) => {
        if (s.result) for (const [id, t] of this.gone) if (t !== null && s.result.at > t) this.gone.delete(id);
        this.emit();
      },
    });
  }
  setAlive(on: boolean): void {
    this.alive = on;
    if (!on) this.look.cancel();
  }
  private emit(): void {
    if (!this.alive) return;
    const s = this.look.state;
    const left = <T extends { id: string }>(l: T[]) => l.filter((x) => !this.gone.has(x.id));
    const role = this.info?.role;
    this.data = {
      board: this.info?.name ?? "",
      q: s.q ?? "",
      busy: s.busy,
      rows: s.result && { cards: left(s.result.rows.cards), columns: left(s.result.rows.columns) },
      error: s.error,
      can: { cards: (role === "EDITOR" || role === "ADMIN") && !this.denied.cards, columns: role === "ADMIN" && !this.denied.columns },
    };
    this.deps.onData(this.data);
  }

  /** op boards.archived + boards.get (ชื่อ บทบาท คอลัมน์) — อ่านบทบาทไม่ได้ = ดูได้อย่างเดียว */
  async load(): Promise<void> {
    const board = this.deps.api.board().then(
      (b) => {
        this.info = b;
        this.emit();
      },
      () => {},
    );
    if (this.look.state.q === null || this.look.state.error !== null) this.look.ask(this.look.state.q ?? "");
    else await this.look.again();
    await board;
  }
  find(q: string, delay: number): void {
    if (q.trim() === (this.look.state.q ?? "")) return;
    this.look.ask(q.trim(), delay);
  }
  async refresh(): Promise<void> {
    await this.look.again();
  }

  private restore(what: "cards" | "columns", id: string, send: (key: string) => Promise<ArchNotice>): void {
    if (!this.data.can[what] || this.gone.has(id)) return;
    const key = this.deps.newKey();
    this.gone.set(id, null);
    this.emit();
    void sendKeyed(() => send(key), this.deps.sleep)
      .then(
        (n) => {
          this.gone.set(id, ++this.clock);
          this.deps.onWritten();
          if (this.alive) this.deps.onNotice(n);
        },
        (e) => {
          this.gone.delete(id);
          if (statusOf(e) === 403) {
            if (codeOf(e) === "scope_missing") this.denied[what] = true;
            else this.denied = { cards: true, columns: true };
          }
          if (this.alive) this.deps.onNotice(statusOf(e) === 403 ? { kind: "denied", what } : { kind: "failed", error: e });
          if (this.alive) void this.look.again(); // อาจกู้ไปแล้วแต่คำตอบไม่ถึง
        },
      )
      .finally(() => this.emit());
  }
  /** op cards.restore — กลับท้ายคอลัมน์เดิม (คอลัมน์เดิมไม่อยู่ = คอลัมน์แรก) */
  restoreCard(id: string): void {
    this.restore("cards", id, async (key) => {
      const r = await this.deps.api.restoreCard(id, key);
      return { kind: "cardBack", col: this.info?.columns.find((x) => x.id === r.columnId)?.name ?? null };
    });
  }
  /** op columns.restore — กลับมาท้ายบอร์ด */
  restoreColumn(id: string): void {
    this.restore("columns", id, async (key) => {
      await this.deps.api.restoreColumn(id, key);
      return { kind: "columnBack" };
    });
  }
}
