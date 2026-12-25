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
export type MoveOp = { deal: DealRef; from: Stage; to: Stage };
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
  | { kind: "failed"; error: unknown };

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
    if (first) this.deps.notice({ kind: "denied" });
  }

  move(op: MoveOp, isUndo = false): void {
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
        if (gen !== this.gen) throw new Dropped();
        await sendKeyed(() => this.deps.send(deal.id, { stageId: to.id }, key), this.deps.sleep);
        drop();
        this.deps.confirmed(op);
      } catch (e) {
        drop();
        if (codeOf(e) === "stage_requirements") this.askFor(op, this.deps.missingOf(e), {});
        else if (codeOf(e) === "scope_missing") this.deny();
        else if (!(e instanceof Dropped)) {
          if (unanswered(e)) this.gen++; // เน็ตตาย: ที่ค้างคิวไม่ต้องรอหมดเวลาทีละใบ
          this.deps.notice({ kind: "failed", error: e });
        }
      } finally {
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
        if (codeOf(e) === "stage_requirements") {
          this.askFor({ deal, from, to }, this.deps.missingOf(e), all);
          return "need";
        }
        if (codeOf(e) === "scope_missing") this.deny();
        throw e;
      } finally {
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
