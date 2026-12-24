// ตัวเก็บสถานะของการ์ดหนึ่งใบ — ไม่แตะ React/เครือข่าย (ข้อสอบ: apps/mobile/qc/kanban-k5a-logic.mjs) · หลักเดียวกับ boardStore.ts
//   base = ข้อมูลที่เซิร์ฟเวอร์ยืนยันแล้ว · ops = การแก้ที่ยังไม่รู้ผล · ที่เห็นบนจอ = base + ops เสมอ ⇒ ถูกปฏิเสธก็แค่เอาออก
//   🔴 ผลโหลดใช้ได้เมื่อไม่มีการเขียนคาบเกี่ยว (`writes`) — ไม่งั้นของเก่าทับการแก้ที่เพิ่งทำ
//   คำสั่งส่งทีละตัวตามลำดับ (`queue`): ติ๊กข้อที่เพิ่งเพิ่มต้องรอ id จริงก่อน
//   🔴 แผ่นทุกแผ่นส่ง "ค่าใหม่" พร้อม "ค่าที่เห็นตอนเลือก" (`was`) — store คิดเฉพาะส่วนที่ผู้ใช้เปลี่ยน แล้ววางบนค่าล่าสุด
//   🔴 ข้อความที่พิมพ์แล้วส่งไม่สำเร็จ ไม่ว่าเหตุใด กลับเข้า `notes` เสมอ (drafts.ts) แม้ปิดจอไปแล้ว
//   ลบขั้นตอน: ซ่อนจากจอทันที แต่ส่งจริงเมื่อแถบ "ย้อนกลับ" หายไป (เซิร์ฟเวอร์ลบถาวร กู้คืนไม่ได้)
import type { BoardFetch } from "./boardStore";
import { blankNotes, sameKey, type CardNotes, type Kept, type KeptStep } from "./drafts";
import { applyMove, indexOfOrigin, locate, replayMove, type Anchors, type BoardRole, type KbColumn, type Origin } from "./model";
import { codeOf, RESYNC_MS, sendKeyed, statusOf, unanswered } from "./net";
import { toStored } from "./richtext";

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
  /** ข้อความล้วน (ดู richtext.ts) · lossy = มีรูปแบบที่แอปรักษาไม่ได้ ⇒ อ่านอย่างเดียว */
  text: string;
  lossy: boolean;
  checklists: Checklist[];
  comments: CardComment[];
  files: CardFile[];
};
export type CardGroup = "move" | "edit" | "label" | "comment" | "archive";
/** steps: ขั้นตอนงาน — การ์ดสะท้อนอ่านอย่างเดียว (เซิร์ฟเวอร์ตรวจสิทธิ์ที่บอร์ดต้นฉบับ อาจปฏิเสธทั้งที่แก้ใบนี้ได้) */
export type CardCan = Record<CardGroup, boolean> & { restore: boolean; steps: boolean };
/** ข้อความที่พิมพ์แล้วยังไม่ได้บันทึก */
export type Unsent = { title: Kept | null; detail: Kept | null; steps: Pick<KeptStep, "id" | "listId" | "text">[] };
export type CardData = { card: CardInfo; columns: KbColumn[]; can: CardCan; unsent: Unsent; now: number };
export type Tag = { id: string; name: string };
/** all = ชุดเต็มหลังแก้ (คำสั่งตั้งทั้งชุดของวันนี้) · add/remove = เฉพาะที่ผู้ใช้เปลี่ยน (พร้อมสลับเมื่อเซิร์ฟเวอร์มีคำสั่งเพิ่ม/เอาออก — แก้ที่ cardWrites ใน api.ts จุดเดียว) */
export type SetChange = { all: string[]; add: string[]; remove: string[] };
export type CardUndo = { kind: "move"; origin: Origin } | { kind: "step"; id: string } | { kind: "detail"; saved: string; back: string };
export type CardNotice =
  | { kind: "moved"; col: string; undo: CardUndo }
  | { kind: "completed"; undo: CardUndo }
  | { kind: "stepGone"; undo: CardUndo }
  | { kind: "undone" }
  /** บันทึกรายละเอียดแล้ว / คืนข้อความเดิมแล้ว */
  | { kind: "described"; undo: CardUndo }
  | { kind: "detailBack" }
  /** step = ขั้นตอนถูกลบจริงไปแล้ว · detail = รายละเอียดถูกแก้ต่อไปแล้ว */
  | { kind: "undoGone"; step?: boolean; detail?: boolean }
  /** ย้ายกลับแล้ว แต่ที่เดิมไม่อยู่ เซิร์ฟเวอร์วางไว้ท้ายคอลัมน์ */
  | { kind: "placedEnd"; col: string }
  /** มีป้ายบนการ์ดที่ไม่รู้จัก — ไม่ส่ง เพราะตั้งทั้งชุดแล้วป้ายนั้นจะหลุด */
  | { kind: "labelsChanged" }
  | { kind: "restored" }
  | { kind: "commented" }
  | { kind: "denied"; what: CardGroup }
  /** n = จำนวนคำสั่งที่ไม่ได้บันทึกรวมที่ค้างคิว */
  | { kind: "failed"; error: unknown; n?: number };

