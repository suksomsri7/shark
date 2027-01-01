// ตัวคุมการบันทึกความยินยอมของลูกค้าหนึ่งคน — ล้วน ไม่แตะ React · 🔴 เป้าหมายเดียว: ค่าที่บันทึกต้องไม่ตรงข้ามกับปุ่มที่ผู้ใช้กดล่าสุด
//   • ทีละคำขอ · แตะรัวปุ่มอื่นระหว่างส่ง (ก่อนปุ่มจาง) = จำปุ่มล่าสุดไว้ส่งต่อ ไม่ทิ้งเงียบ ๆ
//   • ปุ่มที่เลือกอยู่ = ไม่ส่ง (ทุกครั้งที่ส่งคือหลักฐานหนึ่งแถว) ยกเว้นแถวที่คำขอก่อนหน้าไม่รู้ผล — ค่าบนจออาจยังไม่จริง
//   • ไม่รู้ผล = โหลดค่าจริง · ตรงกับที่กด = จบเอง ข้อความหาย · ไม่ตรง = บอกว่ายังไม่เป็นค่าที่กด
//   • หนึ่งลูกค้าหนึ่งตัวทั้งแอป (จอเต็ม/แผง/ปิดแผ่นแล้วเปิดใหม่ เห็นสถานะเดียวกัน) · เก็บแค่รหัสลูกค้ากับค่าที่กด ไม่มีข้อมูลลูกค้า
import type { Why } from "./api";
import { valueOf, type ConsentRow } from "./consent";
import type { ContactFull } from "./wire";

/** แถวที่ยังไม่รู้ผล · `checked` = โหลดค่าจริงมาแล้วแต่ยังไม่ตรงกับที่กด */
export type Unsure = { row: ConsentRow; yes: boolean; checked: boolean };
export type DeskView = { busy: ConsentRow | null; error: string | null; unsure: Unsure[] };
export type Press = {
  row: ConsentRow;
  yes: boolean;
  /** ค่าของแถวนี้บนจอตอนกด */
  shown: boolean | null;
  send(): Promise<Why | null>;
  /** รู้ผลแล้ว · `late` = ไม่มีแผ่นนี้เปิดอยู่ ต้องบอกที่จอที่เห็น */
  done(why: Why | null, late: boolean): void;
  /** จอที่เป็นคนส่ง (จออื่นของลูกค้าคนเดียวกันต้องโหลดค่าใหม่) */
  from: unknown;
};
/** `recheck` = จอไหนต้องถามค่าจริงใหม่: null = ไม่มี · "all" = ทุกจอ · { not } = ทุกจอยกเว้นจอที่ส่ง */
export type DeskNews = { recheck: null | "all" | { not: unknown } };

export class ConsentDesk {
  private busy: ConsentRow | null = null;
  private error: string | null = null;
  private readonly unsure = new Map<ConsentRow, Unsure>();
  private readonly queue = new Map<ConsentRow, Press>();
  private sending: Press | null = null;
  private readonly ears = new Set<(n: DeskNews) => void>();
  private open = 0;

  view(): DeskView {
    return { busy: this.busy, error: this.error, unsure: [...this.unsure.values()] };
  }
  on(fn: (n: DeskNews) => void): () => void {
    this.ears.add(fn);
    return () => void this.ears.delete(fn);
  }
  /** แผ่นความยินยอมเปิดอยู่ · คืนตัวปิด */
  sheet(): () => void {
    this.open++;
    let off = false;
    return () => {
      if (off) return;
      off = true;
      this.open--;
      if (!this.open) this.error = null; // เปิดแผ่นใหม่ = ไม่เห็นข้อความของครั้งก่อน (แถวที่ไม่รู้ผลยังอยู่)
    };
  }
  private tell(recheck: DeskNews["recheck"]): void {
    for (const f of [...this.ears]) f({ recheck });
  }

  press(p: Press): void {
    if (this.sending) {
      if (this.sending.row === p.row && this.sending.yes === p.yes) this.queue.delete(p.row); // กดซ้ำค่าที่กำลังส่ง · หรือเปลี่ยนใจกลับมาค่านั้น
      else if (this.sending.row === p.row || p.yes !== p.shown || this.unsure.has(p.row)) this.queue.set(p.row, p);
      else this.queue.delete(p.row);
      return;
    }
    if (p.yes === p.shown && !this.unsure.has(p.row)) return;
    void this.run(p);
  }

  private async run(p: Press): Promise<void> {
    this.sending = p;
    this.busy = p.row;
    this.error = null;
    this.tell(null);
    const why = await p.send().catch((): Why => ({ text: "", unsure: true }));
    const doubt = !!why?.unsure || this.unsure.size > 0; // มีแถวที่เคยไม่รู้ผล = ต้องดูค่าจริงทุกจอ รวมจอที่ส่ง
    if (why === null) this.unsure.delete(p.row);
    else if (why.unsure) this.unsure.set(p.row, { row: p.row, yes: p.yes, checked: false });
    else {
      this.error = why.text;
      if (why.clash) this.unsure.delete(p.row); // อ่านค่าปัจจุบันมาแล้ว รู้ผลแน่ (expected.ts)
      this.queue.clear(); // ถูกปฏิเสธชัดเจน: ให้คนเห็นเหตุผลก่อน
    }
    const [next] = this.queue.values();
    if (next) this.queue.delete(next.row);
    this.sending = null;
    this.busy = next ? next.row : null;
    p.done(why, !this.open);
    this.tell(doubt ? "all" : { not: p.from });
    if (next) void this.run(next);
  }

  /** ค่าจริงจากเซิร์ฟเวอร์ (คำขอโหลดที่ส่งหลังคำสั่งเขียนจบแล้วเท่านั้น) · คืนแถวที่รู้ค่าจริงแล้ว */
  loaded(p: Pick<ContactFull, "optOut" | "trackingOptOut" | "channels" | "marketing">): ConsentRow[] {
    if (this.busy || !this.unsure.size) return [];
    const rows = [...this.unsure.keys()];
    for (const x of [...this.unsure.values()]) {
      if (valueOf(p, x.row) === x.yes) this.unsure.delete(x.row);
      else this.unsure.set(x.row, { ...x, checked: true });
    }
    this.tell(null);
    return rows;
  }
}

const desks = new Map<string, ConsentDesk>();
/** `who` = คน+ร้าน */
export function deskOf(who: string, contactId: string): ConsentDesk {
  const k = `${who}/${contactId}`;
  let d = desks.get(k);
  if (!d) desks.set(k, (d = new ConsentDesk()));
  return d;
}
