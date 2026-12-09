// ─────────────────────────────────────────────────────────────
// trips/onboarding-core.ts — ตัวช่วยบริสุทธิ์ของ "ตัวช่วยเปิดร้าน 4 ขั้น" (RUN TRIPS T1.9a · ใบสั่ง ledger/trips-briefs/T1.9.md §1 §3)
//   zod ของบริการ · สถานะขั้น (คิดสดจากข้อเท็จจริง · D-2) · รายการทำต่อ · slug จาก token (M-2) · ค่าที่จะเปลี่ยนตามแม่แบบ (M-4)
// 🔴 pure: ไม่แตะฐาน · ไม่อ่านเวลาเครื่อง · ใช้ได้ทั้งบริการและจอ (T1.9b)
// ─────────────────────────────────────────────────────────────
import { z } from "zod";
import "@/lib/core/settings/defs/trips"; // ลงทะเบียน defs trips/agency ก่อนอ่าน (templateChangesOf ใช้ทะเบียน)
import "@/lib/core/settings/defs/agency";
import { listDefs } from "@/lib/core/settings/registry";
import { slugify } from "@/lib/slug";
import type { SetupLabels } from "./onboarding-labels"; // มติรอบ 8 V11

export const SETUP_BUSINESS_TYPES = ["DIVE_SHOP", "DAY_TOUR", "LIVEABOARD", "ATTRACTION"] as const;
export type SetupBusinessType = (typeof SETUP_BUSINESS_TYPES)[number];
export const SETUP_ERROR_CODES = [
  "INVALID_INPUT", "NOT_FOUND", "UNIT_NOT_TRIPS", "FORBIDDEN", "OWNER_ONLY", "TYPE_NOT_AVAILABLE", "TYPE_CONFLICT", "CONFIRM_REQUIRED",
  "PRODUCT_TYPE_NOT_AVAILABLE", "CAPACITY_BELOW_MIN", "SLUG_CONFLICT", "NOT_RESUMABLE", "PART_FAILED", "RECEIVER_EXISTS", "PROMPTPAY_INVALID",
  "NO_RECEIVER", "NO_FUTURE_DEPARTURE", "NO_SELLABLE_DEPARTURE", "NO_PRICE", "BUSY", "STATE_CONFLICT",
] as const;
export type SetupErrorCode = (typeof SETUP_ERROR_CODES)[number];
export const SETUP_MSG: Record<SetupErrorCode, string> = {
  INVALID_INPUT: "ข้อมูลยังไม่ครบหรือรูปแบบยังไม่ตรง — ตรวจช่องที่กรอกแล้วลองอีกครั้ง",
  NOT_FOUND: "ไม่พบรายการนี้ในหน่วยที่เลือก",
  UNIT_NOT_TRIPS: "หน่วยนี้ไม่ใช่หน่วยทัวร์",
  FORBIDDEN: "บัญชีนี้ยังไม่ได้รับสิทธิ์ทำขั้นนี้ — ให้เจ้าของร้านหรือผู้จัดการทำ",
  OWNER_ONLY: "ให้เจ้าของร้านเลือกประเภทกิจการ",
  TYPE_NOT_AVAILABLE: "ประเภทนี้ยังไม่เปิดให้ใช้",
  TYPE_CONFLICT: "ทริปที่มีอยู่จะหยุดสร้างรอบล่วงหน้า — เลือกแม่แบบเรือไม่ได้ขณะมีทริปแบบวันเดียว",
  CONFIRM_REQUIRED: "เปลี่ยนประเภทกิจการแล้วค่าตั้งบางข้อจะเปลี่ยน — ยืนยันก่อน",
  PRODUCT_TYPE_NOT_AVAILABLE: "สินค้าเรือเปิดในรุ่นถัดไป — ข้ามไปก่อน",
  CAPACITY_BELOW_MIN: "รับได้น้อยกว่าขั้นต่ำออกเดินทาง — รอบจะไม่มีวันครบขั้นต่ำ",
  SLUG_CONFLICT: "ชื่อลิงก์ของทริปนี้ซ้ำกับทริปอื่น — เปลี่ยนชื่อทริปแล้วลองอีกครั้ง",
  NOT_RESUMABLE: "ทริปนี้ทำต่อด้วยตัวช่วยไม่ได้ — แก้ที่หน้าสินค้าแทน",
  PART_FAILED: "สร้างไม่ครบ — กดทำต่อเพื่อเติมส่วนที่ขาด",
  RECEIVER_EXISTS: "ร้านตั้งบัญชีรับเงินไว้แล้ว — แก้ได้ที่หน้าตั้งค่ารับเงิน",
  PROMPTPAY_INVALID: "เลขพร้อมเพย์ไม่ถูกต้อง — ใช้มือถือ 10 หลัก หรือเลข 13 หลัก",
  NO_RECEIVER: "ตั้งพร้อมเพย์ก่อน — ไม่งั้นลูกค้าจองแล้วจ่ายเงินไม่ได้",
  NO_FUTURE_DEPARTURE: "ยังไม่มีรอบให้จอง",
  NO_SELLABLE_DEPARTURE: "ยังไม่มีรอบที่ลูกค้าจองได้",
  NO_PRICE: "ทริปนี้ยังไม่มีราคาผู้ใหญ่ — ตั้งราคาก่อนเปิดรับจอง",
  BUSY: "มีคนทำรายการนี้อยู่พร้อมกัน — ลองอีกครั้ง",
  STATE_CONFLICT: "ค่าตั้งของร้านตอนนี้ไม่ให้ทำขั้นนี้ — แก้ที่หน้าตั้งค่าแล้วกลับมาทำต่อ", // Z2: details.reason HORIZON_OFF = ร้านปิดการสร้างรอบล่วงหน้า
};

