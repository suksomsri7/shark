// ที่เก็บของจอปฏิทิน/ไทม์ไลน์ (K7d) — โหลดทีละช่วง · ตั้งวันแล้วขึ้นจอทันที ล้มแล้วกลับ · ย้อนกลับ — ไม่แตะ React/เครือข่าย (ข้อสอบ: apps/mobile/qc/kanban-k7d-logic.mjs)
//   ที่เห็น = ข้อมูลของเซิร์ฟเวอร์ (ช่วงละก้อน) + ที่สำเร็จแล้วแต่ยังไม่ได้อ่านใหม่ (`sure`) + ที่ยังรอผล (`wait`)
//   🔴 คำตอบของช่วงเก่าที่มาช้าไม่มีวันขึ้นจอ (`seq`) · คำตอบที่คาบเกี่ยวกับการเขียนทิ้งแล้วถามใหม่ (`writes`)
//   🔴 ปุ่มย้อนกลับขึ้นหลังรู้ผลว่าสำเร็จเท่านั้น (ระหว่างรอไม่มีปุ่มที่ดูเหมือนยกเลิกคำสั่งได้) · ผลล้มถึงผู้ใช้เสมอ: จออยู่ข้างหน้า = แถบ · ไม่อยู่ = ส่งต่อ (`onLate`)
import { inProgress, isUnknownOp, RESYNC_MS, sendKeyed, statusOf, unanswered } from "./net";

export type Dates = { startAt?: string | null; dueAt?: string | null };
/** หนึ่งการตั้งวัน · `was` = ค่าเดิมที่จอเห็น · `ask` = จอไม่รู้ค่าเดิมแน่ (ใบที่ "ยังไม่กำหนดวัน" อาจเป็นใบสะท้อน) ถามการ์ดก่อนส่ง */
export type Edit = { cardId: string; title: string; to: Dates; was: Dates; ask?: boolean };
/** ของจริงของการ์ดก่อนเขียน (cards.get · ใบสะท้อน = ค่าของต้นฉบับ) */
export type Truth = { startAt: string | null; dueAt: string | null; mirror: boolean };
export type PlanNotice =
  | { kind: "set"; undo: Edit }
  | { kind: "undone" }
  /** งานจากบอร์ดอื่น: ตั้งวันจากที่นี่จะไปทับวันของต้นฉบับ — ไม่ได้ส่งอะไร */
  | { kind: "mirror"; edit: Edit }
  /** วันเริ่มของการ์ด (`start`) อยู่หลังวันที่เลือก — ไม่ได้ส่งอะไร */
  | { kind: "order"; edit: Edit; start: string }
  | { kind: "denied" }
  | { kind: "failed"; error: unknown; edit: Edit; /** ย้อนกลับไม่สำเร็จเพราะเน็ต/เซิร์ฟเวอร์ = ลองอีกครั้งได้ */ again?: Edit }
  /** โหลดใหม่ไม่ได้ (ของเดิมยังอยู่บนจอ) */
  | { kind: "stale"; error: unknown };
export type PlanState<Q, D> = { q: Q; data: D | null; error: unknown | null; /** เวลาอ้างอิงของสิ่งที่เห็น (วันนี้ · เลยกำหนด) */ now: number; can: boolean };
export type PlanDeps<Q, D> = {
  keyOf(q: Q): string;
  load(q: Q): Promise<D>;
  apply(d: D, edits: readonly Edit[], now: number): D;
  /** ไม่มี = จออ่านอย่างเดียว */
  save?(e: Edit, key: string): Promise<unknown>;
  truth?(cardId: string): Promise<Truth>;
  /** คนนี้แก้การ์ดของบอร์ดนี้ได้ไหม (จากข้อมูลที่โหลด) */
  can?(d: D): boolean;
  /** จอนี้อยู่ข้างหน้าผู้ใช้ไหม */
  front(): boolean;
  newKey(): string;
  nowMs(): number;
  sleep(ms: number): Promise<void>;
  onState(s: PlanState<Q, D>): void;
  onNotice(n: PlanNotice): void;
  /** ล้มตอนผู้ใช้ไม่ได้อยู่จอนี้แล้ว */
  onLate(n: PlanNotice, title: string): void;
  /** 403/ไม่รู้จักคำสั่งตอนโหลด = true (จอขึ้นข้อความ ไม่ใช่จอผิดพลาด) */
  blocked(e: unknown): boolean;
  onWritten?(): void;
};
class Stop extends Error {
  constructor(readonly note: PlanNotice) {
    super(note.kind);
  }
}
/** จำช่วงที่เปิดแล้วไว้กี่ช่วง (กลับเดือนเดิมเห็นทันที แล้วโหลดซ้ำเงียบ ๆ) */
const KEEP = 8;

