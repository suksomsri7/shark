// ตัวเก็บสถานะของคลังเก็บของบอร์ดหนึ่งใบ — ไม่แตะ React/เครือข่าย (ข้อสอบ: apps/mobile/qc/kanban-k5c-logic.mjs)
//   จอ = ผลที่โหลดล่าสุด − แถวที่กดกู้คืนไปแล้ว (`gone`) ⇒ ล้มก็แค่เอาออกจาก gone
//   🔴 ผลที่อ่านก่อนกู้คืนสำเร็จยังมีแถวนั้นอยู่ ⇒ แถวออกจาก `gone` ได้เมื่อผลที่ **เริ่มอ่านหลังกู้สำเร็จ** มาถึงเท่านั้น
//   🔴 กู้คืนส่งทีละคำสั่งตามลำดับ (`queue` การ์ดและคอลัมน์คิวเดียวกัน): เซิร์ฟเวอร์อ่านตำแหน่งท้ายสุดนอกธุรกรรม ส่งพร้อมกัน = ตำแหน่งชนกัน (คำขอใน K5c-notes)
import type { BoardFetch } from "./boardStore";
import { Lookup, type LookDeps } from "./lookup";
import { codeOf, inProgress, sendKeyed, statusOf, unanswered } from "./net";

export type ArchCard = { id: string; title: string; at: string | null; by: string | null; column: string | null };
export type ArchColumn = { id: string; name: string; at: string | null; cards: number };
export type ArchRows = { cards: ArchCard[]; columns: ArchColumn[] };
export type ArchData = { board: string; q: string; busy: boolean; rows: ArchRows | null; error: unknown | null; /** กู้คืนได้ไหม: การ์ด = ผู้แก้ไข · คอลัมน์ = ผู้ดูแลบอร์ด */ can: { cards: boolean; columns: boolean } };
export type ArchNotice = { kind: "cardBack"; col: string | null } | { kind: "columnBack" } | { kind: "denied"; what: "cards" | "columns" } | { kind: "failed"; error: unknown; /** จำนวนแถวที่ยังไม่ได้กู้คืนในคิวนี้ */ n: number };
export type ArchApi = {
  board(): Promise<BoardFetch>;
  list(q: string, signal: AbortSignal): Promise<ArchRows>;
  restoreCard(id: string, key: string): Promise<{ columnId?: string }>;
  restoreColumn(id: string, key: string): Promise<unknown>;
};
export type ArchDeps = { api: ArchApi; newKey(): string; sleep(ms: number): Promise<void>; after: LookDeps<string, ArchRows>["after"]; onData(d: ArchData): void; onNotice(n: ArchNotice): void; onWritten(): void };

class Dropped extends Error {}

export class ArchiveStore {
  data: ArchData = { board: "", q: "", busy: false, rows: null, error: null, can: { cards: false, columns: false } };
  private readonly look: Lookup<string, { rows: ArchRows; at: number }>;
  private info: BoardFetch | null = null;
  private denied = { cards: false, columns: false };
  private alive = true;
  private clock = 0;
  /** id → เวลาที่กู้สำเร็จ (null = ยังไม่รู้ผล) */
  private gone = new Map<string, number | null>();
  /** คีย์ของแถวที่ส่งแล้วไม่รู้ผล — แตะซ้ำใช้คีย์เดิม เซิร์ฟเวอร์ไม่กู้ซ้ำ */
  private keys = new Map<string, string>();
  private queue: Promise<void> = Promise.resolve();
  /** คำสั่งที่เข้าคิวก่อนเน็ตหลุดไม่ส่งต่อ */
  private gen = 0;
  /** ในคิวรวมตัวที่กำลังส่ง · failed = ที่ล้มไปแล้วในคิวรอบนี้ */
  private waiting = 0;
  private failed = 0;

  constructor(private readonly deps: ArchDeps) {
    this.look = new Lookup({
      after: deps.after,
      run: async (q, signal) => {
        const at = ++this.clock;
        return { rows: await deps.api.list(q, signal), at };
      },
      onState: (s) => {
        if (s.result) for (const [id, t] of this.gone) if (t !== null && s.result.at > t) this.gone.delete(id);
        // ไม่อยู่ในคลังแล้ว = ครั้งนั้นสำเร็จ · ถูกเก็บใหม่ทีหลังต้องเป็นคีย์ใหม่
        if (s.result && s.q === "") for (const id of this.keys.keys()) if (![...s.result.rows.cards, ...s.result.rows.columns].some((x) => x.id === id)) this.keys.delete(id);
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
    const v = this.info?.viewerCan;
    this.data = {
      board: this.info?.name ?? "",
      q: s.q ?? "",
      busy: s.busy,
      rows: s.result && { cards: left(s.result.rows.cards), columns: left(s.result.rows.columns) },
      error: s.error,
      can: { cards: (role === "EDITOR" || role === "ADMIN") && v?.restoreCard !== false && !this.denied.cards, columns: role === "ADMIN" && v?.restoreColumn !== false && !this.denied.columns },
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

  /** แถวหายทันที · ส่งทีละคำสั่ง · ล้มกลางคิว = แถวที่ยังไม่สำเร็จกลับมา · ข้อความล้มไม่ถูกข้อความสำเร็จของแถวถัดไปทับ */
  private restore(what: "cards" | "columns", id: string, send: (key: string) => Promise<ArchNotice>): void {
    if (!this.data.can[what] || this.gone.has(id)) return;
    const key = this.keys.get(id) ?? this.deps.newKey();
    const gen = this.gen;
    const say = (n: ArchNotice) => {
      if (this.alive) this.deps.onNotice(n);
    };
    this.gone.set(id, null);
    this.waiting++;
    this.emit();
    this.queue = this.queue.then(async () => {
      try {
        if (gen !== this.gen || this.denied[what]) throw new Dropped();
        const n = await sendKeyed(() => send(key), this.deps.sleep);
        this.keys.delete(id);
        this.gone.set(id, ++this.clock);
        this.deps.onWritten();
        if (!this.failed) say(n);
      } catch (e) {
        this.gone.delete(id);
        this.failed++;
        if (!(e instanceof Dropped) && (unanswered(e) || inProgress(e))) this.keys.set(id, key);
        else if (!(e instanceof Dropped)) this.keys.delete(id);
        if (statusOf(e) === 403) {
          if (codeOf(e) === "scope_missing") this.denied[what] = true;
          else this.denied = { cards: true, columns: true };
          say({ kind: "denied", what });
        } else if (!(e instanceof Dropped)) {
          const lost = unanswered(e);
          if (lost) this.gen++; // เน็ตตาย: ที่ค้างคิวไม่ต้องรอหมดเวลาทีละแถว
          say({ kind: "failed", error: e, n: this.failed + (lost ? this.waiting - 1 : 0) });
        }
      } finally {
        if (--this.waiting === 0) {
          if (this.failed && this.alive) void this.look.again(); // อาจกู้ไปแล้วแต่คำตอบไม่ถึง
          this.failed = 0;
        }
        this.emit();
      }
    });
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
