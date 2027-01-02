// ตัวเก็บสถานะของหน้าแรกบอร์ดงาน (งานของฉัน · งานเข้า · บอร์ด) — ไม่แตะ React/เครือข่าย (ข้อสอบ: apps/mobile/qc/kanban-k5b-logic.mjs)
//   base = ข้อมูลที่เซิร์ฟเวอร์ยืนยันแล้ว · hidden = แถวที่ทิ้ง/ลงบอร์ด/ทำเสร็จ (แถบหายแล้ว) แต่ยังไม่รู้ผล ⇒ ถูกปฏิเสธก็แค่เอาออกจาก hidden
//   🔴 แถวที่เพิ่งติ๊ก (`jobs`) อยู่ที่เดิมในสภาพ "เสร็จแล้ว" จนแถบย้อนกลับหาย (`settle`) — ยุบทันที = งานถัดไปเลื่อนมาอยู่ใต้นิ้ว · ระหว่างนั้นไม่รับผลโหลดงาน (แถวต้องไม่ขยับ)
//   🔴 ผลโหลดของส่วนไหนใช้ได้เมื่อไม่มีการเขียนของส่วนนั้นคาบเกี่ยว (`writes`) — หลักเดียวกับ boardStore.ts / cardStore.ts
//   แต่ละแถวเป็นอิสระต่อกัน (ติ๊กหลายงานรวดได้ ไม่รอกัน) · คำสั่งของแถวเดียวกันส่งตามลำดับ (`chain`)
//   ทิ้งงานเข้า: เซิร์ฟเวอร์เปิดรายการคืนได้ (`canReopen`) = ส่งทันที ย้อนด้วย inbox.reopen · ไม่ได้ = ซ่อนไว้ก่อน ส่งจริงเมื่อแถบ "ย้อนกลับ" หายไป
//   🔴 สิทธิ์: เซิร์ฟเวอร์รุ่นใหม่บอกมากับแถว (`can`) · รุ่นก่อนไม่บอก ⇒ วงกลมติ๊ก/บอร์ดปลายทางแสดงเมื่อรู้แน่ว่าแก้ได้ (เจ้าของร้าน = ผู้ดูแลทุกบอร์ด · คนอื่นถาม boards.get)
import type { BoardFetch } from "./boardStore";
import type { HomeBoard, HomeTask, InboxItem, Place } from "./home";
import type { BoardRole } from "./model";
import { codeOf, RESYNC_MS, sendKeyed, statusOf, unanswered } from "./net";

export type Sect = "tasks" | "inbox" | "boards";
const SECTS: Sect[] = ["tasks", "inbox", "boards"];
export type Counts = Record<string, { open: number; late: number }>;
export type HomeUndo = { kind: "task" | "inbox"; id: string };
export type HomeNotice =
  | { kind: "completed"; title: string; undo: HomeUndo }
  | { kind: "dismissed"; title: string; undo: HomeUndo }
  | { kind: "undone" }
  | { kind: "placed"; board: string }
  | { kind: "noted" }
  /** คำสั่งครั้งก่อนที่ไม่ได้คำตอบจดไว้แล้ว ครั้งนี้ไม่ได้สร้างอะไร (ใบนั้นอาจถูกย้ายหรือเก็บไปแล้ว) */
  | { kind: "notedBefore" }
  | { kind: "added"; col: string }
  | { kind: "denied"; what: "tick" | "add" }
  | { kind: "failed"; error: unknown };
