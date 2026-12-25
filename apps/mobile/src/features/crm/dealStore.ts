// สถานะของดีลรายตัว: ย้ายขั้น · ติ๊กงานเสร็จ · จดโน้ต — ล้วน ไม่แตะ React
//   ติ๊กเสร็จ: ระบบไม่มีคำสั่งเปิดงานกลับ ⇒ ขึ้นจอทันที แล้วส่ง activities.complete เมื่อแถบย้อนกลับหมดเวลา/ถูกแทน/ออกจากจอ (`commitTick`)
//   🔴 งานที่รอส่งมีได้ทีละงาน = งานที่แถบย้อนกลับบนจอพูดถึงอยู่
import { Live } from "./live";
import type { Stage } from "./model";
import { Moves, type Ask, type MoveBody, type MoveNotice } from "./moves";
import { sendKeyed } from "./net";

export type Task = { id: string; title: string; at: string | null };
export type Deal = {
  id: string;
  title: string;
  valueSatang: number;
  stageId: string;
  stages: Stage[];
  contact: { id: string; name: string };
  company: string | null;
  nextStep: string | null;
  /** YYYY-MM-DD */
  closeAt: string | null;
  owner: string | null;
  lines: number;
  moves: number;
  lostReason: string | null;
};
/** tasks null = คนนี้ไม่มีสิทธิ์อ่านงาน */
export type DealFetch = { deal: Deal; tasks: Task[] | null };
export type DealData = DealFetch & { canMove: boolean; canTick: boolean; canNote: boolean; done: ReadonlySet<string>; now: number };
export type DealNotice = MoveNotice | { kind: "ticked"; taskId: string } | { kind: "noted" } | { kind: "cannot"; what: "tick" | "note" };

export type DealDeps = {
  open(): Promise<DealFetch>;
  send(dealId: string, body: MoveBody, key: string): Promise<unknown>;
  complete(taskId: string, key: string): Promise<unknown>;
  note(body: string, key: string): Promise<unknown>;
  missingOf(e: unknown): string[];
  isDenied(e: unknown): boolean;
  newKey(): string;
  nowMs(): number;
  sleep(ms: number): Promise<void>;
  onData(d: DealData): void;
  onNotice(n: DealNotice): void;
  onAsk(a: Ask): void;
  onLoadError(e: unknown | null): void;
  onWritten(): void;
  /** จอปิดไปแล้วแต่คำสั่งเพิ่งล้ม */
  onLate(what: "tick" | "note", title: string): void;
};

export class DealStore {
  data: DealData | null = null;
  readonly live: Live<DealFetch>;
  readonly moves: Moves;
  private base: DealFetch | null = null;
  private done = new Set<string>();
  private wait: { id: string; key: string } | null = null;
  private off = { tick: false, note: false };

  constructor(private readonly deps: DealDeps) {
    this.live = new Live<DealFetch>({
      fetch: () => deps.open(),
      sleep: deps.sleep,
      accept: (v) => {
        this.base = v;
        const left = new Set((v.tasks ?? []).map((x) => x.id));
        for (const id of this.done) if (!left.has(id)) this.done.delete(id);
        deps.onLoadError(null);
        this.put();
      },
      fail: (e, first, quiet) => {
        if (first) deps.onLoadError(e);
        else if (!quiet) deps.onNotice({ kind: "failed", error: e });
      },
    });
    this.moves = new Moves({
      send: deps.send,
      newKey: deps.newKey,
      sleep: deps.sleep,
      missingOf: deps.missingOf,
      changed: () => this.live.whenIdle(() => this.put()),
      confirmed: (op) => {
        if (this.base) this.base = { ...this.base, deal: { ...this.base.deal, stageId: op.to.id } };
        deps.onWritten();
      },
      notice: (n) => this.live.whenIdle(() => deps.onNotice(n)),
      ask: (a) => this.live.whenIdle(() => deps.onAsk(a)),
      denied: () => this.live.whenIdle(() => this.put()),
      begin: () => this.live.begin(),
      end: () => this.live.end(),
      stageOf: () => this.stageId(),
    });
  }

  private stageId(): string | null {
    return this.moves.ops[this.moves.ops.length - 1]?.to.id ?? this.base?.deal.stageId ?? null;
  }
  private put(): void {
    const b = this.base;
    if (!b) return;
    this.data = { deal: { ...b.deal, stageId: this.stageId()! }, tasks: b.tasks, canMove: !this.moves.off, canTick: !this.off.tick, canNote: !this.off.note, done: new Set(this.done), now: this.deps.nowMs() };
    this.deps.onData(this.data);
  }

  move(toStageId: string): void {
    const d = this.data?.deal;
    const from = d?.stages.find((x) => x.id === d.stageId);
    const to = d?.stages.find((x) => x.id === toStageId);
    if (d && from && to) this.moves.move({ deal: { id: d.id, title: d.title }, from, to });
  }

  /** แตะวงกลม: ยังไม่เสร็จ = เสร็จ (รอส่ง) · เพิ่งติ๊กและยังไม่ส่ง = เอาออก */
  tick(taskId: string): void {
    if (this.wait?.id === taskId) return this.untick();
    if (this.off.tick || this.done.has(taskId)) return;
    this.commitTick();
    this.wait = { id: taskId, key: this.deps.newKey() };
    this.done.add(taskId);
    this.put();
    this.deps.onNotice({ kind: "ticked", taskId });
  }
  untick(): void {
    if (!this.wait) return;
    this.done.delete(this.wait.id);
    this.wait = null;
    this.put();
    this.deps.onNotice({ kind: "undone" });
  }
  /** op activities.complete — เรียกเมื่อแถบย้อนกลับหมดเวลา/ถูกแทน · ออกจากจอ · แอปไปเบื้องหลัง */
  commitTick(): void {
    const w = this.wait;
    if (!w) return;
    this.wait = null;
    this.live.begin();
    sendKeyed(() => this.deps.complete(w.id, w.key), this.deps.sleep)
      .then(() => this.deps.onWritten())
      .catch((e: unknown) => {
        this.done.delete(w.id);
        if (!this.live.alive) return this.deps.onLate("tick", this.base?.deal.title ?? "");
        const no = this.deps.isDenied(e);
        if (no) this.off.tick = true;
        this.put();
        this.deps.onNotice(no ? { kind: "cannot", what: "tick" } : { kind: "failed", error: e });
      })
      .finally(() => this.live.end());
  }

  /** op activities.log (NOTE) — ล้ม = โยนให้ช่องพิมพ์คืนข้อความ */
  async note(body: string, key: string): Promise<void> {
    this.live.begin();
    try {
      await sendKeyed(() => this.deps.note(body, key), this.deps.sleep);
      if (this.live.alive) this.deps.onNotice({ kind: "noted" });
    } catch (e) {
      if (!this.live.alive) this.deps.onLate("note", this.base?.deal.title ?? "");
      else if (this.deps.isDenied(e)) {
        this.off.note = true;
        this.put();
        this.deps.onNotice({ kind: "cannot", what: "note" });
      } else this.deps.onNotice({ kind: "failed", error: e });
      throw e;
    } finally {
      this.live.end();
    }
  }
}
