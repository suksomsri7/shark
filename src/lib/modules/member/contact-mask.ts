// contact-mask.ts — ปิดบังช่องทางติดต่อของสมาชิกที่คนดูเห็นได้เพราะสวิตช์ "เห็นทุกสาขา" เท่านั้น (native M5a-ตาม · มติเจ้าของ 24 ธ.ค. "ปิดบังเสมอ")
//
// 🔴 รูปปิดบัง: เบอร์ = `maskStrangerPhone` (ท้ายไม่เกิน 4 หลักและไม่เกินครึ่ง) · id/บัญชี = `maskExternalId` · อีเมล = •••@โดเมน (เท่าข้อความแชท) · ลิงก์บัญชี = เหลือชื่อเว็บ
//    `maskPhone` = รูปเดิมของคนสาขาตัวเอง/สวิตช์ปิด/หน้าขาย — ห้ามใช้กับคนสาขาอื่น
// 🔴 ไม่มีชนิดฟิลด์ "เบอร์/อีเมล" ในระบบ (ร้านใช้ข้อความ/ตัวเลข) ⇒ ดูจากทั้งชื่อฟิลด์และรูปของค่า — โน้ตที่มีเบอร์ปนอยู่ก็ต้องปิดส่วนนั้น
// ไฟล์ปลายทาง: ไม่แตะฐาน ไม่ import บริการของโมดูล

import { replaceEmailsInText } from "@/lib/core/linear-text";
import { maskExternalId } from "./api/serialize";

/** เบอร์แบบปิดบัง — เห็นต้น 3 ท้าย 4 พอให้ยืนยันตัวตนที่หน้าร้าน ไม่พอให้เอาไปโทรหา */
export function maskPhone(phone: string | null | undefined): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (digits.length < 7) return "xxx-xxx-xxxx";
  return `${digits.slice(0, 3)}-xxx-${digits.slice(-4)}`;
}

/**
 * เบอร์ของสมาชิกที่คนดูเห็นเพราะสวิตช์เท่านั้น — เห็นแค่ท้าย และไม่เกินครึ่งของเบอร์: ≥ 10 หลัก = 4 · 8–9 = 3 · 7 = 2 · สั้นกว่านั้น = ปิดหมด
 * (`maskPhone` เปิดต้น 3 ท้าย 4 ⇒ เบอร์ 7 หลักไม่ถูกปิดเลย และเบอร์มือถือเหลือให้เดาแค่ 3 หลัก) · ไม่บอกความยาวเบอร์
 */
export function maskStrangerPhone(phone: string | null | undefined): string {
  const d = latin(phone ?? "").replace(/\D/g, "");
  const tail = d.length >= 10 ? 4 : d.length >= 8 ? 3 : d.length === 7 ? 2 : 0;
  return `xxx-xxx-${(tail ? d.slice(-tail) : "").padStart(4, "x")}`;
}

/** เลขไทยเป็นเลขอารบิก — แทนตัวต่อตัว ตำแหน่งในข้อความไม่เลื่อน */
export const latin = (s: string): string => s.replace(/[\u0e50-\u0e59]/g, (c) => String(c.charCodeAt(0) - 0x0e50));