export type HomeData = {
  /** null = ยังไม่รู้ · [] = ร้านไม่ได้เปิดระบบบอร์ดงาน */
  systems: { id: string; label: string }[] | null;
  /** done = เพิ่งติ๊ก ยังย้อนได้ */
  tasks: (HomeTask & { tick: boolean; done: boolean })[] | null;
  inbox: InboxItem[] | null;
  /** add: true = เพิ่มการ์ดได้ · false = ไม่ได้ · null = ยังไม่รู้ */
  boards: (HomeBoard & { add: boolean | null })[] | null;
  /** จำนวนค้าง/เลยกำหนดต่อบอร์ด · null = ยังไม่รู้ · "none" = โหลดไม่ได้ */
  counts: Counts | null | "none";
  /** สร้างบอร์ดลงระบบไหน · can: null = เซิร์ฟเวอร์ไม่บอก */
  make: { systemId: string; can: boolean | null } | null;
  errors: Partial<Record<Sect, unknown>>;
  canAdd: boolean;
  /** งานเข้ารับรายละเอียดได้ */
  canNote: boolean;
};
export type NewTask = { title: string; dueAt: string | null; assigneeUserId: string | null; description: string | null };
export type HomeApi = {
  systems(): Promise<{ id: string; label: string }[]>;
  tasks(systemId: string): Promise<Omit<HomeTask, "ord" | "systemId">[]>;
  inbox(systemId: string): Promise<Omit<InboxItem, "systemId">[]>;
  boards(systemId: string): Promise<Omit<HomeBoard, "systemId">[]>;
  counts(systemId: string): Promise<Counts>;
  board(systemId: string, boardId: string): Promise<BoardFetch>;
  complete(systemId: string, cardId: string, key: string): Promise<{ undoToken: string }>;
  undo(systemId: string, token: string, key: string): Promise<unknown>;
  dismiss(systemId: string, itemId: string, key: string): Promise<unknown>;
  place(to: Place, itemId: string, key: string): Promise<unknown>;
  /** op inbox.reopen · ใช้เมื่อ `canReopen()` */
  reopen?(systemId: string, itemId: string, key: string): Promise<unknown>;
  canReopen?(): boolean;
  /** boards.list บอกว่าสร้างบอร์ดในระบบนี้ได้ไหม · null = ไม่บอก */
  canMake?(systemId: string): boolean | null;
  /** inbox.quickAdd รับรายละเอียด */
  canNote?(): boolean;
  note(systemId: string, title: string, key: string, note?: string): Promise<Omit<InboxItem, "systemId"> & { replayed?: true }>;
  create(to: Place, task: NewTask, key: string): Promise<{ id: string; /** คำตอบเดิมของคีย์นี้ */ replayed?: true }>;
};
export type HomeDeps = {
  api: HomeApi;
  /** เจ้าของร้าน = ผู้ดูแลทุกบอร์ดเสมอ (access.ts D2) ไม่ต้องถามบทบาท */
  owner: boolean;
  me: string | null;
  newKey(): string;
  nowMs(): number;
  sleep(ms: number): Promise<void>;
  onData(d: HomeData): void;
  onNotice(n: HomeNotice): void;
  /** เซิร์ฟเวอร์บันทึกแล้ว ⇒ การ์ดของบอร์ดนี้ที่เปิดอยู่ข้าง ๆ โหลดใหม่ */
  onWritten(boardId: string): void;
};

type Info = { tick: boolean; add: boolean; columns: { id: string; name: string }[]; at: number };
type Ref = { id: string; systemId: string };
/** landed = เซิร์ฟเวอร์บันทึกแล้ว */
type Job = { undo: HomeUndo; undone: boolean; landed: boolean; token: Promise<string | null> };
/** คอลัมน์ที่จำไว้ใช้ได้นานเท่านี้ */
const COLUMNS_MS = 60_000;
const AT_ONCE = 3;

