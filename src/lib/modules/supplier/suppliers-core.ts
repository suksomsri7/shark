// ─────────────────────────────────────────────────────────────
// supplier/suppliers-core.ts — ทะเบียนผู้ให้บริการ: ชุดค่า · zod · ชนิด · ข้อความ (บริสุทธิ์ · ไม่แตะฐาน) · RUN TRIPS S1.1 a1
// ใบ ledger/trips-briefs/S1.1-current.md §2 · S1.1.md §2.1 §4 · สมมุติฐานสัญญา ledger/wo-notes/trips-S1.1a1-oracle.md §2
// 🔴 ห้าม import โมดูล trips (CC :106) · ไม่มีตัวเลขต้นทุนในชนิดใดของไฟล์นี้ (ต้นทุน = รอบ a2 · สิทธิ์แคบ trips.cost.*)
// ─────────────────────────────────────────────────────────────
import { z } from "zod";

// ═══════════════ ชุดค่า (ตรงกับ CHECK ในฐาน) ═══════════════
/** TripSupplier_payeeType_check */
export const SUPPLIER_PAYEE_TYPES = ["TH_JURISTIC", "TH_FOUNDATION", "TH_PERSON", "FOREIGN"] as const;
export type SupplierPayeeType = (typeof SUPPLIER_PAYEE_TYPES)[number];
/** TripSupplier_status_check */
export const SUPPLIER_STATUSES = ["ACTIVE", "ARCHIVED"] as const;
export type SupplierStatus = (typeof SUPPLIER_STATUSES)[number];
/** ช่องทางส่งคำขอที่ตั้งได้ในใบนี้ (PEER = S1.5 ⇒ ปฏิเสธ INVALID_INPUT · ฐานยังรับ PEER ได้) */
export const SUPPLIER_CHANNELS = ["EMAIL", "LINE", "LINK"] as const;
export type SupplierChannel = (typeof SUPPLIER_CHANNELS)[number];
/** เงื่อนไขจ่าย (S1.3 ใช้คิดวันครบกำหนด) */
export const SUPPLIER_PAYMENT_TIMINGS = ["PREPAY", "ON_CONFIRM", "AFTER_TRAVEL"] as const;
export type SupplierPaymentTiming = (typeof SUPPLIER_PAYMENT_TIMINGS)[number];
/** ⚖️ Q4 (OQ281): ร้านขายในฐานะ — ค่าเริ่ม SHOP_PRINCIPAL (ซื้อมาขายไป) · SHOP_AGENT = ตัวแทน (จอติดป้ายตรวจกับนักบัญชี) · TripSupplier_sellerRole_check */
export const SUPPLIER_SELLER_ROLES = ["SHOP_PRINCIPAL", "SHOP_AGENT"] as const;
export type SupplierSellerRole = (typeof SUPPLIER_SELLER_ROLES)[number];
export const DEFAULT_SELLER_ROLE: SupplierSellerRole = "SHOP_PRINCIPAL";

/** Party ของผู้ให้บริการ: ชื่อ + ชนิดเท่านั้น (แบบ agency/accounts.ts partyKindOf) */
export const partyKindOfPayee = (payeeType: SupplierPayeeType): "PERSON" | "COMPANY" => (payeeType === "TH_PERSON" ? "PERSON" : "COMPANY");

// ═══════════════ ขอบ (ใบ §2.1) ═══════════════
export const SUPPLIER_LIMITS = {
  nameMax: 120,
  noteMax: 1000,
  termsNoteMax: 500,
  termsDaysMax: 365,
  depositBpMax: 10_000,
  emailMax: 254,
  phoneMax: 40,
  lineIdMax: 100,
  personMax: 120,
  qMax: 100,
} as const;
export const SUPPLIER_CODE_RE = /^[A-Z0-9-]{2,20}$/;

