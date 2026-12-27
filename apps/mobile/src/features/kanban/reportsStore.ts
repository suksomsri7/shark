// ที่เก็บผลรายงานแบบไม่แตะ React (K7b · น4 น5) — จำผลต่อ (แท็บ × บอร์ด) · รุ่น (`gen`) เพิ่มเมื่อโหลดใหม่ · ผลรุ่นเก่าที่มาช้าไม่ทับผลรุ่นใหม่
//   ข้อสอบ: apps/mobile/qc/kanban-k7b-logic.mjs · ต่อเข้ากับจอที่ useReports.ts
import type { ReportTab } from "./reports";

/** `gen` = รุ่นของการโหลดที่ได้ผลนี้ (ต่ำกว่ารุ่นปัจจุบัน = ผลเก่า โหลดใหม่เงียบ ๆ ได้) */
export type Slot = { data: unknown | null; error: unknown | null; gen: number };
export const slotKey = (tab: ReportTab, board: string | null) => `${tab}|${board ?? ""}`;

export type ReportsDeps = {
  /** ถามเซิร์ฟเวอร์ (คืนผล หรือโยนข้อผิดพลาด) */
  load: (tab: ReportTab, board: string | null) => Promise<unknown>;
  /** ข้อผิดพลาดที่เป็นการปิดทางเข้า (403/ไม่มีคำสั่ง) = true → store ไม่เก็บเป็นผลล้ม */
  blocked: (e: unknown) => boolean;
  /** ข้อความบนแถบ (ล้มตอนมีตัวเลขเดิม) */
  say: (e: unknown) => void;
  onChange: () => void;
};

export class ReportsStore {
  slots: Record<string, Slot> = {};
  gen = 0;
  private asked = new Set<string>();
  private focused = false;
  private dirty = false;
  private live = true;
  constructor(private d: ReportsDeps) {}

  start(): void {
    this.live = true;
  }
  dispose(): void {
    this.live = false;
  }
  slotOf(tab: ReportTab, board: string | null): Slot | null {
    return this.slots[slotKey(tab, board)] ?? null;
  }
  /** ไม่มีผล หรือผลเป็นรุ่นเก่า = ถาม (ผลเก่ายังอยู่ให้เห็นจนผลใหม่มา) · ถามซ้ำรุ่นเดียวกันไม่ยิง */
  async ask(tab: ReportTab, board: string | null): Promise<void> {
    const have = this.slotOf(tab, board);
    if (have && have.gen === this.gen) return;
    const k = slotKey(tab, board);
    const g = this.gen;
    const mark = `${k}#${g}`;
    if (this.asked.has(mark)) return;
    this.asked.add(mark);
    try {
      const data = await this.d.load(tab, board);
      this.put(k, g, { data, error: null, gen: g });
    } catch (e) {
      if (!this.live || this.d.blocked(e)) return;
      const cur = this.slots[k];
      // ตัวเลขเดิมยังอยู่ = เก็บไว้ บอกที่แถบ · ไม่มีของเดิม = จอผิดพลาดพร้อมลองใหม่
      if (cur?.data && cur.gen <= g) {
        this.d.say(e);
        this.put(k, g, { ...cur, gen: g });
      } else this.put(k, g, { data: null, error: e, gen: g });
    }
  }
  /** เขียนผลของรุ่น g — ถ้ามีผลรุ่นใหม่กว่าอยู่แล้ว (คำขอเก่ามาช้า) ทิ้ง */
  private put(k: string, g: number, slot: Slot): void {
    if (!this.live) return;
    const cur = this.slots[k];
    if (cur && cur.gen > g) return;
    this.slots = { ...this.slots, [k]: slot };
    this.d.onChange();
  }
  /** โหลดใหม่ทุกแท็บ (ดึงลง · กลับจากการ์ด) — ผลเดิมอยู่บนจอจนผลใหม่มา */
  bump(): void {
    this.gen += 1;
    this.d.onChange();
  }
  /** ลองใหม่เฉพาะแท็บนี้ */
  retry(tab: ReportTab, board: string | null): void {
    const k = slotKey(tab, board);
    this.asked.clear();
    const { [k]: _gone, ...rest } = this.slots;
    this.slots = rest;
    this.d.onChange();
  }
  /** การ์ดบันทึกที่เซิร์ฟเวอร์แล้ว (เสร็จ/เลื่อนกำหนด/มอบหมาย): จออยู่ข้างหน้า = โหลดใหม่ทันที · ไม่ใช่ = จำไว้โหลดตอนได้โฟกัสกลับ */
  changed(): void {
    if (this.focused) this.bump();
    else this.dirty = true;
  }
  setFocused(on: boolean): void {
    this.focused = on;
    if (on && this.dirty) {
      this.dirty = false;
      this.bump();
    }
  }
}
