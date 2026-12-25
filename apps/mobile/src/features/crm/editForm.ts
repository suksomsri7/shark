// แผ่น "แก้ไข" ของลูกค้า/บริษัท: ส่งเฉพาะช่องที่แก้ — ล้วน ไม่แตะ React
//   🔴 ช่องที่เคยส่งแล้วไม่รู้ผล ต้องส่งเสมอในครั้งถัดไป แม้พิมพ์กลับเป็นค่าตอนเปิดแผ่น (ก → ข คำตอบหาย → พิมพ์ ก กลับ: ค่าจริงอาจเป็น ข)
//   เก็บแค่ชื่อช่อง ไม่มีค่าที่พิมพ์
import type { Why } from "./api";

export class EditDoubt {
  private readonly fields = new Set<string>();
  private open = 0;
  /** โหลดค่าจริงมาแล้วระหว่างแผ่นเปิด (แผ่นยังเทียบกับค่าตอนเปิด จึงยังลืมไม่ได้จนปิดแผ่น) */
  private seen = false;
  list(): string[] {
    return [...this.fields];
  }
  /** แผ่นเปิด · `kept` = ช่องที่ค้างมากับสิ่งที่พิมพ์ไว้ · คืนตัวปิด */
  sheet(kept: readonly string[] = []): () => void {
    this.open++;
    for (const k of kept) this.fields.add(k);
    let off = false;
    return () => {
      if (off) return;
      off = true;
      this.open--;
      if (!this.open && this.seen) this.clear();
    };
  }
  /** ผลของการส่ง: สำเร็จ = รู้ค่าของช่องเหล่านั้นแล้ว · ไม่รู้ผล = จำไว้ · ถูกปฏิเสธ = ไม่มีอะไรเปลี่ยน */
  settle(sent: readonly string[], why: Why | null): void {
    if (why === null) for (const k of sent) this.fields.delete(k);
    else if (why.unsure) {
      for (const k of sent) this.fields.add(k);
      this.seen = false;
    }
  }
  /** ได้ค่าจริงจากเซิร์ฟเวอร์ ⇒ แผ่นที่เปิดหลังจากนี้เทียบกับค่าจริงได้เอง */
  known(): void {
    if (this.open) this.seen = true;
    else this.clear();
  }
  private clear(): void {
    this.fields.clear();
    this.seen = false;
  }
}
const all = new Map<string, EditDoubt>();
/** `slot` = คน+ร้าน+ใบ (entityAct slotOf) */
export function editDoubtOf(slot: string): EditDoubt {
  let d = all.get(slot);
  if (!d) all.set(slot, (d = new EditDoubt()));
  return d;
}

/** เนื้อที่ส่ง · `was` = ค่าตอนเปิดแผ่น · `name` = ช่องที่ห้ามว่าง (ช่องอื่นว่าง = null) · `hidden` = ช่องที่ถูกปิดตามสิทธิ์ ไม่ส่งเลย */
export function editBody<V extends Record<string, string>>(v: V, was: V, o: { doubt: EditDoubt; name: keyof V & string; hidden: readonly (keyof V & string | false)[] }): Record<string, string | null> {
  const again = o.doubt.list();
  const body: Record<string, string | null> = {};
  for (const k of Object.keys(v) as (keyof V & string)[]) {
    const x = v[k]!.trim();
    if (o.hidden.includes(k) || (x === was[k]!.trim() && !again.includes(k))) continue;
    body[k] = x || (k === o.name ? x : null);
  }
  return body;
}