export class HomeStore {
  data: HomeData;
  private systems: { id: string; label: string }[] | null = null;
  private base: { tasks: HomeTask[] | null; inbox: InboxItem[] | null; boards: HomeBoard[] | null } = { tasks: null, inbox: null, boards: null };
  private counts: HomeData["counts"] = null;
  private errors: Partial<Record<Sect, unknown>> = {};
  private hidden = new Set<string>();
  private info = new Map<string, Info>();
  private asking = new Map<string, Promise<Info>>();
  private denied = { tick: false, add: false };
  private alive = true;
  private seq = { tasks: 0, inbox: 0, boards: 0, counts: 0 };
  private pending = { tasks: 0, inbox: 0, boards: 0 };
  private writes = { tasks: 0, inbox: 0, boards: 0 };
  private stale = new Set<Sect>();
  private unsure = new Set<Sect>();
  private chain = new Map<string, Promise<unknown>>();
  private jobs = new Map<string, Job>();
  private held: { item: InboxItem; undo: HomeUndo } | null = null;
  /** ทิ้งที่ส่งไปแล้ว ยังย้อนได้ · gone = เซิร์ฟเวอร์ทิ้งแล้ว (หรือไม่แน่ใจ) ต้องสั่งเปิดคืน */
  private tossed: { item: InboxItem; undo: HomeUndo; undone: boolean; gone: Promise<boolean> } | null = null;
  private wantCounts = false;
  /** คีย์ที่เคยส่งแล้ว (แผ่นใช้คีย์เดิมเมื่อไม่รู้ผลครั้งก่อน — net.ts addAttempt) */
  private tried = new Set<string>();

  constructor(private readonly deps: HomeDeps) {
    this.data = this.view();
  }

  setAlive(on: boolean): void {
    this.alive = on;
  }

  // ───────── จอ = base − hidden ─────────
  private canTick(x: Pick<HomeTask, "boardId" | "can">): boolean {
    const known = this.info.get(x.boardId)?.tick; // false = เพิ่งถูกปฏิเสธ
    return !this.denied.tick && known !== false && (x.can ?? known ?? this.deps.owner);
  }
  private canAddTo(boardId: string): boolean | null {
    return this.denied.add ? false : (this.info.get(boardId)?.add ?? this.base.boards?.find((x) => x.id === boardId)?.can ?? (this.deps.owner ? true : null));
  }
  private view(): HomeData {
    const show = <T extends { id: string }>(l: T[] | null) => l && l.filter((x) => !this.hidden.has(x.id));
    return {
      systems: this.systems,
      tasks: show(this.base.tasks)?.map((x) => ({ ...x, tick: this.jobs.has(x.id) || this.canTick(x), done: this.jobs.has(x.id) })) ?? null,
      inbox: show(this.base.inbox),
      boards: this.base.boards?.map((x) => ({ ...x, add: this.canAddTo(x.id) })) ?? null,
      counts: this.counts,
      make: this.makeIn(),
      errors: { ...this.errors },
      canAdd: !this.denied.add && !!this.systems?.length,
      canNote: this.deps.api.canNote?.() === true,
    };
  }
  /** ระบบแรกที่สร้างได้ · ไม่มี/ไม่รู้ = ระบบแรก */
  private makeIn(): HomeData["make"] {
    const all = (this.systems ?? []).map((s) => ({ systemId: s.id, can: this.deps.api.canMake?.(s.id) ?? null }));
    return all.find((x) => x.can === true) ?? all[0] ?? null;
  }
  private emit(): void {
    if (!this.alive) return;
    this.data = this.view();
    this.deps.onData(this.data);
  }
  private say(n: HomeNotice): void {
    if (this.alive) this.deps.onNotice(n);
  }

