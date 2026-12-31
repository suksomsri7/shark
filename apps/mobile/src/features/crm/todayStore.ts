// สถานะของแท็บ "วันนี้": งานเลยกำหนด · งานวันนี้ · ลูกค้าใหม่ที่ยังไม่ได้ติดต่อ + ติ๊กเสร็จแบบหน่วงส่ง 5 วินาที — ล้วน ไม่แตะ React
//   ติ๊กเสร็จ: ระบบไม่มีคำสั่งเปิดงานกลับ ⇒ ขึ้นจอทันที แล้วส่ง activities.complete เมื่อแถบย้อนกลับหมดเวลา/ถูกแทน/ออกจากจอ/แอปไปเบื้องหลังจริง
//   🔴 งานที่รอส่งมีได้ทีละงาน (กลไกเดียวกับ dealStore.ts)
import { Live } from "./live";
import { sendKeyed, unsureOf } from "./net";
import { allowed, type ActCan } from "./viewerCan";
import type { Lead, TodayTask } from "./wire";

export type TodayLoad = { overdue: TodayTask[]; today: TodayTask[]; moreOverdue: boolean; moreToday: boolean; leads: Lead[]; moreLeads: boolean; /** ธงสิทธิ์ · ไม่มี = เซิร์ฟเวอร์รุ่นก่อน */ can?: ActCan };
export type TodayData = TodayLoad & { canTick: boolean; /** เพิ่มงานติดตามได้ */ canAdd: boolean; done: ReadonlySet<string>; now: number };
export type TodayNotice = { kind: "ticked"; taskId: string } | { kind: "undone" } | { kind: "cannot" } | { kind: "failed"; error: unknown; wrote?: true };

/** เลขบนแท็บ "วันนี้" = งานเลยกำหนด + งานวันนี้ ที่ยังไม่ได้ติ๊ก (ตามคำตอบของเซิร์ฟเวอร์) */
export const countOf = (d: Pick<TodayData, "overdue" | "today" | "done">): number => [...d.overdue, ...d.today].filter((x) => !d.done.has(x.id)).length;
/** มีงานเกินที่ดึงมา (100 ใบ) ⇒ เลขต่อท้ายด้วย + */
export const countText = (d: Pick<TodayData, "overdue" | "today" | "done" | "moreOverdue" | "moreToday">): string => {
  const n = countOf(d);
  return n === 0 ? "" : `${n}${d.moreOverdue || d.moreToday ? "+" : ""}`;
};

export type TodayDeps = {
  open(): Promise<TodayLoad>;
  complete(taskId: string, key: string): Promise<unknown>;
  isDenied(e: unknown): boolean;
  newKey(): string;
  nowMs(): number;
  sleep(ms: number): Promise<void>;
  onData(d: TodayData): void;
  onNotice(n: TodayNotice): void;
  onLoadError(e: unknown | null): void;
  /** ติ๊กสำเร็จที่เซิร์ฟเวอร์ — จอดีล/ลูกค้าที่เปิดค้างไว้ต้องโหลดใหม่ */
  onWritten(): void;
  /** จอนี้ถูกจออื่นบังอยู่ (ยังไม่ถูกถอด) — แถบของจอนี้ไม่มีใครเห็น */
  hidden(): boolean;
  /** จอปิด/ถูกบังไปแล้วแต่คำสั่งเพิ่งล้ม */
  onLate(title: string, unsure: boolean): void;
};

export class TodayStore {
  data: TodayData | null = null;
  readonly live: Live<TodayLoad>;
  private base: TodayLoad | null = null;
  private done = new Set<string>();
  private wait: { id: string; key: string; title: string } | null = null;
  private off = false;

  constructor(private readonly deps: TodayDeps) {
    this.live = new Live<TodayLoad>({
      fetch: () => deps.open(),
      sleep: deps.sleep,
      accept: (v) => {
        this.base = v;
        const left = new Set([...v.overdue, ...v.today].map((x) => x.id));
        for (const id of this.done) if (!left.has(id)) this.done.delete(id);
        deps.onLoadError(null);
        this.put();
      },
      fail: (e, first, quiet) => {
        if (first || !this.base) deps.onLoadError(e);
        else if (!quiet) deps.onNotice({ kind: "failed", error: e });
      },
    });
  }

  private put(): void {
    const b = this.base;
    if (!b) return;
    this.data = { ...b, canTick: !this.off && allowed(b.can?.complete), canAdd: allowed(b.can?.create), done: new Set(this.done), now: this.deps.nowMs() };
    this.deps.onData(this.data);
  }
  private titleOf(id: string): string {
    return [...(this.base?.overdue ?? []), ...(this.base?.today ?? [])].find((x) => x.id === id)?.title ?? "";
  }

  /** แตะวงกลม: ยังไม่เสร็จ = เสร็จ (รอส่ง) · เพิ่งติ๊กและยังไม่ส่ง = เอาออก */
  tick(taskId: string): void {
    if (this.wait?.id === taskId) return this.untick();
    if (this.off || this.done.has(taskId)) return;
    this.commitTick();
    this.wait = { id: taskId, key: this.deps.newKey(), title: this.titleOf(taskId) };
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
  /** แอปเปลี่ยนสถานะ · คืน true = ส่งงานที่ติ๊กไปแล้ว ⇒ ต้องเก็บแถบย้อนกลับ
   *  🔴 iOS แจ้ง "inactive" แค่ดึงศูนย์แจ้งเตือนลงมา — ยังไม่ได้ออกจากแอป ห้ามส่ง */
  onApp(state: string): boolean {
    if (state === "active") void this.live.load(true);
    return state === "background" && this.commitTick();
  }
  /** op activities.complete — เรียกเมื่อแถบย้อนกลับหมดเวลา/ถูกแทน · ออกจากจอ · แอปไปเบื้องหลัง · คืน true = เพิ่งส่ง */
  commitTick(): boolean {
    const w = this.wait;
    if (!w) return false;
    this.wait = null;
    this.live.begin();
    sendKeyed(() => this.deps.complete(w.id, w.key), this.deps.sleep)
      .then(() => this.deps.onWritten())
      .catch((e: unknown) => {
        this.done.delete(w.id);
        const no = this.deps.isDenied(e);
        if (no) this.off = true;
        if (this.live.alive) this.put();
        if (!this.live.alive || this.deps.hidden()) return this.deps.onLate(w.title, unsureOf(e));
        this.deps.onNotice(no ? { kind: "cannot" } : { kind: "failed", error: e, wrote: true });
      })
      .finally(() => this.live.end());
    return true;
  }
}
