// ─────────────────────────────────────────────────────────────
// trips/import.ts — นำเข้า Excel/CSV เข้าโมดูลทัวร์ รอบ a: แกนนำเข้า + PRODUCTS + DEPARTURES (RUN TRIPS T1.10a)
// ใบ ledger/trips-briefs/T1.10.md (มติผู้คุม รอบ 1/2 ท้ายใบชนะ) · สัญญาข้อสอบ scripts/qc-trips-t1.10a.mts (OD-1…OD-11)
// แบบอย่าง: วงจรนำเข้าของหอ (upload → guess → preview → create → undo · ล็อก · CAS · claimToken · ที่เก็บไฟล์ผ่าน opts.put/del) — อ่านเป็นแบบ ไม่ import
//
// 🔴 ขอบเขต: ทุกคำสั่งผ่าน tenantDb({tenantId, unitId}) · หน่วยต้องเป็น TRIPS ของร้าน · Membership สด · สิทธิ์ trips.import
//    + สิทธิ์ของงานปลายทาง (PRODUCTS: trips.product.edit + trips.price.edit · DEPARTURES: trips.departure.edit) ตรวจตอนตรวจแห้งและซ้ำตอนยืนยัน
//    ชุดของหน่วย/ร้านอื่น = NOT_FOUND ข้อความเดียวกับ id ไม่มีจริง
// 🔴 ไม่เขียนตารางธุรกิจตรง: สร้างผ่าน createProduct/createOption/setPrice/createDeparture · ย้อนผ่าน archiveProduct/cancelDeparture (ไม่ลบแถว)
//    บริการปลายทางเรียก "ในนามผู้เริ่มชุด" (applyActorId) เสมอ — ทำต่อโดยคนอื่นได้เมื่อ claim หมดอายุ แต่ผู้เริ่มต้องยังเป็นสมาชิกที่มีสิทธิ์
// 🔴 พร้อมกัน: ล็อก advisory `trips.import:<unitId>` แบบ try (แพ้ ⇒ BUSY) + CAS status/version + claimToken 128 บิต/claimUntil
//    + partial UNIQUE ชุดทำงานทีละชุดต่อหน่วย · ยืนยันคิดแผนใหม่ใต้ล็อกแล้วเทียบ previewHash ⇒ STALE_PREVIEW
//    ทีละ ≤ 100 แถว/คำขอ (ไม่มีงานรายนาทีในรอบ a · ผู้เรียกเรียกซ้ำจนครบ) · tx สั้นทีละแถว
// 🔴 กันซ้ำ: ไฟล์เดิม (sha256) + ชนิดเดิม = ชุดเดิม · externalRef ต่อแถว + partial UNIQUE ข้ามชุด (M5) · คีย์ imp_<batchId>_<rowNo> (B4)
//    สินค้า: slug กำหนดได้ imp-<batchId>-<rowNo> · ตัวเลือกตามชื่อ · ราคา upsert · รอบ: ช่อง (สินค้า·ตัวเลือก·เวลาออก) — ทำซ้ำหลังล้มกลางทางไม่สร้างซ้ำ
// 🔴 ข้อมูลส่วนบุคคล: parsed/proposal ไม่ออก DTO · ทุกค่าที่สะท้อนกลับผ่าน safeEcho (ปิดเบอร์/เลขบัตร + เป็นกลาง) · หัวอ่อนไหว ⇒ IGNORE บังคับ
//    ลบตามกำหนด (purgeTripImports): ไฟล์ต้นฉบับ + parsed/proposal/issues เมื่อพ้น max(undoDays, keepFileDays) หลังปิดชุด · ร่างค้าง > 7 วันลบทิ้ง
//    รอบ a เรียกตอนอัปโหลด (ไม่มีรางรายนาที) — หนี้: รอบ d ลงทะเบียนงานรายวัน
// 🔴 ไม่ throw ออก facade: ปฏิเสธ = { ok:false, code, reason ไทย, reasonEn }
// ─────────────────────────────────────────────────────────────
import { createHash, randomBytes } from "node:crypto";
import { Prisma, type TripImportBatch } from "@prisma/client";
import { tenantDb } from "@/lib/core/db";
import { canAccessUnit, evaluate, type MembershipCtx } from "@/lib/core/rbac";
import { getDef, resolveSettings } from "@/lib/core/settings";
import { deleteFileAsset, uploadFile } from "@/lib/storage/service";
import { archiveProduct, createOption, createProduct } from "./products";
import { setPrice } from "./prices";
import { cancelDeparture, createDeparture } from "./departures";
import { addDaysYmd, localToUtc, normalizeTimezone, utcToLocal } from "./departures-core";
import {
  ceYearInBeFormat,
  dateIsAmbiguous,
  guessTripColumns,
  isSensitiveHeader,
  namedDateShortYear,
  nameKey,
  parseDurationMin,
  parsePaxCount,
  parseProductType,
  parseTimeMin,
  type TripDateFormat,
  type TripImportProductType,
} from "./import-core";
import { isFieldOf, isTripImportKind, requiredFieldsOf, type TripImportFieldKey, type TripImportKind, type TripImportMapping } from "./import-fields";
import {
  TRIP_IMPORT_MAX_CELL,
  TRIP_IMPORT_MAX_COLUMNS,
  looksFormula,
  parseTripDate,
  parseTripImportFile,
  parseTripMoneySatang,
  safeCsvLine,
  safeEcho,
} from "./import-file";

// ═══════════════ สัญญา ═══════════════
export type TripImportCtx = { tenantId: string; actorUserId: string };
export type TripImportOpts = { now?: Date; put?: (path: string, data: Uint8Array, contentType: string) => Promise<void>; del?: (path: string) => Promise<number> };
export type TripImportStatus = "DRAFT" | "APPLYING" | "APPLIED" | "UNDOING" | "UNDONE";
export type TripImportAction = "CREATE" | "SKIP_EXISTS" | "SKIPPED" | "BLOCKED";
export type TripImportSeverity = "OK" | "WARN" | "MUST_FIX";
export type TripImportIssue = { code: string; severity: "WARN" | "MUST_FIX"; reason: string; reasonEn: string };
export type TripImportOptions = { dateFormat: TripDateFormat; onExisting: "SKIP" | "BLOCK"; skipRows: number[] };
export type TripImportSummary = { rows: number; ready: number; warn: number; mustFix: number; create: number; skip: number };
export type TripImportPreviewRow = { rowNo: number; action: TripImportAction; severity: TripImportSeverity; label: string; issues: TripImportIssue[] };
export type TripImportFail = { ok: false; code: string; reason: string; reasonEn: string } & Record<string, unknown>;
export type TripImportBlocker = { code: string; rowNo: number | null; refId: string | null; reason: string; reasonEn: string };
export type TripImportView = {
  batchId: string;
  kind: string;
  fileName: string;
  format: string;
  sheet: string | null;
  status: TripImportStatus;
  rowCount: number;
  columnCount: number;
  headers: string[];
  mapping: TripImportMapping | null;
  options: TripImportOptions | null;
  summary: TripImportSummary | null;
  previewHash: string | null;
  done: number;
  failed: number;
  createdById: string | null;
  createdAt: string;
  committedAt: string | null;
  undoneAt: string | null;
  undoReason: string | null;
  undoDeadline: string | null;
  purged: boolean;
  rows: (TripImportPreviewRow & { status: string; refType: string | null; refId: string | null })[];
};

// ═══════════════ ค่าคงที่ทางเทคนิค ═══════════════
const TX_OPTS = { maxWait: 20_000, timeout: 30_000 } as const;
const CLAIM_MS = 120_000;
const ROWS_PER_CALL = 100;
const CALL_BUDGET_MS = 20_000;
const PREVIEW_ROWS = 200;
const MAX_SAMPLES = 3;
const DRAFT_KEEP_DAYS = 7;
const DAY_MS = 86_400_000;
const NAME_MAX = 160;
const MAX_UNZIP = 40_000_000;
const ZIP_RATIO = 10;
const MAX_PARSED_CHARS = 10_000_000;
const PARSED_RATIO = 5;
const DEFAULT_OPTION = { th: "มาตรฐาน", en: "Standard" };
const KIND_PERMS: Record<TripImportKind, readonly string[]> = { PRODUCTS: ["trips.product.edit", "trips.price.edit"], DEPARTURES: ["trips.departure.edit"] };
const UNDO_PERMS: Record<TripImportKind, readonly string[]> = { PRODUCTS: ["trips.product.publish"], DEPARTURES: ["trips.departure.status"] };

