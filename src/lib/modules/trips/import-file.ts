// ─────────────────────────────────────────────────────────────
// trips/import-file.ts — อะแดปเตอร์ไฟล์นำเข้าของทัวร์ (RUN TRIPS T1.10a · มติผู้คุม รอบ 1 ข้อ M9 + ข้อ 7)
// 🔴 ไฟล์เดียวในโมดูล trips ที่อ่านตัวแยกไฟล์ของหอ (ตัวอ่านบริสุทธิ์ dorm/import-parse) — ไม่ผ่าน facade ของหอ ไม่แก้โค้ดหอ ไม่คัดลอก
//    fitness ตรึงเส้นนี้: ไฟล์ต้นทาง = trips/import-file.ts เท่านั้น · เป้า = dorm/import-parse เท่านั้น
// สิ่งที่อะแดปเตอร์ทำเอง (ตัวอ่านของหอไม่ทำ):
//   • ล้างอักขระควบคุม/สลับทิศ/ความกว้างศูนย์ทุกหัวและเซลล์ (คง \t \n)
//   • แปลงข้อความผิดพลาดเป็นข้อความของทัวร์ (ไทย + อังกฤษ · ไม่มีคำของหอ)
//   • วันที่: เลขไทย → อารบิก → ชื่อเดือน (import-core) → ตัวอ่านวันที่ของหอ · เงิน: เลขไทย → ตัวอ่านเงินของหอ
//   • เพดานเซลล์ 1,000 ตัวอักษร (ตรวจในแผนตรวจแห้ง ⇒ CELL_TOO_LONG)
// ─────────────────────────────────────────────────────────────
import { maskPersonal, neutralizeCell, looksFormula, parseImportFile, parseMoneySatang, parseThaiDate, safeCsvLine, safeEcho } from "@/lib/modules/dorm/import-parse";
import { hasLetters, parseThaiMonthDate, toArabicDigits, type TripDateFormat } from "./import-core";

export { maskPersonal, neutralizeCell, looksFormula, safeEcho, safeCsvLine };

/** เพดานตัวอักษรต่อเซลล์ (นับ code point) — เกิน ⇒ แถว MUST_FIX CELL_TOO_LONG */
export const TRIP_IMPORT_MAX_CELL = 1000;
/** เพดานคอลัมน์ (ตัวอ่านของหอตรวจแล้วด้วยค่าเดียวกัน) */
export const TRIP_IMPORT_MAX_COLUMNS = 60;

export type TripParseFailCode = "UNSUPPORTED_FORMAT" | "UNSAFE_FILE" | "EMPTY_FILE" | "SHEET_NOT_FOUND" | "TOO_MANY_ROWS" | "TOO_MANY_COLUMNS";
export type TripParseFail = { ok: false; code: TripParseFailCode; reason: string; reasonEn: string };
export type TripParsedFile = {
  ok: true;
  format: "CSV" | "XLSX";
  encoding: "utf-8" | "utf-16le" | "windows-874" | "xlsx";
  sheet: string;
  sheets: { name: string; rowCount: number }[];
  headers: string[];
  rows: string[][];
};

const CTRL_RE = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F‪-‮⁦-⁩​-‏]/g;
/** ตัดอักขระควบคุม (U+0000–0008 · 000B–001F · 007F–009F) อักขระสลับทิศ (U+202A–202E · 2066–2069) และความกว้างศูนย์ (U+200B–200F) · คง \t \n */
export function cleanImportCell(v: string): string {
  return (typeof v === "string" ? v : String(v ?? "")).replace(CTRL_RE, "");
}