// ═══════════════ zod ของบริการ (strict · ข้อสอบ/บริการใช้ตัวเดียวกัน) ═══════════════
const ID = z.string().min(1).max(100);
const HHMM = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const YMD = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** ฿999,999 = 99,999,900 สตางค์ */
export const SETUP_PRICE_MAX_SATANG = 99_999_900;
const SATANG = z.number().int().min(0).max(SETUP_PRICE_MAX_SATANG);
const CONTACT_TEXT = (max: number) => z.string().trim().min(1).max(max).nullable();

export const setupVMInput = z.strictObject({ unitId: ID, step: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal("done")]).optional() });
export const applySetupTypeInput = z.strictObject({ unitId: ID, businessType: z.enum(SETUP_BUSINESS_TYPES), confirmChange: z.boolean().optional() });
export const createSetupProductInput = z
  .strictObject({
    unitId: ID,
    clientToken: z.string().regex(/^[a-z0-9]{16,40}$/).optional(),
    resumeProductId: ID.optional(),
    titleTh: z.string().trim().min(1).max(160),
    adultPriceSatang: SATANG.min(1).optional(), // มติรอบ 6 T3: ไม่ส่งได้เฉพาะทำต่อ (บริการตัดสินกับราคาที่มีจริง)
    childPriceSatang: SATANG.nullable(),
    capacity: z.number().int().min(1).max(999),
    startHhmm: HHMM,
    endHhmm: HHMM,
    rule: z.discriminatedUnion("kind", [
      z.strictObject({ kind: z.literal("DAILY") }),
      z.strictObject({ kind: z.literal("WEEKLY"), weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7) }),
    ]),
    dateFrom: YMD,
  })
  .refine((v) => (v.clientToken === undefined) !== (v.resumeProductId === undefined), { message: "ต้องมี clientToken หรือ resumeProductId อย่างใดอย่างหนึ่ง" })
  .refine((v) => v.adultPriceSatang !== undefined || v.resumeProductId !== undefined, { message: "สร้างใหม่ต้องมีราคาผู้ใหญ่" })
  .refine((v) => v.rule.kind !== "WEEKLY" || new Set(v.rule.weekdays).size === v.rule.weekdays.length, { message: "วันซ้ำ" })
  // มติรอบ 14 Y2: ข้อผิดชี้ช่องเวลาที่ผิด (details.field ของบริการ = path[0])
  .refine((v) => hhmmToMin(v.startHhmm) % 15 === 0, { message: "เวลาต้องลงช่วง 15 นาที", path: ["startHhmm"] })
  .refine((v) => hhmmToMin(v.endHhmm) % 15 === 0, { message: "เวลาต้องลงช่วง 15 นาที", path: ["endHhmm"] })
  .refine((v) => hhmmToMin(v.startHhmm) < hhmmToMin(v.endHhmm), { message: "เวลาเริ่มต้องก่อนเวลาจบ", path: ["endHhmm"] }); // Z4
