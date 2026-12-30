// สถานะของดีลรายตัว: ย้ายขั้น · ติ๊กงานเสร็จ · จดโน้ต — ล้วน ไม่แตะ React
//   ติ๊กเสร็จ: ระบบไม่มีคำสั่งเปิดงานกลับ ⇒ ขึ้นจอทันที แล้วส่ง activities.complete เมื่อแถบย้อนกลับหมดเวลา/ถูกแทน/ออกจากจอ (`commitTick`)
//   🔴 งานที่รอส่งมีได้ทีละงาน = งานที่แถบย้อนกลับบนจอพูดถึงอยู่
import type { Why } from "./api";
import type { Approval } from "./approvals";
import type { After, Seen } from "./entityStore";
import { Live } from "./live";
import type { Stage } from "./model";
import { Moves, type Ask, type LateMove, type MoveBody, type MoveNotice } from "./moves";
import { sendKeyed, statusOf, unsureOf } from "./net";
import { allowed, type DealCan } from "./viewerCan";
import type { Tel } from "./wire";

export type Task = { id: string; title: string; at: string | null };
export type Forecast = "PIPELINE" | "BEST_CASE" | "COMMIT" | "OMITTED";
/** รายการสินค้าหนึ่งแถว — `amountSatang` คิดที่เซิร์ฟเวอร์ จอไม่คิดซ้ำ */
export type DealLine = { id: string; name: string; qty: number; unitSatang: number; discountBp: number; /** null = ตามการตั้งค่าบัญชี · −1 = ยกเว้นภาษี */ vatBp: number | null; note: string | null; productId: string | null; amountSatang: number; priceChanged: boolean };
export type DealDoc = { id: string; type: string; no: string | null; status: string; totalSatang: number };
export type StageMove = { id: string; /** null = เปิดดีล */ from: string | null; to: string; by: string | null; at: string };
export type Deal = {
  id: string;
  title: string;
  valueSatang: number;
  stageId: string;
  stages: Stage[];
  contact: { id: string; name: string } & Tel;
  company: string | null;
  nextStep: string | null;
  /** YYYY-MM-DD */
  closeAt: string | null;
  owner: string | null;
  lines: number;
  pipelineId: string | null;
  pipeline: string | null;
  ownerId: string | null;
  forecast: Forecast | null;
  items: DealLine[];
  discountBp: number;
  /** ยอดก่อน/ส่วนลดท้ายดีล จากเซิร์ฟเวอร์ (ก่อน VAT) · ยอดสุทธิ = valueSatang */
  subtotalSatang: number;
  discountSatang: number;
  docs: DealDoc[];
  /** ดีลชี้เอกสารบัญชีอยู่ (รวมใบที่อ่านไม่ได้ จึงไม่อยู่ใน `docs`) */
  hasDocs: boolean;
  /** มีรายการที่รออนุมัติส่วนลด (ตัวเลขบนจอ = ชุดเดิมที่ใช้อยู่) · ผู้ยื่นถอนแล้ว = false (approvals.ts linesWait) */
  waitingApproval: boolean;
  /** รายการเปลี่ยนไปหลังออกใบเสนอราคา */
  quoteDiffers: boolean;
  history: StageMove[];
  /** จำนวนความเคลื่อนไหว ("34+" = เซิร์ฟเวอร์ส่งมาแค่ส่วนล่าสุด) */
  moves: string;
  lostReason: string | null;
  /** ธงสิทธิ์ · ไม่มี = เซิร์ฟเวอร์รุ่นก่อน */
  can?: DealCan;
  /** คำขออนุมัติที่ยังเกี่ยวกับดีลตอนนี้ · ไม่มี = เซิร์ฟเวอร์รุ่นก่อน */
  approvals?: Approval[];
  /** รุ่นของรายการ/ส่วนลด/มูลค่า (กันเขียนทับ) · ไม่มี = เซิร์ฟเวอร์รุ่นก่อน */
  linesRev?: string;
};
/** tasks null = คนนี้ไม่มีสิทธิ์อ่านงาน */
export type DealFetch = { deal: Deal; tasks: Task[] | null };
export type DealData = DealFetch & { canMove: boolean; canTick: boolean; canNote: boolean; done: ReadonlySet<string>; now: number };
export type DealNotice = MoveNotice | { kind: "ticked"; taskId: string } | { kind: "noted"; /** ครั้งก่อนบันทึกไปแล้ว ครั้งนี้ไม่ได้ส่ง */ already?: true } | { kind: "cannot"; what: "tick" | "note" };

