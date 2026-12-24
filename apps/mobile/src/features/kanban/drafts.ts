// ข้อความที่ผู้ใช้พิมพ์แล้วยังไม่ถึงเซิร์ฟเวอร์ — จำต่อการ์ด อยู่นอกจอ (ปิดการ์ด/สลับการ์ดแล้วกลับมายังอยู่) · ล้วน ไม่แตะ React
//   อยู่ในหน่วยความจำเท่านั้น: ปิดแอปทิ้ง = หาย · คีย์มีรหัสคน+ร้าน คนอื่นที่เข้าเครื่องเดียวกันไม่เห็น
import { inProgress, unanswered } from "./net";

/** was = ค่าบนการ์ดตอนเริ่มแก้ */
export type Kept = { text: string; was: string };
/** key/listKey: คีย์กันซ้ำของครั้งก่อน — ใช้ต่อเมื่อไม่รู้ผล (อาจบันทึกไปแล้ว) */
export type KeptStep = { id: string; listId: string | null; text: string; key: string; listKey: string };
export type CardNotes = {
  title: Kept | null;
  detail: Kept | null;
  steps: KeptStep[];
  comment: string;
  /** ความเห็นที่ส่งแล้วไม่ได้คำตอบ: ข้อความ → คีย์เดิม */
  unsure: Map<string, string>;
};
export const blankNotes = (): CardNotes => ({ title: null, detail: null, steps: [], comment: "", unsure: new Map() });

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

/** ยังไม่รู้ผล (หรือยังไม่ได้ส่ง) ⇒ ส่งซ้ำด้วยคีย์เดิมไม่ได้ของซ้ำ · ได้คำตอบว่าล้ม ⇒ ต้องคีย์ใหม่ (เซิร์ฟเวอร์จำผลล้มไว้ตอบซ้ำ) */
export const sameKey = (e: unknown): boolean => unanswered(e) || inProgress(e);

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