export const saveSetupPromptpayInput = z.strictObject({ unitId: ID, promptpayId: z.string().trim().min(1).max(32), displayName: z.string().trim().min(1).max(120).optional() });
export const openSetupBookingInput = z.strictObject({
  unitId: ID,
  productId: ID,
  contact: z.strictObject({ phone: CONTACT_TEXT(30), line: CONTACT_TEXT(50) }).optional(),
});
export const previewSetupBookingInput = z.strictObject({ unitId: ID, productId: ID });

// ═══════════════ เวลา · slug ═══════════════
export const hhmmToMin = (s: string): number => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
export const minToHhmm = (m: number): string => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
/** M-2: base = slugify(ชื่อ) ตัด 53 ตัว ไม่ลงท้าย "-" (ว่าง ⇒ "trip") + "-" + 6 ตัวแรกของ token ⇒ ≤ 60 ตัว */
export function setupSlugOf(titleTh: string, clientToken: string): string {
  const base = slugify(titleTh, "trip").slice(0, 53).replace(/-+$/, "") || "trip";
  return `${base}-${clientToken.slice(0, 6)}`;
}
export const tokenSuffixOf = (clientToken: string): string => `-${clientToken.slice(0, 6)}`;

// ═══════════════ แม่แบบ · การ์ดค่าเริ่มต้น ═══════════════
/** เทียบค่าแบบลึก (ค่าตั้งเป็น JSON) — ลำดับคีย์ของออบเจกต์ไม่มีผล */
export function differsOf(value: unknown, templateValue: unknown): boolean {
  return !sameJson(value, templateValue);
}
function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => sameJson(x, b[i]));
  const ra = a as Record<string, unknown>;
  const rb = b as Record<string, unknown>;
  const ka = Object.keys(ra).filter((k) => ra[k] !== undefined);
  const kb = Object.keys(rb).filter((k) => rb[k] !== undefined);
  return ka.length === kb.length && ka.every((k) => sameJson(ra[k], rb[k]));
}
export type TemplateChange = { key: string; before: unknown; after: unknown };
/**
 * M-4: คีย์ของโดเมน (ค่าเริ่ม trips · มติรอบ 3 E5 เรียกซ้ำกับ agency) ที่ "ค่าที่มีผล" จะเปลี่ยนเมื่อใช้แม่แบบใหม่
 *   = ไม่มีแถวชั้น UNIT ของหน่วย (customizedKeys) ∧ defaults[แม่แบบเดิม | _fallback] ≠ defaults[แม่แบบใหม่] · ค่าชั้น PRODUCT/DEPARTURE ไม่เปลี่ยนตามแม่แบบ
 */
