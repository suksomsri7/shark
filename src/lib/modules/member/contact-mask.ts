// contact-mask.ts — ปิดบังช่องทางติดต่อของสมาชิกที่คนดูเห็นได้เพราะสวิตช์ "เห็นทุกสาขา" เท่านั้น (native M5a-ตาม · มติเจ้าของ 24 ธ.ค. "ปิดบังเสมอ")
//
// 🔴 ใช้รูปปิดบังที่มีอยู่แล้ว: เบอร์มือถือ = `maskPhone` (เท่ารายชื่อ) · id/บัญชี/เลขสั้นกว่า 10 หลัก = `maskExternalId` · อีเมล = •••@โดเมน (เท่าข้อความแชท)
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

/** เลข ≥ 9 หลัก มีวรรค/ขีด/จุด/วงเล็บคั่นได้ */
const PHONE_IN_TEXT = /\+?\d(?:[\s().‐-―-]{0,3}\d){8,}/g;
/** เลขสั้น (เบอร์บ้าน 9 หลัก) ห้ามใช้ `maskPhone` — ต้น 3 ท้าย 4 เหลือปิดแค่ 2 หลัก */
const maskDigits = (raw: string): string => {
  const d = raw.replace(/\D/g, "");
  return d.length >= 10 ? maskPhone(d) : maskExternalId(d);
};

/** ปิดเบอร์/อีเมลที่ปนอยู่ในข้อความ ส่วนอื่นคงเดิม */
export function maskContactText(text: string): string {
  return replaceEmailsInText(text, (e) => `•••@${e.split("@")[1] ?? ""}`).replace(PHONE_IN_TEXT, maskDigits);
}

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
  if (!text || !isContactField(f)) return maskContactText(display);
  if (/^[+\d][\d\s().‐-―-]{6,}$/.test(text)) return maskDigits(text);
  const mail = /^\S+@\S+$/.test(text) ? maskContactText(text) : text;
  return mail !== text ? mail : maskExternalId(text); // ไอดีไลน์ · บัญชีเฟซบุ๊ก · "ชื่อ + เบอร์" ในช่องเดียว = ปิดทั้งก้อน
}

/** ช่องทางที่ผูก: ชื่อที่แสดงอาจเป็นเบอร์/อีเมล/id ของช่องทางเอง */
export function maskIdentity<T extends { externalId: string; displayName: string | null }>(i: T): T {
  const name = i.displayName && i.externalId && i.displayName.includes(i.externalId) ? null : i.displayName;
  return { ...i, externalId: maskExternalId(i.externalId), displayName: name && maskContactText(name) };
}
