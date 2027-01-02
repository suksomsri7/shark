// ข้อความที่ผู้ใช้พิมพ์แล้วยังไม่ถึงเซิร์ฟเวอร์ — จำต่อการ์ด อยู่นอกจอ (ปิดการ์ด/สลับการ์ดแล้วกลับมายังอยู่) · ล้วน ไม่แตะ React
//   อยู่ในหน่วยความจำเท่านั้น: ปิดแอปทิ้ง = หาย · คีย์มีรหัสคน+ร้าน คนอื่นที่เข้าเครื่องเดียวกันไม่เห็น
import type { CardFile, FieldSeen } from "./cardStore";
import type { FieldValue } from "./fieldValue";
import { FileError, type Picked } from "./files";
import { inProgress, unanswered } from "./net";
import { commentFromEdit, commentToEdit } from "./richtext";

/** was = ค่าบนการ์ดตอนเริ่มแก้ */
export type Kept = { text: string; was: string };
/** ที่พิมพ์ในช่องข้อมูลแล้วบันทึกไม่สำเร็จ · 🔴 `seen` = รุ่นที่ผู้ใช้เห็นตอนพิมพ์ ต้องเก็บคู่กัน: เปิดแผ่นใหม่แล้วจับรุ่นใหม่ = ทับของคนที่กรอกระหว่างนั้นเงียบ ๆ */
export type KeptField = { text: string; seen: FieldSeen | undefined };
/** ค่าที่ส่งไปแล้วไม่รู้ผล · `from` = ค่าที่เห็นก่อนส่ง (รุ่นของช่องคิดจากค่า ⇒ ค่าเดียวกัน = รุ่นเดียวกัน) */
export type Doubt = { from: FieldValue; value: FieldValue };
/** ชื่อการ์ด/รายละเอียดที่เราส่งแล้วไม่สำเร็จ (หรือค้างคิวแล้วไม่ได้ส่ง) · `from` = ของบนเซิร์ฟเวอร์ก่อนส่ง (จอกลับเป็นอันนี้หลังล้ม = ไม่มีใครแก้) · unsure = อาจอยู่บนเซิร์ฟเวอร์แล้วโดยที่จอไม่รู้ · landed = ลงแน่แล้วหลังจอที่ส่งปิดไป (จอใหม่ของการ์ดใบนี้อาจอ่านไว้ก่อนหน้านั้น) */
export type SentText = { from: string; value: string; unsure: boolean; landed?: true };
/** key/listKey: คีย์กันซ้ำของครั้งก่อน — ใช้ต่อเมื่อไม่รู้ผล (อาจบันทึกไปแล้ว) */
export type KeptStep = { id: string; listId: string | null; text: string; key: string; listKey: string };
/** กำลังแก้ความเห็นหนึ่งข้อ · body = ความเห็นเดิม (มีรหัสคนที่ถูกเรียก) · key: คีย์ของครั้งก่อนที่ไม่รู้ผล */
export type Editing = { id: string; text: string; body: string; key: string | null };
/** ไฟล์ที่ยังไม่ถึงเซิร์ฟเวอร์ · busy = กำลังส่ง/รอคิว · error = ส่งไม่สำเร็จ แตะลองใหม่ได้ด้วยไฟล์เดิม */
export type Upload = { id: string; file: Picked; key: string; busy: boolean; error: unknown; /** ยังเป็นคนเดิมที่ล็อกอินอยู่ไหม (ตั้งตอนเลือกไฟล์) */ still?: () => Promise<boolean> };
export type CardNotes = {
  editing: Editing | null;
  /** แก้ความเห็นไม่สำเร็จขณะกำลังแก้ข้ออื่นอยู่ */
  edits: Map<string, Editing>;
  uploads: Upload[];
  /** จอที่เปิดการ์ดนี้อยู่ตอนนี้ (อาจคนละจอกับที่เริ่มส่ง) · เรียกเมื่อรู้ผลการส่งไฟล์ · file = สำเร็จ */
  heard: ((file: CardFile | null, error: unknown, name: string) => void) | null;
  /** ส่งทีละไฟล์ต่อการ์ด */
  line: Promise<void>;
  title: Kept | null;
  detail: Kept | null;
  /** ช่องข้อมูลเพิ่มเติม: รหัสช่อง → ที่พิมพ์แล้วบันทึกไม่สำเร็จ */
  fields: Map<string, KeptField>;
  /** ช่องข้อมูลที่ส่งแล้วไม่ได้คำตอบ: พบค่านี้บนเซิร์ฟเวอร์ภายหลัง = ของเราเอง ไม่ใช่คนอื่นแก้ */
  doubts: Map<string, Doubt[]>;
  /** ล้างเมื่อรู้ของจริง: บันทึกครั้งถัดไปสำเร็จ หรืออ่านได้เป็นอย่างอื่น */
  sent: { title: SentText[]; detail: SentText[] };
  /** พิมพ์แล้วแต่ช่องไม่อยู่บนการ์ดนี้แล้ว — แสดงไว้ให้คัดลอก (ไม่ย้ายไปช่องความเห็น: ความเห็นแจ้งเตือนถึงคนอื่น) */
  lost: { id: string; name: string; text: string }[];
  steps: KeptStep[];
  comment: string;
  /** ความเห็นที่ส่งแล้วไม่ได้คำตอบ: ข้อความ → คีย์เดิม */
  unsure: Map<string, string>;
};
export const blankNotes = (): CardNotes => ({ title: null, detail: null, fields: new Map(), doubts: new Map(), sent: { title: [], detail: [] }, lost: [], steps: [], comment: "", unsure: new Map(), editing: null, edits: new Map(), uploads: [], heard: null, line: Promise.resolve() });