type Tx = Prisma.TransactionClient;
type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => !!v && typeof v === "object" && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const json = (v: unknown): Prisma.InputJsonValue => v as Prisma.InputJsonValue;
const sha256 = (b: Uint8Array | string) => createHash("sha256").update(b).digest("hex");
const newToken = () => randomBytes(16).toString("hex");
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (isRec(v))
    return `{${Object.keys(v)
      .filter((k) => v[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable(v[k])}`)
      .join(",")}}`;
  return JSON.stringify(v ?? null);
}
const nowOf = (opts?: TripImportOpts): Date => (opts?.now instanceof Date && !Number.isNaN(opts.now.getTime()) ? opts.now : new Date());
const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);
const chars = (s: string) => [...s].length;

// ═══════════════ ข้อความ ═══════════════
const T: Record<string, [string, string]> = {
  NOT_FOUND: ["ไม่พบชุดนำเข้าหรือหน่วยที่ระบุ หรือบัญชีนี้ไม่มีสิทธิ์นำเข้าข้อมูล", "The import batch or unit was not found, or this account cannot import data."],
  FORBIDDEN: ["บัญชีนี้ยังไม่มีสิทธิ์ทำรายการนี้ — ต้องมีสิทธิ์นำเข้าและสิทธิ์ของงานที่ไฟล์จะสร้าง (สินค้า/ราคา/รอบ)", "This account lacks permission: importing needs the import permission and the permissions of what the file creates (products, prices, departures)."],
  INVALID_INPUT: ["ข้อมูลที่ส่งมายังไม่ครบหรือรูปแบบไม่ตรง — ตรวจแล้วลองอีกครั้ง", "The request is incomplete or malformed. Check it and try again."],
  BUSY: ["มีการนำเข้า/ย้อนกลับของหน่วยนี้กำลังทำอยู่ — รอสักครู่แล้วลองใหม่", "Another import or undo is running for this unit. Wait a moment and try again."],
  UNAVAILABLE: ["ระบบนำเข้าขัดข้องชั่วคราว — แถวที่ทำแล้วยังอยู่ ลองกดทำต่ออีกครั้ง", "The import service hit a temporary error. Rows already done are kept; try continuing again."],
  MAPPING_INCOMPLETE: ["ยังจับคู่คอลัมน์ที่จำเป็นไม่ครบ — เลือกคอลัมน์ให้ช่องที่มีดอกจันทุกช่อง", "Required columns are not mapped yet. Map every required field."],
  HAS_MUST_FIX: ["ยังมีแถวที่ต้องแก้ — แก้ไฟล์แล้วอัปโหลดใหม่ หรือเลือกข้ามแถวนั้นก่อนยืนยัน", "Some rows must be fixed. Fix the file and upload again, or skip those rows before confirming."],
  STALE_PREVIEW: ["ข้อมูลในระบบเปลี่ยนไปหลังตรวจ — ตรวจใหม่อีกครั้งแล้วจึงยืนยัน", "Data changed after the check. Run the check again before confirming."],
  NOT_APPLIED: ["ชุดนี้ยังไม่ได้นำเข้า จึงไม่มีอะไรให้ย้อน", "This batch has not been imported, so there is nothing to undo."],
  UNDO_EXPIRED: ["เลยกำหนดย้อนกลับของชุดนี้แล้ว — แก้รายการทีละรายการในหน้าสินค้า/รอบแทน", "The undo window for this batch has passed. Edit the items one by one instead."],
  UNDO_BLOCKED: ["ย้อนชุดนี้ไม่ได้ เพราะของบางรายการถูกใช้หรือถูกแก้ไปแล้ว — ดูรายการเหตุด้านล่าง (ระบบยังไม่ได้เปลี่ยนอะไร)", "This batch cannot be undone because some items are in use or were edited. See the reasons below (nothing was changed)."],
  FILE_TOO_LARGE: ["ไฟล์ใหญ่เกินที่ตั้งไว้ — แบ่งเป็นหลายไฟล์ หรือลบคอลัมน์ที่ไม่ใช้", "The file is larger than allowed. Split it or remove unused columns."],
  TOO_MANY_ROWS: ["ไฟล์มีแถวเกินที่ตั้งไว้ — แบ่งเป็นหลายไฟล์", "The file has more rows than allowed. Split it into several files."],
  BAD_STATE: ["ชุดนี้ย้อนกลับแล้ว — อัปโหลดไฟล์อีกครั้งเพื่อเริ่มชุดใหม่", "This batch was undone. Upload the file again to start over."],
  INITIATOR_GONE: ["ผู้ที่เริ่มนำเข้าชุดนี้ไม่ได้เป็นสมาชิกหรือไม่มีสิทธิ์แล้ว — ทำต่อแทนไม่ได้ ให้ย้อนชุดนี้แล้วนำเข้าใหม่", "The person who started this import is no longer a member or lost permission. It cannot be continued; undo it and import again."],
};
const failOf = (code: string, extra?: Rec, msg?: [string, string]): TripImportFail => {
  const [th, en] = msg ?? T[code] ?? T.INVALID_INPUT;
  return { ok: false, code, reason: th, reasonEn: en, ...(extra ?? {}) };
};
const notFound = () => failOf("NOT_FOUND");
const busy = () => failOf("BUSY");
const isFailR = (v: unknown): v is TripImportFail => isRec(v) && v.ok === false && typeof v.code === "string";

const I: Record<string, [string, string]> = {
  CELL_TOO_LONG: [`ช่องในแถวนี้ยาวเกิน ${TRIP_IMPORT_MAX_CELL.toLocaleString("en-US")} ตัวอักษร — ย่อข้อความในไฟล์`, `A cell in this row is longer than ${TRIP_IMPORT_MAX_CELL} characters. Shorten it in the file.`],
  NAME_REQUIRED: ["ไม่มีชื่อสินค้า", "The product name is empty."],
  NAME_FORMULA: ["ชื่อสินค้าเป็นสูตรของ Excel (ขึ้นต้นด้วย = + - @) — พิมพ์เป็นข้อความธรรมดา", "The product name is a spreadsheet formula (starts with = + - @). Type plain text."],
  NAME_TOO_LONG: [`ชื่อยาวเกิน ${NAME_MAX} ตัวอักษร`, `The name is longer than ${NAME_MAX} characters.`],
  OPTION_FORMULA: ["ชื่อตัวเลือกเป็นสูตรของ Excel — พิมพ์เป็นข้อความธรรมดา", "The option name is a spreadsheet formula. Type plain text."],
  TYPE_INVALID: ["ประเภทสินค้าอ่านไม่ได้ — ใช้ ทัวร์ / Liveaboard / สถานที่ (หรือ TOUR LIVEABOARD ATTRACTION)", "Unknown product type. Use TOUR, LIVEABOARD or ATTRACTION."],
  TIME_UNUSED: ["เวลาออกอ่านไม่ได้ (ระบบยังไม่เก็บเวลาออกของสินค้า — ตั้งเวลาที่รอบแทน)", "The departure time could not be read (product departure times are not stored; set times on departures)."],
  DURATION_INVALID: ["ระยะเวลาอ่านไม่ได้ — ใช้รูป 8 ชม. · 4:00 · 90 นาที · 2 วัน", "The duration could not be read. Use 8 h, 4:00, 90 min or 2 days."],
  DURATION_MISSING: ["ยังไม่มีระยะเวลา — ต้องใส่ในหน้าสินค้าก่อนสร้างรอบ", "No duration yet. Set it on the product before creating departures."],
  PRICE_REQUIRED: ["ไม่มีราคาผู้ใหญ่", "The adult price is empty."],
  PRICE_INVALID: ["ราคาผู้ใหญ่ไม่ใช่จำนวนเงิน — ใช้ตัวเลข เช่น 2500 หรือ 2,500.00", "The adult price is not an amount. Use a number such as 2500 or 2,500.00."],
  CHILD_PRICE_INVALID: ["ราคาเด็กไม่ใช่จำนวนเงิน — ใช้ตัวเลข หรือเว้นว่าง", "The child price is not an amount. Use a number or leave it empty."],
  CHILD_TYPE_MISSING: ["สินค้านี้ไม่มีประเภทผู้เดินทาง \"เด็ก\" ตามค่าตั้งช่วงอายุ — ไม่ได้ตั้งราคาเด็ก", "This product has no child traveller type under the age settings; the child price was not set."],
  PRODUCT_EXISTS: ["มีสินค้านี้อยู่แล้ว — ระบบไม่แก้สินค้าเดิม (เพิ่มตัวเลือก/ราคาในหน้าสินค้า)", "This product already exists. The import does not change existing products (add options or prices on the product page)."],
  PRODUCT_OPTION_EXISTS: ["มีสินค้าและตัวเลือกนี้อยู่แล้ว (ข้าม)", "This product and option already exist (skipped)."],
  ALREADY_IMPORTED: ["แถวนี้นำเข้าแล้วในชุดก่อน (ยังไม่ได้ย้อน)", "This row was already imported in an earlier batch (not undone)."],
  EXISTS_BLOCKED: ["มีอยู่แล้วในระบบ และเลือกไว้ว่า \"ห้ามมีซ้ำ\" — ลบแถวนี้ออกจากไฟล์หรือเปลี่ยนเป็น \"ข้ามที่มีแล้ว\"", "It already exists and the batch is set to block existing items. Remove the row or choose to skip existing items."],
  PRODUCT_REQUIRED: ["ไม่มีชื่อหรือรหัสสินค้า", "The product name or code is empty."],
  PRODUCT_NOT_FOUND: ["ไม่พบสินค้าชื่อ/รหัสนี้ในหน่วย — นำเข้าสินค้าก่อน หรือแก้ชื่อให้ตรง", "No product with this name or code in the unit. Import the product first or fix the name."],
  PRODUCT_AMBIGUOUS: ["ชื่อนี้ตรงกับสินค้ามากกว่า 1 รายการ — ใช้รหัสสินค้า (ชื่อลิงก์) แทน", "This name matches more than one product. Use the product code (link name) instead."],
  OPTION_NOT_FOUND: ["ไม่พบตัวเลือกชื่อนี้ในสินค้า (หรือปิดใช้อยู่)", "No active option with this name in the product."],
  OPTION_REQUIRED: ["สินค้านี้มีหลายตัวเลือก — ระบุตัวเลือก", "This product has several options. Specify the option."],
  DATE_REQUIRED: ["ไม่มีวันเดินทาง", "The date is empty."],
  DATE_INVALID: ["วันที่อ่านไม่ได้หรือไม่มีจริง — ใช้รูป 15/01/2570 · 15 ม.ค. 2570 · 2027-01-15", "The date is unreadable or does not exist. Use 15/01/2570, 15 Jan 2027 or 2027-01-15."],
  DATE_YEAR_4_DIGITS: ["วันที่แบบชื่อเดือนต้องเขียนปี 4 หลัก เช่น 15 ม.ค. 2570 หรือ 15 ม.ค. 2027", "Dates with a month name need a 4-digit year, e.g. 15 Jan 2027 or 15 ม.ค. 2570."],
  DATE_CE_IN_BE: ["ปีเป็น ค.ศ. แต่ชุดนี้ตั้งรูปวันที่เป็น พ.ศ. — เปลี่ยนรูปวันที่ของชุดเป็น ค.ศ. หรือแก้ปีในไฟล์", "The year is in CE but the batch date format is Buddhist Era. Switch the batch date format to CE or fix the year."],
  DATE_AMBIGUOUS: ["วันกับเดือนสลับกันได้ — ระบบอ่านตามรูปวันที่ของชุด (วัน/เดือน/ปี) ตรวจให้แน่ใจ", "Day and month could be swapped; the batch date format (day/month/year) was used. Please double-check."],
  DATE_OUT_OF_RANGE: ["วันที่อยู่นอกช่วงที่ระบบรับ (ไม่เกิน 730 วันจากวันนี้)", "The date is outside the accepted range (within 730 days of today)."],
  TIME_REQUIRED: ["ไม่มีเวลาออก", "The departure time is empty."],
  TIME_INVALID: ["เวลาออกอ่านไม่ได้ — ใช้รูป 08:30 · 8.30 · 0830 · 8:30 น.", "The departure time could not be read. Use 08:30, 8.30, 0830 or 8:30 am."],
  CAPACITY_INVALID: ["จำนวนที่นั่งต้องเป็นจำนวนเต็ม 1–999", "Seats must be a whole number from 1 to 999."],
  MINPAX_INVALID: ["ขั้นต่ำออกเดินทางต้องเป็นจำนวนเต็ม 1–999 หรือเว้นว่าง", "The minimum must be a whole number from 1 to 999, or empty."],
  MINPAX_OVER_CAPACITY: ["ขั้นต่ำออกเดินทางมากกว่าจำนวนที่นั่ง", "The minimum to depart is larger than the seats."],
  PAST_DEPARTURE: ["เวลาออกของรอบนี้ผ่านไปแล้ว — รอบที่จบแล้วไม่ต้องนำเข้า", "This departure time has already passed. Past trips are not imported."],
  NO_DURATION: ["ตัวเลือกนี้ยังไม่มีระยะเวลา — ใส่ระยะเวลาในหน้าสินค้าก่อน", "This option has no duration yet. Set it on the product first."],
  SLOT_CANCELLED_BEFORE: ["เวลานี้เคยมีรอบที่ถูกยกเลิก (หรือย้อนการนำเข้า) แล้ว ระบบสร้างรอบเวลาเดิมซ้ำไม่ได้ — เปลี่ยนเวลาออกอย่างน้อย 1 นาที", "A departure at this time was cancelled (or its import undone) and the same time cannot be reused. Shift the time by at least one minute."],
  DEPARTURE_EXISTS: ["มีรอบนี้อยู่แล้ว (ข้าม)", "This departure already exists (skipped)."],
  DUP_IN_FILE: ["ซ้ำกับแถวก่อนหน้าในไฟล์ (ข้าม)", "Duplicates an earlier row in the file (skipped)."],
  CREATOR_FAILED: ["สินค้าของแถวนี้สร้างไม่สำเร็จในแถวก่อนหน้า", "The product for this row failed in an earlier row."],
  SERVICE_ERROR: ["ระบบสร้างรายการของแถวนี้ไม่สำเร็จ — ดูเหตุแล้วลองนำเข้าแถวนี้ใหม่", "The item for this row could not be created. Check the reason and import the row again."],
  EXISTS_NOT_OURS: ["มีรายการนี้ถูกสร้างระหว่างตรวจกับยืนยัน (ไม่ใช่ของชุดนี้)", "This item was created by someone else between the check and the confirmation."],
};
const issue = (code: string, severity: "WARN" | "MUST_FIX", msg?: [string, string]): TripImportIssue => {
  const [th, en] = msg ?? I[code] ?? I.SERVICE_ERROR;
  return { code, severity, reason: th, reasonEn: en };
};
/** ข้อผิดพลาดจากบริการปลายทาง ⇒ issue (ข้อความไทยของบริการ ถ้ามี) */
function serviceIssue(r: unknown): TripImportIssue {
  const x = isRec(r) ? r : {};
  const code = typeof x.code === "string" ? x.code : "SERVICE_ERROR";
  const th = [x.message, x.messageTh, x.reason].find((v): v is string => typeof v === "string" && v.trim().length > 0);
  const base = I[code];
  return { code, severity: "MUST_FIX", reason: th ?? base?.[0] ?? I.SERVICE_ERROR[0], reasonEn: base?.[1] ?? `${I.SERVICE_ERROR[1]} (${code})` };
}

// ═══════════════ ด่าน ═══════════════
type G = { tenantId: string; unitId: string; tz: string; actorUserId: string; m: MembershipCtx };
const dbOf = (g: { tenantId: string; unitId: string }) => tenantDb({ tenantId: g.tenantId, unitId: g.unitId });
async function membershipOf(tenantId: string, userId: string): Promise<MembershipCtx | null> {
  const mem = await tenantDb({ tenantId }).membership.findFirst({
    where: { tenantId, userId, acceptedAt: { not: null } },
    select: { role: true, unitAccess: true, permissions: true },
  });
  if (!mem) return null;
  return {
    role: mem.role,
    unitAccess: Array.isArray(mem.unitAccess) ? mem.unitAccess.filter((x): x is string => typeof x === "string") : [],
    permissions: isRec(mem.permissions) ? mem.permissions : {},
  };
}
const canAll = (m: MembershipCtx, unitId: string, actions: readonly string[]) => actions.every((action) => evaluate(m, { module: "trips", action, unitId }));
/** Membership สด → หน่วย TRIPS ของร้าน + canAccessUnit (ไม่ได้ ⇒ NOT_FOUND) → trips.import (⇒ FORBIDDEN) */
async function gate(ctx: unknown, unitId: unknown): Promise<G | TripImportFail> {
  if (!isRec(ctx) || !isStr(ctx.tenantId) || !isStr(ctx.actorUserId) || !isStr(unitId) || unitId.length > 100) return notFound();
  const tenantId = ctx.tenantId;
  const actorUserId = ctx.actorUserId;
  const m = await membershipOf(tenantId, actorUserId);
  if (!m) return notFound();
  const unit = await tenantDb({ tenantId }).businessUnit.findFirst({ where: { id: unitId, tenantId, status: "ACTIVE" }, select: { id: true, type: true, settings: true } });
  if (!unit || unit.type !== "TRIPS" || !canAccessUnit(m, unit.id)) return notFound();
  if (!evaluate(m, { module: "trips", action: "trips.import", unitId: unit.id })) return failOf("FORBIDDEN");
  return { tenantId, unitId: unit.id, tz: normalizeTimezone(isRec(unit.settings) ? unit.settings.timezone : null), actorUserId, m };
}
/** ด่านของงานตามกำหนด (ไม่มีผู้ใช้) — หน่วยต้องเป็น TRIPS ของร้าน */
async function systemGate(ctx: unknown, unitId: unknown): Promise<{ tenantId: string; unitId: string } | null> {
  if (!isRec(ctx) || !isStr(ctx.tenantId) || !isStr(unitId)) return null;
  const unit = await tenantDb({ tenantId: ctx.tenantId }).businessUnit.findFirst({ where: { id: unitId, tenantId: ctx.tenantId }, select: { id: true, type: true } });
  return unit && unit.type === "TRIPS" ? { tenantId: ctx.tenantId, unitId: unit.id } : null;
}

// ═══════════════ ค่าตั้ง (อ่านสดทุกคำขอ) ═══════════════
type ImportSettings = { maxRows: number; maxFileBytes: number; undoDays: number; keepFileDays: number };
async function settingsOf(tenantId: string, unitId: string): Promise<ImportSettings> {
  const keys = ["trips.import.maxRows", "trips.import.maxFileBytes", "trips.import.undoDays", "trips.import.keepFileDays"];
  const r = await resolveSettings({ tenantId }, keys, { unitId });
  const n = (k: string, d: number, lo: number, hi: number) => {
    const v = r[k]?.value;
    return typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi ? v : d;
  };
  return {
    maxRows: n("trips.import.maxRows", 500, 10, 5000),
    maxFileBytes: n("trips.import.maxFileBytes", 2_000_000, 10_000, 10_000_000),
    undoDays: n("trips.import.undoDays", 7, 0, 30),
    keepFileDays: n("trips.import.keepFileDays", 30, 0, 90),
  };
}
/** เพดานวันที่ของรอบ = ค่าสูงสุดที่สคีมาของ trips.sell.departureHorizonDays ยอม (แหล่งเดียวกับ createDeparture) */
function horizonDays(): number {
  const s = getDef("trips.sell.departureHorizonDays")?.schema as unknown as { safeParse?: (v: unknown) => { success: boolean } } | undefined;
  if (!s?.safeParse) return 730;
  let lo = 1;
  let hi = 100_000;
  if (!s.safeParse(lo).success) return 730;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (s.safeParse(mid).success) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}
let HORIZON: number | null = null;
const horizon = () => (HORIZON ??= horizonDays());

// ═══════════════ ชุด ═══════════════
type Batch = TripImportBatch;
/** dropped = ดัชนีคอลัมน์ที่ล้างค่าดิบแล้ว (m-3: ไม่ได้จับคู่ตอนตรวจแห้ง/คอลัมน์อ่อนไหว) — จับคู่ใหม่ต้องอัปไฟล์อีกครั้ง */
type Parsed = { encoding: string; sheets: { name: string; rowCount: number }[]; headers: string[]; rows: string[][]; dropped?: number[] };
async function readBatch(g: { tenantId: string; unitId: string }, batchId: unknown, db: Tx = dbOf(g) as unknown as Tx): Promise<Batch | null> {
  if (!isStr(batchId) || batchId.length > 64) return null;
  return (await db.tripImportBatch.findFirst({ where: { id: batchId, tenantId: g.tenantId, unitId: g.unitId } })) as Batch | null;
}
function parsedOf(b: Batch): Parsed {
  const p = isRec(b.parsed) ? b.parsed : {};
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  return {
    encoding: str(p.encoding),
    sheets: Array.isArray(p.sheets) ? (p.sheets as unknown[]).filter(isRec).map((s) => ({ name: str(s.name), rowCount: typeof s.rowCount === "number" ? s.rowCount : 0 })) : [],
    headers: Array.isArray(p.headers) ? p.headers.map(str) : [],
    rows: Array.isArray(p.rows) ? p.rows.map((r) => (Array.isArray(r) ? r.map(str) : [])) : [],
    dropped: Array.isArray(p.dropped) ? p.dropped.filter((x): x is number => typeof x === "number") : [],
  };
}
/** m-3 ▸ ล้างค่าดิบของคอลัมน์ที่ไม่ได้ใช้ (คงหัวคอลัมน์) */
function slimParsed(p: Parsed, keep: Set<number>): Parsed {
  const dropped = p.headers.map((_, i) => i).filter((i) => !keep.has(i));
  return { ...p, rows: p.rows.map((r) => r.map((c, i) => (keep.has(i) ? c : ""))), dropped };
}
const statusOf = (s: string): TripImportStatus => (["DRAFT", "APPLYING", "APPLIED", "UNDOING", "UNDONE"].includes(s) ? (s as TripImportStatus) : "DRAFT");
const kindOf = (b: Batch): TripImportKind | null => (isTripImportKind(b.kind) ? b.kind : null);
const claimAlive = (b: { claimUntil: Date | null }, now: Date) => !!b.claimUntil && b.claimUntil.getTime() >= now.getTime();
const headersOf = (p: Parsed) => p.headers.map((h) => safeEcho(h, 80));
function samplesOf(p: Parsed): string[][] {
  return p.headers.map((h, ci) => {
    if (isSensitiveHeader(h)) return [];
    const out: string[] = [];
    for (const r of p.rows) {
      const v = (r[ci] ?? "").trim();
      if (!v) continue;
      out.push(safeEcho(v, 60));
      if (out.length >= MAX_SAMPLES) break;
    }
    return out;
  });
}
function optionsOf(v: unknown): TripImportOptions | null {
  const o = isRec(v) ? v : {};
  const dateFormat = o.dateFormat === undefined ? "BE_DMY" : o.dateFormat;
  const onExisting = o.onExisting === undefined ? "SKIP" : o.onExisting;
  if (dateFormat !== "BE_DMY" && dateFormat !== "CE_DMY" && dateFormat !== "ISO") return null;
  if (onExisting !== "SKIP" && onExisting !== "BLOCK") return null;
  const raw = o.skipRows === undefined ? [] : o.skipRows;
  if (!Array.isArray(raw) || raw.length > 5000 || !raw.every((x) => typeof x === "number" && Number.isInteger(x) && x >= 1)) return null;
  return { dateFormat, onExisting, skipRows: [...new Set(raw as number[])].sort((a, b) => a - b) };
}
/** การจับคู่ของผู้ใช้: คีย์ = ดัชนีคอลัมน์ที่มีจริง · ค่า = ช่องของชนิดนั้นหรือ IGNORE · ช่องละคอลัมน์ · หัวอ่อนไหวจับคู่ไม่ได้ */
function mappingOf(kind: TripImportKind, v: unknown, headers: string[]): TripImportMapping | null {
  if (!isRec(v)) return null;
  const out: TripImportMapping = {};
  const used = new Set<string>();
  for (const [k, val] of Object.entries(v)) {
    if (!/^\d{1,2}$/.test(k) || Number(k) >= headers.length) return null;
    if (val === "IGNORE") {
      out[String(Number(k))] = "IGNORE";
      continue;
    }
    if (!isFieldOf(kind, val) || used.has(val) || isSensitiveHeader(headers[Number(k)] ?? "")) return null;
    used.add(val);
    out[String(Number(k))] = val;
  }
  return out;
}
const missingRequired = (kind: TripImportKind, m: TripImportMapping) => requiredFieldsOf(kind).filter((f) => !Object.values(m).includes(f));

// ═══════════════ tx ═══════════════
class Abort extends Error {
  constructor(public readonly fail: TripImportFail) {
    super("trips.import abort");
  }
}
function errCode(e: unknown): string {
  let cur: unknown = e;
  for (let d = 0; d < 6 && cur && typeof cur === "object"; d++) {
    const o = cur as { code?: unknown; meta?: unknown; cause?: unknown; message?: unknown };
    if (typeof o.code === "string" && /^(40P01|40001|P2034|P2002|P2028|P2024|23505)$/.test(o.code)) return o.code;
    const meta = isRec(o.meta) ? o.meta : null;
    if (meta && typeof meta.code === "string" && /^(40P01|40001|23505)$/.test(meta.code)) return meta.code;
    if (typeof o.message === "string" && /deadlock detected/i.test(o.message)) return "40P01";
    if (typeof o.message === "string" && /duplicate key value violates unique constraint/i.test(o.message)) return "23505";
    cur = o.cause ?? meta?.driverAdapterError;
  }
  return "";
}
async function importTx<T>(g: { tenantId: string; unitId: string }, fn: (tx: Tx) => Promise<T>): Promise<T | TripImportFail> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await dbOf(g).$transaction((t) => fn(t as unknown as Tx), TX_OPTS);
    } catch (e) {
      if (e instanceof Abort) return e.fail;
      const c = errCode(e);
      if ((c === "40P01" || c === "40001" || c === "P2034") && attempt === 0) continue;
      if (c) return busy();
      throw e;
    }
  }
  return busy();
}
const lockKey = (unitId: string) => `trips.import:${unitId}`;
async function lockTry(tx: Tx, key: string): Promise<boolean> {
  const r = await tx.$queryRaw<{ ok: boolean }[]>`SELECT pg_try_advisory_xact_lock(hashtextextended(${key}, 0)) AS ok`;
  return r[0]?.ok === true;
}
async function audit(tx: Tx, g: { tenantId: string; unitId: string }, actorId: string | null, action: string, targetId: string, after: Rec) {
  await tx.auditLog.create({
    data: { tenantId: g.tenantId, unitId: g.unitId, actorType: actorId ? "USER" : "SYSTEM", actorId, action, targetType: "TripImportBatch", targetId, after: json(after) },
  });
}

// ═══════════════ แผน (ตรวจแห้ง · pure ต่อแถว + อ่านของที่มีในหน่วย) ═══════════════
type PlanRow = {
  rowNo: number;
  action: TripImportAction;
  severity: TripImportSeverity;
  issues: TripImportIssue[];
  label: string;
  externalRef: string | null;
  payload: Rec;
};
type Plan = { rows: PlanRow[]; summary: TripImportSummary; hash: string };
const sevOf = (issues: TripImportIssue[]): TripImportSeverity => (issues.some((i) => i.severity === "MUST_FIX") ? "MUST_FIX" : issues.length ? "WARN" : "OK");
const i18nTh = (v: unknown): string => (isRec(v) && typeof v.th === "string" ? v.th : "");

function cellsOf(mapping: TripImportMapping, row: string[]): { get: (f: TripImportFieldKey) => string; tooLong: boolean } {
  const idx = new Map<TripImportFieldKey, number>();
  for (const [k, f] of Object.entries(mapping)) if (f !== "IGNORE") idx.set(f, Number(k));
  let tooLong = false;
  for (const i of idx.values()) if (chars(row[i] ?? "") > TRIP_IMPORT_MAX_CELL) tooLong = true;
  return { get: (f) => (idx.has(f) ? (row[idx.get(f)!] ?? "").trim() : ""), tooLong };
}
function finishPlan(kind: TripImportKind, rows: PlanRow[], mapping: TripImportMapping, options: TripImportOptions): Plan {
  const s: TripImportSummary = { rows: rows.length, ready: 0, warn: 0, mustFix: 0, create: 0, skip: 0 };
  for (const r of rows) {
    if (r.severity === "MUST_FIX") s.mustFix++;
    else if (r.severity === "WARN") s.warn++;
    else s.ready++;
    if (r.action === "CREATE" && r.severity !== "MUST_FIX") s.create++;
    else if (r.action !== "CREATE") s.skip++;
  }
  const hash = sha256(
    stable({
      kind,
      mapping,
      options,
      rows: rows.map((r) => [r.rowNo, r.action, r.severity, r.issues.map((i) => i.code), r.externalRef, r.payload]),
    }),
  );
  return { rows, summary: s, hash };
}
/** ข้าม (OD-4) — คงเหตุไว้ให้รายงานแถวผิด แต่ไม่นับเป็นต้องแก้ */
function applySkip(r: PlanRow, options: TripImportOptions): PlanRow {
  if (options.skipRows.includes(r.rowNo)) return { ...r, action: "SKIPPED", severity: "OK", externalRef: null, payload: {} };
  // แถวต้องแก้ไม่ใช่ "สร้าง" (ยืนยันไม่ได้จนแก้/ข้าม)
  return r.action === "CREATE" && r.severity === "MUST_FIX" ? { ...r, action: "BLOCKED", externalRef: null, payload: {} } : r;
}
async function priorRefs(db: Tx, g: { tenantId: string; unitId: string }, kind: TripImportKind, batchId: string): Promise<Set<string>> {
  const rows = await db.tripImportRow.findMany({
    where: { tenantId: g.tenantId, unitId: g.unitId, kind, status: { in: ["DONE", "PLANNED"] }, externalRef: { not: null }, batchId: { not: batchId } },
    select: { externalRef: true },
  });
  return new Set(rows.map((r) => r.externalRef ?? ""));
}

async function planProducts(db: Tx, g: G, b: Batch, p: Parsed, mapping: TripImportMapping, options: TripImportOptions): Promise<Plan> {
  const products = await db.tripProduct.findMany({ where: { tenantId: g.tenantId, unitId: g.unitId, status: { not: "ARCHIVED" } }, select: { id: true, slug: true, title: true } });
  const opts = products.length
    ? await db.tripOption.findMany({ where: { tenantId: g.tenantId, unitId: g.unitId, productId: { in: products.map((x) => x.id) } }, select: { productId: true, name: true } })
    : [];
  const byName = new Map<string, string[]>();
  const bySlug = new Map<string, string>();
  for (const x of products) {
    const k = nameKey(i18nTh(x.title));
    byName.set(k, [...(byName.get(k) ?? []), x.id]);
    bySlug.set(x.slug.toLowerCase(), x.id);
  }
  const optNames = new Map<string, Set<string>>();
  for (const o of opts) optNames.set(o.productId, (optNames.get(o.productId) ?? new Set()).add(nameKey(i18nTh(o.name))));
  const prior = await priorRefs(db, g, "PRODUCTS", b.id);
  const groups = new Map<string, { creator: number; options: Map<string, number>; type: TripImportProductType }>();
  const out: PlanRow[] = [];
  p.rows.forEach((row, i) => {
    const rowNo = i + 1;
    const c = cellsOf(mapping, row);
    const issues: TripImportIssue[] = [];
    if (c.tooLong) issues.push(issue("CELL_TOO_LONG", "MUST_FIX"));
    const name = c.get("productName");
    if (!name) issues.push(issue("NAME_REQUIRED", "MUST_FIX"));
    else if (looksFormula(name)) issues.push(issue("NAME_FORMULA", "MUST_FIX"));
    else if (!c.tooLong && chars(name) > NAME_MAX) issues.push(issue("NAME_TOO_LONG", "MUST_FIX"));
    const typeRaw = parseProductType(c.get("productType"));
    if (typeRaw === undefined) issues.push(issue("TYPE_INVALID", "MUST_FIX"));
    const productType: TripImportProductType = typeRaw ?? "TOUR";
    const optRaw = c.get("option");
    if (optRaw && looksFormula(optRaw)) issues.push(issue("OPTION_FORMULA", "MUST_FIX"));
    else if (optRaw && !c.tooLong && chars(optRaw) > NAME_MAX) issues.push(issue("NAME_TOO_LONG", "MUST_FIX"));
    const optionName = optRaw || DEFAULT_OPTION.th;
    const timeRaw = c.get("time");
    if (timeRaw && parseTimeMin(timeRaw) === null) issues.push(issue("TIME_UNUSED", "WARN"));
    const durRaw = c.get("duration");
    const durationMin = durRaw ? parseDurationMin(durRaw) : null;
    if (durRaw && durationMin === null) issues.push(issue("DURATION_INVALID", "MUST_FIX"));
    if (!durRaw) issues.push(issue("DURATION_MISSING", "WARN"));
    const adultRaw = c.get("adultPrice");
    const adult = adultRaw ? parseTripMoneySatang(adultRaw) : null;
    if (!adultRaw) issues.push(issue("PRICE_REQUIRED", "MUST_FIX"));
    else if (adult === null) issues.push(issue("PRICE_INVALID", "MUST_FIX"));
    const childRaw = c.get("childPrice");
    const child = childRaw ? parseTripMoneySatang(childRaw) : null;
    if (childRaw && child === null) issues.push(issue("CHILD_PRICE_INVALID", "MUST_FIX"));
    const code = c.get("productCode").toLowerCase();
    const nk = nameKey(name);
    const ok = nameKey(optionName);
    const label = safeEcho(optRaw ? `${name} · ${optRaw}` : name, 120);
    const externalRef = `P|${nk}|${ok}`.slice(0, 400);
    let action: TripImportAction = "CREATE";
    const payload: Rec = { name, optionName, productType, durationMin, adultSatang: adult, childSatang: child, creatorRowNo: null };
    const mustFix = issues.some((x) => x.severity === "MUST_FIX");
    const existing = [...new Set([...(byName.get(nk) ?? []), ...(code && bySlug.has(code) ? [bySlug.get(code)!] : [])])];
    if (name && existing.length) {
      action = options.onExisting === "BLOCK" ? "BLOCKED" : "SKIP_EXISTS";
      const hasOpt = existing.some((id) => optNames.get(id)?.has(ok));
      issues.push(options.onExisting === "BLOCK" ? issue("EXISTS_BLOCKED", "MUST_FIX") : hasOpt ? issue("PRODUCT_OPTION_EXISTS", "WARN") : issue("PRODUCT_EXISTS", "WARN"));
    } else if (name && prior.has(externalRef)) {
      action = options.onExisting === "BLOCK" ? "BLOCKED" : "SKIP_EXISTS";
      issues.push(options.onExisting === "BLOCK" ? issue("EXISTS_BLOCKED", "MUST_FIX") : issue("ALREADY_IMPORTED", "WARN"));
    } else if (name && !mustFix && !options.skipRows.includes(rowNo)) {
      const grp = groups.get(nk);
      if (grp?.options.has(ok)) {
        action = "SKIP_EXISTS";
        issues.push(issue("DUP_IN_FILE", "WARN", [`${I.DUP_IN_FILE[0]} — แถว ${grp.options.get(ok)}`, `${I.DUP_IN_FILE[1]} Row ${grp.options.get(ok)}.`]));
      } else if (grp) {
        grp.options.set(ok, rowNo);
        payload.creatorRowNo = grp.creator;
        payload.productType = grp.type;
      } else groups.set(nk, { creator: rowNo, options: new Map([[ok, rowNo]]), type: productType });
    }
    out.push(applySkip({ rowNo, action, severity: sevOf(issues), issues, label, externalRef: action === "CREATE" ? externalRef : null, payload: action === "CREATE" ? payload : {} }, options));
  });
  return finishPlan("PRODUCTS", out, mapping, options);
}

async function planDepartures(db: Tx, g: G, b: Batch, p: Parsed, mapping: TripImportMapping, options: TripImportOptions, now: Date): Promise<Plan> {
  const products = await db.tripProduct.findMany({ where: { tenantId: g.tenantId, unitId: g.unitId, status: { not: "ARCHIVED" } }, select: { id: true, slug: true, title: true } });
  const opts = products.length
    ? await db.tripOption.findMany({
        where: { tenantId: g.tenantId, unitId: g.unitId, productId: { in: products.map((x) => x.id) }, active: true },
        select: { id: true, productId: true, name: true, durationMin: true, nights: true },
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      })
    : [];
  const byName = new Map<string, string[]>();
  const bySlug = new Map<string, string>();
  for (const x of products) {
    const k = nameKey(i18nTh(x.title));
    byName.set(k, [...(byName.get(k) ?? []), x.id]);
    bySlug.set(x.slug.toLowerCase(), x.id);
  }
  const today = utcToLocal(g.tz, now).ymd;
  const lo = addDaysYmd(today, -horizon());
  const hi = addDaysYmd(today, horizon());
  type Draft = { rowNo: number; issues: TripImportIssue[]; label: string; productId: string | null; optionId: string | null; ymd: string | null; min: number | null; capacity: number | null; minPax: number | null; startsAt: Date | null };
  const drafts: Draft[] = p.rows.map((row, i) => {
    const rowNo = i + 1;
    const c = cellsOf(mapping, row);
    const issues: TripImportIssue[] = [];
    if (c.tooLong) issues.push(issue("CELL_TOO_LONG", "MUST_FIX"));
    const prodRaw = c.get("product");
    let productId: string | null = null;
    if (!prodRaw) issues.push(issue("PRODUCT_REQUIRED", "MUST_FIX"));
    else {
      const bySlugId = bySlug.get(prodRaw.toLowerCase());
      const hits = bySlugId ? [bySlugId] : (byName.get(nameKey(prodRaw)) ?? []);
      if (!hits.length) issues.push(issue("PRODUCT_NOT_FOUND", "MUST_FIX"));
      else if (hits.length > 1) issues.push(issue("PRODUCT_AMBIGUOUS", "MUST_FIX"));
      else productId = hits[0];
    }
    let optionId: string | null = null;
    let duration: number | null = null;
    if (productId) {
      const own = opts.filter((o) => o.productId === productId);
      const optRaw = c.get("option");
      const o = optRaw ? own.filter((x) => nameKey(i18nTh(x.name)) === nameKey(optRaw)) : own.length === 1 ? own : [];
      if (o.length === 1) {
        optionId = o[0].id;
        duration = o[0].durationMin ?? (o[0].nights ? o[0].nights * 1440 : null);
        if (!duration || duration <= 0) issues.push(issue("NO_DURATION", "MUST_FIX"));
      } else issues.push(issue(optRaw ? "OPTION_NOT_FOUND" : "OPTION_REQUIRED", "MUST_FIX"));
    }
    const dateRaw = c.get("date");
    let ymd: string | null = null;
    if (!dateRaw) issues.push(issue("DATE_REQUIRED", "MUST_FIX"));
    else if (ceYearInBeFormat(dateRaw, options.dateFormat)) issues.push(issue("DATE_CE_IN_BE", "MUST_FIX"));
    else {
      ymd = parseTripDate(dateRaw, options.dateFormat);
      if (!ymd) issues.push(issue(namedDateShortYear(dateRaw) ? "DATE_YEAR_4_DIGITS" : "DATE_INVALID", "MUST_FIX"));
      else if (ymd < lo || ymd > hi) {
        issues.push(issue("DATE_OUT_OF_RANGE", "MUST_FIX", [`วันที่อยู่นอกช่วงที่ระบบรับ (${lo} ถึง ${hi})`, `The date is outside the accepted range (${lo} to ${hi}).`]));
        ymd = null;
      } else if (dateIsAmbiguous(dateRaw) && options.dateFormat !== "ISO") issues.push(issue("DATE_AMBIGUOUS", "WARN"));
    }
    const timeRaw = c.get("time");
    const min = timeRaw ? parseTimeMin(timeRaw) : null;
    if (!timeRaw) issues.push(issue("TIME_REQUIRED", "MUST_FIX"));
    else if (min === null) issues.push(issue("TIME_INVALID", "MUST_FIX"));
    const capacity = parsePaxCount(c.get("capacity"));
    if (capacity === null || capacity < 1) issues.push(issue("CAPACITY_INVALID", "MUST_FIX"));
    const mpRaw = c.get("minPax");
    const minPax = mpRaw ? parsePaxCount(mpRaw) : null;
    if (mpRaw && (minPax === null || minPax < 1)) issues.push(issue("MINPAX_INVALID", "MUST_FIX"));
    else if (minPax !== null && capacity !== null && minPax > capacity) issues.push(issue("MINPAX_OVER_CAPACITY", "MUST_FIX"));
    let startsAt: Date | null = null;
    if (ymd && min !== null) {
      startsAt = localToUtc(g.tz, ymd, min);
      if (startsAt.getTime() <= now.getTime()) issues.push(issue("PAST_DEPARTURE", "MUST_FIX"));
    }
    const label = safeEcho(`${prodRaw}${c.get("option") ? ` · ${c.get("option")}` : ""} · ${ymd ?? dateRaw} ${timeRaw}`.trim(), 120);
    return { rowNo, issues, label, productId, optionId, ymd, min, capacity: capacity && capacity >= 1 ? capacity : null, minPax: minPax && minPax >= 1 ? minPax : null, startsAt };
  });
  const slots = drafts.filter((d) => d.productId && d.optionId && d.startsAt);
  const existing = slots.length
    ? await db.tripDeparture.findMany({
        where: { tenantId: g.tenantId, unitId: g.unitId, productId: { in: [...new Set(slots.map((d) => d.productId!))] }, startsAt: { in: [...new Set(slots.map((d) => d.startsAt!.getTime()))].map((t) => new Date(t)) } },
        select: { productId: true, optionId: true, startsAt: true, status: true },
      })
    : [];
  const slotKey = (pid: string, oid: string | null, t: Date) => `${pid}|${oid ?? ""}|${t.toISOString()}`;
  const ex = new Map<string, string>();
  for (const d of existing) {
    const k = slotKey(d.productId, d.optionId, d.startsAt);
    if (ex.get(k) !== "LIVE") ex.set(k, d.status === "CANCELLED" ? "CANCELLED" : "LIVE");
  }
  const prior = await priorRefs(db, g, "DEPARTURES", b.id);
  const seen = new Map<string, number>();
  const out = drafts.map((d): PlanRow => {
    const issues = [...d.issues];
    let action: TripImportAction = "CREATE";
    let externalRef: string | null = null;
    const mustFix = issues.some((x) => x.severity === "MUST_FIX");
    if (d.productId && d.optionId && d.startsAt) {
      const k = slotKey(d.productId, d.optionId, d.startsAt);
      externalRef = `D|${k}`;
      const state = ex.get(k);
      if (state === "CANCELLED") issues.push(issue("SLOT_CANCELLED_BEFORE", "MUST_FIX"));
      else if (state === "LIVE" || prior.has(externalRef)) {
        action = options.onExisting === "BLOCK" ? "BLOCKED" : "SKIP_EXISTS";
        issues.push(options.onExisting === "BLOCK" ? issue("EXISTS_BLOCKED", "MUST_FIX") : issue("DEPARTURE_EXISTS", "WARN"));
      } else if (seen.has(k)) {
        action = "SKIP_EXISTS";
        issues.push(issue("DUP_IN_FILE", "WARN", [`${I.DUP_IN_FILE[0]} — แถว ${seen.get(k)}`, `${I.DUP_IN_FILE[1]} Row ${seen.get(k)}.`]));
      } else if (!mustFix && !options.skipRows.includes(d.rowNo)) seen.set(k, d.rowNo);
    }
    const payload: Rec =
      action === "CREATE" ? { productId: d.productId, optionId: d.optionId, localDate: d.ymd, departTimeMin: d.min, capacity: d.capacity, minPax: d.minPax, startsAt: iso(d.startsAt) } : {};
    return applySkip({ rowNo: d.rowNo, action, severity: sevOf(issues), issues, label: d.label, externalRef: action === "CREATE" ? externalRef : null, payload }, options);
  });
  return finishPlan("DEPARTURES", out, mapping, options);
}
const planOf = (db: Tx, g: G, b: Batch, kind: TripImportKind, mapping: TripImportMapping, options: TripImportOptions, now: Date) =>
  kind === "PRODUCTS" ? planProducts(db, g, b, parsedOf(b), mapping, options) : planDepartures(db, g, b, parsedOf(b), mapping, options, now);

/** เขียนแถวของชุดใหม่ทั้งหมด (ตรวจแห้ง = ไม่มี externalRef · เริ่มยืนยัน = มี externalRef + PLANNED) */
async function writeRows(tx: Tx, g: { tenantId: string; unitId: string }, b: Batch, kind: TripImportKind, plan: Plan, withRefs: boolean) {
  await tx.tripImportRow.deleteMany({ where: { tenantId: g.tenantId, unitId: g.unitId, batchId: b.id } });
  const data = plan.rows.map((r) => ({
    tenantId: g.tenantId,
    unitId: g.unitId,
    batchId: b.id,
    kind,
    rowNo: r.rowNo,
    action: r.action,
    severity: r.severity,
    issues: r.issues.length ? json(r.issues) : Prisma.DbNull,
    label: r.label,
    status: r.action === "CREATE" && r.severity !== "MUST_FIX" ? "PLANNED" : "SKIPPED",
    idemKey: `imp_${b.id}_${r.rowNo}`,
    externalRef: withRefs && r.action === "CREATE" && r.severity !== "MUST_FIX" ? r.externalRef : null,
    meta: Object.keys(r.payload).length ? json({ plan: r.payload }) : Prisma.DbNull,
  }));
  for (let i = 0; i < data.length; i += 500) await tx.tripImportRow.createMany({ data: data.slice(i, i + 500) });
}

// ═══════════════ 1. อัปโหลด ═══════════════
export type TripImportUploadResult = {
  ok: true;
  batchId: string;
  duplicate: boolean;
  status: TripImportStatus;
  kind: TripImportKind;
  format: "CSV" | "XLSX";
  sheet: string;
  sheets: { name: string; rowCount: number }[];
  rowCount: number;
  columnCount: number;
  headers: string[];
  samples: string[][];
  proposal: TripImportMapping;
};
export async function uploadTripImport(ctx: TripImportCtx, input: { unitId: string; kind: string; fileName: string; data: Uint8Array; sheet?: string | null }, opts?: TripImportOpts): Promise<TripImportUploadResult | TripImportFail> {
  try {
    if (!isRec(input)) return notFound();
    const g = await gate(ctx, input.unitId);
    if (isFailR(g)) return g;
    if (!isTripImportKind(input.kind))
      return failOf("INVALID_INPUT", undefined, ["ชนิดนี้ยังนำเข้าไม่ได้ในรุ่นนี้ — รับเฉพาะสินค้า (PRODUCTS) และรอบเดินทาง (DEPARTURES)", "This kind cannot be imported yet. Only PRODUCTS and DEPARTURES are accepted."]);
    const kind = input.kind;
    if (!(input.data instanceof Uint8Array)) return failOf("INVALID_INPUT", undefined, ["ไม่มีไฟล์ที่จะนำเข้า", "No file to import."]);
    const now = nowOf(opts);
    const fileName = (typeof input.fileName === "string" ? input.fileName : "").replace(/[\\/\u0000-\u001f\u007f-\u009f‪-‮⁦-⁩]/g, " ").trim().slice(0, 200) || "import";
    const st = await settingsOf(g.tenantId, g.unitId);
    if (input.data.length > st.maxFileBytes)
      return failOf("FILE_TOO_LARGE", undefined, [
        `ไฟล์ใหญ่เกิน ${(st.maxFileBytes / 1_000_000).toLocaleString("en-US")} MB — แบ่งเป็นหลายไฟล์ หรือลบคอลัมน์ที่ไม่ใช้`,
        `The file is larger than ${(st.maxFileBytes / 1_000_000).toLocaleString("en-US")} MB. Split it or remove unused columns.`,
      ]);
    const sheetIn = typeof input.sheet === "string" && input.sheet.trim() ? input.sheet.trim() : null;
    const p = parseTripImportFile(input.data, {
      sheet: sheetIn,
      maxRows: st.maxRows,
      maxUnzippedBytes: Math.min(MAX_UNZIP, st.maxFileBytes * ZIP_RATIO),
      maxChars: Math.min(MAX_PARSED_CHARS, st.maxFileBytes * PARSED_RATIO),
    });
    if (!p.ok) return p;
    if (p.rows.length > st.maxRows)
      return failOf("TOO_MANY_ROWS", undefined, [
        `ไฟล์มี ${p.rows.length.toLocaleString("en-US")} แถว เกินที่ตั้งไว้ ${st.maxRows.toLocaleString("en-US")} แถว — แบ่งเป็นหลายไฟล์`,
        `The file has ${p.rows.length} rows, more than the ${st.maxRows} allowed. Split it into several files.`,
      ]);
    if (p.headers.length > TRIP_IMPORT_MAX_COLUMNS) return failOf("TOO_MANY_COLUMNS", undefined, [`ไฟล์มีเกิน ${TRIP_IMPORT_MAX_COLUMNS} คอลัมน์ — ลบคอลัมน์ที่ไม่ใช้ออกก่อน`, `The file has more than ${TRIP_IMPORT_MAX_COLUMNS} columns.`]);
    const fileHash = sha256(input.data);
    // m-3 ▸ คอลัมน์ข้อมูลอ่อนไหว (พาสปอร์ต/บัตร/แพ้/โรค) ไม่เก็บค่าดิบ — ระบบไม่นำเข้าอยู่แล้ว
    const sensitive = new Set(p.headers.map((h, i) => (isSensitiveHeader(h) ? i : -1)).filter((i) => i >= 0));
    const parsed: Parsed = { encoding: p.encoding, sheets: p.sheets, headers: p.headers, rows: sensitive.size ? p.rows.map((r) => r.map((c, i) => (sensitive.has(i) ? "" : c))) : p.rows, dropped: [...sensitive] };
    const proposal = guessTripColumns(kind, p.headers);
    const db = dbOf(g);
    const resultOf = (b: Batch, duplicate: boolean): TripImportUploadResult => {
      const pp = parsedOf(b);
      return {
        ok: true,
        batchId: b.id,
        duplicate,
        status: statusOf(b.status),
        kind,
        format: b.format === "XLSX" ? "XLSX" : "CSV",
        sheet: b.sheet ?? "",
        sheets: pp.sheets,
        rowCount: b.rowCount,
        columnCount: b.columnCount,
        headers: headersOf(pp),
        samples: samplesOf(pp),
        proposal: isRec(b.proposal) ? (b.proposal as TripImportMapping) : guessTripColumns(kind, pp.headers),
      };
    };
    const reset = {
      sheet: p.sheet,
      parsed: json(parsed),
      rowCount: p.rows.length,
      columnCount: p.headers.length,
      proposal: json(proposal),
      mapping: json({}),
      options: Prisma.DbNull,
      summary: Prisma.DbNull,
      previewHash: null,
      lastError: Prisma.DbNull,
      parsedPurgedAt: null,
      version: { increment: 1 },
    };
    const already = await db.tripImportBatch.findFirst({ where: { tenantId: g.tenantId, unitId: g.unitId, kind, fileHash } });
    if (already) {
      // M5 ▸ ไฟล์เดิมหลังชุดเดิมย้อนแล้ว ⇒ เปิดชุดเดิมกลับเป็นร่าง · ร่างที่เลือกชีตอื่น ⇒ เปลี่ยนชีต (ล้างผลตรวจเดิม)
      const reopen = already.status === "UNDONE";
      // ร่างที่ล้างคอลัมน์ไปแล้ว (m-3) + อัปไฟล์เดิมอีกครั้ง ⇒ อ่านค่าจากไฟล์ใหม่ (ให้จับคู่คอลัมน์ที่เคยล้างได้)
      const slimmed = parsedOf(already as Batch).dropped?.some((i) => !sensitive.has(i)) ?? false;
      const resheet = already.status === "DRAFT" && ((sheetIn !== null && sheetIn !== already.sheet) || slimmed);
      if (reopen || resheet) {
        const r = await importTx(g, async (tx) => {
          const upd = await tx.tripImportBatch.updateMany({
            where: { id: already.id, tenantId: g.tenantId, unitId: g.unitId, status: already.status, version: already.version },
            data: {
              ...reset,
              ...(reopen
                ? { status: "DRAFT", createdRefs: json([]), committedAt: null, undoneAt: null, undoneById: null, undoReason: null, claimToken: null, claimUntil: null, applyActorId: null, applyKey: null, createdAt: now }
                : {}),
            },
          });
          if (upd.count !== 1) throw new Abort(busy());
          // N3 ▸ เปิดกลับไม่ลบประวัติ: แถวของรอบก่อนย้ายไปที่ batchId ประวัติ `<id>~<version>` (ไม่มี FK · refType/refId ยังค้นได้) · ร่างที่เปลี่ยนชีต = ผลตรวจแห้งเท่านั้น ⇒ ลบ
          const histId = `${already.id}~${already.version}`;
          if (reopen) await tx.tripImportRow.updateMany({ where: { tenantId: g.tenantId, unitId: g.unitId, batchId: already.id }, data: { batchId: histId, externalRef: null } });
          else await tx.tripImportRow.deleteMany({ where: { tenantId: g.tenantId, unitId: g.unitId, batchId: already.id } });
          if (reopen) await audit(tx, g, g.actorUserId, "trips.import.reopened", already.id, { batchId: already.id, fileHash, previousUndoneAt: iso(already.undoneAt), historyBatchId: histId });
          return true;
        });
        if (isFailR(r)) return r;
        const fresh = await readBatch(g, already.id);
        if (fresh) return resultOf(fresh, true);
      }
      return resultOf(already, true);
    }
    // ไฟล์ต้นฉบับ ⇒ FileAsset private ก่อนเปิด tx (ที่เก็บไม่พร้อม ⇒ ทำต่อไม่มีสำเนา)
    let fileId: string | null = null;
    try {
      const up = await uploadFile(
        { tenantId: g.tenantId },
        {
          kind: "ATTACHMENT",
          visibility: "private",
          filename: `trips-import.${p.format === "XLSX" ? "xlsx" : "txt"}`,
          contentType: p.format === "XLSX" ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "text/plain",
          data: input.data,
          maxBytes: st.maxFileBytes,
        },
        opts?.put ? { put: opts.put } : undefined,
      );
      fileId = up.ok ? up.assetId : null;
    } catch {
      fileId = null;
    }
    let created: Batch | null = null;
    try {
      created = await db.$transaction(async (t) => {
        const tx = t as unknown as Tx;
        const b = (await tx.tripImportBatch.create({
          data: {
            tenantId: g.tenantId,
            unitId: g.unitId,
            kind,
            status: "DRAFT",
            fileId,
            fileHash,
            fileName,
            format: p.format,
            sheet: p.sheet,
            rowCount: p.rows.length,
            columnCount: p.headers.length,
            parsed: json(parsed),
            proposal: json(proposal),
            mapping: json({}),
            createdRefs: json([]),
            createdById: g.actorUserId,
            createdAt: now,
          },
        })) as Batch;
        await audit(tx, g, g.actorUserId, "trips.import.uploaded", b.id, { batchId: b.id, kind, fileHash, format: b.format, rowCount: b.rowCount, columnCount: b.columnCount });
        return b;
      }, TX_OPTS);
    } catch (e) {
      const c = errCode(e);
      if (c !== "P2002" && c !== "23505") {
        // m-5 ▸ ไม่ทิ้งไฟล์ต้นฉบับกำพร้า
        if (fileId) await deleteFileAsset({ tenantId: g.tenantId }, fileId, opts?.del ? { del: opts.del } : undefined).catch(() => undefined);
        throw e;
      }
    }
    if (!created) {
      if (fileId) await deleteFileAsset({ tenantId: g.tenantId }, fileId, opts?.del ? { del: opts.del } : undefined).catch(() => undefined);
      const won = await db.tripImportBatch.findFirst({ where: { tenantId: g.tenantId, unitId: g.unitId, kind, fileHash } });
      return won ? resultOf(won as Batch, true) : busy();
    }
    // ลบตามกำหนด (รอบ a ไม่มีรางรายนาที ⇒ เรียกตอนอัปโหลด · ไม่ให้ล้มคำขอนี้)
    await purgeUnit({ tenantId: g.tenantId, unitId: g.unitId }, now, opts, created.id).catch(() => undefined);
    return resultOf(created, false);
  } catch {
    return failOf("UNAVAILABLE");
  }
}

// ═══════════════ 2. เดาคอลัมน์ ═══════════════
export async function guessTripImport(
  ctx: TripImportCtx,
  input: { unitId: string; batchId: string; sheet?: string | null },
): Promise<{ ok: true; mapping: TripImportMapping; required: TripImportFieldKey[]; unmatched: TripImportFieldKey[] } | TripImportFail> {
  try {
    if (!isRec(input)) return notFound();
    const g = await gate(ctx, input.unitId);
    if (isFailR(g)) return g;
    const b = await readBatch(g, input.batchId);
    const kind = b ? kindOf(b) : null;
    if (!b || !kind) return notFound();
    if (b.parsedPurgedAt) return failOf("INVALID_INPUT", undefined, ["ข้อมูลจากไฟล์ของชุดนี้ถูกลบตามกำหนดแล้ว — อัปโหลดไฟล์ใหม่", "The file data of this batch was deleted on schedule. Upload the file again."]);
    if (typeof input.sheet === "string" && input.sheet.trim() && input.sheet.trim() !== b.sheet)
      return failOf("INVALID_INPUT", undefined, ["เปลี่ยนชีตโดยอัปโหลดไฟล์เดิมอีกครั้งพร้อมเลือกชีต", "To change the sheet, upload the file again and choose the sheet."]);
    const mapping = guessTripColumns(kind, parsedOf(b).headers);
    const required = requiredFieldsOf(kind);
    return { ok: true, mapping, required, unmatched: missingRequired(kind, mapping) };
  } catch {
    return failOf("UNAVAILABLE");
  }
}

// ═══════════════ 3. ตรวจแห้ง ═══════════════
export type TripImportPreviewResult = { ok: true; previewHash: string; summary: TripImportSummary; rows: TripImportPreviewRow[]; issuesCsvReady: boolean };
const previewRowsOf = (plan: Plan): TripImportPreviewRow[] => plan.rows.slice(0, PREVIEW_ROWS).map((r) => ({ rowNo: r.rowNo, action: r.action, severity: r.severity, label: r.label, issues: r.issues }));
export async function previewTripImport(
  ctx: TripImportCtx,
  input: { unitId: string; batchId: string; mapping: unknown; options?: unknown },
  opts?: TripImportOpts,
): Promise<TripImportPreviewResult | TripImportFail> {
  try {
    if (!isRec(input)) return notFound();
    const g = await gate(ctx, input.unitId);
    if (isFailR(g)) return g;
    const b0 = await readBatch(g, input.batchId);
    const kind = b0 ? kindOf(b0) : null;
    if (!b0 || !kind) return notFound();
    if (!canAll(g.m, g.unitId, KIND_PERMS[kind])) return failOf("FORBIDDEN");
    if (b0.status !== "DRAFT") return failOf("INVALID_INPUT", undefined, ["ชุดนี้ยืนยันนำเข้าแล้ว — ดูผลในรายการชุด", "This batch was already confirmed. See its result in the batch list."]);
    if (b0.parsedPurgedAt) return failOf("INVALID_INPUT", undefined, ["ข้อมูลจากไฟล์ของชุดนี้ถูกลบตามกำหนดแล้ว — อัปโหลดไฟล์ใหม่", "The file data was deleted on schedule. Upload the file again."]);
    const mapping = mappingOf(kind, input.mapping, parsedOf(b0).headers);
    const options = optionsOf(input.options);
    if (!mapping || !options) return failOf("INVALID_INPUT", undefined, ["การจับคู่คอลัมน์หรือตัวเลือกไม่ถูกต้อง (คอลัมน์ต้องมีอยู่จริง · ช่องละ 1 คอลัมน์ · คอลัมน์ข้อมูลอ่อนไหวไม่นำเข้า)", "Invalid column mapping or options (columns must exist, one column per field, sensitive columns are not imported)."]);
    const missing = missingRequired(kind, mapping);
    if (missing.length) return failOf("MAPPING_INCOMPLETE", { missing });
    const used = new Set(Object.entries(mapping).filter(([, f]) => f !== "IGNORE").map(([k]) => Number(k)));
    if ([...used].some((i) => parsedOf(b0).dropped?.includes(i)))
      return failOf("INVALID_INPUT", undefined, ["คอลัมน์นี้ไม่ได้จับคู่ตอนตรวจครั้งก่อน ระบบจึงไม่เก็บค่าไว้ — อัปโหลดไฟล์เดิมอีกครั้งแล้วจับคู่ใหม่", "This column was not mapped at the last check so its values were not kept. Upload the file again and map it."]);
    const now = nowOf(opts);
    const r = await importTx(g, async (tx) => {
      if (!(await lockTry(tx, lockKey(g.unitId)))) throw new Abort(busy());
      const b = await readBatch(g, b0.id, tx);
      if (!b || b.status !== "DRAFT") throw new Abort(busy());
      const plan = await planOf(tx, g, b, kind, mapping, options, now);
      const upd = await tx.tripImportBatch.updateMany({
        where: { id: b.id, tenantId: g.tenantId, unitId: g.unitId, status: "DRAFT", version: b.version },
        data: { mapping: json(mapping), options: json(options), previewHash: plan.hash, summary: json(plan.summary), parsed: json(slimParsed(parsedOf(b), used)), version: { increment: 1 } },
      });
      if (upd.count !== 1) throw new Abort(busy());
      await writeRows(tx, g, b, kind, plan, false);
      return plan;
    });
    if (isFailR(r)) return r;
    return { ok: true, previewHash: r.hash, summary: r.summary, rows: previewRowsOf(r), issuesCsvReady: r.summary.mustFix + r.summary.warn > 0 };
  } catch {
    return failOf("UNAVAILABLE");
  }
}

// ═══════════════ 4. ยืนยัน (ทีละ ≤ 100 แถว) ═══════════════
export type TripImportApplyResult = { ok: true; status: "APPLIED" | "APPLYING"; done: number; failed: number; kept: number; skipped: number };
async function countsOf(g: { tenantId: string; unitId: string }, batchId: string) {
  const rows = await dbOf(g).tripImportRow.groupBy({ by: ["status"], where: { tenantId: g.tenantId, unitId: g.unitId, batchId }, _count: { _all: true } });
  const n = (s: string) => rows.find((r) => r.status === s)?._count._all ?? 0;
  return { done: n("DONE"), failed: n("FAILED"), kept: n("KEPT"), skipped: n("SKIPPED"), planned: n("PLANNED"), undone: n("UNDONE") };
}
const applyResult = async (g: { tenantId: string; unitId: string }, batchId: string, status: "APPLIED" | "APPLYING"): Promise<TripImportApplyResult> => {
  const c = await countsOf(g, batchId);
  return { ok: true, status, done: c.done, failed: c.failed, kept: c.kept, skipped: c.skipped };
};
/**
 * N6 ▸ claim มีสองสภาพ: "กำลังรัน" (claimToken สุ่ม) กับ "ว่าง" (claimToken ขึ้นต้น idle- · จบคำขอแบบ APPLYING แล้ว)
 * คีย์เดิมรับช่วงได้เฉพาะเมื่อว่าง · ระหว่างกำลังรันและ claim มีชีวิต ⇒ BUSY ทุกคีย์ · claim หมดอายุ ⇒ ผู้มีสิทธิ์ครบรับช่วงได้
 */
const IDLE = "idle-";
const runningClaim = (b: { claimToken: string | null; claimUntil: Date | null }, now: Date) => !!b.claimToken && !b.claimToken.startsWith(IDLE) && claimAlive(b, now);
const mayResume = (b: { claimToken: string | null; claimUntil: Date | null; applyKey: string | null }, key: string, now: Date) =>
  !claimAlive(b, now) || (b.applyKey === key && !runningClaim(b, now));

export async function applyTripImport(
  ctx: TripImportCtx,
  input: { unitId: string; batchId: string; previewHash: string; idempotencyKey: string },
  opts?: TripImportOpts,
): Promise<TripImportApplyResult | TripImportFail> {
  let held: { g: G; batchId: string; token: string } | null = null;
  try {
    if (!isRec(input)) return notFound();
    const g = await gate(ctx, input.unitId);
    if (isFailR(g)) return g;
    const b0 = await readBatch(g, input.batchId);
    const kind = b0 ? kindOf(b0) : null;
    if (!b0 || !kind) return notFound();
    if (!canAll(g.m, g.unitId, KIND_PERMS[kind])) return failOf("FORBIDDEN");
    const key = input.idempotencyKey;
    if (typeof key !== "string" || !/^[A-Za-z0-9_-]{8,90}$/.test(key)) return failOf("INVALID_INPUT", undefined, ["ต้องมีรหัสกันกดซ้ำ (8–90 ตัวอักษร A-Z a-z 0-9 _ -)", "An idempotency key is required (8–90 characters: letters, digits, _ or -)."]);
    const now = nowOf(opts);
    if (b0.status === "APPLIED") return applyResult(g, b0.id, "APPLIED");
    if (b0.status === "UNDONE") return failOf("BAD_STATE");
    if (b0.status === "UNDOING") return busy();
    const token = newToken();
    let started: Batch | TripImportFail;
    if (b0.status === "DRAFT") {
      if (!b0.previewHash || input.previewHash !== b0.previewHash) return failOf("STALE_PREVIEW");
      const mapping = mappingOf(kind, b0.mapping, parsedOf(b0).headers);
      const options = optionsOf(b0.options);
      if (!mapping || !options) return failOf("STALE_PREVIEW");
      started = await importTx(g, async (tx) => {
        if (!(await lockTry(tx, lockKey(g.unitId)))) throw new Abort(busy());
        const b = await readBatch(g, b0.id, tx);
        if (!b) throw new Abort(notFound());
        if (b.status !== "DRAFT" || b.version !== b0.version) throw new Abort(busy());
        const plan = await planOf(tx, g, b, kind, mapping, options, now);
        if (plan.hash !== input.previewHash) throw new Abort(failOf("STALE_PREVIEW"));
        if (plan.summary.mustFix > 0) throw new Abort(failOf("HAS_MUST_FIX", { mustFix: plan.summary.mustFix }));
        const upd = await tx.tripImportBatch.updateMany({
          where: { id: b.id, tenantId: g.tenantId, unitId: g.unitId, status: "DRAFT", version: b.version },
          data: {
            status: "APPLYING",
            claimToken: token,
            claimUntil: new Date(now.getTime() + CLAIM_MS),
            applyActorId: g.actorUserId,
            applyKey: key,
            summary: json(plan.summary),
            lastError: Prisma.DbNull,
            version: { increment: 1 },
          },
        });
        if (upd.count !== 1) throw new Abort(busy());
        await writeRows(tx, g, b, kind, plan, true);
        return (await readBatch(g, b.id, tx)) as Batch;
      });
    } else {
      // ทำต่อ (OD-5 + N6): คีย์อื่นระหว่าง claim มีชีวิต ⇒ BUSY · คีย์เดิมขณะกำลังรัน ⇒ BUSY (ไม่ยึด) · claim หมดอายุ ⇒ ผู้มีสิทธิ์ครบรับช่วง
      if (!mayResume(b0, key, now)) return busy();
      if (!(await initiatorOk(g, b0.applyActorId ?? "", kind))) return failOf("FORBIDDEN", { initiatorGone: true }, T.INITIATOR_GONE);
      started = await importTx(g, async (tx) => {
        if (!(await lockTry(tx, lockKey(g.unitId)))) throw new Abort(busy());
        const b = await readBatch(g, b0.id, tx);
        // m-1 ▸ ตรวจ claim ซ้ำในธุรกรรม (ไม่ใช่แค่ version)
        if (!b || b.status !== "APPLYING" || b.version !== b0.version || !mayResume(b, key, now)) throw new Abort(busy());
        const upd = await tx.tripImportBatch.updateMany({
          where: { id: b.id, tenantId: g.tenantId, unitId: g.unitId, status: "APPLYING", version: b.version },
          data: { claimToken: token, claimUntil: new Date(now.getTime() + CLAIM_MS), applyKey: key, version: { increment: 1 } },
        });
        if (upd.count !== 1) throw new Abort(busy());
        if (g.actorUserId !== b.applyActorId || !claimAlive(b, now))
          await audit(tx, g, g.actorUserId, "trips.import.resumed", b.id, { batchId: b.id, initiator: b.applyActorId, by: g.actorUserId, claimExpired: !claimAlive(b, now) });
        return (await readBatch(g, b.id, tx)) as Batch;
      });
    }
    if (isFailR(started)) return started;
    held = { g, batchId: started.id, token };
    // B4 ▸ บริการปลายทางเรียกในนามผู้เริ่มชุดเสมอ — ผู้เริ่มต้องยังเป็นสมาชิกที่มีสิทธิ์ครบ (ตรวจสด)
    const initiator = started.applyActorId ?? g.actorUserId;
    if (!(await initiatorOk(g, initiator, kind))) {
      await releaseClaim(g, started.id, token, "APPLYING");
      held = null;
      return failOf("FORBIDDEN", { initiatorGone: true }, T.INITIATOR_GONE);
    }
    const r = await runRows(g, started, kind, token, initiator, now);
    if (!(r.ok === true && r.status === "APPLIED")) await idleClaim(g, started.id, token);
    held = null;
    return r;
  } catch {
    if (held) await idleClaim(held.g, held.batchId, held.token);
    return failOf("UNAVAILABLE");
  }
}
/** ผู้เริ่มชุดยังเป็นสมาชิก เข้าหน่วยได้ และมีสิทธิ์นำเข้า + สิทธิ์ปลายทางครบ (ตรวจสด) */
async function initiatorOk(g: { tenantId: string; unitId: string }, userId: string, kind: TripImportKind): Promise<boolean> {
  if (!userId) return false;
  const im = await membershipOf(g.tenantId, userId);
  return !!im && canAccessUnit(im, g.unitId) && canAll(im, g.unitId, ["trips.import", ...KIND_PERMS[kind]]);
}
/** ปล่อย claim (คงสถานะ) ให้ทำต่อ/ย้อนได้ทันที */
async function releaseClaim(g: { tenantId: string; unitId: string }, batchId: string, token: string, status: "APPLYING" | "UNDOING", lastError?: Rec) {
  await dbOf(g)
    .tripImportBatch.updateMany({
      where: { id: batchId, tenantId: g.tenantId, unitId: g.unitId, status, claimToken: token },
      data: { claimUntil: null, ...(lastError ? { lastError: json(lastError) } : {}) },
    })
    .catch(() => undefined);
}
/** จบคำขอแบบ APPLYING: claim "ว่าง" (คง applyKey + claimUntil · คีย์เดิมรับช่วงต่อได้ทันที) */
async function idleClaim(g: { tenantId: string; unitId: string }, batchId: string, token: string) {
  await dbOf(g)
    .tripImportBatch.updateMany({
      where: { id: batchId, tenantId: g.tenantId, unitId: g.unitId, status: "APPLYING", claimToken: token },
      data: { claimToken: `${IDLE}${newToken()}`, version: { increment: 1 } },
    })
    .catch(() => undefined);
}
/** ต่ออายุ claim (CAS ด้วย token + version เพิ่ม · m-1) ในธุรกรรมของแถว — เสีย claim ⇒ BUSY */
async function holdClaim(tx: Tx, g: { tenantId: string; unitId: string }, batchId: string, token: string, status: "APPLYING" | "UNDOING", now: Date) {
  const u = await tx.tripImportBatch.updateMany({
    where: { id: batchId, tenantId: g.tenantId, unitId: g.unitId, status, claimToken: token },
    data: { claimUntil: new Date(now.getTime() + CLAIM_MS), version: { increment: 1 } },
  });
  if (u.count !== 1) throw new Abort(busy());
}

type RowRes = { status: "DONE" | "FAILED"; refType: string | null; refId: string | null; meta: Rec; issues: TripImportIssue[] };
type ImportRowRec = { id: string; rowNo: number; meta: Prisma.JsonValue; issues: Prisma.JsonValue };
const planPayload = (r: { meta: Prisma.JsonValue }): Rec => (isRec(r.meta) && isRec(r.meta.plan) ? r.meta.plan : {});
const metaOf = (r: { meta: Prisma.JsonValue }): Rec => (isRec(r.meta) ? r.meta : {});
/** ป้ายเวลาความพยายามของแถว (N4) — ค่าต่ำสุดของนาฬิกาฐานกับนาฬิกาเครื่อง (กันเหลื่อม) */
const attemptOf = (r: { meta: Prisma.JsonValue }): Date | null => {
  const v = metaOf(r).attemptAt;
  const d = typeof v === "string" ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
};
/** ช่วงเวลาที่บริการปลายทางอาจ commit หลังเริ่มความพยายาม = เพดาน tx ของบริการ (รอ 10 วิ + 60 วิ) + 5 วิ */
const ATTEMPT_WINDOW_MS = 75_000;

/** N4 ▸ จดความพยายามก่อนเรียกบริการสร้าง (tx เดียวกับการถือ claim) */
async function markAttempt(g: { tenantId: string; unitId: string }, batchId: string, row: ImportRowRec, token: string, now: Date): Promise<Date | TripImportFail> {
  return importTx(g, async (tx) => {
    await holdClaim(tx, g, batchId, token, "APPLYING", now);
    const t = await tx.$queryRaw<{ t: Date }[]>`SELECT clock_timestamp() AS t`;
    const dbNow = t[0]?.t instanceof Date ? t[0].t.getTime() : Date.now();
    const at = new Date(Math.min(dbNow, Date.now()));
    const meta = { ...metaOf(row), attemptAt: at.toISOString() };
    const u = await tx.tripImportRow.updateMany({ where: { id: row.id, tenantId: g.tenantId, unitId: g.unitId, batchId, status: "PLANNED" }, data: { meta: json(meta) } });
    if (u.count !== 1) throw new Abort(busy());
    row.meta = meta as Prisma.JsonValue;
    return at;
  });
}

async function runRows(g: G, b: Batch, kind: TripImportKind, token: string, initiator: string, now: Date): Promise<TripImportApplyResult | TripImportFail> {
  const t0 = Date.now();
  const db = dbOf(g);
  const actorCtx = { tenantId: g.tenantId, actorUserId: initiator };
  const rows = (await db.tripImportRow.findMany({
    where: { tenantId: g.tenantId, unitId: g.unitId, batchId: b.id, status: "PLANNED" },
    orderBy: { rowNo: "asc" },
    take: ROWS_PER_CALL,
    select: { id: true, rowNo: true, meta: true, issues: true },
  })) as ImportRowRec[];
  for (const row of rows) {
    const res = kind === "PRODUCTS" ? await productRow(g, b, row, actorCtx, initiator, token, now) : await departureRow(g, b, row, actorCtx, initiator, token, now);
    if (isFailR(res)) return res;
    const w = await importTx(g, async (tx) => {
      await holdClaim(tx, g, b.id, token, "APPLYING", now);
      // N1 ▸ ลายนิ้วมือสินค้าต่อแถว ณ แถวนี้ DONE (ตัวกั้น "ถูกแก้หลังนำเข้า" อ่านจากแถว — ย้อนชุดค้าง APPLYING ได้)
      const pid = kind === "PRODUCTS" && typeof res.meta.productId === "string" ? res.meta.productId : null;
      const print = pid ? (await productPrints(tx, g, [pid])).get(pid) : undefined;
      const u = await tx.tripImportRow.updateMany({
        where: { id: row.id, tenantId: g.tenantId, unitId: g.unitId, batchId: b.id, status: "PLANNED" },
        data: {
          status: res.status,
          refType: res.refType,
          refId: res.refId,
          meta: json({ ...metaOf(row), ...res.meta, ...(print ? { print } : {}) }),
          ...(res.issues.length ? { issues: json([...(Array.isArray(row.issues) ? (row.issues as unknown[]) : []), ...res.issues]) } : {}),
          ...(res.status === "FAILED" ? { externalRef: null } : {}),
        },
      });
      if (u.count !== 1) throw new Abort(busy());
      if (res.status === "FAILED") await audit(tx, g, initiator, "trips.import.row.failed", b.id, { batchId: b.id, rowNo: row.rowNo, codes: res.issues.map((i) => i.code) });
      return true;
    });
    if (isFailR(w)) return w;
    if (Date.now() - t0 > CALL_BUDGET_MS) break;
  }
  const left = await db.tripImportRow.count({ where: { tenantId: g.tenantId, unitId: g.unitId, batchId: b.id, status: "PLANNED" } });
  if (left > 0) return applyResult(g, b.id, "APPLYING");
  const manifest = await manifestOf(g, b, kind);
  const c = await countsOf(g, b.id);
  const fin = await importTx(g, async (tx) => {
    const u = await tx.tripImportBatch.updateMany({
      where: { id: b.id, tenantId: g.tenantId, unitId: g.unitId, status: "APPLYING", claimToken: token },
      data: {
        status: "APPLIED",
        committedAt: now,
        claimToken: null,
        claimUntil: null,
        createdRefs: json(manifest),
        summary: json({ ...(isRec(b.summary) ? b.summary : {}), done: c.done, failed: c.failed }),
        version: { increment: 1 },
      },
    });
    if (u.count !== 1) throw new Abort(busy());
    await audit(tx, g, initiator, "trips.import.applied", b.id, { batchId: b.id, kind, done: c.done, failed: c.failed, skipped: c.skipped, by: g.actorUserId });
    return true;
  });
  if (isFailR(fin)) return fin;
  return applyResult(g, b.id, "APPLIED");
}

/** ลายนิ้วมือสินค้า (OD-7: ตัวกั้น "ถูกแก้หลังนำเข้า" เทียบค่าที่จดไว้ ไม่เทียบนาฬิกา) */
async function productPrints(db: Tx | ReturnType<typeof dbOf>, g: { tenantId: string; unitId: string }, ids: string[]): Promise<Map<string, string>> {
  const rows = ids.length
    ? await (db as Tx).tripProduct.findMany({
        where: { tenantId: g.tenantId, unitId: g.unitId, id: { in: ids } },
        select: { id: true, slug: true, title: true, body: true, status: true, productType: true, currency: true, meetingPoint: true, disclosure: true, deepDive: true, crossBorder: true, publishedAt: true, updatedAt: true },
      })
    : [];
  return new Map(rows.map((r) => [r.id, sha256(stable({ ...r, publishedAt: iso(r.publishedAt), updatedAt: iso(r.updatedAt) }))]));
}
type Manifest = { type: "TripProduct" | "TripDeparture"; id: string; rowNo: number }[];
async function manifestOf(g: { tenantId: string; unitId: string }, b: Batch, kind: TripImportKind): Promise<Manifest> {
  const rows = await dbOf(g).tripImportRow.findMany({
    where: { tenantId: g.tenantId, unitId: g.unitId, batchId: b.id, status: { in: ["DONE", "FAILED"] }, refType: kind === "PRODUCTS" ? "TripProduct" : "TripDeparture", refId: { not: null } },
    select: { rowNo: true, refId: true },
    orderBy: { rowNo: "asc" },
  });
  return rows.map((r) => ({ type: kind === "PRODUCTS" ? ("TripProduct" as const) : ("TripDeparture" as const), id: r.refId!, rowNo: r.rowNo }));
}

const svcCall = async <R>(f: () => Promise<R>): Promise<R | { ok: false; code: string; message: string }> => {
  try {
    return await f();
  } catch {
    // m-11 ▸ ไม่เก็บข้อความ exception ดิบ (อาจมีค่าจากฐาน/ไฟล์) — รหัสอย่างเดียว
    return { ok: false, code: "SERVICE_ERROR", message: I.SERVICE_ERROR[0] };
  }
};
const failedRow = (iss: TripImportIssue, meta: Rec = {}, ref?: { refType: string; refId: string }): RowRes => ({ status: "FAILED", refType: ref?.refType ?? null, refId: ref?.refId ?? null, meta, issues: [iss] });
/** มีรายการที่ชี้โดยแถวนำเข้าอื่น (ของชุดใดก็ได้) อยู่แล้วหรือไม่ */
async function refTaken(g: { tenantId: string; unitId: string }, refType: string, refId: string, selfRowId: string) {
  return (await dbOf(g).tripImportRow.count({ where: { tenantId: g.tenantId, unitId: g.unitId, refType, refId, id: { not: selfRowId }, status: { in: ["DONE", "PLANNED", "UNDONE", "KEPT", "FAILED"] } } })) > 0;
}
/** N4 ▸ รายการที่มีอยู่เป็นผลความพยายามของแถวนี้: audit สร้างของผู้เริ่มชุด ∈ [attemptAt, attemptAt + หน้าต่าง] */
async function createdInAttempt(g: { tenantId: string; unitId: string }, action: string, targetId: string, initiator: string, attemptAt: Date) {
  const n = await dbOf(g).auditLog.count({
    where: { tenantId: g.tenantId, action, targetId, actorId: initiator, createdAt: { gte: attemptAt, lte: new Date(attemptAt.getTime() + ATTEMPT_WINDOW_MS) } },
  });
  return n > 0;
}
/** รอบในช่องเวลาของแถวที่เป็นผลความพยายามของแถวนี้ (ไม่มี attemptAt ⇒ ไม่ใช่) */
async function departureOfAttempt(g: { tenantId: string; unitId: string }, row: ImportRowRec, initiator: string): Promise<{ id: string } | null> {
  const p = planPayload(row);
  const at = attemptOf(row);
  const startsAt = typeof p.startsAt === "string" ? new Date(p.startsAt) : null;
  if (!at || !startsAt || typeof p.productId !== "string" || typeof p.optionId !== "string") return null;
  const d = await dbOf(g).tripDeparture.findFirst({ where: { tenantId: g.tenantId, unitId: g.unitId, productId: p.productId, optionId: p.optionId, startsAt }, select: { id: true, status: true } });
  if (!d || d.status === "CANCELLED") return null;
  if (await refTaken(g, "TripDeparture", d.id, row.id)) return null;
  return (await createdInAttempt(g, "trips.departure.create", d.id, initiator, at)) ? { id: d.id } : null;
}
/** N3 ▸ slug ของสินค้าใหม่ผูกกับแถว (TripImportRow.id — ใหม่ทุกครั้งที่เริ่มยืนยัน) */
const slugOfRow = (rowId: string) => `imp-${rowId.toLowerCase().replace(/[^a-z0-9]/g, "")}`.slice(0, 60);
/** สินค้าของแถว (slug ของแถว · ไม่รับสินค้าที่เก็บแล้ว) */
async function productOfRow(g: { tenantId: string; unitId: string }, rowId: string): Promise<{ id: string } | null> {
  return dbOf(g).tripProduct.findFirst({ where: { tenantId: g.tenantId, unitId: g.unitId, slug: slugOfRow(rowId), status: { not: "ARCHIVED" } }, select: { id: true } });
}

async function productRow(g: G, b: Batch, row: ImportRowRec, actorCtx: TripImportCtx, initiator: string, token: string, now: Date): Promise<RowRes | TripImportFail> {
  const db = dbOf(g);
  const p = planPayload(row);
  const name = String(p.name ?? "");
  const optionName = String(p.optionName ?? DEFAULT_OPTION.th);
  const productType = (["TOUR", "LIVEABOARD", "ATTRACTION"].includes(String(p.productType)) ? String(p.productType) : "TOUR") as TripImportProductType;
  let productId: string;
  let productCreated = false;
  if (typeof p.creatorRowNo === "number") {
    const cr = await db.tripImportRow.findFirst({ where: { tenantId: g.tenantId, unitId: g.unitId, batchId: b.id, rowNo: p.creatorRowNo }, select: { status: true, meta: true } });
    const pid = cr?.status === "DONE" && isRec(cr.meta) && typeof cr.meta.productId === "string" ? cr.meta.productId : null;
    if (!pid) return failedRow(issue("CREATOR_FAILED", "MUST_FIX", [`${I.CREATOR_FAILED[0]} (แถว ${p.creatorRowNo})`, `${I.CREATOR_FAILED[1]} (row ${p.creatorRowNo})`]));
    productId = pid;
  } else {
    const slug = slugOfRow(row.id);
    let hit = await productOfRow(g, row.id);
    if (!hit) {
      const at = await markAttempt(g, b.id, row, token, now);
      if (isFailR(at)) return at;
      const r = await svcCall(() => createProduct(actorCtx, { unitId: g.unitId, productType, slug, title: { th: name } }));
      if (r.ok) hit = { id: r.id };
      else if (r.code === "SLUG_TAKEN") hit = await productOfRow(g, row.id);
      if (!hit) return failedRow(serviceIssue(r));
    }
    productCreated = true; // slug ของแถวนี้ = สินค้าของแถวนี้ (รวมกรณีล้มหลัง commit ครั้งก่อน)
    productId = hit.id;
  }
  // N5(ก) ▸ ล้มหลังสร้างสินค้าแล้ว ⇒ แถว FAILED ที่ผูกสินค้าไว้ (ย้อนเก็บได้)
  const own = productCreated ? { refType: "TripProduct", refId: productId } : undefined;
  // ตัวเลือก (ตามชื่อ ⇒ ทำซ้ำได้ · ไม่มีสองตัวรันแถวเดียวกัน ตาม N6)
  const opts = await db.tripOption.findMany({ where: { tenantId: g.tenantId, unitId: g.unitId, productId }, select: { id: true, name: true, active: true } });
  let optionId = opts.find((o) => o.active && nameKey(i18nTh(o.name)) === nameKey(optionName))?.id ?? null;
  let optionCreated = false;
  if (!optionId) {
    const name18n = { th: optionName };
    const r = await svcCall(() => createOption(actorCtx, { unitId: g.unitId, productId, name: name18n, ...(typeof p.durationMin === "number" ? { durationMin: p.durationMin } : {}) }));
    if (!r.ok) return failedRow(serviceIssue(r), { productId, productCreated }, own);
    optionId = r.id;
    optionCreated = true;
  }
  // ราคาปลีกต่อประเภทผู้เดินทาง (setPrice = upsert ⇒ ทำซ้ำได้) · ไม่มีด่านสิทธิ์ในตัว ⇒ ด่านรวมตรวจ trips.price.edit แล้ว
  const prod = await db.tripProduct.findFirst({ where: { tenantId: g.tenantId, unitId: g.unitId, id: productId }, select: { currency: true } });
  const pax = await db.tripPaxType.findMany({ where: { tenantId: g.tenantId, unitId: g.unitId, productId, code: { in: ["ADULT", "CHILD"] }, active: true }, select: { id: true, code: true } });
  const sellCtx = { tenantId: g.tenantId, unitId: g.unitId, channel: "COUNTER" as const, actor: { kind: "STAFF" as const, userId: initiator }, now };
  const issues: TripImportIssue[] = [];
  const priceIds: string[] = [];
  const prices: [string, unknown][] = [
    ["ADULT", p.adultSatang],
    ["CHILD", p.childSatang],
  ];
  const partial = { productId, optionId, productCreated, optionCreated };
  for (const [code, amount] of prices) {
    if (typeof amount !== "number") continue;
    const pt = pax.find((x) => x.code === code);
    if (!pt) {
      if (code === "ADULT") return failedRow(issue("SERVICE_ERROR", "MUST_FIX"), partial, own);
      issues.push(issue("CHILD_TYPE_MISSING", "WARN"));
      continue;
    }
    const r = await svcCall(() => setPrice(sellCtx, { productId, optionId, paxTypeId: pt.id, currency: prod?.currency ?? "THB", amountMinor: amount }));
    if (!r.ok) return failedRow(serviceIssue(r), partial, own);
    priceIds.push((r as { value: { id: string } }).value.id);
  }
  return {
    status: "DONE",
    refType: productCreated ? "TripProduct" : "TripOption",
    refId: productCreated ? productId : optionId,
    meta: { ...partial, priceIds },
    issues,
  };
}

async function departureRow(g: G, b: Batch, row: ImportRowRec, actorCtx: TripImportCtx, initiator: string, token: string, now: Date): Promise<RowRes | TripImportFail> {
  const db = dbOf(g);
  const p = planPayload(row);
  const productId = String(p.productId ?? "");
  const optionId = String(p.optionId ?? "");
  const startsAt = typeof p.startsAt === "string" ? new Date(p.startsAt) : null;
  if (!productId || !optionId || !startsAt || typeof p.localDate !== "string" || typeof p.departTimeMin !== "number" || typeof p.capacity !== "number") return failedRow(issue("SERVICE_ERROR", "MUST_FIX"));
  const adoptOrFail = async (): Promise<RowRes | null> => {
    const d = await db.tripDeparture.findFirst({ where: { tenantId: g.tenantId, unitId: g.unitId, productId, optionId, startsAt }, select: { id: true, status: true } });
    if (!d) return null;
    // N4 ▸ รับเป็นของแถวเฉพาะเมื่อเป็นผลความพยายามของแถวนี้ (มี attemptAt + audit สร้างของผู้เริ่มชุดอยู่ในหน้าต่างเวลา)
    const mine = await departureOfAttempt(g, row, initiator);
    if (mine && mine.id === d.id) return { status: "DONE", refType: "TripDeparture", refId: d.id, meta: { departureId: d.id, adopted: true }, issues: [] };
    return failedRow(issue(d.status === "CANCELLED" ? "SLOT_CANCELLED_BEFORE" : "EXISTS_NOT_OURS", "MUST_FIX"));
  };
  const before = await adoptOrFail();
  if (before) return before;
  const at = await markAttempt(g, b.id, row, token, now);
  if (isFailR(at)) return at;
  const r = await svcCall(() =>
    createDeparture(
      actorCtx,
      { unitId: g.unitId, productId, optionId, localDate: p.localDate, departTimeMin: p.departTimeMin, capacity: p.capacity, ...(typeof p.minPax === "number" ? { minPax: p.minPax } : {}) },
      { now },
    ),
  );
  if (r.ok) return { status: "DONE", refType: "TripDeparture", refId: r.id, meta: { departureId: r.id }, issues: [] };
  if (r.code === "DUPLICATE_DEPARTURE") return (await adoptOrFail()) ?? failedRow(serviceIssue(r));
  // บริการล้มแบบ throw อาจ commit แล้ว ⇒ ตรวจผลความพยายามอีกครั้ง
  const late = await departureOfAttempt(g, row, initiator);
  if (late) return { status: "DONE", refType: "TripDeparture", refId: late.id, meta: { departureId: late.id, adopted: true }, issues: [] };
  return failedRow(serviceIssue(r));
}

// ═══════════════ 5. ย้อนกลับทั้งชุด ═══════════════
export type TripImportUndoResult = { ok: true; status: "UNDONE"; undone: number; kept: TripImportBlocker[] };
/** สิ้นวันของวัน committedAt + undoDays ตามเขตเวลาของหน่วย (m-7) */
function undoDeadline(committedAt: Date, undoDays: number, tz: string): Date {
  const ymd = utcToLocal(tz, committedAt).ymd;
  return new Date(localToUtc(tz, addDaysYmd(ymd, undoDays + 1), 0).getTime() - 1);
}
const blocker = (code: string, rowNo: number | null, refId: string | null, msg: [string, string]): TripImportBlocker => ({ code, rowNo, refId, reason: msg[0], reasonEn: msg[1] });
type UndoRow = { id: string; rowNo: number; status: string; refType: string | null; refId: string | null; meta: Prisma.JsonValue };
/** แถวที่มีของให้ย้อน: DONE ทุกแถว + FAILED ที่ผูกสินค้าที่สร้างแล้ว (N5 ก) */
async function undoRowsOf(g: { tenantId: string; unitId: string }, batchId: string): Promise<UndoRow[]> {
  return dbOf(g).tripImportRow.findMany({
    where: { tenantId: g.tenantId, unitId: g.unitId, batchId, OR: [{ status: "DONE" }, { status: "FAILED", refId: { not: null } }] },
    orderBy: { rowNo: "desc" },
    select: { id: true, rowNo: true, status: true, refType: true, refId: true, meta: true },
  });
}
/** ลายนิ้วมือที่จดของสินค้า = ค่าในแถวล่าสุด (เลขแถวมากสุด) ที่แตะสินค้านั้น */
function expectedPrints(rows: UndoRow[]): Map<string, string> {
  const out = new Map<string, { rowNo: number; print: string }>();
  for (const r of rows) {
    const m = metaOf(r);
    if (typeof m.productId !== "string" || typeof m.print !== "string") continue;
    const cur = out.get(m.productId);
    if (!cur || r.rowNo > cur.rowNo) out.set(m.productId, { rowNo: r.rowNo, print: m.print });
  }
  return new Map([...out].map(([k, v]) => [k, v.print]));
}

/** ตัวกั้นของสินค้าชุดหนึ่ง (เรียกซ้ำรายสินค้าก่อนเก็บ · m-2) */
async function productBlockers(g: { tenantId: string; unitId: string }, rows: UndoRow[], pids: string[]): Promise<TripImportBlocker[]> {
  const db = dbOf(g);
  const out: TripImportBlocker[] = [];
  if (!pids.length) return out;
  const live = await db.tripProduct.findMany({ where: { tenantId: g.tenantId, unitId: g.unitId, id: { in: pids }, status: { not: "ARCHIVED" } }, select: { id: true } });
  const liveIds = live.map((x) => x.id);
  if (!liveIds.length) return out;
  const rowOf = (pid: string) => rows.find((r) => r.refType === "TripProduct" && r.refId === pid)?.rowNo ?? null;
  // รอบบนสินค้าที่นำเข้า (ไม่นับที่ยกเลิกแล้ว): มาจากชุดนำเข้าอื่น ⇒ DEPENDENT_BATCH · สร้างเอง ⇒ PRODUCT_IN_USE
  const deps = await db.tripDeparture.findMany({ where: { tenantId: g.tenantId, unitId: g.unitId, productId: { in: liveIds }, status: { not: "CANCELLED" } }, select: { id: true, productId: true } });
  const depRefs = deps.length
    ? await db.tripImportRow.findMany({ where: { tenantId: g.tenantId, unitId: g.unitId, refType: "TripDeparture", refId: { in: deps.map((d) => d.id) }, status: "DONE" }, select: { refId: true, batchId: true } })
    : [];
  for (const d of deps) {
    const child = depRefs.find((x) => x.refId === d.id);
    const rowNo = rowOf(d.productId);
    out.push(
      child
        ? blocker("DEPENDENT_BATCH", rowNo, d.id, [`สินค้าของแถว ${rowNo} มีรอบจากชุดนำเข้าอื่น (${child.batchId}) — ย้อนชุดนั้นก่อน`, `The product of row ${rowNo} has departures from another import batch (${child.batchId}). Undo that batch first.`])
        : blocker("PRODUCT_IN_USE", rowNo, d.id, [`สินค้าของแถว ${rowNo} มีรอบที่สร้างนอกชุดนี้แล้ว`, `The product of row ${rowNo} has departures created outside this batch.`]),
    );
  }
  const booked = await db.tripBooking.findMany({ where: { tenantId: g.tenantId, unitId: g.unitId, productId: { in: liveIds } }, select: { productId: true }, distinct: ["productId"] });
  for (const x of booked) out.push(blocker("PRODUCT_IN_USE", rowOf(x.productId), x.productId, [`สินค้าของแถว ${rowOf(x.productId)} มีการจองแล้ว`, `The product of row ${rowOf(x.productId)} already has bookings.`]));
  // N1 ▸ ลายนิ้วมือจดต่อแถวตอน DONE/FAILED (ไม่อ่าน createdRefs ที่เขียนตอนจบชุด)
  const expected = expectedPrints(rows);
  const prints = await productPrints(db, g, liveIds);
  for (const pid of liveIds) {
    const want = expected.get(pid);
    if (!want || want !== prints.get(pid))
      out.push(blocker("PRODUCT_IN_USE", rowOf(pid), pid, [`สินค้าของแถว ${rowOf(pid)} ถูกแก้หลังนำเข้า`, `The product of row ${rowOf(pid)} was edited after the import.`]));
  }
  return out;
}
async function undoBlockers(g: { tenantId: string; unitId: string }, batchId: string, kind: TripImportKind): Promise<TripImportBlocker[]> {
  const rows = await undoRowsOf(g, batchId);
  if (kind === "PRODUCTS")
    return productBlockers(
      g,
      rows,
      rows.filter((r) => r.refType === "TripProduct" && r.refId).map((r) => r.refId!),
    );
  const out: TripImportBlocker[] = [];
  const ids = rows.filter((r) => r.refType === "TripDeparture" && r.refId).map((r) => r.refId!);
  const deps = ids.length ? await dbOf(g).tripDeparture.findMany({ where: { tenantId: g.tenantId, unitId: g.unitId, id: { in: ids } }, select: { id: true, sold: true, held: true, reserved: true, status: true } }) : [];
  for (const d of deps) {
    if (d.status === "CANCELLED") continue;
    const used = d.sold + d.held + d.reserved;
    if (used > 0) {
      const rowNo = rows.find((r) => r.refId === d.id)?.rowNo ?? null;
      out.push(blocker("DEPARTURE_SOLD", rowNo, d.id, [`รอบของแถว ${rowNo} มีที่นั่งถูกถือ/ขาย/กันโควตาแล้ว ${used} ที่ — ย้อนทั้งชุดไม่ได้`, `The departure of row ${rowNo} already has ${used} seats held, sold or reserved.`]));
    }
  }
  return out;
}

/** N5(ข) ▸ ย้อนชุดค้าง APPLYING: แถว PLANNED ที่เคยเรียกบริการ (มี attemptAt) — ถ้าบริการ commit แล้ว ⇒ DONE (ถูกย้อนต่อ) · ที่เหลือ ⇒ SKIPPED (OD-6) */
async function recoverPlanned(g: { tenantId: string; unitId: string }, b: Batch, kind: TripImportKind, token: string, now: Date) {
  const db = dbOf(g);
  const rows = (await db.tripImportRow.findMany({ where: { tenantId: g.tenantId, unitId: g.unitId, batchId: b.id, status: "PLANNED" }, select: { id: true, rowNo: true, meta: true, issues: true } })) as ImportRowRec[];
  const initiator = b.applyActorId ?? "";
  for (const row of rows) {
    if (!attemptOf(row) || !initiator) continue;
    let ref: { refType: string; refId: string; meta: Rec } | null = null;
    if (kind === "DEPARTURES") {
      const d = await departureOfAttempt(g, row, initiator);
      if (d) ref = { refType: "TripDeparture", refId: d.id, meta: { departureId: d.id, adopted: true } };
    } else if (typeof planPayload(row).creatorRowNo !== "number") {
      const pr = await productOfRow(g, row.id);
      if (pr) ref = { refType: "TripProduct", refId: pr.id, meta: { productId: pr.id, productCreated: true, recovered: true } };
    }
    if (!ref) continue;
    const r = ref;
    const w = await importTx(g, async (tx) => {
      await holdClaim(tx, g, b.id, token, "UNDOING", now);
      const print = r.refType === "TripProduct" ? (await productPrints(tx, g, [r.refId])).get(r.refId) : undefined;
      await tx.tripImportRow.updateMany({
        where: { id: row.id, tenantId: g.tenantId, unitId: g.unitId, status: "PLANNED" },
        data: { status: "DONE", refType: r.refType, refId: r.refId, meta: json({ ...metaOf(row), ...r.meta, ...(print ? { print } : {}) }) },
      });
      return true;
    });
    if (isFailR(w)) return w;
  }
  await db.tripImportRow.updateMany({ where: { tenantId: g.tenantId, unitId: g.unitId, batchId: b.id, status: "PLANNED" }, data: { status: "SKIPPED", externalRef: null } });
  return true;
}

/**
 * N2 ▸ "หยุดย้อน": UNDOING → APPLIED (CAS) · แถวที่ย้อนแล้วคง UNDONE · ที่เหลือคง DONE · lastError + audit undo_halted
 * ปล่อยดัชนีทำงานของหน่วย · ย้อนต่อได้ภายในกำหนดเดิม (committedAt ไม่เปลี่ยน · ชุดค้าง APPLYING ไม่มี ⇒ ตั้งเป็นตอนนี้)
 */
async function haltUndo(g: G, b: Batch, cas: { token: string } | { version: number }, blockers: TripImportBlocker[], now: Date): Promise<TripImportFail> {
  const c = await countsOf(g, b.id);
  const remaining = (await undoRowsOf(g, b.id)).length;
  const lastError = { haltedAt: now.toISOString(), undone: c.undone, remaining, blockers };
  const r = await importTx(g, async (tx) => {
    const u = await tx.tripImportBatch.updateMany({
      where: { id: b.id, tenantId: g.tenantId, unitId: g.unitId, status: "UNDOING", ...("token" in cas ? { claimToken: cas.token } : { version: cas.version }) },
      data: { status: "APPLIED", committedAt: b.committedAt ?? now, claimToken: null, claimUntil: null, lastError: json(lastError), version: { increment: 1 } },
    });
    if (u.count !== 1) throw new Abort(busy());
    await audit(tx, g, g.actorUserId, "trips.import.undo_halted", b.id, { batchId: b.id, undone: c.undone, remaining, codes: blockers.map((x) => x.code) });
    return true;
  });
  if (isFailR(r)) return r;
  const msg: [string, string] =
    c.undone > 0
      ? [
          `ย้อนไปแล้ว ${c.undone} รายการ ยังเหลือ ${remaining} รายการที่ย้อนไม่ได้ — ชุดกลับเป็น "นำเข้าแล้ว" ดูเหตุด้านล่าง แก้แล้วกดย้อนอีกครั้งได้ภายในกำหนดเดิม`,
          `${c.undone} items were undone and ${remaining} could not be. The batch is back to "imported". See the reasons below; fix them and undo again within the original window.`,
        ]
      : [
          `ย้อนชุดนี้ไม่ได้ ยังเหลือ ${remaining} รายการ — ชุดกลับเป็น "นำเข้าแล้ว" ดูเหตุด้านล่าง`,
          `This batch could not be undone; ${remaining} items remain. The batch is back to "imported". See the reasons below.`,
        ];
  return failOf("UNDO_BLOCKED", { blockers, partial: c.undone > 0, halted: true, undone: c.undone, remaining }, msg);
}

export async function undoTripImport(ctx: TripImportCtx, input: { unitId: string; batchId: string; reason: string }, opts?: TripImportOpts): Promise<TripImportUndoResult | TripImportFail> {
  try {
    if (!isRec(input)) return notFound();
    const reason = typeof input.reason === "string" ? input.reason.replace(/[\u0000-\u001f\u007f-\u009f‪-‮⁦-⁩]/g, " ").trim().slice(0, 500) : "";
    const g = await gate(ctx, input.unitId);
    if (isFailR(g)) return g;
    const b0 = await readBatch(g, input.batchId);
    const kind = b0 ? kindOf(b0) : null;
    if (!b0 || !kind) return notFound();
    if (chars(reason) < 3) return failOf("INVALID_INPUT", undefined, ["ใส่เหตุผลการย้อนกลับอย่างน้อย 3 ตัวอักษร", "Give a reason of at least 3 characters for the undo."]);
    if (!canAll(g.m, g.unitId, UNDO_PERMS[kind])) return failOf("FORBIDDEN");
    const now = nowOf(opts);
    if (b0.status === "UNDONE") {
      const c = await countsOf(g, b0.id);
      return { ok: true, status: "UNDONE", undone: c.undone, kept: [] };
    }
    if (b0.status === "DRAFT") return failOf("NOT_APPLIED");
    if ((b0.status === "APPLYING" || b0.status === "UNDOING") && claimAlive(b0, now)) return busy();
    if (b0.status === "APPLIED" && b0.committedAt) {
      const st = await settingsOf(g.tenantId, g.unitId);
      const dl = undoDeadline(b0.committedAt, st.undoDays, g.tz);
      if (now.getTime() > dl.getTime()) return failOf("UNDO_EXPIRED", { deadline: iso(dl) });
    }
    const pre = await undoBlockers(g, b0.id, kind);
    if (pre.length) {
      // ชุดค้าง UNDOING (ทำต่อ) เจอตัวกั้น ⇒ หยุดย้อน (ไม่เป็นทางตัน) · ชุดอื่น ⇒ ปฏิเสธโดยไม่เปลี่ยนอะไร
      if (b0.status === "UNDOING") return await haltUndo(g, b0, { version: b0.version }, pre, now);
      const c0 = await countsOf(g, b0.id);
      if (c0.undone > 0)
        return failOf("UNDO_BLOCKED", { blockers: pre, partial: true, undone: c0.undone }, [
          `ย้อนต่อไม่ได้ — ก่อนหน้านี้ย้อนไปแล้ว ${c0.undone} รายการ ครั้งนี้ไม่มีรายการถูกย้อนเพิ่ม ชุดยังเป็น "นำเข้าแล้ว" ดูเหตุด้านล่าง`,
          `Cannot continue the undo. ${c0.undone} items were undone earlier; nothing more changed this time. See the reasons below.`,
        ]);
      return failOf("UNDO_BLOCKED", { blockers: pre, partial: false });
    }
    const token = newToken();
    const started = await importTx(g, async (tx) => {
      if (!(await lockTry(tx, lockKey(g.unitId)))) throw new Abort(busy());
      const b = await readBatch(g, b0.id, tx);
      if (!b || b.status !== b0.status || b.version !== b0.version || (b.status !== "APPLIED" && claimAlive(b, now))) throw new Abort(busy());
      const u = await tx.tripImportBatch.updateMany({
        where: { id: b.id, tenantId: g.tenantId, unitId: g.unitId, status: b.status, version: b.version },
        data: { status: "UNDOING", claimToken: token, claimUntil: new Date(now.getTime() + CLAIM_MS), lastError: Prisma.DbNull, version: { increment: 1 } },
      });
      if (u.count !== 1) throw new Abort(busy());
      return (await readBatch(g, b.id, tx)) as Batch;
    });
    if (isFailR(started)) return started;
    // N5(ข) + OD-6 ▸ แถวค้าง PLANNED: ของที่บริการ commit แล้ว ⇒ DONE (ย้อนต่อ) · ที่เหลือ SKIPPED
    const rec = await recoverPlanned(g, started, kind, token, now);
    if (isFailR(rec)) return rec;
    const post = await undoBlockers(g, started.id, kind);
    if (post.length) return await haltUndo(g, started, { token }, post, now);
    const actorCtx = { tenantId: g.tenantId, actorUserId: g.actorUserId };
    const db = dbOf(g);
    const why = `ย้อนชุดนำเข้า ${b0.id}`;
    const rows = await undoRowsOf(g, started.id);
    const markUndone = async (ids: string[]) =>
      importTx(g, async (tx) => {
        await holdClaim(tx, g, started.id, token, "UNDOING", now);
        await tx.tripImportRow.updateMany({ where: { id: { in: ids }, tenantId: g.tenantId, unitId: g.unitId, status: { in: ["DONE", "FAILED"] } }, data: { status: "UNDONE", externalRef: null } });
        return true;
      });
    if (kind === "DEPARTURES") {
      for (const r of rows) {
        if (r.refType === "TripDeparture" && r.refId) {
          const d = await db.tripDeparture.findFirst({ where: { tenantId: g.tenantId, unitId: g.unitId, id: r.refId }, select: { status: true } });
          if (d && d.status !== "CANCELLED") {
            const x = await svcCall(() => cancelDeparture(actorCtx, { unitId: g.unitId, departureId: r.refId!, reason: why }, { now }));
            if (!x.ok) {
              const iss = serviceIssue(x);
              return await haltUndo(g, started, { token }, [blocker(iss.code, r.rowNo, r.refId, [iss.reason, iss.reasonEn])], now);
            }
          }
        }
        const w = await markUndone([r.id]);
        if (isFailR(w)) return w;
      }
    } else {
      // สินค้า: เก็บทีละชิ้น (ตัวกั้นรายชิ้นตรวจซ้ำทันทีก่อนเก็บ · m-2) แล้วแถวทุกแถวที่แตะสินค้านั้นเป็น UNDONE พร้อมกัน
      const creators = rows.filter((r) => r.refType === "TripProduct" && r.refId);
      for (const r of creators) {
        const pid = r.refId!;
        const pr = await db.tripProduct.findFirst({ where: { tenantId: g.tenantId, unitId: g.unitId, id: pid }, select: { status: true } });
        if (pr && pr.status !== "ARCHIVED") {
          const now2 = await undoRowsOf(g, started.id);
          const bl = await productBlockers(g, now2, [pid]);
          if (bl.length) return await haltUndo(g, started, { token }, bl, now);
          const x = await svcCall(() => archiveProduct(actorCtx, { unitId: g.unitId, productId: pid, confirm: true, reason: why }));
          if (!x.ok) {
            const iss = serviceIssue(x);
            return await haltUndo(g, started, { token }, [blocker(iss.code, r.rowNo, pid, [iss.reason, iss.reasonEn])], now);
          }
        }
        const touching = rows.filter((x) => x.id === r.id || metaOf(x).productId === pid).map((x) => x.id);
        const w = await markUndone(touching);
        if (isFailR(w)) return w;
      }
      const rest = rows.filter((x) => !creators.some((c) => c.id === x.id) && !creators.some((c) => metaOf(x).productId === c.refId)).map((x) => x.id);
      if (rest.length) {
        const w = await markUndone(rest);
        if (isFailR(w)) return w;
      }
    }
    const c = await countsOf(g, started.id);
    const fin = await importTx(g, async (tx) => {
      const u = await tx.tripImportBatch.updateMany({
        where: { id: started.id, tenantId: g.tenantId, unitId: g.unitId, status: "UNDOING", claimToken: token },
        data: { status: "UNDONE", undoneAt: now, undoneById: g.actorUserId, undoReason: reason, claimToken: null, claimUntil: null, lastError: Prisma.DbNull, version: { increment: 1 } },
      });
      if (u.count !== 1) throw new Abort(busy());
      await audit(tx, g, g.actorUserId, "trips.import.undone", started.id, { batchId: started.id, kind, undone: c.undone, skipped: c.skipped, reason });
      return true;
    });
    if (isFailR(fin)) return fin;
    return { ok: true, status: "UNDONE", undone: c.undone, kept: [] };
  } catch {
    return failOf("UNAVAILABLE");
  }
}

// ═══════════════ 6. อ่าน ═══════════════
async function viewOf(g: { tenantId: string; unitId: string; tz: string }, b: Batch, undoDays: number, withRows: boolean): Promise<TripImportView> {
  const kind = kindOf(b);
  const p = parsedOf(b);
  const c = await countsOf(g, b.id);
  const rows = withRows
    ? await dbOf(g).tripImportRow.findMany({
        where: { tenantId: g.tenantId, unitId: g.unitId, batchId: b.id },
        orderBy: { rowNo: "asc" },
        take: PREVIEW_ROWS,
        select: { rowNo: true, action: true, severity: true, label: true, issues: true, status: true, refType: true, refId: true },
      })
    : [];
  return {
    batchId: b.id,
    kind: b.kind,
    fileName: safeEcho(b.fileName, 200),
    format: b.format,
    sheet: b.sheet,
    status: statusOf(b.status),
    rowCount: b.rowCount,
    columnCount: b.columnCount,
    headers: headersOf(p),
    mapping: kind && isRec(b.mapping) ? (mappingOf(kind, b.mapping, p.headers) ?? null) : null,
    options: b.options ? optionsOf(b.options) : null,
    summary: isRec(b.summary) ? (b.summary as unknown as TripImportSummary) : null,
    previewHash: b.previewHash,
    done: c.done,
    failed: c.failed,
    createdById: b.createdById,
    createdAt: b.createdAt.toISOString(),
    committedAt: iso(b.committedAt),
    undoneAt: iso(b.undoneAt),
    undoReason: b.undoReason,
    undoDeadline: b.status === "APPLIED" && b.committedAt ? iso(undoDeadline(b.committedAt, undoDays, g.tz)) : null,
    purged: !!b.parsedPurgedAt,
    rows: rows.map((r) => ({
      rowNo: r.rowNo,
      action: r.action as TripImportAction,
      severity: r.severity as TripImportSeverity,
      label: r.label ?? "",
      issues: Array.isArray(r.issues) ? (r.issues as unknown as TripImportIssue[]) : [],
      status: r.status,
      refType: r.refType,
      refId: r.refId,
    })),
  };
}
export async function getTripImport(ctx: TripImportCtx, input: { unitId: string; batchId: string }): Promise<({ ok: true } & TripImportView) | TripImportFail> {
  try {
    if (!isRec(input)) return notFound();
    const g = await gate(ctx, input.unitId);
    if (isFailR(g)) return g.code === "FORBIDDEN" ? notFound() : g;
    const b = await readBatch(g, input.batchId);
    if (!b) return notFound();
    const st = await settingsOf(g.tenantId, g.unitId);
    return { ok: true, ...(await viewOf(g, b, st.undoDays, true)) };
  } catch {
    return failOf("UNAVAILABLE");
  }
}
export async function listTripImports(ctx: TripImportCtx, input: { unitId: string }): Promise<{ ok: true; items: Omit<TripImportView, "rows" | "headers" | "mapping">[] } | TripImportFail> {
  try {
    if (!isRec(input)) return notFound();
    const g = await gate(ctx, input.unitId);
    if (isFailR(g)) return g.code === "FORBIDDEN" ? notFound() : g;
    const st = await settingsOf(g.tenantId, g.unitId);
    const bs = (await dbOf(g).tripImportBatch.findMany({ where: { tenantId: g.tenantId, unitId: g.unitId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 200 })) as Batch[];
    const items: Omit<TripImportView, "rows" | "headers" | "mapping">[] = [];
    for (const b of bs) {
      const v = await viewOf(g, b, st.undoDays, false);
      const { rows: _r, headers: _h, mapping: _m, ...rest } = v;
      void _r;
      void _h;
      void _m;
      items.push(rest);
    }
    return { ok: true, items };
  } catch {
    return failOf("UNAVAILABLE");
  }
}

// ═══════════════ 7. รายงานแถวผิด (CSV · กัน CSV injection) ═══════════════
const SEV_TH: Record<string, string> = { MUST_FIX: "ต้องแก้", WARN: "เตือน", OK: "ข้อมูล" };
export async function tripImportIssuesCsv(ctx: TripImportCtx, input: { unitId: string; batchId: string }): Promise<{ ok: true; csv: string; fileName: string } | TripImportFail> {
  try {
    if (!isRec(input)) return notFound();
    const g = await gate(ctx, input.unitId);
    if (isFailR(g)) return g.code === "FORBIDDEN" ? notFound() : g;
    const b = await readBatch(g, input.batchId);
    if (!b) return notFound();
    const rows = await dbOf(g).tripImportRow.findMany({
      where: { tenantId: g.tenantId, unitId: g.unitId, batchId: b.id },
      orderBy: { rowNo: "asc" },
      select: { rowNo: true, action: true, status: true, label: true, issues: true },
    });
    const lines = [safeCsvLine(["แถว", "รายการในไฟล์", "ระดับ", "รหัส", "เหตุ", "สถานะ"])];
    for (const r of rows) {
      const issues = Array.isArray(r.issues) ? (r.issues as unknown[]).filter(isRec) : [];
      for (const i of issues) {
        lines.push(safeCsvLine([String(r.rowNo), r.label ?? "", SEV_TH[String(i.severity)] ?? String(i.severity ?? ""), String(i.code ?? ""), String(i.reason ?? ""), r.status]));
      }
    }
    return { ok: true, csv: `﻿${lines.join("\r\n")}\r\n`, fileName: `import-issues-${b.id}.csv` };
  } catch {
    return failOf("UNAVAILABLE");
  }
}

// ═══════════════ 8. ลบตามกำหนด (PDPA ม.37(3) · มติ: ไฟล์ต้นฉบับ + ข้อมูลที่แยกแล้ว) ═══════════════
export type TripImportPurgeResult = { ok: true; draftsDeleted: number; purged: number; filesDeleted: number };
async function purgeUnit(g: { tenantId: string; unitId: string }, now: Date, opts: TripImportOpts | undefined, keepId?: string): Promise<TripImportPurgeResult> {
  const db = dbOf(g);
  const st = await settingsOf(g.tenantId, g.unitId);
  const delDeps = opts?.del ? { del: opts.del } : undefined;
  let filesDeleted = 0;
  const dropFile = async (fileId: string | null) => {
    if (!fileId) return true;
    const r = await deleteFileAsset({ tenantId: g.tenantId }, fileId, delDeps).catch(() => ({ ok: false as const }));
    if (r.ok) filesDeleted++;
    return r.ok;
  };
  // ร่างค้าง > 7 วัน ⇒ ลบทิ้ง (ไฟล์ + แถว + ชุด)
  const drafts = await db.tripImportBatch.findMany({
    where: { tenantId: g.tenantId, unitId: g.unitId, status: "DRAFT", createdAt: { lt: new Date(now.getTime() - DRAFT_KEEP_DAYS * DAY_MS) }, ...(keepId ? { id: { not: keepId } } : {}) },
    select: { id: true, fileId: true, version: true },
    take: 200,
  });
  let draftsDeleted = 0;
  for (const d of drafts) {
    if (!(await dropFile(d.fileId))) continue;
    const r = await importTx(g, async (tx) => {
      const n = await tx.tripImportBatch.deleteMany({ where: { id: d.id, tenantId: g.tenantId, unitId: g.unitId, status: "DRAFT", version: d.version } });
      if (n.count === 1) await tx.tripImportRow.deleteMany({ where: { tenantId: g.tenantId, unitId: g.unitId, OR: [{ batchId: d.id }, { batchId: { startsWith: `${d.id}~` } }] } });
      return n.count;
    });
    if (!isFailR(r)) draftsDeleted += r;
  }
  // ชุดปิดแล้ว ⇒ พ้น max(undoDays, keepFileDays) หลังปิด ⇒ ลบไฟล์ + ล้าง parsed/proposal/lastError + issues/label ของแถว
  const keepMs = Math.max(st.undoDays, st.keepFileDays) * DAY_MS;
  const closed = await db.tripImportBatch.findMany({
    where: { tenantId: g.tenantId, unitId: g.unitId, status: { in: ["APPLIED", "UNDONE"] }, parsedPurgedAt: null },
    select: { id: true, fileId: true, committedAt: true, undoneAt: true },
    take: 500,
  });
  let purged = 0;
  for (const b of closed) {
    const closedAt = b.undoneAt ?? b.committedAt;
    if (!closedAt || closedAt.getTime() + keepMs > now.getTime()) continue;
    if (!(await dropFile(b.fileId))) continue;
    const r = await importTx(g, async (tx) => {
      const n = await tx.tripImportBatch.updateMany({
        where: { id: b.id, tenantId: g.tenantId, unitId: g.unitId, parsedPurgedAt: null },
        data: { parsed: Prisma.DbNull, proposal: Prisma.DbNull, lastError: Prisma.DbNull, fileId: null, parsedPurgedAt: now },
      });
      // แถวของชุด + แถวประวัติของรอบก่อน (`<id>~<version>` · N3)
      await tx.tripImportRow.updateMany({ where: { tenantId: g.tenantId, unitId: g.unitId, OR: [{ batchId: b.id }, { batchId: { startsWith: `${b.id}~` } }] }, data: { issues: Prisma.DbNull, label: null } });
      return n.count;
    });
    if (!isFailR(r)) purged += r;
  }
  return { ok: true, draftsDeleted, purged, filesDeleted };
}
/** งานลบตามกำหนดของหน่วย (ผู้เรียก = ระบบ · ctx ไม่ต้องมีผู้ใช้) — รอบ a เรียกตอนอัปโหลด · รอบ d ลงทะเบียนงานรายวัน */
export async function purgeTripImports(ctx: { tenantId: string }, input: { unitId: string }, opts?: TripImportOpts): Promise<TripImportPurgeResult | TripImportFail> {
  try {
    const g = await systemGate(ctx, isRec(input) ? input.unitId : null);
    if (!g) return notFound();
    return await purgeUnit(g, nowOf(opts), opts);
  } catch {
    return failOf("UNAVAILABLE");
  }
}
