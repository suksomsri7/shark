// แผ่น "แก้ไข" ของลูกค้า/บริษัท: ส่งเฉพาะช่องที่แก้ — ล้วน ไม่แตะ React
//   🔴 ห้ามส่งค่าที่ผู้ใช้ไม่ได้พิมพ์: เปิดแผ่นขณะยังมีช่องที่ไม่รู้ผล = ถามค่าจริงก่อน แล้วตั้งต้นจากค่านั้น
//   🔴 พิมพ์ ก → ข คำตอบหาย → พิมพ์ ก กลับ (แผ่นเดิม) = ต้องส่ง ก แม้เท่าค่าตอนเปิดแผ่น: ค่าจริงอาจเป็น ข
//   ฟังก์ชันทุกตัวในนี้ จอ (useEditForm.ts) กับข้อสอบเรียกตัวเดียวกัน · EditDoubt เก็บแค่ชื่อช่อง ไม่มีค่าที่พิมพ์
import type { Why } from "./api";

export class EditDoubt {
  private readonly fields = new Set<string>();
  private open = 0;
  /** โหลดค่าจริงมาแล้วระหว่างแผ่นเปิด (แผ่นยังเทียบกับค่าตอนเปิด จึงยังลืมไม่ได้จนปิดแผ่น) */
  private seen = false;
  /** คำสั่งแก้ไขที่ยังไม่จบ (ปิดแผ่นไปแล้วก็นับ) */
  private going = 0;
  list(): string[] {
    return [...this.fields];
  }
  /** ค่าบนจออาจไม่ใช่ค่าจริง */
  pending(): boolean {
    return this.fields.size > 0 || this.going > 0;
  }
  sending(): () => void {
    this.going++;
    return () => void this.going--;
  }
  /** แผ่นที่เปิดอยู่ตั้งต้นใหม่จากค่าจริงแล้ว (มีแผ่นอื่นของใบเดียวกันเปิดอยู่ = รอมันปิดก่อน) */
  learned(): void {
    if (this.open > 1) this.seen = true;
    else this.clear();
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

/** สิ่งที่อยู่ในแผ่นหนึ่งครั้งที่เปิด — ค่าทั้งก้อนไม่แก้ในที่ (ทุกฟังก์ชันคืนก้อนใหม่) */
export type EditForm<V> = {
  v: V;
  /** ค่าที่ใช้เทียบว่า "แก้แล้ว" */
  was: V;
  /** ช่องที่ผู้ใช้พิมพ์เอง (รวมที่พิมพ์ค้างจากครั้งก่อนซึ่งยังไม่ได้บันทึก) */
  typed: readonly string[];
  /** ค่าที่เคยส่งจากก้อนนี้ รายช่อง */
  sent: Readonly<Record<string, readonly string[]>>;
  /** พิมพ์/บันทึกได้ · false = ยังมีช่องที่ไม่รู้ผลหรือกำลังส่งจากการเปิดครั้งก่อน ต้องรู้ค่าจริงก่อน */
  ready: boolean;
  /** ช่องที่พิมพ์ไว้ครั้งก่อนแต่ไม่รู้ผล แล้วค่าจริงกลายเป็นค่าอื่นที่ไม่ใช่ของเรา ⇒ แสดงค่าจริง ไม่คืนค่าที่พิมพ์ */
  clash: readonly string[];
};
/** สิ่งที่เก็บไว้เมื่อบันทึกล้มหลังปิดแผ่น */
export type EditKept<V> = Pick<EditForm<V>, "v" | "was" | "typed" | "sent"> & { doubt: readonly string[] };
type Fields = readonly (string | false)[];

/** ตั้งค่าเริ่มต้นจากค่าของเซิร์ฟเวอร์ (`now`): ช่องที่ผู้ใช้ไม่ได้พิมพ์ = ค่าของเซิร์ฟเวอร์เสมอ · ช่องที่พิมพ์ค้าง = สิ่งที่พิมพ์ */
function base<V extends Record<string, string>>(now: V, hidden: Fields, kept: EditKept<V> | undefined): EditForm<V> {
  const v: Record<string, string> = { ...now };
  const typed: string[] = [], clash: string[] = [];
  const sent: Record<string, readonly string[]> = {};
  for (const k of kept?.typed ?? []) {
    if (!kept || hidden.includes(k)) continue;
    const mine = kept.v[k]!, tried = kept.sent[k] ?? [], real = now[k]!.trim();
    if (mine.trim() === kept.was[k]!.trim() && !tried.length) continue; // พิมพ์แล้วแก้กลับเองก่อนส่ง = ไม่ได้แก้
    if (kept.doubt.includes(k) && ![mine, kept.was[k]!, ...tried].some((x) => x.trim() === real)) {
      clash.push(k);
      continue;
    }
    v[k] = mine;
    typed.push(k);
    if (tried.length) sent[k] = tried;
  }
  return { v: v as V, was: now, typed, sent, ready: true, clash };
}
/** เปิดแผ่น · 🔴 ยังมีช่องที่ไม่รู้ผล/กำลังส่ง = ค่าบนจออาจเก่า ⇒ ล็อกไว้จน `knownEdit` */
export function openEdit<V extends Record<string, string>>(now: V, o: { doubt: EditDoubt; hidden: Fields; kept?: EditKept<V> }): EditForm<V> {
  return { ...base(now, o.hidden, o.kept), ready: !o.doubt.pending() && !o.kept?.doubt.length };
}
/** ค่าจริงที่ถามหลังเปิดแผ่นมาถึง ⇒ ตั้งต้นใหม่จากค่านั้น และเลิกสงสัยทุกช่อง (ตรงกับที่ส่ง = สำเร็จแล้ว · ไม่ตรง = เห็นเป็นช่องที่แก้อยู่) */
export function knownEdit<V extends Record<string, string>>(now: V, o: { doubt: EditDoubt; hidden: Fields; kept?: EditKept<V> }): EditForm<V> {
  o.doubt.learned();
  return base(now, o.hidden, o.kept);
}
export const typeEdit = <V extends Record<string, string>>(f: EditForm<V>, k: keyof V & string, x: string): EditForm<V> => (f.ready ? { ...f, v: { ...f.v, [k]: x }, typed: f.typed.includes(k) ? f.typed : [...f.typed, k] } : f);
export const keepEdit = <V extends Record<string, string>>(f: EditForm<V>, doubt: EditDoubt): EditKept<V> => ({ v: f.v, was: f.was, typed: f.typed, sent: f.sent, doubt: doubt.list() });

/** เนื้อที่ส่ง · `name` = ช่องที่ห้ามว่าง (ช่องอื่นว่าง = null) · `hidden` = ช่องที่ถูกปิดตามสิทธิ์ ไม่ส่งเลย
 *  🔴 ช่องที่ผู้ใช้ไม่ได้พิมพ์ไม่ถูกส่งไม่ว่ากรณีใด · พิมพ์แล้วแต่เท่าค่าเดิม = ส่งเฉพาะเมื่อช่องนั้นยังไม่รู้ผล */
export function editBody<V extends Record<string, string>>(f: EditForm<V>, o: { doubt: EditDoubt; name: keyof V & string; hidden: Fields }): Record<string, string | null> {
  const again = o.doubt.list();
  const body: Record<string, string | null> = {};
  if (!f.ready) return body;
  for (const k of Object.keys(f.v)) {
    const x = f.v[k]!.trim();
    if (o.hidden.includes(k) || !f.typed.includes(k) || (x === f.was[k]!.trim() && !again.includes(k))) continue;
    body[k] = x || (k === o.name ? x : null);
  }
  return body;
}
/** จดค่าที่กำลังจะส่ง (ใช้แยกว่าค่าจริงที่เห็นทีหลังเป็นของเราเองหรือของคนอื่น) */
export function sentEdit<V extends Record<string, string>>(f: EditForm<V>, body: Record<string, string | null>): EditForm<V> {
  const sent = { ...f.sent };
  for (const [k, x] of Object.entries(body)) sent[k] = [...(sent[k] ?? []), x ?? ""];
  return { ...f, sent };
}
/** ส่งหนึ่งครั้ง + จำผลรายช่อง */
export async function sendEdit(doubt: EditDoubt, body: Record<string, unknown>, go: () => Promise<Why | null>): Promise<Why | null> {
  const end = doubt.sending();
  let why: Why | null;
  try {
    why = await go();
  } finally {
    end();
  }
  doubt.settle(Object.keys(body), why);
  return why;
}
