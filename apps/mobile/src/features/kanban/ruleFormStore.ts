// ตัวเก็บสถานะของตัวสร้าง/แก้กฎ (K7c) — ขั้น · ร่าง · โหลดรายการให้เลือก · ลองย้อนหลัง · บันทึก · ไม่แตะ React/เครือข่าย (ข้อสอบ: apps/mobile/qc/kanban-k7c-logic.mjs)
//   🔴 เงื่อนไข/การกระทำของกฎ (มีที่อยู่เว็บฮุค) อยู่ในนี้เท่านั้น ทิ้งเมื่อปิดจอ (`dispose`) · ไม่เขียนลงเครื่อง ไม่ลงบันทึก ไม่ใส่ในข้อความผิดพลาด
//   🔴 ระหว่างรอผลบันทึก: ย้อน/ปิด/แก้/กดซ้ำไม่มีผล (คำสั่งยกเลิกไม่ได้) · ผลล้มขึ้นในจอ หรือส่งต่อจอถัดไปเมื่อจอถูกปิดไปแล้ว
import { inProgress, isUnknownOp, sendKeyed, statusOf, unanswered } from "./net";
import { bodyOf, check, draftOf, dryLook, hasMasked, listsOf, nameOf, newDraft, patchOf, placeOf, type ApiRuleFull, type Draft, type FieldType, type ListKey, type Problem, type Step, type Words } from "./ruleForm";
import type { KbKey, KbT } from "./strings";

/** ของหนึ่งแถวให้เลือก · `kind`/`choices`/`unit` = ช่องข้อมูล · `color` = ป้าย · `done` = คอลัมน์เสร็จ */
export type Item = { id: string; name: string; color?: string; isDoneColumn?: boolean; type?: FieldType; choices?: string[] };
export type Slot = { items: Item[] | null; busy: boolean; error: unknown | null };
export type DryCard = { id: string; no: number | null; title: string };
export type DryResult = { total: number; cards: DryCard[] };
export type Dry = { busy: boolean; result: DryResult | null; error: string | null };
export type RuleFormApi = {
  /** กฎใบเดียวพร้อมเงื่อนไข/การกระทำ · null = ไม่มีแล้ว */
  rule(id: string): Promise<ApiRuleFull | null>;
  list(key: ListKey): Promise<Item[]>;
  create(body: object, key: string): Promise<unknown>;
  update(id: string, body: object, key: string): Promise<unknown>;
  dry(body: object): Promise<DryResult>;
};
export type FormState = {
  phase: "loading" | "ready" | "gone" | "fail";
  loadError: unknown | null;
  draft: Draft | null;
  step: Step;
  /** การกระทำที่เปิดแก้อยู่ในขั้น 3 (มีหลายข้อ) */
  editing: number | null;
  problem: Problem | null;
  /** ข้อความล้มจากเซิร์ฟเวอร์ที่ไม่ชี้ขั้น */
  fail: string | null;
  busy: boolean;
  /** บันทึกแล้ว รอออกจากจอ (ผู้ใช้อยู่จออื่น = ออกเมื่อกลับมา) — ไม่มีอะไรส่งได้อีก แต่ปิด/ย้อนได้เสมอ */
  done: boolean;
  /** ส่งแล้วไม่ได้คำตอบ — อาจบันทึกไปแล้ว */
  unsure: boolean;
  dry: Dry | null;
  /** ถามว่าทิ้งที่กรอกไหม */
  ask: boolean;
  lists: Partial<Record<ListKey, Slot>>;
};
export type FormDeps = {
  /** null = สร้างใหม่ */
  ruleId: string | null;
  api: RuleFormApi;
  t: () => KbT;
  errorText(e: unknown): string;
  newKey(): string;
  sleep(ms: number): Promise<void>;
  onState(s: FormState): void;
  /** ถูกปฏิเสธ (403) หรือไม่มีคำสั่ง — ผู้เรียกปิดทางเข้า */
  onBlocked(e: unknown): void;
  /** บันทึกสำเร็จ · `same` = ไม่มีอะไรเปลี่ยน ไม่ได้ส่ง */
  onSaved(name: string, same: boolean): void;
  /** จอนี้อยู่ข้างหน้าผู้ใช้ไหม */
  front(): boolean;
  /** คำสั่งล้มตอนผู้ใช้ไม่ได้อยู่จอนี้แล้ว (ปิดไป หรืออยู่จออื่น) */
  onLateFail(text: string): void;
};
/** ผลของปุ่มย้อน/ปิด: ผู้เรียกออกจากจอเมื่อ "leave" เท่านั้น */
export type Back = "stay" | "moved" | "ask" | "leave";
const NO_SLOT: Slot = { items: null, busy: false, error: null };