export function templateChangesOf(oldKey: string | null, newKey: string, customizedKeys: readonly string[], domain: "trips" | "agency" = "trips"): TemplateChange[] {
  const custom = new Set(customizedKeys);
  const out: TemplateChange[] = [];
  for (const d of listDefs(domain)) {
    if (custom.has(d.key)) continue;
    const before = d.defaults[oldKey ?? "_fallback"];
    const after = d.defaults[newKey];
    if (differsOf(before, after)) out.push({ key: d.key, before, after });
  }
  return out;
}
/** §1.2 การ์ดขวา 12 แถว ลำดับตามภาพ 14 */
export const SETUP_DEFAULT_ROWS = [
  "trips.pax.childAgeBand", "trips.sell.holdMinutes", "trips.sell.cutoff", "trips.sell.minToDepart", "trips.pay.depositPct", "trips.cancel.ladder",
  "trips.cancel.shopCancelOptions", "trips.pax.fields", "trips.waiver.requiredFor", "trips.tax.invoiceOnEachPayment", "trips.msg.enabled", "trips.general.customerLocales",
] as const;
/** ปิดรับ {daysBefore, atMin} (+ perChannel.WEB) → "18:00 · 1 วันก่อนเดินทาง" · รูปผิด ⇒ "" */
export function cutoffTextOf(cutoff: unknown): string {
  if (typeof cutoff !== "object" || cutoff === null) return "";
  const c = cutoff as { daysBefore?: unknown; atMin?: unknown; perChannel?: { WEB?: { daysBefore?: unknown; atMin?: unknown } } };
  const web = c.perChannel?.WEB;
  const days = typeof web?.daysBefore === "number" ? web.daysBefore : c.daysBefore;
  const at = typeof web?.atMin === "number" ? web.atMin : c.atMin;
  if (typeof days !== "number" || typeof at !== "number") return "";
  return `${minToHhmm(at)} · ${days === 0 ? "วันเดินทาง" : `${days} วันก่อนเดินทาง`}`;
}
/** มติรอบ 5 R1 (T1.9b): ค่าดิบของปิดรับ (ช่อง WEB ก่อน · แบบ cutoffTextOf) ให้จอประกอบข้อความตามภาษา · รูปผิด ⇒ null */
export function cutoffRawOf(cutoff: unknown): { daysBefore: number; atMin: number } | null {
  if (typeof cutoff !== "object" || cutoff === null) return null;
  const c = cutoff as { daysBefore?: unknown; atMin?: unknown; perChannel?: { WEB?: { daysBefore?: unknown; atMin?: unknown } } };
  const web = c.perChannel?.WEB;
  const days = typeof web?.daysBefore === "number" ? web.daysBefore : c.daysBefore;
  const at = typeof web?.atMin === "number" ? web.atMin : c.atMin;
  return typeof days === "number" && typeof at === "number" ? { daysBefore: days, atMin: at } : null;
}

// ═══════════════ สถานะขั้น (D-2: คำนวณสดทุกครั้ง · ไม่มีตาราง) ═══════════════
export type SetupMissing = "OPTION" | "PRICE" | "SCHEDULE" | "DEPARTURES";
export type SetupProductFacts = {
  id: string;
  slug: string;
  titleTh: string;
  status: string;
  createdAtMs: number;
  hasOption: boolean;
  /** แถวราคาฐาน (ไม่ระบุตัวเลือก/ฤดู/รอบ/วัน · THB) ของ ADULT หรือไม่ระบุประเภทคน (มติรอบ 3 E4) */
  hasAdultPrice: boolean;
  hasSchedule: boolean;
  /** รอบอนาคตที่ไม่ CANCELLED */
  hasFutureDeparture: boolean;
  /** body.photoFileIds หรือ summary th */
  hasContent: boolean;
  /** ไม่มี INFANT ที่เปิด หรือ INFANT มีราคา */
  infantOk: boolean;
};
export const productMissingOf = (p: SetupProductFacts): SetupMissing[] => [
  ...(p.hasOption ? [] : (["OPTION"] as const)),
  ...(p.hasAdultPrice ? [] : (["PRICE"] as const)),
  ...(p.hasSchedule ? [] : (["SCHEDULE"] as const)),
  ...(p.hasFutureDeparture ? [] : (["DEPARTURES"] as const)),
];
/** m-8: ตัวเลือกเปิด ∧ ราคา ADULT ∧ (กฎรอบ ∨ รอบอนาคต) */
export const productReadyOf = (p: SetupProductFacts): boolean => p.hasOption && p.hasAdultPrice && (p.hasSchedule || p.hasFutureDeparture);

