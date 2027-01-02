// คำสั่งย้ายขั้น (op deals.move) ที่จอดีลและจอดีลรายตัวใช้ร่วมกัน — ล้วน ไม่แตะ React/เครือข่าย
//   ขั้นเปิด → ขั้นเปิด : ขึ้นจอทันที (`ops`) ส่งตามคิว · ถูกปฏิเสธ = เอาออกจาก ops จอกลับเอง · มีย้อนกลับ
//   → ชนะ / แพ้        : ถามก่อนเสมอ (`ask`) แล้วรอคำตอบในแผ่น · ไม่มีย้อนกลับ (เปิดดีลใหม่เป็นงานของผู้จัดการ — C4)
//   409 stage_requirements : ถามข้อมูลที่ขาด แล้วส่งใหม่
//   ออกจาก ชนะ/แพ้     : ไม่ส่งเลยใน C3
import type { Stage } from "./model";
import { codeOf, sendKeyed, unanswered } from "./net";

export type DealRef = { id: string; title: string };
export type Extra = { lostReasonId?: string; lostNote?: string; requireFieldsValues?: Record<string, unknown> };
export type MoveBody = Extra & { stageId: string };
export type MoveOp = { deal: DealRef; from: Stage; to: Stage; /** คำสั่งย้อนกลับ */ back?: true };
export type Ask = MoveOp & {
  id: number;
  /** null = ยืนยันปิดดีล · มีรายการ = ช่องที่ขั้นปลายทางยังขาด */
  need: string[] | null;
  extra: Extra;
};
export type MoveNotice =
  | { kind: "moved"; to: string; undo: MoveOp }
  | { kind: "closed"; to: string }
  | { kind: "undone" }
  | { kind: "undoGone" }
  | { kind: "denied" }
  | { kind: "failed"; error: unknown; /** ล้มที่คำสั่งเขียน (ไม่มี = โหลดข้อมูลล้ม) */ wrote?: true };
/** ย้ายไม่สำเร็จหลังผู้ใช้ออกจากจอนั้นไปแล้ว · others = ดีลอื่นที่ไม่ได้ย้ายตามกัน · error null = ไม่ได้ส่ง */
export type LateMove = { title: string; to: string; others: number; error: unknown };

export type MoveDeps = {
  send(dealId: string, body: MoveBody, key: string): Promise<unknown>;
  newKey(): string;
  sleep(ms: number): Promise<void>;
  missingOf(e: unknown): string[];
  /** ops เปลี่ยน ⇒ คิดจอใหม่ */
  changed(): void;
  /** เซิร์ฟเวอร์รับแล้ว ⇒ ขยับข้อมูลที่ยืนยันแล้ว */
  confirmed(op: MoveOp): void;
  notice(n: MoveNotice): void;
  ask(a: Ask): void;
  /** ผู้ใช้ไม่ได้อยู่ที่จอนี้แล้ว ⇒ ข้อความ/แผ่นของจอนี้ไม่มีใครเห็น */
  gone(): boolean;
  late(m: LateMove): void;
  denied(): void;
  begin(): void;
  end(): void;
  /** ขั้นปัจจุบันของดีลตามที่เห็นบนจอ */
  stageOf(dealId: string): string | null;
};

class Dropped extends Error {}

export class Moves {
  ops: MoveOp[] = [];
  /** ขาดสิทธิ์ย้ายขั้น (403 scope_missing) — ปิดจนออกจากจอ */
  off = false;
  private gen = 0;
  private asks = 0;
  private used: MoveOp | null = null;
  private lost: { ids: Set<string>; last: Omit<LateMove, "others"> } | null = null;
  private queue: Promise<void> = Promise.resolve();

  constructor(private readonly deps: MoveDeps) {}

  private askFor(op: MoveOp, need: string[] | null, extra: Extra): void {
    this.deps.ask({ ...op, id: ++this.asks, need, extra });
  }
  private deny(): void {
    const first = !this.off;
    this.off = true;
    this.gen++;
    this.deps.denied();
    if (first && !this.deps.gone()) this.deps.notice({ kind: "denied" });
  }
  /** แถบข้อความมีแถบเดียว ⇒ ใบที่ล้มตามกันรวมเป็นข้อความเดียว */
  private late(op: MoveOp, error: unknown): void {
    const ids = this.lost?.ids ?? new Set<string>();
    ids.add(op.deal.id);
    const last = this.lost && error === null ? this.lost.last : { title: op.deal.title, to: op.to.name, error };
    this.lost = { ids, last };
    this.deps.late({ ...last, others: ids.size - 1 });
  }