export class RuleFormStore {
  state: FormState = { phase: "loading", loadError: null, draft: null, step: 1, editing: null, problem: null, fail: null, busy: false, done: false, unsure: false, dry: null, ask: false, lists: {} };
  private first: Draft | null = null;
  private alive = true;
  private loads = 0;
  private dryRun = 0;
  private sent: { sig: string; key: string } | null = null;
  constructor(private readonly deps: FormDeps) {}

  private put(p: Partial<FormState>): void {
    this.state = { ...this.state, ...p };
    if (this.alive) this.deps.onState(this.state);
  }
  /** จอปิด: ทิ้งร่างและรายการทั้งหมด (คำสั่งที่ส่งไปแล้วยังรอผลเพื่อบอกเมื่อล้ม) */
  dispose(): void {
    this.alive = false;
    this.loads++;
    this.dryRun++;
    this.state = { ...this.state, draft: null, dry: null, lists: {} };
    this.first = null;
    this.sent = null; // ก้อนคำขอมีที่อยู่เว็บฮุค
  }
  setAlive(): void {
    this.alive = true;
  }

  // ───────── คำของสิ่งที่เลือก ─────────
  words(): Words {
    const t = this.deps.t();
    const sure = (list: ListKey, id: string) => this.state.lists[list]?.items?.find((x) => x.id === id)?.name ?? null;
    return {
      t,
      sure,
      waiting: (list) => (this.state.lists[list]?.items ? null : this.state.lists[list]?.error ? "rbNameUnknown" : "loadingWord"),
      kind: (id) => this.state.lists.fields?.items?.find((x) => x.id === id)?.type ?? null,
      name: (list, id) => {
        if (!id) return t("rbChoose");
        const s = this.state.lists[list];
        return sure(list, id) ?? t(s?.items ? (list === "people" ? "rbGoneWho" : "rbGoneRef") : s?.error ? "rbNameUnknown" : "loadingWord");
      },
    };
  }
  private gone = (list: ListKey, id: string): boolean => {
    const items = this.state.lists[list]?.items;
    return !!items && !items.some((x) => x.id === id);
  };
  slot(key: ListKey): Slot {
    return this.state.lists[key] ?? NO_SLOT;
  }
  /** โหลดรายการ (ครั้งเดียว) · ล้มแล้วไม่ลองเอง ต้อง `retry` */
  async need(key: ListKey, retry = false): Promise<void> {
    const old = this.slot(key);
    if (old.items || old.busy || (old.error !== null && !retry)) return;
    const my = this.loads;
    this.put({ lists: { ...this.state.lists, [key]: { items: null, busy: true, error: null } } });
    let slot: Slot;
    try {
      slot = { items: await this.deps.api.list(key), busy: false, error: null };
    } catch (e) {
      slot = { items: null, busy: false, error: e };
    }
    if (my === this.loads) this.put({ lists: { ...this.state.lists, [key]: slot } });
  }
  private needAll(d: Draft): void {
    for (const k of listsOf(d)) void this.need(k);
  }

  // ───────── เปิดจอ ─────────
  async load(): Promise<void> {
    const my = ++this.loads;
    this.put({ phase: "loading", loadError: null, lists: {} });
    const { ruleId, api } = this.deps;
    try {
      const [rule, columns] = await Promise.all([ruleId === null ? null : api.rule(ruleId), api.list("columns")]);
      if (my !== this.loads) return;
      if (ruleId !== null && !rule) return this.put({ phase: "gone" });
      const draft = rule ? draftOf(rule) : newDraft(columns);
      this.first = draft;
      this.put({ phase: "ready", draft, step: 1, editing: null, lists: { ...this.state.lists, columns: { items: columns, busy: false, error: null } } });
      this.needAll(draft);
    } catch (e) {
      if (my !== this.loads) return;
      if (statusOf(e) === 403 || isUnknownOp(e)) this.deps.onBlocked(e);
      this.put({ phase: "fail", loadError: e });
    }
  }