  // ───────── โหลด ─────────
  /** op my-tasks + inbox.list + boards.list · `quiet` = เบื้องหลัง (ล้มแล้วไม่ขึ้นแถบ) */
  async load(quiet = false): Promise<void> {
    try {
      if (!this.systems?.length || !quiet) {
        this.systems = await this.deps.api.systems();
        this.emit();
      }
      // เคยไม่มีสิทธิ์ = ถามใหม่ (อาจเพิ่งได้รับสิทธิ์)
      if (!quiet) for (const [id, x] of this.info) if (!x.tick && !x.add) this.info.delete(id);
    } catch (e) {
      for (const s of SECTS) this.loadFailed(s, e, true);
      if (!quiet && SECTS.some((s) => this.base[s])) this.say({ kind: "failed", error: e });
      this.emit();
      return;
    }
    await Promise.all(SECTS.map((s) => this.loadSect(s, quiet)));
  }
  private loadFailed(s: Sect, e: unknown, quiet: boolean): void {
    if (!this.base[s]) this.errors[s] = e;
    else if (!quiet) this.say({ kind: "failed", error: e });
  }
  /** ทุกระบบบอร์ดงานของร้าน · หลายระบบ = ระบบที่คนนี้เข้าไม่ได้ (403/404) ข้ามไป */
  private async each<T extends object>(get: (systemId: string) => Promise<T[]>): Promise<(T & { systemId: string })[]> {
    const all = this.systems ?? [];
    const lists = await Promise.all(
      all.map(async (s) => {
        try {
          return (await get(s.id)).map((x) => ({ ...x, systemId: s.id }));
        } catch (e) {
          if (all.length > 1 && (statusOf(e) === 403 || statusOf(e) === 404)) return [];
          throw e;
        }
      }),
    );
    return lists.flat();
  }
  private async loadSect(s: Sect, quiet: boolean, attempt = 0): Promise<void> {
    const my = ++this.seq[s];
    const at = this.writes[s];
    let put: () => void;
    try {
      if (s === "tasks") {
        const rows = (await this.each((id) => this.deps.api.tasks(id))).map((x, ord) => ({ ...x, ord }));
        put = () => void (this.base.tasks = rows);
      } else if (s === "inbox") {
        const rows = (await this.each((id) => this.deps.api.inbox(id))).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
        put = () => void (this.base.inbox = rows);
      } else {
        const rows = await this.each((id) => this.deps.api.boards(id));
        put = () => {
          this.base.boards = rows;
          // เซิร์ฟเวอร์รุ่นใหม่ส่งจำนวนมากับรายการบอร์ดแล้ว ⇒ ไม่ต้องเรียก overview
          if (rows.every((b) => b.count)) this.counts = Object.fromEntries(rows.map((b) => [b.id, b.count!]));
          else if (this.wantCounts) void this.loadCounts();
          this.wantCounts = false;
        };
      }
    } catch (e) {
      if (!this.alive || my !== this.seq[s]) return;
      this.loadFailed(s, e, quiet);
      this.emit();
      if (this.base[s] && this.unsure.has(s) && attempt < RESYNC_MS.length) {
        void this.deps.sleep(RESYNC_MS[attempt]!).then(() => {
          if (this.alive && this.unsure.has(s) && my === this.seq[s]) void this.loadSect(s, true, attempt + 1);
        });
      }
      return;
    }
    if (!this.alive || my !== this.seq[s]) return;
    if (this.busy(s)) {
      this.stale.add(s); // โหลดใหม่เมื่อส่งครบ
      return;
    }
    if (at !== this.writes[s]) return this.loadSect(s, quiet);
    this.unsure.delete(s);
    delete this.errors[s];
    put();
    this.emit();
    if (s === "tasks") void this.learn((this.base.tasks ?? []).filter((x) => x.can === undefined).map((x) => ({ id: x.boardId, systemId: x.systemId })));
    else void this.findPlace();
  }

  /** op overview — ใช้เฉพาะแท็บบอร์ด (หนักกว่ารายการอื่น) */
  async loadCounts(): Promise<void> {
    if (!this.base.boards) return void (this.wantCounts = true); // รอดูก่อนว่ารายการบอร์ดมีจำนวนมาให้ไหม
    if (this.base.boards.every((b) => b.count)) return;
    const my = ++this.seq.counts;
    try {
      const systems = this.systems ?? (await this.deps.api.systems());
      const all = await Promise.all(systems.map((s) => this.deps.api.counts(s.id)));
      if (my !== this.seq.counts) return;
      this.counts = Object.assign({}, ...all) as Counts;
    } catch {
      if (my !== this.seq.counts) return;
      if (!this.counts) this.counts = "none";
    }
    this.emit();
  }

