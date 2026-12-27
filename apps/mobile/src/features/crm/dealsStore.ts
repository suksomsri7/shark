// สถานะของจอดีล: จอ = base (เซิร์ฟเวอร์ยืนยันแล้ว) + คำสั่งย้ายที่ยังไม่รู้ผล (moves.ops) เสมอ — ล้วน ไม่แตะ React
import { Live } from "./live";
import { addPage, locate, onePlace, placeDeal, reuse, totalOf, type DealCard, type StageCol, type Totals } from "./model";
import { Moves, type Ask, type LateMove, type MoveBody, type MoveNotice } from "./moves";
import { allowed, type BoardCan } from "./viewerCan";
import type { Whose } from "./whose";

export type Board = { pipelineId: string; cols: StageCol[]; /** ธงสิทธิ์ · ไม่มี = เซิร์ฟเวอร์รุ่นก่อน */ can?: BoardCan; /** ยอดรวม · ไม่มี = เซิร์ฟเวอร์รุ่นก่อน */ totals?: Totals };
/** whose = ข้อมูลชุดนี้เป็นของใคร (ป้ายตัวกรองอ่านจากตรงนี้เท่านั้น) · canTeam = มีดีลของคนอื่นให้ดู (ธง `seesOthers` = มีสิทธิ์ดู แม้ยังไม่มีดีล) · none = รู้แล้วว่าทั้งทีมก็ไม่มีดีล */
export type Loaded = Board & { whose: Whose; canTeam: boolean; none?: true };
export type DealsData = Loaded & { canMove: boolean; now: number };
/** ไม่มีดีลให้เห็นเลยสักใบ (รวมของคนอื่นที่คนนี้มองเห็น) = จอว่างพร้อมปุ่มเริ่ม */
export const blankBoard = (d: Pick<DealsData, "cols" | "canTeam" | "none">): boolean => d.cols.length > 0 && totalOf(d.cols) === 0 && (!d.canTeam || !!d.none);

/** โหลดซ้ำโดยคงจำนวนใบที่เลื่อนลงมาแล้ว: ไม่เกินกี่หน้าต่อขั้น */
const DEEP_PAGES = 10;

export type DealsDeps = {
  board(): Promise<Loaded>;
  /** ใบถัดไปของขั้น (op deals.list) ด้วยตัวกรองของชุดที่อยู่บนจอ */
  page?(stageId: string, cursor: string): Promise<{ cards: DealCard[]; next: string | null }>;
  send(dealId: string, body: MoveBody, key: string): Promise<unknown>;
  missingOf(e: unknown): string[];
  newKey(): string;
  nowMs(): number;
  sleep(ms: number): Promise<void>;
  onData(d: DealsData): void;
  onNotice(n: MoveNotice): void;
  onAsk(a: Ask): void;
  onLoadError(e: unknown | null): void;
  /** ย้ายสำเร็จที่เซิร์ฟเวอร์ — แผงดีลที่เปิดอยู่ข้าง ๆ ต้องโหลดใหม่ */
  onWritten(): void;
  /** ชุดข้อมูลของใครขึ้นจอแล้ว */
  onShown(whose: Whose): void;
  /** จอนี้ถูกจออื่นบังอยู่ (ยังไม่ถูกถอด) */
  hidden(): boolean;
  onLate(m: LateMove): void;
};

export class DealsStore {
  data: DealsData | null = null;
  readonly live: Live<Loaded>;
  readonly moves: Moves;
  private base: StageCol[] = [];
  private team = false;
  /** ขั้นที่โหลดเพิ่มไว้ → กี่ใบ (โหลดซ้ำแล้วต้องไม่หดกลับเหลือหน้าแรก) */
  private readonly depth = new Map<string, number>();
  /** กระดานชุดที่เท่าไร — หน้าต่อที่ขอไว้กับชุดก่อนหน้าใช้ไม่ได้ แม้จุดต่อเท่าเดิม (ดีลอาจย้ายขั้นไปแล้ว) */
  private gen = 0;

