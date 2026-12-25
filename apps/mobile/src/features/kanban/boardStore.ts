// ตัวเก็บสถานะของบอร์ดหนึ่งใบ — ไม่แตะ React/เครือข่าย (รับ `api` เข้ามา) ⇒ ข้อสอบไล่ลำดับเหตุการณ์ได้ (apps/mobile/qc/kanban-k4-logic.mjs)
//
//   base = ข้อมูลที่เซิร์ฟเวอร์ยืนยันแล้ว · ops = คำสั่งย้ายที่ยังไม่รู้ผล · ที่เห็นบนจอ = base + ops เสมอ
//     ⇒ คำสั่งไหนถูกปฏิเสธก็แค่เอาออกจาก ops แล้วคิดใหม่ ใบอื่นไม่ขยับ
//   🔴 ผลโหลดใช้ได้เมื่อไม่มีการเขียนคาบเกี่ยวตั้งแต่ส่งจนได้คำตอบ (`writes`) — ไม่งั้นของเก่าทับการ์ดที่เพิ่งย้าย/เพิ่ม
//   🔴 ระหว่างนิ้วยกการ์ดอยู่ (`busy`) ห้ามเปลี่ยนข้อมูล — ทุกการเปลี่ยนรอใน `later` จนวางเสร็จ
//   คำสั่งย้ายส่งทีละตัวตามลำดับ (`queue`) เพราะตัวถัดไปอ้างเพื่อนบ้านที่ตัวก่อนหน้าเพิ่งย้าย
//   `epoch` เพิ่มทุกครั้งที่การ์ดเปลี่ยนที่ ⇒ การ์ดรู้ว่าระยะเลื่อนหลบของการลากรอบก่อนใช้ไม่ได้แล้ว (ดู drag.ts)
import { applyMove, indexOfOrigin, locate, placeColumn, putBack, replayMove, reuseCards, samePlaces, type Anchors, type Beside, type BoardRole, type KbCard, type KbColumn, type MoveOp, type Origin } from "./model";
import { codeOf, inProgress, RESYNC_MS, sendKeyed, statusOf, unanswered } from "./net";
import type { Person, Tag } from "./cardStore";
import { isUnknownOp } from "./wire";

