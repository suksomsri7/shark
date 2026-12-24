// ตัวเก็บสถานะของบอร์ดหนึ่งใบ — ไม่แตะ React/เครือข่าย (รับ `api` เข้ามา) ⇒ ข้อสอบไล่ลำดับเหตุการณ์ได้ (apps/mobile/qc/kanban-k4-logic.mjs)
//
//   base = ข้อมูลที่เซิร์ฟเวอร์ยืนยันแล้ว · ops = คำสั่งย้ายที่ยังไม่รู้ผล · ที่เห็นบนจอ = base + ops เสมอ
//     ⇒ คำสั่งไหนถูกปฏิเสธก็แค่เอาออกจาก ops แล้วคิดใหม่ ใบอื่นไม่ขยับ
//   🔴 ผลโหลดใช้ได้เมื่อไม่มีการเขียนคาบเกี่ยวตั้งแต่ส่งจนได้คำตอบ (`writes`) — ไม่งั้นของเก่าทับการ์ดที่เพิ่งย้าย/เพิ่ม
//   🔴 ระหว่างนิ้วยกการ์ดอยู่ (`busy`) ห้ามเปลี่ยนข้อมูล — ทุกการเปลี่ยนรอใน `later` จนวางเสร็จ
//   คำสั่งย้ายส่งทีละตัวตามลำดับ (`queue`) เพราะตัวถัดไปอ้างเพื่อนบ้านที่ตัวก่อนหน้าเพิ่งย้าย
//   `epoch` เพิ่มทุกครั้งที่การ์ดเปลี่ยนที่ ⇒ การ์ดรู้ว่าระยะเลื่อนหลบของการลากรอบก่อนใช้ไม่ได้แล้ว (ดู drag.ts)
import { applyMove, indexOfOrigin, locate, placeColumn, replayMove, reuseCards, samePlaces, type Anchors, type Beside, type BoardRole, type KbCard, type KbColumn, type MoveOp, type Origin } from "./model";
import { codeOf, RESYNC_MS, sendKeyed, statusOf, unanswered } from "./net";

/** สิทธิ์จริงของคนที่เปิดบอร์ด (boards.get.viewerCan · อ่านใน wire.ts) · ช่องที่ไม่มี = เซิร์ฟเวอร์ไม่บอก ใช้บทบาทบอร์ด */
export type ViewerCan = Partial<Record<"moveCard" | "createCard" | "rename" | "archive" | "createColumn" | "renameColumn" | "configureColumn" | "moveColumn" | "archiveColumn" | "restoreColumn" | "restoreCard", boolean>>;
export type BoardFetch = { name: string; role: BoardRole; columns: KbColumn[]; viewerCan?: ViewerCan | null; /** ฉันรับแจ้งเตือนของทั้งบอร์ดอยู่ไหม · ติดดาวไหม — เซิร์ฟเวอร์ก่อน K3d ไม่บอก */ watching?: boolean; starred?: boolean };
export type Can = { move: boolean; create: boolean };
/** เมนูของบอร์ด: เพิ่ม/เปลี่ยนชื่อ/เลื่อนคอลัมน์ = ผู้แก้ไข · ที่เหลือ = ผู้ดูแลบอร์ด · 403 = ปิดข้อนั้นตลอดรอบ */
const MANAGE = ["addColumn", "renameColumn", "moveColumn", "doneColumn", "dropColumn", "restoreColumn", "rename", "archive"] as const;
export type Manage = Record<(typeof MANAGE)[number], boolean>;
const manageAll = (on: (k: keyof Manage) => boolean): Manage => Object.fromEntries(MANAGE.map((k) => [k, on(k)])) as Manage;
/** สิทธิ์รายข้อเดียวกัน (kanban.column.create · ประตูแอปใช้กับ columns.move ด้วย) — ขาดหนึ่งข้อ = ขาดทั้งชุด บอกครั้งเดียว */
const ONE_SCOPE: (keyof Manage)[] = ["addColumn", "renameColumn", "doneColumn", "restoreColumn", "moveColumn"];
export type Flag = "starred" | "watching";
/** starred/watching: null = ยังไม่รู้ ⇒ ไม่แสดงแถว */
export type BoardData = { name: string; role: BoardRole; can: Can; manage: Manage; starred: boolean | null; watching: boolean | null; columns: KbColumn[]; epoch: number; now: number };
/** ย้ายการ์ดกลับ · เอาคอลัมน์ที่เพิ่งเก็บกลับมาที่เดิม */
export type Undo = { cardId: string; origin: Origin } | { column: KbColumn; nextId: string | null; prevId: string | null };
export type Notice =
  | { kind: "moved"; col: string; undo: Undo }
  | { kind: "reordered"; undo: Undo }
  | { kind: "placedEnd"; col: string; undo?: Undo }
  | { kind: "undone" }
  | { kind: "undoGone" }
  | { kind: "added"; col: string }
  | { kind: "columnGone"; col: string; undo: Undo }
  | { kind: "columnBack" }
  | { kind: "columnAdded"; col: string }
  | { kind: "renamed" }
  | { kind: "doneColumn"; col: string; on: boolean }
  | { kind: "flag"; flag: Flag; on: boolean }
  | { kind: "denied"; what: keyof Can | keyof Manage | "flag" }
  | { kind: "failed"; error: unknown };