  // ───────── บทบาทและคอลัมน์ของบอร์ด (op boards.get) ─────────
  private ask(b: Ref): Promise<Info> {
    const going = this.asking.get(b.id);
    if (going) return going;
    const run = this.deps.api
      .board(b.systemId, b.id)
      .then(
        (r): Info => {
          const can = (role: BoardRole) => role === "EDITOR" || role === "ADMIN";
          const v = r.viewerCan;
          return { tick: can(r.role) && (!v || v.moveCard === true), add: can(r.role) && (!v || v.createCard === true), columns: r.columns.map((x) => ({ id: x.id, name: x.name })), at: this.deps.nowMs() };
        },
        (e): Info => {
          if (statusOf(e) === 403 || statusOf(e) === 404) return { tick: false, add: false, columns: [], at: this.deps.nowMs() };
          throw e; // เน็ตหลุด = ยังไม่รู้ ถามใหม่คราวหน้า
        },
      )
      .then((x) => {
        this.info.set(b.id, x);
        return x;
      })
      .finally(() => this.asking.delete(b.id));
    this.asking.set(b.id, run);
    return run;
  }
  /** รู้บทบาทของบอร์ดชุดนี้ (ทีละ 3) — เจ้าของร้านไม่ต้องถาม */
  async learn(boards: Ref[]): Promise<void> {
    if (this.deps.owner) return;
    const todo = [...new Map(boards.map((b) => [b.id, b])).values()].filter((b) => !this.info.has(b.id));
    const worker = async () => {
      for (let b = todo.shift(); b; b = todo.shift()) {
        try {
          await this.ask(b);
          this.emit();
        } catch {
          /* ไม่รู้ = ไม่แสดงตัวควบคุม */
        }
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, worker));
  }
  /** ปุ่ม "ลงบอร์ด" ขึ้นเมื่อมีบอร์ดที่เพิ่มการ์ดได้อย่างน้อยหนึ่ง — ถามทีละบอร์ดจนเจอ */
  private async findPlace(): Promise<void> {
    if (this.deps.owner || !this.base.inbox?.length) return;
    for (const b of this.base.boards ?? []) {
      if (this.denied.add || [...this.info.values()].some((x) => x.add)) return;
      if (this.canAddTo(b.id)) return;
      if (b.can === undefined) await this.learn([b]);
    }
  }
  /** คอลัมน์ของบอร์ดปลายทาง */
  async columns(b: Ref): Promise<{ id: string; name: string }[]> {
    const known = this.info.get(b.id);
    if (known && this.deps.nowMs() - known.at < COLUMNS_MS) return known.columns;
    const got = await this.ask(b);
    this.emit();
    return got.columns;
  }

  // ───────── การเขียน ─────────
  private begin(sects: Sect[]): void {
    for (const s of sects) {
      this.pending[s]++;
      this.writes[s]++;
    }
  }
  private end(sects: Sect[]): void {
    for (const s of sects) {
      this.pending[s]--;
      this.writes[s]++;
      this.reload(s);
    }
  }
  private busy(s: Sect): boolean {
    return this.pending[s] > 0 || (s === "tasks" && this.jobs.size > 0);
  }
  private reload(s: Sect): void {
    if (this.busy(s) || !this.stale.has(s) || !this.alive) return;
    this.stale.delete(s);
    this.unsure.add(s);
    void this.loadSect(s, true);
  }
  private keyed<T>(run: (key: string) => Promise<T>): () => Promise<T> {
    const key = this.deps.newKey();
    return () => sendKeyed(() => run(key), this.deps.sleep);
  }
  /** คำสั่งของแถวเดียวกันรอกัน */
  private inTurn<T>(id: string, run: () => Promise<T>): Promise<T> {
    const p = (this.chain.get(id) ?? Promise.resolve()).then(run);
    this.chain.set(id, p.catch(() => {}));
    return p;
  }
  /** 403 ครั้งแรกบอกครั้งเดียว · ขาดสิทธิ์รายข้อ = ปิดทั้งจอ · อย่างอื่น (ยศบอร์ด) = ปิดเฉพาะบอร์ดนั้น */
  private deny(what: "tick" | "add", boardId: string | null, e: unknown): void {
    const old = boardId ? this.info.get(boardId) : null;
    if (codeOf(e) === "scope_missing" || !boardId) this.denied[what] = true;
    else this.info.set(boardId, { tick: false, add: false, columns: old?.columns ?? [], at: this.deps.nowMs() });
    this.say({ kind: "denied", what });
  }

