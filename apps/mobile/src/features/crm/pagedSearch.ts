// รายการค้นหา + หน้าถัดไป — หน่วงขณะพิมพ์ · ยกเลิกคำขอเก่า · ทิ้งคำตอบที่มาช้ากว่าคำใหม่ — ล้วน ไม่แตะ React/เครือข่าย
//   🔴 แถวบนจอเป็นผลของคำค้น `at` (ไม่ใช่ `q` ที่เพิ่งพิมพ์) — จอตัดสินว่าจะแสดงอะไรจาก `listView` เท่านั้น
export const TYPE_DELAY_MS = 350;
/** โหลดซ้ำโดยคงจำนวนแถวเดิม: ไม่เกินกี่หน้า */
const REFRESH_PAGES = 10;

export type PageDeps<T, M> = {
  fetch(a: { q: string; cursor?: string }, signal: AbortSignal): Promise<{ items: T[]; next: string | null; meta: M }>;
  onState(s: PagedState<T, M>): void;
  /** ผลหน้าแรกชุดนี้กำลังขึ้นจอ */
  onShown?(meta: M): void;
  delay?: number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (h: unknown) => void;
};
export type PagedState<T, M = unknown> = {
  /** คำค้นที่ผู้ใช้ขอ */
  q: string;
  /** คำค้นของแถวที่อยู่ใน `items` · null = ยังไม่เคยได้คำตอบ */
  at: string | null;
  items: T[];
  next: string | null;
  /** ตัวกรองของแถวที่อยู่ใน `items` */
  meta: M | null;
  loading: boolean;
  loadingMore: boolean;
  error: unknown | null;
  /** อะไรที่ล้ม — ลองใหม่ต้องลองตัวนั้น */
  failed: "first" | "more" | null;
};
/** จอแสดงอะไร: คำค้นที่ขอยังไม่ได้คำตอบ = กำลังโหลด/ผิดพลาด (ห้ามโชว์แถวของคำอื่นเหมือนเป็นผลค้น) */
export function listView(s: PagedState<unknown> | null): "loading" | "error" | "empty" | "rows" {
  if (!s) return "loading";
  if (s.at !== s.q) return s.error ? "error" : "loading";
  return s.items.length ? "rows" : s.error ? "error" : "empty";
}

const idOf = (x: unknown) => (x as { id?: string }).id;
const joinPages = <T,>(a: T[], b: T[]): T[] => {
  const seen = new Set(a.map(idOf));
  return [...a, ...b.filter((x) => !seen.has(idOf(x)))];
};

export class PagedSearch<T, M = unknown> {
  state: PagedState<T, M> = { q: "", at: null, items: [], next: null, meta: null, loading: false, loadingMore: false, error: null, failed: null };
  /** หน้าแรกได้มาเมื่อไร */
  loadedAt = 0;
  private seq = 0;
  private ctl: AbortController | null = null;
  private timer: unknown = null;
  private alive = true;
  constructor(private readonly deps: PageDeps<T, M>) {}

  private put(p: Partial<PagedState<T, M>>): void {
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
    this.put({ q: next, loading: true, loadingMore: false, error: null, failed: null });
    this.timer = (this.deps.setTimer ?? setTimeout)(() => {
      this.timer = null;
      void this.reload();
    }, this.deps.delay ?? TYPE_DELAY_MS);
  }

