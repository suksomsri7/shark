// สถานะของจอ "รายตัว" (ลูกค้า · บริษัท): โหลด · เขียนแล้วโหลดใหม่ · มองไม่เห็นแล้ว (404/403 ตอนโหลดซ้ำ) = ทิ้งข้อมูล + บอกครั้งเดียว — ล้วน ไม่แตะ React
import { Live } from "./live";
import { statusOf } from "./net";

export type EntityDeps<T> = {
  open(): Promise<T>;
  titleOf(d: T): string;
  sleep(ms: number): Promise<void>;
  onData(d: T): void;
  onLoadError(e: unknown | null): void;
  /** โหลดซ้ำแล้วมองไม่เห็นอีก (ถูกโอน/ถูกลบ) — ครั้งเดียว · ข้อมูลบนจอถูกทิ้งแล้ว */
  onGone(title: string): void;
  /** โหลดเบื้องหลังล้ม (ยังมีข้อมูลเดิมบนจอ) */
  onQuietFail?(e: unknown): void;
};

export class EntityStore<T> {
  data: T | null = null;
  readonly live: Live<T>;
  constructor(private readonly deps: EntityDeps<T>) {
    this.live = new Live<T>({
      fetch: () => deps.open(),
      sleep: deps.sleep,
      accept: (v) => {
        this.data = v;
        deps.onLoadError(null);
        deps.onData(v);
      },
      fail: (e, first, quiet) => {
        const s = statusOf(e);
        if (this.data && (s === 404 || s === 403)) return this.gone();
        if (first || !this.data) deps.onLoadError(e);
        else if (!quiet) deps.onQuietFail?.(e);
      },
    });
  }
  /** ทิ้งข้อมูล + บอก (ใช้ตอนคำตอบเขียนบอกว่ามองไม่เห็นแล้ว เช่น โอนบริษัท `visible:false`) */
  gone(): void {
    const title = this.data ? this.deps.titleOf(this.data) : "";
    this.data = null;
    this.deps.onLoadError(null);
    this.deps.onGone(title);
  }
  /** คำสั่งเขียนหนึ่งตัว: จบแล้วโหลดของจริงใหม่ (สำเร็จหรือล้ม) · ล้ม = โยนต่อให้จอแสดงในแผ่น */
  async write<R>(fn: () => Promise<R>): Promise<R> {
    this.live.begin();
    try {
      return await fn();
    } finally {
      this.live.end();
    }
  }
}
