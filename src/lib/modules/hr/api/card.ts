// card.ts — บรรทัดบนการ์ดยืนยันของข้อเสนองานบุคคล (HRAPI-0 รอบแก้ · B3) — pure ไม่มีฐานข้อมูล
//
// คนที่กดยืนยันเห็นแค่ `AiProposal.summary` (เว็บ · แอป) ⇒ ทุกช่องที่จะเขียนต้องอยู่ในนั้น:
//   บรรทัดแรก = ชื่องาน · ของที่แตะ · (ระบบ ถ้าร้านมีหลายระบบ) · จำนวนบรรทัดที่ต้องอ่าน ⇒ จอที่ตัดข้อความยังบอกว่ามีต่อ
//   บรรทัดถัดไป = "- <ช่อง>: <ค่า>" ช่องละบรรทัด · ช่องของ input ที่ไม่มีบรรทัด = โยน (เสนอไม่ได้) · ยาวเกินเพดาน = ปฏิเสธ ไม่ตัดเงียบ
//   ค่าที่คนพิมพ์ = ขึ้นการ์ดครบทุกตัวตรงกับที่จะบันทึก (HRAPI-FINAL-FIX L3 L4): ตัวที่มองไม่เห็นถูกทำให้มองเห็น ไม่ใช่ตัดทิ้ง · ไม่มีบรรทัดแบบ "มีข้อความแต่ไม่แสดง"
//     ใครเห็นการ์ดได้บ้างตัดสินที่อื่น: เรื่องส่วนตัวเสนอได้เฉพาะแชทส่วนตัว (`hr.private`) · ผู้เรียกภายนอกได้แค่ชื่องาน · บันทึกการกระทำเก็บบรรทัดแรก
/** `f` = ช่องของ input ที่บรรทัดนี้บอก (ชื่อชั้นบนสุด) · `th` = ข้อความ · `same` = บรรทัด "เดิม → ใหม่" ที่ค่าเท่าเดิม (ไม่ใช่บรรทัดแบบนั้น = ไม่มี) */
/** `kept` = ค่าใน input ที่ op เทียบแล้วว่าเท่ากับที่บันทึกอยู่ทุกตัว (รายการที่ส่งทั้งชุด แต่แก้แค่บางข้อ) ⇒ การ์ดบอกจำนวนที่คงเดิมได้ ไม่ต้องพิมพ์ซ้ำทุกตัว */
export type HrCardLine = { f: string | readonly string[]; th: string; same?: boolean; kept?: readonly string[] };

/** เพดานของการ์ดทั้งใบ — เกินนี้คนอ่านไม่ไหว ⇒ ให้แบ่งเสนอ */
export const HR_CARD_MAX = { chars: 1500, lines: 40 } as const;

/** อักขระที่ตามองไม่เห็นหรือดูเหมือนช่องว่างธรรมดา (HRAPI-INT-3 X3 X4): ควบคุม · กลับทิศ · ทุกตัวที่ยูนิโค้ดบอกว่าไม่ต้องแสดง · U+2800 (เบรลล์ว่าง) · ช่องว่างแบบอื่น — เว้น U+FE0F ที่ตามอีโมจิ */
const HIDDEN = "(?!(?<=\\p{Extended_Pictographic})\\ufe0f)[\\p{Cc}\\p{Default_Ignorable_Code_Point}\\p{Bidi_Control}\\p{Zl}\\p{Zp}\\u2800\\ufff9-\\ufffb\\u00a0\\u1680\\u2000-\\u200a\\u202f\\u205f\\u3000]";
const UNSAFE = new RegExp(`(?:${HIDDEN})+`, "gu");
/** ข้อความบรรทัดเดียว: ตัวขึ้นบรรทัด/อักขระที่มองไม่เห็น = ช่องว่าง · ช่องว่างติดกัน = ตัวเดียว · **ไม่ตัดความยาว** (การ์ดแสดงเป็นข้อความล้วนทั้งเว็บและแอป — เครื่องหมาย markdown ไม่มีผล จึงไม่ตัด)
 *   เว็บแสดงช่องว่างครบทุกตัว ⇒ ช่องว่างยาว ๆ ดันข้อความไปขึ้นบรรทัดใหม่ให้เหมือนบรรทัดของการ์ดได้ (X3) — ค่าที่คนพิมพ์ผ่าน `visible` มาก่อน จึงไม่มีช่องว่างติดกันเหลือให้หายเงียบ */
