// ที่เก็บของจอปฏิทิน/ไทม์ไลน์ (K7d) — โหลดทีละช่วง · ตั้งวันแล้วขึ้นจอทันที ล้มแล้วกลับ · ย้อนกลับ — ไม่แตะ React/เครือข่าย (ข้อสอบ: apps/mobile/qc/kanban-k7d-logic.mjs)
//   ที่เห็น = ข้อมูลของเซิร์ฟเวอร์ (ช่วงละก้อน) + ที่สำเร็จแล้วแต่ยังไม่ได้อ่านใหม่ (`sure`) + ที่ยังรอผล (`wait`)
//   🔴 คำตอบของช่วงเก่าที่มาช้าไม่มีวันขึ้นจอ (`seq`) · คำตอบที่คาบเกี่ยวกับการเขียนทิ้งแล้วถามใหม่ (`writes`)
//   🔴 ก่อนเขียนทุกครั้งอ่านของจริงของการ์ด (`truth`): ปุ่มย้อนกลับคืนค่าที่อยู่บนเซิร์ฟเวอร์ก่อนเขียนจริง ไม่ใช่ค่าที่จอเห็น · ก่อนย้อนถ้ามีคนแก้ต่อไปแล้ว = ไม่เขียน บอกผู้ใช้
//   🔴 ปุ่มย้อนกลับขึ้นหลังรู้ผลว่าสำเร็จเท่านั้น (ระหว่างรอไม่มีปุ่มที่ดูเหมือนยกเลิกคำสั่งได้) · ผลล้มถึงผู้ใช้เสมอ: จออยู่ข้างหน้า = แถบ · ไม่อยู่ = ส่งต่อ (`onLate`)
import { inProgress, isUnknownOp, RESYNC_MS, sendKeyed, statusOf, unanswered } from "./net";

export type Dates = { startAt?: string | null; dueAt?: string | null };
/** หนึ่งการตั้งวัน · `to` มีเฉพาะช่องที่เปลี่ยน (ช่องที่ไม่มี = เซิร์ฟเวอร์คงไว้) · `was` = ค่าเดิมของช่องพวกนั้น (การย้อน: ค่าที่เราเพิ่งเขียน) */
export type Edit = { cardId: string; title: string; to: Dates; was: Dates };
/** ของจริงของการ์ดก่อนเขียน (cards.get · ใบสะท้อน = ค่าของต้นฉบับ) */
export type Truth = { startAt: string | null; dueAt: string | null; mirror: boolean; /** บอร์ดเพิ่งถูกเก็บเข้าคลัง */ shelved?: boolean };
export type PlanNotice =
  | { kind: "set"; undo: Edit }
  | { kind: "undone"; cardId: string }
  /** งานจากบอร์ดอื่น: ตั้งวันจากที่นี่จะไปทับวันของต้นฉบับ — ไม่ได้ส่งอะไร */
  | { kind: "mirror"; edit: Edit }
  /** บอร์ดอยู่ในคลังแล้ว — ไม่ได้ส่งอะไร */
  | { kind: "shelved"; edit: Edit }
  /** วันเริ่มของการ์ด (`start`) อยู่หลังวันที่เลือก — ไม่ได้ส่งอะไร */
  | { kind: "order"; edit: Edit; start: string }
  /** มีคนแก้วันหลังจากเรา — ไม่ได้ย้อน (ไม่ทับของเขา) */
  | { kind: "moved"; edit: Edit; /** กำหนดส่งตอนนี้ */ due: string | null }
  | { kind: "denied"; edit: Edit }
  | { kind: "failed"; error: unknown; edit: Edit; /** ย้อนกลับไม่สำเร็จเพราะเน็ต/เซิร์ฟเวอร์ = ลองอีกครั้งได้ */ again?: Edit }
  /** โหลดใหม่ไม่ได้ (ของเดิมยังอยู่บนจอ) */
  | { kind: "stale"; error: unknown };
