// ตัวเก็บสถานะของกฎอัตโนมัติ (K7b · N23) — รายการกฎ · สวิตช์ · ลบ · ประวัติการทำงาน · ไม่แตะ React/เครือข่าย (ข้อสอบ: apps/mobile/qc/kanban-k7b-logic.mjs)
//   จอ = base (ที่เซิร์ฟเวอร์ยืนยัน) + want (สวิตช์ที่ยังไม่รู้ผล) ⇒ ล้มก็แค่เอาออกจาก want · ส่งทีละคำสั่งตามลำดับ · ตั้งใจล่าสุดของกฎแต่ละใบชนะ
//   🔴 ไม่เก็บ conditions/actions ของกฎเลย (มีที่อยู่เว็บฮุค) · ประโยคที่เซิร์ฟเวอร์ส่งแสดงตามนั้น ไม่เก็บลงที่ไหน ไม่ลงบันทึก
import { addDays, dayOfMs, hhmm, shortDate, type CalLang } from "@/src/lib/cal-date";
import { inProgress, isUnknownOp, RESYNC_MS, sendKeyed, statusOf, unanswered } from "./net";
import { kbTranslate } from "./strings";

export type RuleKind = "RULE" | "CARD_BUTTON" | "BOARD_BUTTON" | "SCHEDULED" | "DUE_DATE";
/** `runs` = ทำงานเดือนนี้กี่ครั้ง (null = เซิร์ฟเวอร์ไม่บอก) · `sentence` = ประโยคภาษาคนจากเซิร์ฟเวอร์ (null = ไม่มี) */
export type Rule = { id: string; name: string; kind: RuleKind; enabled: boolean; runs: number | null; sentence: string | null };
export type RulesApi = {
  list(): Promise<Rule[]>;
  toggle(id: string, enabled: boolean, key: string): Promise<unknown>;
  drop(id: string, key: string): Promise<unknown>;
};
export type RulesNotice = { kind: "denied" } | { kind: "gone"; rule: string } | { kind: "failed"; error: unknown; rule: string | null };
export type RulesDeps = {
  api: RulesApi;
  newKey(): string;
  sleep(ms: number): Promise<void>;
  onData(d: Rule[]): void;
  onNotice(n: RulesNotice): void;
  /** null = โหลดสำเร็จ */
  onLoadError(e: unknown | null): void;
  /** ถูกปฏิเสธ/ไม่มีคำสั่ง ขณะทำงาน — ผู้เรียกปิดทางเข้า */
  onBlocked(e: unknown): void;
  onWritten(): void;
};

class Dropped extends Error {}
const blocked = (e: unknown) => statusOf(e) === 403 || isUnknownOp(e);

export class RulesStore {
  data: Rule[] | null = null;
  private base: Rule[] | null = null;
  private want = new Map<string, boolean>();
  private alive = true;
  private denied = false;
  private seq = 0;
  private writes = 0;
  private pending = 0;
  private stale = false;
  private queue: Promise<void> = Promise.resolve();
  private keys = new Map<string, { sig: string; key: string }>();

  constructor(private readonly deps: RulesDeps) {}
  setAlive(on: boolean): void {
    this.alive = on;
  }
  /** สวิตช์และลบใช้ได้ไหม (ถูกปฏิเสธครั้งหนึ่งแล้ว = ปิดทั้งจอ) */
  get can(): boolean {
    return !this.denied;
  }
  private emit(): void {
    if (!this.base) return;
    this.data = this.base.map((r) => (this.want.has(r.id) ? { ...r, enabled: this.want.get(r.id)! } : r));
    if (this.alive) this.deps.onData(this.data);
  }