  constructor(private readonly deps: DealsDeps) {
    this.live = new Live<Loaded>({
      fetch: () => this.read(),
      sleep: deps.sleep,
      accept: (b) => {
        this.base = b.cols;
        this.gen++;
        deps.onLoadError(null);
        deps.onShown(b.whose);
        this.put({ ...b, canTeam: b.canTeam || (b.can?.seesOthers === undefined && (this.team || (this.data?.canTeam ?? false))), cols: reuse(this.data?.cols ?? [], this.view()), canMove: !this.moves.off && allowed(b.can?.move), now: deps.nowMs() });
      },
      fail: (e, first, quiet) => {
        if (first) deps.onLoadError(e);
        else if (!quiet) deps.onNotice({ kind: "failed", error: e });
      },
    });
    this.moves = new Moves({
      send: deps.send,
      newKey: deps.newKey,
      sleep: deps.sleep,
      missingOf: deps.missingOf,
      changed: () => this.live.whenIdle(() => this.draw()),
      confirmed: (op) => {
        this.base = placeDeal(this.base, op.deal.id, op.to.id);
        deps.onWritten();
      },
      notice: (n) => this.live.whenIdle(() => deps.onNotice(n)),
      ask: (a) => this.live.whenIdle(() => deps.onAsk(a)),
      gone: () => !this.live.alive || deps.hidden(),
      late: deps.onLate,
      denied: () => this.live.whenIdle(() => this.data && this.put({ ...this.data, canMove: false })),
      begin: () => this.live.begin(),
      end: () => this.live.end(),
      stageOf: (id) => locate(this.view(), id)?.stage.id ?? null,
    });
  }

  private async read(): Promise<Loaded> {
    const b = await this.deps.board();
    if (this.data && b.whose !== this.data.whose) this.depth.clear(); // คนละชุด เริ่มใหม่
    return this.depth.size ? { ...b, cols: onePlace(await Promise.all(b.cols.map((x) => this.deepen(x))), b.cols) } : b;
  }
  private async deepen(col: StageCol): Promise<StageCol> {
    const want = this.depth.get(col.id) ?? 0;
    let at = col;
    for (let n = 0; this.deps.page && at.next && at.cards.length < want && n < DEEP_PAGES; n++) {
      const p = await this.deps.page(col.id, at.next).catch(() => null); // หน้าต่อล้ม = ได้เท่าที่มี ปุ่มโหลดเพิ่มยังอยู่
      if (!p) break;
      at = addPage(at, p);
    }
    return at;
  }
  /** โหลดใบถัดไปของขั้น (ครั้งละหนึ่งคำขอ) · ล้มแล้วไม่ลองเองตามการเลื่อน — แตะ (`again`) */
  async more(stageId: string, again = false): Promise<void> {
    const { page } = this.deps;
    const col = this.base.find((x) => x.id === stageId);
    const cursor = col?.next;
    if (!page || !cursor || col.more === "loading" || (col.more === "failed" && !again)) return;
    const { gen } = this;
    const set = (fn: (x: StageCol) => StageCol) =>
      this.live.whenIdle(() => {
        if (gen !== this.gen) return; // กระดานถูกโหลดใหม่ระหว่างทาง = ผลนี้เป็นของชุดเก่า
        const was = this.base;
        this.base = this.base.map((x) => (x.id === stageId && x.next === cursor ? fn(x) : x));
        this.base = onePlace(this.base, was);
        this.draw();
      });
    set((x) => ({ ...x, more: "loading" }));
    try {
      const p = await page(stageId, cursor);
      set((x) => {
        const y = addPage(x, p);
        this.depth.set(stageId, y.cards.length);
        return y;
      });
    } catch {
      set((x) => ({ ...x, more: "failed" }));
    }
  }

  private put(d: DealsData): void {
    this.data = d;
    this.deps.onData(d);
  }
  private view(): StageCol[] {
    return this.moves.ops.reduce<StageCol[]>((cols, op) => placeDeal(cols, op.deal.id, op.to.id), this.base);
  }
  private draw(): void {
    if (this.data) this.put({ ...this.data, cols: reuse(this.data.cols, this.view()) });
  }

  /** ถามเบื้องหลังแล้วพบว่ามีดีลของคนอื่น */
  teamSeen(): void {
    this.team = true; // คำตอบนี้อาจมาก่อนชุดแรกขึ้นจอ
    this.live.whenIdle(() => this.data && !this.data.canTeam && this.put({ ...this.data, canTeam: true }));
  }

  /** ลากไปวางขั้นอื่น */
  move(dealId: string, toStageId: string): void {
    const cols = this.data?.cols ?? [];
    const at = locate(cols, dealId);
    const to = cols.find((x) => x.id === toStageId);
    if (!at || !to) return;
    const bare = (x: StageCol) => ({ id: x.id, name: x.name, kind: x.kind });
    this.moves.move({ deal: { id: at.card.id, title: at.card.title }, from: bare(at.stage), to: bare(to) });
    this.draw(); // 🔴 วาดเดี๋ยวนี้แม้การ์ดลอยยังบังอยู่ (`busy`) — ใบจริงต้องอยู่ที่ใหม่ก่อนการ์ดลอยหาย ไม่งั้นเห็นเด้งกลับ
  }
}