/** สิทธิ์จริงของคนที่เปิดบอร์ด (boards.get.viewerCan · อ่านใน wire.ts) · ช่องที่ไม่มี = เซิร์ฟเวอร์ไม่บอก ใช้บทบาทบอร์ด */
export type ViewerCan = Partial<Record<"moveCard" | "createCard" | "rename" | "archive" | "createColumn" | "renameColumn" | "configureColumn" | "moveColumn" | "archiveColumn" | "restoreColumn" | "restoreCard", boolean>>;
export type BoardFetch = { name: string; role: BoardRole; columns: KbColumn[]; viewerCan?: ViewerCan | null; /** ฉันรับแจ้งเตือนของทั้งบอร์ดอยู่ไหม · ติดดาวไหม — เซิร์ฟเวอร์ก่อน K3d ไม่บอก */ watching?: boolean; starred?: boolean };
export type Can = { move: boolean; create: boolean };
/** ทำกับหลายการ์ดพร้อมกัน (จอรายการ): ย้าย/ทำเสร็จ · เก็บเข้าคลัง — สิทธิ์คนละตัวกับการย้ายทีละใบ เซิร์ฟเวอร์ยังไม่บอกล่วงหน้า ⇒ ใช้บทบาทบอร์ดแล้วปิดเมื่อถูกปฏิเสธ */
export type CanMany = { many: boolean; drop: boolean };
/** เมนูของบอร์ด: เพิ่ม/เปลี่ยนชื่อ/เลื่อนคอลัมน์ = ผู้แก้ไข · ที่เหลือ = ผู้ดูแลบอร์ด · 403 = ปิดข้อนั้นตลอดรอบ */
const MANAGE = ["addColumn", "renameColumn", "moveColumn", "doneColumn", "dropColumn", "restoreColumn", "rename", "archive"] as const;
export type Manage = Record<(typeof MANAGE)[number], boolean>;
const manageAll = (on: (k: keyof Manage) => boolean): Manage => Object.fromEntries(MANAGE.map((k) => [k, on(k)])) as Manage;
/** สิทธิ์รายข้อเดียวกัน (kanban.column.create · ประตูแอปใช้กับ columns.move ด้วย) — ขาดหนึ่งข้อ = ขาดทั้งชุด บอกครั้งเดียว */
const ONE_SCOPE: (keyof Manage)[] = ["addColumn", "renameColumn", "doneColumn", "restoreColumn", "moveColumn"];
export type Flag = "starred" | "watching";
/** starred/watching: null = ยังไม่รู้ ⇒ ไม่แสดงแถว */
export type BoardData = { name: string; role: BoardRole; can: Can; bulk: CanMany; manage: Manage; starred: boolean | null; watching: boolean | null; columns: KbColumn[]; epoch: number; now: number };
/** ที่เดิมของการ์ดหนึ่งใบในชุด (เรียงตามลำดับบนบอร์ด) */
export type Picked = Origin & { card: KbCard };
/** สิ่งที่ทำกับทั้งชุด — เก็บเท่าที่ต้องใช้ตอนย้อน (ค่าเดิมของแต่ละใบอยู่ใน `Picked`) */
export type ManyAct = { kind: "move" } | { kind: "drop" } | { kind: "due"; to: string | null } | { kind: "labels"; labels: Tag[] } | { kind: "people"; people: Person[]; /** ผู้รับผิดชอบก่อนเพิ่ม (boards.get บอกแค่คนแรก ต้องอ่านแยก) */ had: Readonly<Record<string, readonly string[]>> };
/** ย้ายการ์ดกลับ · เอาทั้งชุดกลับ · เอาคอลัมน์ที่เพิ่งเก็บกลับมาที่เดิม */
export type Undo = { cardId: string; origin: Origin } | { cards: Picked[]; act: ManyAct } | { column: KbColumn; nextId: string | null; prevId: string | null };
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
  /** ทำทั้งชุดแล้ว · hold = ยังไม่รู้ผล แถบอยู่จนรู้ผล · stuck = จำนวนใบที่ย้อนกลับไม่ได้ (ไม่อยู่ใน undo) */
  | { kind: "many"; what: "moved" | "done" | "dropped" | "due" | "labels" | "people"; n: number; col: string; hold: boolean; stuck: number; undo?: Undo }
  /** หลายคำสั่ง: ทำไปแล้วกี่ใบ · wait = เซิร์ฟเวอร์ให้พักก่อน แล้วทำต่อเอง */
  | { kind: "working"; back: boolean; n: number; total: number; wait: boolean; undo?: Undo }
  /** บางใบไม่สำเร็จ · undo = เฉพาะใบที่สำเร็จ */
  | { kind: "partly"; n: number; left: number; error: unknown | null; undo?: Undo }
  /** end = วางไว้ท้ายคอลัมน์ (ชุดใหญ่เกินกว่าจะคืนลำดับเดิม) · gone = กู้จากคลัง */
  | { kind: "manyBack"; end: boolean; gone: boolean }
  /** ย้อนไม่ครบ — ใบที่เหลืออยู่ใน `again` กดทำต่อได้ */
  | { kind: "backLeft"; left: number; error: unknown | null; again?: Undo }
  | { kind: "tooMany" }
  /** ทุกใบเป็นอย่างที่สั่งอยู่แล้ว ไม่ได้ส่งอะไร */
  | { kind: "same" }
  | { kind: "denied"; what: keyof Can | keyof CanMany | keyof Manage | "flag" }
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
export type ManyResult = { skipped: { id: string; reason: string }[] };
/** ช่องของ cards.bulk ที่แอปส่ง (ทีละเรื่อง) */
export type ManyPatch = { toColumnId: string } | { dueAt: string | null } | { addLabelIds: string[] } | { removeLabelIds: string[] } | { addAssigneeUserIds: string[] } | { removeAssigneeUserIds: string[] };
export type ManyApi = {
  change(cardIds: string[], patch: ManyPatch, key: string): Promise<ManyResult>;
  archive(cardIds: string[], key: string): Promise<ManyResult>;
  restore(cardId: string, key: string): Promise<{ columnId?: string }>;
};
/** 🔴 ทำได้ครั้งละกี่งาน: ประตูแอปรับงานเขียน 60 ครั้ง/นาทีต่อคนต่อร้าน (src/lib/api/require.ts)
 *  ขาไป ≤ 2 คำสั่ง (ชุดละ 25) · ขาย้อนแย่สุดใบละคำสั่ง = 50 ⇒ 52 ใน 1 นาที เหลือให้งานอื่น 8 · ยังชนได้ถ้าทำอย่างอื่นไปก่อน ⇒ 429 รอแล้วทำต่อ */