export type CardApi = {
  open(): Promise<{ card: CardInfo; board: BoardFetch }>;
  move(toColumnId: string, anchors: Anchors, key: string): Promise<{ columnId: string; completedAt: string | null; placedAt?: "between" | "end" }>;
  complete(key: string): Promise<unknown>;
  update(patch: { title?: string; description?: string | null }, key: string): Promise<unknown>;
  setDue(dueAt: string | null, key: string): Promise<unknown>;
  setPeople(change: SetChange, key: string): Promise<unknown>;
  setLabels(change: SetChange, key: string): Promise<unknown>;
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
  /** ที่เก็บข้อความที่ยังไม่ได้บันทึก (อยู่นานกว่าจอ) */
  notes?: CardNotes;
  /** คำสั่งล้มหลังปิดจอไปแล้ว ⇒ ให้จออื่นบอกผู้ใช้ */
  onLateFail?(cardTitle: string): void;
};

type Base = { card: CardInfo; columns: KbColumn[]; role: BoardRole; moveOk: boolean };
type Apply = (b: Base) => Base;
/** silent = บอร์ดไม่แสดงสิ่งนี้ (ขั้นตอน ความเห็น) ไม่ต้องให้บอร์ดโหลดใหม่ */
type Op = { apply: Apply; silent?: boolean; /** ช่องข้อความเดียวกัน อันหลังชนะ */ field?: "title" | "detail"; /** ล้ม = เก็บข้อความที่พิมพ์ไว้ */ keep?: (e: unknown) => void };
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
  /** ชื่อป้าย → id ที่เคยเห็น */
  private tags = new Map<string, string>();
  private readonly notes: CardNotes;

  constructor(private readonly deps: CardDeps) {
    this.notes = deps.notes ?? blankNotes();
  }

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
      can: { move: ok("move") && v.moveOk, edit: ok("edit"), label: ok("label") && ok("edit"), comment: ok("comment"), archive: ok("archive"), restore: edit && v.card.archived && !this.denied.has("archive"), steps: ok("edit") && !v.card.mirror },
      unsent: { title: this.notes.title, detail: this.notes.detail, steps: [...this.notes.steps] },
      now: this.deps.nowMs(),
    };
    this.deps.onData(this.data);
  }
  /** `notes` ถูกแก้จากที่อื่น (จอก่อนหน้าของการ์ดใบเดียวกันเพิ่งล้ม) */
  refresh(): void {
    this.emit();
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
      // การ์ดหาย/ถูกถอดจากบอร์ดขณะเปิดอยู่ ⇒ ปิดเนื้อหา แม้เป็นการโหลดเบื้องหลัง
      if (statusOf(e) === 403 || statusOf(e) === 404) {
        this.base = null;
        this.data = null;
      }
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
    this.base = { card: r.card, columns: r.board.columns, role: r.board.role, moveOk: !r.board.viewerCan || r.board.viewerCan.moveCard === true };
    this.deps.onLoadError(null);
    this.emit();
  }

  /** ขึ้นจอทันที → ส่งตามคิว → ยืนยันลง base หรือเอาออก · `send` คืนวิธีลง base ได้เอง (เช่นใส่ id จริง) */
  private write(group: CardGroup, apply: Apply, send: () => Promise<Apply | void>, held?: Op, more: Omit<Op, "apply"> = {}): Promise<void> {
    const boardId = this.base?.card.boardId ?? "";
    const title = this.base?.card.title ?? "";
    const op: Op = held ?? { ...more, apply };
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
        // พิมพ์ช่องเดียวกันใหม่ไปแล้ว = อันใหม่แทน ไม่ต้องคืนอันเก่า
        if (!op.field || !this.ops.some((x) => x.field === op.field)) op.keep?.(e);
        if (!this.alive) this.deps.onLateFail?.(title);
        if (statusOf(e) === 403) this.deny(group, e);
        else if (!(e instanceof Dropped)) {
          const lost = unanswered(e);
          if (lost) this.gen++; // เน็ตตาย: ที่ค้างคิวไม่ต้องรอหมดเวลาทีละตัว
          if (this.alive) this.deps.onNotice({ kind: "failed", error: e, n: lost ? this.pending : 1 });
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
  private go(group: CardGroup, apply: Apply, send: () => Promise<Apply | void>, more: Omit<Op, "apply"> = {}): void {
    if (!this.data?.can[group]) {
      more.keep?.(null); // สิทธิ์เพิ่งถูกปิดระหว่างพิมพ์
      this.emit();
      return;
    }
    void this.write(group, apply, send, undefined, more).catch(() => {});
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
  /** `was` = ชื่อตอนเริ่มแก้ */
  rename(title: string, was = this.data?.card.title ?? ""): void {
    const now = this.data?.card.title;
    const t = title.trim();
    const typed = !!t && t !== was && t !== now;
    // เนื้อหาถูกปิดไปแล้ว (การ์ดหาย) ช่องพิมพ์เพิ่งถูกถอด = เก็บไว้ก่อน
    this.notes.title = typed && now === undefined ? { text: t, was } : null;
    if (!typed || now === undefined) return this.emit();
    const send = this.keyed((key) => this.deps.api.update({ title: t }, key));
    this.go("edit", (b) => ({ ...b, card: { ...b.card, title: t } }), async () => void (await send()), { field: "title", keep: () => void (this.notes.title = { text: t, was }) });
  }
  /** `was` = รายละเอียดตอนเปิดแผ่น · "changed" = มีคนแก้ระหว่างนั้น (หรือมีรูปแบบที่จะหาย) ยังไม่ส่ง ให้จอถามก่อน แล้วเรียกซ้ำด้วย `force` */
  describe(text: string, was = this.data?.card.text ?? "", force = false): "ok" | "changed" {
    const now = this.data?.card;
    if (!now) return "ok";
    const t = text.trim();
    if (t === was || t === now.text) {
      this.notes.detail = null;
      this.emit();
      return "ok";
    }
    if (!force && (now.text !== was || now.lossy)) return "changed";
    this.notes.detail = null;
    if (this.data?.can.edit) this.deps.onNotice({ kind: "described", undo: { kind: "detail", saved: t, back: now.text } });
    this.setDetail(t, was);
    return "ok";
  }
  private setDetail(t: string, was: string): void {
    const send = this.keyed((key) => this.deps.api.update({ description: t || null }, key));
    const keep = () => {
      if (this.base?.card.text !== t) this.notes.detail = { text: t, was }; // ย้อนกลับไม่ทันได้ส่ง แต่การ์ดยังเป็นข้อความนั้นอยู่ = ไม่มีอะไรค้าง
    };
    this.go("edit", onCard((k) => ({ ...k, text: t, lossy: false })), async () => void (await send()), { field: "detail", keep });
  }
  /** ปิดแผ่นรายละเอียดโดยยังไม่ได้ส่ง */
  keepDetail(text: string, was: string): void {
    this.notes.detail = text.trim() === was ? null : { text: text.trim(), was };
    this.emit();
  }
  /** ไม่เอาข้อความที่ยังไม่ได้บันทึกแล้ว ("title" | "detail" | id ของขั้นตอน) */
  discard(what: string): void {
    if (what === "title" || what === "detail") this.notes[what] = null;
    else this.notes.steps = this.notes.steps.filter((x) => x.id !== what);
    this.emit();
  }
  setDue(dueAt: string | null): void {
    if (dueAt === this.data?.card.dueAt) return;
    const send = this.keyed((key) => this.deps.api.setDue(dueAt, key));
    this.go("edit", onCard((k) => ({ ...k, dueAt })), async () => void (await send()));
  }
  /** `was` = คนที่แสดงตอนเลือก — ส่งเฉพาะที่ต่างกัน วางบนค่าล่าสุด */
  setPeople(next: Person[], was: Person[] = this.data?.card.people ?? []): void {
    const now = this.data?.card;
    const has = (l: Person[], p: Person) => l.some((x) => x.userId === p.userId);
    const add = next.filter((p) => !has(was, p));
    const remove = was.filter((p) => !has(next, p));
    const change = (l: Person[]) => [...l.filter((p) => !has(remove, p)), ...add.filter((p) => !has(l, p))];
    if (!now || now.mirror || !(remove.some((p) => has(now.people, p)) || add.some((p) => !has(now.people, p)))) return;
    const ids = (l: Person[]) => l.map((p) => p.userId);
    const key = this.deps.newKey();
    this.go("edit", onCard((k) => ({ ...k, people: change(k.people) })), async () => {
      const body: SetChange = { all: ids(change(this.base?.card.people ?? now.people)), add: ids(add), remove: ids(remove) };
      await sendKeyed(() => this.deps.api.setPeople(body, key), this.deps.sleep);
    });
  }
  /** เหมือน setPeople · การ์ดคืนแค่ชื่อป้าย ⇒ ป้ายที่ผู้ใช้ไม่ได้แตะแต่ไม่รู้ id = ไม่ส่งเลย (ส่งไปป้ายนั้นจะหลุด) */
  setLabels(next: Tag[], was?: Tag[]): void {
    const now = this.data?.card;
    if (!now || now.mirror) return;
    for (const l of [...(was ?? []), ...next]) this.tags.set(l.name, l.id);
    const names = next.map((l) => l.name);
    const seen = was?.map((l) => l.name) ?? now.labels;
    const add = names.filter((n) => !seen.includes(n));
    const remove = seen.filter((n) => !names.includes(n));
    const change = (l: string[]) => [...l.filter((n) => !remove.includes(n)), ...add.filter((n) => !l.includes(n))];
    if (!(remove.some((n) => now.labels.includes(n)) || add.some((n) => !now.labels.includes(n)))) return;
    if (change(now.labels).some((n) => !this.tags.has(n))) {
      this.deps.onNotice({ kind: "labelsChanged" });
      void this.load(true);
      return;
    }
    const ids = (l: string[]) => l.flatMap((n) => this.tags.get(n) ?? []);
    const key = this.deps.newKey();
    this.go("label", onCard((k) => ({ ...k, labels: change(k.labels) })), async () => {
      const all = change(this.base?.card.labels ?? now.labels);
      if (all.some((n) => !this.tags.has(n))) throw new Dropped();
      await sendKeyed(() => this.deps.api.setLabels({ all: ids(all), add: ids(add), remove: ids(remove) }, key), this.deps.sleep);
    });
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
    const put = (anchors: Anchors): Apply => (b) => ({ ...b, columns: replayMove(b.columns, { ...op, anchors }), card: { ...b.card, columnId: toColumnId, completedAt: done ? (b.card.completedAt ?? at) : null } });
    const send = this.keyed((key) => this.deps.api.move(toColumnId, res.anchors, key));
    const said = notice({ kind: "move", origin });
    this.deps.onNotice(said);
    this.go("move", put(res.anchors), async () => {
      const r = await send();
      const atEnd = r.placedAt === "end" && !!(res.anchors.beforeCardId ?? res.anchors.afterCardId);
      if (atEnd) {
        this.stale = true;
        // ย้ายไปท้ายคอลัมน์อยู่แล้ว = ตรงที่ตั้งใจ · บอกเฉพาะตอนย้ายกลับที่เดิม
        if (said.kind === "undone" && this.alive) this.deps.onNotice({ kind: "placedEnd", col: d.columns.find((x) => x.id === toColumnId)?.name ?? "" });
      }
      return (b) => {
        const n = put(atEnd ? {} : res.anchors)(b);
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
  addStep(checklistId: string | null, text: string, firstTitle: string, again?: KeptStep): void {
    const t = text.trim();
    if (!t) return;
    const id = `tmp-${++this.tmp}`;
    const step: Step = { id, text: t, done: false };
    const lists = this.data?.card.checklists ?? [];
    const known = (lists.find((l) => l.id === checklistId) ?? lists[0])?.id ?? null;
    const key = again?.key ?? this.deps.newKey();
    const listKey = again?.listKey ?? this.deps.newKey();
    const keep = (e: unknown) => {
      const at = known && this.real.get(known);
      const same = e !== null && sameKey(e);
      const next = same ? key : this.deps.newKey();
      this.notes.steps = [...this.notes.steps, { id: `kept-${next}`, text: t, listId: known?.startsWith("tmp-") ? (at ?? null) : known, key: next, listKey: same ? listKey : this.deps.newKey() }];
    };
    if (!this.data?.can.steps) {
      keep(null);
      return this.emit();
    }
    const list = known ?? `tmp-l${this.tmp}`;
    const put = (listId: string, s: Step | null): Apply => onCard((k) => {
      // ชุดที่เพิ่งสร้างอาจได้ id จริงไปแล้วระหว่างที่ข้อถัดไปยังรอคิว
      const same = (l: Checklist) => l.id === listId || l.id === this.real.get(listId);
      const has = k.checklists.some(same) ? k.checklists : [...k.checklists, { id: listId, title: firstTitle, items: [] }];
      return { ...k, checklists: has.map((l) => (s && same(l) && !l.items.some((x) => x.id === s.id) ? { ...l, items: [...l.items, s] } : l)) };
    });
    this.go("edit", put(list, step), async () => {
      const listId = known ? this.idOf(known) : (await sendKeyed(() => this.deps.api.addChecklist(firstTitle, listKey), this.deps.sleep)).id;
      this.real.set(list, listId);
      if (!known && this.base) this.base = put(listId, null)(this.base); // ข้อล้มทีหลัง ชุดนี้ก็มีอยู่จริงแล้ว — ห้ามสร้างซ้ำ
      const made = await sendKeyed(() => this.deps.api.addStep(listId, t, key), this.deps.sleep);
      this.real.set(id, made.id);
      return put(listId, { ...step, id: made.id });
    }, { silent: true, keep });
  }
  /** แตะขั้นตอนที่ยังไม่ได้บันทึก = ส่งอีกครั้ง */
  retryStep(id: string, firstTitle: string): void {
    const x = this.notes.steps.find((s) => s.id === id);
    if (!x || !this.data?.can.steps) return;
    this.notes.steps = this.notes.steps.filter((s) => s !== x);
    this.addStep(x.listId, x.text, firstTitle, x);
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
    if (!this.data?.can.steps) return;
    const key = this.deps.newKey();
    const me = this.isStep(stepId);
    this.go("edit", onSteps((l) => l.map((s) => (me(s) ? { ...s, done } : s))), async () => {
      const real = this.idOf(stepId);
      await sendKeyed(() => this.deps.api.tickStep(real, done, key), this.deps.sleep);
    }, { silent: true });
  }
  /** op checklist-items.delete — ยังไม่ส่งจนกว่า `flush` */
  removeStep(stepId: string): void {
    if (!this.data?.can.steps) return;
    this.flush();
    const me = this.isStep(stepId);
    const op: Op = { silent: true, apply: onSteps((l) => l.filter((s) => !me(s))) };
    this.held = { id: stepId, op };
    this.ops.push(op);
    this.emit();
    this.deps.onNotice({ kind: "stepGone", undo: { kind: "step", id: stepId } });
  }
  /** แถบย้อนกลับหายแล้ว/ออกจากจอ ⇒ ลบจริง · true = มีของที่เพิ่งส่ง (แถบย้อนกลับใช้ไม่ได้แล้ว ต้องปิด) */
  flush(): boolean {
    const h = this.held;
    if (!h) return false;
    this.held = null;
    const key = this.deps.newKey();
    void this.write("edit", h.op.apply, async () => {
      const real = this.idOf(h.id);
      await sendKeyed(() => this.deps.api.dropStep(real, key), this.deps.sleep);
    }, h.op).catch(() => {});
    return true;
  }

  // ───────── ความเห็น ─────────
  /** op comments.create — โยน error เพื่อให้ช่องพิมพ์คืนข้อความ (แถบบอกเหตุไปแล้ว) */
  async comment(body: string, name: string, key: string): Promise<void> {
    if (!this.data?.can.comment) return;
    const row: CardComment = { id: `tmp-${++this.tmp}`, name, body, at: this.now(), by: "person" };
    const put = (c: CardComment): Apply => onCard((k) => ({ ...k, comments: k.comments.some((x) => x.id === c.id) ? k.comments : [...k.comments, c] }));
    await this.write("comment", put(row), async () => {
      const r = await sendKeyed(() => this.deps.api.comment(body, key), this.deps.sleep);
      return put({ ...row, id: r.id, at: r.createdAt ?? row.at });
    }, undefined, { silent: true });
    if (this.alive) this.deps.onNotice({ kind: "commented" });
  }

  /** ปุ่ม "ย้อนกลับ" บนแถบ — กดซ้ำก่อนจอวาดใหม่ไม่ทำสองครั้ง */
  undo(u: CardUndo): void {
    if (this.usedUndo === u) return;
    this.usedUndo = u;
    if (u.kind === "step") {
      if (this.held?.id !== u.id) return this.deps.onNotice({ kind: "undoGone", step: true });
      const { op } = this.held;
      this.held = null;
      this.ops = this.ops.filter((x) => x !== op);
      this.emit();
      return;
    }
    const d = this.data;
    if (u.kind === "detail") {
      // เทียบแบบที่เซิร์ฟเวอร์เก็บ (โหลดใหม่แล้วช่องว่างซ้ำหายไป ไม่ใช่มีคนแก้)
      if (!d?.can.edit || toStored(d.card.text) !== toStored(u.saved)) return this.deps.onNotice({ kind: "undoGone", detail: true });
      this.deps.onNotice({ kind: "detailBack" });
      return this.setDetail(u.back, u.saved);
    }
    if (!d?.can.move) return;
    this.before = null;
    const ok = d.columns.some((x) => x.id === u.origin.columnId) && this.relocate(u.origin.columnId, indexOfOrigin(d.columns, d.card.id, u.origin), () => ({ kind: "undone" }));
    if (!ok) this.deps.onNotice({ kind: "undoGone" });
  }
}
