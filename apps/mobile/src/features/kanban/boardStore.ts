// ตัวเก็บสถานะของบอร์ดหนึ่งใบ — ไม่แตะ React/เครือข่าย (รับ `api` เข้ามา) ⇒ ข้อสอบไล่ลำดับเหตุการณ์ได้ (apps/mobile/qc/kanban-k4-logic.mjs)
//
//   base = ข้อมูลที่เซิร์ฟเวอร์ยืนยันแล้ว · ops = คำสั่งย้ายที่ยังไม่รู้ผล · ที่เห็นบนจอ = base + ops เสมอ
//     ⇒ คำสั่งไหนถูกปฏิเสธก็แค่เอาออกจาก ops แล้วคิดใหม่ ใบอื่นไม่ขยับ
//   🔴 ผลโหลดใช้ได้เมื่อไม่มีการเขียนคาบเกี่ยวตั้งแต่ส่งจนได้คำตอบ (`writes`) — ไม่งั้นของเก่าทับการ์ดที่เพิ่งย้าย/เพิ่ม
//   🔴 ระหว่างนิ้วยกการ์ดอยู่ (`busy`) ห้ามเปลี่ยนข้อมูล — ทุกการเปลี่ยนรอใน `later` จนวางเสร็จ
//   คำสั่งย้ายส่งทีละตัวตามลำดับ (`queue`) เพราะตัวถัดไปอ้างเพื่อนบ้านที่ตัวก่อนหน้าเพิ่งย้าย
//   `epoch` เพิ่มทุกครั้งที่การ์ดเปลี่ยนที่ ⇒ การ์ดรู้ว่าระยะเลื่อนหลบของการลากรอบก่อนใช้ไม่ได้แล้ว (ดู drag.ts)
import { applyMove, indexOfOrigin, locate, replayMove, reuseCards, samePlaces, type Anchors, type BoardRole, type KbCard, type KbColumn, type MoveOp, type Origin } from "./model";
import { codeOf, inProgress, statusOf, unanswered } from "./net";

/** สิทธิ์ของคนที่เปิดบอร์ด — เซิร์ฟเวอร์จะเพิ่มใน boards.get ภายหลัง (คำขออยู่ใน K4-notes) · ยังไม่มี = ใช้บทบาทบอร์ด */
export type ViewerCan = { moveCard?: boolean; createCard?: boolean };
export type BoardFetch = { name: string; role: BoardRole; columns: KbColumn[]; viewerCan?: ViewerCan | null };
export type Can = { move: boolean; create: boolean };
export type BoardData = { name: string; role: BoardRole; can: Can; columns: KbColumn[]; epoch: number; now: number };
export type Undo = { cardId: string; origin: Origin };
export type Notice =
  | { kind: "moved"; col: string; undo: Undo }
  | { kind: "reordered"; undo: Undo }
  | { kind: "placedEnd"; col: string; undo?: Undo }
  | { kind: "undone" }
  | { kind: "undoGone" }
  | { kind: "added"; col: string }
  | { kind: "denied"; what: keyof Can }
  | { kind: "failed"; error: unknown };

export type StoreDeps = {
  api: {
    board(): Promise<BoardFetch>;
    move(cardId: string, toColumnId: string, anchors: Anchors, key: string): Promise<{ placedAt?: "between" | "end" }>;
    create(columnId: string, title: string, key: string): Promise<KbCard>;
  };
  newKey(): string;
  nowMs(): number;
  sleep(ms: number): Promise<void>;
  onData(d: BoardData): void;
  onNotice(n: Notice): void;
  /** โหลดครั้งแรกไม่สำเร็จ (ยังไม่มีข้อมูลบนจอ) · null = โหลดได้แล้ว */
  onLoadError(e: unknown | null): void;
};

/** เซิร์ฟเวอร์ยังทำคำสั่งเดิมอยู่ ⇒ ถามซ้ำด้วยคีย์เดิม */
const POLL_MS = 2000;
const POLLS = 3;
/** โหลดของจริงหลังคำสั่งล้มไม่สำเร็จ (เน็ตยังไม่กลับ) ⇒ ลองเองเป็นระยะ */
const RESYNC_MS = [3000, 6000, 12_000, 30_000, 30_000, 30_000];

class Dropped extends Error {}

export class BoardStore {
  data: BoardData | null = null;
  private base: KbColumn[] = [];
  private ops: MoveOp[] = [];
  private alive = true;
  private busy = false;
  private later: (() => void)[] = [];
  private pending = 0;
  private writes = 0;
  private stale = false;
  private unsure = false;
  private seq = 0;
  private lastMove = 0;
  /** คำสั่งที่เข้าคิวก่อนเน็ตหลุด/ถูกปิดสิทธิ์ ไม่ส่งต่อ */
  private gen = 0;
  private denied: Can = { move: false, create: false };
  private usedUndo: Undo | null = null;
  private queue: Promise<void> = Promise.resolve();