export class PlanStore<Q, D> {
  private slots = new Map<string, D>();
  private error: unknown | null = null;
  private seq = 0;
  private writes = 0;
  private pending = 0;
  private alive = true;
  private denied = false;
  private shut = false;
  private n = 0;
  private wait = new Map<string, { n: number; edit: Edit }>();
  private sure = new Map<string, Edit>();
  private queue: Promise<void> = Promise.resolve();
  constructor(private readonly deps: PlanDeps<Q, D>, private q: Q) {}

  setAlive(on: boolean): void {
    this.alive = on;
  }
  get state(): PlanState<Q, D> {
    const now = this.deps.nowMs();
    const base = this.slots.get(this.deps.keyOf(this.q)) ?? null;
    const edits = [...this.sure.values(), ...[...this.wait.values()].map((x) => x.edit)];
    return { q: this.q, data: base && this.deps.apply(base, edits, now), error: this.error, now, can: !!base && !!this.deps.save && !this.denied && (this.deps.can?.(base) ?? true) };
  }
  private emit(): void {
    if (this.alive) this.deps.onState(this.state);
  }
  private tell(n: PlanNotice, title: string): void {
    if (this.alive && this.deps.front()) this.deps.onNotice(n);
    else this.deps.onLate(n, title);
  }

  /** เปลี่ยนช่วง/ตัวกรอง · ช่วงเดิม = ไม่ทำอะไร */
  ask(q: Q): void {
    if (this.deps.keyOf(q) === this.deps.keyOf(this.q)) return;
    this.q = q;
    this.error = null;
    this.emit();
    void this.load();
  }
  /** ลองใหม่จากจอผิดพลาด */
  retry(): void {
    this.error = null;
    this.emit();
    void this.load();
  }
  /** `quiet` = ไม่ได้มาจากการกดของผู้ใช้ (กลับเข้าจอ · การ์ดเปลี่ยน) ล้มแล้วของเดิมอยู่ต่อโดยไม่ขึ้นแถบ */
  async load(quiet = false, attempt = -1): Promise<void> {
    if (this.shut) return;
    const { q } = this;
    const k = this.deps.keyOf(q);
    const my = ++this.seq;
    const at = this.writes;
    let d: D;
    try {
      d = await this.deps.load(q);
    } catch (e) {
      if (!this.alive || my !== this.seq) return;
      if (this.deps.blocked(e)) {
        this.shut = true;
        return;
      }
      if (!this.slots.has(k)) {
        this.error = e;
        this.emit();
      } else if (!quiet) this.deps.onNotice({ kind: "stale", error: e });
      this.resync(attempt);
      return;
    }
    if (!this.alive || my !== this.seq) return;
    if (at !== this.writes || this.pending) {
      if (!this.pending) return this.load(quiet, attempt); // ยังมีที่รอผล = โหลดเองเมื่อครบ (ดู run)
      return;
    }
    this.sure.clear();
    this.slots.delete(k);
    this.slots.set(k, d);
    for (const old of this.slots.keys()) if (this.slots.size > KEEP) this.slots.delete(old);
    this.error = null;
    this.emit();
  }
  /** คำสั่งล้มโดยไม่รู้ผล แล้วอ่านของจริงก็ไม่ได้ ⇒ ลองเองเป็นระยะ */
  private resync(attempt: number): void {
    if (attempt < 0 || attempt >= RESYNC_MS.length) return;
    const my = this.seq;
    void this.deps.sleep(RESYNC_MS[attempt]!).then(() => {
      if (this.alive && my === this.seq) void this.load(true, attempt + 1);
    });
  }