export const MAX_MANY = 50;
/** การ์ดต่อคำสั่ง: เซิร์ฟเวอร์รับ 200 แต่ทำทีละใบ ⇒ ชุดเล็กพอที่จะตอบทันเวลา */
export const MANY = 25;
/** ชุดไม่เกินนี้ ย้อนกลับ = คืนลำดับเดิมทุกใบ (ที่เก็บไป = สองคำสั่งต่อใบ รวม 41) · เกิน = คืนคอลัมน์เดิม วางท้ายคอลัมน์ */
export const EXACT = 20;
/** ใบที่คนอื่นเก็บไปก่อนแล้ว = ได้ผลตามที่สั่ง ไม่ใช่ความล้มเหลว (ข้อความคงที่ของ runBulk ใน cards.ts) */
const ALREADY = "การ์ดนี้อยู่ในคลังอยู่แล้ว";
type Part = { cards: Picked[]; play: Play; /** คำสั่งเดียวกันทุกตัวอักษร = ข้อความเดียวกัน (ใบ + การกระทำ + ปลายทาง) */ sig: string; send: (key: string) => Promise<ManyResult> };
type Job = { what: keyof CanMany; act: ManyAct; parts: Part[]; back: boolean; undo?: Undo; /** ใบที่ย้อนไม่ได้ */ stuck?: ReadonlySet<string>; said: (hold: boolean) => Notice };

