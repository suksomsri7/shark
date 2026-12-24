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

/** HTML → ข้อความสำหรับช่องแก้ · `lossy` = มีรูปแบบที่บันทึกจากแอปแล้วจะหาย (หัวข้อ ขีดฆ่า ลิงก์ที่ซ่อนที่อยู่) */
export function htmlToEditable(html: string | null | undefined): { text: string; lossy: boolean } {
  if (!html) return { text: "", lossy: false };
  let lossy = /<(h1|h2|s|code)[\s>]/i.test(html);
  let href: string | null = null;
  let linkText = "";
  let out = "";
  const put = (s: string) => {
    out += s;
    if (href !== null) linkText += s;
  };
  // ตัดเป็นแท็กกับข้อความ · `<` ที่ไม่ปิดถือเป็นข้อความ (เซิร์ฟเวอร์ล้างเป็น &lt; มาแล้ว)
  for (const m of html.matchAll(/<(\/?)([a-z][a-z0-9]*)([^<>]*)>|([^<]+|<)/gi)) {
    if (m[4] !== undefined) {
      put(decode(m[4]));
      continue;
    }
    const end = m[1] === "/";
    switch (m[2]!.toLowerCase()) {
      case "br":
        put("\n");
        break;
      case "strong":
      case "b":
        put("**");
        break;
      case "em":
      case "i":
        put("*");
        break;
      case "li":
        put(end ? "\n" : "- ");
        break;
      case "p":
      case "h1":
      case "h2":
      case "ul":
      case "ol":
        if (end) put("\n\n");
        break;
      case "a":
        if (!end) {
          href = decode(/href="([^"]*)"/i.exec(m[3] ?? "")?.[1] ?? "");
          linkText = "";
        } else {
          if (href && href !== linkText.trim()) lossy = true;
          href = null;
        }
        break;
    }
  }
  return { text: out.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim(), lossy };
}

/** ข้อความในช่องแก้ → ข้อความที่แสดง (เอาเครื่องหมายหนา/เอียงออก) */
export const plainOf = (text: string): string => text.replace(/\*\*([^*\n]+)\*\*/g, "$1").replace(/\*([^*\n]+)\*/g, "$1");

export type BodyPart = { text: string; mention: boolean };
/** ความเห็น: `@[ชื่อ](userId)` → "@ชื่อ" ตัวหนา */
export function commentParts(body: string): BodyPart[] {
  const parts: BodyPart[] = [];
  let at = 0;
  for (const m of body.matchAll(/@\[([^\]\n]{1,200})\]\([^()\s]{1,60}\)/g)) {
    if (m.index > at) parts.push({ text: body.slice(at, m.index), mention: false });
    parts.push({ text: `@${m[1]}`, mention: true });
    at = m.index + m[0].length;
  }
  if (at < body.length) parts.push({ text: body.slice(at), mention: false });
  return parts;
}
