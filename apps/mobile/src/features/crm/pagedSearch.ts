// รายการค้นหา + หน้าถัดไป — หน่วงขณะพิมพ์ · ยกเลิกคำขอเก่า · ทิ้งคำตอบที่มาช้ากว่าคำใหม่ — ล้วน ไม่แตะ React/เครือข่าย
export const TYPE_DELAY_MS = 350;

export type PageDeps<T> = {
  fetch(a: { q: string; cursor?: string }, signal: AbortSignal): Promise<{ items: T[]; next: string | null }>;
  onState(s: PagedState<T>): void;
  delay?: number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (h: unknown) => void;
};
export type PagedState<T> = {
  q: string;
  items: T[];
  next: string | null;
  /** กำลังโหลดหน้าแรกของคำค้นปัจจุบัน */
  loading: boolean;
  /** กำลังโหลดหน้าถัดไป */
  loadingMore: boolean;
  /** เคยได้คำตอบของคำค้นปัจจุบันแล้ว */
  loaded: boolean;
  error: unknown | null;
};

export class PagedSearch<T> {
  state: PagedState<T> = { q: "", items: [], next: null, loading: false, loadingMore: false, loaded: false, error: null };
  private seq = 0;
  private ctl: AbortController | null = null;
  private timer: unknown = null;
  private alive = true;
  constructor(private readonly deps: PageDeps<T>) {}

  private put(p: Partial<PagedState<T>>): void {
    this.state = { ...this.state, ...p };
    if (this.alive) this.deps.onState(this.state);
  }
  private cancel(): void {
    this.ctl?.abort();
    this.ctl = null;
    if (this.timer !== null) (this.deps.clearTimer ?? clearTimeout)(this.timer as never);
    this.timer = null;
  }

  /** พิมพ์คำค้น: รอหยุดพิมพ์ก่อนยิง · คำขอที่ค้างอยู่ถูกยกเลิกทันที (ผลเก่าไม่ทับ) */
  setQuery(q: string): void {
    const next = q.trim();
    if (next === this.state.q && this.timer === null) return;
    this.cancel();
    this.seq++;
    this.put({ q: next, loading: true, loadingMore: false, error: null });
    this.timer = (this.deps.setTimer ?? setTimeout)(() => {
      this.timer = null;
      void this.reload();
    }, this.deps.delay ?? TYPE_DELAY_MS);
  }

  /** โหลดหน้าแรกของคำค้นปัจจุบันเดี๋ยวนี้ (เปลี่ยนตัวกรอง · ลองใหม่ · ดึงลง) — ผลเดิมค้างบนจอจนผลใหม่มา */
  async reload(): Promise<void> {
    this.cancel();
    const my = ++this.seq;
    const ctl = (this.ctl = new AbortController());
    const q = this.state.q;
    this.put({ loading: true, loadingMore: false, error: null });
    try {
      const r = await this.deps.fetch({ q }, ctl.signal);
      if (my !== this.seq) return;
      this.put({ items: r.items, next: r.next, loading: false, loaded: true });
    } catch (e) {
      if (my !== this.seq) return;
      this.put({ loading: false, error: e });
    }
  }

  /** เลื่อนถึงท้าย: หน้าถัดไป (ครั้งละหนึ่งคำขอ) */
  async more(): Promise<void> {
    const s = this.state;
    if (!s.next || s.loading || s.loadingMore || this.timer !== null) return;
    const my = this.seq;
    const ctl = (this.ctl = new AbortController());
    this.put({ loadingMore: true });
    try {
      const r = await this.deps.fetch({ q: s.q, cursor: s.next }, ctl.signal);
      if (my !== this.seq) return;
      const seen = new Set((this.state.items as { id?: string }[]).map((x) => x.id));
      this.put({ items: [...this.state.items, ...r.items.filter((x) => !seen.has((x as { id?: string }).id))], next: r.next, loadingMore: false });
    } catch (e) {
      if (my !== this.seq) return;
      this.put({ loadingMore: false, error: e });
    }
  }

  dispose(): void {
    this.alive = false;
    this.cancel();
    this.seq++;
  }
}