  // ───────── แก้ร่าง ─────────
  get dirty(): boolean {
    return !this.state.done && !!this.state.draft && this.state.draft !== this.first;
  }
  /** แก้แล้ว: ผลลองและข้อความเดิมไม่ใช่ของร่างนี้อีกต่อไป */
  set(fn: (d: Draft) => Draft): void {
    const { draft, busy, done } = this.state;
    if (!draft || busy || done) return;
    const next = fn(draft);
    if (next === draft) return;
    this.dryRun++;
    this.put({ draft: next, problem: null, fail: null, dry: null });
    this.needAll(next);
  }
  edit(k: number | null): void {
    if (!this.state.busy) this.put({ editing: k, problem: null });
  }

  // ───────── เดินหน้า/ถอยหลัง ─────────
  /** การกระทำที่จอแก้แสดงอยู่ (มีข้อเดียว = เปิดแก้เลย) */
  get openAct(): number | null {
    const { draft, editing } = this.state;
    if (!draft) return null;
    return draft.acts.length === 1 ? draft.acts[0]!.k : draft.acts.some((a) => a.k === editing) ? editing : null;
  }
  /** จอแก้การกระทำซ้อนอยู่บนรายการ (ปุ่มหลัก = เสร็จ · ย้อน = กลับรายการ) */
  get inAct(): boolean {
    return this.state.step === 3 && this.openAct !== null && this.state.draft!.acts.length > 1;
  }
  private flag(p: Problem): void {
    this.put({ step: p.step, problem: p, fail: null, ...(p.act === undefined ? {} : { editing: p.act }) });
  }
  next(): void {
    const { draft, step, busy, done } = this.state;
    if (!draft || busy || done) return;
    if (this.inAct) {
      const p = check(draft, 3, this.words(), this.openAct!);
      return p ? this.flag(p) : this.put({ editing: null, problem: null });
    }
    if (step === 4) return void this.save();
    const p = check(draft, step, this.words());
    if (p) return this.flag(p);
    this.put({ step: (step + 1) as Step, problem: null, fail: null, editing: null });
  }
  back(): Back {
    const { draft, step, busy, done, ask } = this.state;
    if (done) return "leave";
    if (busy) return "stay";
    if (ask) {
      this.put({ ask: false });
      return "stay";
    }
    if (!draft) return "leave";
    if (this.inAct) {
      const k = this.openAct!;
      // เพิ่มมาแล้วยังไม่ได้เลือกว่าให้ทำอะไร = ไม่เพิ่ม
      const blank = draft.acts.find((a) => a.k === k && a.type === null && !a.raw);
      if (blank) this.set((d) => ({ ...d, acts: d.acts.filter((a) => a !== blank) }));
      this.put({ editing: null, problem: null });
      return "moved";
    }
    if (step > 1) {
      this.put({ step: (step - 1) as Step, problem: null, fail: null });
      return "moved";
    }
    if (!this.dirty) return "leave";
    this.put({ ask: true });
    return "ask";
  }

  // ───────── ลองย้อนหลัง (op automation.rules.dryRun · ไม่เขียนอะไร) ─────────
  async tryRun(): Promise<void> {
    const { draft, busy, dry } = this.state;
    if (!draft || busy || this.state.done || dry?.busy || !dryLook(draft.kind)) return;
    const w = this.words();
    const p = check(draft, 1, w) ?? check(draft, 2, w) ?? check(draft, 3, w);
    if (p) return this.flag(p);
    // ชื่อไม่มีผลกับการลอง แต่คำสั่งบังคับว่าต้องมี
    const body = { ...bodyOf(draft, w), name: "ลองกฎ" };
    // แก้กฎที่ที่อยู่ถูกปิดบังโดยไม่แตะ: บันทึกได้ (ไม่ส่งช่องนั้น) แต่ลองไม่ได้ เพราะต้องส่งทั้งใบ
    if (hasMasked(body)) return this.put({ dry: { busy: false, result: null, error: w.t("rbDryMasked") } });
    const my = ++this.dryRun;
    this.put({ dry: { busy: true, result: null, error: null } });
    let done: Dry;
    try {
      done = { busy: false, result: await this.deps.api.dry(body), error: null };
    } catch (e) {
      if (my !== this.dryRun) return;
      const at = statusOf(e) === 422 ? this.place(e) : null;
      if (at) return void (this.put({ dry: null }), this.flag(at));
      done = { busy: false, result: null, error: isUnknownOp(e) ? w.t("rbDryMissing") : statusOf(e) === 403 ? w.t("cannotRules") : this.deps.errorText(e) };
    }
    if (my === this.dryRun) this.put({ dry: done });
  }