export type ManageApi = {
  rename(name: string, key: string): Promise<unknown>;
  archive(key: string): Promise<unknown>;
  flag(flag: Flag, on: boolean, key: string): Promise<unknown>;
  addColumn(name: string, key: string): Promise<{ id: string; name: string }>;
  renameColumn(columnId: string, name: string, key: string): Promise<unknown>;
  doneColumn(columnId: string, on: boolean, key: string): Promise<unknown>;
  moveColumn(columnId: string, at: Beside, key: string): Promise<{ placedAt?: "between" | "end" }>;
  archiveColumn(columnId: string, key: string): Promise<unknown>;
  restoreColumn(columnId: string, key: string): Promise<unknown>;
};
export type StoreDeps = {
  api: {
    board(): Promise<BoardFetch>;
    move(cardId: string, toColumnId: string, anchors: Anchors, key: string): Promise<{ placedAt?: "between" | "end" }>;
    create(columnId: string, title: string, key: string): Promise<KbCard>;
    /** เมนูของบอร์ด (K5c) — ไม่มี = ไม่มีเมนู */
    manage?: ManageApi;
  };
  newKey(): string;
  nowMs(): number;
  sleep(ms: number): Promise<void>;
  onData(d: BoardData): void;
  onNotice(n: Notice): void;
  /** โหลดครั้งแรกไม่สำเร็จ (ยังไม่มีข้อมูลบนจอ) · null = โหลดได้แล้ว */
  onLoadError(e: unknown | null): void;
  /** ย้ายสำเร็จที่เซิร์ฟเวอร์แล้ว — จอการ์ดที่เปิดอยู่ข้าง ๆ ต้องโหลดใหม่ */
  onWritten?(): void;
};

class Dropped extends Error {}
type Play = (cols: KbColumn[]) => KbColumn[];