export const cardText = (s: unknown): string => String(s ?? "").replace(UNSAFE, " ").replace(/ {2,}/g, " ").trim();
const code = (c: string): string => `[U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}]`;
/** ตัวที่ระบบใช้แทนอักขระที่มองไม่เห็น ถ้าคนพิมพ์มาเอง = เขียนเป็นรหัส ⇒ ไม่ปนกับของที่ระบบใส่ */
const MARKS = /[↵⇥␣¦]/g;
/** อักขระที่ตามองไม่เห็น → เห็น: ขึ้นบรรทัด = ↵ · แท็บ = ⇥ · ช่องว่างติดกัน n ตัว = [␣×n] · จุดตัดคำ U+200B ระหว่างอักษรไทย = ¦ · อื่น ๆ = [U+00AD] */
const visible = (s: string): string =>
  s.replace(MARKS, code)
    .replace(/\r\n?|[\n\u2028\u2029]/g, "↵")
    .replace(/\t/g, "⇥")
    .replace(/ {2,}/g, (m) => `[␣×${m.length}]`)
    .replace(/(?<=\p{Script=Thai})\u200b(?=\p{Script=Thai})/gu, "¦")
    .replace(UNSAFE, (m) => Array.from(m).map(code).join(""));

const show = (v: unknown): string => (v === null || v === undefined || v === "" ? "ไม่มี" : v === true ? "ใช่" : v === false ? "ไม่ใช่" : cardText(v));
/** เนื้อของค่าที่คนพิมพ์ แบบที่ขึ้นการ์ด: ตรงทุกตัวอักษร · « » ในเนื้อเขียนซ้ำสองตัว (แบบเครื่องหมายคำพูดใน CSV) ⇒ ตัวเดียว = ขอบของค่าเสมอ */
const inner = (v: unknown): string => visible(String(v ?? "")).replace(/[«»]/g, "$&$&");
/**
 * ค่าที่คนพิมพ์เอง (ชื่อ หัวข้อ รหัส) → «ค่า» ⇒ ข้อความที่แต่งให้เหมือนบรรทัดอื่น ("เช้า» (เท่าเดิม) · ผ่อนผันสาย: «5") อยู่ในเครื่องหมายเสมอ (ขอบในเนื้อเป็นตัวคู่)
 *   ทุกบรรทัด/ชื่อของที่มาจากคนต้องผ่านตัวนี้ (HRAPI-5-FIX · F4) · ว่าง = null (การ์ดขึ้นว่า "ไม่มี" ไม่มีเครื่องหมาย)
 */
export const typed = (v: unknown): string | null => (String(v ?? "").trim() ? `«${inner(v)}»` : null);
/** พนักงานหนึ่งคนบนการ์ดทุกใบ: «ชื่อ» · รหัส «รหัส» — ตัวเดียวของทุก op (HRAPI-INT) */
export const personTh = (e: { name: string; code?: string | null }): string => [typed(e.name) ?? "ไม่มีชื่อ", e.code ? `รหัส ${typed(e.code) ?? ""}` : ""].filter(Boolean).join(" · ");
/** ช่องใหม่: "ป้าย: ค่า" */
export const line = (f: HrCardLine["f"], label: string, value: unknown): HrCardLine => ({ f, th: `${label}: ${show(value)}` });
/** ช่องที่แก้: "ป้าย: เดิม → ใหม่" · `ids` = รหัสจริงของสองฝั่งเมื่อค่าที่แสดงเป็นชื่อ (สาขา กะ สมุด บัญชี — คนละรายการชื่อเหมือนกันได้ ⇒ ชื่อตรงกันไม่ได้แปลว่าไม่เปลี่ยน) */
export const change = (f: HrCardLine["f"], label: string, before: unknown, after: unknown, ids?: readonly [unknown, unknown]): HrCardLine => {
  const [a, b] = [show(before), show(after)];
  const same = ids ? (ids[0] ?? null) === (ids[1] ?? null) : a === b;
  return { f, th: same ? `${label}: ${b} (เท่าเดิม)` : `${label}: ${a} → ${b}${a === b ? " (คนละรายการ ชื่อเหมือนกัน)" : ""}`, same };
};
const fmtBaht = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** สตางค์ → "30,000.00 บาท" — ยอดเงินบนการ์ดต้องใช้ตัวนี้ (สะพานจำการ์ดที่มีเงินจากคำว่า "บาท") */
export const bahtTh = (satang: number | null | undefined): string => (typeof satang === "number" ? `${fmtBaht.format(satang / 100)} บาท` : "ไม่มี");

/** ช่องข้อความอิสระที่อาจเป็นเรื่องสุขภาพ/ส่วนตัว */
const isPrivateTextField = (k: string): boolean => /(reason|notes?|remarks?|comment|symptoms?|memo)$/i.test(k);
/** ชื่อช่องที่ถือเป็นข้อความอิสระ/ส่วนตัวของกติกา `hr.private` (รวมหัวข้อ/เนื้อบันทึกและรหัสเหตุผล) */
export const isPrivateContentKey = (k: string): boolean => isPrivateTextField(k) || /(reasons|reasonCode|comments|title|body|message|content|details?|description|purpose)$/i.test(k);
/** ช่องข้อความอิสระ (หมายเหตุ เหตุผล): เนื้อเต็ม — คนกดยืนยันต้องอ่านทุกตัวที่จะบันทึกในนามเขา */
export const textLine = (f: string, label: string, text: unknown): HrCardLine => line(f, label, typed(text));