const all = new Map<string, CardNotes>();
export function notesOf(owner: string, cardId: string): CardNotes {
  const k = `${owner}/${cardId}`;
  let n = all.get(k);
  if (!n) all.set(k, (n = blankNotes()));
  return n;
}

/** แตะนอกแผ่นรายละเอียด/ปุ่มย้อน: บันทึก · เหลือว่างทั้งที่เดิมมีข้อความ = "ask" (แผ่นค้างไว้ ไม่ลบเงียบ) · ยังไม่ตอบเรื่องมีคนแก้ = "keep" */
export function leaveDetail(text: string, from: { text: string; was: string }, clash: boolean): "save" | "ask" | "keep" {
  if (!text.trim() && (from.was.trim() || from.text.trim())) return "ask";
  return clash ? "keep" : "save";
}

/** ยังไม่รู้ผล (หรือยังไม่ได้ส่ง) ⇒ ส่งซ้ำด้วยคีย์เดิมไม่ได้ของซ้ำ · ได้คำตอบว่าล้ม ⇒ ต้องคีย์ใหม่ (เซิร์ฟเวอร์จำผลล้มไว้ตอบซ้ำ)
 *  FileError = ครั้งนี้ไม่ได้ส่ง ⇒ คีย์เดิมยังใช้ได้ (ครั้งก่อนหน้าอาจถึงเซิร์ฟเวอร์แล้วแต่คำตอบหาย — ออกคีย์ใหม่ = ไฟล์ซ้ำ) */
export const sameKey = (e: unknown): boolean => e instanceof FileError || unanswered(e) || inProgress(e);

/** หยิบความเห็นออกจากช่องเพื่อส่ง — ช่องว่างทันที แตะปุ่มซ้ำจึงไม่มีอะไรให้ส่ง */
export function takeComment(n: CardNotes, newKey: () => string): { text: string; key: string } | null {
  const text = n.comment.trim();
  if (!text) return null;
  n.comment = "";
  const key = n.unsure.get(text) ?? newKey();
  n.unsure.delete(text);
  return { text, key };
}
/** ส่งไม่สำเร็จ: ข้อความกลับเข้าช่อง · ระหว่างนั้นพิมพ์ข้อความใหม่ไปแล้ว = ต่อกัน ไม่ทิ้งฝั่งไหน */
export function returnComment(n: CardNotes, sent: { text: string; key: string }, e: unknown): void {
  if (sameKey(e)) n.unsure.set(sent.text, sent.key);
  n.comment = n.comment.trim() ? `${sent.text}\n${n.comment}` : sent.text;
}

/** เริ่มแก้ความเห็น: ข้อความที่เคยแก้ค้างไว้ของข้อนั้นมาก่อน · ที่กำลังแก้ข้ออื่นอยู่และเปลี่ยนไปแล้ว = พักไว้ ไม่ทิ้ง */
export function startEdit(n: CardNotes, id: string, body: string): void {
  const cur = n.editing;
  if (cur?.id === id) return;
  if (cur && cur.text !== commentToEdit(cur.body)) n.edits.set(cur.id, cur);
  n.editing = n.edits.get(id) ?? { id, text: commentToEdit(body), body, key: null };
  n.edits.delete(id);
}
export function stopEdit(n: CardNotes, id: string): void {
  if (n.editing?.id === id) n.editing = null;
  n.edits.delete(id);
}
/** เซิร์ฟเวอร์นับหลังแปลงการเรียกชื่อกลับเป็นรหัส ซึ่งยาวกว่าที่เห็นในช่อง (kanban/limits.ts commentMaxChars) */
export const COMMENT_MAX = 5000;
/** ยาวเกินกี่ตัว (0 = ส่งได้) */
export const editOver = (n: CardNotes): number => (n.editing ? Math.max(0, commentFromEdit(n.editing.text.trim(), n.editing.body).length - COMMENT_MAX) : 0);
/** เปิดการ์ดขึ้นมาใหม่ = ไม่อยู่ในโหมดแก้ (แป้นพิมพ์ไม่เด้งเอง) · ข้อความที่แก้ค้างพักไว้ที่แถว กดแก้ไขเพื่อทำต่อ */
export function parkEdit(n: CardNotes): void {
  const e = n.editing;
  if (e && e.text !== commentToEdit(e.body)) n.edits.set(e.id, e);
  n.editing = null;
}
/** หยิบข้อความที่แก้ไปส่ง · null = ว่าง (ไม่ส่ง) · same = ไม่ได้เปลี่ยน ปิดเฉย ๆ */
export function takeEdit(n: CardNotes, newKey: () => string): { was: Editing; body: string; key: string; same: boolean } | null {
  const e = n.editing;
  if (!e || !e.text.trim()) return null;
  n.editing = null;
  const body = commentFromEdit(e.text.trim(), e.body);
  return { was: e, body, key: e.key ?? newKey(), same: body.trim() === e.body.trim() };
}
/** แก้ไม่สำเร็จ: กลับไปโหมดแก้พร้อมข้อความที่พิมพ์ · กำลังแก้ข้ออื่นอยู่แล้ว = พักไว้ที่แถวนั้น · `gone` = ความเห็นถูกลบไปแล้ว ⇒ ข้อความไปอยู่ในช่องเขียนใหม่ */
export function returnEdit(n: CardNotes, sent: { was: Editing; key: string }, e: unknown, gone: boolean): void {
  const back: Editing = { ...sent.was, key: sameKey(e) ? sent.key : null };
  if (gone) n.comment = n.comment.trim() ? `${back.text}\n${n.comment}` : back.text;
  else if (n.editing) n.edits.set(back.id, back);
  else n.editing = back;
}
