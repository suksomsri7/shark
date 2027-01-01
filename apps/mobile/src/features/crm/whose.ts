// "ของฉัน / ทั้งทีม" ของจอดีล — ตัดสินว่าจะอ่านบอร์ดของใคร และมีดีลของคนอื่นให้ดูไหม (จากคำตอบของ deals.board เท่านั้น ไม่เดาจากบทบาท · ธง `seesOthers` มา = ใช้ธง ไม่ถามเพิ่ม · ไม่มา = ถามทั้งทีมเทียบเอง) — ล้วน ไม่แตะ React
import type { Board, Loaded } from "./dealsStore";
import { totalOf } from "./model";
import type { Memo } from "./remember";

export type Whose = "mine" | "team";
export type WhoseDeps = {
  /** รหัสของตัวเอง · null = ไม่อยู่ในรายชื่อผู้ดูแล */
  me(): Promise<string | null>;
  /** ไม่ส่ง owner = ทุกดีลที่คนนี้เห็น */
  board(owner?: string): Promise<Board>;
  /** รู้ทีหลังว่ามีดีลของคนอื่น */
  onTeam(): void;
  /** ที่ผู้ใช้เลือกเองไว้ในรอบใช้งานนี้ (สลับแท็บ = จอถูกถอด) */
  saved?(): Memo<Whose>;
};

export class WhoseReader {
  private me: string | null | undefined;
  /** ที่ผู้ใช้ขอ */
  private view: Whose = "mine";
  /** ที่อยู่บนจอ */
  private seen: Whose | null = null;
  private team = false;
  /** ผู้ใช้เลือกเองในรอบใช้งานนี้ ⇒ ไม่เปิด "ทั้งทีม" ให้อัตโนมัติอีก */
  private chosen = false;
  constructor(private readonly deps: WhoseDeps) {}

  /** ลองระบบใหม่ ⇒ รหัสของตัวเองต้องถามใหม่ */
  reset(): void {
    this.me = undefined;
  }
  /** คืน false = ขอแบบนี้อยู่แล้ว */
  pick(w: Whose): boolean {
    this.chosen = true;
    if (w === this.view) {
      this.deps.saved?.().set(w);
      return false;
    }
    this.view = w;
    return true;
  }
  shown(w: Whose): void {
    this.seen = w;
    this.view = w;
    if (this.chosen) this.deps.saved?.().set(w);
  }

  /** ผู้ดูแลของชุดที่อยู่บนจอ (โหลดต่อท้ายขั้นต้องใช้ตัวกรองเดียวกัน) · undefined = ทั้งทีม */
  shownOwner(): string | undefined {
    return this.seen === "mine" ? (this.me ?? undefined) : undefined;
  }

  async read(): Promise<Loaded> {
    const saved = this.seen === null && !this.chosen ? this.deps.saved?.().get() : null;
    if (saved) {
      this.chosen = true;
      this.view = saved;
    }
    const view = this.view;
    try {
      this.me ??= await this.deps.me();
      if (!this.me) return { ...(await this.deps.board()), whose: "team", canTeam: false }; // ไม่มี "ของฉัน"
      if (view === "team") {
        const all = await this.deps.board();
        return { ...all, whose: view, canTeam: true, ...(all.can?.seesOthers !== undefined && totalOf(all.cols) === 0 ? { none: true as const } : {}) };
      }
      const mine = await this.deps.board(this.me);
      const sees = mine.can?.seesOthers;
      if (sees !== undefined) {
        // ของตัวเองไม่มีและยังไม่ได้เลือกเอง: ขอชุดของทีมมาแสดง (มติเจ้าของ) — คำขอเดียวกับที่ต้องใช้อยู่แล้ว ไม่ใช่การถามเผื่อ
        if (!sees || this.chosen || totalOf(mine.cols) > 0) return { ...mine, whose: view, canTeam: sees };
        const all = await this.deps.board();
        return totalOf(all.cols) > 0 ? { ...all, whose: "team", canTeam: true } : { ...mine, whose: view, canTeam: true, none: true };
      }
      // 🔴 ของตัวเองเป็นศูนย์: ห้ามบอกว่า "ยังไม่มีดีล" ก่อนรู้ว่าทั้งทีมก็ไม่มี — ถามไม่ได้ = โหลดไม่สำเร็จทั้งครั้ง (มีปุ่มลองใหม่)
      //   ทีมมีดีลแต่ของตัวเองไม่มี และผู้ใช้ยังไม่ได้เลือกเอง = เปิดเป็น "ทั้งทีม" ให้เลย (มติเจ้าของ 26 ธ.ค.)
      if (totalOf(mine.cols) === 0) {
        const all = await this.deps.board();
        const more = totalOf(all.cols) > 0;
        if (more) this.team = true;
        if (more && !this.chosen) return { ...all, whose: "team", canTeam: true };
        return { ...mine, whose: view, canTeam: this.team };
      }
      if (!this.team) {
        this.deps.board().then(
          (all) => {
            if (totalOf(all.cols) <= totalOf(mine.cols)) return;
            this.team = true;
            this.deps.onTeam();
          },
          () => {}, // ตัวเลือก "ทั้งทีม" แค่ยังไม่ขึ้น · โหลดครั้งหน้าถามใหม่
        );
      }
      return { ...mine, whose: view, canTeam: this.team };
    } catch (e) {
      if (this.view === view && this.seen) this.view = this.seen; // เปลี่ยนไม่สำเร็จ ⇒ โหลดครั้งต่อไปยังเป็นชุดที่อยู่บนจอ
      throw e;
    }
  }
}