export type SetupStepState = "DONE" | "DEFAULTED" | "PENDING" | "PARTIAL" | "BLOCKED";
export type SetupStep = { key: 1 | 2 | 3 | 4; state: SetupStepState; reason?: "NO_RECEIVER" };
export type SetupLineState = "UNIT_OA" | "TENANT_HAS_OA" | "NONE";
export type SetupFacts = {
  hasProfile: boolean;
  products: SetupProductFacts[];
  hasReceiver: boolean;
  bookingEnabled: boolean;
  line: SetupLineState;
  lineHref: string;
  acceptedMembers: number;
  contactAny: boolean;
  msgAnyEnabled: boolean;
  /** /app/u/<slug> */
  unitPath: string;
};
const live = (f: SetupFacts) => f.products.filter((p) => p.status !== "ARCHIVED");
/** สินค้าที่ตัวช่วยอ้าง: ครบตัวแรก (เก่าสุด) · ไม่มีตัวครบ ⇒ DRAFT ใหม่สุด (ไม่มี DRAFT ⇒ ใหม่สุดที่ไม่ ARCHIVED) · ไม่มี ⇒ null */
export function setupFirstProductOf(f: SetupFacts): SetupProductFacts | null {
  const ps = [...live(f)].sort((a, b) => a.createdAtMs - b.createdAtMs);
  const ready = ps.find(productReadyOf);
  if (ready) return ready;
  const newest = [...ps].reverse();
  return newest.find((p) => p.status === "DRAFT") ?? newest[0] ?? null;
}
export function setupStepsOf(f: SetupFacts): SetupStep[] {
  const ps = live(f);
  const s1: SetupStepState = f.hasProfile ? "DONE" : f.products.length ? "DEFAULTED" : "PENDING";
  const s2: SetupStepState = ps.some(productReadyOf) ? "DONE" : ps.length ? "PARTIAL" : "PENDING";
  const s3: SetupStepState = f.hasReceiver ? "DONE" : "PENDING";
  const s4: SetupStep =
    f.bookingEnabled && ps.some((p) => p.status === "ACTIVE") ? { key: 4, state: "DONE" } : f.hasReceiver ? { key: 4, state: "PENDING" } : { key: 4, state: "BLOCKED", reason: "NO_RECEIVER" };
  return [{ key: 1, state: s1 }, { key: 2, state: s2 }, { key: 3, state: s3 }, s4];
}
/** ขั้นแรกที่ยังไม่เสร็จ (DEFAULTED นับว่าผ่าน) · ครบ ⇒ "done" */
export const setupCurrentOf = (steps: readonly SetupStep[]): 1 | 2 | 3 | 4 | "done" => steps.find((s) => s.state !== "DONE" && s.state !== "DEFAULTED")?.key ?? "done";

