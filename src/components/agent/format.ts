// ตัวช่วยบริสุทธิ์ของจอพอร์ทัลเอเจนซี่ (RUN TRIPS A1.2b รอบ b) — ไม่แตะเซิร์ฟเวอร์ · ใช้ได้ทั้งฝั่งเซิร์ฟเวอร์และลูกข่าย
// 🔴 ตรวจอินพุตฝั่งจอ "ก่อนส่ง" เพื่อบอกข้อผิดต่อช่องเท่านั้น — บริการ (agent-auth/agency) ยังเป็นผู้ตัดสินจริง
//    (บริการคืน VALIDATION ไม่บอกช่อง ⇒ กติกาที่นี่ต้องตรงกับ agency/accounts.ts normApplication/normTaxId)

const THAI_LEADING_VOWEL = /[เ-ไ]/; // เ แ โ ใ ไ
const THAI_CONSONANT = /[ก-ฮ]/;
const LATIN = /[A-Za-z0-9]/;

/** ตัวย่อ 2 ตัวสำหรับป้ายร้าน/เอเจนซี่/คน: หลายคำ ⇒ ตัวแรกของ 2 คำแรก · คำเดียว ⇒ พยัญชนะ/อักษร 2 ตัวแรก (ข้ามสระนำ/วรรณยุกต์) */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const firstOf = (w: string): string => {
    for (const ch of w) if (LATIN.test(ch) || (THAI_CONSONANT.test(ch) && !THAI_LEADING_VOWEL.test(ch))) return ch;
    return "";
  };
  if (words.length >= 2) {
    const a = firstOf(words[0]);
    const b = firstOf(words[1]);
    if (a && b) return (a + b).toUpperCase();
  }
  const letters = [...(words[0] ?? "")].filter((ch) => LATIN.test(ch) || THAI_CONSONANT.test(ch));
  return letters.slice(0, 2).join("").toUpperCase() || "•";
}

/** ชื่อเรียกสั้น (คำแรกของชื่อ) — หัวจอ "นภัสรา · เจ้าของ" */
export const firstName = (name: string): string => name.trim().split(/\s+/)[0] ?? name;

/** "n•••@p•••.example" — รูปเดียวกับ maskEmail ของบริการ (ใช้แสดงผลหลังส่งคำเชิญทีม · ไม่ใช่ข้อมูลจากเซิร์ฟเวอร์) */
export function maskEmail(email: string): string {
  const s = email.trim();
  const at = s.lastIndexOf("@");
  if (at < 1) return "•••";
  const local = s.slice(0, at);
  const domain = s.slice(at + 1);
  const dot = domain.lastIndexOf(".");
  const host = dot > 0 ? domain.slice(0, dot) : domain;
  const tld = dot > 0 ? domain.slice(dot) : "";
  return `${local.slice(0, 1)}•••@${host.slice(0, 1)}•••${tld}`;
}

/** อีเมลรูปถูกพอให้ส่งได้ (บริการตรวจละเอียดเอง) */
export const emailLooksOk = (s: string): boolean => /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(s.trim()) && s.trim().length <= 320;

/** 125 ⇒ "2:05" */
export function mmss(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
/** วินาที ⇒ นาที (ปัดขึ้น · อย่างน้อย 1) */
export const minutesOf = (sec: number | undefined): number => Math.max(1, Math.ceil((sec ?? 60) / 60));

const id13Ok = (s: string): boolean => {
  if (!/^[0-9]{13}$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(s[i]) * (13 - i);
  return (11 - (sum % 11)) % 10 === Number(s[12]);
};
export type PayeeType = "TH_JURISTIC" | "TH_PERSON" | "TH_FOUNDATION" | "FOREIGN";
export const PAYEE_TYPES: readonly PayeeType[] = ["TH_JURISTIC", "TH_PERSON", "TH_FOUNDATION", "FOREIGN"];
/** เลขผู้เสียภาษีตามประเภทผู้รับเงิน (ตรงกับ normTaxId ของบริการ) · ว่าง = ไม่ส่ง (ถูก) */
export function taxIdOk(payee: PayeeType, raw: string): boolean {
  const v = raw.trim();
  if (!v) return true;
  const s = v.replace(/[\s-]/g, "");
  if (payee === "TH_JURISTIC" || payee === "TH_FOUNDATION") return s[0] === "0" && id13Ok(s);
  if (payee === "TH_PERSON") return /^[1-9]/.test(s) && id13Ok(s);
  return /^[A-Za-z0-9-]{1,32}$/.test(v);
}
export const branchOk = (raw: string): boolean => !raw.trim() || /^[0-9]{5}$/.test(raw.trim());
export const countryOk = (raw: string): boolean => /^[A-Z]{2}$/.test(raw.trim().toUpperCase());

/** ร้านจากช่อง "ลิงก์หรือชื่อย่อของร้าน": รับชื่อย่อตรง ๆ หรือ URL/ทางที่มี /agent/<slug> · อื่น ⇒ null */
export function shopSlugFrom(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  const m = /(?:^|\/)agent\/([A-Za-z0-9_-]{1,80})(?:[/?#]|$)/.exec(s);
  const slug = m ? m[1] : s;
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(slug)) return null;
  if (["login", "join", "me", "logout"].includes(slug)) return null;
  return slug;
}
