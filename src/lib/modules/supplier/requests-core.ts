// ─────────────────────────────────────────────────────────────
// supplier/requests-core.ts — คำขอจองไปผู้ให้บริการ: ผังสถานะ · ข้อมูลคำตอบ · ก้อน requestSnapshot v1 · RUN TRIPS S1.2 a1
// ใบ ledger/trips-briefs/S1.2-current.md §2.2 §2.3 · S1.2.md §2 §4.1 · CC §G.2
// 🔴 บริสุทธิ์ล้วน: ซิงก์ · ไม่แตะฐาน/กุญแจ/นาฬิกา · ห้าม import โมดูล trips (CC :106) · ไม่แก้อินพุต
// 🔴 ไม่รู้จักที่นั่ง/เงิน/การจอง — ผู้ประกอบ (trips) เป็นผู้ผูกคำขอกับการจองในธุรกรรมเดียว
// ─────────────────────────────────────────────────────────────
import { isYmd } from "./costs-core";

// ═══════════════ ชุดค่า (ตรงกับ CHECK ของ TripSupplierRequest) ═══════════════
export const SUPPLIER_REQUEST_STATUSES = ["DRAFT", "SENT", "VIEWED", "CONFIRMED", "DECLINED", "EXPIRED", "CANCELLED"] as const;
export type SupplierRequestStatus = (typeof SUPPLIER_REQUEST_STATUSES)[number];
/** ผู้กระทำของคำขอ: ผู้ถือลิงก์ (ไม่ล็อกอิน) · พนักงานบันทึกแทน/ส่ง · ระบบ (งานหมดเวลา · ตัวกวาด · การจองถูกปิด) */
export const SUPPLIER_REQUEST_ACTORS = ["SUPPLIER_LINK", "STAFF", "SYSTEM"] as const;
export type SupplierRequestActor = (typeof SUPPLIER_REQUEST_ACTORS)[number];
export const SUPPLIER_DECLINE_REASONS = ["FULL", "NOT_RUNNING", "PRICE_CHANGED", "OTHER"] as const;
export type SupplierDeclineReason = (typeof SUPPLIER_DECLINE_REASONS)[number];
export const SUPPLIER_REQUEST_LIMITS = { roundMax: 5, payHoursMax: 168, nameMax: 80, referenceMax: 60, noteMax: 300 } as const;

// ═══════════════ ผังสถานะ (20 คู่ · ไม่มีเส้นอื่น) ═══════════════
export type SupplierRequestTransition = { from: SupplierRequestStatus; to: SupplierRequestStatus; actors: readonly SupplierRequestActor[] };
const OPEN = ["DRAFT", "SENT", "VIEWED"] as const;
export const SUPPLIER_REQUEST_TRANSITIONS: readonly SupplierRequestTransition[] = [
  { from: "DRAFT", to: "SENT", actors: ["STAFF", "SYSTEM"] },
  { from: "DRAFT", to: "VIEWED", actors: ["SUPPLIER_LINK"] },
  { from: "SENT", to: "VIEWED", actors: ["SUPPLIER_LINK"] },
  ...OPEN.flatMap((from): SupplierRequestTransition[] => [
    { from, to: "CONFIRMED", actors: ["SUPPLIER_LINK", "STAFF"] },
    { from, to: "DECLINED", actors: ["SUPPLIER_LINK", "STAFF"] },
    { from, to: "EXPIRED", actors: ["SYSTEM"] },
    { from, to: "CANCELLED", actors: ["SYSTEM"] },
  ]),
  // หมดเวลาตอบแต่การจองยังรอ: ร้านตัดสินแทน หรือส่งรอบใหม่
  { from: "EXPIRED", to: "CONFIRMED", actors: ["STAFF"] },
  { from: "EXPIRED", to: "DECLINED", actors: ["STAFF"] },
  { from: "EXPIRED", to: "DRAFT", actors: ["STAFF"] },
  { from: "EXPIRED", to: "CANCELLED", actors: ["SYSTEM"] },
  // การจองหลุดหลังผู้ให้บริการยืนยัน (ไม่จ่าย/ยกเลิก) ⇒ ต้องแจ้งผู้ให้บริการปล่อยที่ (cancelNotice)
  { from: "CONFIRMED", to: "CANCELLED", actors: ["SYSTEM"] },
];

