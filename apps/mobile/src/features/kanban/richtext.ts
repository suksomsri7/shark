// รายละเอียดการ์ด: HTML จากเซิร์ฟเวอร์ → ข้อความล้วน (CONTRACT 8.1 — ห้ามเรนเดอร์เป็น HTML) · ล้วน มีข้อสอบ
//   ตอนบันทึก เซิร์ฟเวอร์แปลง "- รายการ" "**หนา**" "*เอียง*" กลับเป็นรูปแบบเดิมให้ (sanitize.ts renderDescription) ⇒ ช่องแก้ต้องใช้เครื่องหมายเดียวกัน ไม่งั้นรูปแบบหาย

const ENTITY: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
function decode(s: string): string {
  return s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,6});/gi, (m, k: string) => {
    if (k[0] !== "#") return ENTITY[k.toLowerCase()] ?? m;
    const n = k[1] === "x" || k[1] === "X" ? Number.parseInt(k.slice(2), 16) : Number.parseInt(k.slice(1), 10);
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
  });
}

const TOKEN = /<(\/?)([a-z][a-z0-9]*)([^<>]*)>|([^<]+|<)/gi; // `<` ที่ไม่ปิดถือเป็นข้อความ (เซิร์ฟเวอร์ล้างเป็น &lt; มาแล้ว)
const hrefOf = (attrs: string | undefined) => decode(/href="([^"]*)"/i.exec(attrs ?? "")?.[1] ?? "");

/** marks = ใส่เครื่องหมายหนา/เอียง (ช่องแก้) */
function toText(html: string, marks: boolean): string {
  const lists: { n: number | null }[] = [];
  let out = "";
  for (const m of html.matchAll(TOKEN)) {
    if (m[4] !== undefined) {
      out += decode(m[4]);
      continue;
    }
    const end = m[1] === "/";
    const tag = m[2]!.toLowerCase();
    if (tag === "br") out += "\n";
    else if (tag === "strong" || tag === "b") out += marks ? "**" : "";
    else if (tag === "em" || tag === "i") out += marks ? "*" : "";
    else if (tag === "li") {
      const top = lists.at(-1);
      if (end) out += out.endsWith("\n") ? "" : "\n";
      else out += `${"  ".repeat(Math.max(0, lists.length - 1))}${top?.n == null ? "-" : `${++top.n}.`} `;
    } else if (tag === "ul" || tag === "ol") {
      if (end) {
        lists.pop();
        if (!lists.length) out += "\n\n";
      } else {
        if (lists.length) out += "\n";
        lists.push({ n: tag === "ol" ? 0 : null });
      }
    } else if (/^(p|h1|h2)$/.test(tag) && end) out += "\n\n";
  }
  return out.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
/** ข้อความในช่องแก้ → HTML ที่เซิร์ฟเวอร์จะเก็บ — สูตรเดียวกับ `renderDescription` (src/lib/modules/kanban/sanitize.ts · ข้อสอบเทียบกับตัวจริง) */
export function toStored(text: string): string {
  const inline = (l: string) =>
    escapeHtml(l)
      .replace(/(https?:\/\/[^\s<]+)/g, (u) => `<a href="${u}" rel="noopener">${u}</a>`)
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*]+)\*/g, "<em>$1</em>");
  return text
    .split(/\n{2,}/)
    .map((para) => {
      const lines = para.split("\n").map((l) => l.trim()).filter(Boolean);
      if (!lines.length) return "";
      if (lines.every((l) => /^[-*]\s+/.test(l))) return `<ul>${lines.map((l) => `<li>${inline(l.replace(/^[-*]\s+/, ""))}</li>`).join("")}</ul>`;
      return `<p>${lines.map(inline).join("<br>")}</p>`;
    })
    .join("");
}
/** สิ่งที่ส่งให้คำสั่งของเซิร์ฟเวอร์ — ข้อความที่มี `<b>` เป็นตัวอักษร ถ้าส่งดิบ เซิร์ฟเวอร์ตีทั้งก้อนเป็น HTML ⇒ แปลงให้ก่อน */
export const outgoing = (text: string): string => (/<[!/a-z]/i.test(text) ? toStored(text) : text);

