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
import type { SellCtx } from "@/lib/core/sellable";
import { tenantDb } from "@/lib/core/db";
import { canAccessUnit, evaluate, type MembershipCtx } from "@/lib/core/rbac";
import { getDef, resolveSettings } from "@/lib/core/settings";
import { deleteFileAsset, uploadFile } from "@/lib/storage/service";
import { logOps } from "@/lib/core/ops";
import { archiveProduct, createOption, createProduct } from "./products";
import { setPrice } from "./prices";
import { cancelDeparture, createDeparture } from "./departures";
import { addDaysYmd, cutoffsFor, localToUtc, normalizeTimezone, saleBlockReason, utcToLocal, type T6Value } from "./departures-core";
import { bookTripsNow, cancelTripBooking, tripPriceOverrideEntityId } from "./booking";
import { quoteTripLine, quoteTrips } from "./pricing";
import { decideTripRefund, executeTripRefund, withdrawTripRefund } from "./refund";
import { publicLeftOf, QTY_MAX } from "./capacity-core";
import { nameSimilarity, normalizePartyPhone } from "@/lib/modules/party";
import { cancelRequests, requestBindings, resolvePolicy, submitForApproval } from "@/lib/modules/approval";
import {
  ceYearInBeFormat,
  dateIsAmbiguous,
  guessTripColumns,
  importBookingKey,
  importUndoKey,
  isMoneyHeader,
  isSensitiveHeader,
  namedDateShortYear,
  sameName,
  totalMismatch,
  nameKey,
  parseDurationMin,
  parsePaxCount,
  parseProductType,
  parseTimeMin,
  type TripDateFormat,
  type TripImportProductType,
} from "./import-core";
import { TRIP_IMPORT_FIELDS, isFieldOf, isTripImportKind, requiredFieldsOf, type TripImportFieldKey, type TripImportKind, type TripImportMapping } from "./import-fields";
import {
  TRIP_IMPORT_MAX_CELL,
  TRIP_IMPORT_MAX_COLUMNS,
  looksFormula,
  parseTripDate,
  parseTripImportFile,
  parseTripMoneySatang,
  safeCsvLine,
  safeEcho,
  tripParseFail,
} from "./import-file";