/** ทำได้ไหม · ค่าไม่รู้จัก ⇒ false (ไม่ throw) */
export function canTransitionRequest(from: unknown, to: unknown, actor: unknown): boolean {
  return SUPPLIER_REQUEST_TRANSITIONS.some((t) => t.from === from && t.to === to && (t.actors as readonly unknown[]).includes(actor));
}
/** ผู้กระทำนี้ไปปลายทางนี้ได้จากสถานะใดสักสถานะไหม (ตรวจก่อนอ่านแถว) */
export const actorCanEverReach = (to: unknown, actor: unknown): boolean => SUPPLIER_REQUEST_STATUSES.some((from) => canTransitionRequest(from, to, actor));
/** ปลายทางเมื่อการจองถูกปิด (ตัวกวาด/ยกเลิก) · null = ไม่แตะแถวนี้ · ยืนยันแล้ว ⇒ CANCELLED เสมอไม่ว่าเหตุใด */
export function requestCloseTarget(from: SupplierRequestStatus, cause: "EXPIRED" | "CANCELLED"): "EXPIRED" | "CANCELLED" | null {
  const to = from === "CONFIRMED" ? "CANCELLED" : cause;
  return canTransitionRequest(from, to, "SYSTEM") ? to : null;
}

// ═══════════════ ผล/รหัส (ปฏิเสธด้วย throw — ธุรกรรมของผู้เรียก rollback ทั้งก้อน) ═══════════════
export const SUPPLIER_REQUEST_ERROR_CODES = [
  "INVALID",
  "NOT_FOUND",
  "DUPLICATE",
  "SERVER_KEY_MISSING",
  "TRANSITION_NOT_ALLOWED",
  "ALREADY_ANSWERED",
  "REQUEST_CLOSED",
  "REQUEST_EXPIRED",
  "STATE_CONFLICT",
  "ROUND_LIMIT",
] as const;
export type SupplierRequestErrorCode = (typeof SUPPLIER_REQUEST_ERROR_CODES)[number];
/** details ห้ามมีชื่อผู้ตอบ/หมายเหตุ/token (อาจถูก log) */
export class SupplierRequestError extends Error {
  readonly code: SupplierRequestErrorCode;
  readonly details: Record<string, unknown>;
  constructor(code: SupplierRequestErrorCode, details: Record<string, unknown> = {}) {
    super(`[supplier-request] ${code}`);
    this.name = "SupplierRequestError";
    this.code = code;
    this.details = details;
  }
}
/** เหตุที่ตอบ/เปิดรอบใหม่จากสถานะนี้ไม่ได้ · สถานะยังเปิด ⇒ null */
export function closedRequestCode(status: SupplierRequestStatus): SupplierRequestErrorCode | null {
  if (status === "CONFIRMED" || status === "DECLINED") return "ALREADY_ANSWERED";
  if (status === "CANCELLED") return "REQUEST_CLOSED";
  return status === "EXPIRED" ? "REQUEST_EXPIRED" : null;
}

