// ─────────────────────────────────────────────────────────────
// trips/import-core.ts — ส่วน pure ของการนำเข้าทัวร์ (RUN TRIPS T1.10a · ใบ ledger/trips-briefs/T1.10.md §4 · OD-10)
// 🔴 pure: import ได้แค่ ./import-fields (ข้อสอบ CR-2) — ไม่แตะฐาน/ค่าตั้ง/ไฟล์/เครือข่าย/นาฬิกา
//   • ตัวแปลงค่า: เลขไทย → อารบิก · เวลา → นาทีของวัน · จำนวนคน · เปอร์เซ็นต์ → basis point · ระยะเวลา · ประเภทสินค้า
//   • วันที่แบบชื่อเดือน (ไทย/อังกฤษ · พ.ศ./ค.ศ.) — มติผู้คุม รอบ 2 · วันที่ตัวเลขใช้ตัวอ่านของหอผ่านอะแดปเตอร์ (import-file.ts)
//   • ตัวเดาคอลัมน์ของทัวร์: NFC + ตัวเล็ก + ตัดช่องว่าง/_-.: → รอบ 1 ตรงทั้งคำ → รอบ 2 คำแรก · ช่องละครั้ง · หัวข้อมูลอ่อนไหว ⇒ IGNORE
// ─────────────────────────────────────────────────────────────
import {
  TRIP_IMPORT_FIELDS,
  TRIP_IMPORT_MONEY_WORDS,
  TRIP_IMPORT_SENSITIVE_WORDS,
  isTripImportKind,
  type TripImportFieldKey,
  type TripImportMapping,
} from "./import-fields";

// ═══════════════ ตัวเลข ═══════════════
/** ๐–๙ → 0–9 (อักขระอื่นคงเดิม) */
export function toArabicDigits(v: string): string {
  const s = typeof v === "string" ? v : String(v ?? "");
  return s.replace(/[๐-๙]/g, (c) => String(c.charCodeAt(0) - 0x0e50));
}
const clean = (v: unknown): string => toArabicDigits(typeof v === "string" ? v : "").normalize("NFC").trim();

/** เวลา → นาทีของวัน (0–1439): "08:30" "8.30" "0830" "8:30 น." "8.30am" "๘:๓๐" · ค่าเวลาของ Excel (เศษส่วนของวัน) · ผิด ⇒ null */
export function parseTimeMin(v: string): number | null {
  let s = clean(v).toLowerCase();
  if (!s || s.length > 32) return null;
  s = s.replace(/\s*(นาฬิกา|น\.?)$/u, "").trim();
  let half: "am" | "pm" | null = null;
  const ap = /\s*([ap])\.?\s*m\.?$/.exec(s);
  if (ap) {
    half = ap[1] === "a" ? "am" : "pm";
    s = s.slice(0, ap.index).trim();
  }
  let h: number;
  let m: number;
  let x: RegExpExecArray | null;
  if ((x = /^(\d{1,2})[:.](\d{2})$/.exec(s))) {
    h = Number(x[1]);
    m = Number(x[2]);
  } else if ((x = /^(\d{1,2})(\d{2})$/.exec(s))) {
    h = Number(x[1]);
    m = Number(x[2]);
  } else if ((x = /^(\d{1,2})$/.exec(s))) {
    h = Number(x[1]);
    m = 0;
  } else if (!half && (x = /^0?\.(\d{3,})$/.exec(s))) {
    // เวลาในเซลล์ Excel = เศษส่วนของวัน (ค่าแคช เช่น 0.3541666…)
    const t = Math.round(Number(`0.${x[1]}`) * 1440);
    return t >= 0 && t <= 1439 ? t : null;
  } else return null;
  if (m > 59) return null;
  if (half) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (half === "pm" ? 12 : 0);
  }
  if (h > 23) return null;
  return h * 60 + m;
}

/** จำนวนคน/ที่นั่ง: จำนวนเต็ม 0–999 · ผิด ⇒ null */
export function parsePaxCount(v: string): number | null {
  const s = clean(v).replace(/\s*(คน|ที่|ที่นั่ง|pax|seats?)$/iu, "");
  if (!/^\d{1,3}$/.test(s)) return null;
  const n = Number(s);
  return n >= 0 && n <= 999 ? n : null;
}

