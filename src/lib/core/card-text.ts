// card-text.ts — ข้อความจากผู้เรียก (AI ภายนอก · คนกรอก · ชื่อในฐาน) ที่ไปอยู่บนการ์ดยืนยัน (pure · ทุกโมดูลใช้ตัวเดียวกัน)
//   ทำไม: การ์ดเป็นข้อความหลายบรรทัดที่เซิร์ฟเวอร์สร้าง ("สาขา: …" "ยอด: …") — ค่าที่ขึ้นบรรทัดเองหรือสลับทิศตัวอักษรได้ = ปลอมบรรทัดของเซิร์ฟเวอร์ได้
//   กติกา: ขึ้นบรรทัดทุกแบบ → " ⏎ " (คนอ่านยังเห็นว่ามีการขึ้นบรรทัด) · อักขระควบคุม กลับทิศ และล่องหน = ตัดทิ้ง · ค่าที่บันทึกจริง (payload) ไม่ถูกแตะ

const NEWLINES = /[ \t]*(?:[\n\r\v\f\u0085\u2028\u2029][ \t]*)+/g;
const HIDDEN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u061c\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g;
const MARK = "⏎";

/** ค่าหนึ่งค่า → บรรทัดเดียวที่ปลอมบรรทัด/ซ่อนอักขระไม่ได้ */
export function cardText(v: unknown): string {
  if (v === null || v === undefined) return "";
  return String(v).trim().replace(NEWLINES, ` ${MARK} `).replace(/\t/g, " ").replace(HIDDEN, "");
}

/** template literal ของคำสรุปบรรทัดเดียว: ทุกค่าที่แทรกผ่าน `cardText` (ข้อความของเราเองไม่ถูกแตะ) */
export function card(strings: TemplateStringsArray, ...values: unknown[]): string {
  return strings.reduce((out, s, i) => out + s + (i < values.length ? cardText(values[i]) : ""), "");
}

/** ข้อความทุกก้อนใน payload (ทุกชั้น) ที่มีการขึ้นบรรทัด */
function multilineValues(v: unknown, out: Set<string>, depth = 0): void {
  if (depth > 12) return;
  if (typeof v === "string") {
    if (/[\n\r]/.test(v)) out.add(v);
  } else if (Array.isArray(v)) for (const x of v) multilineValues(x, out, depth + 1);
  else if (v && typeof v === "object") for (const x of Object.values(v)) multilineValues(x, out, depth + 1);
}

/**
 * ตาข่ายสุดท้ายก่อนบันทึกข้อเสนอ (proposals.createProposal): ตัดอักขระซ่อนทั้งใบ + รอยขึ้นบรรทัดที่มาจากค่าใน payload → " ⏎ "
 *   ครอบเครื่องมือที่ต่อค่าลงสรุปตรง ๆ (รวมค่าที่ถูกตัดท้าย) — บรรทัดที่เซิร์ฟเวอร์ต่อเองคงเดิม
 */
export function safeCardSummary(summary: string, payload: unknown): string {
  let s = summary.replace(/\r\n?|[\u0085\u2028\u2029]/g, "\n").replace(HIDDEN, "");
  const values = new Set<string>();
  multilineValues(payload, values);
  const done = new Set<string>(); // คู่บรรทัดเดิมทำครั้งเดียว (ค่าหมื่นบรรทัดซ้ำกันไม่ถ่วงเครื่อง)
  for (const raw of values) {
    const lines = raw.replace(/\r\n?|[\u0085\u2028\u2029]/g, "\n").replace(HIDDEN, "").split("\n").map((l) => l.trim()).filter(Boolean);
    for (let i = 0; i + 1 < lines.length; i++) {
      const [a, b] = [lines[i]!.slice(-24), lines[i + 1]!.slice(0, 2)];
      if (done.has(`${a}\n${b}`)) continue;
      done.add(`${a}\n${b}`);
      for (let at = s.indexOf(a); at >= 0; at = s.indexOf(a, at + 1)) {
        const end = at + a.length;
        const gap = /^[ \t]*(?:\n[ \t]*)+/.exec(s.slice(end))?.[0];
        if (gap && s.startsWith(b, end + gap.length)) s = `${s.slice(0, end)} ${MARK} ${s.slice(end + gap.length)}`;
      }
    }
  }
  return s;
}