// ═══════════════ สัญญา ═══════════════
export type TripImportCtx = { tenantId: string; actorUserId: string };
export type TripImportOpts = { now?: Date; put?: (path: string, data: Uint8Array, contentType: string) => Promise<void>; del?: (path: string) => Promise<number> };
export type TripImportStatus = "DRAFT" | "APPLYING" | "APPLIED" | "UNDOING" | "UNDONE";
export type TripImportAction = "CREATE" | "SKIP_EXISTS" | "SKIPPED" | "BLOCKED";
export type TripImportSeverity = "OK" | "WARN" | "MUST_FIX";
export type TripImportIssue = { code: string; severity: "WARN" | "MUST_FIX"; reason: string; reasonEn: string };
export type TripImportOptions = { dateFormat: TripDateFormat; onExisting: "SKIP" | "BLOCK"; skipRows: number[]; noPriorPayment: boolean; samePartyRows: number[] };
export type TripImportSummary = { rows: number; ready: number; warn: number; mustFix: number; create: number; skip: number };
export type TripImportPreviewRow = {
  rowNo: number;
  action: TripImportAction;
  severity: TripImportSeverity;
  label: string;
  issues: TripImportIssue[];
  /** T1.10d ▸ ส่วนอ่านของจอ (ไม่อยู่ในแฮช): จำนวนคน · ยอดที่จะจอง (สตางค์) · ชื่อผู้จอง (จากข้อมูลที่อ่านจากไฟล์ — หายเมื่อลบตามกำหนด) · รหัสคำขออนุมัติราคา ◂ */
  pax?: number | null;
  gross?: number | null;
  booker?: string | null;
  approvalRequestId?: string | null;
};
export type TripImportFail = { ok: false; code: string; reason: string; reasonEn: string } & Record<string, unknown>;
export type TripImportBlocker = { code: string; rowNo: number | null; refId: string | null; reason: string; reasonEn: string; batchId?: string; fileName?: string }; // T1.10d ▸ DEPENDENT_BATCH: การนำเข้าที่กั้น (ชื่อไฟล์) ◂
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
  rows: (TripImportPreviewRow & { status: string; refType: string | null; refId: string | null; refCode?: string | null })[];
  // ── T1.10d ▸ ส่วนอ่านของจอ (มติรอบ 7 ข้อ 4) ──
  /** ชื่อ + บทบาทของผู้เริ่ม (สมาชิกของร้าน) */
  createdByName: string | null;
  createdByRole: string | null;
  skipped: number;
  kept: number;
  undone: number;
  /** การย้อนที่หยุดกลางทาง (lastError ของชุดที่กลับเป็น APPLIED) — แสดงซ้ำได้หลังโหลดหน้าใหม่ */
  halted: { haltedAt: string; undone: number; remaining: number; blockers: TripImportBlocker[] } | null;
  /** ร่างที่ไม่ทำต่อถูกลบเมื่อพ้นเวลานี้ */
  draftExpiresAt: string | null;
  /** ร่างที่กลับมาทำต่อ (ยังไม่ลบตามกำหนด): ตัวอย่าง 3 ค่า (ปิดบัง) · การเดา · ชีต — get เท่านั้น */
  samples?: string[][];
  proposal?: TripImportMapping | null;
  sheets?: { name: string; rowCount: number }[];
  /** T1.10d r2 (มติรอบ 8 ข้อ 1) ▸ ผู้ดูไม่มี trips.booking.view ⇒ แถวการจองเหลือเลขแถว+สถานะ (ตัดที่เซิร์ฟเวอร์) */
  personalHidden?: boolean;
  /** T1.10d r2 (ข้อ 7) ▸ กำลังนำเข้า/ย้อนอยู่ (claim ยังไม่หมดอายุ) — จอแสดง "กำลังนำเข้า" ไม่ใช่ "ทำต่อ" */
  running?: boolean;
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
const KIND_PERMS: Record<TripImportKind, readonly string[]> = {
  PRODUCTS: ["trips.product.edit", "trips.price.edit"],
  DEPARTURES: ["trips.departure.edit"],
  BOOKINGS: ["trips.booking.create", "trips.seat.sell"], // T1.10c c.4 ▸ แถวที่มีราคาแก้มือ: trips.price.override ตรวจรายแถว ◂
};
const UNDO_PERMS: Record<TripImportKind, readonly string[]> = {
  PRODUCTS: ["trips.product.publish"],
  DEPARTURES: ["trips.departure.status"],
  BOOKINGS: ["trips.booking.cancel", "trips.refund.request", "trips.refund.approve", "trips.refund.execute"], // T1.10c c.5 ◂
};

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
  NOT_FOUND: ["ไม่พบการนำเข้าหรือหน่วยที่ระบุ หรือบัญชีนี้ไม่มีสิทธิ์นำเข้าข้อมูล", "The import or unit was not found, or this account cannot import data."],
  FORBIDDEN: ["บัญชีนี้ยังไม่มีสิทธิ์ทำรายการนี้ — ต้องมีสิทธิ์นำเข้าและสิทธิ์ของงานที่ไฟล์จะสร้าง (สินค้า/ราคา/รอบ)", "This account lacks permission: importing needs the import permission and the permissions of what the file creates (products, prices, departures)."],
  INVALID_INPUT: ["ข้อมูลที่ส่งมายังไม่ครบหรือรูปแบบไม่ตรง — ตรวจแล้วลองอีกครั้ง", "The request is incomplete or malformed. Check it and try again."],
  BUSY: ["มีการนำเข้า/ย้อนกลับของหน่วยนี้กำลังทำอยู่ — รอสักครู่แล้วลองใหม่", "Another import or undo is running for this unit. Wait a moment and try again."],
  UNAVAILABLE: ["ระบบนำเข้าขัดข้องชั่วคราว — แถวที่ทำแล้วยังอยู่ ลองกดทำต่ออีกครั้ง", "The import service hit a temporary error. Rows already done are kept; try continuing again."],
  MAPPING_INCOMPLETE: ["ยังจับคู่คอลัมน์ที่จำเป็นไม่ครบ — เลือกคอลัมน์ให้ช่องที่มีดอกจันทุกช่อง", "Required columns are not mapped yet. Map every required field."],
  HAS_MUST_FIX: ["ยังมีแถวที่ต้องแก้ — แก้ไฟล์แล้วอัปโหลดใหม่ หรือเลือกข้ามแถวนั้นก่อนยืนยัน", "Some rows must be fixed. Fix the file and upload again, or skip those rows before confirming."],
  STALE_PREVIEW: ["ข้อมูลในระบบเปลี่ยนไปหลังตรวจ — ตรวจใหม่อีกครั้งแล้วจึงยืนยัน", "Data changed after the check. Run the check again before confirming."],
  NOT_APPLIED: ["ไฟล์นี้ยังไม่ได้นำเข้า จึงไม่มีอะไรให้ย้อน", "This file has not been imported, so there is nothing to undo."],
  UNDO_EXPIRED: ["เลยกำหนดย้อนการนำเข้าไฟล์นี้แล้ว — แก้รายการทีละรายการในหน้าสินค้า/รอบ/การจองแทน", "The undo window for this import has passed. Edit the items one by one instead."],
  UNDO_BLOCKED: ["ย้อนการนำเข้าไฟล์นี้ไม่ได้ เพราะบางรายการถูกใช้หรือถูกแก้ไปแล้ว — ดูรายการเหตุด้านล่าง (ระบบยังไม่ได้เปลี่ยนอะไร)", "This import cannot be undone because some items are in use or were edited. See the reasons below (nothing was changed)."],
  FILE_TOO_LARGE: ["ไฟล์ใหญ่เกินที่ตั้งไว้ — แบ่งเป็นหลายไฟล์ หรือลบคอลัมน์ที่ไม่ใช้", "The file is larger than allowed. Split it or remove unused columns."],
  TOO_MANY_ROWS: ["ไฟล์มีแถวเกินที่ตั้งไว้ — แบ่งเป็นหลายไฟล์", "The file has more rows than allowed. Split it into several files."],
  BAD_STATE: ["การนำเข้านี้ย้อนแล้ว — อัปโหลดไฟล์อีกครั้งเพื่อเริ่มใหม่", "This import was undone. Upload the file again to start over."],
  FILE_PURGED: ["ไฟล์ถูกลบตามกำหนดแล้ว — ทำต่อไม่ได้ ให้ย้อนการนำเข้านี้ (รายการที่สร้างแล้วย้อนได้ตามเดิม) แล้วอัปโหลดไฟล์ใหม่", "The file was deleted on schedule, so this import cannot continue. Undo it (items already created can still be undone) and upload the file again."],
  INITIATOR_GONE: ["ผู้ที่เริ่มนำเข้าไฟล์นี้ไม่ได้เป็นสมาชิกหรือไม่มีสิทธิ์แล้ว — ทำต่อแทนไม่ได้ ให้ย้อนการนำเข้านี้แล้วนำเข้าใหม่", "The person who started this import is no longer a member or lost permission. It cannot be continued; undo it and import again."],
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
  ALREADY_IMPORTED: ["แถวนี้นำเข้าแล้วในไฟล์ก่อน (ยังไม่ได้ย้อน)", "This row was already imported in an earlier import (not undone)."],
  EXISTS_BLOCKED: ["มีอยู่แล้วในระบบ และเลือกไว้ว่า \"ห้ามมีซ้ำ\" — ลบแถวนี้ออกจากไฟล์หรือเปลี่ยนเป็น \"ข้ามที่มีแล้ว\"", "It already exists and the import is set to block existing items. Remove the row or choose to skip existing items."],
  PRODUCT_REQUIRED: ["ไม่มีชื่อหรือรหัสสินค้า", "The product name or code is empty."],
  PRODUCT_NOT_FOUND: ["ไม่พบสินค้าชื่อ/รหัสนี้ในหน่วย — นำเข้าสินค้าก่อน หรือแก้ชื่อให้ตรง", "No product with this name or code in the unit. Import the product first or fix the name."],
  PRODUCT_AMBIGUOUS: ["ชื่อนี้ตรงกับสินค้ามากกว่า 1 รายการ — ใช้รหัสสินค้า (ชื่อลิงก์) แทน", "This name matches more than one product. Use the product code (link name) instead."],
  OPTION_NOT_FOUND: ["ไม่พบตัวเลือกชื่อนี้ในสินค้า (หรือปิดใช้อยู่)", "No active option with this name in the product."],
  OPTION_REQUIRED: ["สินค้านี้มีหลายตัวเลือก — ระบุตัวเลือก", "This product has several options. Specify the option."],
  DATE_REQUIRED: ["ไม่มีวันเดินทาง", "The date is empty."],
  DATE_INVALID: ["วันที่อ่านไม่ได้หรือไม่มีจริง — ใช้รูป 15/01/2570 · 15 ม.ค. 2570 · 2027-01-15", "The date is unreadable or does not exist. Use 15/01/2570, 15 Jan 2027 or 2027-01-15."],
  DATE_YEAR_4_DIGITS: ["วันที่แบบชื่อเดือนต้องเขียนปี 4 หลัก เช่น 15 ม.ค. 2570 หรือ 15 ม.ค. 2027", "Dates with a month name need a 4-digit year, e.g. 15 Jan 2027 or 15 ม.ค. 2570."],
  DATE_CE_IN_BE: ["ปีเป็น ค.ศ. แต่เลือกรูปวันที่ไว้เป็น พ.ศ. — เปลี่ยนรูปวันที่เป็น ค.ศ. หรือแก้ปีในไฟล์", "The year is in CE but the chosen date format is Buddhist Era. Switch the date format to CE or fix the year."],
  DATE_AMBIGUOUS: ["วันกับเดือนสลับกันได้ — ระบบอ่านตามรูปวันที่ที่เลือก (วัน/เดือน/ปี) ตรวจให้แน่ใจ", "Day and month could be swapped; the chosen date format (day/month/year) was used. Please double-check."],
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
  // ── T1.10c การจองล่วงหน้า (รหัสตาม OF-6) ──
  BOOKER_REQUIRED: ["ไม่มีชื่อผู้จอง", "The booker name is empty."],
  BOOKER_FORMULA: ["ชื่อผู้จองเป็นสูตรของ Excel (ขึ้นต้นด้วย = + - @) — พิมพ์เป็นข้อความธรรมดา", "The booker name is a spreadsheet formula. Type plain text."],
  EMAIL_INVALID: ["อีเมลไม่ถูกรูปแบบ — แก้หรือเว้นว่าง", "The email is not valid. Fix it or leave it empty."],
  PHONE_INVALID: ["เบอร์โทรไม่ครบ (ต้องมีอย่างน้อย 8 หลัก) — แก้หรือเว้นว่าง", "The phone number is too short (at least 8 digits). Fix it or leave it empty."],
  PAID_INVALID: ["ช่อง \"รับแล้ว\" ไม่ใช่จำนวนเงิน (เช่น \"จ่ายแล้ว\" ✓) — ใส่ 0 ถ้ายังไม่ได้รับเงิน ระบบไม่ตีความเป็น 0 ให้", "The \"paid\" cell is not an amount (e.g. a tick or text). Enter 0 if nothing was paid; it is not read as 0."],
  PRIOR_PAYMENT_NOT_SUPPORTED: ["รุ่นนี้ยังนำเข้าการจองที่รับเงินแล้วไม่ได้ — บันทึกหน้าร้านเอง", "Bookings with money already received cannot be imported yet."],
  SUPPLIER_NOT_WIRED: ["สินค้าของผู้ให้บริการยังขายไม่ได้ — นำเข้าการจองได้เมื่อระบบส่งคำขอจองพร้อม", "Supplier products cannot be sold yet. Bookings can be imported once supplier booking requests are ready."], // S1.1c m1 (S1.2 ถอด)
  CURRENCY_NOT_THB: ["สินค้านี้ขายเป็นเงินต่างประเทศ — รุ่นนี้นำเข้าได้เฉพาะการจองเงินบาท", "This product is priced in a foreign currency; only baht bookings can be imported."],
  DEPARTURE_NOT_FOUND: ["ไม่มีรอบของสินค้าในวันและเวลานี้ — นำเข้ารอบก่อน", "No departure of this product at this date and time. Import the departure first."],
  DEPARTURE_CLOSED: ["รอบนี้ปิดรับหรือยกเลิกแล้ว", "This departure is closed or cancelled."],
  DEPARTURE_PAST: ["รอบนี้ออกเดินทางไปแล้ว — การเดินทางที่จบแล้วไม่นำเข้า", "This departure has already left; past trips are not imported."],
  CUTOFF_PASSED: ["เลยเวลาปิดรับของช่องทางนำเข้า — จองหน้าร้านแทน หรือตั้งเวลาปิดรับของการนำเข้าที่ ตั้งค่า › ทั่วไปและการขาย", "The import cut-off has passed. Book at the counter, or set the import cut-off in Settings › General and sales."],
  STOP_SELL: ["รอบนี้ถูกหยุดขายสำหรับช่องทางนำเข้า", "Sales of this departure are stopped for the import channel."],
  PAX_INVALID: ["จำนวนคนต้องเป็นจำนวนเต็ม รวมกัน 1–50 คนต่อการจอง", "The party size must be whole numbers totalling 1–50 per booking."],
  PAX_TYPE_MISSING: ["สินค้านี้ไม่มีประเภทผู้เดินทางที่ไฟล์ระบุ (ผู้ใหญ่/เด็ก)", "This product has no traveller type for the file (adult/child)."],
  TOTAL_INVALID: ["ราคารวมไม่ใช่จำนวนเงิน — แก้หรือเว้นว่าง", "The total is not an amount. Fix it or leave it empty."],
  TOTAL_MISMATCH: ["ราคารวมในไฟล์ไม่ตรงกับจำนวนคน × ราคาต่อคน (ต่างเกิน 1 บาท)", "The file total differs from party size × price per person by more than 1 baht."],
  SYSTEM_PRICE: ["ไฟล์ไม่มีราคาต่อคน — ใช้ราคาปัจจุบันของระบบ", "No price per person in the file; the current system price is used."],
  NO_OVERRIDE_PERMISSION: ["ราคาในไฟล์ต่างจากราคาระบบ แต่บัญชีนี้ไม่มีสิทธิ์แก้ราคามือ", "The file price differs from the system price but this account cannot override prices."],
  PRICE_APPROVAL_NO_POLICY: ["ราคาในไฟล์ต่ำกว่าเพดานที่ต้องอนุมัติ แต่ร้านยังไม่มีสายอนุมัติราคาแก้มือ — ตั้งสายอนุมัติ หรือปรับเพดานชั่วคราว", "The file price is below the approval threshold but the shop has no price-override approval flow."],
  PRICE_NEEDS_APPROVAL: ["ราคาในไฟล์ต่ำกว่าเพดาน — ยื่นขออนุมัติแล้ว รอผู้อนุมัติก่อนยืนยันนำเข้า", "The file price is below the threshold; approval was requested. Wait for it before confirming."],
  PRICE_APPROVAL_REJECTED: ["คำขออนุมัติราคานี้ถูกปฏิเสธหรือยกเลิก — แก้ราคาในไฟล์", "The price approval was rejected or cancelled. Fix the price in the file."],
  QUOTE_FAILED: ["คิดราคาของแถวนี้ไม่ได้ — ตรวจสินค้า รอบ และจำนวนคน", "This row could not be priced. Check the product, departure and party size."],
  REF_DUP_IN_FILE: ["เลขที่จองเดิมซ้ำในไฟล์", "The original booking ref repeats in the file."],
  POSSIBLE_DUPLICATE: ["อาจเป็นการจองซ้ำ (รอบ เบอร์ และจำนวนคนเดียวกัน)", "Possibly a duplicate booking (same departure, phone and party size)."],
  NOT_ENOUGH_SEATS: ["ที่นั่งไม่พอ", "Not enough seats."],
  NEEDS_REVIEW: ["แถวนี้ต้องให้คนตรวจ — อาจมีการจองแล้ว ระบบไม่ลองซ้ำ ตรวจในหน้าการจองแล้วทำรายการเอง", "This row needs review; a booking may already exist. The system does not retry; check the bookings page."],
  MONEY_COLUMN_UNMAPPED: ["ไฟล์มีคอลัมน์ที่ดูเป็นเรื่องเงินแต่ไม่ได้จับคู่", "Some money-like columns are not mapped."],
  NO_PRIOR_PAYMENT_UNCONFIRMED: ["ยังไม่ได้ติ๊กยืนยันว่า \"ทุกแถวยังไม่ได้รับเงินเลย\" — ติ๊กก่อนยืนยันนำเข้า", "Confirm that no row has received any money before importing."],
  BOOKING_PAID: ["การจองนี้มีการรับเงินแล้ว — ย้อนไม่ได้ ให้คืนเงินตามทางปกติ", "This booking already has money received; it cannot be undone here. Refund it the normal way."],
  BOOKING_CHANGED: ["การจองนี้ถูกเปลี่ยนหลังนำเข้า — ย้อนไม่ได้", "This booking was changed after the import; it cannot be undone."],
  BOOKING_TRAVELLED: ["การจองนี้เดินทางไปแล้ว — ย้อนไม่ได้", "This booking has already travelled; it cannot be undone."],
  DEPARTURE_CANCELLED: ["รอบของการจองนี้ถูกร้านยกเลิก — จัดการผ่านหน้ายกเลิกรอบ", "The shop cancelled this booking's departure; handle it on the departure cancellation page."],
  REFUND_IN_PROGRESS: ["การจองนี้มีคำขอคืนเงินที่ไม่ได้มาจากการย้อนนี้ค้างอยู่", "This booking has an open refund request that is not from this undo."],
  REFUND_WITHDRAWN_BY_OTHER: ["คำขอคืนเงินยอด 0 ของการย้อนถูกถอนหรือปฏิเสธโดยผู้อื่น — เก็บการจองไว้ ตรวจในหน้าการจอง", "The zero refund request of this undo was withdrawn or rejected by someone else; the booking is kept."],
  PRICE_CHANGED_SINCE_PREVIEW: ["ราคาเปลี่ยนหลังตรวจแห้ง — ไม่ได้จองแถวนี้", "The price changed after the check; this row was not booked."],
  REFUND_NOT_ZERO: ["ยอดคืนเงินของการจองนี้ไม่เป็นศูนย์ (มีการรับเงินแทรก) — ถอนคำขอแล้ว และเก็บการจองไว้", "The refund amount is not zero (money was received meanwhile); the request was withdrawn and the booking kept."],
  EXISTS_NOT_OURS: ["มีรายการนี้ถูกสร้างระหว่างตรวจกับยืนยัน (ไม่ได้มาจากไฟล์นี้)", "This item was created by someone else between the check and the confirmation."],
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
  // T1.10d ▸ อังกฤษไม่มีรหัสดิบในวงเล็บ (มติรอบ 7 ข้อ 3) — รหัสยังอยู่ในช่อง code
  return { code, severity: "MUST_FIX", reason: th ?? base?.[0] ?? I.SERVICE_ERROR[0], reasonEn: base?.[1] ?? I.SERVICE_ERROR[1] };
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
const DATE_SHAPE = /^(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})$/;
const safeCsvSafe = (v: string) => (looksFormula(v) ? `'${v}` : v);
/** T1.10d r2 ▸ ปิดบังอีเมลเสมอ (ชั้นของทัวร์ — ไม่เปลี่ยนตัวปิดบังของหอ): `somchai@example.com` ⇒ `s•••@example.com` ◂ */
const EMAIL_RE = /([^\s@<>"',;:()[\]]+)@([^\s@<>"',;:()[\]]+\.[^\s@<>"',;:()[\]]+)/g;
export const maskTripEmails = (v: string): string => v.replace(EMAIL_RE, (_m, user: string, dom: string) => `${[...user][0] ?? ""}•••@${dom}`);
/** T1.10d r2 (m-1) ▸ ยกเว้นการปิดบังเฉพาะวันที่จริง: รูปวันที่ + ตัวอ่านวันที่อ่านได้ (รูปใดรูปหนึ่ง) + ปี ค.ศ. 1950–2150 ◂ */
function isRealDate(v: string): boolean {
  if (!DATE_SHAPE.test(v)) return false;
  return (["ISO", "CE_DMY", "BE_DMY"] as const).some((f) => {
    const d = parseTripDate(v, f);
    const y = d ? Number(d.slice(0, 4)) : 0;
    return y >= 1950 && y <= 2150;
  });
}
function samplesOf(p: Parsed): string[][] {
  return p.headers.map((h, ci) => {
    if (isSensitiveHeader(h)) return [];
    const out: string[] = [];
    for (const r of p.rows) {
      const v = (r[ci] ?? "").trim();
      if (!v) continue;
      // T1.10d ▸ วันที่จริง (2027-01-16 · 16/01/2570) ไม่ใช่เบอร์โทร — ตัวปิดบังของหออ่านเป็นเลขยาวแล้วปิดกลาง ⇒ แสดงตามจริง (ยังผ่านตัวกันสูตร) · อีเมลปิดบังเสมอ ◂
      out.push(isRealDate(v) ? safeCsvSafe(v) : safeEcho(maskTripEmails(v), 60));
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
  const rowsOf = (v: unknown): number[] | null => {
    const raw = v === undefined ? [] : v;
    if (!Array.isArray(raw) || raw.length > 5000 || !raw.every((x) => typeof x === "number" && Number.isInteger(x) && x >= 1)) return null;
    return [...new Set(raw as number[])].sort((a, b) => a - b);
  };
  const skipRows = rowsOf(o.skipRows);
  const samePartyRows = rowsOf(o.samePartyRows); // T1.10c OF-2 ▸ แถวที่ผู้ใช้ยืนยันว่าเบอร์เป็นของลูกค้าเดิมคนเดียวกัน ◂
  if (!skipRows || !samePartyRows || (o.noPriorPayment !== undefined && typeof o.noPriorPayment !== "boolean")) return null;
  return { dateFormat, onExisting, skipRows, noPriorPayment: o.noPriorPayment === true, samePartyRows };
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
  /** T1.10d ▸ ส่วนอ่านของจอ (ไม่อยู่ในแฮช): คำขออนุมัติราคาของแถว (รหัสคำขอ หรือ entityId ที่ยื่นหลัง CAS) ◂ */
  approvalRef?: { entityId: string; requestId: string | null };
};
type Plan = { rows: PlanRow[]; summary: TripImportSummary; hash: string; toSubmit?: { entityId: string; amountSatang: number }[] };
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
    // X1 ▸ การจอง: แถว KEPT (การจองยังอยู่) และแถว FAILED ที่ผูกการจองไว้ (X2) นับด้วย — อัปไฟล์ใหม่ต้องไม่จองซ้ำ
    where:
      kind === "BOOKINGS"
        ? { tenantId: g.tenantId, unitId: g.unitId, kind, externalRef: { not: null }, batchId: { not: batchId }, OR: [{ status: { in: ["DONE", "PLANNED", "KEPT"] } }, { status: "FAILED", refId: { not: null } }] }
        : { tenantId: g.tenantId, unitId: g.unitId, kind, status: { in: ["DONE", "PLANNED"] }, externalRef: { not: null }, batchId: { not: batchId } },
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
const planOf = (db: Tx, g: G, b: Batch, kind: TripImportKind, mapping: TripImportMapping, options: TripImportOptions, now: Date, mode: "preview" | "apply" = "preview") =>
  kind === "PRODUCTS"
    ? planProducts(db, g, b, parsedOf(b), mapping, options)
    : kind === "DEPARTURES"
      ? planDepartures(db, g, b, parsedOf(b), mapping, options, now)
      : planBookings(g, b, parsedOf(b), mapping, options, now, mode);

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
    // T1.10c (มติรอบ 5) ▸ การจองต่อชุด ≤ 200 แถว (ตรวจแห้งคิดราคาจริงทุกแถว) · สินค้า/รอบตามค่าตั้ง
    const maxRows = kind === "BOOKINGS" ? Math.min(st.maxRows, BOOKINGS_MAX_ROWS) : st.maxRows;
    const sheetIn = typeof input.sheet === "string" && input.sheet.trim() ? input.sheet.trim() : null;
    const p = parseTripImportFile(input.data, {
      sheet: sheetIn,
      maxRows: maxRows,
      maxUnzippedBytes: Math.min(MAX_UNZIP, st.maxFileBytes * ZIP_RATIO),
      maxChars: Math.min(MAX_PARSED_CHARS, st.maxFileBytes * PARSED_RATIO),
    });
    if (!p.ok) {
      // T1.10d r2 ▸ ไฟล์ข้อความที่ตั้งชื่อ .xlsx (ไม่ใช่ zip) แล้วอ่านได้แต่หัว ⇒ "อ่านไฟล์ชนิดนี้ไม่ได้" (CSV จริงที่ตั้งชื่อ .xlsx ยังรับตามเดิม) ◂
      if (p.code === "EMPTY_FILE" && /\.xlsx$/i.test(fileName) && !(input.data[0] === 0x50 && input.data[1] === 0x4b)) return tripParseFail("UNSUPPORTED_FORMAT");
      return p;
    }
    if (p.rows.length > maxRows)
      return failOf("TOO_MANY_ROWS", undefined, [
        `ไฟล์มี ${p.rows.length.toLocaleString("en-US")} แถว เกินที่ตั้งไว้ ${maxRows.toLocaleString("en-US")} แถว — แบ่งเป็นหลายไฟล์`,
        `The file has ${p.rows.length} rows, more than the ${maxRows} allowed. Split it into several files.`,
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
          if (reopen) {
            // X1 ▸ แถวที่การจองยังอยู่ (KEPT · FAILED ที่ผูกการจอง) คงเลขที่จองเดิมไว้ ⇒ ไฟล์เดิมได้ SKIP_EXISTS ไม่จองซ้ำ
            const live = { OR: [{ status: "KEPT" }, { status: "FAILED", refType: "TripBooking", refId: { not: null } }] };
            await tx.tripImportRow.updateMany({ where: { tenantId: g.tenantId, unitId: g.unitId, batchId: already.id, NOT: live }, data: { batchId: histId, externalRef: null } });
            await tx.tripImportRow.updateMany({ where: { tenantId: g.tenantId, unitId: g.unitId, batchId: already.id, ...live }, data: { batchId: histId } });
          }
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
    if (b.parsedPurgedAt) return failOf("INVALID_INPUT", undefined, ["ข้อมูลที่อ่านจากไฟล์นี้ถูกลบตามกำหนดแล้ว — อัปโหลดไฟล์ใหม่", "The file data of this import was deleted on schedule. Upload the file again."]);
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
export type TripImportPreviewResult = { ok: true; previewHash: string; summary: TripImportSummary; rows: TripImportPreviewRow[]; issuesCsvReady: boolean; batchIssues: TripImportIssue[] };
const previewRowsOf = (plan: Plan): TripImportPreviewRow[] => plan.rows.slice(0, PREVIEW_ROWS).map((r) => ({ rowNo: r.rowNo, action: r.action, severity: r.severity, label: r.label, issues: r.issues }));
/** T1.10d ▸ แถวผลตรวจของจอ: + จำนวนคน · ยอด · ชื่อผู้จอง · รหัสคำขออนุมัติ (อ่านอย่างเดียว · ไม่แตะแฮช) */
function previewRowsVM(plan: Plan, b: Batch, mapping: TripImportMapping, ids: Record<string, string>): TripImportPreviewRow[] {
  const p = parsedOf(b);
  return previewRowsOf(plan).map((r, i) => {
    const pr = plan.rows[i]!;
    if (b.kind !== "BOOKINGS") return r;
    const ref = pr.approvalRef;
    return {
      ...r,
      pax: qtyOf(pr.payload),
      gross: grossOfPlan(pr.payload),
      booker: bookerLabel(b, p, r.rowNo, mapping),
      approvalRequestId: ref ? (ref.requestId ?? ids[ref.entityId] ?? null) : null,
    };
  });
}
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
    if (b0.status !== "DRAFT") return failOf("INVALID_INPUT", undefined, ["ไฟล์นี้ยืนยันนำเข้าแล้ว — ดูผลในประวัติการนำเข้า", "This file was already imported. See its result in the import history."]);
    if (b0.parsedPurgedAt) return failOf("INVALID_INPUT", undefined, ["ข้อมูลที่อ่านจากไฟล์นี้ถูกลบตามกำหนดแล้ว — อัปโหลดไฟล์ใหม่", "The file data was deleted on schedule. Upload the file again."]);
    const mapping = mappingOf(kind, input.mapping, parsedOf(b0).headers);
    const options = optionsOf(input.options);
    if (!mapping || !options) return failOf("INVALID_INPUT", undefined, ["การจับคู่คอลัมน์หรือตัวเลือกไม่ถูกต้อง (คอลัมน์ต้องมีอยู่จริง · ช่องละ 1 คอลัมน์ · คอลัมน์ข้อมูลอ่อนไหวไม่นำเข้า)", "Invalid column mapping or options (columns must exist, one column per field, sensitive columns are not imported)."]);
    const missing = missingRequired(kind, mapping);
    if (missing.length) return failOf("MAPPING_INCOMPLETE", { missing });
    const used = new Set(Object.entries(mapping).filter(([, f]) => f !== "IGNORE").map(([k]) => Number(k)));
    if ([...used].some((i) => parsedOf(b0).dropped?.includes(i)))
      return failOf("INVALID_INPUT", undefined, ["คอลัมน์นี้ไม่ได้จับคู่ตอนตรวจครั้งก่อน ระบบจึงไม่เก็บค่าไว้ — อัปโหลดไฟล์เดิมอีกครั้งแล้วจับคู่ใหม่", "This column was not mapped at the last check so its values were not kept. Upload the file again and map it."]);
    const now = nowOf(opts);
    // T1.10c ▸ การจอง: คิดแผนนอกธุรกรรม (เรียกราคาจริงทุกแถว · ยื่นคำขออนุมัติราคา) แล้วตรวจรุ่นของชุดในธุรกรรม
    const outside = kind === "BOOKINGS" ? await planOf(dbOf(g) as unknown as Tx, g, b0, kind, mapping, options, now, "preview") : null;
    const batchIssues = kind === "BOOKINGS" ? bookingBatchIssues(parsedOf(b0), mapping, options) : [];
    const r = await importTx(g, async (tx) => {
      if (!(await lockTry(tx, lockKey(g.unitId)))) throw new Abort(busy());
      const b = await readBatch(g, b0.id, tx);
      if (!b || b.status !== "DRAFT" || (outside && b.version !== b0.version)) throw new Abort(busy());
      const plan = outside ?? (await planOf(tx, g, b, kind, mapping, options, now));
      const upd = await tx.tripImportBatch.updateMany({
        where: { id: b.id, tenantId: g.tenantId, unitId: g.unitId, status: "DRAFT", version: b.version },
        data: {
          mapping: json(mapping),
          options: json(options),
          previewHash: plan.hash,
          summary: json({
            ...plan.summary,
            ...(batchIssues.length ? { batchIssues, batchMustFix: batchIssues.filter((x) => x.severity === "MUST_FIX").length } : {}),
            ...(kind === "BOOKINGS" ? { approvalIds: approvalIdsOf(b) } : {}),
          }),
          parsed: json(slimParsed(parsedOf(b), used)),
          version: { increment: 1 },
        },
      });
      if (upd.count !== 1) throw new Abort(busy());
      await writeRows(tx, g, b, kind, plan, false);
      return plan;
    });
    if (isFailR(r)) return r;
    // X8 ▸ ยื่นคำขออนุมัติราคาหลัง CAS ของชุดสำเร็จเท่านั้น (ร่างที่แพ้ CAS ไม่ทิ้งคำขอในกล่องผู้อนุมัติ) · จด requestId ไว้ในชุด
    const ids: Record<string, string> = {}; // T1.10d ▸ ยกขึ้นมาให้แถวผลตรวจอ้างรหัสคำขอได้ ◂
    if (r.toSubmit?.length) {
      for (const t of r.toSubmit) {
        const sub = await submitForApproval({ tenantId: g.tenantId }, { entityType: "trips.price_override", entityId: t.entityId, unitId: g.unitId, amountSatang: t.amountSatang, requestedById: g.actorUserId });
        if ("requestId" in sub) ids[t.entityId] = sub.requestId;
      }
      const cur = await readBatch(g, b0.id);
      if (cur && cur.status === "DRAFT") {
        const sm = isRec(cur.summary) ? cur.summary : {};
        await dbOf(g).tripImportBatch.updateMany({ where: { id: cur.id, tenantId: g.tenantId, unitId: g.unitId, status: "DRAFT" }, data: { summary: json({ ...sm, approvalIds: { ...approvalIdsOf(cur), ...ids } }) } });
      }
    }
    return { ok: true, previewHash: r.hash, summary: r.summary, rows: previewRowsVM(r, b0, mapping, { ...approvalIdsOf(b0), ...ids }), issuesCsvReady: r.summary.mustFix + r.summary.warn > 0, batchIssues };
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
    // T1.10d r2 (มติรอบ 8 ข้อ 3) ▸ การนำเข้าค้างที่งานลบตามกำหนดล้างข้อมูลจากไฟล์แล้ว ⇒ ทำต่อไม่ได้ (อ่านค่าอย่างเดียว ก่อนแตะ claim) ◂
    if (b0.status === "APPLYING" && b0.parsedPurgedAt) return failOf("FILE_PURGED");
    const token = newToken();
    let started: Batch | TripImportFail;
    if (b0.status === "DRAFT") {
      if (!b0.previewHash || input.previewHash !== b0.previewHash) return failOf("STALE_PREVIEW");
      const mapping = mappingOf(kind, b0.mapping, parsedOf(b0).headers);
      const options = optionsOf(b0.options);
      if (!mapping || !options) return failOf("STALE_PREVIEW");
      // T1.10c ▸ การจอง: แผนนอกธุรกรรม (ไม่ตรวจที่นั่ง — ตัวนับจริงตัดสินตอนจอง) · ผลตรวจแห้งที่จดไว้ยังมีแถวต้องแก้ ⇒ HAS_MUST_FIX
      const outside = kind === "BOOKINGS" ? await planOf(dbOf(g) as unknown as Tx, g, b0, kind, mapping, options, now, "apply") : null;
      started = await importTx(g, async (tx) => {
        if (!(await lockTry(tx, lockKey(g.unitId)))) throw new Abort(busy());
        const b = await readBatch(g, b0.id, tx);
        if (!b) throw new Abort(notFound());
        if (b.status !== "DRAFT" || b.version !== b0.version) throw new Abort(busy());
        const plan = outside ?? (await planOf(tx, g, b, kind, mapping, options, now));
        if (plan.hash !== input.previewHash) throw new Abort(failOf("STALE_PREVIEW"));
        if (plan.summary.mustFix > 0) throw new Abort(failOf("HAS_MUST_FIX", { mustFix: plan.summary.mustFix }));
        if (kind === "BOOKINGS") {
          const stored = isRec(b.summary) ? b.summary : {};
          const pending = plan.rows.some((x) => x.action === "CREATE" && x.issues.some((i) => i.code === "PRICE_NEEDS_APPROVAL"));
          if (!options.noPriorPayment || Number(stored.mustFix ?? 0) > 0 || pending)
            throw new Abort(failOf("HAS_MUST_FIX", { mustFix: Number(stored.mustFix ?? 0), noPriorPayment: options.noPriorPayment, pendingApproval: pending }));
        }
        const upd = await tx.tripImportBatch.updateMany({
          where: { id: b.id, tenantId: g.tenantId, unitId: g.unitId, status: "DRAFT", version: b.version },
          data: {
            status: "APPLYING",
            claimToken: token,
            claimUntil: new Date(now.getTime() + CLAIM_MS),
            applyActorId: g.actorUserId,
            applyKey: key,
            summary: json({ ...plan.summary, ...(kind === "BOOKINGS" ? { approvalIds: approvalIdsOf(b) } : {}) }),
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
async function markAttempt(g: { tenantId: string; unitId: string }, batchId: string, row: ImportRowRec, token: string, now: Date, extra: Rec = {}): Promise<Date | TripImportFail> {
  return importTx(g, async (tx) => {
    await holdClaim(tx, g, batchId, token, "APPLYING", now);
    const t = await tx.$queryRaw<{ t: Date }[]>`SELECT clock_timestamp() AS t`;
    const dbNow = t[0]?.t instanceof Date ? t[0].t.getTime() : Date.now();
    const at = new Date(Math.min(dbNow, Date.now()));
    const meta = { ...metaOf(row), ...extra, attemptAt: at.toISOString() };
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
    const res =
      kind === "PRODUCTS"
        ? await productRow(g, b, row, actorCtx, initiator, token, now)
        : kind === "DEPARTURES"
          ? await departureRow(g, b, row, actorCtx, initiator, token, now)
          : await bookingRow(g, b, row, initiator, token, now);
    if (isFailR(res)) {
      // X2 ▸ ผลการจองยังไม่ทราบ ⇒ แถวคง PLANNED · หยุดคำขอนี้ไว้ที่ APPLYING (เรียกทำต่อด้วยคีย์เดิม ⇒ ตรวจซ้ำด้วยคำขอเดิม)
      if (res.code === ROW_PENDING) break;
      return res;
    }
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
          ...(res.status === "FAILED" && !res.refId ? { externalRef: null } : {}),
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
type Manifest = { type: "TripProduct" | "TripDeparture" | "TripBooking"; id: string; rowNo: number }[];
/** X7 ▸ ชนิดของสิ่งที่สร้างต่อชนิดชุด */
const REF_TYPE: Record<TripImportKind, "TripProduct" | "TripDeparture" | "TripBooking"> = { PRODUCTS: "TripProduct", DEPARTURES: "TripDeparture", BOOKINGS: "TripBooking" };
async function manifestOf(g: { tenantId: string; unitId: string }, b: Batch, kind: TripImportKind): Promise<Manifest> {
  const rows = await dbOf(g).tripImportRow.findMany({
    where: { tenantId: g.tenantId, unitId: g.unitId, batchId: b.id, status: { in: ["DONE", "FAILED"] }, refType: REF_TYPE[kind], refId: { not: null } },
    select: { rowNo: true, refId: true },
    orderBy: { rowNo: "asc" },
  });
  return rows.map((r) => ({ type: REF_TYPE[kind], id: r.refId!, rowNo: r.rowNo }));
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

// ═══════════════ BOOKINGS · การจองล่วงหน้า (T1.10c · ใบสรุป c.1–c.15 + มติผู้คุม รอบ 4 V1–V5 + รอบ 5 · OF-1…OF-13) ═══════════════
// 🔴 สร้างผ่าน bookTripsNow ช่องทาง IMPORT ในนามผู้เริ่มชุด (PAY_LATER ⇒ CONFIRMED · งวดตามปกติ · ไม่มีแถวเงิน) · ไม่ส่ง attribution/linkId/ส่วนลดเอเจนซี่/โค้ด/ผู้เดินทาง (M11)
// 🔴 meta ของแถวไม่มีชื่อ/เบอร์/อีเมล/หมายเหตุ/ข้อความเอเจนซี่ (V5) — ผู้จองอ่านจาก parsed ตอนยืนยันเท่านั้น
// 🔴 ย้อน = คำขอคืนเงินยอด 0 แบบ 3 ขั้นต่อแถว (V1 V2) · ไม่บันทึกเงิน · ยอดไม่ใช่ 0 ⇒ ถอนคำขอ + KEPT
const BOOKINGS_MAX_ROWS = 200;
/** ผลภายใน: แถวยังไม่ทราบผล (คง PLANNED) — ไม่ออก facade */
const ROW_PENDING = "ROW_PENDING";
const NAME_SIM_MIN = 0.9;
const OPEN_REFUND = ["REQUESTED", "QUOTED", "APPROVED", "EXECUTING", "FAILED"];
type BookPax = { paxTypeId: string; code: string; qty: number };
type BookOverride = { itemRef: string; unitMinor: number; reason: string };
type BookApproval = { approvalId: string; itemRef: string; unitMinor: number; resolvedMinor: number };
const sealOf = (v: unknown) => sha256(stable(v));
/** คำขออนุมัติราคาที่ชุดนี้ยื่นแล้ว (entityId → requestId · X8) */
const approvalIdsOf = (b: Batch): Record<string, string> => {
  const sm = isRec(b.summary) ? b.summary : {};
  const m = isRec(sm.approvalIds) ? sm.approvalIds : {};
  return Object.fromEntries(Object.entries(m).filter((e): e is [string, string] => typeof e[1] === "string"));
};
const maskName = (s: string) => {
  const t = [...(typeof s === "string" ? s.trim() : "")];
  return t.length ? `${t[0]}${"*".repeat(Math.min(6, Math.max(2, t.length - 1)))}` : "—";
};
/** ข้อผิดพลาดของบริการขาย ⇒ issue ของแถว (รหัสตามใบ c.3/OF-6 เมื่อแมปได้) */
function sellIssue(r: unknown, fallback = "SERVICE_ERROR"): TripImportIssue {
  const x = isRec(r) ? r : {};
  const code = typeof x.code === "string" ? x.code : fallback;
  const map: Record<string, string> = { SOLD_OUT: "NOT_ENOUGH_SEATS", INSUFFICIENT_ALLOTMENT: "NOT_ENOUGH_SEATS", CUTOFF_PASSED: "CUTOFF_PASSED", SLOT_CLOSED: "DEPARTURE_CLOSED", IDEMPOTENCY_CONFLICT: "NEEDS_REVIEW" };
  const c = isRec(x.details) && x.details.reason === "SUPPLIER_NOT_WIRED" ? "SUPPLIER_NOT_WIRED" : (map[code] ?? code); // S1.1c: สินค้าเปลี่ยนเป็นของผู้ให้บริการหลังตรวจ
  const base = I[c];
  const th = typeof x.messageTh === "string" && x.messageTh.trim() ? x.messageTh : typeof x.message === "string" && x.message.trim() ? x.message : null;
  return { code: c, severity: "MUST_FIX", reason: base?.[0] ?? th ?? I.SERVICE_ERROR[0], reasonEn: base?.[1] ?? I.SERVICE_ERROR[1] }; // T1.10d ▸ ไม่มีรหัสดิบในอังกฤษ ◂
}
const sellCtxFor = (g: { tenantId: string; unitId: string }, userId: string, now: Date): SellCtx => ({ tenantId: g.tenantId, unitId: g.unitId, channel: "IMPORT", actor: { kind: "STAFF", userId }, now });
type PartyHit = { name: string } | null;

async function planBookings(g: G, b: Batch, p: Parsed, mapping: TripImportMapping, options: TripImportOptions, now: Date, mode: "preview" | "apply"): Promise<Plan> {
  const db = dbOf(g);
  const products = await db.tripProduct.findMany({ where: { tenantId: g.tenantId, unitId: g.unitId, status: { not: "ARCHIVED" } }, select: { id: true, slug: true, title: true, currency: true, sourceKind: true } });
  const pids = products.map((x) => x.id);
  const opts = pids.length
    ? await db.tripOption.findMany({ where: { tenantId: g.tenantId, unitId: g.unitId, productId: { in: pids }, active: true }, select: { id: true, productId: true, name: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] })
    : [];
  const paxTypes = pids.length
    ? await db.tripPaxType.findMany({ where: { tenantId: g.tenantId, unitId: g.unitId, productId: { in: pids }, active: true, code: { in: ["ADULT", "CHILD"] } }, select: { id: true, productId: true, code: true, countsCapacity: true } })
    : [];
  const byName = new Map<string, string[]>();
  const bySlug = new Map<string, string>();
  for (const x of products) {
    const k = nameKey(i18nTh(x.title));
    byName.set(k, [...(byName.get(k) ?? []), x.id]);
    bySlug.set(x.slug.toLowerCase(), x.id);
  }
  const prior = await priorRefs(db as unknown as Tx, g, "BOOKINGS", b.id);
  const today = utcToLocal(g.tz, now).ymd;
  const lo = addDaysYmd(today, -horizon());
  const hi = addDaysYmd(today, horizon());
  const depCache = new Map<string, Awaited<ReturnType<typeof readDepForPlan>>>();
  const cutCache = new Map<string, Record<string, string>>();
  const partyCache = new Map<string, PartyHit>();
  const usedSeats = new Map<string, number>();
  const seenRefs = new Map<string, number>();
  const seenDup = new Map<string, number>();
  const filePhones = new Map<string, { name: string; rowNo: number }>();
  const seenEntity = new Map<string, number>();
  const toSubmit: { entityId: string; amountSatang: number }[] = [];
  const canOverride = evaluate(g.m, { module: "trips", action: "trips.price.override", unitId: g.unitId });
  const sc = sellCtxFor(g, g.actorUserId, now);
  const out: PlanRow[] = [];
  const hashRows: unknown[] = [];
  for (let i = 0; i < p.rows.length; i++) {
    const rowNo = i + 1;
    const c = cellsOf(mapping, p.rows[i]);
    const issues: TripImportIssue[] = [];
    const seatIssues: TripImportIssue[] = [];
    if (c.tooLong) issues.push(issue("CELL_TOO_LONG", "MUST_FIX"));
    // ── ผู้จอง ──
    const name = c.get("bookerName");
    if (!name) issues.push(issue("BOOKER_REQUIRED", "MUST_FIX"));
    else if (looksFormula(name)) issues.push(issue("BOOKER_FORMULA", "MUST_FIX"));
    else if (chars(name) > 200) issues.push(issue("NAME_TOO_LONG", "MUST_FIX"));
    const email = c.get("email");
    if (email && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || chars(email) > 200)) issues.push(issue("EMAIL_INVALID", "MUST_FIX"));
    const phoneRaw = c.get("phone");
    const phoneNorm = phoneRaw ? normalizePartyPhone(toArabic(phoneRaw)) : "";
    if (phoneRaw && (phoneNorm.length < 8 || chars(phoneRaw) > 40)) issues.push(issue("PHONE_INVALID", "MUST_FIX"));
    else if (phoneNorm && name) {
      // V4 ▸ เลือกลูกค้าแบบเดียวกับบริการ (เก่าสุดของเบอร์ · ไม่ถูกรวม) แล้วเทียบชื่อ
      if (!partyCache.has(phoneNorm)) {
        const hit = await tenantDb({ tenantId: g.tenantId }).party.findFirst({ where: { tenantId: g.tenantId, phoneNorm, mergedIntoId: null }, orderBy: { createdAt: "asc" }, select: { name: true } });
        partyCache.set(phoneNorm, hit ? { name: hit.name ?? "" } : null);
      }
      const party = partyCache.get(phoneNorm) ?? null;
      if (party) {
        if (nameSimilarity(party.name, name) < NAME_SIM_MIN) {
          const msg: [string, string] = [
            `เบอร์นี้เป็นของลูกค้า ${maskName(party.name)} ในสมุดลูกค้า — แก้เบอร์ หรือติ๊กยืนยันว่าเป็นคนเดียวกัน (การจองจะผูกกับลูกค้าเดิม)`,
            `This phone belongs to an existing customer (${maskName(party.name)}). Fix the phone or confirm it is the same person (the booking will be linked to that customer).`,
          ];
          issues.push(issue("PHONE_OTHER_CUSTOMER", options.samePartyRows.includes(rowNo) ? "WARN" : "MUST_FIX", msg));
        }
      } else {
        const first = filePhones.get(phoneNorm);
        if (!first) filePhones.set(phoneNorm, { name, rowNo });
        else if (!sameName(first.name, name))
          issues.push(issue("PHONE_SHARED_NAMES", "MUST_FIX", [`เบอร์นี้ใช้กับชื่ออื่นในแถว ${first.rowNo} ของไฟล์ — ระบบจะผูกเป็นลูกค้าคนเดียวกัน แก้เบอร์หรือชื่อให้ตรง`, `This phone is used with another name in row ${first.rowNo}; both bookings would be linked to one customer. Fix the phone or the name.`]));
      }
    }
    // ── เงินที่รับแล้ว (B2 · OF-4) ──
    const paidRaw = c.get("paid");
    if (paidRaw) {
      const paid = parseTripMoneySatang(paidRaw);
      if (paid === null) issues.push(issue("PAID_INVALID", "MUST_FIX"));
      else if (paid > 0) issues.push(issue("PRIOR_PAYMENT_NOT_SUPPORTED", "MUST_FIX"));
    }
    // ── สินค้า · ตัวเลือก · รอบ ──
    const prodRaw = c.get("product");
    let productId: string | null = null;
    let currency = "THB";
    if (!prodRaw) issues.push(issue("PRODUCT_REQUIRED", "MUST_FIX"));
    else {
      const s1 = bySlug.get(prodRaw.toLowerCase());
      const hits = s1 ? [s1] : (byName.get(nameKey(prodRaw)) ?? []);
      if (!hits.length) issues.push(issue("PRODUCT_NOT_FOUND", "MUST_FIX"));
      else if (hits.length > 1) issues.push(issue("PRODUCT_AMBIGUOUS", "MUST_FIX"));
      else {
        productId = hits[0];
        const pr = products.find((x) => x.id === productId);
        currency = pr?.currency ?? "THB";
        if (pr?.sourceKind === "SUPPLIER") issues.push(issue("SUPPLIER_NOT_WIRED", "MUST_FIX")); // S1.1c m1: ด่านกันขายเดียวกับบริการ บอกตั้งแต่ขั้นตรวจ (S1.2 ถอด)
        if (currency !== "THB") issues.push(issue("CURRENCY_NOT_THB", "MUST_FIX"));
      }
    }
    let optionId: string | null = null;
    const optRaw = c.get("option");
    if (productId) {
      const own = opts.filter((o) => o.productId === productId);
      const o = optRaw ? own.filter((x) => nameKey(i18nTh(x.name)) === nameKey(optRaw)) : own.length === 1 ? own : [];
      if (o.length === 1) optionId = o[0].id;
      else issues.push(issue(optRaw ? "OPTION_NOT_FOUND" : "OPTION_REQUIRED", "MUST_FIX"));
    }
    const dateRaw = c.get("date");
    const timeRaw = c.get("time");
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
    const min = timeRaw ? parseTimeMin(timeRaw) : null;
    if (!timeRaw) issues.push(issue("TIME_REQUIRED", "MUST_FIX"));
    else if (min === null) issues.push(issue("TIME_INVALID", "MUST_FIX"));
    let dep: Awaited<ReturnType<typeof readDepForPlan>> = null;
    if (productId && optionId && ymd && min !== null) {
      const startsAt = localToUtc(g.tz, ymd, min);
      const k = `${productId}|${optionId}|${startsAt.toISOString()}`;
      if (!depCache.has(k)) depCache.set(k, await readDepForPlan(g, productId, optionId, startsAt));
      dep = depCache.get(k) ?? null;
      if (!dep) issues.push(issue("DEPARTURE_NOT_FOUND", "MUST_FIX"));
      else {
        // M3 ▸ ตัวกั้นเดียวกับบริการ: saleBlockReason ของช่องทาง IMPORT (FULL ไม่ใช่เหตุ — ที่ว่างตัดสินเอง)
        if (!cutCache.has(dep.id)) cutCache.set(dep.id, await cutoffsOfDep(g, dep));
        const block = saleBlockReason({ status: dep.status === "FULL" ? "OPEN" : dep.status, startsAt: dep.startsAt, cutoffs: cutCache.get(dep.id), stopSell: dep.stopSell }, "IMPORT", null, now);
        if (dep.cancelKind) issues.push(issue("DEPARTURE_CLOSED", "MUST_FIX"));
        else if (block === "STATUS") issues.push(issue("DEPARTURE_CLOSED", "MUST_FIX"));
        else if (block === "STARTED") issues.push(issue("DEPARTURE_PAST", "MUST_FIX"));
        else if (block === "CUTOFF") issues.push(issue("CUTOFF_PASSED", "MUST_FIX"));
        else if (block === "STOP_SELL") issues.push(issue("STOP_SELL", "MUST_FIX"));
      }
    }
    // ── จำนวนคน ──
    const aRaw = c.get("adults");
    const chRaw = c.get("children");
    const adults = parsePaxCount(aRaw);
    const children = chRaw ? parsePaxCount(chRaw) : 0;
    const pax: BookPax[] = [];
    let seats = 0;
    if (adults === null || children === null || adults + children < 1 || adults + children > QTY_MAX) issues.push(issue("PAX_INVALID", "MUST_FIX"));
    else if (productId) {
      for (const [code, qty] of [["ADULT", adults], ["CHILD", children]] as const) {
        if (qty <= 0) continue;
        const pt = paxTypes.find((x) => x.productId === productId && x.code === code);
        if (!pt) {
          issues.push(issue("PAX_TYPE_MISSING", "MUST_FIX"));
          continue;
        }
        pax.push({ paxTypeId: pt.id, code, qty });
        if (pt.countsCapacity) seats += qty;
      }
    }
    // ── ราคา (M2 · c.7) ──
    const apRaw = c.get("adultPrice");
    const cpRaw = c.get("childPrice");
    const filePrice: Record<string, number | null> = { ADULT: apRaw ? parseTripMoneySatang(apRaw) : null, CHILD: cpRaw ? parseTripMoneySatang(cpRaw) : null };
    if (apRaw && filePrice.ADULT === null) issues.push(issue("PRICE_INVALID", "MUST_FIX"));
    if (cpRaw && filePrice.CHILD === null) issues.push(issue("CHILD_PRICE_INVALID", "MUST_FIX"));
    const totalRaw = c.get("total");
    const totalSatang = totalRaw ? parseTripMoneySatang(totalRaw) : null;
    if (totalRaw && totalSatang === null) issues.push(issue("TOTAL_INVALID", "MUST_FIX"));
    const overrides: BookOverride[] = [];
    const approvals: BookApproval[] = [];
    let expectedGross: number | null = null;
    let pending = false;
    let approvalRef: PlanRow["approvalRef"]; // T1.10d ▸ อ่านอย่างเดียว ◂
    const priced = !issues.some((x) => x.severity === "MUST_FIX") && dep && productId && optionId && pax.length;
    if (priced) {
      const line = { productKind: "TRIP" as const, unitId: g.unitId, productId: productId!, slotId: dep!.id, optionId: optionId!, pax: pax.map((x) => ({ paxTypeId: x.paxTypeId, qty: x.qty })) };
      const base = await svcCall(() => quoteTripLine(sc, line, {}));
      if (!base.ok) issues.push(sellIssue(base, "QUOTE_FAILED"));
      else {
        const items = (base.value as { items: { itemRef: string; kind: string; qty: number; unitMinor: number }[] }).items.filter((x) => x.kind === "SEAT");
        const unitOf = (code: string) => items.find((x) => x.itemRef === `seat:${code}`);
        let anyGiven = false;
        for (const x of pax) {
          const fp = filePrice[x.code];
          if (fp === null || fp === undefined) continue;
          anyGiven = true;
          const it = unitOf(x.code);
          if (it && it.unitMinor !== fp) overrides.push({ itemRef: it.itemRef, unitMinor: fp, reason: `นำเข้าจากไฟล์ ${b.id} แถว ${rowNo}` });
        }
        if (!anyGiven) issues.push(issue("SYSTEM_PRICE", "WARN"));
        let grossOk: number | null = overrides.length ? null : (base.value as { totals: { grossSatang: number } }).totals.grossSatang;
        if (overrides.length && !canOverride) issues.push(issue("NO_OVERRIDE_PERMISSION", "MUST_FIX"));
        else if (overrides.length) {
          for (let k = 0; k < 4; k++) {
            const q = await svcCall(() => quoteTripLine(sc, line, { overrides, canOverride: true, ...(approvals.length ? { overrideApprovals: approvals } : {}) }));
            if (q.ok) {
              grossOk = (q.value as { totals: { grossSatang: number } }).totals.grossSatang;
              break;
            }
            const d = isRec((q as { details?: unknown }).details) ? ((q as { details: Rec }).details) : {};
            if (q.code !== "REQUIRES_APPROVAL" || typeof d.itemRef !== "string" || typeof d.resolvedMinor !== "number" || typeof d.requestedMinor !== "number") {
              issues.push(sellIssue(q, "QUOTE_FAILED"));
              break;
            }
            const qty = items.find((x) => x.itemRef === d.itemRef)?.qty ?? 0;
            const entityId = tripPriceOverrideEntityId({ unitId: g.unitId, departureId: dep!.id, itemRef: d.itemRef, unitMinor: d.requestedMinor, resolvedMinor: d.resolvedMinor, qty });
            const prev = seenEntity.get(entityId);
            if (prev !== undefined) {
              issues.push(issue("PRICE_APPROVAL_SHARED", "MUST_FIX", [`ราคาที่ต้องอนุมัติของแถวนี้เหมือนแถว ${prev} ทุกอย่าง — คำอนุมัติใช้ได้ครั้งเดียว ให้นำเข้าแถวนี้ในไฟล์ถัดไป`, `This row needs the same price approval as row ${prev}; an approval can be used once. Import this row in a later file.`]));
              break;
            }
            seenEntity.set(entityId, rowNo);
            // X8 ▸ ตรวจแห้งไม่ยื่นคำขออนุมัติเอง: คำขอที่ชุดนี้เคยยื่น (summary.approvalIds) ⇒ อ่านสถานะ · ยังไม่มี ⇒ จดไว้ยื่นหลัง CAS ของชุดสำเร็จ
            const amountSatang = d.requestedMinor * qty;
            const known = approvalIdsOf(b)[entityId];
            if (!known) {
              const pol = await resolvePolicy({ tenantId: g.tenantId }, { entityType: "trips.price_override", unitId: g.unitId, systemId: null, amountSatang });
              if (!pol) {
                issues.push(issue("PRICE_APPROVAL_NO_POLICY", "MUST_FIX"));
                break;
              }
              toSubmit.push({ entityId, amountSatang });
              approvalRef = { entityId, requestId: null };
              pending = true;
              issues.push(issue("PRICE_NEEDS_APPROVAL", "WARN"));
              break;
            }
            const st = (await requestBindings({ tenantId: g.tenantId }, [known]))[known]?.status;
            if (st === "APPROVED") {
              approvals.push({ approvalId: known, itemRef: d.itemRef, unitMinor: d.requestedMinor, resolvedMinor: d.resolvedMinor });
              continue;
            }
            pending = true;
            approvalRef = { entityId, requestId: known };
            issues.push(issue(st === "PENDING" || !st ? "PRICE_NEEDS_APPROVAL" : "PRICE_APPROVAL_REJECTED", st === "PENDING" || !st ? "WARN" : "MUST_FIX"));
            break;
          }
        }
        const seatSum = items.reduce((s, it) => s + it.qty * (overrides.find((o) => o.itemRef === it.itemRef)?.unitMinor ?? it.unitMinor), 0);
        // X4 ▸ ยอดที่ผู้ใช้เห็นในพรีวิว = ยอดรวมของใบเสนอ (รวมรายการบังคับ) — ตอนจองต้องเท่านี้
        expectedGross = grossOk;
        if (totalSatang !== null && totalMismatch(totalSatang, seatSum)) issues.push(issue("TOTAL_MISMATCH", "MUST_FIX"));
      }
    }
    // ── ซ้ำ ──
    const refRaw = c.get("externalRef");
    const refKey = refRaw ? `B|${nameKey(refRaw)}`.slice(0, 400) : null;
    let action: TripImportAction = "CREATE";
    if (refKey) {
      const first = seenRefs.get(refKey);
      if (first !== undefined) issues.push(issue("REF_DUP_IN_FILE", "MUST_FIX", [`เลขที่จองเดิมซ้ำกับแถว ${first} ในไฟล์`, `The original booking ref repeats row ${first} of the file.`]));
      else {
        seenRefs.set(refKey, rowNo);
        if (prior.has(refKey)) {
          action = options.onExisting === "BLOCK" ? "BLOCKED" : "SKIP_EXISTS";
          issues.push(options.onExisting === "BLOCK" ? issue("EXISTS_BLOCKED", "MUST_FIX") : issue("ALREADY_IMPORTED", "WARN"));
        }
      }
    } else if (dep && phoneNorm) {
      const dk = `${dep.id}|${phoneNorm}|${adults}|${children}`;
      const first = seenDup.get(dk);
      if (first !== undefined) issues.push(issue("POSSIBLE_DUPLICATE", "WARN", [`อาจซ้ำกับแถว ${first} (รอบ เบอร์ และจำนวนคนเดียวกัน · ไม่มีเลขที่จอง)`, `Possibly the same booking as row ${first} (same departure, phone and party size; no booking ref).`]));
      else seenDup.set(dk, rowNo);
    }
    // ── ที่นั่ง (ตรวจแห้งเท่านั้น · สะสมตามลำดับแถว · ตอนยืนยันตัวนับจริงตัดสิน ⇒ ไม่อยู่ในแฮช) ──
    const skipped = options.skipRows.includes(rowNo);
    const mustFix = issues.some((x) => x.severity === "MUST_FIX");
    if (mode === "preview" && dep && action === "CREATE" && !skipped && !mustFix && seats > 0) {
      const left = publicLeftOf(dep) - (usedSeats.get(dep.id) ?? 0);
      if (seats > left)
        seatIssues.push(issue("NOT_ENOUGH_SEATS", "MUST_FIX", [`ที่นั่งไม่พอ: รอบนี้เหลือ ${Math.max(0, left)} ที่ (นับแถวก่อนหน้าในไฟล์แล้ว) แถวนี้ต้องการ ${seats} ที่`, `Not enough seats: ${Math.max(0, left)} left (after earlier rows of the file); this row needs ${seats}.`]));
      else usedSeats.set(dep.id, (usedSeats.get(dep.id) ?? 0) + seats);
    }
    const payload: Rec =
      action === "CREATE" && dep && productId && optionId
        ? { productId, optionId, departureId: dep.id, startsAt: dep.startsAt.toISOString(), pax, seats, overrides, approvals, expectedGross, ...(pending ? { pendingApproval: true } : {}) }
        : {};
    const label = safeEcho(`${prodRaw}${optRaw ? ` · ${optRaw}` : ""} · ${ymd ?? dateRaw} ${timeRaw} · ${aRaw}${chRaw ? `+${chRaw}` : ""}`.trim(), 120);
    const hashIssues = issues;
    const all = [...issues, ...seatIssues];
    const row = applySkip({ rowNo, action, severity: sevOf(all), issues: all, label, externalRef: action === "CREATE" ? refKey : null, payload, ...(approvalRef ? { approvalRef } : {}) }, options);
    const hashView = applySkip({ rowNo, action, severity: sevOf(hashIssues), issues: hashIssues, label, externalRef: action === "CREATE" ? refKey : null, payload }, options);
    out.push(row);
    hashRows.push([hashView.rowNo, hashView.action, hashView.severity, hashView.issues.map((x) => x.code), hashView.externalRef, hashView.payload]);
  }
  const plan = finishPlan("BOOKINGS", out, mapping, options);
  // แฮชของการจอง: ไม่รวมผลที่นั่งของตรวจแห้ง (ตอนยืนยันตัวนับจริงตัดสิน ⇒ แพ้ขายแข่ง = FAILED ไม่ใช่ STALE_PREVIEW)
  return { ...plan, hash: sha256(stable({ kind: "BOOKINGS", mapping, options, rows: hashRows })), toSubmit };
}
/** ปัญหาระดับชุด (OF-3): ยังไม่ติ๊ก "ทุกแถวยังไม่ได้รับเงิน" · หัวคอลัมน์เรื่องเงินที่ไม่ได้จับคู่ */
function bookingBatchIssues(p: Parsed, mapping: TripImportMapping, options: TripImportOptions): TripImportIssue[] {
  const out: TripImportIssue[] = [];
  const unmapped = p.headers.filter((h, i) => {
    const f = mapping[String(i)];
    return isMoneyHeader(h) && (f === undefined || f === "IGNORE");
  });
  if (unmapped.length)
    out.push(
      issue("MONEY_COLUMN_UNMAPPED", "WARN", [
        `ไฟล์มีคอลัมน์ที่ดูเป็นเรื่องเงินแต่ไม่ได้จับคู่ (${unmapped.map((h) => safeEcho(h, 40)).join(", ")}) — ตรวจว่าไม่มีการจองที่รับเงินแล้วก่อนติ๊กยืนยัน`,
        `Some money-like columns are not mapped (${unmapped.map((h) => safeEcho(h, 40)).join(", ")}). Check that no booking was paid before confirming.`,
      ]),
    );
  if (!options.noPriorPayment) out.push(issue("NO_PRIOR_PAYMENT_UNCONFIRMED", "MUST_FIX"));
  return out;
}
async function readDepForPlan(g: { tenantId: string; unitId: string }, productId: string, optionId: string, startsAt: Date) {
  return dbOf(g).tripDeparture.findFirst({
    where: { tenantId: g.tenantId, unitId: g.unitId, productId, optionId, startsAt },
    select: { id: true, productId: true, localDate: true, startsAt: true, status: true, capacity: true, sold: true, held: true, reserved: true, stopSell: true, cancelKind: true },
  });
}
/** เวลาปิดรับต่อช่องทางของรอบ (ค่าตั้ง trips.sell.cutoff ชั้นหน่วย/สินค้า/รอบ · สูตรเดียวกับบริการ) */
async function cutoffsOfDep(g: G, dep: { id: string; productId: string; localDate: Date; startsAt: Date }): Promise<Record<string, string>> {
  const r = await resolveSettings({ tenantId: g.tenantId }, ["trips.sell.cutoff"], { unitId: g.unitId, productId: dep.productId, departureId: dep.id });
  const v = r["trips.sell.cutoff"]?.value;
  if (!isRec(v)) return {};
  return cutoffsFor({ localDate: dep.localDate.toISOString().slice(0, 10), startsAt: dep.startsAt }, v as unknown as T6Value, g.tz);
}

/** ผู้จองจากไฟล์ (parsed · อ่านตอนยืนยันเท่านั้น — ไม่จดใน meta · V5) — ค่าเดิมทุกไบต์ทุกครั้ง ⇒ ทำต่อได้ด้วยคำขอเดิม */
function bookerOf(b: Batch, rowNo: number): { name: string; phone?: string; email?: string } {
  const p = parsedOf(b);
  const m = isRec(b.mapping) ? (b.mapping as TripImportMapping) : {};
  const c = cellsOf(m, p.rows[rowNo - 1] ?? []);
  const phone = c.get("phone");
  const email = c.get("email");
  return { name: c.get("bookerName"), ...(phone ? { phone: toArabic(phone) } : {}), ...(email ? { email } : {}) };
}
const toArabic = (s: string) => s.replace(/[๐-๙]/g, (ch) => String(ch.charCodeAt(0) - 0x0e50));

async function bookingRow(g: G, b: Batch, row: ImportRowRec, initiator: string, token: string, now: Date): Promise<RowRes | TripImportFail> {
  const p = planPayload(row);
  const pax = Array.isArray(p.pax) ? (p.pax as BookPax[]) : [];
  const overrides = Array.isArray(p.overrides) ? (p.overrides as BookOverride[]) : [];
  const approvals = Array.isArray(p.approvals) ? (p.approvals as BookApproval[]) : [];
  if (typeof p.productId !== "string" || typeof p.departureId !== "string" || typeof p.optionId !== "string" || !pax.length) return failedRow(issue("SERVICE_ERROR", "MUST_FIX"));
  const done = async (bid: string, extra: Rec = {}): Promise<RowRes> => {
    const bk = bid ? await dbOf(g).tripBooking.findFirst({ where: { tenantId: g.tenantId, unitId: g.unitId, id: bid }, select: { id: true, version: true, status: true, paidSatang: true, grossSatang: true, departureId: true } }) : null;
    if (!bk) return failedRow(issue("SERVICE_ERROR", "MUST_FIX"));
    return { status: "DONE", refType: "TripBooking", refId: bk.id, meta: { ...extra, print: { version: bk.version, status: bk.status, paidSatang: bk.paidSatang, grossSatang: bk.grossSatang, departureId: bk.departureId, seats: p.seats ?? null } }, issues: [] };
  };
  /**
   * X2 ▸ ก่อนตัดสินแถวที่จดคำขอแล้ว (meta.req) ว่าล้ม/รอคนดู ⇒ ค้นการจองของคีย์ผู้เริ่มชุด (ตะกร้า CHECKED_OUT):
   *   เจอ + ผลชัดว่าต้องรอคนดู ⇒ FAILED ที่ผูกการจองไว้ (refId · คงเลขที่จองเดิม) · เจอ + ผลอื่น ⇒ DONE
   *   ไม่เจอ + ผลไม่ชัด ⇒ แถวคง PLANNED (คืน busy ระดับชุด ทำต่อภายหลัง) · ไม่เจอ + ผลชัด ⇒ FAILED ตามเหตุ
   */
  const settle = async (iss: TripImportIssue, unclear: boolean, review = false): Promise<RowRes | TripImportFail> => {
    if (isRec(metaOf(row).req)) {
      const bid = await bookingOfAttempt(g, b, row);
      if (bid) {
        if (!review) return done(bid, { recovered: true });
        return { status: "FAILED", refType: "TripBooking", refId: bid, meta: {}, issues: [iss] };
      }
      if (unclear) return failOf(ROW_PENDING, { rowNo: row.rowNo }, [`แถว ${row.rowNo}: ยังไม่ทราบผลการจอง — ระบบจะตรวจซ้ำเมื่อกดทำต่อ`, `Row ${row.rowNo}: the booking result is not known yet; it is checked again when you continue.`]);
    }
    return failedRow(iss);
  };
  const needsReview = () => settle(issue("NEEDS_REVIEW", "MUST_FIX"), false, true);
  // MINOR (มติรอบ 4) ▸ ผู้เริ่มชุดเสียสิทธิ์แก้ราคา ⇒ ไม่เรียกบริการ (อาจมีการจองแล้ว) · ห้ามคีย์ใหม่
  if (overrides.length) {
    const im = await membershipOf(g.tenantId, initiator);
    if (!im || !evaluate(im, { module: "trips", action: "trips.price.override", unitId: g.unitId })) return needsReview();
  }
  const line = { productKind: "TRIP" as const, unitId: g.unitId, productId: p.productId, slotId: p.departureId, optionId: p.optionId, pax: pax.map((x) => ({ paxTypeId: x.paxTypeId, qty: x.qty })) };
  const ctx = sellCtxFor(g, initiator, now);
  const key = importBookingKey(b.id, row.rowNo);
  const booker = bookerOf(b, row.rowNo);
  type Req = { quoteId: string; quoteExpiresAt: string; priceOverrides?: BookOverride[]; overrideApprovals?: BookApproval[] };
  const call = (req: Req) =>
    svcCall(() =>
      bookTripsNow(
        ctx,
        {
          idempotencyKey: key,
          quoteId: req.quoteId,
          quoteExpiresAt: req.quoteExpiresAt,
          quote: { lines: [line] },
          booker,
          pay: { method: "PAY_LATER" },
          ...(req.priceOverrides?.length ? { priceOverrides: req.priceOverrides } : {}),
          ...(req.overrideApprovals?.length ? { overrideApprovals: req.overrideApprovals } : {}),
        },
        overrides.length ? { canOverride: true } : {},
      ),
    );
  const bookedId = (r: { ok: true; value: unknown }) => String(asArrOf(r.value)[0]?.bookingId ?? "");
  /** ผลชัดว่าไม่มีการจอง (ปฏิเสธก่อนเขียน) — อื่น ๆ (ล้มภายใน · BUSY · STATE_CONFLICT) = ไม่ชัด */
  const DEFINITE = ["SOLD_OUT", "INSUFFICIENT_ALLOTMENT", "CUTOFF_PASSED", "SLOT_CLOSED", "VALIDATION", "FORBIDDEN", "NOT_FOUND", "REQUIRES_APPROVAL", "CURRENCY_NOT_ALLOWED", "PRICE_CHANGED", "KIND_NOT_SUPPORTED"];
  const m = metaOf(row);
  if (isRec(m.req)) {
    // B4 ▸ ทำต่อด้วยคำขอเดิมทุกไบต์ (คีย์ผูกผู้เริ่มชุด) · meta.req ถูกแก้ ⇒ รอคนดู ห้ามคีย์ใหม่
    if (m.reqSeal !== sealOf(m.req)) return needsReview();
    const r = await call(m.req as Req);
    if (r.ok) return done(bookedId(r));
    if (r.code === "IDEMPOTENCY_CONFLICT") return needsReview();
    if (r.code !== "PRICE_CHANGED") return settle(sellIssue(r), !DEFINITE.includes(String(r.code)));
    // PRICE_CHANGED: ตะกร้าไม่มี (ไม่เคย commit) ⇒ ขอราคาใหม่แล้วใช้คีย์เดิม
  }
  const q = await svcCall(() =>
    quoteTrips(ctx, { lines: [line] }, { ...(overrides.length ? { overrides, canOverride: true } : {}), ...(approvals.length ? { overrideApprovals: approvals } : {}) }),
  );
  if (!q.ok) return settle(sellIssue(q, "QUOTE_FAILED"), false);
  const qv = q.value as { quoteId: string; expiresAt: string; totals?: { gross?: { satang?: number } } };
  // X4 ▸ ยอดที่บริการคิดตอนนี้ต้องเท่ายอดในพรีวิว — ต่าง ⇒ ไม่จอง (ไม่จองด้วยราคาที่ผู้ใช้ไม่เคยเห็น)
  const grossNow = qv.totals?.gross?.satang;
  if (typeof p.expectedGross === "number" && grossNow !== p.expectedGross)
    return settle(
      issue("PRICE_CHANGED_SINCE_PREVIEW", "MUST_FIX", [
        `ราคาเปลี่ยนหลังตรวจแห้ง (พรีวิว ${p.expectedGross} สตางค์ · ตอนนี้ ${grossNow ?? "-"} สตางค์) — ไม่ได้จองแถวนี้ นำเข้าใหม่ด้วยราคาปัจจุบัน`,
        `The price changed after the check (preview ${p.expectedGross}, now ${grossNow ?? "-"} satang). This row was not booked; import it again.`,
      ]),
      false,
    );
  const req: Req = { quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, ...(overrides.length ? { priceOverrides: overrides } : {}), ...(approvals.length ? { overrideApprovals: approvals } : {}) };
  // OF-7 ▸ จดคำขอ (ไม่มีข้อมูลบุคคล) + ป้ายเวลาความพยายาม ก่อนเรียกบริการ (ต่ออายุ claim ในธุรกรรมเดียวกัน)
  const at = await markAttempt(g, b.id, row, token, now, { req, reqSeal: sealOf(req) });
  if (isFailR(at)) return at;
  const r = await call(req);
  if (r.ok) return done(bookedId(r));
  if (r.code === "IDEMPOTENCY_CONFLICT") return needsReview();
  // X2 ▸ ไม่ลองซ้ำในคำขอเดียวกัน: ผลไม่ชัด ⇒ ค้นการจองของคีย์ · ไม่เจอ ⇒ แถวคง PLANNED (ทำต่อภายหลังด้วยคำขอเดิม)
  return settle(sellIssue(r), !DEFINITE.includes(String(r.code)));
}
const asArrOf = (v: unknown): Rec[] => (Array.isArray(v) ? v.filter(isRec) : []);

// ── ย้อนการจองต่อแถว (B1 · V1 · V2) ──
type BookUndoRow = { id: string; rowNo: number; refId: string | null; meta: Prisma.JsonValue; status: string };
type RefundRow = { id: string; status: string; amountSatang: number; manualDeltaSatang: number; by: string; reasonKind: string; deductions: Prisma.JsonValue; idempotencyKey: string | null };
const ourRefundKey = (g: { unitId: string }, bookingId: string, actor: string, batchId: string, rowNo: number) => `cancel:${bookingId}:st:${actor}:${importUndoKey(batchId, rowNo, "r")}@${g.unitId}`;
/** คำขอของตัวนำเข้า (V2): คีย์ตรงรูป (การจอง · ผู้ยื่นที่จด · ชุด/แถว) · STAFF · SHOP_FAULT · ไม่มีรายการหัก — ไม่ใช้ข้อความเหตุ */
function isOurRefund(g: { unitId: string }, r: RefundRow, bookingId: string, actor: string | null, batchId: string, rowNo: number): boolean {
  return !!actor && r.idempotencyKey === ourRefundKey(g, bookingId, actor, batchId, rowNo) && r.by === "STAFF" && r.reasonKind === "SHOP_FAULT" && (!Array.isArray(r.deductions) || r.deductions.length === 0);
}
async function refundsOf(g: { tenantId: string; unitId: string }, bookingId: string): Promise<RefundRow[]> {
  return dbOf(g).tripRefundRequest.findMany({
    where: { tenantId: g.tenantId, unitId: g.unitId, bookingId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, status: true, amountSatang: true, manualDeltaSatang: true, by: true, reasonKind: true, deductions: true, idempotencyKey: true },
  });
}
const undoOf = (row: { meta: Prisma.JsonValue }): { step?: string; requestId?: string; actor?: string } => {
  const u = metaOf(row).undo;
  return isRec(u) ? { step: typeof u.step === "string" ? u.step : undefined, requestId: typeof u.requestId === "string" ? u.requestId : undefined, actor: typeof u.actor === "string" ? u.actor : undefined } : {};
};
/** ตัวกั้นของการจองหนึ่งแถว (อ่านสด · เรียกซ้ำทันทีก่อนทำ) · การจองยกเลิกแล้ว ⇒ [] */
async function bookingRowBlockers(g: { tenantId: string; unitId: string }, b: { id: string }, row: BookUndoRow, now: Date): Promise<TripImportBlocker[]> {
  const db = dbOf(g);
  const bid = row.refId;
  if (!bid) return [];
  const bk = await db.tripBooking.findFirst({ where: { tenantId: g.tenantId, unitId: g.unitId, id: bid }, select: { id: true, status: true, version: true, paidSatang: true, departureId: true } });
  if (!bk || bk.status === "CANCELLED") return [];
  const out: TripImportBlocker[] = [];
  const mk = (code: string) => blocker(code, row.rowNo, bid, I[code] ?? I.SERVICE_ERROR);
  const money = await db.tripMoneyEvent.count({ where: { tenantId: g.tenantId, unitId: g.unitId, bookingId: bid } });
  if (bk.paidSatang > 0 || money > 0) out.push(mk("BOOKING_PAID"));
  const u = undoOf(row);
  const print = isRec(metaOf(row).print) ? (metaOf(row).print as Rec) : null;
  // X5 ▸ เทียบลายนิ้วมือจนกว่าการย้อนจะยื่นคำขอสำเร็จ (มีคำขอของตัวนำเข้าแล้ว) — จด actor อย่างเดียวยังไม่ปิดการเทียบ
  const reqs0 = await refundsOf(g, bid);
  const filed = !!u.requestId || reqs0.some((r) => isOurRefund(g, r, bid, u.actor ?? null, b.id, row.rowNo));
  if (bk.status !== "CONFIRMED" || (!filed && print && (print.version !== bk.version || print.status !== bk.status))) out.push(mk("BOOKING_CHANGED"));
  const dep = await db.tripDeparture.findFirst({ where: { tenantId: g.tenantId, unitId: g.unitId, id: bk.departureId }, select: { startsAt: true, cancelKind: true } });
  if (dep && dep.startsAt.getTime() <= now.getTime()) out.push(mk("BOOKING_TRAVELLED"));
  if (dep?.cancelKind) out.push(mk("DEPARTURE_CANCELLED"));
  const reqs = await refundsOf(g, bid);
  if (reqs.some((r) => OPEN_REFUND.includes(r.status) && !isOurRefund(g, r, bid, u.actor ?? null, b.id, row.rowNo))) out.push(mk("REFUND_IN_PROGRESS"));
  return out;
}
async function writeUndoMeta(g: { tenantId: string; unitId: string }, batchId: string, row: BookUndoRow, token: string, now: Date, undo: Rec) {
  return importTx(g, async (tx) => {
    await holdClaim(tx, g, batchId, token, "UNDOING", now);
    const meta = { ...metaOf(row), undo };
    await tx.tripImportRow.updateMany({ where: { id: row.id, tenantId: g.tenantId, unitId: g.unitId }, data: { meta: json(meta) } });
    row.meta = meta as Prisma.JsonValue;
    return true;
  });
}
type BookUndoOut = { kind: "UNDONE" } | { kind: "KEPT"; blocker: TripImportBlocker } | { kind: "HALT"; blockers: TripImportBlocker[] } | TripImportFail;
async function undoBookingRow(g: G, b: Batch, row: BookUndoRow, token: string, now: Date, partial: boolean): Promise<BookUndoOut> {
  const bid = row.refId;
  if (!bid) return { kind: "UNDONE" };
  const db = dbOf(g);
  const ctx = sellCtxFor(g, g.actorUserId, now);
  const blockOrKeep = (bl: TripImportBlocker[]): BookUndoOut => (partial ? { kind: "KEPT", blocker: bl[0] } : { kind: "HALT", blockers: bl });
  const readBk = () => db.tripBooking.findFirst({ where: { tenantId: g.tenantId, unitId: g.unitId, id: bid }, select: { status: true } });
  const bk0 = await readBk();
  if (!bk0 || bk0.status === "CANCELLED") return { kind: "UNDONE" };
  const bl = await bookingRowBlockers(g, b, row, now);
  if (bl.length) return blockOrKeep(bl);
  let u = undoOf(row);
  const reqs = await refundsOf(g, bid);
  let req = reqs.find((r) => (u.requestId ? r.id === u.requestId : false) && isOurRefund(g, r, bid, u.actor ?? null, b.id, row.rowNo)) ?? reqs.find((r) => isOurRefund(g, r, bid, u.actor ?? null, b.id, row.rowNo));
  // X6 ▸ คำขอ 0 บาทของการย้อนถูกคนอื่นถอน/ปฏิเสธ (คีย์เดิม replay คืนสถานะนั้นเสมอ) ⇒ partial: KEPT · ไม่ partial: หยุดย้อน
  if (req && (req.status === "WITHDRAWN" || req.status === "REJECTED")) {
    const kb = blocker("REFUND_WITHDRAWN_BY_OTHER", row.rowNo, bid, I.REFUND_WITHDRAWN_BY_OTHER);
    return partial ? { kind: "KEPT", blocker: kb } : { kind: "HALT", blockers: [kb] };
  }
  if (!req) {
    // ขั้น ① ยื่นคำขอคืนเงิน (ยอด 0 · ผู้ยื่น = ผู้ย้อน · จดผู้ยื่นก่อนเรียก)
    const w0 = await writeUndoMeta(g, b.id, row, token, now, { step: "REQUESTING", actor: g.actorUserId });
    if (isFailR(w0)) return w0;
    u = undoOf(row);
    const r = await svcCall(() =>
      cancelTripBooking(
        ctx,
        { bookingId: bid, mode: "EXECUTE", reasonKind: "SHOP_FAULT", reason: `IMPORT_UNDONE:${b.id}`, choice: "MONEY", idempotencyKey: importUndoKey(b.id, row.rowNo, "r") },
        { refund: { canRequest: true, canDecide: true } },
      ),
    );
    if (!r.ok) return { kind: "HALT", blockers: [refundBlocker(r, row, bid)] };
    const rid = String((r.value as { requestId?: unknown }).requestId ?? "");
    req = (await refundsOf(g, bid)).find((x) => x.id === rid);
    if (!req) {
      // การจองยกเลิกตรงโดยไม่มีคำขอ (ไม่ใช่ทางของการจองที่ขายแล้ว) ⇒ ตรวจสถานะ
      return (await readBk())?.status === "CANCELLED" ? { kind: "UNDONE" } : { kind: "HALT", blockers: [blocker("REFUND_NOT_CREATED", row.rowNo, bid, I.SERVICE_ERROR)] };
    }
    const w1 = await writeUndoMeta(g, b.id, row, token, now, { step: "REQUESTED", requestId: req.id, actor: u.actor });
    if (isFailR(w1)) return w1;
  } else if (u.requestId !== req.id) {
    const w1 = await writeUndoMeta(g, b.id, row, token, now, { step: u.step ?? "REQUESTED", requestId: req.id, actor: u.actor });
    if (isFailR(w1)) return w1;
  }
  const reload = async () => (await refundsOf(g, bid)).find((x) => x.id === req!.id);
  // V1 ▸ หลังยื่นทุกกรณี: ยอดคืน ≠ 0 ⇒ ถอนทันที ⇒ KEPT REFUND_NOT_ZERO (มีคนรับเงินแทรก)
  const notZero = async (): Promise<BookUndoOut> => {
    const cur = await reload();
    if (cur && cur.status !== "WITHDRAWN") {
      const w = await svcCall(() => withdrawTripRefund(ctx, { requestId: cur.id, reason: `ยอดคืนไม่เป็นศูนย์ — ถอนคำขอของการย้อนนำเข้า ${b.id}`, idempotencyKey: importUndoKey(b.id, row.rowNo, "w") }, { canDecide: true }));
      // X3 ▸ ตรวจผลการถอนด้วยสถานะสด: ยังไม่ WITHDRAWN ⇒ หยุดย้อน REFUND_STATE (แม้ partial) — ห้ามรายงานว่าถอนแล้ว
      const after = await reload();
      if (!w.ok && after?.status !== "WITHDRAWN") {
        return {
          kind: "HALT",
          blockers: [
            blocker("REFUND_STATE", row.rowNo, bid, [
              `ยอดคืนของการจองนี้ไม่เป็นศูนย์ และถอนคำขอคืนเงินไม่สำเร็จ (สถานะ: ${refundStateTh(after?.status)}) — ยังมีคำขอคืนเงินเปิดอยู่ ต้องจัดการที่หน้าคำขอคืนเงิน`,
              `The refund amount is not zero and withdrawing the refund request failed (status: ${refundStateEn(after?.status)}). A refund request is still open; handle it on the refund page.`,
            ]),
          ],
        };
      }
    }
    const kb = blocker("REFUND_NOT_ZERO", row.rowNo, bid, I.REFUND_NOT_ZERO);
    return partial ? { kind: "KEPT", blocker: kb } : { kind: "HALT", blockers: [kb] };
  };
  let cur = await reload();
  if (!cur) return { kind: "HALT", blockers: [blocker("REFUND_NOT_CREATED", row.rowNo, bid, I.SERVICE_ERROR)] };
  if (cur.status !== "DONE" && (cur.amountSatang !== 0 || cur.manualDeltaSatang !== 0)) return notZero();
  if (cur.status === "QUOTED" || cur.status === "REQUESTED") {
    // ขั้น ② อนุมัติยอด 0
    const d = await svcCall(() => decideTripRefund(ctx, { requestId: cur!.id, decision: "APPROVE", expectedAmountSatang: 0, idempotencyKey: importUndoKey(b.id, row.rowNo, "d") }));
    cur = await reload();
    if (!d.ok && cur?.status !== "APPROVED") return { kind: "HALT", blockers: [refundBlocker(d, row, bid)] };
    const w = await writeUndoMeta(g, b.id, row, token, now, { step: "APPROVED", requestId: req.id, actor: u.actor });
    if (isFailR(w)) return w;
  }
  if (cur && (cur.status === "APPROVED" || cur.status === "EXECUTING" || cur.status === "FAILED")) {
    // V1 ▸ ก่อนขั้น ③ อ่านสดอีกครั้ง: APPROVED (หรือทำต่อจาก EXECUTING/FAILED) · ยอด 0 · ไม่มีแก้ยอดมือ — ไม่ครบ ⇒ ห้าม execute
    const fresh = await reload();
    if (!fresh || fresh.amountSatang !== 0 || fresh.manualDeltaSatang !== 0) return notZero();
    const x = await svcCall(() => executeTripRefund(ctx, { requestId: fresh.id, idempotencyKey: importUndoKey(b.id, row.rowNo, "x") }));
    cur = await reload();
    if (!x.ok && cur?.status !== "DONE") return { kind: "HALT", blockers: [refundBlocker(x, row, bid)] };
  }
  if (cur?.status === "DONE" && (await readBk())?.status === "CANCELLED") return { kind: "UNDONE" };
  return { kind: "HALT", blockers: [blocker("REFUND_STATE", row.rowNo, bid, [`คำขอคืนเงินของการย้อนอยู่ในสถานะ "${refundStateTh(cur?.status)}" — ตรวจในหน้าคำขอคืนเงิน`, `The undo refund request is "${refundStateEn(cur?.status)}"; check it on the refund page.`])] };
}
/** T1.10d ▸ สถานะคำขอคืนเงินเป็นภาษาคน (มติรอบ 7 ข้อ 3 · ไม่แสดงสถานะดิบ) */
const REFUND_STATE_TXT: Record<string, [string, string]> = {
  REQUESTED: ["รอตรวจ", "awaiting review"],
  QUOTED: ["รอตรวจ", "awaiting review"],
  APPROVED: ["อนุมัติแล้ว", "approved"],
  EXECUTING: ["กำลังคืนเงิน", "being refunded"],
  FAILED: ["คืนเงินไม่สำเร็จ", "refund failed"],
  DONE: ["คืนเงินแล้ว", "refunded"],
  WITHDRAWN: ["ถอนแล้ว", "withdrawn"],
  REJECTED: ["ถูกปฏิเสธ", "rejected"],
};
const refundStateTh = (s: string | null | undefined) => (s && REFUND_STATE_TXT[s] ? REFUND_STATE_TXT[s][0] : "ไม่ทราบ");
const refundStateEn = (s: string | null | undefined) => (s && REFUND_STATE_TXT[s] ? REFUND_STATE_TXT[s][1] : "unknown");
function refundBlocker(r: unknown, row: { rowNo: number }, bid: string): TripImportBlocker {
  const iss = serviceIssue(r);
  return blocker(iss.code, row.rowNo, bid, [iss.reason, iss.reasonEn]);
}
/** N5(ข) ของการจอง: แถว PLANNED ที่จดคำขอแล้ว — การจองที่ commit แล้ว (ตะกร้าของคีย์ผู้เริ่มชุด CHECKED_OUT) ⇒ DONE */
async function bookingOfAttempt(g: { tenantId: string; unitId: string }, b: Batch, row: ImportRowRec): Promise<string | null> {
  if (!isRec(metaOf(row).req) || !b.applyActorId) return null;
  const key = `st:${b.applyActorId}:${importBookingKey(b.id, row.rowNo)}@${g.unitId}`;
  const basket = await tenantDb({ tenantId: g.tenantId }).sellBasket.findFirst({ where: { tenantId: g.tenantId, idempotencyKey: key, status: "CHECKED_OUT" }, select: { id: true } });
  if (!basket) return null;
  const bk = await dbOf(g).tripBooking.findFirst({ where: { tenantId: g.tenantId, unitId: g.unitId, basketId: basket.id }, select: { id: true } });
  return bk?.id ?? null;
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
  // T1.10d ▸ ชื่อไฟล์ของการนำเข้าที่กั้น (ข้อความบอกชื่อไฟล์ ไม่ใช่รหัสดิบ) ◂
  const childFiles = depRefs.length
    ? new Map((await db.tripImportBatch.findMany({ where: { tenantId: g.tenantId, unitId: g.unitId, id: { in: [...new Set(depRefs.map((x) => x.batchId))] } }, select: { id: true, fileName: true } })).map((x) => [x.id, safeEcho(x.fileName, 120)]))
    : new Map<string, string>();
  for (const d of deps) {
    const child = depRefs.find((x) => x.refId === d.id);
    const rowNo = rowOf(d.productId);
    const cf = child ? (childFiles.get(child.batchId) ?? child.batchId) : "";
    out.push(
      child
        ? { ...blocker("DEPENDENT_BATCH", rowNo, d.id, [`สินค้าของแถว ${rowNo} มีรอบจากการนำเข้าไฟล์ "${cf}" — ย้อนการนำเข้าไฟล์นั้นก่อน`, `The product of row ${rowNo} has departures from the import of "${cf}". Undo that import first.`]), batchId: child.batchId, fileName: cf }
        : blocker("PRODUCT_IN_USE", rowNo, d.id, [`สินค้าของแถว ${rowNo} มีรอบที่ไม่ได้มาจากไฟล์นี้แล้ว`, `The product of row ${rowNo} has departures created outside this import.`]),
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
async function undoBlockers(g: { tenantId: string; unitId: string }, batchId: string, kind: TripImportKind, now: Date = new Date()): Promise<TripImportBlocker[]> {
  const rows = await undoRowsOf(g, batchId);
  if (kind === "BOOKINGS") {
    const out: TripImportBlocker[] = [];
    for (const r of rows) if (r.refType === "TripBooking" && r.refId) out.push(...(await bookingRowBlockers(g, { id: batchId }, r, now))); // DONE + FAILED ที่ผูกการจอง (X2)
    return out;
  }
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
      out.push(blocker("DEPARTURE_SOLD", rowNo, d.id, [`รอบของแถว ${rowNo} มีที่นั่งถูกถือ/ขาย/กันโควตาแล้ว ${used} ที่ — ย้อนทั้งไฟล์ไม่ได้`, `The departure of row ${rowNo} already has ${used} seats held, sold or reserved.`]));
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
    } else if (kind === "BOOKINGS") {
      const bid = await bookingOfAttempt(g, b, row);
      if (bid) ref = { refType: "TripBooking", refId: bid, meta: { recovered: true } };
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
          `ย้อนไปแล้ว ${c.undone} รายการ ยังเหลือ ${remaining} รายการที่ย้อนไม่ได้ — การนำเข้ากลับเป็น "นำเข้าแล้ว" ดูเหตุด้านล่าง แก้แล้วกดย้อนอีกครั้งได้ภายในกำหนดเดิม`,
          `${c.undone} items were undone and ${remaining} could not be. The import is back to "imported". See the reasons below; fix them and undo again within the original window.`,
        ]
      : [
          `ย้อนการนำเข้านี้ไม่ได้ ยังเหลือ ${remaining} รายการ — การนำเข้ากลับเป็น "นำเข้าแล้ว" ดูเหตุด้านล่าง`,
          `This import could not be undone; ${remaining} items remain. The import is back to "imported". See the reasons below.`,
        ];
  return failOf("UNDO_BLOCKED", { blockers, partial: c.undone > 0, halted: true, undone: c.undone, remaining }, msg);
}

export async function undoTripImport(ctx: TripImportCtx, input: { unitId: string; batchId: string; reason: string; partial?: boolean }, opts?: TripImportOpts): Promise<TripImportUndoResult | TripImportFail> {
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
    // T1.10c OF-9 ▸ partial (การจองเท่านั้น): แถวติดตัวกั้น = KEPT ที่เหลือย้อน · ค่าเริ่ม false = ตัวกั้นข้อเดียวปฏิเสธทั้งชุด
    const partial = kind === "BOOKINGS" && input.partial === true;
    const pre = await undoBlockers(g, b0.id, kind, now);
    if (pre.length && !partial) {
      // ชุดค้าง UNDOING (ทำต่อ) เจอตัวกั้น ⇒ หยุดย้อน (ไม่เป็นทางตัน) · ชุดอื่น ⇒ ปฏิเสธโดยไม่เปลี่ยนอะไร
      if (b0.status === "UNDOING") return await haltUndo(g, b0, { version: b0.version }, pre, now);
      const c0 = await countsOf(g, b0.id);
      if (c0.undone > 0)
        return failOf("UNDO_BLOCKED", { blockers: pre, partial: true, undone: c0.undone }, [
          `ย้อนต่อไม่ได้ — ก่อนหน้านี้ย้อนไปแล้ว ${c0.undone} รายการ ครั้งนี้ไม่มีรายการถูกย้อนเพิ่ม การนำเข้ายังเป็น "นำเข้าแล้ว" ดูเหตุด้านล่าง`,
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
    const post = await undoBlockers(g, started.id, kind, now);
    if (post.length && !partial) return await haltUndo(g, started, { token }, post, now);
    const kept: TripImportBlocker[] = [];
    const actorCtx = { tenantId: g.tenantId, actorUserId: g.actorUserId };
    const db = dbOf(g);
    const why = `ย้อนการนำเข้าไฟล์ "${safeEcho(b0.fileName, 80)}"`; // T1.10d r2 ▸ ไม่มีรหัสดิบ (มติรอบ 8 ข้อ 13) ◂
    const rows = await undoRowsOf(g, started.id);
    const markUndone = async (ids: string[]) =>
      importTx(g, async (tx) => {
        await holdClaim(tx, g, started.id, token, "UNDOING", now);
        await tx.tripImportRow.updateMany({ where: { id: { in: ids }, tenantId: g.tenantId, unitId: g.unitId, status: { in: ["DONE", "FAILED"] } }, data: { status: "UNDONE", externalRef: null } });
        return true;
      });
    if (kind === "BOOKINGS") {
      // c.5 ▸ ทีละแถว (การจองล่าสุดก่อน): คำขอคืนเงินยอด 0 → อนุมัติ → บันทึกโอนคืน · สถานะย่อยใน meta.undo
      for (const r of rows.filter((x) => x.refType === "TripBooking" && x.refId)) {
        const o = await undoBookingRow(g, started, r, token, now, partial);
        if (isFailR(o)) return o;
        if (o.kind === "HALT") return await haltUndo(g, started, { token }, o.blockers, now);
        const w = await importTx(g, async (tx) => {
          await holdClaim(tx, g, started.id, token, "UNDOING", now);
          const u0 = undoOf(r);
          const meta = { ...metaOf(r), undo: { ...u0, step: o.kind === "UNDONE" ? "DONE" : "KEPT", ...(o.kind === "KEPT" ? { kept: o.blocker.code } : {}) } };
          const cur = await tx.tripImportRow.findFirst({ where: { id: r.id, tenantId: g.tenantId, unitId: g.unitId }, select: { issues: true } });
          const issuesNow = Array.isArray(cur?.issues) ? (cur!.issues as unknown[]) : [];
          await tx.tripImportRow.updateMany({
            where: { id: r.id, tenantId: g.tenantId, unitId: g.unitId, status: { in: ["DONE", "FAILED"] } },
            data: {
              status: o.kind === "UNDONE" ? "UNDONE" : "KEPT",
              externalRef: o.kind === "UNDONE" ? null : undefined,
              meta: json(meta),
              ...(o.kind === "KEPT" ? { issues: json([...issuesNow, { code: o.blocker.code, severity: "WARN", reason: o.blocker.reason, reasonEn: o.blocker.reasonEn }]) } : {}),
            },
          });
          return true;
        });
        if (isFailR(w)) return w;
        if (o.kind === "KEPT") kept.push(o.blocker);
      }
    } else if (kind === "DEPARTURES") {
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
        data: {
          status: "UNDONE",
          undoneAt: now,
          undoneById: g.actorUserId,
          undoReason: reason,
          claimToken: null,
          claimUntil: null,
          lastError: Prisma.DbNull,
          ...(kept.length ? { summary: json({ ...(isRec(started.summary) ? started.summary : {}), kept: kept.map((k) => ({ rowNo: k.rowNo, code: k.code })) }) } : {}),
          version: { increment: 1 },
        },
      });
      if (u.count !== 1) throw new Abort(busy());
      await audit(tx, g, g.actorUserId, "trips.import.undone", started.id, { batchId: started.id, kind, undone: c.undone, skipped: c.skipped, kept: c.kept, reason });
      return true;
    });
    if (isFailR(fin)) return fin;
    return { ok: true, status: "UNDONE", undone: c.undone, kept };
  } catch {
    return failOf("UNAVAILABLE");
  }
}

// ═══════════════ 6. อ่าน ═══════════════
type WhoMap = Map<string, { name: string; role: string }>;
/** T1.10d ▸ ชื่อ + บทบาทของสมาชิกร้าน (ผู้เริ่มการนำเข้า) — อ่านครั้งเดียวต่อรายการ */
async function whoOf(g: { tenantId: string }, ids: (string | null)[]): Promise<WhoMap> {
  const want = [...new Set(ids.filter((x): x is string => !!x))];
  if (!want.length) return new Map();
  const ms = await tenantDb({ tenantId: g.tenantId }).membership.findMany({ where: { tenantId: g.tenantId, userId: { in: want } }, select: { userId: true, role: true, user: { select: { name: true, email: true } } } });
  return new Map(ms.map((m) => [m.userId, { name: safeEcho(m.user?.name?.trim() || (m.user?.email ?? "").split("@")[0] || "-", 60), role: m.role }]));
}
const qtyOf = (plan: Rec): number | null => (Array.isArray(plan.pax) ? (plan.pax as unknown[]).filter(isRec).reduce((n, x) => n + (typeof x.qty === "number" ? x.qty : 0), 0) : null);
const grossOfPlan = (plan: Rec): number | null => (typeof plan.expectedGross === "number" ? plan.expectedGross : null);
/** T1.10d ▸ ชื่อผู้จองของแถว (จากข้อมูลที่อ่านจากไฟล์ · ลบตามกำหนดแล้ว ⇒ null) */
function bookerLabel(b: Batch, p: Parsed, rowNo: number, mapping: TripImportMapping | null): string | null {
  if (b.parsedPurgedAt || b.kind !== "BOOKINGS" || !mapping) return null;
  const v = cellsOf(mapping, p.rows[rowNo - 1] ?? []).get("bookerName");
  return v ? safeEcho(v, 60) : null;
}
function haltedOf(b: Batch): TripImportView["halted"] {
  const le = isRec(b.lastError) ? b.lastError : null;
  if (!le || b.status !== "APPLIED" || typeof le.haltedAt !== "string") return null;
  const bl = Array.isArray(le.blockers) ? (le.blockers as unknown[]).filter(isRec) : [];
  return {
    haltedAt: le.haltedAt,
    undone: typeof le.undone === "number" ? le.undone : 0,
    remaining: typeof le.remaining === "number" ? le.remaining : 0,
    blockers: bl.map((x) => ({
      code: String(x.code ?? ""),
      rowNo: typeof x.rowNo === "number" ? x.rowNo : null,
      refId: typeof x.refId === "string" ? x.refId : null,
      reason: String(x.reason ?? ""),
      reasonEn: String(x.reasonEn ?? ""),
      ...(typeof x.batchId === "string" ? { batchId: x.batchId } : {}),
      ...(typeof x.fileName === "string" ? { fileName: x.fileName } : {}),
    })),
  };
}
async function viewOf(g: { tenantId: string; unitId: string; tz: string }, b: Batch, undoDays: number, withRows: boolean, who?: WhoMap, counts?: Map<string, Awaited<ReturnType<typeof countsOf>>>): Promise<TripImportView> {
  const kind = kindOf(b);
  const p = parsedOf(b);
  const c = counts?.get(b.id) ?? (await countsOf(g, b.id));
  const mapping = kind && isRec(b.mapping) ? (mappingOf(kind, b.mapping, p.headers) ?? null) : null;
  const rows = withRows
    ? await dbOf(g).tripImportRow.findMany({
        where: { tenantId: g.tenantId, unitId: g.unitId, batchId: b.id },
        orderBy: { rowNo: "asc" },
        take: PREVIEW_ROWS,
        select: { rowNo: true, action: true, severity: true, label: true, issues: true, status: true, refType: true, refId: true, meta: true },
      })
    : [];
  const bookingIds = rows.filter((r) => r.refType === "TripBooking" && r.refId).map((r) => r.refId!);
  const codes = bookingIds.length
    ? new Map((await dbOf(g).tripBooking.findMany({ where: { tenantId: g.tenantId, unitId: g.unitId, id: { in: bookingIds } }, select: { id: true, code: true } })).map((x) => [x.id, x.code]))
    : new Map<string, string>();
  const names = who ?? (await whoOf(g, [b.createdById]));
  const by = b.createdById ? (names.get(b.createdById) ?? null) : null;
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
    mapping,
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
    rows: rows.map((r) => {
      const plan = isRec(r.meta) && isRec(r.meta.plan) ? r.meta.plan : {};
      return {
        rowNo: r.rowNo,
        action: r.action as TripImportAction,
        severity: r.severity as TripImportSeverity,
        label: r.label ?? "",
        issues: Array.isArray(r.issues) ? (r.issues as unknown as TripImportIssue[]) : [],
        status: r.status,
        refType: r.refType,
        refId: r.refId,
        refCode: r.refType === "TripBooking" && r.refId ? (codes.get(r.refId) ?? null) : null,
        pax: qtyOf(plan),
        gross: grossOfPlan(plan),
        booker: bookerLabel(b, p, r.rowNo, mapping),
      };
    }),
    createdByName: by?.name ?? null,
    createdByRole: by?.role ?? null,
    skipped: c.skipped,
    kept: c.kept,
    undone: c.undone,
    halted: haltedOf(b),
    draftExpiresAt: b.status === "DRAFT" ? new Date(b.createdAt.getTime() + DRAFT_KEEP_DAYS * DAY_MS).toISOString() : null,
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
    const v0 = await viewOf(g, b, st.undoDays, true);
    const running = (b.status === "APPLYING" || b.status === "UNDOING") && claimAlive(b, new Date()); // claim ยังไม่หมดอายุ (กำลังรัน หรือว่างระหว่างคำขอ) ⇒ "กำลังนำเข้า"
    // T1.10d r2 (มติรอบ 8 ข้อ 1) ▸ การนำเข้าการจอง + ผู้ดูไม่มีสิทธิ์ดูการจอง ⇒ ไม่ส่งชื่อผู้จอง/ยอด/รหัสการจอง/รายการ/เหตุ/ตัวอย่างจากไฟล์ (จอแสดงเลขแถว+สถานะ)
    const hide = b.kind === "BOOKINGS" && !evaluate(g.m, { module: "trips", action: "trips.booking.view", unitId: g.unitId });
    const v: TripImportView = hide
      ? { ...v0, personalHidden: true, rows: v0.rows.map((r) => ({ rowNo: r.rowNo, action: r.action, severity: r.severity, status: r.status, label: "", issues: [], refType: null, refId: null, refCode: null, pax: null, gross: null, booker: null })) }
      : v0;
    if (running) v.running = true;
    // T1.10d ▸ ร่างที่กลับมาทำต่อ: ตัวอย่าง (ปิดบัง) · การเดา · ชีต — เฉพาะร่างที่ข้อมูลจากไฟล์ยังไม่ถูกลบ
    if (b.status === "DRAFT" && !b.parsedPurgedAt && !hide) {
      const p = parsedOf(b);
      const kind = kindOf(b);
      return { ok: true, ...v, samples: samplesOf(p), proposal: isRec(b.proposal) ? (b.proposal as TripImportMapping) : kind ? guessTripColumns(kind, p.headers) : null, sheets: p.sheets };
    }
    return { ok: true, ...v };
  } catch {
    return failOf("UNAVAILABLE");
  }
}
type ListItem = Omit<TripImportView, "rows" | "headers" | "mapping">;
/** T1.10d r2 (มติรอบ 8 ข้อ 4) ▸ คอลัมน์ของรายการประวัติ — ไม่ดึง parsed/proposal/createdRefs (เนื้อไฟล์) */
const LIST_SELECT = {
  id: true, tenantId: true, unitId: true, kind: true, fileId: true, mapping: true, status: true, fileHash: true, fileName: true, format: true, sheet: true,
  rowCount: true, columnCount: true, options: true, previewHash: true, summary: true, version: true, claimToken: true, claimUntil: true, applyActorId: true,
  applyKey: true, createdById: true, committedAt: true, undoneAt: true, undoneById: true, undoReason: true, lastError: true, parsedPurgedAt: true, createdAt: true, updatedAt: true,
} as const;
export async function listTripImports(ctx: TripImportCtx, input: { unitId: string }): Promise<{ ok: true; items: ListItem[] } | TripImportFail> {
  try {
    if (!isRec(input)) return notFound();
    const g = await gate(ctx, input.unitId);
    if (isFailR(g)) return g.code === "FORBIDDEN" ? notFound() : g;
    const st = await settingsOf(g.tenantId, g.unitId);
    return { ok: true, items: await listItemsOf(g, st) };
  } catch {
    return failOf("UNAVAILABLE");
  }
}
async function listItemsOf(g: G, st: ImportSettings): Promise<ListItem[]> {
  const bs = (await dbOf(g).tripImportBatch.findMany({ where: { tenantId: g.tenantId, unitId: g.unitId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 200, select: LIST_SELECT })) as unknown as Batch[];
  const items: ListItem[] = [];
  const who = await whoOf(g, bs.map((b) => b.createdById)); // T1.10d ▸ ชื่อผู้ทำ (อ่านครั้งเดียว) ◂
  // T1.10d ▸ ตัวนับของทุกการนำเข้าในคิวรีเดียว (เดิมคิวรีละการนำเข้า = 200 รอบไปกลับฐานต่อการเปิดหน้า) ◂
  const grouped = bs.length
    ? await dbOf(g).tripImportRow.groupBy({ by: ["batchId", "status"], where: { tenantId: g.tenantId, unitId: g.unitId, batchId: { in: bs.map((b) => b.id) } }, _count: { _all: true } })
    : [];
  const counts = new Map<string, Awaited<ReturnType<typeof countsOf>>>();
  for (const b of bs) {
    const n = (status: string) => grouped.find((r) => r.batchId === b.id && r.status === status)?._count._all ?? 0;
    counts.set(b.id, { done: n("DONE"), failed: n("FAILED"), kept: n("KEPT"), skipped: n("SKIPPED"), planned: n("PLANNED"), undone: n("UNDONE") });
  }
  for (const b of bs) {
    const v = await viewOf(g, b, st.undoDays, false, who, counts);
    const { rows: _r, headers: _h, mapping: _m, ...rest } = v;
    void _r;
    void _h;
    void _m;
    items.push(rest);
  }
  return items;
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
    select: { id: true, fileId: true, version: true, summary: true },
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
    // X8 ▸ ร่างถูกทิ้ง ⇒ คำขออนุมัติราคาที่ยังรอของร่างนั้นถูกยกเลิก (ไม่ค้างในกล่องผู้อนุมัติ)
    if (!isFailR(r) && r === 1) {
      const ids = Object.values(approvalIdsOf(d as unknown as Batch));
      if (ids.length) await cancelRequests({ tenantId: g.tenantId }, ids).catch(() => 0);
    }
  }
  // ชุดปิดแล้ว ⇒ พ้น max(undoDays, keepFileDays) หลังปิด ⇒ ลบไฟล์ + ล้าง parsed/proposal/lastError + issues/label ของแถว
  const keepMs = Math.max(st.undoDays, st.keepFileDays) * DAY_MS;
  const closed = await db.tripImportBatch.findMany({
    where: { tenantId: g.tenantId, unitId: g.unitId, status: { in: ["APPLIED", "UNDONE"] }, parsedPurgedAt: null },
    select: { id: true, fileId: true, committedAt: true, undoneAt: true },
    orderBy: [{ committedAt: "asc" }, { id: "asc" }], // T1.10d r2 (m-5) ◂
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
  // T1.10d r2 (มติรอบ 8 ข้อ 3 · PDPA) ▸ การนำเข้าค้าง APPLYING/UNDOING ที่ claim หมดอายุ และไม่มีความเคลื่อนไหวเกิน max(undoDays, keepFileDays) วัน
  //   ⇒ ลบไฟล์ + ข้อมูลที่อ่านจากไฟล์ (parsed) · ไม่แตะ status/claim/version/แถว/แผนย้อน · logOps 1 ครั้งต่อรายการ
  //   ทำต่อหลังล้าง ⇒ FILE_PURGED (อ่านได้) · ย้อนแถวที่สร้างแล้วยังทำได้ (การย้อนไม่อ่าน parsed)
  const stale = await db.tripImportBatch.findMany({
    where: { tenantId: g.tenantId, unitId: g.unitId, status: { in: ["APPLYING", "UNDOING"] }, parsedPurgedAt: null, updatedAt: { lt: new Date(now.getTime() - keepMs) }, OR: [{ claimUntil: null }, { claimUntil: { lt: now } }] },
    select: { id: true, fileId: true, status: true, updatedAt: true },
    orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
    take: 200,
  });
  for (const b of stale) {
    if (!(await dropFile(b.fileId))) continue;
    const n = await db.tripImportBatch
      .updateMany({
        where: { id: b.id, tenantId: g.tenantId, unitId: g.unitId, status: b.status, parsedPurgedAt: null, OR: [{ claimUntil: null }, { claimUntil: { lt: now } }] },
        data: { parsed: Prisma.DbNull, fileId: null, parsedPurgedAt: now },
      })
      .catch(() => ({ count: 0 }));
    if (n.count !== 1) continue;
    purged++;
    await logOps("WARN", "trips.importPurge", "ล้างข้อมูลจากไฟล์ของการนำเข้าที่ค้าง (เกินกำหนดเก็บ)", { tenantId: g.tenantId, detail: JSON.stringify({ unitId: g.unitId, batchId: b.id, status: b.status, idleSince: b.updatedAt.toISOString() }) });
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

// ═══════════════ 9. ส่วนอ่านของจอ (T1.10d · มติรอบ 7 ข้อ 4) — ไม่เปลี่ยนเส้นนำเข้า/ย้อน/เงิน/ที่นั่ง/claim/CAS ═══════════════
export type TripImportCaps = {
  /** นำเข้าชนิดนี้ได้ (trips.import + สิทธิ์ปลายทางของชนิด) */
  kinds: Record<TripImportKind, boolean>;
  /** ย้อนการนำเข้าชนิดนี้ได้ */
  undo: Record<TripImportKind, boolean>;
  /** แก้ราคามือได้ (แถวที่ราคาในไฟล์ต่างจากระบบ) */
  override: boolean;
};
export type TripImportScreenVM = {
  unitId: string;
  timezone: string;
  settings: { maxRows: number; bookingsMaxRows: number; maxFileBytes: number; undoDays: number; keepFileDays: number; draftKeepDays: number };
  caps: TripImportCaps;
  items: Omit<TripImportView, "rows" | "headers" | "mapping">[];
};
const capsOf = (g: G): TripImportCaps => {
  const kinds = { PRODUCTS: false, DEPARTURES: false, BOOKINGS: false } as Record<TripImportKind, boolean>;
  const undo = { PRODUCTS: false, DEPARTURES: false, BOOKINGS: false } as Record<TripImportKind, boolean>;
  for (const k of Object.keys(KIND_PERMS) as TripImportKind[]) {
    kinds[k] = canAll(g.m, g.unitId, KIND_PERMS[k]);
    undo[k] = canAll(g.m, g.unitId, UNDO_PERMS[k]);
  }
  return { kinds, undo, override: evaluate(g.m, { module: "trips", action: "trips.price.override", unitId: g.unitId }) };
};
/** จอนำเข้า: ค่าตั้ง (สั้น) · สิทธิ์ต่อชนิด · ประวัติ — ไม่มี trips.import ⇒ NOT_FOUND (หน้าไม่พบ · ไม่บอกว่ามีหน้า) */
export async function loadTripImportVM(ctx: TripImportCtx, input: { unitId: string }): Promise<{ ok: true; vm: TripImportScreenVM } | TripImportFail> {
  try {
    if (!isRec(input)) return notFound();
    const g = await gate(ctx, input.unitId);
    if (isFailR(g)) return g.code === "FORBIDDEN" ? notFound() : g;
    const st = await settingsOf(g.tenantId, g.unitId);
    const items = await listItemsOf(g, st); // T1.10d r2 ▸ ใช้ด่าน/ค่าตั้งชุดเดียว (ไม่เรียกซ้ำ) ◂
    return {
      ok: true,
      vm: {
        unitId: g.unitId,
        timezone: g.tz,
        settings: { maxRows: st.maxRows, bookingsMaxRows: Math.min(st.maxRows, BOOKINGS_MAX_ROWS), maxFileBytes: st.maxFileBytes, undoDays: st.undoDays, keepFileDays: st.keepFileDays, draftKeepDays: DRAFT_KEEP_DAYS },
        caps: capsOf(g),
        items,
      },
    };
  } catch {
    return failOf("UNAVAILABLE");
  }
}
/** ปุ่มทางเข้า (หัวหน้าสินค้า/รอบ/การจอง): มีสิทธิ์นำเข้าในหน่วยนี้หรือไม่ (ไม่มี ⇒ ไม่แสดงปุ่ม) */
export async function canOpenTripImport(ctx: TripImportCtx, input: { unitId: string }): Promise<boolean> {
  try {
    const g = await gate(ctx, isRec(input) ? input.unitId : null);
    return !isFailR(g);
  } catch {
    return false;
  }
}
/** อัปโหลดของชนิดนี้ได้ไหม (trips.import + สิทธิ์ปลายทางของชนิด · สมาชิกภาพสด) — action อัปโหลดถามก่อนรับไฟล์ ⇒ ผู้ไม่มีสิทธิ์ของชนิดไม่เกิดร่าง */
export async function canImportTripKind(ctx: TripImportCtx, input: { unitId: string; kind: string }): Promise<boolean> {
  try {
    if (!isRec(input) || !isTripImportKind(input.kind)) return false;
    const g = await gate(ctx, input.unitId);
    return !isFailR(g) && canAll(g.m, g.unitId, KIND_PERMS[input.kind]);
  } catch {
    return false;
  }
}
/** ไฟล์ตัวอย่างต่อชนิด: หัวคอลัมน์ไทยของทะเบียนช่อง + 2 แถวตัวอย่าง · BOM UTF-8 · ทุกเซลล์ผ่านตัวกันสูตร · ไม่มีข้อมูลของร้าน */
const TEMPLATE_ROWS: Record<TripImportKind, Partial<Record<TripImportFieldKey, [string, string]>>> = {
  PRODUCTS: { productName: ["เกาะราชา ดำน้ำ 3 ไดฟ์", "เกาะราชา ดำน้ำ 3 ไดฟ์"], productType: ["TOUR", "TOUR"], option: ["เต็มวัน", "ครึ่งวัน"], time: ["08:30", "13:00"], duration: ["8 ชม.", "4 ชม."], adultPrice: ["3500", "2000"], childPrice: ["2450", ""], productCode: ["", ""] },
  DEPARTURES: { product: ["เกาะราชา ดำน้ำ 3 ไดฟ์", "เกาะราชา ดำน้ำ 3 ไดฟ์"], option: ["เต็มวัน", "เต็มวัน"], date: ["16/01/2570", "17/01/2570"], time: ["08:30", "08:30"], capacity: ["24", "24"], minPax: ["6", ""] },
  BOOKINGS: {
    product: ["เกาะราชา ดำน้ำ 3 ไดฟ์", "เกาะราชา ดำน้ำ 3 ไดฟ์"],
    option: ["เต็มวัน", "เต็มวัน"],
    date: ["16/01/2570", "16/01/2570"],
    time: ["08:30", "08:30"],
    bookerName: ["สมชาย ใจดี", "Jane Doe"],
    phone: ["0812345678", ""],
    email: ["", "jane@example.com"],
    adults: ["2", "4"],
    children: ["1", "0"],
    adultPrice: ["", ""],
    childPrice: ["", ""],
    total: ["", ""],
    paid: ["0", "0"],
    externalRef: ["BK-0001", "BK-0002"],
    agency: ["", ""],
    note: ["", ""],
  },
};
export async function tripImportTemplateCsv(ctx: TripImportCtx, input: { unitId: string; kind: string }): Promise<{ ok: true; csv: string; fileName: string } | TripImportFail> {
  try {
    if (!isRec(input)) return notFound();
    const g = await gate(ctx, input.unitId);
    if (isFailR(g)) return g.code === "FORBIDDEN" ? notFound() : g;
    if (!isTripImportKind(input.kind)) return notFound();
    const kind = input.kind;
    const fields = TRIP_IMPORT_FIELDS[kind].filter((f) => f.key in TEMPLATE_ROWS[kind]);
    const lines = [safeCsvLine(fields.map((f) => f.labelTh))];
    for (const i of [0, 1] as const) lines.push(safeCsvLine(fields.map((f) => TEMPLATE_ROWS[kind][f.key]?.[i] ?? "")));
    return { ok: true, csv: `﻿${lines.join("\r\n")}\r\n`, fileName: `trips-import-${kind.toLowerCase()}-sample.csv` };
  } catch {
    return failOf("UNAVAILABLE");
  }
}