// ═══════════════ ผล/รหัส ═══════════════
export const SUPPLIER_ERROR_CODES = ["INVALID_INPUT", "NOT_FOUND", "FORBIDDEN", "UNIT_NOT_TRIPS", "CODE_TAKEN", "STATE_CONFLICT", "BUSY"] as const;
export type SupplierErrorCode = (typeof SUPPLIER_ERROR_CODES)[number];
export type SupplierFail = { ok: false; code: SupplierErrorCode; message: string };
export const SUPPLIER_MESSAGES: Record<SupplierErrorCode, string> = {
  INVALID_INPUT: "ข้อมูลผู้ให้บริการยังไม่ครบหรือรูปแบบยังไม่ตรง — ตรวจช่องที่กรอกแล้วลองอีกครั้ง",
  NOT_FOUND: "ไม่พบผู้ให้บริการนี้ในร้าน — อาจถูกลบลิงก์หรือไม่ได้อยู่ในร้านนี้",
  FORBIDDEN: "บัญชีนี้ยังไม่ได้รับสิทธิ์จัดการผู้ให้บริการ — ติดต่อเจ้าของร้านหรือผู้จัดการเพื่อขอสิทธิ์",
  UNIT_NOT_TRIPS: "หน่วยนี้ไม่ใช่หน่วยทัวร์ — เลือกหน่วยทัวร์ของร้านแล้วลองอีกครั้ง",
  CODE_TAKEN: "รหัสนี้มีผู้ให้บริการรายอื่นในร้านใช้อยู่แล้ว — ใช้รหัสอื่น",
  STATE_CONFLICT: "ข้อมูลผู้ให้บริการถูกแก้ไปแล้ว — โหลดหน้าใหม่แล้วลองอีกครั้ง",
  BUSY: "มีการแก้ไขผู้ให้บริการพร้อมกันหลายรายการ — ลองอีกครั้งในอีกสักครู่",
};
export const supplierFail = (code: SupplierErrorCode, message?: string): SupplierFail => ({ ok: false, code, message: message ?? SUPPLIER_MESSAGES[code] });

// ═══════════════ zod (strict) ═══════════════
const ID = z.string().min(1).max(100);
const optStr = (max: number) => z.string().trim().max(max).nullable().optional();
/** ช่องติดต่อ (ข้อมูลบุคคลเมื่อ TH_PERSON) — ช่องว่างหลังตัด = ไม่มี · ไม่ลง audit/Party */
export const SUPPLIER_CONTACT = z
  .strictObject({
    email: z.union([z.literal(""), z.string().trim().max(SUPPLIER_LIMITS.emailMax).regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/)]).nullable().optional(),
    phone: optStr(SUPPLIER_LIMITS.phoneMax),
    lineId: optStr(SUPPLIER_LIMITS.lineIdMax),
    person: optStr(SUPPLIER_LIMITS.personMax),
  })
  .transform((c): SupplierContact | null => {
    const out: SupplierContact = {};
    for (const k of ["email", "phone", "lineId", "person"] as const) {
      const v = c[k];
      if (typeof v === "string" && v.trim() !== "") out[k] = v.trim();
    }
    return Object.keys(out).length ? out : null;
  });
export type SupplierContact = { email?: string; phone?: string; lineId?: string; person?: string };

export const SUPPLIER_PAYMENT_TERMS = z.strictObject({
  timing: z.enum(SUPPLIER_PAYMENT_TIMINGS),
  days: z.number().int().min(0).max(SUPPLIER_LIMITS.termsDaysMax),
  depositBp: z.number().int().min(0).max(SUPPLIER_LIMITS.depositBpMax).nullable().optional(),
  note: optStr(SUPPLIER_LIMITS.termsNoteMax),
});
export type SupplierPaymentTerms = { timing: SupplierPaymentTiming; days: number; depositBp?: number; note?: string };
/** รูปเก็บ: ไม่มีคีย์ว่าง/null (เทียบ "ค่าเดิม" ได้ตรง) */
export function cleanPaymentTerms(t: z.output<typeof SUPPLIER_PAYMENT_TERMS>): SupplierPaymentTerms {
  const out: SupplierPaymentTerms = { timing: t.timing, days: t.days };
  if (t.depositBp !== null && t.depositBp !== undefined) out.depositBp = t.depositBp;
  if (typeof t.note === "string" && t.note.trim() !== "") out.note = t.note.trim();
  return out;
}

