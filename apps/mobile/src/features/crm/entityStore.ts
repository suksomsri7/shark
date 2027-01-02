// สถานะของจอ "รายตัว" (ลูกค้า · บริษัท): โหลด · เขียนแล้วโหลดเท่าที่จำเป็น · มองไม่เห็นแล้ว (404/403 ตอนโหลดซ้ำ) = ทิ้งข้อมูล + บอกครั้งเดียว — ล้วน ไม่แตะ React
import { Live } from "./live";
import { statusOf, vague } from "./net";

/** ส่วนที่ต้องถามใหม่: all = ทั้งจอ (รวมงานติดตาม) · self = ตัวลูกค้า/บริษัทเอง */
export type Part = "all" | "self";
export type EntityDeps<T> = {
  /** `prev` = ข้อมูลบนจอตอนนี้ (part self ใช้ส่วนที่ไม่ได้ถามใหม่ต่อ) */
  open(part: Part, prev: T | null): Promise<T>;
  titleOf(d: T): string;
  sleep(ms: number): Promise<void>;
  onData(d: T): void;
  /** ค่าจากการโหลดจริง (ไม่ใช่จากคำตอบของคำสั่ง) — คำขอโหลดนี้ส่งหลังคำสั่งเขียนทุกตัวจบแล้วเสมอ (live.ts) */
  onLoaded?(d: T): void;
  onLoadError(e: unknown | null): void;
  /** โหลดซ้ำแล้วมองไม่เห็นอีก (ถูกโอน/ถูกลบ) — ครั้งเดียว · ข้อมูลบนจอถูกทิ้งแล้ว */
  onGone(title: string): void;
  /** โหลดเบื้องหลังล้ม (ยังมีข้อมูลเดิมบนจอ) */
  onQuietFail?(e: unknown): void;
};
/** หลังเขียนสำเร็จ: `patch` = ค่าใหม่จากคำตอบของเซิร์ฟเวอร์ (ไม่ใช่ค่าที่กด) · `load` = ต้องถามอะไรใหม่ */
export type After<T, R> = { patch?: (d: T, r: R) => T; load: Part | "none" | ((r: R) => Part | "none") };

/** ผลของการถามค่าจริง: true = ได้ค่าแล้ว (อยู่บนจอแล้ว) · false = โหลดล้ม */
export type Seen = (ok: boolean) => void;

/** จอ/แผงที่เปิดใบเดียวกันอยู่ (ออกจากจอระหว่างรอผล แล้วเปิดคนเดิมใหม่ = ตัวเก็บคนละตัว) */
type Twin = { recheck(): void };
const twins = new Map<string, Set<Twin>>();
/** `slot` = คน+ร้าน+ใบ · คืนตัวเลิก */
export function joinTwins(slot: string, st: Twin): () => void {
  const set = twins.get(slot) ?? new Set<Twin>();
  twins.set(slot, set.add(st));
  return () => {
    set.delete(st);
    if (!set.size && twins.get(slot) === set) twins.delete(slot);
  };
}
/** คำสั่งที่รอนานจบแล้ว (ไม่ว่าผลใด) ⇒ จออื่นของใบเดียวกันถามค่าจริงใหม่ · จอที่ส่งรู้ผลเองแล้ว */
export function recheckTwins(slot: string, sender: Twin): void {
  for (const x of [...(twins.get(slot) ?? [])]) if (x !== sender) x.recheck();
}

export class EntityStore<T> {
  data: T | null = null;
  readonly live: Live<T>;
  private want: Part | null = null;
  /** ส่วนที่คำขอล่าสุดถาม */
  private asked: Part = "all";
  /** เคยขอทั้งใบแล้วยังไม่ได้คำตอบ ⇒ คำขอ "เฉพาะตัว" ที่มาแทนต้องขอทั้งใบ ไม่งั้นงานติดตามบนจอค้างค่าเก่า */
  private owed = false;
  private readonly seers = new Set<Seen>();
  constructor(private readonly deps: EntityDeps<T>) {
    this.live = new Live<T>({
      fetch: () => {
        const part = this.data && this.want && !this.owed ? this.want : "all";
        this.want = null;
        this.asked = part;
        this.owed ||= part === "all";
        return deps.open(part, this.data);
      },
      sleep: deps.sleep,
      accept: (v) => {
        this.data = v;
        if (this.asked === "all") this.owed = false;
        deps.onLoadError(null);
        deps.onData(v);
        deps.onLoaded?.(v);
        this.tell(true);
      },
      fail: (e, first, quiet) => {
        const s = statusOf(e);
        if (this.data && (s === 404 || s === 403)) return this.gone();
        if (first || !this.data) deps.onLoadError(e);
        else if (!quiet) deps.onQuietFail?.(e);
        this.tell(false);
      },
    });
  }
  /** ทิ้งข้อมูล + บอก (ใช้ตอนคำตอบเขียนบอกว่ามองไม่เห็นแล้ว เช่น โอนบริษัท `visible:false`)
   *  🔴 จอ/แผงของใบนี้ปิดไปแล้ว = ไม่ทำอะไร — คำตอบที่มาช้าห้ามปิดแผงของคนอื่น */
  gone(): void {
    if (!this.live.alive) return;
    const title = this.data ? this.deps.titleOf(this.data) : "";
    this.data = null;
    this.deps.onLoadError(null);
    this.deps.onGone(title);
  }
  private tell(ok: boolean): void {
    for (const f of [...this.seers]) f(ok);
  }
  /** เปิดแผ่นที่ตั้งค่า: ถามค่าจริงเงียบ ๆ หนึ่งครั้ง (คำขอโหลดที่ออกก่อนหน้านี้ไม่นับ — live.ts ทิ้งผลของมัน) · คืนตัวเลิกฟัง */
  fresh(on: Seen): () => void {
    this.seers.add(on);
    this.want ??= "self";
    void this.live.load(true);
    return () => void this.seers.delete(on);
  }
  /** ทิ้งผลโหลดที่ค้างอยู่ แล้วถามค่าจริงใหม่ (คำสั่งที่ส่งจากจอ/แผงอื่นของลูกค้าคนเดียวกันเพิ่งจบ หรือไม่รู้ผล) */
  recheck(): void {
    this.live.begin();
    this.end("self");
  }
  private end(load: Part | "none"): void {
    if (load !== "none") this.want = load === "all" || this.want === "all" ? "all" : "self";
    this.live.end(load !== "none");
  }
  /** คำสั่งเขียนหนึ่งตัว · จอเปลี่ยนค่าหลังเซิร์ฟเวอร์ตอบสำเร็จเท่านั้น · ล้ม = ไม่แตะค่าเดิม แล้วโยนต่อให้จอแสดงในแผ่น */
  async write<R>(fn: () => Promise<R>, after: After<T, R> = { load: "all" }): Promise<R> {
    this.live.begin();
    let r: R;
    try {
      r = await fn();
    } catch (e) {
      const s = statusOf(e);
      this.end(s === 403 || (s === 422 && !vague(e)) ? "none" : "all"); // ถูกปฏิเสธชัดเจน = ไม่มีอะไรเปลี่ยน · นอกนั้นยังไม่รู้ ⇒ ถามของจริง
      throw e;
    }
    if (after.patch && this.data && this.live.alive) {
      this.data = after.patch(this.data, r);
      this.deps.onData(this.data);
    }
    this.end(typeof after.load === "function" ? after.load(r) : after.load);
    return r;
  }
}