  constructor(private readonly deps: StoreDeps) {}

  /** จอเปิด/ปิด — ปิดแล้วคำสั่งที่ค้างคิวยังส่งต่อจนหมด แต่ไม่แตะจอ */
  setAlive(on: boolean): void {
    this.alive = on;
  }

  whenIdle(fn: () => void): void {
    if (this.busy) this.later.push(fn);
    else if (this.alive) fn();
  }
  /** นิ้วยกการ์ด = true · วางเสร็จ (จอนิ่งแล้ว) = false แล้วทำสิ่งที่รอไว้ */
  setBusy(on: boolean): void {
    this.busy = on;
    if (on) return;
    const fns = this.later;
    this.later = [];
    if (this.alive) fns.forEach((fn) => fn());
  }

  private put(d: BoardData): void {
    this.data = d;
    this.deps.onData(d);
  }
  /** จอ = base + ops · ไม่มีอะไรเปลี่ยนที่ = ไม่วาดใหม่ */
  private sync(): void {
    this.whenIdle(() => {
      const d = this.data;
      const cols = this.ops.reduce<KbColumn[]>(replayMove, this.base);
      if (d && !samePlaces(d.columns, cols)) this.put({ ...d, columns: reuseCards(d.columns, cols), epoch: d.epoch + 1 });
    });
  }

  private canOf(b: Pick<BoardFetch, "role" | "viewerCan">): Can {
    const edit = b.role === "EDITOR" || b.role === "ADMIN";
    const v = b.viewerCan;
    return { move: edit && (!v || v.moveCard === true) && !this.denied.move, create: edit && (!v || v.createCard === true) && !this.denied.create };
  }
  /** 403 ครั้งแรก ⇒ ปิดปุ่ม/ท่านั้นตลอดรอบที่เปิดบอร์ดอยู่ บอกครั้งเดียว · ขาดสิทธิ์รายข้อ = ปิดข้อนั้น · อย่างอื่น (ยศบอร์ด/ร้าน/ระบบ) = ปิดทั้งคู่ */
  private deny(what: keyof Can, e: unknown): void {
    const first = !this.denied[what];
    if (codeOf(e) === "scope_missing") this.denied[what] = true;
    else this.denied = { move: true, create: true };
    this.whenIdle(() => {
      const d = this.data;
      if (d) this.put({ ...d, can: { move: d.can.move && !this.denied.move, create: d.can.create && !this.denied.create } });
      if (first) this.deps.onNotice({ kind: "denied", what });
    });
  }

  private begin(): void {
    this.pending++;
    this.writes++;
  }
  private end(): void {
    this.pending--;
    this.writes++;
    if (this.pending === 0 && this.stale && this.alive) {
      this.stale = false;
      this.unsure = true;
      void this.load(true);
    }
  }