/** รูปร่างของ HTML แบบเทียบกันได้: ย่อหน้าเป็นแค่ตัวคั่น · b=strong i=em · ช่องว่างซ้ำไม่นับ */
function shape(html: string): string {
  let out = "";
  for (const m of html.matchAll(TOKEN)) {
    const tag = m[2]?.toLowerCase();
    if (!tag) out += decode(m[4]!).replace(/[\u0001-\u0003]/g, "");
    else if (tag === "p") out += "\u0002";
    else if (tag === "br") out += "\u0003";
    else if (/^(h1|h2|ul|ol|li|strong|b|em|i|s|code|a)$/.test(tag)) {
      const name = tag === "b" ? "strong" : tag === "i" ? "em" : tag;
      const edge = /^(h1|h2|ul|ol|li)$/.test(name) ? "\u0002" : ""; // บล็อกคั่นย่อหน้าอยู่แล้ว
      out += `${edge}\u0001${m[1]}${name}${tag === "a" && !m[1] ? ` ${hrefOf(m[3])}` : ""}\u0001${edge}`;
    }
  }
  return out
    .replace(/\s+/g, " ")
    .replace(/ ?([\u0002\u0003]) ?/g, "$1")
    .replace(/[\u0002\u0003]{2,}/g, "\u0002")
    .replace(/^[\u0002\u0003 ]+|[\u0002\u0003 ]+$/g, "");
}

/** แท็กที่เซิร์ฟเวอร์นับเป็น HTML — ชุดเดียวกับ `HTML_TAG` (kanban/sanitize.ts) · `<a@b.co>` `5 < 7` เป็นข้อความ */
const HTML_TAG =
  /<!--|<\/?(?:a|abbr|article|aside|audio|b|base|blockquote|body|br|button|canvas|center|cite|code|dd|del|details|div|dl|dt|em|embed|figure|font|footer|form|frame|frameset|h[1-6]|head|header|hr|html|i|iframe|img|input|ins|label|li|link|main|mark|math|meta|nav|noscript|object|ol|option|p|picture|pre|q|s|script|section|select|small|source|span|strike|strong|style|sub|summary|sup|svg|table|tbody|td|template|textarea|tfoot|th|thead|title|tr|u|ul|video)(?:[\s/][^<>]*)?>/i;

/** HTML → ข้อความสำหรับช่องแก้ · `lossy` = บันทึกจากแอปแล้วรูปแบบบางอย่างจะเปลี่ยนทั้งที่ผู้ใช้ไม่ได้แก้ (รายการมีเลข/ซ้อน หัวข้อ ลิงก์ที่ซ่อนที่อยู่ …) ⇒ ให้อ่านอย่างเดียว */
export function htmlToEditable(html: string | null | undefined): { text: string; lossy: boolean } {
  if (!html) return { text: "", lossy: false };
  // ไม่มีแท็ก = ข้อความที่พิมพ์/ส่งมาดิบ ๆ (งานเข้าจากแชท ระบบอื่น) ไม่มีรูปแบบให้เสีย ⇒ แก้ได้เสมอ
  if (!HTML_TAG.test(html)) return { text: decode(html).replace(/\r\n?/g, "\n").trim(), lossy: false };
  const text = toText(html, true);
  const lossy = shape(toStored(text)) !== shape(html);
  return { text: lossy ? toText(html, false) : text, lossy };
}

/** ข้อความในช่องแก้ → ข้อความที่แสดง (เอาเครื่องหมายหนา/เอียงออก) */
export const plainOf = (text: string): string => text.replace(/\*\*([^*\n]+)\*\*/g, "$1").replace(/\*([^*\n]+)\*/g, "$1");

