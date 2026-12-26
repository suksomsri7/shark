// เลขบนแท็บ "วันนี้" ที่ทุกจอของโซนเห็นตรงกัน — แคชในหน่วยความจำ (ต่อร้าน+ระบบ+คน) · จอวันนี้เป็นคนเขียน จอที่เหลือถามเองเมื่อแคชเก่า
import { crmApi, type Scope } from "./api";
import { countText, type TodayData } from "./todayStore";

type Entry = { text: string; at: number };
const cache = new Map<string, Entry>();
const subs = new Set<{ key: string; fn: (t: string) => void }>();
const keyOf = (s: Scope, who: string) => `${who}/${s.tenantId}/${s.systemId}`;
export const FRESH_MS = 20_000;

export function publishCount(s: Scope, who: string, d: Pick<TodayData, "overdue" | "today" | "done" | "moreOverdue" | "moreToday">, now = Date.now()): void {
  const k = keyOf(s, who);
  const text = countText(d);
  cache.set(k, { text, at: now });
  for (const x of [...subs]) if (x.key === k) x.fn(text);
}
export const peekCount = (s: Scope, who: string): string => cache.get(keyOf(s, who))?.text ?? "";
export function onCount(s: Scope, who: string, fn: (t: string) => void): () => void {
  const x = { key: keyOf(s, who), fn };
  subs.add(x);
  return () => void subs.delete(x);
}
/** จอที่ไม่ใช่จอวันนี้: แคชยังสดก็ใช้ · ไม่งั้นถาม 2 คำขอ (พลาดได้ = ไม่แสดงเลข) */
export async function refreshCount(s: Scope, who: string, /** รู้ว่าเลขเปลี่ยน: true = ถามเดี๋ยวนี้ · false = ถามตอนจอกลับมา */ changed?: boolean, now = Date.now()): Promise<void> {
  const c = cache.get(keyOf(s, who));
  if (c && changed !== undefined) c.at = 0;
  if (changed === false) return;
  if (c && now - c.at < FRESH_MS) return;
  try {
    const [o, t] = await Promise.all([crmApi.todayTasks(s, "overdue"), crmApi.todayTasks(s, "today")]);
    publishCount(s, who, { overdue: o.items, today: t.items, moreOverdue: o.more, moreToday: t.more, done: new Set() }, now);
  } catch {
    /* ไม่มีเลขก็ไม่เป็นไร */
  }
}
