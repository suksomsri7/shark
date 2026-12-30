// ตัวเก็บสถานะของตั้งค่าบอร์ด · สมาชิก · ป้าย (K7a) — ไม่แตะ React/เครือข่าย (ข้อสอบ: apps/mobile/qc/kanban-k7a-logic.mjs)
//   จอ = base (ที่เซิร์ฟเวอร์ยืนยัน) + ops (คำสั่งที่ยังไม่รู้ผล) ⇒ ล้มก็แค่เอาออกจาก ops · ส่งทีละคำสั่งตามลำดับ
//   🔴 ผลโหลดใช้ได้เมื่อไม่มีการเขียนคาบเกี่ยวตั้งแต่ส่งจนได้คำตอบ (`writes`)
//   🔴 คำสั่งที่ประตูแอปยังปิด (สมาชิก · ใครเห็นได้ · สาขา · แก้/ลบป้าย) = เปิดเมื่อเซิร์ฟเวอร์บอก viewerCan เป็น true เท่านั้น ไม่ลองส่ง
import type { ViewerCan } from "./boardStore";
import type { BoardView } from "./boardViews";
import { mayEditView } from "./boardViews";
import type { Person } from "./cardStore";
import type { FieldKind, FieldOptions } from "./fieldValue";
import type { BoardRole } from "./model";
import type { CardTemplate } from "./wire";
import { codeOf, inProgress, RESYNC_MS, sendKeyed, statusOf, unanswered, isUnknownOp } from "./net";

export type Sees = "PRIVATE" | "TENANT";
/** `shop` = บทบาทในร้าน ("" = ยังไม่รู้ เพิ่งเพิ่ม) */
export type Member = Person & { role: BoardRole; shop: string };
/** `cards` = ติดอยู่กี่การ์ด (null = เซิร์ฟเวอร์ไม่บอก) */
export type SetLabel = { id: string; name: string; color: string; cards: number | null };
export type LabelText = { name: string; color: string };
/** ช่องข้อมูลเพิ่มเติม · `kind` null = ชนิดที่แอปรุ่นนี้ไม่รู้จัก · `show` = แสดงบนหน้าการ์ด */
export type SetField = { id: string; name: string; kind: FieldKind | null; options: FieldOptions; show: boolean; /** ส่งกลับเป็น `ifContentVersion` · ไม่มี = เซิร์ฟเวอร์รุ่นก่อน (ห้ามส่ง) */ version?: string };
export type NewField = { name: string; kind: FieldKind; options?: FieldOptions; show: boolean };
/** ส่วนที่แก้ได้ · null = ไม่รู้/ดูไม่ได้ */
export type SetBase = { name: string; sees: Sees | null; unitId: string | null; unitName: string | null; members: Member[] | null; labels: SetLabel[] | null; /** ไม่มี = จอนี้ไม่ได้ถาม */ fields?: SetField[] | null; /** เซิร์ฟเวอร์ไม่ให้คนนี้ดู หรือไม่มีคำสั่ง ⇒ ไม่มีทางเข้า */ noFields?: true; /** แม่แบบการ์ด · มุมมองที่บันทึกไว้ (K7h) — ความหมายเดียวกับ fields/noFields */ templates?: CardTemplate[] | null; noTemplates?: true; views?: BoardView[] | null; noViews?: true; /** สาขาที่ย้ายไปได้ · null = โหลดไม่ได้ · ไม่มี = ไม่ได้ถาม (เปลี่ยนสาขาไม่ได้อยู่แล้ว) */ units?: { id: string; name: string }[] | null; /** การ์ดบนบอร์ด (ในคำถามก่อนเก็บ) */ cards?: number; /** บอร์ดอยู่ในคลังแล้ว */ archived?: true };
export type SetRead = SetBase & { role: BoardRole; viewerCan?: ViewerCan | null };

const WHAT = ["rename", "sees", "unit", "members", "labelAdd", "labelEdit", "labelDrop", "fields", "templates", "views", "archive"] as const;
export type SetWhat = (typeof WHAT)[number];
export type SetCan = Record<SetWhat, boolean>;
export type SetData = SetBase & { role: BoardRole; can: SetCan; /** อยู่ในคลัง: คนนี้กู้ได้ไหม (null = เซิร์ฟเวอร์รุ่นก่อนไม่บอก) */ canRestore?: boolean | null };
export type SetNotice =
  | { kind: "denied"; what: SetWhat }
  /** names = คนที่ยังไม่ได้เพิ่ม */
  | { kind: "failed"; error: unknown; names?: string[] };