export class BoardStore {
  data: BoardData | null = null;
  private base: KbColumn[] = [];
  private ops: Play[] = [];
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
  private shut: Manage = manageAll(() => false);
  private viewer: ViewerCan | null = null;
  /** base = ค่าที่เซิร์ฟเวอร์ยืนยัน · want = ที่เพิ่งแตะ (null = ไม่มีค้าง) · n = ครั้งล่าสุด */
  private flags: Record<Flag, { base: boolean | null; want: boolean | null; n: number; queue: Promise<void>; /** ถูกปฏิเสธไปแล้ว = ไม่แสดงแถวตลอดรอบ */ shut?: boolean }> = {
    starred: { base: null, want: null, n: 0, queue: Promise.resolve() },
    watching: { base: null, want: null, n: 0, queue: Promise.resolve() },
  };
  /** boards.get บอกดาวจริงแล้ว ไม่ต้องอ่านจากรายการบอร์ด */
  private starKnown = false;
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
      const cols = this.ops.reduce<KbColumn[]>((c, play) => play(c), this.base);
      if (d && !samePlaces(d.columns, cols)) this.put({ ...d, columns: reuseCards(d.columns, cols), epoch: d.epoch + 1 });
    });
  }

  private canOf(b: Pick<BoardFetch, "role" | "viewerCan">): Can {
    const edit = b.role === "EDITOR" || b.role === "ADMIN";
    const v = b.viewerCan;
    return { move: edit && (!v || v.moveCard === true) && !this.denied.move, create: edit && (!v || v.createCard === true) && !this.denied.create };
  }
  private manageOf(role: BoardRole): Manage {
    const edit = !!this.deps.api.manage && (role === "EDITOR" || role === "ADMIN");
    const admin = edit && role === "ADMIN";
    const v = this.viewer;
    const may: Record<keyof Manage, boolean> = {
      addColumn: edit && v?.createColumn !== false,
      renameColumn: edit && v?.renameColumn !== false,
      moveColumn: edit && v?.moveColumn !== false,
      doneColumn: admin && (v?.configureColumn ?? v?.renameColumn) !== false, // คำสั่งเดียวกับเปลี่ยนชื่อ แต่ต้องเป็นผู้ดูแลบอร์ด
      dropColumn: admin && v?.archiveColumn !== false,
      restoreColumn: admin && v?.restoreColumn !== false,
      rename: admin && v?.rename !== false,
      archive: admin && v?.archive !== false,
    };
    return manageAll((k) => may[k] && !this.shut[k]);
  }
  private seen(f: Flag): boolean | null {
    return this.deps.api.manage && !this.flags[f].shut ? (this.flags[f].want ?? this.flags[f].base) : null;
  }
  /** 403 ครั้งแรก ⇒ ปิดปุ่ม/ท่านั้นตลอดรอบที่เปิดบอร์ดอยู่ บอกครั้งเดียว · ขาดสิทธิ์รายข้อ = ปิดข้อนั้น · อย่างอื่น (ยศบอร์ด/ร้าน/ระบบ) = ปิดทั้งคู่ */
  private deny(what: keyof Can | keyof Manage, e: unknown): void {
    const card = what === "move" || what === "create";
    const first = card ? !this.denied[what] : !this.shut[what];
    if (codeOf(e) !== "scope_missing") {
      this.denied = { move: true, create: true };
      this.shut = manageAll(() => true);
    } else if (card) this.denied[what] = true;
    else for (const k of what !== "moveColumn" && ONE_SCOPE.includes(what) ? ONE_SCOPE : [what]) this.shut[k] = true;
    this.whenIdle(() => {
      const d = this.data;
      if (d) this.put({ ...d, can: { move: d.can.move && !this.denied.move, create: d.can.create && !this.denied.create }, manage: this.manageOf(d.role) });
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
    const taps = { starred: this.flags.starred.n, watching: this.flags.watching.n };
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
      this.viewer = b.viewerCan ?? null;
      this.base = reuseCards(d?.columns ?? [], b.columns);
      for (const f of ["starred", "watching"] as const) {
        const on = b[f];
        if (on !== undefined && taps[f] === this.flags[f].n && this.flags[f].want === null) this.flags[f].base = on;
      }
      this.starKnown = b.starred !== undefined;
      this.deps.onLoadError(null);
      this.put({ name: b.name, role: b.role, can: this.canOf(b), manage: this.manageOf(b.role), starred: this.seen("starred"), watching: this.seen("watching"), columns: this.base, epoch: (d?.epoch ?? 0) + 1, now: this.deps.nowMs() });
    });
    await again;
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
    const play: Play = (cols) => replayMove(cols, full);
    this.ops.push(play);
    this.put({ ...d, columns: res.cols, epoch: d.epoch + 1 });
    this.deps.onNotice(isUndo ? { kind: "undone" } : from.columnId === toColumnId ? { kind: "reordered", undo } : { kind: "moved", col, undo });
    this.begin();
    this.queue = this.queue.then(async () => {
      const drop = () => {
        this.ops = this.ops.filter((x) => x !== play);
      };
      try {
        if (gen !== this.gen) throw new Dropped();
        const r = await sendKeyed(() => this.deps.api.move(cardId, toColumnId, full.anchors, key), this.deps.sleep);
        // เพื่อนบ้านที่อ้างไม่อยู่แล้ว (คนอื่นเพิ่งย้าย/เก็บ) ⇒ เซิร์ฟเวอร์วางไว้ท้ายคอลัมน์ — จอต้องตาม แล้วโหลดของจริง
        const atEnd = r.placedAt === "end" && !!(full.anchors.beforeCardId ?? full.anchors.afterCardId);
        this.base = replayMove(this.base, atEnd ? { ...full, anchors: {} } : full);
        drop();
        this.deps.onWritten?.();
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
    if ("column" in u) return this.columnBack(u);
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

  // ───────── เมนูของบอร์ด (K5c) ─────────
  /** คืน error ที่ทำให้ไม่สำเร็จ (null = สำเร็จ) — แผ่นที่ยังเปิดอยู่บังแถบของจอ ต้องบอกในแผ่นเอง
   *  คำสั่งคอลัมน์: ขึ้นจอทันที ส่งในคิวเดียวกับการย้ายการ์ด · ล้ม = เอาออก บอก แล้วโหลดของจริง */
  private change(what: keyof Manage, play: Play, send: () => Promise<{ placedAt?: "between" | "end" } | void>): Promise<unknown> {
    const d = this.data;
    if (!d) return Promise.resolve(null);
    let failed: unknown = null;
    const gen = this.gen;
    this.ops.push(play);
    this.put({ ...d, columns: play(d.columns), epoch: d.epoch + 1 });
    this.begin();
    this.queue = this.queue.then(async () => {
      const drop = () => {
        this.ops = this.ops.filter((x) => x !== play);
      };
      try {
        if (gen !== this.gen) throw new Dropped();
        const r = await send();
        this.base = play(this.base);
        drop();
        if (r?.placedAt === "end") this.stale = true; // เพื่อนบ้านไม่อยู่แล้ว เซิร์ฟเวอร์วางไว้ท้ายบอร์ด
        this.deps.onWritten?.();
      } catch (e) {
        failed = e;
        drop();
        this.stale = true;
        if (statusOf(e) === 403) {
          this.gen++;
          this.deny(what, e);
        } else if (!(e instanceof Dropped)) {
          if (unanswered(e)) this.gen++;
          this.whenIdle(() => this.deps.onNotice({ kind: "failed", error: e }));
        }
      } finally {
        this.sync();
        this.end();
      }
    });
    return this.queue.then(() => failed);
  }
  /** op columns.move · dir -1 = ซ้าย, 1 = ขวา · คืนลำดับใหม่ (-1 = เลื่อนไม่ได้) */
  moveColumn(columnId: string, dir: -1 | 1): number {
    const api = this.deps.api.manage;
    const cols = this.data?.columns ?? [];
    const i = cols.findIndex((x) => x.id === columnId);
    const next = cols[i + dir];
    if (!api || i < 0 || !next || !this.data?.manage.moveColumn) return -1;
    const at: Beside = dir < 0 ? { beforeColumnId: next.id } : { afterColumnId: next.id };
    const key = this.deps.newKey();
    const col = cols[i]!;
    // ถูกเก็บไปแล้วโดยคนอื่น = ห้ามเสกกลับมา
    void this.change("moveColumn", (l) => (l.some((x) => x.id === columnId) ? placeColumn(l, col, at) : l), () => sendKeyed(() => api.moveColumn(columnId, at, key), this.deps.sleep));
    return i + dir;
  }
  /** op columns.archive — เซิร์ฟเวอร์รับเฉพาะคอลัมน์ว่าง และไม่ใช่คอลัมน์สุดท้าย */
  archiveColumn(columnId: string): void {
    const api = this.deps.api.manage;
    const cols = this.data?.columns ?? [];
    const i = cols.findIndex((x) => x.id === columnId);
    const col = cols[i];
    if (!api || !col || col.cards.length || cols.length < 2 || !this.data?.manage.dropColumn) return;
    const key = this.deps.newKey();
    this.deps.onNotice({ kind: "columnGone", col: col.name, undo: { column: col, nextId: cols[i + 1]?.id ?? null, prevId: cols[i - 1]?.id ?? null } });
    void this.change("dropColumn", (l) => l.filter((x) => x.id !== columnId), async () => void (await sendKeyed(() => api.archiveColumn(columnId, key), this.deps.sleep)));
  }
  /** op columns.update (ธงคอลัมน์เสร็จ) — ตั้ง = การ์ดในคอลัมน์นับว่าเสร็จ · เอาออก = เวลาที่เสร็จของการ์ดในคอลัมน์ถูกล้าง (setColumnDone ใน moves.ts) */
  setDoneColumn(columnId: string, on: boolean): Promise<unknown> {
    const api = this.deps.api.manage;
    const col = this.data?.columns.find((x) => x.id === columnId);
    if (!api || !col || col.isDoneColumn === on || !this.data?.manage.doneColumn) return Promise.resolve(null);
    const key = this.deps.newKey();
    const at = new Date(this.deps.nowMs()).toISOString();
    this.deps.onNotice({ kind: "doneColumn", col: col.name, on });
    return this.change("doneColumn", (l) => l.map((x) => (x.id === columnId ? { ...x, isDoneColumn: on, cards: x.cards.map((k) => ({ ...k, completedAt: on ? (k.completedAt ?? at) : null })) } : x)), async () => void (await sendKeyed(() => api.doneColumn(columnId, on, key), this.deps.sleep)));
  }
  /** op columns.restore (กลับมาท้ายบอร์ด) + columns.move (กลับที่เดิม) */
  private columnBack(u: { column: KbColumn; nextId: string | null; prevId: string | null }): void {
    const api = this.deps.api.manage;
    if (!api || !this.data?.manage.restoreColumn) return;
    const at: Beside = u.nextId ? { beforeColumnId: u.nextId } : u.prevId ? { afterColumnId: u.prevId } : {};
    const [k1, k2] = [this.deps.newKey(), this.deps.newKey()];
    this.deps.onNotice({ kind: "columnBack" });
    void this.change("restoreColumn", (l) => (l.some((x) => x.id === u.column.id) ? l : placeColumn(l, u.column, at)), async () => {
      await sendKeyed(() => api.restoreColumn(u.column.id, k1), this.deps.sleep);
      // กู้สำเร็จแล้ว แค่ย้ายกลับที่เดิมไม่ได้ (เช่นไม่มีสิทธิ์ย้าย) = คอลัมน์อยู่ท้ายบอร์ด โหลดของจริง — ไม่ใช่การกู้ล้ม
      return sendKeyed(() => api.moveColumn(u.column.id, at, k2), this.deps.sleep).catch(() => ({ placedAt: "end" as const }));
    });
  }

  /** คำสั่งที่พิมพ์/ยืนยันในแผ่น: โยน error ให้แผ่นแสดง ข้อความที่พิมพ์ไม่หาย */
  private async direct<T>(what: keyof Manage, run: (api: ManageApi) => Promise<T>, settle: (r: T) => void): Promise<T | null> {
    const api = this.deps.api.manage;
    if (!api || !this.data?.manage[what]) return null;
    this.begin();
    try {
      const r = await run(api);
      settle(r);
      this.sync();
      return r;
    } catch (e) {
      this.stale = true;
      if (statusOf(e) === 403) this.deny(what, e);
      throw e;
    } finally {
      this.end();
    }
  }
  /** op boards.update (ชื่ออย่างเดียว) */
  async rename(name: string, key: string): Promise<void> {
    await this.direct("rename", (api) => api.rename(name, key), () => {
      this.whenIdle(() => this.data && this.put({ ...this.data, name }));
      this.deps.onNotice({ kind: "renamed" });
      this.deps.onWritten?.();
    });
  }
  /** op columns.update (ชื่ออย่างเดียว) */
  async renameColumn(columnId: string, name: string, key: string): Promise<void> {
    await this.direct("renameColumn", (api) => api.renameColumn(columnId, name, key), () => {
      this.base = this.base.map((x) => (x.id === columnId ? { ...x, name } : x));
      this.deps.onNotice({ kind: "renamed" });
      this.deps.onWritten?.();
    });
  }
  /** op columns.create — ท้ายบอร์ด · คืนลำดับของคอลัมน์ใหม่ (-1 = ไม่ได้เพิ่ม) */
  async addColumn(name: string, key: string): Promise<number> {
    const made = await this.direct("addColumn", (api) => api.addColumn(name, key), (r) => {
      if (!this.base.some((x) => x.id === r.id)) this.base = [...this.base, { id: r.id, name: r.name, isDoneColumn: false, cards: [] }];
      this.deps.onNotice({ kind: "columnAdded", col: r.name });
      this.deps.onWritten?.();
    });
    return made ? (this.data?.columns.findIndex((x) => x.id === made.id) ?? -1) : -1;
  }
  /** op boards.archive — true = เก็บแล้ว จอต้องออกจากบอร์ด */
  async archive(key: string): Promise<boolean> {
    return (await this.direct("archive", async (api) => (await api.archive(key), true), () => {})) === true;
  }

  /** เซิร์ฟเวอร์ก่อน K3d: ดาวอยู่ในคำตอบอื่น (boards.list) — อ่านคาบเกี่ยวกับการแตะ = ไม่ใช้ · อ่านไม่ได้ = ไม่แสดงแถว */
  async learnStar(read: () => Promise<boolean | null>): Promise<void> {
    if (this.starKnown) return;
    const x = this.flags.starred;
    const n = x.n;
    const on = await read().catch(() => null);
    if (on === null || n !== x.n || x.want !== null) return;
    x.base = on;
    this.showFlags();
  }
  private showFlags(): void {
    this.whenIdle(() => {
      const d = this.data;
      const [starred, watching] = [this.seen("starred"), this.seen("watching")];
      if (d && (d.starred !== starred || d.watching !== watching)) this.put({ ...d, starred, watching });
    });
  }
  /** op boards.star · boards.watch / boards.unwatch — แตะรัว = ค่าสุดท้ายชนะ */
  setFlag(f: Flag, on: boolean): Promise<unknown> {
    const api = this.deps.api.manage;
    const x = this.flags[f];
    if (!api || this.seen(f) === null || this.seen(f) === on) return Promise.resolve(null);
    let failed: unknown = null;
    const mine = ++x.n;
    const key = this.deps.newKey();
    x.want = on;
    this.showFlags();
    this.deps.onNotice({ kind: "flag", flag: f, on });
    x.queue = x.queue.then(async () => {
      try {
        await sendKeyed(() => api.flag(f, on, key), this.deps.sleep);
        x.base = on;
      } catch (e) {
        failed = e;
        if (statusOf(e) === 403) {
          if (!x.shut && this.alive) this.deps.onNotice({ kind: "denied", what: "flag" });
          x.shut = true;
        } else if (mine === x.n && this.alive) this.deps.onNotice({ kind: "failed", error: e });
      }
      if (mine === x.n) {
        x.want = null;
        x.n++; // การอ่านที่เริ่มก่อนคำสั่งจบอาจเห็นค่าเก่า ห้ามใช้
      }
      this.showFlags();
    });
    return x.queue.then(() => failed);
  }
}