  private place(e: unknown): Problem | null {
    const x = e as { detail?: unknown; paths?: unknown };
    return placeOf(this.state.draft!, typeof x.detail === "string" ? x.detail : "", Array.isArray(x.paths) ? x.paths.map(String) : [], this.gone);
  }

  // ───────── บันทึก (op automation.rules.create / automation.rules.update) ─────────
  async save(): Promise<void> {
    const { draft, busy, done } = this.state;
    if (!draft || busy || done) return;
    const w = this.words();
    for (const s of [1, 2, 3, 4] as const) {
      const p = check(draft, s, w);
      if (p) return this.flag(p);
    }
    const name = nameOf(draft, w);
    const { ruleId, api } = this.deps;
    const body = ruleId === null ? bodyOf(draft, w) : patchOf(draft, w);
    if (!body) {
      this.put({ done: true });
      return this.deps.onSaved(name, true);
    }
    // ด่านสุดท้าย: ไม่มีทางไหนส่งค่าปิดบังไปทับของจริง แม้ด่านรายช่องข้างบนพลาด
    if (hasMasked(body)) return this.flag({ step: 3, key: "rbMaskedUrl" });
    const sig = JSON.stringify(body);
    const key = this.sent?.sig === sig ? this.sent.key : this.deps.newKey();
    this.sent = null;
    this.dryRun++;
    this.put({ busy: true, problem: null, fail: null, dry: this.state.dry?.busy ? null : this.state.dry });
    try {
      await sendKeyed(() => (ruleId === null ? api.create(body, key) : api.update(ruleId, body, key)), this.deps.sleep);
    } catch (e) {
      const lost = unanswered(e) || inProgress(e);
      if (lost && this.alive) this.sent = { sig, key };
      const blocked = statusOf(e) === 403 || isUnknownOp(e);
      if (blocked) this.deps.onBlocked(e);
      const t = this.deps.t();
      const text = isUnknownOp(e) ? t("rulesMissing") : statusOf(e) === 403 ? t("cannotRules") : statusOf(e) === 404 ? t("ruleGone") : this.deps.errorText(e);
      this.put({ busy: false, unsure: lost || this.state.unsure });
      // ผู้ใช้ไม่ได้อยู่จอนี้: จอที่อยู่ข้างหน้าเป็นคนบอก (จอนี้ยังไม่ถูกปิด = เก็บข้อความไว้ให้เห็นตอนกลับมาด้วย)
      if (!this.alive || !this.deps.front()) this.deps.onLateFail(t("rbLateFail", { name, why: text }));
      if (!this.alive) return;
      const at = statusOf(e) === 422 ? this.place(e) : null;
      if (at) this.flag(at);
      else this.put({ fail: text });
      return;
    }
    // done กันแตะซ้ำระหว่างจอเลื่อนออก (ไม่สร้างใบที่สอง) โดยไม่ล็อกปุ่มปิด/ย้อน
    this.put({ busy: false, done: true });
    this.deps.onSaved(name, false);
  }
}

// ───────── คำฝากถึงจอรายการ: "บันทึกกฎ … แล้ว" (จอตัวสร้างปิดไปแล้ว) ─────────
/** เกินนี้ = ข่าวเก่า ไม่ขึ้นแล้ว (บันทึกเสร็จตอนผู้ใช้ไปที่อื่น แล้วกลับมาเปิดรายการกฎทีหลัง) */
export const WORD_MS = 60_000;
let word: { board: string; key: KbKey; name: string; at: number } | null = null;
export const leaveWord = (board: string, key: KbKey, name: string, at = Date.now()): void => void (word = { board, key, name, at });
export function takeWord(board: string, now = Date.now()): { key: KbKey; name: string } | null {
  if (word?.board !== board) return null;
  const { key, name, at } = word;
  word = null;
  return now - at > WORD_MS ? null : { key, name };
}
