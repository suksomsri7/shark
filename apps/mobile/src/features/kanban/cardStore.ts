// ตัวเก็บสถานะของการ์ดหนึ่งใบ — ไม่แตะ React/เครือข่าย (ข้อสอบ: apps/mobile/qc/kanban-k5a-logic.mjs) · หลักเดียวกับ boardStore.ts
//   base = ข้อมูลที่เซิร์ฟเวอร์ยืนยันแล้ว · ops = การแก้ที่ยังไม่รู้ผล · ที่เห็นบนจอ = base + ops เสมอ ⇒ ถูกปฏิเสธก็แค่เอาออก
//   🔴 ผลโหลดใช้ได้เมื่อไม่มีการเขียนคาบเกี่ยว (`writes`) — ไม่งั้นของเก่าทับการแก้ที่เพิ่งทำ
//   คำสั่งส่งทีละตัวตามลำดับ (`queue`): ติ๊กข้อที่เพิ่งเพิ่มต้องรอ id จริงก่อน
//   ลบขั้นตอน: ซ่อนจากจอทันที แต่ส่งจริงเมื่อแถบ "ย้อนกลับ" หายไป (เซิร์ฟเวอร์ลบถาวร กู้คืนไม่ได้)
import type { BoardFetch } from "./boardStore";
import { applyMove, indexOfOrigin, locate, replayMove, type Anchors, type BoardRole, type KbColumn, type Origin } from "./model";
import { codeOf, RESYNC_MS, sendKeyed, statusOf, unanswered } from "./net";

export type Person = { userId: string; name: string };
export type Step = { id: string; text: string; done: boolean };
export type Checklist = { id: string; title: string; items: Step[] };
/** by: คนเขียน · ผู้ช่วยเขียน · กฎอัตโนมัติเขียน (ห้ามแสดงสองอย่างหลังเป็นคำพูดของคน) */
export type CardComment = { id: string; name: string; body: string; at: string; by: "person" | "assistant" | "rule" };
export type CardFile = { id: string; name: string; image: boolean; url: string; by: string; at: string; cover: boolean };
export type CardInfo = {
  id: string;
  title: string;
  boardId: string;
  boardName: string;
  columnId: string;
  completedAt: string | null;
  dueAt: string | null;
  archived: boolean;
  /** การ์ดสะท้อนจากบอร์ดอื่น — คน/ป้ายที่อ่านได้ไม่ใช่ของจริง ห้ามแก้ (จะทับของต้นฉบับ) */
  mirror: boolean;
  people: Person[];
  labels: string[];
  /** ข้อความล้วน (ดู richtext.ts) */
  text: string;
  lossy: boolean;
  checklists: Checklist[];
  comments: CardComment[];
  files: CardFile[];
};
export type CardGroup = "move" | "edit" | "label" | "comment" | "archive";
export type CardCan = Record<CardGroup, boolean> & { restore: boolean };
export type CardData = { card: CardInfo; columns: KbColumn[]; can: CardCan; now: number };
export type CardUndo = { kind: "move"; origin: Origin } | { kind: "step"; id: string };
export type CardNotice =
  | { kind: "moved"; col: string; undo: CardUndo }
  | { kind: "completed"; undo: CardUndo }
  | { kind: "stepGone"; undo: CardUndo }
  | { kind: "undone" }
  | { kind: "undoGone" }
  | { kind: "restored" }
  | { kind: "commented" }
  | { kind: "denied"; what: CardGroup }
  | { kind: "failed"; error: unknown };

export type CardApi = {
  open(): Promise<{ card: CardInfo; board: BoardFetch }>;
  move(toColumnId: string, anchors: Anchors, key: string): Promise<{ columnId: string; completedAt: string | null }>;
  complete(key: string): Promise<unknown>;
  update(patch: { title?: string; description?: string | null }, key: string): Promise<unknown>;
  setDue(dueAt: string | null, key: string): Promise<unknown>;
  setPeople(userIds: string[], key: string): Promise<unknown>;
  setLabels(labelIds: string[], key: string): Promise<unknown>;
  archive(key: string): Promise<unknown>;
  restore(key: string): Promise<unknown>;
  addChecklist(title: string, key: string): Promise<{ id: string }>;
  addStep(checklistId: string, text: string, key: string): Promise<{ id: string }>;
  tickStep(stepId: string, done: boolean, key: string): Promise<unknown>;
  dropStep(stepId: string, key: string): Promise<unknown>;
  comment(body: string, key: string): Promise<{ id: string; createdAt: string | null }>;
};
export type CardDeps = {
  api: CardApi;
  newKey(): string;
  nowMs(): number;
  sleep(ms: number): Promise<void>;
  onData(d: CardData): void;
  onNotice(n: CardNotice): void;
  onLoadError(e: unknown | null): void;
  /** บันทึกที่เซิร์ฟเวอร์สำเร็จ ⇒ จอบอร์ดโหลดใหม่ */
  onWritten(boardId: string): void;
};