  /** `quiet` = โหลดเบื้องหลัง (ล้มแล้วไม่ขึ้นแถบ) */
  async load(quiet = false, attempt = 0): Promise<void> {
    const my = ++this.seq;
    const at = this.writes;
    let r: Rule[];
    try {
      r = await this.deps.api.list();
    } catch (e) {
      if (!this.alive || my !== this.seq) return;
      if (blocked(e)) {
        this.denied = true;
        this.base = null;
        this.data = null;
        this.deps.onLoadError(e);
        this.deps.onBlocked(e);
      } else if (!this.base) this.deps.onLoadError(e);
      else {
        if (!quiet) this.deps.onNotice({ kind: "failed", error: e, rule: null });
        if (quiet && attempt < RESYNC_MS.length) void this.deps.sleep(RESYNC_MS[attempt]!).then(() => (this.alive && my === this.seq ? this.load(true, attempt + 1) : undefined));
      }
      return;
    }
    if (!this.alive || my !== this.seq) return;
    if (this.pending) {
      this.stale = true;
      return;
    }
    if (at !== this.writes) return this.load(quiet);
    this.base = r; // ถูกปฏิเสธแล้ว = ปิดไว้จนออกจากจอ (อ่านได้ไม่ได้แปลว่าเขียนได้)
    this.keys.clear();
    this.deps.onLoadError(null);
    this.emit();
  }

  /** จอปิดไปแล้วก็ยังบอก (ผู้เรียกส่งต่อให้จอถัดไป) */
  private say(n: RulesNotice): void {
    this.deps.onNotice(n);
  }
  private deny(e: unknown): void {
    this.denied = true;
    this.deps.onBlocked(e);
    this.say({ kind: "denied" });
  }
  private after(): void {
    if (!this.pending && this.stale && this.alive) {
      this.stale = false;
      void this.load(true);
    }
  }

  /** op automation.rules.toggle — ขึ้นจอทันที ล้ม = กลับ + บอกเหตุ */
  toggle(id: string): void {
    const shown = this.data?.find((r) => r.id === id);
    if (!shown || !this.base || this.denied) return;
    this.want.set(id, !shown.enabled);
    this.writes++;
    this.emit();
    this.queue = this.queue.then(() => this.flush(id));
  }
  private async flush(id: string): Promise<void> {
    const want = this.want.get(id);
    const row = this.base?.find((r) => r.id === id);
    if (want === undefined || !row) {
      this.want.delete(id);
      return this.emit();
    }
    if (row.enabled === want) {
      this.want.delete(id);
      return this.emit();
    }
    const sig = String(want);
    const old = this.keys.get(id);
    const key = old?.sig === sig ? old.key : this.deps.newKey();
    this.keys.delete(id);
    this.pending++;
    try {
      if (this.denied) throw new Dropped();
      await sendKeyed(() => this.deps.api.toggle(id, want, key), this.deps.sleep);
      this.base = this.base!.map((r) => (r.id === id ? { ...r, enabled: want } : r));
      if (this.want.get(id) === want) this.want.delete(id);
      this.deps.onWritten();
    } catch (e) {
      this.stale = true;
      if (this.want.get(id) === want) this.want.delete(id);
      if (e instanceof Dropped) return;
      if (unanswered(e) || inProgress(e)) this.keys.set(id, { sig, key });
      if (blocked(e)) this.deny(e);
      else if (statusOf(e) === 404) this.say({ kind: "gone", rule: row.name });
      else this.say({ kind: "failed", error: e, rule: row.name });
    } finally {
      this.pending--;
      this.writes++;
      this.emit();
      this.after();
    }
  }

  /** op automation.rules.delete — ผู้เรียกถามยืนยันแล้ว · รอผลจริง (ย้อนไม่ได้) · คืน null = สำเร็จ ไม่งั้นคืนข้อผิดพลาด (ให้แผ่นแสดง) */
  drop(id: string): Promise<unknown | null> {
    const run = this.queue.then(async (): Promise<unknown | null> => {
      if (this.denied) return Object.assign(new Error("denied"), { status: 403, code: "forbidden" });
      const sig = "drop";
      const old = this.keys.get(id);
      const key = old?.sig === sig ? old.key : this.deps.newKey();
      this.keys.delete(id);
      this.pending++;
      try {
        await sendKeyed(() => this.deps.api.drop(id, key), this.deps.sleep);
        this.base = this.base?.filter((r) => r.id !== id) ?? null;
        this.want.delete(id);
        this.deps.onWritten();
        return null;
      } catch (e) {
        if (statusOf(e) === 404 && !isUnknownOp(e)) {
          this.base = this.base?.filter((r) => r.id !== id) ?? null; // ถูกลบไปแล้ว = ได้ผลเท่ากัน
          this.want.delete(id);
          return null;
        }
        if (unanswered(e) || inProgress(e)) this.keys.set(id, { sig, key });
        if (blocked(e)) this.deny(e);
        return e;
      } finally {
        this.pending--;
        this.writes++;
        this.emit();
        this.after();
      }
    });
    this.queue = run.then(() => undefined);
    return run;
  }
}

