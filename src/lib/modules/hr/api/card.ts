// card.ts — บรรทัดบนการ์ดยืนยันของข้อเสนองานบุคคล (HRAPI-0 รอบแก้ · B3) — pure ไม่มีฐานข้อมูล
//
// คนที่กดยืนยันเห็นแค่ `AiProposal.summary` (เว็บ · แอป) ⇒ ทุกช่องที่จะเขียนต้องอยู่ในนั้น:
//   บรรทัดแรก = ชื่องาน · ของที่แตะ · (ระบบ ถ้าร้านมีหลายระบบ) · จำนวนบรรทัดที่ต้องอ่าน ⇒ จอที่ตัดข้อความยังบอกว่ามีต่อ
//   บรรทัดถัดไป = "- <ช่อง>: <ค่า>" ช่องละบรรทัด · ช่องของ input ที่ไม่มีบรรทัด = โยน (เสนอไม่ได้) · ยาวเกินเพดาน = ปฏิเสธ ไม่ตัดเงียบ
import { createHash } from "node:crypto";

/** `f` = ช่องของ input ที่บรรทัดนี้บอก (ชื่อชั้นบนสุด) · `th` = ข้อความ */
export type HrCardLine = { f: string | readonly string[]; th: string };

/** เพดานของการ์ดทั้งใบ — เกินนี้คนอ่านไม่ไหว ⇒ ให้แบ่งเสนอ */
export const HR_CARD_MAX = { chars: 1500, lines: 40 } as const;

