// mask.ts — ปิดบังข้อมูลส่วนบุคคลก่อนเก็บลงบันทึกการเรียก MCP / เรื่องแจ้งทีม Leka (Leka MCP phase 1)
//
// ประกอบจากของเดิมทั้งหมด (ไม่มีกติกาชุดใหม่):
//   • `anonymize` (ai/dataset.ts) — อีเมล → <EMAIL> · เบอร์ 0xxxxxxxxx → <PHONE>
//   • `crmApi.maskPiiDeep` — เบอร์/อีเมลในรูปอื่น ๆ (ตัวเดียวกับผลเครื่องมือของผู้ช่วย)
//   • ตัวเลขติดกัน ≥ 9 หลัก (มีขีด/เว้นวรรคคั่นได้) → เหลือ 2 ตัวท้าย (กติกาเดียวกับ maskToolOutput ใน ai/tools.ts · เลขบัตร 13 หลัก · เลขบัญชี)
//   • `isPiiKey` (ai/pii-keys.ts) + ชื่อ/ที่อยู่/วันเกิด/หมายเหตุ (ตัดสินจากท้ายชื่อฟิลด์) — ค่าในฟิลด์เหล่านี้ถูกแทนด้วย "[ปิดบัง]" ทั้งก้อน
//   • ฟิลด์ข้อความอิสระ (q · query · body · message · title …) — เก็บแค่ "[ข้อความ N ตัว]" (รอบแก้ MCP 19 ธ.ค. · B2)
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

/**
 * ชื่อฟิลด์ที่ถือว่าเป็นข้อมูลของบุคคล (ค่าทั้งก้อนถูกแทนด้วย "[ปิดบัง]") — ตัดสินจาก "ท้ายชื่อ" แบบไม่สนตัวพิมพ์ (studentName · guestName · shippingAddress · billingAddr …)
 *   ชื่อที่ลงท้ายด้วย name แต่ไม่ใช่ชื่อคน = NON_PERSONAL_NAME_KEYS (ไล่จากชื่อพารามิเตอร์จริงของทะเบียนเครื่องมือ 19 ธ.ค. — ดูรายงานรอบแก้ MCP)
 *   ชื่อที่ไม่แน่ใจ (name เปล่า · accountName/payAccountName = ชื่อเจ้าของบัญชีธนาคาร · vendorName/legalName = อาจเป็นบุคคลธรรมดา) = ปิดบังไว้ก่อน
 */
const PERSONAL_SUFFIX_RE = /(name|address|addr|addressline|notes?|ชื่อ|ที่อยู่|วันเกิด|หมายเหตุ)$/i;
/** HRAPI-5-FIX (F3) ▸ พิกัด (ตำแหน่งร้าน/คน) — ชื่อช่องตรงตัว ไม่สนตัวพิมพ์ ◂ */
const COORDINATE_RE = /^(center|shop|site)?_?(lat|lng|lon|long|latitude|longitude)$/i;
const PERSONAL_PREFIX_RE = /^(birth|dob)/i;
const PERSONAL_EXACT = new Set(["customer", "buyer", "payer", "recipient", "contactperson", "guest", "student", "allergies", "dob"]);
export const NON_PERSONAL_NAME_KEYS = new Set(
  [
    "unitName", "serviceName", "productName", "itemName", "boardName", "columnName", "channelName", "categoryName", "skillName", "fileName",
    "assetName", "bankName", "payBankName", "branchName", "className", "courseName", "eventName", "orgName", "rewardName", "roomTypeName",
    "systemName", "tableName", "typeName", "deptName",
  ].map((k) => k.toLowerCase()),
);
export function isPersonalKey(k: string): boolean {
  if (isPiiKey(k) || COORDINATE_RE.test(k)) return true;
  const low = String(k ?? "").toLowerCase();
  if (NON_PERSONAL_NAME_KEYS.has(low)) return false;
  return PERSONAL_EXACT.has(low) || PERSONAL_PREFIX_RE.test(k) || PERSONAL_SUFFIX_RE.test(k);
}
/** ฟิลด์ข้อความอิสระ (คำค้น · เนื้อความ · หัวเรื่อง) — เก็บแค่ความยาว ไม่เก็บเนื้อ (ชื่อคนมักปนอยู่ในข้อความ) */
export const FREE_TEXT_KEYS = new Set(
  ["q", "query", "search", "keyword", "keywords", "body", "bodyHtml", "content", "contentContains", "message", "text", "details", "detail", "summary", "title", "subject", "description", "memo", "comment", "question", "instruction"].map((k) => k.toLowerCase()),
);
/** HRAPI-0 รอบแก้ (F3) ▸ เหตุผล/หมายเหตุ/อาการ (ใบลา · แก้เวลา · โอที · พ้นสภาพ …) อาจเป็นเรื่องสุขภาพ — เก็บแค่ความยาว ◂ */
const REASON_RE = /(reason|remarks?|symptoms?|comments?)$/i;
export function isFreeTextKey(k: string): boolean {
  return FREE_TEXT_KEYS.has(String(k ?? "").toLowerCase()) || REASON_RE.test(String(k ?? "")); // HRAPI-0 รอบแก้ (F3) ◂
}
/** ป้ายแทนเนื้อข้อความอิสระ */
export const textMarker = (s: string) => `[ข้อความ ${[...s].length} ตัว]`;
export const REDACTED = "[ปิดบัง]";

/** ข้อความอิสระ → ปิดอีเมล/เบอร์/ตัวเลขยาว · ยังเจอข้อมูลติดต่อ = ตัดตัวเลขทั้งหมด */
export function maskText(s: string): string {
  // ตัวเลขยาวก่อน (เดิม anonymize จับ "0xxxxxxxxx" กลางเลขบัตร 13 หลักก่อน ⇒ เหลือ "11<PHONE>6" · เบอร์มีขีดเหลือ 3 ตัวท้าย)
  let out = String(crmApi.maskPiiDeep(anonymize(maskLongDigits(String(s ?? "")))));
  if (findContactData(out).length > 0) out = out.replace(/[0-9๐-๙０-９]/g, "•");
  return out;
}

/** ปิดบังลึกในทุก string ของค่า (object/array ซ้อนได้) · ฟิลด์ส่วนบุคคล = แทนทั้งก้อน */
export function maskDeep(v: unknown, key = "", depth = 0): unknown {
  if (depth > 8) return "[…]";
  if (key && isPersonalKey(key) && v !== null && v !== undefined && v !== "") return REDACTED;
  if (typeof v === "string") return key && isFreeTextKey(key) ? textMarker(v) : maskText(v);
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
