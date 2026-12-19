// ─────────────────────────────────────────────────────────────
// supplier — facade ของโมดูลผู้ให้บริการภายนอก (ร้านขายสินค้าของผู้อื่น) · RUN TRIPS S1.1
// รอบ a1: ทะเบียนผู้ให้บริการ (ไม่มีคำสั่งลบ) · รอบ a2: ต้นทุน (supplier/costs.ts) · S1.2 คำขอจอง · S1.3 เจ้าหนี้
// 🔴 ไม่มี `export *` · ห้าม import โมดูล trips (CC :106 — trips ผูกสินค้ากับผู้ให้บริการเองโดยอ่านตาราง TripSupplier ตรง)
// ─────────────────────────────────────────────────────────────

// TRIPS S1.1a1 ▸ ทะเบียนผู้ให้บริการ (ใบ ledger/trips-briefs/S1.1-current.md §2) ◂
export { listSuppliers, getSupplier, createSupplier, updateSupplier, archiveSupplier, restoreSupplier } from "./suppliers";
export {
  SUPPLIER_PAYEE_TYPES,
  SUPPLIER_STATUSES,
  SUPPLIER_CHANNELS,
  SUPPLIER_PAYMENT_TIMINGS,
  SUPPLIER_SELLER_ROLES,
  DEFAULT_SELLER_ROLE,
  SUPPLIER_LIMITS,
  SUPPLIER_CODE_RE,
  SUPPLIER_ERROR_CODES,
  SUPPLIER_MESSAGES,
} from "./suppliers-core";
export type {
  SupplierPayeeType,
  SupplierStatus,
  SupplierChannel,
  SupplierPaymentTiming,
  SupplierSellerRole,
  SupplierContact,
  SupplierPaymentTerms,
  SupplierErrorCode,
  SupplierFail,
  SupplierListItem,
  SupplierDTO,
} from "./suppliers-core";
// ◂ TRIPS S1.1a1