// eslint-disable-next-line no-control-regex
const UNSAFE = /[\u0000-\u001f\u007f-\u009f\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]+/g;
const MARKUP = /[<>[\]{}`*_#|~\\]/g;
/** ข้อความบรรทัดเดียว: ตัดอักขระควบคุม/กลับทิศ/markdown · **ไม่ตัดความยาว** */
export const cardText = (s: unknown): string => String(s ?? "").replace(UNSAFE, " ").replace(MARKUP, " ").replace(/ {2,}/g, " ").trim();

const show = (v: unknown): string => (v === null || v === undefined || v === "" ? "ไม่มี" : v === true ? "ใช่" : v === false ? "ไม่ใช่" : cardText(v));
/**
 * ค่าที่คนพิมพ์เอง (ชื่อ หัวข้อ รหัส) → «ค่า» — เนื้อถูกตัดเครื่องหมาย « » ออก ⇒ ข้อความที่แต่งให้เหมือนบรรทัดอื่น ("เช้า (เท่าเดิม) · ผ่อนผันสาย: 15 → 5") อยู่ในเครื่องหมายเสมอ
 *   ทุกบรรทัด/ชื่อของที่มาจากคนต้องผ่านตัวนี้ (HRAPI-5-FIX · F4) · ว่าง = null (การ์ดขึ้นว่า "ไม่มี" ไม่มีเครื่องหมาย)
 */
export const typed = (v: unknown): string | null => {
  const s = cardText(String(v ?? "").replace(/[«»]/g, " "));
  return s ? `«${s}»` : null;
};
/** พนักงานหนึ่งคนบนการ์ดทุกใบ: «ชื่อ» · รหัส «รหัส» — ตัวเดียวของทุก op (HRAPI-INT) */
export const personTh = (e: { name: string; code?: string | null }): string => [typed(e.name) ?? "ไม่มีชื่อ", e.code ? `รหัส ${typed(e.code) ?? ""}` : ""].filter(Boolean).join(" · ");
/** ช่องใหม่: "ป้าย: ค่า" */
export const line = (f: HrCardLine["f"], label: string, value: unknown): HrCardLine => ({ f, th: `${label}: ${show(value)}` });
/** ช่องที่แก้: "ป้าย: เดิม → ใหม่" */
export const change = (f: HrCardLine["f"], label: string, before: unknown, after: unknown): HrCardLine => {
  const [a, b] = [show(before), show(after)];
  return { f, th: a === b ? `${label}: ${b} (เท่าเดิม)` : `${label}: ${a} → ${b}` };
};
const fmtBaht = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** สตางค์ → "30,000.00 บาท" — ยอดเงินบนการ์ดต้องใช้ตัวนี้ (สะพานจำการ์ดที่มีเงินจากคำว่า "บาท") */
export const bahtTh = (satang: number | null | undefined): string => (typeof satang === "number" ? `${fmtBaht.format(satang / 100)} บาท` : "ไม่มี");

/** ช่องข้อความอิสระที่อาจเป็นเรื่องสุขภาพ/ส่วนตัว — เนื้อไม่ขึ้นการ์ด/บันทึก (มติ R3) เว้น `reason` ของ op danger */
export const isPrivateTextField = (k: string): boolean => /(reason|notes?|remarks?|comment|symptoms?|memo)$/i.test(k);
/** ชื่อช่องที่ถือเป็นข้อความอิสระ/ส่วนตัวของกติกา `hr.private` (กว้างกว่ารายการบนการ์ด: รวมหัวข้อ/เนื้อบันทึกและรหัสเหตุผล) */
export const isPrivateContentKey = (k: string): boolean => isPrivateTextField(k) || /(reasons|reasonCode|comments|title|body|message|content|details?|description|purpose)$/i.test(k);
const HIDDEN_TH = "— ไม่แสดงบนการ์ด";
/** ช่องข้อความอิสระ: บอกว่ามีและยาวเท่าไร + รหัสสั้นของเนื้อ (เนื้อเปลี่ยน = การ์ดเปลี่ยน) — ผู้อนุมัติอ่านเนื้อเต็มที่หน้าจอของงานนั้น */
export const privateLine = (f: string, label: string, text: unknown): HrCardLine => {
  const s = String(text ?? "");
  return { f, th: s ? `${label}: มีข้อความ ${Array.from(s).length} ตัวอักษร (รหัส ${createHash("sha256").update(s).digest("hex").slice(0, 8)}) ${HIDDEN_TH}` : `${label}: ไม่มี` };
};

/** ผลตรวจการ์ด (pure): ช่องที่ไม่มีบรรทัด · ช่องข้อความส่วนตัวที่เนื้อหลุดขึ้นการ์ด (`shown` = ช่องที่ op ประกาศ `hr.cardShows` — ผู้กดต้องได้อ่านเต็ม · `own` = งานของตัวพนักงานเองในแชทส่วนตัว: ข้อความของเจ้าตัวขึ้นการ์ดของเจ้าตัวได้ — HRAPI-10) */
export function cardProblems(input: Readonly<Record<string, unknown>>, lines: readonly HrCardLine[], covers: readonly string[], danger: boolean, shown: readonly string[] = [], own = false): string[] {
  const seen = new Set<string>([...covers, ...lines.flatMap((l) => (typeof l.f === "string" ? [l.f] : [...l.f]))]);
  // HRAPI-INT-2B ▸ ข้อความสั้นที่บังเอิญตรงกับคำบนการ์ดเอง ("ลาออก" = เหตุผลที่เลือก) ไม่ใช่การหลุด: บรรทัดของช่องนั้นเองตรวจตั้งแต่ 4 ตัว (เว้นบรรทัด "ไม่แสดงบนการ์ด") · บรรทัดอื่นตรวจตั้งแต่ 16 ตัว ◂
  const leaks = (k: string, text: string): boolean =>
    lines.some((l) => {
      const own1 = l.f === k || (Array.isArray(l.f) && l.f.includes(k));
      return text.length >= (own1 ? 4 : 16) && cardText(l.th).includes(text) && !(own1 && l.th.endsWith(HIDDEN_TH));
    });
  return Object.entries(input).flatMap(([k, v]) => {
    if (v === undefined) return [];
    if (!seen.has(k)) return [`${k}: ไม่มีบรรทัดบนการ์ด`];
    const text = typeof v === "string" ? cardText(v) : "";
    return isPrivateTextField(k) && !own && !(danger && k === "reason") && !shown.includes(k) && leaks(k, text) ? [`${k}: เนื้อข้อความส่วนตัวขึ้นการ์ด (ใช้ privateLine)`] : [];
  });
}

/** ประกอบการ์ด — null = ยาวเกินเพดาน */
export function renderCard(head: readonly string[], lines: readonly HrCardLine[]): string | null {
  const body = lines.map((l) => cardText(l.th)).filter(Boolean);
  const top = [...head.map(cardText).filter(Boolean), ...(body.length ? [`รายละเอียด ${body.length} บรรทัด`] : [])].join(" · ");
  const text = [top, ...body.map((b) => `- ${b}`)].join("\n");
  return body.length > HR_CARD_MAX.lines || Array.from(text).length > HR_CARD_MAX.chars ? null : text;
}