export type SetApi = {
  read(): Promise<SetRead>;
  rename(name: string, key: string): Promise<unknown>;
  sees(to: Sees, key: string): Promise<unknown>;
  unit(id: string | null, key: string): Promise<unknown>;
  addMember(userId: string, role: BoardRole, key: string): Promise<unknown>;
  setRole(userId: string, role: BoardRole, key: string): Promise<unknown>;
  dropMember(userId: string, key: string): Promise<unknown>;
  archive(key: string): Promise<{ changed?: boolean }>;
  addLabel(l: LabelText, key: string): Promise<{ id: string; name: string; color: string }>;
  editLabel(id: string, l: Partial<LabelText>, key: string): Promise<unknown>;
  dropLabel(id: string, key: string): Promise<unknown>;
  addField?(f: NewField, key: string): Promise<SetField>;
  editField?(id: string, patch: Partial<NewField>, key: string, version?: string): Promise<SetField>;
  dropField?(id: string, key: string): Promise<unknown>;
  /** ครบทุกช่องของบอร์ดตามลำดับใหม่ */
  orderFields?(ids: string[], key: string): Promise<unknown>;
  /** อ่านของจริงก่อนเขียน */
  templates?(): Promise<CardTemplate[]>;
  editTemplate?(id: string, patch: TemplatePatch, key: string): Promise<CardTemplate>;
  dropTemplate?(id: string, key: string): Promise<unknown>;
  orderTemplates?(ids: string[], key: string): Promise<unknown>;
  views?(): Promise<BoardView[]>;
  renameView?(id: string, name: string, key: string): Promise<BoardView>;
  dropView?(id: string, key: string): Promise<unknown>;
  orderViews?(ids: string[], key: string): Promise<unknown>;
};
/** `detail` = ข้อความใหม่แทนของเดิมทั้งหมด (แอปอ่านของเดิมไม่ได้) · ไม่ส่ง = ไม่แตะ */
export type TemplatePatch = { name?: string; title?: string; detail?: string };
export type SetDeps = {
  api: SetApi;
  me: string | null;
  /** ถูกปฏิเสธไปแล้วในรอบที่เปิดแอปนี้ (ใช้ร่วมกันทุกจอของบอร์ดเดียวกัน) */
  shut: Set<SetWhat>;
  newKey(): string;
  sleep(ms: number): Promise<void>;
  onData(d: SetData): void;
  onNotice(n: SetNotice): void;
  onLoadError(e: unknown | null): void;
  /** เปิดบอร์ดนี้ไม่ได้อีกแล้ว (เอาตัวเองออก · คนอื่นเอาออก) */
  onGone(): void;
  onWritten(): void;
  /** จอปิดไปแล้วคำสั่งเพิ่งล้ม */
  onLate(n: SetNotice, board: string): void;
};

/** ผู้ดูแลที่ตั้งไว้ในรายชื่อเหลือคนนี้คนเดียว — เซิร์ฟเวอร์ไม่ให้ลดหรือเอาออก (members.ts assertNotLastAdmin) */
export const lastAdmin = (l: readonly Member[] | null, userId: string): boolean => {
  const a = (l ?? []).filter((m) => m.role === "ADMIN");
  return a.length === 1 && a[0]!.userId === userId;
};
export const sameName = (l: readonly { id: string; name: string }[] | null | undefined, name: string, but?: string): boolean => (l ?? []).some((x) => x.id !== but && x.name === name);

/** แถว "สาขา" ขึ้นไหม: โหลดรายชื่อสาขาไม่ได้ · มีสาขาแต่ไม่รู้ชื่อ = ไม่ขึ้น */
export const unitShown = (d: Pick<SetBase, "unitId" | "unitName" | "units">): boolean => d.units !== null && (!d.unitId || !!d.unitName);