/** เปอร์เซ็นต์ → basis point: "10%" "10" ⇒ 1000 · "12.5%" ⇒ 1250 · ≤ 100% · ผิด ⇒ null */
export function parsePercentBp(v: string): number | null {
  const s = clean(v).replace(/\s*%$/, "");
  const x = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(s);
  if (!x) return null;
  const bp = Number(x[1]) * 100 + (x[2] ? Number(x[2].padEnd(2, "0")) : 0);
  return bp <= 10_000 ? bp : null;
}

const MAX_DURATION_MIN = 730 * 1440;
/** ระยะเวลา → นาที: "8 ชม." "8" (ชั่วโมง) "4:00" "3.5 ชั่วโมง" "90 นาที" "2 วัน" "8h" "2 days" · ศูนย์/ผิด ⇒ null */
export function parseDurationMin(v: string): number | null {
  const s = clean(v).toLowerCase().replace(/\s+/g, " ");
  if (!s || s.length > 32) return null;
  let x: RegExpExecArray | null;
  let min: number | null = null;
  if ((x = /^(\d{1,4}):(\d{2})$/.exec(s))) {
    min = Number(x[2]) > 59 ? null : Number(x[1]) * 60 + Number(x[2]);
  } else if ((x = /^(\d{1,5}(?:\.\d{1,2})?)\s*(ชม\.?|ชั่วโมง|h|hr|hrs|hour|hours)?$/u.exec(s))) {
    min = Math.round(Number(x[1]) * 60);
  } else if ((x = /^(\d{1,6})\s*(นาที|m|min|mins|minute|minutes)$/u.exec(s))) {
    min = Number(x[1]);
  } else if ((x = /^(\d{1,3}(?:\.\d)?)\s*(วัน|d|day|days)$/u.exec(s))) {
    min = Math.round(Number(x[1]) * 1440);
  }
  return min !== null && Number.isInteger(min) && min >= 1 && min <= MAX_DURATION_MIN ? min : null;
}

export type TripImportProductType = "TOUR" | "LIVEABOARD" | "ATTRACTION";
/** ประเภทสินค้า: ว่าง ⇒ null (ใช้ TOUR) · อ่านไม่ได้ ⇒ undefined */
export function parseProductType(v: string): TripImportProductType | null | undefined {
  const s = clean(v).toLowerCase().replace(/[\s_\-.]/g, "");
  if (!s) return null;
  if (["tour", "ทัวร์", "daytrip", "เดย์ทริป", "onedaytrip", "วันเดียว"].includes(s)) return "TOUR";
  if (["liveaboard", "ไลฟ์อะบอร์ด", "เรือค้างคืน", "ล่องเรือค้างคืน", "ทริปค้างเรือ"].includes(s)) return "LIVEABOARD";
  if (["attraction", "ticket", "สถานที่", "ตั๋ว", "บัตรเข้าชม", "สถานที่ท่องเที่ยว"].includes(s)) return "ATTRACTION";
  return undefined;
}