export type PlanState<Q, D> = { q: Q; data: D | null; error: unknown | null; /** เวลาอ้างอิงของสิ่งที่เห็น (วันนี้ · เลยกำหนด) */ now: number; can: boolean };
export type PlanDeps<Q, D> = {
  keyOf(q: Q): string;
  load(q: Q): Promise<D>;
  apply(d: D, edits: readonly Edit[], now: number): D;
  /** ช่วงใหม่ยังไม่มีข้อมูล แต่ใบที่เพิ่งตั้งวันอยู่ในช่วงนี้ = โครงว่างจากข้อมูลล่าสุด ให้ใบนั้นขึ้นจอทันที · null = รอโหลด */
  early?(last: D, edits: readonly Edit[], q: Q, /** คำถามที่ได้ `last` มา */ lastQ: Q): D | null;
  /** ไม่มี = จออ่านอย่างเดียว */
  save?(e: Edit, key: string): Promise<unknown>;
  /** ของจริงก่อนเขียน — จอที่เขียนได้ต้องมี */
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
  /** เริ่มแก้ใบนี้ (อีกครั้ง) — ปุ่มย้อนกลับของครั้งก่อนใช้ไม่ได้แล้ว */
  onStart?(cardId: string): void;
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
  private last: { q: Q; d: D } | null = null;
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
    const edits = [...this.sure.values(), ...[...this.wait.values()].map((x) => x.edit)];
    const base = this.slots.get(this.deps.keyOf(this.q)) ?? (edits.length && this.last && this.error === null ? (this.deps.early?.(this.last.d, edits, this.q, this.last.q) ?? null) : null);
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
      // ช่วงที่ยังไม่เคยเห็น: ขึ้นจอได้เลย (ที่ตั้งไว้ทับอยู่ข้างบน ยังไม่ล้าง `sure`) แล้วค่อยอ่านใหม่
      if (!this.slots.has(k)) this.keep(k, d, q);
      if (!this.pending) return this.load(quiet, attempt); // ยังมีที่รอผล = โหลดเองเมื่อครบ (ดู run)
      return;
    }
    this.sure.clear();
    this.keep(k, d, q);
  }
  /** ทั้งบอร์ดถูกเก็บ/กู้: ช่วงอื่นที่จำไว้ใช้ไม่ได้แล้ว (กลับไปเดือนก่อนต้องไม่แวบงานของบอร์ดที่เก็บไป) */
  forget(): void {
    this.trim();
    void this.load(true);
  }
  /** เหลือไว้แค่ช่วงที่กำลังดู */
  private trim(): void {
    const k = this.deps.keyOf(this.q);
    const here = this.slots.get(k);
    this.slots.clear();
    if (here) this.slots.set(k, here);
  }
  private keep(k: string, d: D, q: Q): void {
    this.slots.delete(k);
    this.slots.set(k, d);
    for (const old of this.slots.keys()) if (this.slots.size > KEEP) this.slots.delete(old);
    this.last = { q, d };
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
  /** ย้อนกลับ = ตั้งค่าเดิมคืน ถ้ายังไม่มีใครแก้ต่อ */
  undo(e: Edit): void {
    this.run(e, true);
  }
  private run(e: Edit, back: boolean): void {
    const save = this.deps.save;
    if (!save) return;
    const n = ++this.n;
    const { cardId: id, title } = e;
    this.wait.set(id, { n, edit: e });
    this.deps.onStart?.(id);
    this.pending++;
    this.writes++;
    this.emit();
    const key = this.deps.newKey();
    // ทีละคำสั่ง: ตั้งซ้ำใบเดิมก่อนใบแรกตอบ ต้องถึงเซิร์ฟเวอร์ตามลำดับที่กด
    this.queue = this.queue.then(async () => {
      let lost = false;
      try {
        if (this.denied) throw new Stop({ kind: "denied", edit: e });
        // อ่านอย่างเดียว ลองซ้ำได้: เน็ตสะดุดครั้งเดียวไม่ควรทำให้ตั้งวันไม่สำเร็จ · ล้มสองครั้ง = ไม่เขียน (ห้ามเขียนแบบไม่รู้ของจริง)
        const read = () => this.deps.truth!(id);
        const real = await read().catch((x) => (unanswered(x) ? read() : Promise.reject(x)));
        if (real.shelved) throw new Stop({ kind: "shelved", edit: e });
        if (real.mirror) throw new Stop({ kind: "mirror", edit: e });
        // ย้อนรอบก่อนถึงเซิร์ฟเวอร์แล้วแต่คำตอบหาย = เหมือนสำเร็จ ไม่ต้องเขียนซ้ำ
        const there = back && same(real, e.to);
        if (back && !there && !same(real, e.was)) {
          this.sure.set(id, { ...e, to: { startAt: real.startAt, dueAt: real.dueAt } });
          throw new Stop({ kind: "moved", edit: e, due: real.dueAt });
        }
        if (real.startAt && e.to.dueAt && e.to.startAt === undefined && Date.parse(real.startAt) > Date.parse(e.to.dueAt)) throw new Stop({ kind: "order", edit: e, start: real.startAt });
        const was = pick(real, e.to);
        if (!there) await sendKeyed(() => save(e, key), this.deps.sleep);
        this.sure.set(id, { ...e, to: { ...this.sure.get(id)?.to, ...e.to } });
        this.trim(); // ช่วงอื่นที่จำไว้เก่าแล้ว
        this.deps.onWritten?.();
        const newer = this.wait.get(id)?.n !== n; // แก้ใบเดิมอีกครั้งระหว่างรอ: ปุ่มย้อนของครั้งนี้จะไปชนครั้งใหม่ ⇒ รอผลครั้งหลังครั้งเดียว
        if (back) {
          if (this.alive) this.deps.onNotice({ kind: "undone", cardId: id });
        } else if (this.alive && !newer) this.deps.onNotice({ kind: "set", undo: { cardId: id, title, to: was, was: e.to } });
      } catch (x) {
        if (x instanceof Stop) this.tell(x.note, title);
        else {
          lost = unanswered(x) || inProgress(x);
          if (statusOf(x) === 403 || isUnknownOp(x)) {
            this.denied = true;
            this.tell({ kind: "denied", edit: e }, title);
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
const ms = (x: string | null | undefined): number | null => (x ? Date.parse(x) : null);
/** ทุกช่องใน `like` เท่ากับของจริง */
const same = (real: Truth, like: Dates): boolean => (["startAt", "dueAt"] as const).every((k) => like[k] === undefined || ms(real[k]) === ms(like[k]));
/** เฉพาะช่องที่คำสั่งนี้เปลี่ยน */
const pick = (from: Dates, like: Dates): Dates => ({ ...("startAt" in like ? { startAt: from.startAt ?? null } : {}), ...("dueAt" in like ? { dueAt: from.dueAt ?? null } : {}) });