/** ส่งไม่ถึงคิว (เน็ตหลุดก่อนหน้า) */
class Dropped extends Error {}
type Play = (b: SetBase) => SetBase;
type Wrote = { name?: string; title?: string; options?: FieldOptions; show?: boolean };
type Write<T> = { what: SetWhat; /** ของชิ้นเดียวกัน (คีย์กันซ้ำผูกกับชิ้น) */ at: string; sig: string; play: Play; send: (key: string) => Promise<T>; land?: (r: T) => Play; /** ผู้เรียกแสดงข้อผิดพลาดเอง */ quiet?: boolean; /** ค่าที่เขียน (แผ่นแก้) — ไม่รู้ผลแล้วพบค่านี้บนเซิร์ฟเวอร์ = ของเราเอง */ wrote?: Wrote; /** ต้องอ่านของจริงหลังสำเร็จ (กระทบสิทธิ์ของตัวเอง · ยังไม่รู้บทบาทในร้านของคนที่เพิ่ม) */ reread?: boolean };
const membersOf = (fn: (l: Member[]) => Member[]): Play => (b) => (b.members ? { ...b, members: fn(b.members) } : b);
const labelsOf = (fn: (l: SetLabel[]) => SetLabel[]): Play => (b) => (b.labels ? { ...b, labels: fn(b.labels) } : b);
const fieldsOf = (fn: (l: SetField[]) => SetField[]): Play => (b) => (b.fields ? { ...b, fields: fn(b.fields) } : b);
/** มีคนแก้ตัวเลือก/หน่วยของช่องนี้หลังจากที่แผ่นเปิด — ยังไม่ได้ส่งอะไร · latest = ค่าล่าสุดที่อ่านได้ */
export class FieldClashError extends Error {
  constructor(readonly latest: FieldOptions) {
    super("field options changed");
  }
}
/** แม่แบบ/มุมมองที่กำลังแก้ถูกลบไปแล้ว — ยังไม่ได้ส่งอะไร */
export class ItemGoneError extends Error {
  constructor(readonly what: "template" | "view") {
    super("gone");
  }
}
/** มีคนแก้ช่องเดียวกันหลังจากที่แผ่นเปิด — ยังไม่ได้ส่งอะไร · latest = ค่าที่อ่านได้ · theirs = ค่าของเขาในช่องที่ชนกัน */
export class NameClashError extends Error {
  constructor(readonly latest: { name: string; title?: string }, readonly theirs: string) {
    super("name changed");
  }
}
/** รวมตัวเลือกสามทาง: รายการล่าสุด − ที่เราเอาออก + ที่เราเพิ่ม */
export const mergeChoices = (was: readonly string[], mine: readonly string[], latest: readonly string[]): string[] => [...latest.filter((x) => mine.includes(x) || !was.includes(x)), ...mine.filter((x) => !latest.includes(x) && !was.includes(x))];
const sameOptions = (a: FieldOptions, b: FieldOptions): boolean => JSON.stringify([a.choices ?? [], a.unit ?? "", a.decimals ?? null]) === JSON.stringify([b.choices ?? [], b.unit ?? "", b.decimals ?? null]);
/** เซิร์ฟเวอร์เป็นอย่างที่เราเขียนครั้งนั้นอยู่ */
const landed = (x: Wrote, now: Wrote): boolean => (x.name === undefined || x.name === now.name) && (x.title === undefined || x.title === now.title) && (!x.options || (!!now.options && sameOptions(x.options, now.options))) && (x.show === undefined || x.show === now.show);
/** กำลังสร้าง ยังไม่มี id จริง */
export const isFresh = (x: { id: string }): boolean => x.id.startsWith("new-");
/** สลับกับช่องข้าง ๆ · อยู่สุดแล้วหรือช่องข้าง ๆ ยังสร้างไม่เสร็จ = ไม่ขยับ */
export function shiftField<T extends { id: string }>(l: T[], id: string, by: -1 | 1): T[] {
  const i = l.findIndex((x) => x.id === id);
  const other = l[i + by];
  if (i < 0 || !other || isFresh(l[i]!) || isFresh(other)) return l;
  const out = [...l];
  [out[i], out[i + by]] = [other, l[i]!];
  return out;
}

const templatesOf = (fn: (l: CardTemplate[]) => CardTemplate[]): Play => (b) => (b.templates ? { ...b, templates: fn(b.templates) } : b);
const viewsOf = (fn: (l: BoardView[]) => BoardView[]): Play => (b) => (b.views ? { ...b, views: fn(b.views) } : b);
/** เซิร์ฟเวอร์เรียงของทั้งบอร์ดก่อนของฉันเสมอ ⇒ เลื่อนได้เฉพาะในกลุ่มเดียวกัน */
export function shiftView(l: BoardView[], id: string, by: -1 | 1): BoardView[] {
  const i = l.findIndex((x) => x.id === id);
  return l[i]?.team === l[i + by]?.team ? shiftField(l, id, by) : l;
}
/** ลบของที่คนอื่นลบไปแล้ว = ได้ผลตามที่สั่ง */
const goneIsDone = <T>(p: Promise<T>): Promise<T | null> => p.catch((e) => { if (statusOf(e) === 404 && !isUnknownOp(e)) return null; throw e; });

export class SettingsStore {
  data: SetData | null = null;
  private base: SetBase | null = null;
  private info: Pick<SetRead, "role" | "viewerCan"> = { role: "VIEWER" };
  private ops: Play[] = [];
  private alive = true;
  private denied = false;
  private seq = 0;
  private writes = 0;
  private pending = 0;
  private stale = false;
  private gen = 0;
  private temp = 0;
  private queue: Promise<void> = Promise.resolve();
  /** คำสั่งล่าสุดของชิ้นนั้นที่ยังไม่รู้ผล — แตะซ้ำเหมือนเดิม = คำสั่งเดิม */
  private last = new Map<string, { sig: string; done: Promise<unknown | null> }>();
  /** ส่งแล้วไม่ได้คำตอบ: ทำแบบเดิมซ้ำใช้คีย์เดิม · ทำอย่างอื่นกับชิ้นนั้น = ทิ้งคีย์ */
  private keys = new Map<string, { sig: string; key: string }>();
  /** ค่าที่ส่งแล้วไม่รู้ผล — อยู่ต่อหลังโหลดใหม่ (แผ่นที่เปิดค้างยังถือค่าก่อนหน้า) จนสำเร็จ หรือเซิร์ฟเวอร์เป็นค่าอื่น */
  private doubts = new Map<string, Wrote[]>();

  constructor(private readonly deps: SetDeps) {}
  setAlive(on: boolean): void {
    this.alive = on;
  }