// ═══════════════ วันที่ ═══════════════
const pad2 = (n: number) => String(n).padStart(2, "0");
const dim = (y: number, m: number) => [31, (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
/** ปี ค.ศ. + เดือน + วัน ⇒ "YYYY-MM-DD" · วันไม่มีจริง ⇒ null */
export function ymdOf(y: number, m: number, d: number): string | null {
  if (![y, m, d].every(Number.isInteger) || y < 1900 || y > 2200 || m < 1 || m > 12 || d < 1 || d > dim(y, m)) return null;
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

const MONTHS: readonly (readonly string[])[] = [
  ["มค", "มกราคม", "jan", "january"],
  ["กพ", "กุมภาพันธ์", "กุมภา", "feb", "february"],
  ["มีค", "มีนาคม", "มีนา", "mar", "march"],
  ["เมย", "เมษายน", "เมษา", "apr", "april"],
  ["พค", "พฤษภาคม", "พฤษภา", "may"],
  ["มิย", "มิถุนายน", "มิถุนา", "jun", "june"],
  ["กค", "กรกฎาคม", "กรกฎา", "jul", "july"],
  ["สค", "สิงหาคม", "สิงหา", "aug", "august"],
  ["กย", "กันยายน", "กันยา", "sep", "sept", "september"],
  ["ตค", "ตุลาคม", "ตุลา", "oct", "october"],
  ["พย", "พฤศจิกายน", "พฤศจิกา", "nov", "november"],
  ["ธค", "ธันวาคม", "ธันวา", "dec", "december"],
];
const monthOf = (tok: string): number | null => {
  const t = tok.toLowerCase().replace(/[.\s]/g, "");
  const i = MONTHS.findIndex((names) => names.includes(t));
  return i >= 0 ? i + 1 : null;
};
export type TripDateFormat = "BE_DMY" | "CE_DMY" | "ISO";
/**
 * วันที่แบบชื่อเดือน (OD-12): "15 ม.ค. 2570" · "15 มกราคม 2570" · "15 ม.ค.2570" · "วันที่ 15 ม.ค. พ.ศ. 2570" · "15 Jan 2027" · เลขไทยได้
 * ปีต้องเป็น 4 หลัก: ≥ 2400 = พ.ศ. · น้อยกว่า = ค.ศ. (ไม่กำกวม) · มี "พ.ศ."/"ค.ศ." ⇒ ตามนั้น
 * ปี 2 หลัก · ไม่มีปี · เดือนไม่รู้จัก · วันไม่มีจริง · ขยะ ⇒ null
 */
export function parseThaiMonthDate(v: string): string | null {
  let s = clean(v).replace(/^วันที่\s*/u, "").replace(/,/g, " ");
  if (!s || s.length > 48 || !hasLetters(s)) return null;
  const mark: { era: "BE" | "CE" | null } = { era: null };
  s = s
    .replace(/(พ\.?\s?ศ\.?|b\.?e\.?)(?=\s*\d)/iu, () => {
      mark.era = "BE";
      return " ";
    })
    .replace(/(ค\.?\s?ศ\.?|a\.?d\.?)(?=\s*\d)/iu, () => {
      mark.era = "CE";
      return " ";
    });
  const x = /^(\d{1,2})\s*[-/ ]?\s*([A-Za-z\u0E00-\u0E7F.]+?)\.?\s*[-/ ]?\s*(\d{4})$/u.exec(s.replace(/\s+/g, " ").trim());
  if (!x) return null;
  const mo = monthOf(x[2]);
  if (!mo) return null;
  let y = Number(x[3]);
  if (mark.era === "BE" || (mark.era === null && y >= 2400)) y -= 543;
  return ymdOf(y, mo, Number(x[1]));
}
/** ค่ามีตัวอักษร (ไทย/อังกฤษ) ⇒ เป็นรูปชื่อเดือน (ไม่ส่งต่อให้ตัวอ่านวันที่ตัวเลข) */
export const hasLetters = (v: string): boolean => /[A-Za-z\u0E00-\u0E39\u0E3F-\u0E4F]/.test(typeof v === "string" ? v : "");
/** รูปชื่อเดือนที่ปีไม่ครบ 4 หลัก (ข้อความแนะนำในตรวจแห้ง) */
export const namedDateShortYear = (v: string): boolean => hasLetters(v) && /(^|[^\d])\d{1,2}\s*[^\d\s]+\.?\s*\d{2}$/u.test(clean(v));

/** รูปวันที่ตัวเลข d/m/y (ใช้ตัดสินกำกวม/ปีผิดยุค — ตัวแปลงจริงคือตัวอ่านของหอผ่านอะแดปเตอร์) */
export function numericDateShape(v: string): { d: number; m: number; y: number; yearDigits: 2 | 4 } | null {
  const x = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(clean(v));
  return x ? { d: Number(x[1]), m: Number(x[2]), y: Number(x[3]), yearDigits: x[3].length === 2 ? 2 : 4 } : null;
}
/** วัน/เดือนสลับกันได้ (ทั้งคู่ ≤ 12 และไม่เท่ากัน) */
export const dateIsAmbiguous = (v: string): boolean => {
  const s = numericDateShape(v);
  return !!s && s.d <= 12 && s.m <= 12 && s.d !== s.m;
};
/** BE_DMY แต่ปี 4 หลักเป็น ค.ศ. (< 2400) — ไม่เดาให้ (ร้านต้องเลือกรูปวันที่ ค.ศ.) */
export const ceYearInBeFormat = (v: string, fmt: TripDateFormat): boolean => {
  const s = numericDateShape(v);
  return fmt === "BE_DMY" && !!s && s.yearDigits === 4 && s.y < 2400;
};

// ═══════════════ ชื่อ ═══════════════
/** คีย์เทียบชื่อ: NFC · ตัวเล็ก · ช่องว่างเดียว */
export const nameKey = (v: string): string => (typeof v === "string" ? v : "").normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");

// ═══════════════ เดาคอลัมน์ ═══════════════
const normHead = (s: string) => s.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");
const squash = (s: string) => normHead(s).replace(/[\s_\-.:]/g, "");
/** หัวคอลัมน์มีคำข้อมูลอ่อนไหว (PDPA) ⇒ ระบบไม่นำเข้าคอลัมน์นี้ */
export const isSensitiveHeader = (h: string): boolean => {
  const q = squash(typeof h === "string" ? h : "");
  return !!q && TRIP_IMPORT_SENSITIVE_WORDS.some((w) => q.includes(squash(w)));
};
/** หัวคอลัมน์ ⇒ การจับคู่ (ตรงคำพ้องทั้งคำ แล้วคำแรก) · ช่องละครั้ง · หัวอ่อนไหว ⇒ IGNORE · ไม่ตรง = ไม่อยู่ในผล */
export function guessTripColumns(kind: string, headers: readonly string[]): TripImportMapping {
  const out: TripImportMapping = {};
  if (!isTripImportKind(kind) || !Array.isArray(headers)) return out;
  const fields = TRIP_IMPORT_FIELDS[kind];
  const hs = headers.map((h) => (typeof h === "string" ? h : ""));
  const used = new Set<TripImportFieldKey>();
  hs.forEach((h, i) => {
    if (isSensitiveHeader(h)) out[String(i)] = "IGNORE";
  });
  const exact = (h: string, aliases: readonly string[]) => aliases.some((a) => squash(a) === squash(h));
  const firstWord = (h: string, aliases: readonly string[]) => {
    const w = normHead(h).split(" ")[0] ?? "";
    return !!w && w !== normHead(h) && aliases.some((a) => squash(a) === squash(w));
  };
  for (const pass of [exact, firstWord]) {
    hs.forEach((h, i) => {
      const k = String(i);
      if (out[k] !== undefined || !h.trim()) return;
      const f = fields.find((x) => !used.has(x.key) && pass(h, x.aliases));
      if (f) {
        out[k] = f.key;
        used.add(f.key);
      }
    });
  }
  const sorted: TripImportMapping = {};
  for (const k of Object.keys(out).sort((a, b) => Number(a) - Number(b))) sorted[k] = out[k];
  return sorted;
}

// ═══════════════ การจองล่วงหน้า (T1.10c) ═══════════════
/** คีย์กันซ้ำของการจองที่นำเข้า (B4 · รูป `imp_<batchId>_<rowNo>` ผ่าน IDEM_KEY ของการจอง) */
export const importBookingKey = (batchId: string, rowNo: number): string => `imp_${batchId}_${rowNo}`;
/** คีย์ของขั้นย้อน (r = ยื่นคำขอคืนเงิน · d = อนุมัติ · x = บันทึกโอนคืน · w = ถอน) — ผูกชุด/แถว (V2) */
export const importUndoKey = (batchId: string, rowNo: number, step: "r" | "d" | "x" | "w"): string => `impu_${batchId}_${rowNo}_${step}`;
/** ราคารวมในไฟล์ต่างจากผลรวมต่อคน > 1 บาท (100 สตางค์ · c.3) */
export const totalMismatch = (totalSatang: number, expectedSatang: number): boolean => Math.abs(totalSatang - expectedSatang) > 100;
/** หัวคอลัมน์เรื่องเงิน (ไม่ได้จับคู่ ⇒ เตือนระดับชุด) */
export const isMoneyHeader = (h: string): boolean => {
  const q = squash(typeof h === "string" ? h : "");
  return !!q && TRIP_IMPORT_MONEY_WORDS.some((w) => q.includes(squash(w)));
};
/** ชื่อเดียวกัน (สำหรับ "เบอร์เดียวกันหลายชื่อในไฟล์") — ไม่สนช่องว่าง/ตัวพิมพ์ */
export const sameName = (a: string, b: string): boolean => nameKey(a).replace(/\s+/g, "") === nameKey(b).replace(/\s+/g, "");