type Base = { card: CardInfo; columns: KbColumn[]; role: BoardRole; moveOk: boolean };
type Apply = (b: Base) => Base;
/** silent = บอร์ดไม่แสดงสิ่งนี้ (ขั้นตอน ความเห็น) ไม่ต้องให้บอร์ดโหลดใหม่ */
type Op = { apply: Apply; silent?: boolean };
const onCard = (fn: (k: CardInfo) => CardInfo): Apply => (b) => ({ ...b, card: fn(b.card) });
const onSteps = (fn: (l: Step[], listId: string) => Step[]): Apply => onCard((k) => ({ ...k, checklists: k.checklists.map((l) => ({ ...l, items: fn(l.items, l.id) })) }));

class Dropped extends Error {}

export class CardStore {
  data: CardData | null = null;
  private base: Base | null = null;
  private ops: Op[] = [];
  private alive = true;
  private pending = 0;
  private writes = 0;
  private stale = false;
  private unsure = false;
  private seq = 0;
  private gen = 0;
  private tmp = 0;
  /** id ชั่วคราว → id จริง (ข้อที่เพิ่งเพิ่ม) */
  private real = new Map<string, string>();
  private denied = new Set<CardGroup>();
  private queue: Promise<void> = Promise.resolve();
  private held: { id: string; op: Op } | null = null;
  /** ที่เดิมก่อนกดทำเสร็จในรอบนี้ ⇒ กดวงกลมซ้ำ = กลับที่เดิม */
  private before: Origin | null = null;
  private usedUndo: CardUndo | null = null;

  constructor(private readonly deps: CardDeps) {}

  setAlive(on: boolean): void {
    this.alive = on;
  }

  private now(): string {
    return new Date(this.deps.nowMs()).toISOString();
  }
  private view(): Base | null {
    return this.base && this.ops.reduce<Base>((b, o) => o.apply(b), this.base);
  }
  private emit(): void {
    const v = this.view();
    if (!v || !this.alive) return;
    const edit = v.role === "EDITOR" || v.role === "ADMIN";
    const ok = (g: CardGroup) => edit && !v.card.archived && !this.denied.has(g);
    this.data = {
      card: v.card,
      columns: v.columns,
      can: { move: ok("move") && v.moveOk, edit: ok("edit"), label: ok("label") && ok("edit"), comment: ok("comment"), archive: ok("archive"), restore: edit && v.card.archived && !this.denied.has("archive") },
      now: this.deps.nowMs(),
    };
    this.deps.onData(this.data);
  }