/** คำสั่งของเราเองที่ทำให้ใบนี้หายไปได้ (ใช้เลือกข้อความเมื่อโหลดแล้วไม่พบ) */
export type GoneBy = "deleted" | "moved";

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
  /** ค่าจริงที่เพิ่งโหลดมา */
  onLoaded?(v: DealFetch): void;
  onWritten(): void;
  /** จอนี้ถูกจออื่นบังอยู่ (ยังไม่ถูกถอด) — แถบ/แผ่นของจอนี้ไม่มีใครเห็น */
  hidden(): boolean;
  /** จอปิด/ถูกบังไปแล้วแต่คำสั่งเพิ่งล้ม */
  onLate(what: "tick" | "note", title: string, unsure: boolean): void;
  onLateMove(m: LateMove): void;
  /** ดีลที่เปิดอยู่ถูกลบ/โอนไปจนมองไม่เห็นแล้ว — ครั้งเดียว · ข้อมูลบนจอถูกทิ้งแล้ว */
  onGone(title: string, by: GoneBy | null): void;
};

export class DealStore {
  data: DealData | null = null;
  readonly live: Live<DealFetch>;
  readonly moves: Moves;
  private base: DealFetch | null = null;
  private done = new Set<string>();
  private wait: { id: string; key: string } | null = null;
  private off = { tick: false, note: false };
  private mine: GoneBy | null = null;
  /** เปิดดีลใบนี้แล้วเคยสั่งลบเองโดยไม่รู้ผล — จำไว้แม้โหลดแล้วยังเห็นดีล (เซิร์ฟเวอร์อาจยังลบไม่เสร็จ) จนได้คำตอบชัดว่าไม่ได้ลบ */
  private deleting = false;
  private readonly seers = new Set<Seen>();