  private can(): SetCan {
    const { role, viewerCan: v } = this.info;
    const admin = role === "ADMIN";
    const edit = admin || role === "EDITOR";
    const on: SetCan = {
      rename: admin && v?.rename !== false,
      sees: admin && v?.setVisibility === true && !!this.base?.sees,
      unit: admin && v?.setUnit === true && !!this.base?.units && (this.base.units.length > 0 || !!this.base.unitId), // ไม่มีที่ให้ย้าย = ไม่มีปุ่ม
      members: admin && v?.manageMembers === true,
      labelAdd: edit && v?.createLabel !== false, // เปิดอยู่แล้วทุกรุ่น — ไม่บอกสิทธิ์รายข้อ = ปิดเมื่อถูกปฏิเสธ
      labelEdit: edit && v?.editLabel === true,
      labelDrop: edit && v?.deleteLabel === true,
      fields: admin && !!this.base?.fields, // ผู้ดูแลบอร์ดเท่านั้น ไม่มีสิทธิ์รายข้อ (fields.ts assertBoardRole ADMIN)
      templates: admin && !!this.base?.templates, // card-templates.ts assertBoardRole ADMIN
      views: !!this.base?.views, // รายมุมมอง: mayEditView
      archive: v?.archiveBoard === true, // เซิร์ฟเวอร์รวมบทบาท + สิทธิ์ + "ยังไม่อยู่ในคลัง" มาแล้ว · รุ่นก่อน K3k ไม่บอก = ไม่มีปุ่ม (เก็บแล้วกู้จากแอปไม่ได้)
    };
    return Object.fromEntries(WHAT.map((k) => [k, on[k] && !this.denied && !this.deps.shut.has(k)])) as SetCan;
  }
  private emit(): void {
    if (!this.base) return;
    this.data = { ...this.ops.reduce((b, play) => play(b), this.base), role: this.info.role, can: this.can(), ...(this.base.archived ? { canRestore: this.info.viewerCan?.restoreBoard ?? null } : {}) };
    if (this.alive) this.deps.onData(this.data);
  }

  /** `quiet` = โหลดเบื้องหลัง (ล้มแล้วไม่ขึ้นแถบ) */
  async load(quiet = false, attempt = 0): Promise<void> {
    const my = ++this.seq;
    const at = this.writes;
    let r: SetRead;
    try {
      r = await this.deps.api.read();
    } catch (e) {
      if (!this.alive || my !== this.seq) return;
      if (!this.data) this.deps.onLoadError(e);
      else if (statusOf(e) === 404) return this.deps.onGone(); // ไม่ต้องลองซ้ำ
      else if (!quiet) this.deps.onNotice({ kind: "failed", error: e });
      // หลังคำสั่งล้มต้องได้ของจริงกลับมา ⇒ ลองเองเป็นระยะ
      if (this.data && quiet && attempt < RESYNC_MS.length) void this.deps.sleep(RESYNC_MS[attempt]!).then(() => (this.alive && my === this.seq ? this.load(true, attempt + 1) : undefined));
      return;
    }
    if (!this.alive || my !== this.seq) return;
    if (this.pending) {
      this.stale = true;
      return;
    }
    if (at !== this.writes) return this.load(quiet);
    const { role, viewerCan, ...base } = r;
    this.info = { role, viewerCan };
    this.base = base;
    this.keys.clear(); // เห็นของจริงแล้ว ครั้งต่อไปเป็นคำสั่งใหม่
    for (const [at, l] of this.doubts) {
      const [what, id] = at.split("|");
      const now: Wrote | undefined = (what === "field" ? base.fields : what === "template" ? base.templates : base.views)?.find((x) => x.id === id);
      if (!now || !l.some((x) => landed(x, now))) this.doubts.delete(at);
    }
    this.deps.onLoadError(null);
    this.emit();
  }

  private deny(what: SetWhat, e: unknown): void {
    if (codeOf(e) === "scope_missing" || isUnknownOp(e)) this.deps.shut.add(what);
    else this.denied = true; // บทบาทในบอร์ด/ร้านเปลี่ยน = ปิดทั้งจอ
    this.say({ kind: "denied", what }); // ที่เหลือในคิวไม่ถูกส่ง จึงบอกครั้งเดียว
  }
  private say(n: SetNotice): void {
    if (this.alive) this.deps.onNotice(n);
    else this.deps.onLate(n, this.base?.name ?? "");
  }