  /** วงกลมหน้าแถว · แถวที่เพิ่งติ๊ก = ย้อนกลับใบนั้น */
  toggle(id: string): void {
    const job = this.jobs.get(id);
    if (job) this.undo(job.undo);
    else this.complete(id);
  }
  /** op cards.complete */
  complete(id: string): void {
    const task = this.base.tasks?.find((x) => x.id === id);
    if (!task || this.hidden.has(id) || this.jobs.has(id) || !this.canTick(task)) return;
    const send = this.keyed((key) => this.deps.api.complete(task.systemId, id, key));
    this.begin(["tasks"]);
    const undo: HomeUndo = { kind: "task", id };
    const job: Job = { undo, undone: false, landed: false, token: Promise.resolve(null) };
    this.jobs.set(id, job);
    job.token = this.inTurn(id, send)
      .then(
        (r) => {
          this.stale.add("tasks"); // งานทำซ้ำอาจสร้างการ์ดรอบถัดไป
          job.landed = true;
          if (!job.undone && this.jobs.get(id) !== job) this.drop("tasks", id); // แถบหายไปก่อนได้คำตอบ
          this.deps.onWritten(task.boardId);
          return r.undoToken;
        },
        (e) => {
          this.stale.add("tasks");
          if (!job.undone) {
            this.jobs.delete(id);
            this.hidden.delete(id);
          }
          if (statusOf(e) === 403) this.deny("tick", task.boardId, e);
          else if (!job.undone || unanswered(e)) this.say({ kind: "failed", error: e });
          return null;
        },
      )
      .finally(() => {
        this.end(["tasks"]);
        this.emit();
      });
    this.emit();
    this.say({ kind: "completed", title: task.title, undo });
  }
  /** แถบย้อนกลับหายแล้ว ⇒ แถวที่ติ๊กไว้ทั้งหมดออกจากรายการพร้อมกัน */
  settle(): void {
    if (!this.jobs.size) return;
    const jobs = [...this.jobs];
    this.jobs.clear();
    for (const [id, job] of jobs) {
      if (job.landed) this.drop("tasks", id);
      else this.hidden.add(id);
    }
    this.emit();
    this.reload("tasks");
  }
  private drop(s: "tasks" | "inbox", id: string): void {
    this.hidden.delete(id);
    if (s === "tasks") this.base.tasks = this.base.tasks?.filter((x) => x.id !== id) ?? null;
    else this.base.inbox = this.base.inbox?.filter((x) => x.id !== id) ?? null;
  }

  /** ปุ่ม "ย้อนกลับ" บนแถบ — กดซ้ำก่อนจอวาดใหม่ไม่ทำสองครั้ง · งาน: op undo · งานเข้า: ยกเลิกการทิ้งที่ยังไม่ส่ง */
  undo(u: HomeUndo): void {
    if (u.kind === "inbox") {
      if (this.tossed?.undo === u) return this.untoss();
      if (this.held?.undo !== u) return;
      this.hidden.delete(u.id);
      this.held = null;
      this.emit();
      return;
    }
    const job = this.jobs.get(u.id);
    const task = this.base.tasks?.find((x) => x.id === u.id);
    if (!job || job.undo !== u || !task) return;
    this.jobs.delete(u.id);
    job.undone = true;
    this.begin(["tasks"]);
    this.emit();
    this.say({ kind: "undone" });
    // 🔴 จองคิวตั้งแต่กดย้อน (รอรหัสอยู่ในคิว) — ไม่งั้นการติ๊กครั้งถัดไปแซงการย้อน เซิร์ฟเวอร์ลงท้ายคนละสถานะกับจอ
    void this.inTurn(task.id, async () => {
      const token = await job.token; // ทำเสร็จไม่สำเร็จ = ไม่มีอะไรให้ย้อน
      if (!token) return;
      const send = this.keyed((key) => this.deps.api.undo(task.systemId, token, key));
      try {
        await send();
        this.deps.onWritten(task.boardId);
      } catch (e) {
        if (!this.jobs.has(task.id)) this.drop("tasks", task.id);
        this.say({ kind: "failed", error: e });
      }
      this.stale.add("tasks");
    }).finally(() => {
      this.end(["tasks"]);
      this.emit();
    });
  }