/** `@[ชื่อ](userId)` ในความเห็น */
const MENTION = /@\[([^\]\n]{1,200})\]\([^()\s]{1,60}\)/g;
/** ความเห็น → ข้อความในช่องแก้ (คนที่ถูกเรียกเห็นเป็น "@ชื่อ" ไม่ใช่รหัส) */
export const commentToEdit = (body: string): string => body.replace(MENTION, "@$1");
/** ตัวที่ต่อจากชื่อแล้วทำให้กลายเป็นคำอื่น (อักษร สระ วรรณยุกต์ ตัวเลข) */
const WORD = /[\p{L}\p{M}\p{N}_]/u;
/** ข้อความในช่องแก้ → ที่ส่ง: "@ชื่อ" ที่มีอยู่เดิมกลับเป็นการเรียกคนเดิม
 *  - ไม่ได้แก้ = ข้อความเดิมทุกตัว
 *  - อยู่ในส่วนต้น/ท้ายที่ไม่ถูกแตะ = คนเดิมแน่นอน (ภาษาไทยเขียนติดกันได้ "@สมชายช่วยดู")
 *  - อยู่ในส่วนที่แก้ = ต้องจบคำหลังชื่อ ("@สมหญิง" ไม่ใช่ "@สม" + "หญิง")
 *  - ชื่อเดียวกันหลายคน = จับคู่ตามลำดับ และเฉพาะเมื่อยังมีครบจำนวนเดิม
 *  🔴 ไม่แน่ใจ = เหลือเป็นข้อความธรรมดา (ไม่เรียกใคร) ดีกว่าเรียกผิดคน */
export function commentFromEdit(text: string, body: string): string {
  const old = commentToEdit(body);
  if (text.trim() === old.trim()) return body;
  const marks: { name: string; mark: string; at: number }[] = [];
  let cut = 0; // ตำแหน่งในข้อความที่แสดง = ตำแหน่งจริง − ส่วนที่ซ่อน
  for (const m of body.matchAll(MENTION)) {
    marks.push({ name: `@${m[1]}`, mark: m[0], at: m.index - cut });
    cut += m[0].length - m[1]!.length - 1;
  }
  if (!marks.length) return text;
  let head = 0;
  while (head < old.length && head < text.length && old[head] === text[head]) head++;
  let tail = 0;
  while (tail < old.length - head && tail < text.length - head && old[old.length - 1 - tail] === text[text.length - 1 - tail]) tail++;
  const names = [...new Set(marks.map((m) => m.name))].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const find = new RegExp(names.join("|"), "g");
  const count = (s: string, name: string) => [...s.matchAll(find)].filter((m) => m[0] === name).length;
  const nth = new Map<string, number>();
  return text.replace(find, (name, at: number) => {
    const same = marks.filter((m) => m.name === name);
    const k = nth.get(name) ?? 0;
    nth.set(name, k + 1);
    const end = at + name.length;
    const ends = !WORD.test(text[end] ?? "");
    const inHead = same.some((m) => m.at === at) && (end < head || (end === head && ends));
    const inTail = at >= text.length - tail && same.some((m) => m.at === at - text.length + old.length);
    if (!inHead && !inTail && !ends) return name;
    if (new Set(same.map((m) => m.mark)).size === 1) return same[0]!.mark;
    return count(old, name) === same.length && count(text, name) === same.length ? same[k]!.mark : name;
  });
}

export type BodyPart = { text: string; mention: boolean };
/** ความเห็น: `@[ชื่อ](userId)` → "@ชื่อ" ตัวหนา */
export function commentParts(body: string): BodyPart[] {
  const parts: BodyPart[] = [];
  let at = 0;
  for (const m of body.matchAll(MENTION)) {
    if (m.index > at) parts.push({ text: body.slice(at, m.index), mention: false });
    parts.push({ text: `@${m[1]}`, mention: true });
    at = m.index + m[0].length;
  }
  if (at < body.length) parts.push({ text: body.slice(at), mention: false });
  return parts;
}