  /** ขึ้นจอทันที · คืน null = สำเร็จ · ไม่งั้นคืนข้อผิดพลาด (จอกลับเป็นของเดิมแล้ว) */
  private write<T>(w: Write<T>): Promise<unknown | null> {
    if (!this.base || !this.can()[w.what]) return Promise.resolve(null);
    const before = this.last.get(w.at);
    if (before?.sig === w.sig) return before.done;
    const old = this.keys.get(w.at);
    this.keys.delete(w.at);
    const key = old?.sig === w.sig ? old.key : this.deps.newKey();
    const gen = this.gen;
    this.ops.push(w.play);
    this.pending++;
    this.writes++;
    this.emit();
    const run = async (): Promise<unknown | null> => {
      try {
        if (gen !== this.gen || this.denied || this.deps.shut.has(w.what)) throw new Dropped();
        const r = await sendKeyed(() => w.send(key), this.deps.sleep);
        this.base = (w.land?.(r) ?? w.play)(this.base!);
        if (w.wrote) this.doubts.delete(w.at);
        if (w.reread) this.stale = true;
        this.deps.onWritten();
        return null;
      } catch (e) {
        this.stale = true;
        if (e instanceof Dropped) return e;
        if (unanswered(e) || inProgress(e)) {
          this.keys.set(w.at, { sig: w.sig, key });
          if (w.wrote) this.doubts.set(w.at, [...(this.doubts.get(w.at) ?? []), w.wrote]);
        }
        if (unanswered(e)) this.gen++; // เน็ตตาย: ที่ค้างคิวไม่ต้องรอหมดเวลาทีละคำสั่ง
        if (statusOf(e) === 403 || isUnknownOp(e)) this.deny(w.what, e);
        else if (!w.quiet || !this.alive) this.say({ kind: "failed", error: e });
        return e;
      } finally {
        this.ops = this.ops.filter((x) => x !== w.play);
        this.pending--;
        this.writes++;
        this.emit();
      }
    };
    const done = this.queue.then(run).then((e) => {
      if (this.last.get(w.at)?.done === done) this.last.delete(w.at);
      if (!this.pending && this.stale && this.alive) {
        this.stale = false;
        void this.load(true);
      }
      return e;
    });
    this.last.set(w.at, { sig: w.sig, done });
    this.queue = done.then(() => undefined);
    return done;
  }
  /** ชื่อที่พิมพ์: แผ่นรอผล ล้มแล้วข้อความยังอยู่ */
  private async typed<T>(w: Write<T>): Promise<void> {
    const e = await this.write({ ...w, quiet: true });
    if (e !== null) throw e;
  }

  /** op boards.update (ชื่ออย่างเดียว) */
  rename(name: string): Promise<void> {
    return this.typed({ what: "rename", at: "name", sig: name, play: (b) => ({ ...b, name }), send: (key) => this.deps.api.rename(name, key) });
  }
  /** op boards.archive — ผู้เรียกถามยืนยันแล้ว · โยน error ให้แผ่นแสดง · false = อยู่ในคลังอยู่แล้ว ไม่ได้เขียนอะไร */
  async archive(): Promise<boolean> {
    if (!this.can().archive) throw new Dropped(); // สิทธิ์เพิ่งหาย: ห้ามถือว่าเก็บแล้ว
    let changed = true;
    await this.typed({ what: "archive", at: "archive", sig: "1", play: (b) => b, send: async (key) => void (changed = (await this.deps.api.archive(key)).changed !== false) });
    return changed;
  }
  /** op boards.update { visibility } — ผู้เรียกถามยืนยันแล้ว */
  setSees(sees: Sees): void {
    if (this.data?.sees === sees) return;
    void this.write({ what: "sees", at: "sees", sig: sees, play: (b) => ({ ...b, sees }), send: (key) => this.deps.api.sees(sees, key) });
  }
  /** op boards.update { unitId } — ผู้เรียกถามยืนยันแล้ว */
  setUnit(u: { id: string; name: string } | null): void {
    if ((this.data?.unitId ?? null) === (u?.id ?? null)) return;
    void this.write({ what: "unit", at: "unit", sig: u?.id ?? "", play: (b) => ({ ...b, unitId: u?.id ?? null, unitName: u?.name ?? null }), send: (key) => this.deps.api.unit(u?.id ?? null, key) });
  }

  /** op boards.members.add ทีละคน · คนไหนไม่สำเร็จบอกชื่อครั้งเดียว */
  async addMembers(people: readonly (Person & { shop: string })[], role: BoardRole): Promise<void> {
    const fresh = people.filter((p) => !this.data?.members?.some((m) => m.userId === p.userId));
    const out = await Promise.all(fresh.map((p) => this.write({ what: "members", at: `member|${p.userId}`, sig: `add|${role}`, quiet: true, reread: true, play: membersOf((l) => (l.some((m) => m.userId === p.userId) ? l : [...l, { userId: p.userId, name: p.name, role, shop: p.shop }])), send: (key) => this.deps.api.addMember(p.userId, role, key) })));
    const names = fresh.filter((_, i) => out[i] !== null).map((p) => p.name);
    const error = out.find((e) => e !== null && !(e instanceof Dropped));
    if (error && statusOf(error) !== 403 && !isUnknownOp(error) && this.alive) this.deps.onNotice({ kind: "failed", error, names });
  }
  /** เปลี่ยนตัวเองให้ไม่ใช่ผู้ดูแล (เจ้าของร้านดูแลได้ทุกบอร์ดเสมอ) */
  losesAdmin(userId: string, to: BoardRole | null): boolean {
    const m = this.data?.members?.find((x) => x.userId === userId);
    return !!m && userId === this.deps.me && m.shop !== "OWNER" && m.role === "ADMIN" && to !== "ADMIN";
  }
  /** op boards.members.update */
  setRole(userId: string, role: BoardRole): void {
    const m = this.data?.members?.find((x) => x.userId === userId);
    if (!m || m.role === role || lastAdmin(this.data!.members, userId)) return;
    void this.write({ what: "members", at: `member|${userId}`, sig: `role|${role}`, reread: userId === this.deps.me, play: membersOf((l) => l.map((x) => (x.userId === userId ? { ...x, role } : x))), send: (key) => this.deps.api.setRole(userId, role, key) });
  }
  /** op boards.members.remove — ผู้เรียกถามยืนยันแล้ว */
  dropMember(userId: string): void {
    if (!this.data?.members?.some((x) => x.userId === userId) || lastAdmin(this.data.members, userId)) return;
    void this.write({ what: "members", at: `member|${userId}`, sig: "drop", reread: userId === this.deps.me, play: membersOf((l) => l.filter((x) => x.userId !== userId)), send: (key) => this.deps.api.dropMember(userId, key) });
  }