// ───────── ประวัติการทำงาน ─────────
/** `rule` = ชื่อกฎ (null = กฎที่ถูกลบไปแล้ว) · ข้อความล้มเป็นขั้น + เหตุที่ปลอดภัยจะแสดง (ไม่มี URL/ข้อความระบบ) */
export type Run = { id: string; rule: string | null; ok: boolean; at: string; card: string | null; fail: { step: number; what: string } | null; why: string | null };
export type Usage = { used: number; limit: number };
export type RunsPage = { items: Run[]; nextCursor: string | null; usage: Usage | null };
export type RunsApi = { page(cursor: string | null): Promise<RunsPage> };
export type RunsState = { items: Run[] | null; usage: Usage | null; more: boolean; busy: boolean; error: unknown | null };

export class RunsStore {
  state: RunsState = { items: null, usage: null, more: false, busy: false, error: null };
  private cursor: string | null = null;
  private seq = 0;
  private alive = true;
  constructor(private readonly deps: { api: RunsApi; onState(s: RunsState): void }) {}
  setAlive(on: boolean): void {
    this.alive = on;
  }
  private put(p: Partial<RunsState>): void {
    this.state = { ...this.state, ...p };
    if (this.alive) this.deps.onState(this.state);
  }
  /** หน้าแรก (เริ่มใหม่) */
  async load(): Promise<void> {
    const my = ++this.seq;
    this.cursor = null;
    this.put({ items: null, busy: true, error: null, more: false });
    await this.fetch(my, true);
  }
  /** หน้าถัดไป · กำลังโหลดอยู่ หรือหมดแล้ว = ไม่ทำอะไร · ล้ม = รายการเดิมอยู่ มีข้อผิดพลาด · `retry` (แตะปุ่มลองใหม่) เท่านั้นที่ยิงซ้ำ ไม่ใช่การเลื่อน */
  async next(retry = false): Promise<void> {
    if (this.state.busy || !this.state.items || !this.state.more || (this.state.error !== null && !retry)) return;
    const my = ++this.seq;
    this.put({ busy: true, error: null });
    await this.fetch(my, false);
  }
  private async fetch(my: number, first: boolean): Promise<void> {
    try {
      const p = await this.deps.api.page(this.cursor);
      if (my !== this.seq) return;
      const seen = new Set(first ? [] : (this.state.items ?? []).map((x) => x.id));
      this.cursor = p.nextCursor;
      this.put({ items: [...(first ? [] : (this.state.items ?? [])), ...p.items.filter((x) => !seen.has(x.id))], usage: p.usage ?? this.state.usage, more: !!p.nextCursor, busy: false, error: null });
    } catch (e) {
      if (my !== this.seq) return;
      this.put({ busy: false, error: e });
    }
  }
}

/** เวลาของแถวประวัติ: "วันนี้ 14:20" · "เมื่อวาน 09:05" · "21 ธ.ค. 08:00" */
export function whenText(iso: string, now: number, lang: CalLang): string {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return "";
  const day = dayOfMs(at);
  const today = dayOfMs(now);
  const time = hhmm(iso);
  if (day === today) return `${kbTranslate(lang, "today")} ${time}`;
  if (day === addDays(today, -1)) return `${kbTranslate(lang, "yesterday")} ${time}`;
  const full = shortDate(day, lang);
  return `${full.slice(full.indexOf(" ") + 1)} ${time}`;
}