  /** ตั้งวัน (op cards.setDue / cards.update) */
  set(e: Edit): void {
    if (this.state.can) this.run(e, false);
  }
  /** ย้อนกลับ = ตั้งค่าเดิมคืน */
  undo(e: Edit): void {
    this.run(e, true);
  }
  private run(e: Edit, back: boolean): void {
    const save = this.deps.save;
    if (!save) return;
    const n = ++this.n;
    const { cardId: id, title } = e;
    this.wait.set(id, { n, edit: e });
    this.pending++;
    this.writes++;
    this.emit();
    const key = this.deps.newKey();
    // ทีละคำสั่ง: ตั้งซ้ำใบเดิมก่อนใบแรกตอบ ต้องถึงเซิร์ฟเวอร์ตามลำดับที่กด
    this.queue = this.queue.then(async () => {
      let lost = false;
      try {
        // ค่าที่เซิร์ฟเวอร์ยืนยันล่าสุด (ไม่ใช่ค่าที่ยังรอผล) = สิ่งที่ปุ่มย้อนกลับต้องคืน
        const known = this.sure.get(id)?.to;
        let was: Dates = { ...e.was, ...known };
        if (this.denied) throw new Stop({ kind: "denied" });
        if (e.ask && !known && this.deps.truth) {
          const real = await this.deps.truth(id);
          if (real.mirror) throw new Stop({ kind: "mirror", edit: e });
          if (real.startAt && e.to.dueAt && Date.parse(real.startAt) > Date.parse(e.to.dueAt)) throw new Stop({ kind: "order", edit: e, start: real.startAt });
          was = { dueAt: real.dueAt };
        }
        await sendKeyed(() => save(e, key), this.deps.sleep);
        this.sure.set(id, { ...e, to: { ...known, ...e.to } });
        const here = this.slots.get(this.deps.keyOf(this.q));
        this.slots.clear(); // ช่วงอื่นที่จำไว้เก่าแล้ว
        if (here) this.slots.set(this.deps.keyOf(this.q), here);
        this.deps.onWritten?.();
        if (back) {
          if (this.alive) this.deps.onNotice({ kind: "undone" });
        } else if (this.alive) this.deps.onNotice({ kind: "set", undo: { cardId: id, title, to: pick(was, e.to), was: e.to } });
      } catch (x) {
        if (x instanceof Stop) this.tell(x.note, title);
        else {
          lost = unanswered(x) || inProgress(x);
          if (statusOf(x) === 403 || isUnknownOp(x)) {
            this.denied = true;
            this.tell({ kind: "denied" }, title);
          } else {
            const s = statusOf(x);
            this.tell({ kind: "failed", error: x, edit: e, ...(back && (s === null || s >= 500 || s === 429) ? { again: e } : {}) }, title);
          }
        }
      } finally {
        if (this.wait.get(id)?.n === n) this.wait.delete(id);
        this.pending--;
        this.writes++;
        this.emit();
        if (!this.pending && this.alive) void this.load(true, lost ? 0 : -1);
      }
    });
  }
}
/** เฉพาะช่องที่คำสั่งนี้เปลี่ยน */
const pick = (from: Dates, like: Dates): Dates => ({ ...("startAt" in like ? { startAt: from.startAt ?? null } : {}), ...("dueAt" in like ? { dueAt: from.dueAt ?? null } : {}) });