  /** ทิ้งงานเข้า · op inbox.dismiss — ย้อนได้ที่เซิร์ฟเวอร์ = ส่งเลย · ไม่ได้ = ยังไม่ส่งจนกว่า `flush` */
  dismiss(id: string): void {
    const item = this.base.inbox?.find((x) => x.id === id);
    if (!item || this.hidden.has(id)) return;
    this.flush();
    const undo: HomeUndo = { kind: "inbox", id };
    this.hidden.add(id);
    if (this.deps.api.reopen && this.deps.api.canReopen?.()) this.toss(item, undo);
    else this.held = { item, undo };
    this.emit();
    this.say({ kind: "dismissed", title: item.title, undo });
  }
  private toss(item: InboxItem, undo: HomeUndo): void {
    const send = this.keyed((key) => this.deps.api.dismiss(item.systemId, item.id, key));
    this.begin(["inbox"]);
    const job = { item, undo, undone: false, gone: Promise.resolve(false) };
    this.tossed = job;
    job.gone = this.inTurn(item.id, send)
      .then(
        () => true,
        (e) => {
          this.stale.add("inbox");
          if (statusOf(e) === 404 || (job.undone && unanswered(e))) return true;
          if (!job.undone) {
            this.hidden.delete(item.id); // ย้อนไปแล้ว = แถวกลับมาแล้ว (หรือถูกทิ้งซ้ำ ห้ามเผยแถวของครั้งหลัง)
            this.say({ kind: "failed", error: e });
          }
          return false;
        },
      )
      .then((gone) => {
        if (gone && !job.undone) this.drop("inbox", item.id);
        return gone;
      })
      .finally(() => {
        this.end(["inbox"]);
        this.emit();
      });
  }
  /** op inbox.reopen — กลับมาที่เดิมทันที · ทิ้งไม่เคยสำเร็จ = ไม่มีอะไรให้เปิดคืน */
  private untoss(): void {
    const job = this.tossed!;
    const { item } = job;
    this.tossed = null;
    job.undone = true;
    this.hidden.delete(item.id);
    const put = () => {
      if (this.base.inbox && !this.base.inbox.some((x) => x.id === item.id)) this.base.inbox = [...this.base.inbox, item].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    };
    put();
    this.begin(["inbox"]);
    this.emit();
    // จองคิวตั้งแต่กดย้อน (เหตุผลเดียวกับ undo)
    void this.inTurn(item.id, async () => {
      if (!(await job.gone)) return;
      const send = this.keyed((key) => this.deps.api.reopen!(item.systemId, item.id, key));
      this.stale.add("inbox");
      try {
        await send();
      } catch (e) {
        this.drop("inbox", item.id);
        this.say({ kind: "failed", error: e });
      }
    }).finally(() => {
      this.end(["inbox"]);
      this.emit();
    });
  }
  /** แถบย้อนกลับหายแล้ว/ออกจากจอ ⇒ ทิ้งจริง · true = เพิ่งส่ง (แถบย้อนกลับใช้ไม่ได้แล้ว ต้องปิด) */
  flush(): boolean {
    const h = this.held;
    if (!h) return false;
    this.held = null;
    const send = this.keyed((key) => this.deps.api.dismiss(h.item.systemId, h.item.id, key));
    this.begin(["inbox"]);
    void send()
      .then(
        () => this.drop("inbox", h.item.id),
        (e) => {
          this.stale.add("inbox");
          if (statusOf(e) === 404) return this.drop("inbox", h.item.id); // จัดการไปแล้วจากที่อื่น
          this.hidden.delete(h.item.id);
          this.say({ kind: "failed", error: e });
        },
      )
      .finally(() => {
        this.end(["inbox"]);
        this.emit();
      });
    return true;
  }