const TEXTS: Record<TripParseFailCode, (n?: number) => { th: string; en: string }> = {
  UNSUPPORTED_FORMAT: () => ({
    th: "ระบบอ่านไฟล์ชนิดนี้ไม่ได้ — ใน Excel หรือ Google Sheets ให้บันทึกเป็น .xlsx หรือ CSV UTF-8 แล้วอัปโหลดใหม่",
    en: "This file type cannot be read. Save it as .xlsx or CSV UTF-8 in Excel or Google Sheets and upload again.",
  }),
  UNSAFE_FILE: () => ({
    th: "ไฟล์นี้ใหญ่ผิดปกติเมื่อคลายออกหรือมีส่วนประกอบมากเกินไป — ระบบไม่เปิดเพื่อความปลอดภัย บันทึกเป็นไฟล์ใหม่แล้วลองอีกครั้ง",
    en: "This file expands to an unusual size or has too many parts, so it was not opened. Save it as a new file and try again.",
  }),
  EMPTY_FILE: () => ({
    th: "ไฟล์ว่าง หรือมีแต่แถวหัวคอลัมน์ — ใส่ข้อมูล (สินค้า รอบเดินทาง หรือการจอง) อย่างน้อย 1 แถว",
    en: "The file is empty or has only a header row. Add at least one row (products, departures or bookings).",
  }),
  SHEET_NOT_FOUND: () => ({ th: "ไม่พบชีตที่เลือกในไฟล์นี้ — เลือกชีตใหม่", en: "The selected sheet was not found in this file. Choose another sheet." }),
  TOO_MANY_ROWS: (n) => ({
    th: `ไฟล์มีแถวข้อมูลเกิน${n ? ` ${n.toLocaleString("en-US")}` : "ที่รับได้"} แถว — แบ่งเป็นหลายไฟล์`,
    en: `The file has more than ${n ? n.toLocaleString("en-US") : "the allowed number of"} data rows. Split it into several files.`,
  }),
  TOO_MANY_COLUMNS: () => ({
    th: `ไฟล์มีเกิน ${TRIP_IMPORT_MAX_COLUMNS} คอลัมน์ — ลบคอลัมน์ที่ไม่ใช้ออกก่อน`,
    en: `The file has more than ${TRIP_IMPORT_MAX_COLUMNS} columns. Remove unused columns first.`,
  }),
};
export function tripParseFail(code: TripParseFailCode, n?: number): TripParseFail {
  const t = TEXTS[code](n);
  return { ok: false, code, reason: t.th, reasonEn: t.en };
}

/** อ่านไฟล์นำเข้า (ตัดสินจากไบต์ · ตัวอ่านของหอ) แล้วล้างอักขระควบคุม + ข้อความของทัวร์ · ไม่ throw */
export function parseTripImportFile(
  data: Uint8Array,
  opts?: { sheet?: string | null; maxRows?: number; maxUnzippedBytes?: number; maxChars?: number },
): TripParsedFile | TripParseFail {
  let r: ReturnType<typeof parseImportFile>;
  try {
    r = parseImportFile(data, opts);
  } catch {
    return tripParseFail("UNSUPPORTED_FORMAT");
  }
  if (!r.ok) {
    const code = r.code as TripParseFailCode;
    return tripParseFail(TEXTS[code] ? code : "UNSUPPORTED_FORMAT", code === "TOO_MANY_ROWS" ? opts?.maxRows : undefined);
  }
  const headers = r.headers.map(cleanImportCell);
  const rows = r.rows.map((row) => row.map(cleanImportCell));
  return { ok: true, format: r.format, encoding: r.encoding, sheet: cleanImportCell(r.sheet), sheets: r.sheets.map((s) => ({ name: cleanImportCell(s.name), rowCount: s.rowCount })), headers, rows };
}

/** วันที่ในเซลล์ ⇒ "YYYY-MM-DD" · เลขไทย · ชื่อเดือนไทย/อังกฤษ · ตัวเลข (พ.ศ./ค.ศ./ISO/2 หลัก/serial Excel ผ่านตัวอ่านของหอ) · ผิด ⇒ null */
export function parseTripDate(v: string, fmt: TripDateFormat = "BE_DMY"): string | null {
  const s = toArabicDigits(typeof v === "string" ? v : "").trim();
  if (!s || looksFormula(s)) return null;
  // มีตัวอักษร ⇒ รูปชื่อเดือนเท่านั้น (OD-12 · ปีต้อง 4 หลัก) · ไม่มี ⇒ ตัวอ่านวันที่ตัวเลขของหอ
  if (hasLetters(s)) return parseThaiMonthDate(s);
  // T1.10d r2 (มติรอบ 8 ข้อ 10) ▸ เลข serial ของ Excel (5 หลัก) อ่านได้ทุกรูปวันที่ที่เลือก — ตัวอ่านของหอรับ serial เฉพาะรูปวัน/เดือน/ปี จึงส่งรูป ค.ศ. ให้ (serial ไม่ขึ้นกับรูป) ◂
  if (fmt === "ISO" && /^\d{5}(\.\d+)?$/.test(s)) return parseThaiDate(s, "CE_DMY");
  return parseThaiDate(s, fmt);
}

/** เงินในเซลล์ ⇒ สตางค์ (เลขไทยแปลงก่อน · "฿2,500.00" "4500 บาท") · ผิด/ติดลบ/ทศนิยมเกิน 2 ⇒ null */
export function parseTripMoneySatang(v: string): number | null {
  return parseMoneySatang(toArabicDigits(typeof v === "string" ? v : "").trim());
}
