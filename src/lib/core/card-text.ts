// card-text.ts — ข้อความจากผู้เรียก (AI ภายนอก · คนกรอก · ชื่อในฐาน) ที่ไปอยู่บนการ์ดยืนยัน (pure · ทุกโมดูลใช้ตัวเดียวกัน)
//   ทำไม: การ์ดเป็นข้อความหลายบรรทัดที่เซิร์ฟเวอร์สร้าง ("สาขา: …" "ยอด: …") — ค่าที่ขึ้นบรรทัดเองหรือสลับทิศตัวอักษรได้ = ปลอมบรรทัดของเซิร์ฟเวอร์ได้
//   กติกา: ขึ้นบรรทัดทุกแบบ → " ⏎ " (คนอ่านยังเห็นว่ามีการขึ้นบรรทัด) · ช่องว่างต่อเนื่อง (รวมแท็บ/ช่องว่างกว้าง) เหลือช่องเดียว ·
//     อักขระควบคุม กลับทิศ และล่องหน = ตัดทิ้ง · ค่าที่บันทึกจริง (payload) ไม่ถูกแตะ
//   🔴 H2-R3 (ก2): ทุก regex ในไฟล์นี้เป็นชุดอักขระเดียวต่อครั้ง (ไม่ซ้อนตัวนับ) — เวลาโตตามความยาวเท่านั้น (เดิม 80,000 ช่องว่าง = 10 วินาที)

/** ตัวขึ้นบรรทัดทุกชนิด: LF CR VT FF NEL LS PS */
const NEWLINE = /[\n\r\v\f\u0085\u2028\u2029]/;
/** ตัวขึ้นบรรทัดที่เซิร์ฟเวอร์ไม่เคยใช้เอง (เซิร์ฟเวอร์ต่อบรรทัดด้วย \n เท่านั้น) */
const FOREIGN_NEWLINES = /[\r\v\f\u0085\u2028\u2029]+/g;
const HIDDEN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b-\u200f\u2028-\u202e\u2060-\u2069\u2800\u3164\ufe0f\ufeff]/g;
const SPACES = /\s+/g;
const MARK = "⏎";

/** เพดานต่อค่า (ชื่อ เหตุผล รหัส ฯลฯ) · เนื้อหาที่คนอนุมัติต้องอ่านทั้งหมดใช้ `cardBody` */
export const CARD_VALUE_MAX = 2_000;
/** เพดานของเนื้อหา (บทความ · ข้อความที่จะส่ง) */
export const CARD_TEXT_MAX = 20_000;

function oneLine(v: unknown, max: number): string {
  if (v === null || v === undefined) return "";
  let s = String(v);
  let cut = "";
  if (s.length > max) {
    cut = `… (ตัดไว้ อีก ${(s.length - max).toLocaleString("th-TH")} ตัวอักษร)`;
    const end = s.charCodeAt(max - 1);
    s = s.slice(0, end >= 0xd800 && end <= 0xdbff ? max - 1 : max); // ไม่ผ่ากลางอักขระคู่
  }
  return s.split(NEWLINE).map((line) => line.replace(HIDDEN, "").replace(SPACES, " ").trim()).filter(Boolean).join(` ${MARK} `) + cut;
}

/** ค่าหนึ่งค่า → บรรทัดเดียวที่ปลอมบรรทัด/ซ่อนอักขระไม่ได้ · ยาวเกินเพดาน = ตัดก่อนแล้วบอกว่าตัด (รับอาร์กิวเมนต์เดียว — ใช้กับ `.map` ได้) */
export const cardText = (v: unknown): string => oneLine(v, CARD_VALUE_MAX);

/** เนื้อหายาวที่คนอนุมัติต้องอ่านครบ (เพดานสูง) */
export const cardBody = (v: unknown): string => oneLine(v, CARD_TEXT_MAX);

/** template literal ของคำสรุปบรรทัดเดียว: ทุกค่าที่แทรกผ่าน `cardText` (ข้อความของเราเองไม่ถูกแตะ) */
export function card(strings: TemplateStringsArray, ...values: unknown[]): string {
  return strings.reduce((out, s, i) => out + s + (i < values.length ? cardText(values[i]) : ""), "");
}