export type StoreDeps = {
  api: {
    board(): Promise<BoardFetch>;
    move(cardId: string, toColumnId: string, anchors: Anchors, key: string): Promise<{ placedAt?: "between" | "end" }>;
    create(columnId: string, title: string, key: string): Promise<KbCard>;
    /** เมนูของบอร์ด (K5c) — ไม่มี = ไม่มีเมนู */
    manage?: ManageApi;
    /** จอรายการ (K6a) — ไม่มี = เลือกหลายใบไม่ได้ */
    many?: ManyApi;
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
  /** ทำหลายใบแล้วออกจากจอไปก่อน ส่วนที่เหลือล้ม ⇒ ให้จอที่อยู่ข้างหน้าบอก */
  onLate?(n: Notice): void;
};

class Dropped extends Error {}
/** ไม่มีสิทธิ์ หรือเซิร์ฟเวอร์ไม่มีคำสั่งนี้ */
const refused = (e: unknown): boolean => statusOf(e) === 403 || isUnknownOp(e);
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
  private refused: CanMany = { many: false, drop: false };
  /** คำสั่งหลายใบที่ส่งแล้วไม่รู้ผล → คีย์เดิม (คำสั่งเดียวกันทุกตัวอักษรเท่านั้น) */
  private manyKeys = new Map<string, string>();
  private shut: Manage = manageAll(() => false);
  private viewer: ViewerCan | null = null;
  /** base = ค่าที่เซิร์ฟเวอร์ยืนยัน · want = ที่เพิ่งแตะ (null = ไม่มีค้าง) · n = ครั้งล่าสุด */
  private flags: Record<Flag, { base: boolean | null; want: boolean | null; n: number; queue: Promise<void>; /** ถูกปฏิเสธไปแล้ว = ไม่แสดงแถวตลอดรอบ */ shut?: boolean }> = {
    starred: { base: null, want: null, n: 0, queue: Promise.resolve() },
    watching: { base: null, want: null, n: 0, queue: Promise.resolve() },
  };
  /** boards.get บอกดาวจริงแล้ว ไม่ต้องอ่านจากรายการบอร์ด */
  private starKnown = false;
  private spent = new WeakSet<Undo>();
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
      if (!d) return;
      const next = reuseCards(d.columns, cols);
      // ที่เดิมหมดแต่เนื้อการ์ดเปลี่ยน (วัน ป้าย คน ของการทำหลายใบ) ก็ต้องวาดใหม่
      if (!samePlaces(d.columns, cols) || next.some((x, i) => x.cards.some((k, j) => k !== d.columns[i]!.cards[j]))) this.put({ ...d, columns: next, epoch: d.epoch + 1 });
    });
  }

  private canOf(b: Pick<BoardFetch, "role" | "viewerCan">): Can {
    const edit = b.role === "EDITOR" || b.role === "ADMIN";
    const v = b.viewerCan;
    return { move: edit && (!v || v.moveCard === true) && !this.denied.move, create: edit && (!v || v.createCard === true) && !this.denied.create };
  }
  private bulkOf(role: BoardRole): CanMany {
    const edit = !!this.deps.api.many && (role === "EDITOR" || role === "ADMIN");
    return { many: edit && !this.refused.many, drop: edit && !this.refused.drop };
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
  private deny(what: keyof Can | keyof CanMany | keyof Manage, e: unknown): void {
    const card = what === "move" || what === "create";
    const lot = what === "many" || what === "drop";
    const first = card ? !this.denied[what] : lot ? !this.refused[what] : !this.shut[what];
    if (lot) this.refused = codeOf(e) === "scope_missing" ? { ...this.refused, [what]: true } : { many: true, drop: true };
    else if (codeOf(e) !== "scope_missing") {
      this.denied = { move: true, create: true };
      this.refused = { many: true, drop: true };
      this.shut = manageAll(() => true);
    } else if (card) this.denied[what] = true;
    else for (const k of what !== "moveColumn" && ONE_SCOPE.includes(what) ? ONE_SCOPE : [what]) this.shut[k] = true;
    this.whenIdle(() => {
      const d = this.data;
      if (d) this.put({ ...d, can: { move: d.can.move && !this.denied.move, create: d.can.create && !this.denied.create }, bulk: this.bulkOf(d.role), manage: this.manageOf(d.role) });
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
      this.manyKeys.clear(); // เห็นของจริงแล้ว: คำสั่งครั้งต่อไปเป็นคำสั่งใหม่เสมอ แม้หน้าตาเหมือนเดิม
      this.viewer = b.viewerCan ?? null;
      this.base = reuseCards(d?.columns ?? [], b.columns);
      for (const f of ["starred", "watching"] as const) {
        const on = b[f];
        if (on !== undefined && taps[f] === this.flags[f].n && this.flags[f].want === null) this.flags[f].base = on;
      }
      this.starKnown = b.starred !== undefined;
      this.deps.onLoadError(null);
      this.put({ name: b.name, role: b.role, can: this.canOf(b), bulk: this.bulkOf(b.role), manage: this.manageOf(b.role), starred: this.seen("starred"), watching: this.seen("watching"), columns: this.base, epoch: (d?.epoch ?? 0) + 1, now: this.deps.nowMs() });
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
    if (this.spent.has(u)) return;
    this.spent.add(u);
    if ("column" in u) return this.columnBack(u);
    if ("cards" in u) return this.whenIdle(() => this.manyBack(u));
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

  // ───────── หลายใบพร้อมกัน (จอรายการ K6a) ─────────
  /** ใบที่ยังอยู่บนบอร์ด เรียงตามลำดับบนบอร์ด · เกินเพดาน = บอก ไม่ตัดเงียบ */
  private pick(cardIds: readonly string[], keep: (p: Picked) => boolean): Picked[] {
    const cols = this.data?.columns ?? [];
    const want = new Set(cardIds);
    if (want.size > MAX_MANY) {
      this.deps.onNotice({ kind: "tooMany" });
      return [];
    }
    return cols.flatMap((x) => x.cards.filter((k) => want.has(k.id)).map((k) => locate(cols, k.id)!)).filter(keep);
  }
  /** ทั้งชุดด้วยคำสั่งเดียวกัน แบ่งทีละ MANY ใบ */
  private inParts(cards: readonly Picked[], patch: ManyPatch, play: (part: Picked[]) => Play): Part[] {
    const api = this.deps.api.many!;
    return Array.from({ length: Math.ceil(cards.length / MANY) }, (_, i) => cards.slice(i * MANY, (i + 1) * MANY)).map((part) => {
      const ids = part.map((p) => p.card.id);
      return { cards: part, play: play(part), sig: `${JSON.stringify(patch)}|${ids.join(",")}`, send: (key) => api.change(ids, patch, key) };
    });
  }
  private toEnd(toColumnId: string): (part: Picked[]) => Play {
    const at = new Date(this.deps.nowMs()).toISOString();
    return (part) => (cols) => part.reduce((l, p) => replayMove(l, { cardId: p.card.id, toColumnId, anchors: {}, at }), cols);
  }
  /** แก้เนื้อการ์ดโดยไม่ย้ายที่ */
  private edit(change: (k: KbCard) => KbCard): (part: Picked[]) => Play {
    return (part) => {
      const ids = new Set(part.map((p) => p.card.id));
      return (cols) => cols.map((x) => (x.cards.some((k) => ids.has(k.id)) ? { ...x, cards: x.cards.map((k) => (ids.has(k.id) ? change(k) : k)) } : x));
    };
  }
  private forward(act: ManyAct, cards: Picked[], parts: Part[], what: Extract<Notice, { kind: "many" }>["what"], col = "", stuck: ReadonlySet<string> = new Set()): number {
    const back = cards.filter((p) => !stuck.has(p.card.id));
    const undo: Undo | undefined = back.length ? { cards: back, act } : undefined;
    this.run({ what: act.kind === "drop" ? "drop" : "many", act, parts, back: false, stuck, ...(undo ? { undo } : {}), said: (hold) => ({ kind: "many", what, n: cards.length, col, hold, stuck: cards.length - back.length, ...(undo ? { undo } : {}) }) });
    return cards.length;
  }
  /** op cards.bulk (ย้ายคอลัมน์) — ไปท้ายคอลัมน์ `toColumnId` ตามลำดับเดิม · คืนจำนวนที่ย้าย
   *  งานที่เสร็จแล้วย้ายออกจากคอลัมน์งานเสร็จ: เซิร์ฟเวอร์ลบวันที่ทำเสร็จ และตั้งคืนเป็นวันเดิมไม่ได้ ⇒ ไม่อยู่ในการย้อน (จอถามก่อนแล้ว) */
  moveMany(cardIds: readonly string[], toColumnId: string, done = false): number {
    const to = this.data?.columns.find((x) => x.id === toColumnId);
    if (!to || !this.data?.bulk.many) return 0;
    const cards = this.pick(cardIds, (p) => p.columnId !== toColumnId && !(done && p.card.completedAt));
    if (!cards.length) return 0;
    const stuck = new Set(to.isDoneColumn ? [] : cards.flatMap((p) => (p.card.completedAt ? [p.card.id] : [])));
    return this.forward({ kind: "move" }, cards, this.inParts(cards, { toColumnId }, this.toEnd(toColumnId)), done ? "done" : "moved", to.name, stuck);
  }
  /** ทำเสร็จ = ย้ายไปคอลัมน์งานเสร็จคอลัมน์แรก (กติกาเดียวกับ cards.complete) */
  finishMany(cardIds: readonly string[]): number {
    const to = this.data?.columns.find((x) => x.isDoneColumn);
    return to ? this.moveMany(cardIds, to.id, true) : 0;
  }
  /** op cards.bulkArchive */
  archiveMany(cardIds: readonly string[]): number {
    const api = this.deps.api.many;
    if (!api || !this.data?.bulk.drop) return 0;
    const cards = this.pick(cardIds, () => true);
    if (!cards.length) return 0;
    const parts = this.inParts(cards, { toColumnId: "" }, (part) => {
      const gone = new Set(part.map((p) => p.card.id));
      return (cols) => cols.map((x) => (x.cards.some((k) => gone.has(k.id)) ? { ...x, cards: x.cards.filter((k) => !gone.has(k.id)) } : x));
    }).map((x): Part => {
      const ids = x.cards.map((p) => p.card.id);
      return { ...x, sig: `drop|${ids.join(",")}`, send: (key) => api.archive(ids, key) };
    });
    return this.forward({ kind: "drop" }, cards, parts, "dropped");
  }
  /** op cards.bulk (กำหนดส่ง · null = ล้าง) · `known` = ใบที่ค่าเดิมเชื่อได้ (ใบสะท้อนไม่บอกวันของต้นฉบับ ย้อนแล้ววันจริงจะหาย) */
  dueMany(cardIds: readonly string[], dueAt: string | null, known: ReadonlySet<string>): number {
    if (!this.data?.bulk.many) return 0;
    const cards = this.pick(cardIds, (p) => p.card.dueAt !== dueAt || !known.has(p.card.id));
    if (!cards.length) return this.same(cardIds);
    return this.forward({ kind: "due", to: dueAt }, cards, this.inParts(cards, { dueAt }, this.edit((k) => ({ ...k, dueAt }))), "due", "", new Set(cards.flatMap((p) => (known.has(p.card.id) ? [] : [p.card.id]))));
  }
  /** op cards.bulk (เพิ่มป้าย) — ป้ายเดิมอยู่ครบ */
  labelMany(cardIds: readonly string[], labels: Tag[]): number {
    if (!this.data?.bulk.many || !labels.length) return 0;
    const names = labels.map((l) => l.name);
    const cards = this.pick(cardIds, (p) => names.some((n) => !p.card.labels.includes(n)));
    if (!cards.length) return this.same(cardIds);
    return this.forward({ kind: "labels", labels }, cards, this.inParts(cards, { addLabelIds: labels.map((l) => l.id) }, this.edit((k) => ({ ...k, labels: [...k.labels, ...names.filter((n) => !k.labels.includes(n))] }))), "labels");
  }
  /** op cards.bulk (เพิ่มผู้รับผิดชอบ) — คนเดิมอยู่ครบ · `had` = ทุกคนที่รับผิดชอบอยู่ก่อนกด (boards.table) */
  assignMany(cardIds: readonly string[], people: Person[], had: Readonly<Record<string, readonly string[]>>): number {
    if (!this.data?.bulk.many || !people.length) return 0;
    const ids = people.map((p) => p.userId);
    const cards = this.pick(cardIds, (p) => ids.some((u) => !had[p.card.id]?.includes(u)));
    if (!cards.length) return this.same(cardIds);
    const stuck = new Set(cards.flatMap((p) => (had[p.card.id] ? [] : [p.card.id])));
    return this.forward({ kind: "people", people, had }, cards, this.inParts(cards, { addAssigneeUserIds: ids }, this.edit((k) => ({ ...k, assigneeUserId: k.assigneeUserId ?? ids[0]! }))), "people", "", stuck);
  }
  private same(cardIds: readonly string[]): 0 {
    if (cardIds.length <= MAX_MANY) this.deps.onNotice({ kind: "same" });
    return 0;
  }
  /** ขึ้นจอทั้งชุดทันที · ส่งทีละส่วนในคิวเดียวกับการย้าย · ส่งถี่เกินเพดาน = รอแล้วส่งส่วนเดิมต่อ (คีย์เดิม)
   *  ส่วนไหนล้ม ส่วนนั้นกลับที่เดิมและที่เหลือไม่ส่ง (ย้อนกลับ: ติดที่ใบเดียว ใบอื่นทำต่อ) · จบแล้วบอกครั้งเดียว · ออกจากจอไปแล้วยังส่งต่อจนจบ */
  private run(job: Job): void {
    const d = this.data;
    if (!d) return;
    const { parts, back, undo } = job;
    const gen = this.gen;
    const total = parts.reduce((n, x) => n + x.cards.length, 0);
    const ok: Picked[] = [];
    const lost: Picked[] = [];
    let bad: unknown = null;
    let stop = false;
    /** กดย้อนไปแล้ว: แถบเป็นของการย้อน */
    const say = (n: Notice) => this.whenIdle(() => (undo && this.spent.has(undo) ? undefined : this.deps.onNotice(n)));
    const working = (wait: boolean) => say({ kind: "working", back, n: ok.length + lost.length, total, wait, ...(undo ? { undo } : {}) });
    this.ops.push(...parts.map((x) => x.play));
    this.put({ ...d, columns: parts.reduce((l, x) => x.play(l), d.columns), epoch: d.epoch + 1 });
    if (parts.length > 1) working(false);
    else say(job.said(true));
    parts.forEach((part, i) => {
      const key = this.manyKeys.get(part.sig) ?? this.deps.newKey();
      this.begin();
      this.queue = this.queue.then(async () => {
        const drop = () => {
          this.ops = this.ops.filter((x) => x !== part.play);
        };
        try {
          if (gen !== this.gen || stop) throw new Dropped();
          const r = await sendKeyed(() => part.send(key), this.deps.sleep, () => working(true));
          this.manyKeys.delete(part.sig);
          this.base = part.play(this.base);
          drop();
          const missed = new Map(r.skipped.map((x) => [x.id, x.reason]));
          if (missed.size) this.stale = true; // จอต้องตามของจริงของใบที่ถูกข้าม
          ok.push(...part.cards.filter((p) => !missed.has(p.card.id)));
          lost.push(...part.cards.filter((p) => missed.has(p.card.id) && missed.get(p.card.id) !== ALREADY));
        } catch (e) {
          drop();
          this.stale = true;
          lost.push(...part.cards);
          if (!(e instanceof Dropped)) {
            bad = e;
            const s = statusOf(e);
            if (unanswered(e) || inProgress(e)) this.manyKeys.set(part.sig, key);
            else this.manyKeys.delete(part.sig);
            // การ์ดใบนี้ใบเดียวมีปัญหา (หาย ติดเพดานคอลัมน์) ⇒ ใบอื่นยังเอากลับได้
            stop = !(back && part.cards.length === 1 && (s === 404 || s === 409 || s === 422));
            if (refused(e)) this.deny(job.what, e);
            else if (unanswered(e)) this.gen++;
          }
        } finally {
          this.sync();
          this.end();
          if (i === parts.length - 1) {
            if (ok.length) this.deps.onWritten?.(); // ครั้งเดียวตอนจบ — จอบอร์ดข้างหลังไม่ต้องโหลดทุกคำสั่ง
            this.settle(job, ok, lost, bad, say);
          } else if (parts.length > 1 && !stop && gen === this.gen) working(false);
        }
      });
    });
  }
  private settle(job: Job, ok: Picked[], lost: Picked[], bad: unknown, say: (n: Notice) => void): void {
    if (!lost.length) return say(job.said(false));
    const no = refused(bad);
    const undoable = ok.filter((p) => !job.stuck?.has(p.card.id));
    const n: Notice = job.back
      ? { kind: "backLeft", left: lost.length, error: bad, ...(no ? {} : { again: { cards: lost, act: job.act } }) }
      : no && !ok.length
        ? { kind: "denied", what: job.what }
        : !ok.length && bad !== null
          ? { kind: "failed", error: bad }
          : { kind: "partly", n: ok.length, left: lost.length, error: bad, ...(undoable.length ? { undo: { cards: undoable, act: job.act } } : {}) };
    if (!this.alive) this.deps.onLate?.(n);
    else if (n.kind !== "denied") say(n); // เรื่องสิทธิ์ `deny` บอกไปแล้ว
  }
  /** ย้อนทั้งชุด (และทำต่อเมื่อย้อนไม่ครบ) — เฉพาะใบที่ยังเป็นอย่างที่เราทำไว้ */
  private manyBack(u: { cards: Picked[]; act: ManyAct }): void {
    const d = this.data;
    const api = this.deps.api.many;
    if (!d || !api) return;
    const { act } = u;
    const homes = u.cards.filter((p) => d.columns.some((x) => x.id === p.columnId));
    const now = (p: Picked) => locate(d.columns, p.card.id);
    let parts: Part[] = [];
    let end = false;
    if (act.kind === "drop") {
      const back = homes.filter((p) => !now(p));
      const exact = back.length <= EXACT && d.can.move;
      end = !exact;
      let cols = d.columns;
      parts = back.map((p) => {
        const { cols: next, anchors } = putBack(cols, p, exact);
        cols = next;
        const { id } = p.card;
        return {
          cards: [p],
          play: (l) => putBack(l, p, exact).cols,
          sig: `restore|${id}|${JSON.stringify(anchors)}`,
          send: async (key) => {
            // op cards.restore (กลับท้ายคอลัมน์) แล้ว cards.move กลับที่เดิม
            const r = await api.restore(id, key);
            if (exact && (anchors.beforeCardId || anchors.afterCardId)) {
              // กู้สำเร็จแล้ว แค่คืนลำดับไม่ได้ = อยู่ท้ายคอลัมน์ ไม่ใช่การกู้ล้ม · ถี่เกินเพดาน = ให้ตัวส่งรอแล้วส่งใหม่ทั้งคู่ (คีย์เดิม ไม่ทำซ้ำ)
              await this.deps.api.move(id, p.columnId, anchors, `${key}-at`).catch((e) => {
                if (statusOf(e) === 429) throw e;
                this.stale = true;
              });
            } else if (r.columnId && r.columnId !== p.columnId) this.stale = true;
            return { skipped: [] };
          },
        };
      });
    } else if (act.kind === "move") {
      const back = homes.filter((p) => (now(p)?.columnId ?? p.columnId) !== p.columnId);
      const exact = back.length <= EXACT && d.can.move;
      end = !exact;
      if (exact) {
        const at = new Date(this.deps.nowMs()).toISOString();
        let cols = d.columns;
        parts = back.map((p) => {
          const { id } = p.card;
          const res = applyMove(cols, id, p.columnId, indexOfOrigin(cols, id, p), at)!;
          cols = res.cols;
          return {
            cards: [p],
            play: (l) => replayMove(l, { cardId: id, toColumnId: p.columnId, anchors: res.anchors, at }),
            sig: `move|${id}|${p.columnId}|${JSON.stringify(res.anchors)}`,
            // op cards.move
            send: async (key) => {
              const r = await this.deps.api.move(id, p.columnId, res.anchors, key);
              if (r.placedAt === "end" && (res.anchors.beforeCardId ?? res.anchors.afterCardId)) this.stale = true;
              return { skipped: [] };
            },
          };
        });
      } else parts = [...new Set(back.map((p) => p.columnId))].flatMap((col) => this.inParts(back.filter((p) => p.columnId === col), { toColumnId: col }, this.toEnd(col)));
    } else {
      const here = u.cards.filter((p) => now(p));
      if (act.kind === "due") {
        const back = here.filter((p) => now(p)!.card.dueAt === act.to && p.card.dueAt !== act.to);
        parts = [...new Set(back.map((p) => p.card.dueAt))].flatMap((dueAt) => this.inParts(back.filter((p) => p.card.dueAt === dueAt), { dueAt }, this.edit((k) => ({ ...k, dueAt }))));
      } else {
        // ใบละชุดของที่เพิ่งเพิ่มจริง (ของที่มีอยู่ก่อนไม่แตะ) · ชุดเดียวกัน = คำสั่งเดียว
        const added = (p: Picked) => (act.kind === "labels" ? act.labels.filter((l) => !p.card.labels.includes(l.name)).map((l) => l.id) : act.people.filter((x) => !act.had[p.card.id]?.includes(x.userId)).map((x) => x.userId));
        const groups = new Map<string, Picked[]>();
        for (const p of here) if (added(p).length) groups.set(added(p).join(), [...(groups.get(added(p).join()) ?? []), p]);
        parts = [...groups.values()].flatMap((l) => {
          const ids = added(l[0]!);
          if (act.kind === "people") {
            const was = new Map(l.map((p) => [p.card.id, p.card.assigneeUserId]));
            return this.inParts(l, { removeAssigneeUserIds: ids }, this.edit((k) => ({ ...k, assigneeUserId: k.assigneeUserId && ids.includes(k.assigneeUserId) ? (was.get(k.id) ?? null) : k.assigneeUserId })));
          }
          const names = act.labels.filter((x) => ids.includes(x.id)).map((x) => x.name);
          return this.inParts(l, { removeLabelIds: ids }, this.edit((k) => ({ ...k, labels: k.labels.filter((n) => !names.includes(n)) })));
        });
      }
    }
    if (!parts.length) {
      this.deps.onNotice({ kind: "undoGone" });
      void this.load(true);
      return;
    }
    this.run({ what: act.kind === "drop" ? "drop" : "many", act, parts, back: true, said: (hold) => (hold ? { kind: "working", back: true, n: 0, total: parts[0]!.cards.length, wait: false } : { kind: "manyBack", end, gone: act.kind !== "move" }) });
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
