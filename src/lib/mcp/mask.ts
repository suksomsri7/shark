// mask.ts — ปิดบังข้อมูลส่วนบุคคลก่อนเก็บลงบันทึกการเรียก MCP / เรื่องแจ้งทีม Leka (Leka MCP phase 1)
//
// ประกอบจากของเดิมทั้งหมด (ไม่มีกติกาชุดใหม่):
//   • `anonymize` (ai/dataset.ts) — อีเมล → <EMAIL> · เบอร์ 0xxxxxxxxx → <PHONE>
//   • `crmApi.maskPiiDeep` — เบอร์/อีเมลในรูปอื่น ๆ (ตัวเดียวกับผลเครื่องมือของผู้ช่วย)
//   • ตัวเลขติดกัน ≥ 9 หลัก (มีขีด/เว้นวรรคคั่นได้) → เหลือ 2 ตัวท้าย (กติกาเดียวกับ maskToolOutput ใน ai/tools.ts · เลขบัตร 13 หลัก · เลขบัญชี)
//   • `isPiiKey` (ai/pii-keys.ts) + ชื่อ/ที่อยู่/วันเกิด/หมายเหตุ — ค่าในฟิลด์เหล่านี้ถูกแทนด้วย "[ปิดบัง]" ทั้งก้อน
//   • `findContactData` (ai/contact-data.ts) — ด่านสุดท้าย: ยังเจอข้อมูลติดต่อ = ตัดตัวเลขทิ้งทั้งหมด
import { anonymize } from "@/lib/ai/dataset";
import { isPiiKey } from "@/lib/ai/pii-keys";
import { findContactData } from "@/lib/ai/contact-data";
import { crmApi } from "@/lib/modules/crm";

const LONG_DIGITS = /\d(?:[\s\-./]?\d){8,}/g;
/** ตัวเลขยาว ≥ 9 หลัก → •••••••12 */
export function maskLongDigits(v: string): string {
  return v.replace(LONG_DIGITS, (m) => {
    const d = m.replace(/\D/g, "");
    return `${"•".repeat(Math.max(0, d.length - 2))}${d.slice(-2)}`;
  });
}

/** ชื่อฟิลด์ที่ถือว่าเป็นข้อมูลของบุคคล (ทั้งก้อนถูกแทน) */
const PERSONAL_KEY_RE = /(^|_)(name|firstName|lastName|fullName|displayName|customerName|contactName|address|addr|birth|birthday|dob|note|notes|ชื่อ|ที่อยู่|วันเกิด)$/i;
export function isPersonalKey(k: string): boolean {
  return isPiiKey(k) || PERSONAL_KEY_RE.test(k);
}
export const REDACTED = "[ปิดบัง]";

/** ข้อความอิสระ → ปิดอีเมล/เบอร์/ตัวเลขยาว · ยังเจอข้อมูลติดต่อ = ตัดตัวเลขทั้งหมด */
export function maskText(s: string): string {
  let out = maskLongDigits(String(crmApi.maskPiiDeep(anonymize(String(s ?? "")))));
  if (findContactData(out).length > 0) out = out.replace(/[0-9๐-๙０-９]/g, "•");
  return out;
}

/** ปิดบังลึกในทุก string ของค่า (object/array ซ้อนได้) · ฟิลด์ส่วนบุคคล = แทนทั้งก้อน */
export function maskDeep(v: unknown, key = "", depth = 0): unknown {
  if (depth > 8) return "[…]";
  if (key && isPersonalKey(key) && v !== null && v !== undefined && v !== "") return REDACTED;
  if (typeof v === "string") return maskText(v);
  if (typeof v === "number") return Math.abs(v) >= 1e8 ? maskLongDigits(String(v)) : v;
  if (Array.isArray(v)) return v.slice(0, 50).map((x) => maskDeep(x, key, depth + 1));
  if (v && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v as Record<string, unknown>).slice(0, 100)) out[k] = maskDeep(x, k, depth + 1);
    return out;
  }
  return v;
}

/** อาร์กิวเมนต์ที่ปิดบังแล้ว พร้อมเพดานขนาด (เกิน = เก็บเป็นข้อความตัดท้าย) */
export function maskArgsForLog(args: unknown, maxBytes = 2048): unknown {
  const masked = maskDeep(args ?? {});
  const text = JSON.stringify(masked) ?? "{}";
  if (Buffer.byteLength(text, "utf8") <= maxBytes) return masked;
  let cut = text.slice(0, maxBytes);
  while (Buffer.byteLength(cut, "utf8") > maxBytes - 32) cut = cut.slice(0, -16);
  return { _truncated: true, preview: cut };
}

/** ข้อความสั้น (intent ฯลฯ) ปิดบังแล้วตัดตามเพดาน */
export function maskShort(s: unknown, max: number): string | null {
  if (typeof s !== "string") return null;
  const t = maskText(s.replace(/\s+/g, " ").trim()).slice(0, max);
  return t || null;
}
