// ─────────────────────────────────────────────────────────────
// supplier — facade ของโมดูลผู้ให้บริการภายนอก (ร้านขายสินค้าของผู้อื่น) · RUN TRIPS S1.1
// รอบ a1: ทะเบียนผู้ให้บริการ (ไม่มีคำสั่งลบ) · รอบ a2: ต้นทุน (supplier/costs.ts) · S1.2 คำขอจอง · S1.3 เจ้าหนี้
// 🔴 ไม่ส่งออกแบบดาว (export-star) — ส่งออกทีละชื่อ · ห้าม import โมดูล trips (CC :106 — trips ผูกสินค้ากับผู้ให้บริการเองโดยอ่านตาราง TripSupplier ตรง)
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

// TRIPS S1.1a2 ▸ ต้นทุนของสินค้าผู้ให้บริการ (ใบ ledger/trips-briefs/S1.1-current.md §2 §3) ◂
export { getSupplierCosts, setSupplierCosts } from "./costs";
export {
  resolveSupplierCost,
  supplierRetailBaseOf,
  supplierCostAccessOf,
  SUPPLIER_COST_MODES,
  SUPPLIER_COST_LIMITS,
  SUPPLIER_RETAIL_BASE_STEPS,
  SUPPLIER_COST_ERROR_CODES,
  SUPPLIER_COST_MESSAGES,
} from "./costs-core";
export type {
  SupplierCostMode,
  SupplierCostRowDTO,
  SupplierCostQuery,
  SupplierCostResolved,
  SupplierCostSnapshot,
  SupplierCostErrorCode,
  SupplierCostFail,
  SupplierCostExample,
  SupplierCostsView,
} from "./costs-core";
// ◂ TRIPS S1.1a2

// TRIPS S1.2a1 ▸ คำขอจองไปผู้ให้บริการ + ทุนของการจอง (ใบ ledger/trips-briefs/S1.2-current.md §2) ◂
// 🔴 ภายในเท่านั้น (ไม่มีด่านสิทธิ์): ผู้ประกอบใน trips / งานเบื้องหลัง / หน้า /sp เรียก — ห้ามอ้างจาก src/app · src/components · src/lib/actions
export { requestTokenOf, insertRequestInTx, casRequestInTx, closeRequestsInTx, reopenRequestInTx, markRequestViewed, recordRequestSendResult, rotateRequestToken } from "./requests";
export type { SupplierRequestDb, SupplierRequestRef, InsertSupplierRequestInput, CasSupplierRequestInput, CasSupplierRequestResult, ClosedSupplierRequest } from "./requests";
export { supplierCostRowsForSale } from "./costs";
export { supplierBookingCostsOf } from "./costs-core";
export type { SupplierSaleCosts, SupplierCostLineIn, SupplierBookingCosts } from "./costs-core";
export {
  SUPPLIER_REQUEST_STATUSES,
  SUPPLIER_REQUEST_TRANSITIONS,
  SUPPLIER_REQUEST_LIMITS,
  SUPPLIER_REQUEST_ERROR_CODES,
  SUPPLIER_DECLINE_REASONS,
  SupplierRequestError,
  canTransitionRequest,
  supplierRequestSnapshotOf,
} from "./requests-core";
export type {
  SupplierRequestStatus,
  SupplierRequestActor,
  SupplierRequestErrorCode,
  SupplierDeclineReason,
  SupplierRequestResponse,
  SupplierRequestText,
  SupplierRequestSnapshot,
} from "./requests-core";
// ◂ TRIPS S1.2a1