  move(asked: MoveOp, isUndo = false): void {
    const op: MoveOp = isUndo ? { ...asked, back: true } : asked;
    const { deal, from, to } = op;
    if (this.off || from.id === to.id || from.kind !== "OPEN") return;
    if (to.kind !== "OPEN") return this.askFor(op, null, {});
    const key = this.deps.newKey();
    const gen = this.gen;
    this.ops = [...this.ops, op];
    this.deps.changed();
    this.deps.notice(isUndo ? { kind: "undone" } : { kind: "moved", to: to.name, undo: { deal, from: to, to: from } });
    this.deps.begin();
    this.queue = this.queue.then(async () => {
      const drop = () => {
        this.ops = this.ops.filter((x) => x !== op);
      };
      try {
        // ตัวหน้าไม่ได้คำตอบ = เซิร์ฟเวอร์อาจรับไปแล้ว ⇒ "ย้อนกลับ" ต้องส่งเสมอ (ยังอยู่ขั้นเดิม = เซิร์ฟเวอร์ไม่ทำอะไร)
        if (this.off || (gen !== this.gen && !isUndo)) throw new Dropped();
        await sendKeyed(() => this.deps.send(deal.id, { stageId: to.id }, key), this.deps.sleep);
        drop();
        this.deps.confirmed(op);
      } catch (e) {
        drop();
        const gone = this.deps.gone();
        if (e instanceof Dropped) {
          if (gone && !isUndo) this.late(op, null);
          return;
        }
        const need = codeOf(e) === "stage_requirements" ? this.deps.missingOf(e) : [];
        const denied = codeOf(e) === "scope_missing";
        const silent = unanswered(e);
        if (denied) this.deny();
        else if (silent) this.gen++; // เน็ตตาย: ที่ค้างคิวไม่ต้องรอหมดเวลาทีละใบ
        // ผู้ใช้สั่งดีลใบนี้ต่อแล้วและคำสั่งนั้นจะถูกส่งแน่ (เช่นกดย้อนกลับ) ⇒ ผลของตัวนี้ไม่มีความหมายแล้ว
        const next = this.ops.filter((x) => x.deal.id === deal.id).pop();
        if (next && !denied && (!silent || next.back)) return;
        if (gone) this.late(op, e);
        else if (need.length) this.askFor(op, need, {});
        else if (!denied) this.deps.notice({ kind: "failed", error: e, wrote: true }); // รวม 409 ที่แยกรายชื่อช่องไม่ได้: ข้อความของเซิร์ฟเวอร์บอกชื่อช่องอยู่แล้ว
      } finally {
        if (!this.ops.length) this.lost = null; // คิวหมด = เหตุการณ์จบ
        this.deps.changed();
        this.deps.end();
      }
    });
  }

  undo(op: MoveOp): void {
    if (this.used === op) return; // กดซ้ำก่อนจอวาดใหม่
    this.used = op;
    if (this.deps.stageOf(op.deal.id) === op.from.id) this.move(op, true);
    else this.deps.notice({ kind: "undoGone" });
  }

  /** ปุ่มยืนยันในแผ่น: รอผลจริงก่อนปิดแผ่น · "need" = เปิดแผ่นข้อมูลที่ขาดแทนแล้ว · ล้ม = โยนให้แผ่นแสดง */
  confirm(ask: Ask, extra: Extra, key: string): Promise<"done" | "need"> {
    const { deal, from, to } = ask;
    const all: Extra = { ...ask.extra, ...extra };
    this.deps.begin();
    const run = this.queue.then(async (): Promise<"done" | "need"> => {
      try {
        await sendKeyed(() => this.deps.send(deal.id, { stageId: to.id, ...all }, key), this.deps.sleep);
        this.deps.confirmed({ deal, from, to });
        this.deps.notice(to.kind === "OPEN" ? { kind: "moved", to: to.name, undo: { deal, from: to, to: from } } : { kind: "closed", to: to.name });
        return "done";
      } catch (e) {
        const need = codeOf(e) === "stage_requirements" ? this.deps.missingOf(e) : [];
        if (codeOf(e) === "scope_missing") this.deny();
        if (this.deps.gone()) this.late({ deal, from, to }, e); // แผ่นถูกถอดไปแล้ว
        else if (need.length) {
          this.askFor({ deal, from, to }, need, all);
          return "need";
        }
        throw e;
      } finally {
        if (!this.ops.length) this.lost = null; // คิวหมด = เหตุการณ์จบ
        this.deps.changed();
        this.deps.end();
      }
    });
    this.queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }
}