export type SetupLineVM = { state: SetupLineState; name?: string; chatSystemId?: string };
/** §3.1 VM ของจอตัวช่วย (บริการ loadSetupVM สร้าง · จอ T1.9b อ่าน) */
export type SetupVM = {
  unit: { id: string; slug: string; name: string; tz: string };
  shop: { slug: string; name: string };
  actor: { isOwner: boolean; can: { applyType: boolean; product: boolean; price: boolean; departure: boolean; publish: boolean; settings: boolean; payment: boolean } };
  steps: SetupStep[];
  current: SetupStep["key"] | "done";
  template: { key: string; labelTh: string } | null;
  firstProduct: { id: string; slug: string; titleTh: string; status: string; missing: SetupMissing[] } | null;
  productCount: number;
  hasTourSchedule: boolean;
  /** E5: สินค้า ACTIVE อื่น (นอก firstProduct) ที่สวิตช์ระดับหน่วยจะเปิดจองออนไลน์ด้วย */
  otherActiveProducts: number;
  /** masked ⇒ value/templateValue = null · differs = false (ไม่เผยแม้ 1 บิต · E6) */
  defaults: { key: string; section: string; value: unknown; templateValue: unknown; differs: boolean; masked: boolean }[] | null;
  childPct: number | null;
  vatLabel: "NONE" | "INC" | "EXC";
  horizonDays: number | null;
  minPax: number | null;
  receiver: { masked: string; displayName: string; source: "PROFILE" | "UNIT_SETTING" } | null;
  line: SetupLineVM;
  booking: { enabled: boolean; confirmMode: string; contactEmpty: boolean; bookUrl: string; productUrl: string | null };
  licenseNotice: boolean;
  todo: SetupTodoItem[];
  /** มติรอบ 8 V10: วันนี้ตามเขตเวลาหน่วย (YYYY-MM-DD · เซิร์ฟเวอร์คิดครั้งเดียว) · V11: ป้ายไทยของแถวค่าเริ่มต้น (จอไม่ import ทะเบียน) */
  today: string;
  labels: Record<string, SetupLabels>;
  /** มติรอบ 9 W3: ชนิดข้อความที่นับบนการ์ดค่าเริ่มต้น = ชุดเดียวกับรายการทำต่อ (TRIPS_MSG_KINDS_A) */
  msgKinds: readonly string[];
};

// ═══════════════ รายการ "ทำต่อเมื่อพร้อม" (§1.5 · ไม่มีตาราง ไม่มีติ๊ก) ═══════════════
export const SETUP_TODO_KEYS = ["photos", "line", "embed", "agent", "staff", "import", "promptpay", "contact", "messages", "infant"] as const;
export type SetupTodoKey = (typeof SETUP_TODO_KEYS)[number];
export type SetupTodoItem = { key: SetupTodoKey; state: "DONE" | "TODO" | "SOON"; href: string | null; wo?: string };
export function setupTodoOf(f: SetupFacts): SetupTodoItem[] {
  const p = setupFirstProductOf(f);
  const product = (hash: string) => (p ? `${f.unitPath}/trips/products?p=${encodeURIComponent(p.id)}#${hash}` : `${f.unitPath}/trips/products`);
  const done = (cond: boolean, href: string): Pick<SetupTodoItem, "state" | "href"> => ({ state: cond ? "DONE" : "TODO", href });
  const soon = (wo: string): Pick<SetupTodoItem, "state" | "href" | "wo"> => ({ state: "SOON", href: null, wo });
  const items: Record<SetupTodoKey, Omit<SetupTodoItem, "key">> = {
    photos: done(!!p?.hasContent, product("content")),
    line: done(f.line === "UNIT_OA", f.lineHref),
    embed: soon("W3.1"),
    agent: soon("A1.2b"),
    staff: done(f.acceptedMembers > 1, "/app/settings/staff"),
    import: done(false, `${f.unitPath}/trips/import`), // T1.10d ▸ ลิงก์ไปหน้านำเข้า (มติรอบ 7 ข้อ 2) ◂
    promptpay: done(f.hasReceiver, `${f.unitPath}/trips/setup?step=3`),
    contact: done(f.contactAny, `${f.unitPath}/trips/settings?section=sell`),
    messages: done(f.msgAnyEnabled, `${f.unitPath}/trips/settings?section=msg`),
    infant: done(!p || p.infantOk, product("options")),
  };
  return SETUP_TODO_KEYS.map((key) => ({ key, ...items[key] }));
}