  constructor(private readonly deps: DealDeps) {
    this.live = new Live<DealFetch>({
      fetch: () => deps.open(),
      sleep: deps.sleep,
      accept: (v) => {
        this.base = v;
        this.mine = null; // ยังเห็นดีลอยู่ = คำสั่งนั้นไม่ได้ทำให้หาย · หายทีหลังเป็นเรื่องอื่น
        const left = new Set((v.tasks ?? []).map((x) => x.id));
        for (const id of this.done) if (!left.has(id)) this.done.delete(id);
        deps.onLoadError(null);
        deps.onLoaded?.(v);
        this.put();
        this.tell(true);
      },
      fail: (e, first, quiet) => {
        const s = statusOf(e);
        if (this.base && (s === 404 || s === 403)) {
          const { title } = this.base.deal;
          this.base = null;
          this.data = null;
          this.wait = null; // ปิดงานของดีลที่มองไม่เห็นแล้วไม่ได้
          deps.onLoadError(e);
          return deps.onGone(title, s === 404 ? (this.mine ?? (this.deleting ? "deleted" : null)) : null);
        }
        if (first || !this.base) deps.onLoadError(e);
        else if (!quiet) deps.onNotice({ kind: "failed", error: e });
        this.tell(false);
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
      gone: () => this.away(),
      late: deps.onLateMove,
      denied: () => this.live.whenIdle(() => this.put()),
      begin: () => this.live.begin(),
      end: () => this.live.end(),
      stageOf: () => this.stageId(),
    });
  }

  private tell(ok: boolean): void {
    for (const f of [...this.seers]) f(ok);
  }
  /** เปิดแผ่นของดีล: ถามค่าจริงเงียบ ๆ หนึ่งครั้ง · คืนตัวเลิกฟัง (สัญญาเดียวกับ entityStore.fresh) */
  fresh(on: Seen): () => void {
    this.seers.add(on);
    void this.live.load(true);
    return () => void this.seers.delete(on);
  }
  /** คำสั่งเขียนหนึ่งตัวจากแผ่นของดีล: จอเปลี่ยนจากการโหลดซ้ำเท่านั้น (ยอดเงิน/ขั้น/เอกสารคิดที่เซิร์ฟเวอร์) · ไม่มีสิทธิ์ = ไม่โหลด · ไม่รู้ผล = ถามของจริง + จอดีลถามด้วย */
  async write<R>(fn: () => Promise<R>, after: After<DealFetch, R> = { load: "all" }): Promise<R> {
    this.live.begin();
    let r: R;
    try {
      r = await fn();
    } catch (e) {
      const s = statusOf(e);
      if (unsureOf(e)) this.deps.onWritten();
      this.live.end(s !== 403); // 422 = ปุ่มเปิดอยู่เพราะจอเก่า ⇒ โหลดของจริง
      throw e;
    }
    this.deps.onWritten();
    this.live.end(after.load !== "none");
    return r;
  }
  /** สั่งลบ/โอนเอง (ก่อนส่ง) · null = ถูกปฏิเสธชัดเจน */
  expect(by: GoneBy | null): void {
    this.mine = by;
  }
  /** ผลของคำสั่งลบ → เหตุผลที่ล้ม (null = ลบแล้ว) · ครั้งก่อนไม่รู้ผล แล้วครั้งนี้เซิร์ฟเวอร์ตอบ "ไม่พบ" = ครั้งก่อนลบสำเร็จ */
  settleDelete(why: Why | null): Why | null {
    if (why?.unsure) {
      this.deleting = true;
      return why;
    }
    if (why?.missing && this.deleting) {
      this.deps.onWritten(); // จออื่นโหลดไปก่อนเซิร์ฟเวอร์ลบเสร็จ
      return null;
    }
    if (why) this.mine = null;
    this.deleting = false;
    return why;
  }
  /** ลบดีลสำเร็จแล้ว: ทิ้งข้อมูล ไม่ถามซ้ำให้ได้ 404 (ไม่ใช่ "ถูกลบโดยคนอื่น") */
  removed(): void {
    this.live.alive = false;
    this.wait = null;
    this.base = null;
    this.data = null;
  }

  /** ผู้ใช้ไม่ได้มองจอนี้อยู่ */
  private away(): boolean {
    return !this.live.alive || this.deps.hidden();
  }
  private stageId(): string | null {
    return this.moves.ops[this.moves.ops.length - 1]?.to.id ?? this.base?.deal.stageId ?? null;
  }
  private put(): void {
    const b = this.base;
    if (!b) return;
    this.data = { deal: { ...b.deal, stageId: this.stageId()! }, tasks: b.tasks, canMove: !this.moves.off && allowed(b.deal.can?.move), canTick: !this.off.tick && allowed(b.deal.can?.completeTask), canNote: !this.off.note && allowed(b.deal.can?.note), done: new Set(this.done), now: this.deps.nowMs() };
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
  /** แอปเปลี่ยนสถานะ · คืน true = ส่งงานที่ติ๊กไปแล้ว ⇒ ต้องเก็บแถบย้อนกลับ
   *  🔴 iOS แจ้ง "inactive" แค่ดึงศูนย์แจ้งเตือนลงมา — ยังไม่ได้ออกจากแอป ห้ามส่ง */
  onApp(state: string): boolean {
    if (state === "active") void this.live.load(true);
    return state === "background" && this.commitTick();
  }
  /** op activities.complete — เรียกเมื่อแถบย้อนกลับหมดเวลา/ถูกแทน · ออกจากจอ · แอปไปเบื้องหลัง · คืน true = เพิ่งส่ง (ย้อนไม่ได้แล้ว) */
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
        if (no) this.off.tick = true;
        if (this.live.alive) this.put();
        if (this.away()) return this.deps.onLate("tick", this.base?.deal.title ?? "", unsureOf(e));
        this.deps.onNotice(no ? { kind: "cannot", what: "tick" } : { kind: "failed", error: e, wrote: true });
      })
      .finally(() => this.live.end());
    return true;
  }

  /** โน้ตของครั้งก่อนที่ไม่รู้ผล อยู่ในแถบเวลาแล้ว ไม่ได้ส่งซ้ำ (drafts.ts sendDraft) */
  notedBefore(): void {
    if (this.live.alive) this.deps.onNotice({ kind: "noted", already: true });
  }
  /** op activities.log (NOTE) — ล้ม = โยนให้ช่องพิมพ์คืนข้อความ */
  async note(body: string, key: string): Promise<void> {
    this.live.begin();
    try {
      await sendKeyed(() => this.deps.note(body, key), this.deps.sleep);
      if (this.live.alive) this.deps.onNotice({ kind: "noted" });
    } catch (e) {
      if (this.away()) this.deps.onLate("note", this.base?.deal.title ?? "", unsureOf(e));
      else if (this.deps.isDenied(e)) {
        this.off.note = true;
        this.put();
        this.deps.onNotice({ kind: "cannot", what: "note" });
      } else this.deps.onNotice({ kind: "failed", error: e, wrote: true });
      throw e;
    } finally {
      this.live.end();
    }
  }
}
