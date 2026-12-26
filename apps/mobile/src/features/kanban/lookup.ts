// คำถามเดียวที่ถามซ้ำเรื่อย ๆ (ค้นหา · คลังเก็บ) — ล้วน ไม่แตะ React (ข้อสอบ: apps/mobile/qc/kanban-k5c-logic.mjs)
//   ถามใหม่ = ยกเลิกคำขอเก่าทันที (รวมช่วงหน่วงพิมพ์) · 🔴 คำตอบของคำถามเก่าไม่มีวันถึงจอ (`seq`)
//   🔴 `result` เป็นของ `q` เสมอ: ถามใหม่ = ล้างผลเดิมทันที · โหลดซ้ำเงียบล้ม = ผลเดิม (ของคำถามเดียวกัน) อยู่ต่อ ไม่มีผลให้ถือ = ข้อผิดพลาด
export type Look<Q, R> = { q: Q | null; busy: boolean; result: R | null; error: unknown | null };
export type LookDeps<Q, R> = {
  run(q: Q, signal: AbortSignal): Promise<R>;
  /** ตั้งเวลา · คืนตัวยกเลิก */
  after(ms: number, fn: () => void): () => void;
  onState(s: Look<Q, R>): void;
};
/** หน่วงหลังพิมพ์ตัวสุดท้าย */
export const TYPE_MS = 350;

export class Lookup<Q, R> {
  state: Look<Q, R> = { q: null, busy: false, result: null, error: null };
  private seq = 0;
  private stop: AbortController | null = null;
  private wait: (() => void) | null = null;
  constructor(private readonly deps: LookDeps<Q, R>) {}

  private put(s: Look<Q, R>): void {
    this.state = s;
    this.deps.onState(s);
  }
  /** เลิกสนใจคำถามที่ค้างอยู่ */
  cancel(): void {
    this.seq++;
    this.wait?.();
    this.wait = null;
    this.stop?.abort();
    this.stop = null;
  }
  clear(): void {
    this.cancel();
    this.put({ q: null, busy: false, result: null, error: null });
  }
  ask(q: Q, delay = 0): void {
    this.cancel();
    this.put({ q, busy: true, result: null, error: null });
    if (delay) this.wait = this.deps.after(delay, () => void this.go(q));
    else void this.go(q);
  }
  /** คำถามเดิมอีกครั้งแบบเงียบ (กลับเข้าจอ · ดึงลง) */
  again(): Promise<void> {
    if (this.state.q === null || this.wait) return Promise.resolve();
    this.cancel();
    return this.go(this.state.q);
  }
  private async go(q: Q): Promise<void> {
    this.wait = null;
    const my = this.seq;
    const ctl = (this.stop = new AbortController());
    try {
      const result = await this.deps.run(q, ctl.signal);
      if (my === this.seq) this.put({ q, busy: false, result, error: null });
    } catch (e) {
      if (my !== this.seq) return;
      this.put(this.state.result !== null ? { ...this.state, busy: false } : { q, busy: false, result: null, error: e });
    }
  }
}