const NAME = z.string().trim().min(1).max(SUPPLIER_LIMITS.nameMax);
const CODE = z.string().regex(SUPPLIER_CODE_RE); // ตัวพิมพ์ใหญ่เท่านั้น (ไม่แปลงให้ · ใบ §2.1)
const FIELDS = {
  name: NAME,
  code: CODE.nullable().optional(),
  payeeType: z.enum(SUPPLIER_PAYEE_TYPES),
  contact: SUPPLIER_CONTACT.nullable().optional(),
  defaultChannel: z.enum(SUPPLIER_CHANNELS).nullable().optional(),
  paymentTerms: SUPPLIER_PAYMENT_TERMS.nullable().optional(),
  vatRegistered: z.boolean().nullable().optional(),
  sellerRole: z.enum(SUPPLIER_SELLER_ROLES).optional(),
  note: optStr(SUPPLIER_LIMITS.noteMax),
};
export const CREATE_SUPPLIER = z.strictObject({ unitId: ID, ...FIELDS });
export const UPDATE_SUPPLIER = z.strictObject({
  unitId: ID,
  supplierId: ID,
  expectedUpdatedAt: z.string().min(1).max(40),
  name: NAME.optional(),
  code: FIELDS.code,
  payeeType: FIELDS.payeeType.optional(),
  contact: FIELDS.contact,
  defaultChannel: FIELDS.defaultChannel,
  paymentTerms: FIELDS.paymentTerms,
  vatRegistered: FIELDS.vatRegistered,
  sellerRole: FIELDS.sellerRole,
  note: FIELDS.note,
});
export const SUPPLIER_REF = z.strictObject({ unitId: ID, supplierId: ID });
export const LIST_SUPPLIERS = z.strictObject({ unitId: ID, q: z.string().trim().max(SUPPLIER_LIMITS.qMax).optional(), status: z.enum(SUPPLIER_STATUSES).optional() });

/** เวลาแก้ล่าสุดตรงกันไหม (ISO จาก getSupplier · เทียบระดับมิลลิวินาที) */
export function sameInstant(iso: string, d: Date): boolean {
  const t = Date.parse(iso);
  return Number.isFinite(t) && t === d.getTime();
}

// ═══════════════ VM ที่จอ b1 ใช้ (ไม่มีตัวเลขต้นทุน) ═══════════════
export type SupplierListItem = {
  id: string;
  name: string;
  code: string | null;
  status: SupplierStatus;
  payeeType: SupplierPayeeType;
  sellerRole: SupplierSellerRole;
  defaultChannel: string | null;
  vatRegistered: boolean | null;
  /** มีช่องติดต่อไหม (ผู้มีแค่ view เห็นแค่ธงนี้) */
  hasContact: boolean;
  productCount: number;
  updatedAt: string;
};
/**
 * r1 (มติผู้คุม · ผู้ตรวจโค้ดอิสระ MAJOR): ช่องติดต่อ (ข้อมูลบุคคล) · เงื่อนไขจ่าย · หมายเหตุ = เฉพาะผู้มี trips.supplier.edit
 * ผู้มีแค่ view ⇒ ไม่มีสามคีย์นี้ในผล (ไม่ใช่ null)
 */
export type SupplierDTO = SupplierListItem & {
  contact?: SupplierContact | null;
  paymentTerms?: SupplierPaymentTerms | null;
  note?: string | null;
  createdAt: string;
};
/** ค่าเงื่อนไขจ่ายที่ลง audit: ไม่มี note (ข้อความอิสระ) */
export const termsForAudit = (t: SupplierPaymentTerms | null): Omit<SupplierPaymentTerms, "note"> | null => {
  if (!t) return null;
  const { note: _n, ...rest } = t;
  void _n;
  return rest;
};