  /** op labels.create — ท้ายรายการ */
  addLabel(l: LabelText): Promise<void> {
    const id = `new-${++this.temp}`;
    return this.typed({ what: "labelAdd", at: "label|new", sig: `${l.color}|${l.name}`, play: labelsOf((x) => [...x, { ...l, id, cards: 0 }]), send: (key) => this.deps.api.addLabel(l, key), land: (r) => labelsOf((x) => (x.some((q) => q.id === r.id) ? x : [...x, { id: r.id, name: r.name, color: r.color, cards: 0 }])) });
  }
  /** op labels.update — ส่งเฉพาะช่องที่เปลี่ยน */
  async editLabel(id: string, l: LabelText): Promise<void> {
    const was = this.data?.labels?.find((x) => x.id === id);
    if (!was) return;
    const patch: Partial<LabelText> = { ...(l.name !== was.name ? { name: l.name } : {}), ...(l.color !== was.color ? { color: l.color } : {}) };
    if (!Object.keys(patch).length) return;
    return this.typed({ what: "labelEdit", at: `label|${id}`, sig: `${l.color}|${l.name}`, play: labelsOf((x) => x.map((q) => (q.id === id ? { ...q, ...patch } : q))), send: (key) => this.deps.api.editLabel(id, patch, key) });
  }
  /** op labels.delete — ผู้เรียกถามยืนยันแล้ว */
  dropLabel(id: string): void {
    if (!this.data?.labels?.some((x) => x.id === id)) return;
    void this.write({ what: "labelDrop", at: `label|${id}`, sig: "drop", play: labelsOf((x) => x.filter((q) => q.id !== id)), send: (key) => this.deps.api.dropLabel(id, key) });
  }

