// ตัวโหลดข้อมูลของจอหนึ่งจอ — ไม่แตะ React/เครือข่าย (รับ `fetch` เข้ามา) · โครงเดียวกับ features/kanban/boardStore.ts
//   🔴 ผลโหลดใช้ได้เมื่อไม่มีการเขียนคาบเกี่ยวตั้งแต่ส่งจนได้คำตอบ (`writes`) — ไม่งั้นของเก่าทับสิ่งที่เพิ่งย้าย
//   🔴 ระหว่างนิ้วยกการ์ดอยู่ (`busy`) ห้ามเปลี่ยนข้อมูล — ทุกการเปลี่ยนรอใน `later` จนวางเสร็จ
import { RESYNC_MS } from "./net";

export type LiveDeps<T> = {
  fetch(): Promise<T>;
  accept(v: T): void;
  /** `first` = ยังไม่มีข้อมูลบนจอ */
  fail(e: unknown, first: boolean, quiet: boolean): void;
  sleep(ms: number): Promise<void>;
};

export class Live<T> {
  alive = true;
  private has = false;
  private busy = false;
  private later: (() => void)[] = [];
  private pending = 0;
  private writes = 0;
  private stale = false;
  private unsure = false;
  private seq = 0;

  constructor(private readonly deps: LiveDeps<T>) {}

  whenIdle(fn: () => void): void {
    if (this.busy) this.later.push(fn);
    else if (this.alive) fn();
  }
  setBusy(on: boolean): void {
    this.busy = on;
    if (on) return;
    const fns = this.later;
    this.later = [];
    if (this.alive) fns.forEach((fn) => fn());
  }

  begin(): void {
    this.pending++;
    this.writes++;
  }
  /** จบคำสั่งเขียนหนึ่งตัว — ครบทุกตัวแล้วโหลดของจริง (ยอดเงิน/งานถัดไปมาจากเซิร์ฟเวอร์เท่านั้น)
   *  `reload` false = คำตอบของคำสั่งบอกค่าใหม่ครบแล้ว ไม่ต้องถามซ้ำ */
  end(reload = true): void {
    this.pending--;
    this.writes++;
    if (reload) this.stale = true;
    this.settle();
  }
  private settle(): void {
    if (this.pending > 0 || !this.stale || !this.alive) return;
    this.stale = false;
    this.unsure = true;
    void this.load(true);
  }

  /** `quiet` = โหลดเบื้องหลัง (ล้มแล้วไม่ขึ้นแถบ แต่ลองเองเป็นระยะถ้าจอยังไม่ตรงของจริง) */
  async load(quiet = false, attempt = 0): Promise<void> {
    const my = ++this.seq;
    const at = this.writes;
    let v: T;
    try {
      v = await this.deps.fetch();
    } catch (e) {
      if (!this.alive || my !== this.seq) return;
      this.deps.fail(e, !this.has, quiet);
      if (this.has && this.unsure && attempt < RESYNC_MS.length) {
        void this.deps.sleep(RESYNC_MS[attempt]!).then(() => {
          if (this.alive && this.unsure && my === this.seq) void this.load(true, attempt + 1);
        });
      }
      return;
    }
    if (!this.alive || my !== this.seq) return;
    let again: Promise<void> | undefined;
    this.whenIdle(() => {
      if (my !== this.seq) return;
      if (this.pending > 0) {
        this.stale = true;
        return;
      }
      if (at !== this.writes) {
        again = this.load(quiet);
        return;
      }
      this.unsure = false;
      this.has = true;
      this.deps.accept(v);
    });
    await again;
  }
}