/**
 * ผลตรวจการ์ด (pure): ช่องของ input ที่ไม่มีบรรทัด · ค่าที่คนพิมพ์ (`texts` — ข้อความอิสระทุกชั้นใน input ตามสคีมา · op.ts typedValues) ที่ไม่ได้ขึ้นการ์ดครบทุกตัว
 *   เดิมตรวจแค่ว่า "มีบรรทัดของช่องนั้น" ⇒ บรรทัด "มีข้อความ 21 ตัวอักษร — ไม่แสดงบนการ์ด" ผ่าน ทั้งที่คนกดไม่เห็นสิ่งที่จะบันทึก (L3)
 */
export function cardProblems(input: Readonly<Record<string, unknown>>, lines: readonly HrCardLine[], covers: readonly string[], label = "", texts: readonly { path: string; value: string }[] = []): string[] {
  const seen = new Set<string>([...covers, ...lines.flatMap((l) => (typeof l.f === "string" ? [l.f] : [...l.f]))]);
  const card = [label, ...lines.map((l) => l.th)].map(cardText);
  const kept = new Set(lines.flatMap((l) => l.kept ?? []));
  const has = (s: string): boolean => !s.trim() || kept.has(s) || card.some((c) => c.includes(cardText(inner(s))));
  // เนื้อหลายบรรทัดขึ้นการ์ดเป็นหลายบรรทัดได้ (หนังสือเตือน) — ทุกบรรทัดต้องครบ
  const shown = (s: string): boolean => has(s) || s.split(/\r?\n/).every(has);
  return [
    ...Object.entries(input).flatMap(([k, v]) => (v !== undefined && !seen.has(k) ? [`${k}: ไม่มีบรรทัดบนการ์ด`] : [])),
    ...texts.filter((t) => !shown(t.value)).map((t) => `${t.path}: ข้อความที่จะบันทึกไม่ได้อยู่บนการ์ดครบทุกตัว (ใช้ typed / textLine)`),
  ];
}
/**
 * L8 ▸ ข้อเสนอแก้ค่าที่ทุกช่องเท่ากับค่าปัจจุบัน — ทุกช่องที่ส่งมามีบรรทัด "เดิม → ใหม่" (change) และเท่าเดิมทั้งหมด
 *   ช่องที่บอกแค่ว่า "ของใคร/อันไหน" อยู่ใน `covers` ของ target · มีช่องที่ไม่ใช่บรรทัดแบบนี้ = ตัดสินไม่ได้ ปล่อยให้คนดู
 */
export function nothingChanges(input: Readonly<Record<string, unknown>>, lines: readonly HrCardLine[], covers: readonly string[]): boolean {
  const cmp = lines.filter((l) => l.same !== undefined);
  if (!cmp.length || cmp.some((l) => !l.same)) return false;
  const told = new Set([...covers, ...cmp.flatMap((l) => (typeof l.f === "string" ? [l.f] : [...l.f]))]);
  return Object.entries(input).every(([k, v]) => v === undefined || told.has(k));
}

/** ประกอบการ์ด — null = ยาวเกินเพดาน */
export function renderCard(head: readonly string[], lines: readonly HrCardLine[]): string | null {
  const text = cardAll(head, lines);
  return lines.filter((l) => cardText(l.th)).length > HR_CARD_MAX.lines || Array.from(text).length > HR_CARD_MAX.chars ? null : text;
}
function cardAll(head: readonly string[], lines: readonly HrCardLine[]): string {
  const body = lines.map((l) => cardText(l.th)).filter(Boolean);
  const top = [...head.map(cardText).filter(Boolean), ...(body.length ? [`รายละเอียด ${body.length} บรรทัด`] : [])].join(" · ");
  return [top, ...body.map((b) => `- ${b}`)].join("\n");
}
/** ข้อความปฏิเสธเมื่อการ์ดยาวเกิน — บอกว่าเกินเท่าไรและต้องย่อช่องไหน */
export function tooLongTh(head: readonly string[], lines: readonly HrCardLine[]): string {
  const len = (s: string): number => Array.from(s).length;
  const body = lines.map((l) => cardText(l.th)).filter(Boolean);
  const longest = [...body].sort((a, b) => len(b) - len(a))[0] ?? "";
  const size = body.length > HR_CARD_MAX.lines ? `${body.length} บรรทัด จากไม่เกิน ${HR_CARD_MAX.lines}` : `${len(cardAll(head, lines))} ตัวอักษร จากไม่เกิน ${HR_CARD_MAX.chars}`;
  const marks = /[¦␣]|\[U\+/.test(body.join("")) ? " (อักขระที่มองไม่เห็นและช่องว่างที่ติดกันนับด้วย — เอาออกได้)" : "";
  return `รายการนี้ยาวเกินกว่าจะแสดงบนการ์ดยืนยันได้ครบ (${size}) — ย่อช่อง “${longest.split(/[:：]/)[0]!.slice(0, 60)}” ซึ่งยาวสุด ${len(longest)} ตัวอักษร${marks} หรือแบ่งเสนอทีละน้อย หรือทำที่หน้าจอของงานนี้`;
}