  /** op boards.get · `quiet` = โหลดเบื้องหลัง (ล้มแล้วไม่ขึ้นแถบ) */
  async load(quiet = false, attempt = 0): Promise<void> {
    const my = ++this.seq;
    const at = this.writes;
    let b: BoardFetch;
    try {
      b = await this.deps.api.board();
    } catch (e) {
      if (!this.alive || my !== this.seq) return;
      if (!this.data) this.deps.onLoadError(e);
      else if (!quiet) this.deps.onNotice({ kind: "failed", error: e });
      if (this.data && this.unsure && attempt < RESYNC_MS.length) {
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
        this.stale = true; // โหลดใหม่เมื่อส่งครบ
        return;
      }
      if (at !== this.writes) {
        again = this.load(quiet);
        return;
      }
      const d = this.data;
      this.unsure = false;
      this.base = reuseCards(d?.columns ?? [], b.columns);
      this.deps.onLoadError(null);
      this.put({ name: b.name, role: b.role, can: this.canOf(b), columns: this.base, epoch: (d?.epoch ?? 0) + 1, now: this.deps.nowMs() });
    });
    await again;
  }

  /** ไม่ได้คำตอบ ⇒ ส่งซ้ำด้วยคีย์เดิมหนึ่งครั้ง · เซิร์ฟเวอร์ยังทำอยู่ ⇒ รอแล้วถามผล */
  private async send(op: MoveOp, key: string) {
    const go = () => this.deps.api.move(op.cardId, op.toColumnId, op.anchors, key);
    let resent = false;
    for (let polls = 0; ; ) {
      try {
        return await go();
      } catch (e) {
        if (unanswered(e) && !resent) resent = true;
        else if (inProgress(e) && polls < POLLS) {
          polls++;
          await this.deps.sleep(POLL_MS);
        } else throw e;
      }
    }
  }

  /** op cards.move — ขึ้นจอทันที แล้วส่งตามคิว · `isUndo` = ย้ายกลับ (ไม่มีปุ่มย้อนซ้อน) */
  move(cardId: string, toColumnId: string, index: number, isUndo = false): void {
    const d = this.data;
    if (!d?.can.move || this.denied.move) return;
    const from = locate(d.columns, cardId);
    const op: Omit<MoveOp, "anchors"> = { cardId, toColumnId, at: new Date(this.deps.nowMs()).toISOString() };
    const res = applyMove(d.columns, cardId, toColumnId, index, op.at);
    if (!from || !res) return;
    const undo: Undo = { cardId, origin: { columnId: from.columnId, index: from.index, nextId: from.nextId, prevId: from.prevId } };
    const col = d.columns.find((x) => x.id === toColumnId)?.name ?? "";
    const full: MoveOp = { ...op, anchors: res.anchors };
    const mine = ++this.lastMove;
    const gen = this.gen;
    const key = this.deps.newKey();
    this.ops.push(full);
    this.put({ ...d, columns: res.cols, epoch: d.epoch + 1 });
    this.deps.onNotice(isUndo ? { kind: "undone" } : from.columnId === toColumnId ? { kind: "reordered", undo } : { kind: "moved", col, undo });
    this.begin();
    this.queue = this.queue.then(async () => {
      const drop = () => {
        this.ops = this.ops.filter((x) => x !== full);
      };
      try {
        if (gen !== this.gen) throw new Dropped();
        const r = await this.send(full, key);
        // เพื่อนบ้านที่อ้างไม่อยู่แล้ว (คนอื่นเพิ่งย้าย/เก็บ) ⇒ เซิร์ฟเวอร์วางไว้ท้ายคอลัมน์ — จอต้องตาม แล้วโหลดของจริง
        const atEnd = r.placedAt === "end" && !!(full.anchors.beforeCardId ?? full.anchors.afterCardId);
        this.base = replayMove(this.base, atEnd ? { ...full, anchors: {} } : full);
        drop();
        if (atEnd) {
          this.stale = true;
          if (mine === this.lastMove) this.whenIdle(() => this.deps.onNotice(isUndo ? { kind: "placedEnd", col } : { kind: "placedEnd", col, undo }));
        }
      } catch (e) {
        drop();
        this.stale = true;
        if (statusOf(e) === 403) {
          this.gen++;
          this.deny("move", e);
        } else if (!(e instanceof Dropped)) {
          if (unanswered(e)) this.gen++; // เน็ตตาย: ที่ค้างคิวไม่ต้องรอหมดเวลาทีละใบ
          this.whenIdle(() => this.deps.onNotice({ kind: "failed", error: e }));
        }
      } finally {
        this.sync();
        this.end();
      }
    });
  }

  /** ย้ายกลับที่เดิม — กดซ้ำก่อนจอวาดใหม่ไม่ส่งสองครั้ง */
  undo(u: Undo): void {
    if (this.usedUndo === u) return;
    this.usedUndo = u;
    this.whenIdle(() => {
      const d = this.data;
      if (!d?.can.move) return;
      if (locate(d.columns, u.cardId) && d.columns.some((x) => x.id === u.origin.columnId)) {
        this.move(u.cardId, u.origin.columnId, indexOfOrigin(d.columns, u.cardId, u.origin), true);
        return;
      }
      this.deps.onNotice({ kind: "undoGone" });
      void this.load(true);
    });
  }

  /** op cards.create — โยน error ให้แผ่นเพิ่มการ์ดแสดงในแผ่น */
  async addCard(columnId: string, title: string, key: string): Promise<void> {
    if (!this.data?.can.create) return;
    this.begin();
    try {
      const card = await this.deps.api.create(columnId, title, key);
      if (this.pending > 1) this.stale = true; // มีการย้ายคาบเกี่ยว ลำดับจริงอาจต่างจากที่เดา
      if (!locate(this.base, card.id)) this.base = this.base.map((x) => (x.id === columnId ? { ...x, cards: [...x.cards, card] } : x));
      this.sync();
      this.whenIdle(() => this.deps.onNotice({ kind: "added", col: this.data?.columns.find((x) => x.id === columnId)?.name ?? "" }));
    } catch (e) {
      this.stale = true; // อาจสร้างไปแล้วแต่คำตอบไม่ถึง หรือคอลัมน์ไม่อยู่แล้ว ⇒ ให้จอตรงของจริงก่อนกดซ้ำ
      if (statusOf(e) === 403) this.deny("create", e);
      throw e;
    } finally {
      this.end();
    }
  }
}