/** ข้อความทุกก้อนใน payload (ทุกชั้น) ที่มีการขึ้นบรรทัด */
function multilineValues(v: unknown, out: Set<string>, depth = 0): void {
  if (depth > 12) return;
  if (typeof v === "string") {
    if (NEWLINE.test(v)) out.add(v);
  } else if (Array.isArray(v)) for (const x of v) multilineValues(x, out, depth + 1);
  else if (v && typeof v === "object") for (const x of Object.values(v)) multilineValues(x, out, depth + 1);
}

/** ตัดช่องว่างและเครื่องหมายขึ้นบรรทัดที่หัว/ท้าย (ค่าที่ผสมตัวขึ้นบรรทัดหลายแบบติดกันยังจับคู่รอยต่อได้) */
function bare(s: string): string {
  let a = 0;
  let b = s.length;
  const skip = (ch: string) => ch === MARK || ch.trim() === "";
  while (a < b && skip(s[a]!)) a++;
  while (b > a && skip(s[b - 1]!)) b--;
  return s.slice(a, b);
}

const TAIL = 24;
const HEAD = 2;

/**
 * ตาข่ายสุดท้ายก่อนบันทึกข้อเสนอ (proposals.createProposal): ตัดอักขระซ่อนทั้งใบ + รอยขึ้นบรรทัดที่มาจากค่าใน payload → " ⏎ "
 *   ครอบเครื่องมือที่ต่อค่าลงสรุปตรง ๆ (รวมค่าที่ถูกตัดท้าย) — บรรทัดที่เซิร์ฟเวอร์ต่อเองคงเดิม ·
 *   ตัวขึ้นบรรทัดที่ไม่ใช่ \n มาจากค่าเสมอ ⇒ เป็น " ⏎ " ทันที ·
 *   `linesBuilt` = ผู้สร้างทำทุกค่าเป็นบรรทัดเดียวแล้ว (cardText/cardBody) ⇒ ทุก \n เป็นของเซิร์ฟเวอร์ ไม่ต่อบรรทัดเลย —
 *     ไม่งั้นค่าที่พิมพ์ให้ตรงกับรอยต่อ (ท้ายบรรทัดหัว + ขึ้นบรรทัด + หัวบรรทัดชื่อลูกค้า) กลืนบรรทัดชื่อเป้าหมายจริงได้
 */
export function safeCardSummary(summary: string, payload: unknown, linesBuilt = false): string {
  const clean = (s: string) => s.replace(/\r\n/g, "\n").replace(FOREIGN_NEWLINES, ` ${MARK} `).replace(HIDDEN, "");
  const rows = clean(summary).split("\n");
  if (rows.length === 1 || linesBuilt) return rows.join("\n");
  const values = new Set<string>();
  multilineValues(payload, values);
  // รอยต่อที่มาจากค่า: ท้ายบรรทัดบน (≤ 24 ตัว) + หัวบรรทัดล่าง (≤ 2 ตัว)
  const joints = new Set<string>();
  for (const raw of values) {
    let prev = "";
    for (const part of raw.split(NEWLINE)) {
      const line = bare(part.replace(HIDDEN, ""));
      if (!line) continue;
      if (prev) joints.add(`${prev.slice(-TAIL)}\n${line.slice(0, HEAD)}`);
      prev = line;
    }
  }
  if (joints.size === 0) return rows.join("\n");
  const lens = [...new Set([...joints].map((j) => j.indexOf("\n")))]; // ความยาวท้ายบรรทัดที่มีจริง (ไม่ลองทุกความยาว)
  const joined = (above: string, below: string): boolean => lens.some((n) => n <= above.length && (joints.has(`${above.slice(-n)}\n${below.slice(0, 1)}`) || joints.has(`${above.slice(-n)}\n${below.slice(0, HEAD)}`)));
  // บรรทัดผลลัพธ์แต่ละบรรทัด = ชิ้นที่ต่อกันด้วยเครื่องหมาย (ต่อครั้งเดียวตอนจบ — ข้อความหมื่นบรรทัดไม่ช้ากำลังสอง)
  const out: string[][] = [];
  let above = "";
  let blanks = 0;
  for (const row of rows) {
    const text = bare(row);
    if (!text) {
      blanks++;
      continue;
    }
    if (above && joined(above, text)) out[out.length - 1]!.push(text);
    else {
      for (let i = 0; i < blanks; i++) out.push([""]);
      out.push([row]);
    }
    above = text.slice(-TAIL);
    blanks = 0;
  }
  return out.map((parts) => parts.join(` ${MARK} `)).join("\n");
}