/** ลิงก์ที่ปลายทางคือบัญชีของคน (ไลน์ · เฟซบุ๊ก/เมสเซนเจอร์ · IG · WhatsApp · Telegram) — เหลือแค่ชื่อเว็บ */
const PROFILE_LINK = /(?<![\w.-])((?:https?:\/\/)?(?:[\w-]{1,30}\.){0,3}(?:line\.me|lin\.ee|facebook\.com|fb\.com|fb\.me|m\.me|messenger\.com|instagram\.com|instagr\.am|ig\.me|wa\.me|whatsapp\.com|t\.me)\/)[^\s"'<>]+/gi;

/** เลข ≥ 9 หลัก มีวรรค/ขีด/จุด/วงเล็บ/ทับ/ขีดล่าง/ลูกน้ำคั่นได้ */
const PHONE_IN_TEXT = /\+?\d(?:[\s().,/_\u2010-\u2015-]{0,3}\d){8,}/g;
/** วันที่ (ปี ค.ศ./พ.ศ. 4 หลัก · มีเวลาต่อท้ายได้) · ยอดเงินคั่นลูกน้ำครบหลัก · ยอดเงินมีสตางค์ — ไม่ใช่เบอร์ และห้ามไปรวมกับเลขข้างเคียง */
const YEAR = "(?:19|2[0-6])\\d{2}";
const DAY_MONTH = "(?:0?[1-9]|[12]\\d|3[01])[-/.](?:0?[1-9]|1[0-2])";
const MONTH_DAY = "(?:0?[1-9]|1[0-2])[-/.](?:0?[1-9]|[12]\\d|3[01])";
const NOT_PHONE = new RegExp(
  `(?<![\\d+.,_/\\u2010-\\u2015-])(?:(?:${YEAR}[-/.]${MONTH_DAY}|${DAY_MONTH}[-/.]${YEAR})(?:[T ,]{1,2}\\d{1,2}[:.]\\d{2}(?:[:.]\\d{2})?)?|[1-9]\\d{0,2}(?:,\\d{3})+(?:\\.\\d{1,2})?|[1-9]\\d{3,}\\.\\d{1,2})(?![\\d_/\\u2010-\\u2015-]|[.,]\\d)`,
  "g",
);

/** ชุดเลขสั้น ๆ (ไซซ์ 10 12 14 16 18 · ห้อง 101/102/103) — เบอร์ไทยขึ้นต้น 0 เบอร์ต่างประเทศมี + จึงไม่เข้าเกณฑ์นี้ */
function isShortList(run: string): boolean {
  if (/^[+0]/.test(run)) return false;
  const groups = run.split(/\D+/).filter(Boolean);
  return groups.length >= 3 && (groups.every((g) => g.length <= 2) || (/^[\d/,]+$/.test(run) && groups.every((g) => g.length <= 3)));
}

/** ปิดเลขที่เป็นเบอร์ในช่วงข้อความ `raw` · `norm` = ข้อความเดียวกันที่เลขไทยเป็นอารบิกแล้ว (ยาวเท่ากัน) — ส่วนที่ไม่ปิดคืนตัวเดิม */
function maskRuns(raw: string, norm: string): string {
  let out = "";
  let last = 0;
  for (const m of norm.matchAll(PHONE_IN_TEXT)) {
    if (isShortList(m[0])) continue;
    out += raw.slice(last, m.index) + maskStrangerPhone(m[0]);
    last = m.index + m[0].length;
  }
  return out + raw.slice(last);
}

function maskText(text: string): string {
  const raw = replaceEmailsInText(text, (e) => `•••@${e.split("@")[1] ?? ""}`).replace(PROFILE_LINK, "$1•••");
  const norm = latin(raw);
  let out = "";
  let last = 0;
  for (const m of norm.matchAll(NOT_PHONE)) {
    out += maskRuns(raw.slice(last, m.index), norm.slice(last, m.index)) + raw.slice(m.index, m.index + m[0].length);
    last = m.index + m[0].length;
  }
  return out + maskRuns(raw.slice(last), norm.slice(last));
}

/** ทั้งข้อความคือเบอร์ (≥ 7 หลัก): ชื่อของคนที่สมัครด้วยเบอร์อย่างเดียว — เบอร์บ้าน/ต่างประเทศสั้นกว่า 9 หลักก็นับ */
const WHOLE_PHONE = /^\+?[(\d][\d\s().,/_\u2010-\u2015-]*$/;
const isWholePhone = (text: string): boolean => {
  const n = latin(text).trim();
  return WHOLE_PHONE.test(n) && n.replace(/\D/g, "").length >= 7;
};

/** ปิดเบอร์/อีเมล/ลิงก์บัญชีที่ปนอยู่ในข้อความที่คนพิมพ์ (ชื่อ · แท็ก · ไทม์ไลน์) ส่วนอื่นคงเดิม */
export function maskContactText(text: string): string {
  return isWholePhone(text) && maskText(text) === text && !isShortList(latin(text).trim()) && !new RegExp(`^(?:${NOT_PHONE.source})$`).test(latin(text).trim()) ? maskStrangerPhone(text) : maskText(text);
}

/** ค่ากรองนี้หน้าตาเป็นช่องทางติดต่อ (เลขติดกัน ≥ 7 หลักไม่นับตัวคั่น · อีเมล · ลิงก์) — ใช้ถามคนที่เห็นแบบปิดบังไม่ได้ */
export const looksLikeContact = (v: string): boolean => /@|\//.test(v) || /\d(?:[\s().,_\u2010-\u2015-]{0,3}\d){6,}/.test(latin(v));

/** ค่าในช่องเบอร์/อีเมลที่เป็นรูปปิดบังของเรา (`081-xxx-1234` · `xxx-xxx-1234` · `•••@โดเมน`) — "xxx@gmail.com" และ "ต่อ x12" เป็นค่าจริงได้ */
export const isMaskedContact = (key: string, v: unknown): boolean => typeof v === "string" && (key === "email" ? v.includes("•") : (key === "phone" || key === "phone2") && /x{3}|•/i.test(v));

const CONTACT_KEYS: ReadonlySet<string> = new Set(["phone", "phone2", "email", "lineUserId", "facebook"]);
const CONTACT_NAME = /เบอร์|โทร|มือถือ|อีเมล|ไลน์|เฟซ|เฟส|วอทส์|ติดต่อ|phone|mobile|(?:^|[^a-z])(?:tel|line|fb|ig|wa)(?:[^a-z]|$)|mail|contact|whats|wechat|telegram|facebook|instagram/i;

/** ชนิดฟิลด์ที่คนพิมพ์ค่าเอง — เบอร์/อีเมลปนมาได้ (วันที่ · เงิน · ตัวเลือก · ไฟล์ · อ้างอิง ปนไม่ได้) */
const TYPED: ReadonlySet<string> = new Set(["TEXT", "LONG_TEXT", "NUMBER", "MULTI_SELECT"]);

type FieldLike = { key: string; label: string; isSystem: boolean };

/** ฟิลด์นี้เก็บช่องทางติดต่อไหม — ฟิลด์ระบบดูจากคีย์ · ฟิลด์ที่ร้านเพิ่มเองดูจากคีย์/ชื่อที่แสดง */
export function isContactField(f: FieldLike): boolean {
  return CONTACT_KEYS.has(f.key) || (!f.isSystem && (CONTACT_NAME.test(f.key) || CONTACT_NAME.test(f.label)));
}

/** ค่าที่แสดงของฟิลด์แบบปิดบัง · คืนค่าเดิม = ไม่มีอะไรต้องปิด */
export function maskContactValue(f: FieldLike & { type: string }, display: string): string {
  if (!TYPED.has(f.type)) return display;
  const text = display.trim();
  if (!text || !isContactField(f)) return maskText(display); // เลข 7–8 หลักในฟิลด์ทั่วไป (เลขไมล์ รหัส) ไม่ถือเป็นเบอร์
  if (WHOLE_PHONE.test(latin(text))) return maskStrangerPhone(text);
  const mail = /^\S+@\S+$/.test(text) ? maskText(text) : text;
  return mail !== text ? mail : maskExternalId(text); // ไอดีไลน์ · บัญชีเฟซบุ๊ก · "ชื่อ + เบอร์" ในช่องเดียว = ปิดทั้งก้อน
}

/** ช่องทางที่ผูก: ชื่อที่แสดงอาจเป็นเบอร์/อีเมล/id ของช่องทางเอง */
export function maskIdentity<T extends { externalId: string; displayName: string | null }>(i: T): T {
  const name = i.displayName && i.externalId && i.displayName.includes(i.externalId) ? null : i.displayName;
  return { ...i, externalId: maskExternalId(i.externalId), displayName: name && maskContactText(name) };
}