  /** op cards.get + cards.detail + boards.get */
  async load(quiet = false, attempt = 0): Promise<void> {
    const my = ++this.seq;
    const at = this.writes;
    let r: { card: CardInfo; board: BoardFetch };
    try {
      r = await this.deps.api.open();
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
    if (this.pending > 0) {
      this.stale = true; // โหลดใหม่เมื่อส่งครบ
      return;
    }
    if (at !== this.writes) return this.load(quiet);
    this.unsure = false;
    this.base = { card: r.card, columns: r.board.columns, role: r.board.role, moveOk: r.board.viewerCan?.moveCard !== false };
    this.deps.onLoadError(null);
    this.emit();
  }

  /** ขึ้นจอทันที → ส่งตามคิว → ยืนยันลง base หรือเอาออก · `send` คืนวิธีลง base ได้เอง (เช่นใส่ id จริง) */
  private write(group: CardGroup, apply: Apply, send: () => Promise<Apply | void>, held?: Op, silent = false): Promise<void> {
    const boardId = this.base?.card.boardId ?? "";
    const op: Op = held ?? { apply, silent };
    if (!held) {
      this.ops.push(op);
      this.emit();
    }
    const gen = this.gen;
    this.pending++;
    this.writes++;
    const done = this.queue.then(async () => {
      const drop = () => {
        this.ops = this.ops.filter((x) => x !== op);
      };
      try {
        if (gen !== this.gen) throw new Dropped();
        const settle = await send();
        if (this.base) this.base = (settle ?? op.apply)(this.base);
        drop();
        if (!op.silent) this.deps.onWritten(boardId);
      } catch (e) {
        drop();
        this.stale = true;
        if (statusOf(e) === 403) this.deny(group, e);
        else if (!(e instanceof Dropped)) {
          if (unanswered(e)) this.gen++; // เน็ตตาย: ที่ค้างคิวไม่ต้องรอหมดเวลาทีละตัว
          if (this.alive) this.deps.onNotice({ kind: "failed", error: e });
        }
        throw e;
      } finally {
        this.emit();
        this.pending--;
        this.writes++;
        if (this.pending === 0 && this.stale && this.alive) {
          this.stale = false;
          this.unsure = true;
          void this.load(true);
        }
      }
    });
    this.queue = done.catch(() => {});
    return done;
  }
  private go(group: CardGroup, apply: Apply, send: () => Promise<Apply | void>, silent = false): void {
    if (!this.data?.can[group]) return;
    void this.write(group, apply, send, undefined, silent).catch(() => {});
  }
  private keyed<T>(run: (key: string) => Promise<T>): () => Promise<T> {
    const key = this.deps.newKey();
    return () => sendKeyed(() => run(key), this.deps.sleep);
  }
  /** ขาดสิทธิ์รายข้อ = ซ่อนตัวควบคุมกลุ่มนั้น · 403 อื่น (ยศบอร์ด/ร้าน/ระบบ) = อ่านอย่างเดียวทั้งใบ */
  private deny(what: CardGroup, e: unknown): void {
    const first = !this.denied.has(what);
    for (const g of codeOf(e) === "scope_missing" ? [what] : (["move", "edit", "label", "comment", "archive"] as const)) this.denied.add(g);
    if (first && this.alive) this.deps.onNotice({ kind: "denied", what });
  }

  // ───────── ช่องข้อมูล ─────────
  rename(title: string): void {
    const t = title.trim();
    if (!t || t === this.data?.card.title) return;
    const send = this.keyed((key) => this.deps.api.update({ title: t }, key));
    this.go("edit", (b) => ({ ...b, card: { ...b.card, title: t } }), async () => void (await send()));
  }
  describe(text: string): void {
    const t = text.trim();
    if (t === this.data?.card.text) return;
    const send = this.keyed((key) => this.deps.api.update({ description: t || null }, key));
    this.go("edit", onCard((k) => ({ ...k, text: t, lossy: false })), async () => void (await send()));
  }
  setDue(dueAt: string | null): void {
    if (dueAt === this.data?.card.dueAt) return;
    const send = this.keyed((key) => this.deps.api.setDue(dueAt, key));
    this.go("edit", onCard((k) => ({ ...k, dueAt })), async () => void (await send()));
  }
  setPeople(people: Person[]): void {
    const now = this.data?.card;
    const ids = people.map((p) => p.userId);
    if (!now || now.mirror || [...ids].sort().join() === now.people.map((p) => p.userId).sort().join()) return;
    const send = this.keyed((key) => this.deps.api.setPeople(ids, key));
    this.go("edit", onCard((k) => ({ ...k, people })), async () => void (await send()));
  }
  setLabels(labels: { id: string; name: string }[]): void {
    const now = this.data?.card;
    const names = labels.map((l) => l.name);
    if (!now || now.mirror || [...names].sort().join("\n") === [...now.labels].sort().join("\n")) return;
    const send = this.keyed((key) => this.deps.api.setLabels(labels.map((l) => l.id), key));
    this.go("label", onCard((k) => ({ ...k, labels: names })), async () => void (await send()));
  }

  // ───────── ย้าย / ทำเสร็จ ─────────
  private relocate(toColumnId: string, index: number, notice: (undo: CardUndo) => CardNotice): Origin | null {
    const d = this.data;
    if (!d?.can.move) return null;
    const id = d.card.id;
    const at = this.now();
    const from = locate(d.columns, id);
    const res = applyMove(d.columns, id, toColumnId, index, at);
    if (!from || !res) return null;
    const { columnId, index: i, nextId, prevId } = from;
    const origin: Origin = { columnId, index: i, nextId, prevId };
    const op = { cardId: id, toColumnId, anchors: res.anchors, at };
    const done = !!d.columns.find((x) => x.id === toColumnId)?.isDoneColumn;
    const apply: Apply = (b) => ({ ...b, columns: replayMove(b.columns, op), card: { ...b.card, columnId: toColumnId, completedAt: done ? (b.card.completedAt ?? at) : null } });
    const send = this.keyed((key) => this.deps.api.move(toColumnId, res.anchors, key));
    this.deps.onNotice(notice({ kind: "move", origin }));
    this.go("move", apply, async () => {
      const r = await send();
      return (b) => {
        const n = apply(b);
        return { ...n, card: { ...n.card, completedAt: r.completedAt } };
      };
    });
    return origin;
  }
  /** op cards.move — ไปท้ายคอลัมน์ */
  move(toColumnId: string): void {
    const d = this.data;
    const col = d?.columns.find((x) => x.id === toColumnId);
    if (!d || !col || toColumnId === d.card.columnId) return;
    this.before = null;
    this.relocate(toColumnId, col.cards.length, (undo) => ({ kind: "moved", col: col.name, undo }));
  }
  /** วงกลมหน้าชื่อ · op cards.complete · กดซ้ำ = กลับที่เดิม (cards.move) · "pick" = ไม่รู้ที่เดิม ให้จอเปิดแผ่นเลือกคอลัมน์ */
  toggleDone(): "ok" | "pick" {
    const d = this.data;
    if (!d?.can.move) return "ok";
    if (d.card.completedAt) {
      const o = this.before;
      if (!o || !d.columns.some((x) => x.id === o.columnId)) return "pick";
      this.before = null;
      this.relocate(o.columnId, indexOfOrigin(d.columns, d.card.id, o), () => ({ kind: "undone" }));
      return "ok";
    }
    const to = d.columns.find((x) => x.isDoneColumn);
    const from = locate(d.columns, d.card.id);
    if (!to || !from) return "ok";
    const at = this.now();
    const op = { cardId: d.card.id, toColumnId: to.id, anchors: {}, at };
    const origin: Origin = { columnId: from.columnId, index: from.index, nextId: from.nextId, prevId: from.prevId };
    this.before = from.columnId === to.id ? null : origin;
    const send = this.keyed((key) => this.deps.api.complete(key));
    this.deps.onNotice({ kind: "completed", undo: { kind: "move", origin } });
    this.go("move", (b) => ({ ...b, columns: replayMove(b.columns, op), card: { ...b.card, columnId: to.id, completedAt: at } }), async () => void (await send()));
    return "ok";
  }

  // ───────── คลัง ─────────
  /** op cards.archive */
  archive(): void {
    const send = this.keyed((key) => this.deps.api.archive(key));
    this.go("archive", onCard((k) => ({ ...k, archived: true })), async () => void (await send()));
  }
  /** op cards.restore — ใช้แทนรหัสเลิกทำ (ไม่หมดอายุ) */
  restore(): void {
    if (!this.data?.can.restore) return;
    const send = this.keyed((key) => this.deps.api.restore(key));
    this.deps.onNotice({ kind: "restored" });
    void this.write("archive", onCard((k) => ({ ...k, archived: false })), async () => {
      await send();
      this.stale = true; // การ์ดกลับไปท้ายคอลัมน์ — ลำดับจริงมาจากเซิร์ฟเวอร์
    }).catch(() => {});
  }

  // ───────── ขั้นตอนงาน ─────────
  /** op checklist-items.create · `checklistId` null = ยังไม่มีเช็กลิสต์ ⇒ สร้างชุดแรกก่อน (checklists.create) */
  addStep(checklistId: string | null, text: string, firstTitle: string): void {
    const t = text.trim();
    if (!t || !this.data?.can.edit) return;
    const id = `tmp-${++this.tmp}`;
    const step: Step = { id, text: t, done: false };
    const known = checklistId ?? this.data.card.checklists[0]?.id ?? null;
    const list = known ?? `tmp-l${this.tmp}`;
    const makeList = known ? null : this.keyed((key) => this.deps.api.addChecklist(firstTitle, key));
    const key = this.deps.newKey();
    const put = (listId: string, s: Step): Apply => onCard((k) => {
      // ชุดที่เพิ่งสร้างอาจได้ id จริงไปแล้วระหว่างที่ข้อถัดไปยังรอคิว
      const same = (l: Checklist) => l.id === listId || l.id === this.real.get(listId);
      const lists = k.checklists.some(same) ? k.checklists : [...k.checklists, { id: listId, title: firstTitle, items: [] }];
      return { ...k, checklists: lists.map((l) => (same(l) ? { ...l, items: [...l.items, s] } : l)) };
    });
    this.go("edit", put(list, step), async () => {
      const listId = makeList ? (await makeList()).id : this.idOf(list);
      this.real.set(list, listId);
      const made = await sendKeyed(() => this.deps.api.addStep(listId, t, key), this.deps.sleep);
      this.real.set(id, made.id);
      return put(listId, { ...step, id: made.id });
    }, true);
  }
  /** id ที่เซิร์ฟเวอร์รู้จัก · ข้อที่เพิ่มไม่สำเร็จ = เลิกคำสั่งที่ตามมา */
  private idOf(id: string): string {
    const r = this.real.get(id) ?? id;
    if (r.startsWith("tmp-")) throw new Dropped();
    return r;
  }
  private isStep(id: string): (s: Step) => boolean {
    return (s) => s.id === id || s.id === this.real.get(id);
  }
  /** op checklist-items.update */
  tick(stepId: string, done: boolean): void {
    const key = this.deps.newKey();
    const me = this.isStep(stepId);
    this.go("edit", onSteps((l) => l.map((s) => (me(s) ? { ...s, done } : s))), async () => {
      const real = this.idOf(stepId);
      await sendKeyed(() => this.deps.api.tickStep(real, done, key), this.deps.sleep);
    }, true);
  }
  /** op checklist-items.delete — ยังไม่ส่งจนกว่า `flush` */
  removeStep(stepId: string): void {
    if (!this.data?.can.edit) return;
    this.flush();
    const me = this.isStep(stepId);
    const op: Op = { silent: true, apply: onSteps((l) => l.filter((s) => !me(s))) };
    this.held = { id: stepId, op };
    this.ops.push(op);
    this.emit();
    this.deps.onNotice({ kind: "stepGone", undo: { kind: "step", id: stepId } });
  }
  /** แถบย้อนกลับหายแล้ว/ออกจากจอ ⇒ ลบจริง */
  flush(): void {
    const h = this.held;
    if (!h) return;
    this.held = null;
    const key = this.deps.newKey();
    void this.write("edit", h.op.apply, async () => {
      const real = this.idOf(h.id);
      await sendKeyed(() => this.deps.api.dropStep(real, key), this.deps.sleep);
    }, h.op).catch(() => {});
  }

  // ───────── ความเห็น ─────────
  /** op comments.create — โยน error เพื่อให้ช่องพิมพ์คืนข้อความ (แถบบอกเหตุไปแล้ว) */
  async comment(body: string, name: string, key: string): Promise<void> {
    if (!this.data?.can.comment) return;
    const row: CardComment = { id: `tmp-${++this.tmp}`, name, body, at: this.now(), by: "person" };
    const put = (c: CardComment): Apply => onCard((k) => ({ ...k, comments: [...k.comments, c] }));
    await this.write("comment", put(row), async () => {
      const r = await sendKeyed(() => this.deps.api.comment(body, key), this.deps.sleep);
      return put({ ...row, id: r.id, at: r.createdAt ?? row.at });
    }, undefined, true);
    if (this.alive) this.deps.onNotice({ kind: "commented" });
  }

  /** ปุ่ม "ย้อนกลับ" บนแถบ — กดซ้ำก่อนจอวาดใหม่ไม่ทำสองครั้ง */
  undo(u: CardUndo): void {
    if (this.usedUndo === u) return;
    this.usedUndo = u;
    if (u.kind === "step") {
      if (this.held?.id !== u.id) return;
      const { op } = this.held;
      this.held = null;
      this.ops = this.ops.filter((x) => x !== op);
      this.emit();
      return;
    }
    const d = this.data;
    if (!d?.can.move) return;
    this.before = null;
    const ok = d.columns.some((x) => x.id === u.origin.columnId) && this.relocate(u.origin.columnId, indexOfOrigin(d.columns, d.card.id, u.origin), () => ({ kind: "undone" }));
    if (!ok) this.deps.onNotice({ kind: "undoGone" });
  }
}
