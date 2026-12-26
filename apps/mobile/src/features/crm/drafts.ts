// โน้ตที่พิมพ์แล้วยังไม่ถึงเซิร์ฟเวอร์ — จำต่อดีล อยู่นอกจอ · ในหน่วยความจำเท่านั้น (ปิดแอป = หาย) · คีย์มีรหัสคน+ร้าน
import { sameKey } from "./net";

type Draft = { text: string; /** ส่งแล้วไม่ได้คำตอบ: ข้อความ → คีย์เดิม */ unsure: Map<string, string> };
const all = new Map<string, Draft>();
export function draftOf(owner: string, dealId: string): Draft {
  const k = `${owner}/${dealId}`;
  let d = all.get(k);
  if (!d) all.set(k, (d = { text: "", unsure: new Map() }));
  return d;
}

/** หยิบโน้ตออกจากช่องเพื่อส่ง — ช่องว่างทันที แตะปุ่มซ้ำจึงไม่มีอะไรให้ส่ง */
export function takeNote(d: Draft, newKey: () => string): { text: string; key: string } | null {
  const text = d.text.trim();
  if (!text) return null;
  d.text = "";
  const key = d.unsure.get(text) ?? newKey();
  d.unsure.delete(text);
  return { text, key };
}
/** ส่งไม่สำเร็จ: กลับเข้าช่อง · ระหว่างนั้นพิมพ์ใหม่ไปแล้ว = ต่อกัน ไม่ทิ้งฝั่งไหน */
export function returnNote(d: Draft, sent: { text: string; key: string }, e: unknown): void {
  if (sameKey(e)) d.unsure.set(sent.text, sent.key);
  d.text = d.text.trim() ? `${sent.text}\n${d.text}` : sent.text;
}