  /** ลงบอร์ด · op inbox.move (เราเป็นผู้รับผิดชอบ) — ย้อนไม่ได้ จึงบอกผลเมื่อสำเร็จแล้ว */
  place(id: string, to: Place): void {
    const item = this.base.inbox?.find((x) => x.id === id);
    if (!item || this.hidden.has(id)) return;
    const send = this.keyed((key) => this.deps.api.place(to, id, key));
    this.hidden.add(id);
    this.begin(["inbox", "tasks"]);
    this.emit();
    void send()
      .then(
        () => {
          this.drop("inbox", id);
          this.stale.add("tasks");
          this.deps.onWritten(to.boardId);
          this.say({ kind: "placed", board: to.boardName });
        },
        (e) => {
          this.stale.add("inbox");
          this.hidden.delete(id);
          if (statusOf(e) === 403) this.deny("add", to.boardId, e);
          else this.say({ kind: "failed", error: e });
        },
      )
      .finally(() => {
        this.end(["inbox", "tasks"]);
        this.emit();
      });
  }

  /** จดงาน · op inbox.quickAdd (`to` null) หรือ cards.create — โยน error ให้แผ่นแสดง (ข้อความที่พิมพ์ไม่หาย) */
  async add(to: Place | null, task: NewTask, key: string): Promise<void> {
    const sect: Sect = to ? "tasks" : "inbox";
    this.begin([sect]);
    const again = this.tried.has(key);
    this.tried.add(key);
    /** ครั้งก่อนลงไปแล้ว: ไม่วางแถวเอง ตามของจริง */
    const before = (x: { id: string; replayed?: true }): boolean => {
      if (!again || !(x.replayed || this.base[sect]?.some((y) => y.id === x.id))) return false;
      this.stale.add(sect);
      this.say({ kind: "notedBefore" });
      return true;
    };
    try {
      if (to) {
        const made = await this.deps.api.create(to, task, key);
        if (before(made)) return this.deps.onWritten(to.boardId);
        if (task.assigneeUserId && task.assigneeUserId === this.deps.me && this.base.tasks) {
          const ord = Math.max(-1, ...this.base.tasks.map((x) => x.ord)) + 1;
          this.base.tasks = [...this.base.tasks.filter((x) => x.id !== made.id), { id: made.id, title: task.title, boardId: to.boardId, boardName: to.boardName, columnName: to.columnName, dueAt: task.dueAt, systemId: to.systemId, ord }];
        }
        this.deps.onWritten(to.boardId);
        this.say({ kind: "added", col: `${to.boardName} · ${to.columnName}` });
      } else {
        const systemId = this.systems?.[0]?.id ?? "";
        const { replayed, ...item } = await (task.description ? this.deps.api.note(systemId, task.title, key, task.description) : this.deps.api.note(systemId, task.title, key));
        const made = { ...item, systemId };
        if (before({ id: made.id, replayed })) return;
        this.base.inbox = this.base.inbox && [made, ...this.base.inbox.filter((x) => x.id !== made.id)];
        this.say({ kind: "noted" });
      }
    } catch (e) {
      // รายละเอียดต้องมีสิทธิ์แก้การ์ดด้วย — ขาดข้อนั้นไม่ได้แปลว่าเพิ่มไม่ได้
      if (statusOf(e) === 403 && !(task.description && codeOf(e) === "scope_missing")) this.deny("add", to?.boardId ?? null, e);
      if (unanswered(e)) this.stale.add(sect); // อาจลงไปแล้ว: รายการตามของจริง และกดซ้ำแล้วรู้ว่าเป็นใบเดิมแม้หัวคำตอบหาย
      throw e;
    } finally {
      this.end([sect]);
      this.emit();
    }
  }
}
