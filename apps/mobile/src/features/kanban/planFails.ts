// ตั้งวันไม่สำเร็จของหลายใบ (K7d) — ข้อความล้มค้างจนผู้ใช้ปิดหรือใบนั้นสำเร็จ · ผลสำเร็จของใบอื่นไม่ทับ · ล้วน ไม่แตะ React (ข้อสอบ: qc/kanban-k7d-logic.mjs)
import type { Edit } from "./planStore";
import type { KbT } from "./strings";

/** `text` = ประโยคเต็มของใบนี้ใบเดียว · `why` = เหตุสั้น (ใช้ตอนรวมหลายใบที่เหตุเดียวกัน) · `title` ว่าง = ข้อความของจออื่น · `again` = ลองอีกครั้งได้ */
export type DateFail = { cardId: string; title: string; text: string; why?: string; again?: Edit };
/** การ์ดใบเดิมล้มซ้ำ = แทนที่ */
export const addFail = (l: readonly DateFail[], x: DateFail): DateFail[] => [...l.filter((y) => y.cardId !== x.cardId), x];
/** ใบนั้นตั้งสำเร็จแล้ว */
export const dropFail = (l: readonly DateFail[], cardId: string): readonly DateFail[] => (l.some((x) => x.cardId === cardId) ? l.filter((x) => x.cardId !== cardId) : l);

/** ชื่อยาวตัดที่ชื่อ — ท้ายข้อความบอกว่าต้องทำอะไร ห้ามหาย */
export const shortTitle = (x: string) => (x.length > 32 ? `${x.slice(0, 30).trimEnd()}…` : x);
const NAMES = 6;
/** ใบเดียว = ประโยคเต็ม · หลายใบ = จำนวน + ชื่อทุกใบ (เกิน 6 บอกว่าอีกกี่งาน) + เหตุถ้าเป็นเหตุเดียวกัน */
export function failText(l: readonly DateFail[], t: KbT): string {
  const cards = l.filter((x) => x.title);
  const rest = l.filter((x) => !x.title).map((x) => x.text);
  if (cards.length < 2) return [...cards.map((x) => x.text), ...rest].join("\n");
  const names = cards.slice(0, NAMES).map((x) => `“${shortTitle(x.title)}”`).join(" ");
  const more = cards.length > NAMES ? t("datesFailMore", { n: cards.length - NAMES }) : "";
  const why = cards.every((x) => x.why && x.why === cards[0]!.why) ? `· ${cards[0]!.why}` : "";
  return [[t("datesFailN", { n: cards.length }), names, more, why].filter(Boolean).join(" "), ...rest].join("\n");
}