  /** op fields.create — ท้ายรายการ */
  addField(f: NewField): Promise<void> {
    const id = `new-${++this.temp}`;
    return this.typed({ what: "fields", at: "field|new", sig: JSON.stringify(f), play: fieldsOf((x) => [...x, { id, name: f.name, kind: f.kind, options: f.options ?? {}, show: f.show }]), send: (key) => this.deps.api.addField!(f, key), land: (r) => fieldsOf((x) => (x.some((q) => q.id === r.id) ? x : [...x, r])) });
  }
  /** op fields.update — ส่งเฉพาะช่องที่เปลี่ยน · `options` แทนของเดิมทั้งก้อน ⇒ ผู้เรียกส่งครบ */
  async editField(id: string, f: Pick<NewField, "name" | "options" | "show">, /** ค่าตอนเปิดแผ่น ⇒ อ่านของจริงก่อน ส่วนที่เราแก้ถูกคนอื่นเปลี่ยนไปแล้ว = ไม่ส่ง · ส่งพร้อมรุ่นที่เพิ่งอ่าน (รุ่นก่อนไม่มี = เหลือช่องแคบ ๆ ระหว่างอ่านกับเขียน) */ from?: Pick<SetField, "name" | "options" | "show">): Promise<void> {
    let version: string | undefined;
    let renamed = !!from && f.name !== from.name;
    let chosen = !!from && !!f.options && !sameOptions(f.options, from.options);
    const mine = this.doubts.get(`field|${id}`) ?? [];
    if (from && (renamed || chosen || f.show !== from.show || mine.length)) {
      await this.queue; // คำสั่งของเราเองที่ค้างอยู่ลงก่อน ไม่งั้นดูเหมือนคนอื่นแก้
      const now = (await this.deps.api.read()).fields?.find((x) => x.id === id); // อ่านไม่ได้ = โยน ไม่ส่ง
      if (now) {
        // ครั้งก่อนของเราลงไปแล้วแต่คำตอบหาย = เริ่มจากของนั้น (พิมพ์กลับเป็นค่าเดิม = ต้องส่ง) ไม่ใช่คนอื่นแก้
        const own = mine.find((x) => landed(x, now));
        if (own) from = { ...from, ...own };
        renamed = f.name !== from.name;
        chosen = !!f.options && !sameOptions(f.options, from.options);
        // เป็นแบบที่จะเขียนอยู่แล้ว (คำตอบครั้งก่อนหาย) = จบ ไม่โทษคนอื่น
        if ((!renamed || now.name === f.name) && (!chosen || sameOptions(now.options, f.options!)) && (f.show === from.show || now.show === f.show)) return void this.load(true);
        const taken = chosen && !sameOptions(now.options, from.options) ? new FieldClashError(now.options) : renamed && now.name !== from.name && now.name !== f.name ? new NameClashError({ name: now.name }, now.name) : null;
        if (taken) {
          this.doubts.delete(`field|${id}`); // ผู้ใช้เห็นของเขาแล้ว
          this.keys.delete(`field|${id}`); // รู้แล้วว่าฐานเป็นของเขา: คีย์เก่าจะได้ผลเก่า
          void this.load(true);
          throw taken;
        }
        version = now.version;
      }
    }
    const was = this.data?.fields?.find((x) => x.id === id);
    if (!was) return;
    // มี `from` = ส่งเฉพาะที่ผู้ใช้เปลี่ยนในแผ่น (ค่าบนจออาจเพิ่งโหลดของคนอื่นมาระหว่างอ่าน)
    const patch: Partial<NewField> = from
      ? { ...(renamed ? { name: f.name } : {}), ...(chosen ? { options: f.options } : {}), ...(f.show !== from.show ? { show: f.show } : {}) }
      : { ...(f.name !== was.name ? { name: f.name } : {}), ...(f.options && JSON.stringify(f.options) !== JSON.stringify(was.options) ? { options: f.options } : {}), ...(f.show !== was.show ? { show: f.show } : {}) };
    if (!Object.keys(patch).length) return;
    const sig = JSON.stringify(version ? [patch, version] : patch);
    const again = this.keys.get(`field|${id}`)?.sig === sig; // คีย์เดิม: คำตอบอาจเป็นผลเก่า ⇒ อ่านของจริงก่อนบอกว่าสำเร็จ
    await this.typed({ what: "fields", at: `field|${id}`, sig, wrote: patch, play: fieldsOf((x) => x.map((q) => (q.id === id ? { ...q, ...patch } : q))), send: (key) => this.deps.api.editField!(id, patch, key, version), land: (r) => fieldsOf((x) => x.map((q) => (q.id === id ? r : q))) });
    const now = again ? (await this.deps.api.read()).fields?.find((x) => x.id === id) : undefined;
    if (!now || ((!patch.options || sameOptions(now.options, patch.options)) && (patch.name === undefined || now.name === patch.name))) return;
    void this.load(true);
    throw patch.options && !sameOptions(now.options, patch.options) ? new FieldClashError(now.options) : new NameClashError({ name: now.name }, now.name);
  }
  /** op fields.delete — ผู้เรียกถามยืนยันแล้ว (ค่าบนการ์ดทุกใบหายถาวร) */
  dropField(id: string): void {
    if (!this.data?.fields?.some((x) => x.id === id)) return;
    void this.write({ what: "fields", at: `field|${id}`, sig: "drop", play: fieldsOf((x) => x.filter((q) => q.id !== id)), send: (key) => this.deps.api.dropField!(id, key) });
  }
  /** อ่านรายการจริงหลังคำสั่งของเราเองลงครบ · ช่องที่จะแก้ต่างจากตอนเปิดแผ่น = ไม่ส่ง (เซิร์ฟเวอร์ไม่มีด่านรุ่น — เหลือช่องแคบ ๆ ระหว่างอ่านกับเขียน) */
  private async unchanged<T extends { id: string; name: string; title?: string }>(what: "template" | "view", read: () => Promise<T[]>, id: string, patch: { name?: string; title?: string }, from: { name: string; title?: string }): Promise<T> {
    await this.queue;
    const now = (await read()).find((x) => x.id === id); // อ่านไม่ได้ = โยน ไม่ส่ง
    if (!now) {
      void this.load(true);
      const gone = new ItemGoneError(what);
      this.say({ kind: "failed", error: gone }); // แถวกำลังหาย แผ่นจะปิดเอง ⇒ เหตุต้องอยู่บนแถบด้วย
      throw gone;
    }
    for (const k of ["name", "title"] as const) {
      if (patch[k] === undefined || now[k] === from[k] || now[k] === patch[k] || this.doubts.get(`${what}|${id}`)?.some((x) => x[k] === now[k])) continue;
      this.doubts.delete(`${what}|${id}`);
      this.keys.delete(`${what}|${id}`); // รู้แล้วว่าฐานเป็นของเขา: คีย์ของครั้งก่อนจะได้ผลเก่า
      void this.load(true);
      throw new NameClashError({ name: now.name, title: now.title }, now[k] ?? "");
    }
    return now;
  }
  /** op templates.cards.update — ส่งเฉพาะช่องที่เปลี่ยน · `from` = ค่าตอนเปิดแผ่น */
  async editTemplate(id: string, to: { name: string; title: string; detail?: string }, from: { name: string; title: string }): Promise<void> {
    const patch: TemplatePatch = { ...(to.name !== from.name ? { name: to.name } : {}), ...(to.title !== from.title ? { title: to.title } : {}), ...(to.detail ? { detail: to.detail } : {}) };
    if (!Object.keys(patch).length || !this.can().templates) return;
    await this.unchanged("template", this.deps.api.templates!, id, patch, from);
    const { detail: _, ...seen } = patch;
    return this.typed({ what: "templates", at: `template|${id}`, sig: JSON.stringify(patch), wrote: seen, play: templatesOf((x) => x.map((q) => (q.id === id ? { ...q, ...seen } : q))), send: (key) => this.deps.api.editTemplate!(id, patch, key), land: (r) => templatesOf((x) => x.map((q) => (q.id === id ? r : q))) });
  }
  /** op templates.cards.delete — ผู้เรียกถามยืนยันแล้ว (ไม่มีคำสั่งกู้) */
  dropTemplate(id: string): void {
    if (!this.data?.templates?.some((x) => x.id === id)) return;
    void this.write({ what: "templates", at: `template|${id}`, sig: "drop", play: templatesOf((x) => x.filter((q) => q.id !== id)), send: (key) => goneIsDone(this.deps.api.dropTemplate!(id, key)) });
  }
  /** op templates.cards.reorder — ครบทุกแม่แบบของบอร์ด */
  shiftTemplate(id: string, by: -1 | 1): void {
    const now = this.data?.templates;
    if (!now || shiftField(now, id, by) === now) return;
    const play = templatesOf((x) => shiftField(x, id, by));
    void this.write({ what: "templates", at: "template|order", sig: `${++this.temp}`, play, send: (key) => this.deps.api.orderTemplates!(play(this.base!).templates!.map((x) => x.id), key) });
  }
  private mayView(id: string): BoardView | null {
    const v = this.data?.views?.find((x) => x.id === id);
    return v && mayEditView(v, this.info.role) ? v : null;
  }
  /** op views.update (ชื่ออย่างเดียว ตัวกรองไม่ถูกแตะ) */
  async renameView(id: string, name: string, from: string): Promise<void> {
    if (name === from || !this.mayView(id)) return;
    const read = this.deps.api.views!;
    // เป็นชื่อนั้นอยู่แล้ว (คำตอบครั้งก่อนหาย) = จบ
    if ((await this.unchanged("view", read, id, { name }, { name: from })).name === name) return void this.load(true);
    const again = this.keys.get(`view|${id}`)?.sig === name; // คีย์เดิม: คำตอบอาจเป็นผลเก่า ⇒ อ่านของจริงก่อนบอกว่าสำเร็จ
    await this.typed({ what: "views", at: `view|${id}`, sig: name, wrote: { name }, play: viewsOf((x) => x.map((q) => (q.id === id ? { ...q, name } : q))), send: (key) => this.deps.api.renameView!(id, name, key), land: (r) => viewsOf((x) => x.map((q) => (q.id === id ? r : q))) });
    const now = again ? (await read()).find((x) => x.id === id) : undefined;
    if (!now || now.name === name) return;
    void this.load(true);
    throw new NameClashError({ name: now.name }, now.name);
  }
  /** op views.delete — ผู้เรียกถามยืนยันแล้ว (ไม่มีคำสั่งกู้) */
  dropView(id: string): void {
    if (!this.mayView(id)) return;
    void this.write({ what: "views", at: `view|${id}`, sig: "drop", play: viewsOf((x) => x.filter((q) => q.id !== id)), send: (key) => goneIsDone(this.deps.api.dropView!(id, key)) });
  }
  /** op views.reorder — ส่งเฉพาะกลุ่มเดียวกัน (มีของทั้งบอร์ดปนอยู่ = ต้องเป็นผู้ดูแล) */
  shiftView(id: string, by: -1 | 1): void {
    const now = this.data?.views;
    const v = this.mayView(id);
    if (!now || !v || shiftView(now, id, by) === now) return;
    const play = viewsOf((x) => shiftView(x, id, by));
    void this.write({ what: "views", at: "view|order", sig: `${++this.temp}`, play, send: (key) => this.deps.api.orderViews!(play(this.base!).views!.filter((x) => x.team === v.team).map((x) => x.id), key) });
  }
  /** op fields.reorder — ลำดับคิดตอนถึงคิวส่ง (ครั้งก่อนหน้าและช่องที่เพิ่งสร้าง/ลบลง base แล้ว) */
  shiftField(id: string, by: -1 | 1): void {
    const now = this.data?.fields;
    if (!now || shiftField(now, id, by) === now) return;
    const play = fieldsOf((x) => shiftField(x, id, by));
    void this.write({ what: "fields", at: "field|order", sig: `${++this.temp}`, play, send: (key) => this.deps.api.orderFields!(play(this.base!).fields!.map((x) => x.id), key) });
  }
}
