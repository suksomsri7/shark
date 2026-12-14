// HR VIS-5e ▸ กติกา pure ของช่องวัน/เวลา/เดือน/ปีภาษีกลางของ HR (lane C0 · D11) — ตรวจรูปค่า ISO + ข้อความที่แสดง (th = พ.ศ. · en = ค.ศ. · เวลา 24 ชม.) ◂
//   ไม่มี Date / Intl / toLocale* — ชื่อเดือนส่งเข้ามาเป็นอาร์กิวเมนต์ (hr.self.m ชุดเดียวกับ period-label.ts) · ค่าที่ส่งในฟอร์มยังเป็น ISO เดิม
//   ไฟล์นี้ใช้ได้ทั้งฝั่ง server และ client

export type DateFieldKind = "date" | "time" | "month" | "datetime-local";
export type DateFieldLang = "th" | "en";

/** ภาษาของข้อความในช่อง: ขึ้นต้น "en" = อังกฤษ · อื่น ๆ ทั้งหมด (th, null, ไม่รู้จัก) = ไทย */
export function dateFieldLang(locale: string | null | undefined): DateFieldLang {
  return String(locale ?? "").toLowerCase().startsWith("en") ? "en" : "th";
}

const RE = {
  date: /^(\d{4})-(\d{2})-(\d{2})$/,
  time: /^(\d{2}):(\d{2})(?::(\d{2}))?$/,
  month: /^(\d{4})-(\d{2})$/,
  dt: /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/,
};

const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
/** จำนวนวันในเดือน (m = 1–12) */
export function daysInMonth(y: number, m: number): number {
  return m === 2 ? (isLeap(y) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31;
}

type Parts = { y: number; m: number; d: number; hh: number; mm: number };
/** ส่วนของค่า (ไม่ครบได้ — ใช้ในตัวสำรอง) */
export type DateFieldParts = Partial<Parts>;

function parseDate(v: string): Pick<Parts, "y" | "m" | "d"> | null {
  const x = RE.date.exec(v);
  if (!x) return null;
  const y = Number(x[1]), m = Number(x[2]), d = Number(x[3]);
  if (m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;
  return { y, m, d };
}
function parseTime(v: string): Pick<Parts, "hh" | "mm"> | null {
  const x = RE.time.exec(v);
  if (!x) return null;
  const hh = Number(x[1]), mm = Number(x[2]), ss = x[3] === undefined ? 0 : Number(x[3]);
  if (hh > 23 || mm > 59 || ss > 59) return null;
  return { hh, mm };
}
function parseMonth(v: string): Pick<Parts, "y" | "m"> | null {
  const x = RE.month.exec(v);
  if (!x) return null;
  const y = Number(x[1]), m = Number(x[2]);
  return m >= 1 && m <= 12 ? { y, m } : null;
}

/** แยกค่า ISO เป็นส่วนวัน/เวลา (null = ค่าว่างหรือผิดรูป) — ใช้ทั้งตัวจัดข้อความและตัวสำรองฝั่งเบราว์เซอร์ */
export function dateFieldParts(kind: DateFieldKind, value: unknown): Partial<Parts> | null {
  if (typeof value !== "string") return null;
  if (kind === "date") return parseDate(value);
  if (kind === "time") return parseTime(value);
  if (kind === "month") return parseMonth(value);
  const x = RE.dt.exec(value);
  if (!x) return null;
  const d = parseDate(x[1]!), t = parseTime(x[2]!);
  return d && t ? { ...d, ...t } : null;
}

/** ค่าถูกรูปแบบเข้มงวด (ไม่มีรูปไม่เติมศูนย์ · ไม่มีส่วนเกิน · ต้องเป็น string) */
export function isDateFieldValue(kind: DateFieldKind, value: unknown): value is string {
  return dateFieldParts(kind, value) !== null;
}

const pad2 = (n: number) => String(n).padStart(2, "0");
const pad4 = (n: number) => String(n).padStart(4, "0");

/** ประกอบค่า ISO กลับจากส่วน (ใช้ในตัวสำรอง) · ส่วนไม่ครบหรือผิด = "" */
export function dateFieldValueOf(kind: DateFieldKind, p: Partial<Parts>): string {
  const dpart = () => (p.y !== undefined && p.m !== undefined && p.d !== undefined ? `${pad4(p.y)}-${pad2(p.m)}-${pad2(p.d)}` : "");
  const tpart = () => (p.hh !== undefined && p.mm !== undefined ? `${pad2(p.hh)}:${pad2(p.mm)}` : "");
  const v = kind === "date" ? dpart() : kind === "time" ? tpart() : kind === "month" ? (p.y !== undefined && p.m !== undefined ? `${pad4(p.y)}-${pad2(p.m)}` : "") : dpart() && tpart() ? `${dpart()}T${tpart()}` : "";
  return isDateFieldValue(kind, v) ? v : "";
}

/** ปี ค.ศ. → พ.ศ. */
export function toBuddhistYear(ce: number): number {
  return ce + 543;
}
/** ปี พ.ศ. → ค.ศ. */
export function toCommonYear(be: number): number {
  return be - 543;
}
const shownYear = (ce: number, lang: DateFieldLang) => (lang === "th" ? toBuddhistYear(ce) : ce);

/**
 * ข้อความที่แสดงในช่อง: date «14 พ.ย. 2569» / «14 Nov 2026» · month «พ.ย. 2569» · time «09:00» (24 ชม. ทั้งสองภาษา)
 * · datetime-local «14 พ.ย. 2569 17:00» · ว่าง/ผิดรูป = "" (ผู้เรียกใส่ข้อความแทนเอง) — ตรงกับ dayLabel/periodLabel ของ period-label.ts
 */
export function formatDateFieldValue(kind: DateFieldKind, value: unknown, lang: DateFieldLang, months: readonly string[]): string {
  const p = dateFieldParts(kind, value);
  if (!p) return "";
  const mon = (m: number) => months[m - 1] ?? "";
  const day = () => `${p.d} ${mon(p.m!)} ${shownYear(p.y!, lang)}`;
  const time = () => `${pad2(p.hh!)}:${pad2(p.mm!)}`;
  if (kind === "date") return day();
  if (kind === "month") return `${mon(p.m!)} ${shownYear(p.y!, lang)}`;
  if (kind === "time") return time();
  return `${day()} ${time()}`;
}

const YEAR = /^\d{4}$/; // ตัวเลข ASCII 4 หลักเท่านั้น (เลขเต็มความกว้างไม่รับ)

/** ปี ค.ศ. ("2025" | 2025) → ข้อความในช่องตามภาษา: th "2568" · en "2025" · ไม่ใช่ 4 หลัก = "" */
export function yearFieldText(ce: unknown, lang: DateFieldLang): string {
  const s = typeof ce === "number" ? String(ce) : typeof ce === "string" ? ce.trim() : "";
  if (!YEAR.test(s)) return "";
  return String(shownYear(Number(s), lang));
}

/** ข้อความที่ผู้ใช้พิมพ์ → ปี ค.ศ. ที่ส่งในฟอร์ม: th "2568" → "2025" · en "2025" → "2025" · ไม่ใช่ 4 หลัก = "" */
export function yearFieldValue(text: unknown, lang: DateFieldLang): string {
  const s = typeof text === "string" ? text.trim() : typeof text === "number" ? String(text) : "";
  if (!YEAR.test(s)) return "";
  const ce = lang === "th" ? toCommonYear(Number(s)) : Number(s);
  return ce >= 1000 && ce <= 9999 ? String(ce) : "";
}