// ═══════════════ ข้อความอิสระ ═══════════════
/** ตัดอักขระควบคุม (⇒ ช่องว่าง) · กลับทิศ/ความกว้างศูนย์/ครึ่งคู่ (⇒ ทิ้ง) · ยุบช่องว่าง · ไม่ใช่สตริง ⇒ null */
export function cleanRequestText(v: unknown): string | null {
  if (typeof v !== "string") return null;
  return v
    .replace(/[\p{Cc}\u2028\u2029]/gu, " ")
    .replace(/[\p{Cs}\u061C\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** ไม่ส่ง/ว่าง ⇒ null · ผิดชนิด/ยาวเกิน ⇒ undefined */
function optText(v: unknown, max: number): string | null | undefined {
  if (v === undefined || v === null) return null;
  const s = cleanRequestText(v);
  if (s === null || [...s].length > max) return undefined;
  return s === "" ? null : s;
}

export type SupplierRequestResponse = { name: string; reference?: string | null; reason?: SupplierDeclineReason | null; note?: string | null; userId?: string | null };
export type NormalizedRequestResponse = { name: string; reference: string | null; reason: SupplierDeclineReason | null; note: string | null; userId: string | null };
/**
 * คำตอบที่ผ่านการตรวจ · ผิด ⇒ null (ผู้เรียกปฏิเสธ INVALID)
 * DECLINED บังคับเหตุ · CONFIRMED ที่มีเหตุปฏิเสธ = ขัดกันเอง ⇒ ผิด · STAFF บังคับหลักฐาน (note) + ผู้บันทึก (userId)
 */
export function normalizeRequestResponse(raw: unknown, to: "CONFIRMED" | "DECLINED", actor: SupplierRequestActor): NormalizedRequestResponse | null {
  if (!isRec(raw)) return null;
  const name = optText(raw.name, SUPPLIER_REQUEST_LIMITS.nameMax);
  const reference = optText(raw.reference, SUPPLIER_REQUEST_LIMITS.referenceMax);
  const note = optText(raw.note, SUPPLIER_REQUEST_LIMITS.noteMax);
  if (!name || reference === undefined || note === undefined) return null;
  const reason = SUPPLIER_DECLINE_REASONS.find((r) => r === raw.reason) ?? null;
  const noReason = raw.reason === undefined || raw.reason === null || cleanRequestText(raw.reason) === ""; // ช่องว่างจากฟอร์ม = ไม่ส่ง
  if (to === "DECLINED" ? reason === null : !noReason) return null;
  const userId = actor === "STAFF" && typeof raw.userId === "string" && raw.userId !== "" ? raw.userId : null;
  if (actor === "STAFF" && (userId === null || note === null)) return null;
  return { name, reference: to === "CONFIRMED" ? reference : null, reason, note, userId };
}

// ═══════════════ requestSnapshot v1 (สิ่งที่ผู้ให้บริการเห็น · ไม่มีข้อมูลบุคคล ไม่มีเงิน) ═══════════════
export type SupplierRequestText = { th: string; en: string | null };
export type SupplierRequestSnapshot = {
  v: 1;
  bookingCode: string;
  title: SupplierRequestText;
  option: SupplierRequestText | null;
  localDate: string;
  startsAt: string;
  endsAt: string;
  tz: string;
  pax: { code: string; labelTh: string; labelEn: string | null; qty: number }[];
  seats: number;
  extras: { labelTh: string; labelEn: string | null; qty: number }[];
  pickupZone: SupplierRequestText | null;
};
const must = (v: unknown): string => {
  const s = cleanRequestText(v);
  if (!s) throw new RangeError("snapshot");
  return s;
};
const iso = (v: unknown): string => {
  if (typeof v !== "string" || !Number.isFinite(Date.parse(v))) throw new RangeError("snapshot");
  return v;
};
const count = (v: unknown): number => {
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v < 1) throw new RangeError("snapshot");
  return v;
};
const pair = (v: unknown): SupplierRequestText => {
  if (!isRec(v)) throw new RangeError("snapshot");
  return { th: must(v.th), en: cleanRequestText(v.en) || null };
};
const list = <T>(v: unknown, f: (x: Record<string, unknown>) => T): T[] => {
  if (!Array.isArray(v)) throw new RangeError("snapshot");
  return v.map((x) => {
    if (!isRec(x)) throw new RangeError("snapshot");
    return f(x);
  });
};
/** 🔴 รายการขาว: หยิบทีละฟิลด์ (คีย์เกินทุกชั้นถูกทิ้ง — ชื่อ/เบอร์/อีเมล/ราคา/ทุน/ช่องทาง) · ไม่ครบ/ไม่มีคน ⇒ null */
export function supplierRequestSnapshotOf(raw: unknown): SupplierRequestSnapshot | null {
  if (!isRec(raw) || raw.v !== 1 || !isYmd(raw.localDate)) return null;
  try {
    const pax = list(raw.pax, (p) => ({ code: must(p.code), labelTh: must(p.labelTh), labelEn: cleanRequestText(p.labelEn) || null, qty: count(p.qty) }));
    if (!pax.length) return null;
    return {
      v: 1,
      bookingCode: must(raw.bookingCode),
      title: pair(raw.title),
      option: raw.option === null ? null : pair(raw.option),
      localDate: raw.localDate,
      startsAt: iso(raw.startsAt),
      endsAt: iso(raw.endsAt),
      tz: must(raw.tz),
      pax,
      seats: count(raw.seats),
      extras: list(raw.extras, (x) => ({ labelTh: must(x.labelTh), labelEn: cleanRequestText(x.labelEn) || null, qty: count(x.qty) })),
      pickupZone: raw.pickupZone === null ? null : pair(raw.pickupZone),
    };
  } catch (e) {
    if (e instanceof RangeError) return null;
    throw e;
  }
}