  /** เริ่มด้วยคำค้นนี้เลย (คำขอเดียว ไม่หน่วง) */
  open(q: string): Promise<void> {
    this.state = { ...this.state, q: q.trim() };
    return this.reload();
  }
  /** หน้าแรกของคำค้นปัจจุบันเดี๋ยวนี้ (เปลี่ยนตัวกรอง · ลองใหม่ · ดึงลง) */
  reload(): Promise<void> {
    return this.first(0);
  }
  /** โหลดซ้ำโดยคงจำนวนแถวที่เลื่อนลงมาแล้ว (กลับเข้าจอ · มีของใหม่) — ผลเดิมค้างบนจอจนผลใหม่มาครบ */
  refresh(): Promise<void> {
    if (this.timer !== null) return Promise.resolve(); // กำลังพิมพ์ เดี๋ยวก็ยิงเอง
    return this.first(this.state.at === this.state.q ? this.state.items.length : 0);
  }
  private async first(keep: number): Promise<void> {
    this.cancel();
    const my = ++this.seq;
    const ctl = (this.ctl = new AbortController());
    const q = this.state.q;
    this.put({ loading: true, loadingMore: false, error: null, failed: null });
    try {
      const r = await this.deps.fetch({ q }, ctl.signal);
      let { items, next } = r;
      for (let n = 1; next && items.length < keep && n < REFRESH_PAGES && my === this.seq; n++) {
        const more = await this.deps.fetch({ q, cursor: next }, ctl.signal);
        items = joinPages(items, more.items);
        next = more.next;
      }
      if (my !== this.seq) return;
      this.loadedAt = Date.now();
      this.deps.onShown?.(r.meta);
      this.put({ items, next, meta: r.meta, at: q, loading: false });
    } catch (e) {
      if (my !== this.seq) return;
      this.put({ loading: false, error: e, failed: "first" });
    }
  }

  /** เลื่อนถึงท้าย: หน้าถัดไป (ครั้งละหนึ่งคำขอ) · ล้มแล้วไม่ลองเองตามการเลื่อน — ให้กดลองใหม่ */
  async more(again = false): Promise<void> {
    const s = this.state;
    if (!s.next || s.at !== s.q || s.loading || s.loadingMore || this.timer !== null || (s.failed && !again)) return;
    const my = this.seq;
    const ctl = (this.ctl = new AbortController());
    this.put({ loadingMore: true, error: null, failed: null });
    try {
      const r = await this.deps.fetch({ q: s.q, cursor: s.next }, ctl.signal);
      if (my !== this.seq) return;
      this.put({ items: joinPages(this.state.items, r.items), next: r.next, loadingMore: false });
    } catch (e) {
      if (my !== this.seq) return;
      this.put({ loadingMore: false, error: e, failed: "more" });
    }
  }
  retry(): Promise<void> {
    return this.state.failed === "more" ? this.more(true) : this.reload();
  }

  /** เปลี่ยน/เอาออกเฉพาะแถวเดียว (null = เอาออก) */
  setRow(id: string, row: T | null): void {
    const at = this.state.items.findIndex((x) => idOf(x) === id);
    if (at < 0 || (row && JSON.stringify(this.state.items[at]) === JSON.stringify(row))) return;
    this.put({ items: row ? this.state.items.map((x, i) => (i === at ? row : x)) : this.state.items.filter((_, i) => i !== at) });
  }

  dispose(): void {
    this.alive = false;
    this.cancel();
    this.seq++;
  }
}

/** รายการที่ยังถามไม่ได้จนรู้ว่าต้องถามที่ไหน: เลือกตัวกรองไว้ก่อนได้ · รู้แล้ว = ถามรอบเดียวด้วยตัวกรองล่าสุด · เปลี่ยนที่ถาม = ผลของที่เดิมถูกทิ้ง */
export class HeldSearch<T, M = unknown> {
  private s: PagedSearch<T, M> | null = null;
  constructor(private word = "") {}
  open(s: PagedSearch<T, M>): () => void {
    this.s?.dispose();
    this.s = s;
    void s.open(this.word);
    return () => {
      s.dispose();
      if (this.s === s) this.s = null;
    };
  }
  setWord(q: string): void {
    this.word = q;
    this.s?.setQuery(q);
  }
  refresh = (): Promise<void> => this.s?.refresh() ?? Promise.resolve();
  retry = (): Promise<void> => this.s?.retry() ?? Promise.resolve();
  more = (): Promise<void> => this.s?.more() ?? Promise.resolve();
}
