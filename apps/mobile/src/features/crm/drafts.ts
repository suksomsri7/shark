// โน้ตที่พิมพ์แล้วยังไม่ถึงเซิร์ฟเวอร์ — จำต่อดีล อยู่นอกจอ · ในหน่วยความจำเท่านั้น (ปิดแอป = หาย) · คีย์มีรหัสคน+ร้าน
import { answeredUnsure, codeOf, sameKey } from "./net";
import type { Act } from "./wire";

type Span = { from: number; to: number };
/** ทุกครั้งที่ลองส่งใบนี้แล้วไม่รู้ผล · `ask` = มีครั้งที่เซิร์ฟเวอร์ตอบแต่ไม่บอกว่าบันทึกไหม (รหัสเดิมใช้ต่อไม่ได้ ส่งอีก = ใบที่สอง) ⇒ ต้องดูแถบเวลาก่อน */
type Tried = { spans: Span[]; ask: boolean };
type Draft = { text: string; /** ส่งแล้วไม่ได้คำตอบ: ข้อความ → คีย์เดิม */ unsure: Map<string, string>; tried: Map<string, Tried> };
const all = new Map<string, Draft>();
export function draftOf(owner: string, dealId: string): Draft {
  const k = `${owner}/${dealId}`;
  let d = all.get(k);
  if (!d) all.set(k, (d = { text: "", unsure: new Map(), tried: new Map() }));
  return d;
}

/** ผู้ใช้พิมพ์/แก้/ลบในช่อง = โน้ตใบใหม่ แม้ข้อความจะกลับมาเหมือนเดิม ⇒ ลืมทุกอย่างของใบเก่า ทั้งที่จะเทียบแถบเวลาและรหัสเดิม (รหัสเดิม = เซิร์ฟเวอร์ตอบผลเก่าโดยไม่บันทึก)
 *  🔴 หลักของไฟล์นี้: ผิดไปทางได้โน้ตซ้ำ ดีกว่าโน้ตหาย */
export function typeNote(d: Draft, text: string): void {
  if (text === d.text) return;
  d.text = text;
  d.unsure.clear();
  d.tried.clear();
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
export function returnNote(d: Draft, sent: { text: string; key: string }, e: unknown, at: Span): void {
  const again = sameKey(e), ask = !again && (answeredUnsure(e) || codeOf(e) === "idempotency_outcome_unknown");
  if (again) d.unsure.set(sent.text, sent.key);
  const was = d.tried.get(sent.text);
  if (again || ask) d.tried.set(sent.text, { spans: [...(was?.spans ?? []), at], ask: ask || !!was?.ask });
  d.text = d.text.trim() ? `${sent.text}\n${d.text}` : sent.text;
}

/** นาฬิกาเครื่องต่างจากเซิร์ฟเวอร์ได้เท่านี้ · ต่างกว่านี้ = เทียบไม่ได้ ส่งตามเดิม */
export const NOTE_SKEW_MS = 2 * 60_000;
/** ลองครั้งล่าสุดนานกว่านี้ = ไม่เทียบแล้ว ส่งตามที่กด */
export const NOTE_ASK_MS = 15 * 60_000;
const same = (x: string | null) => (x ?? "").replace(/\r\n/g, "\n").trim();
/** `mine` (โน้ตของเราเองในดีลนี้) มีใบที่ครั้งก่อนบันทึกไปแล้วไหม: ข้อความตรงทั้งใบ + สร้างในช่วงที่ลองส่ง — ข้อความเดียวกันของวันก่อน ๆ ไม่นับ */
export const noteSaved = (mine: readonly Pick<Act, "type" | "body" | "createdAt">[], text: string, spans: readonly Span[]): boolean =>
  mine.some((x) => {
    const ms = Date.parse(x.createdAt);
    return x.type === "NOTE" && same(x.body) === same(text) && spans.some((at) => ms >= at.from - NOTE_SKEW_MS && ms <= at.to + NOTE_SKEW_MS);
  });
/** ส่งโน้ตที่หยิบออกมา (takeNote) · ครั้งก่อนไม่รู้ผลและรหัสเดิมใช้ต่อไม่ได้ ⇒ ดูแถบเวลาก่อน มีแล้ว = ไม่ส่งซ้ำ · ถามไม่ได้/ไม่พบ = ส่งตามเดิม · ล้ม = คืนเข้าช่องแล้วตอบ "back" */
export async function sendDraft(d: Draft, sent: { text: string; key: string }, o: { mine(): Promise<readonly Act[]>; send(): Promise<void>; now(): number }): Promise<"sent" | "already" | "back"> {
  const before = d.tried.get(sent.text);
  const fresh = !!before?.ask && o.now() - before.spans.at(-1)!.to <= NOTE_ASK_MS;
  if (before && fresh && noteSaved(await o.mine().catch(() => []), sent.text, before.spans)) {
    d.tried.delete(sent.text);
    return "already";
  }
  const from = o.now();
  try {
    await o.send();
    d.tried.delete(sent.text);
    return "sent";
  } catch (e) {
    returnNote(d, sent, e, { from, to: o.now() });
    return "back";
  }
}
