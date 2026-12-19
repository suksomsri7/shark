// doc-routes.ts — ทะเบียน route ของเอกสารบัญชี (pure: ไม่มี prisma/server import · ใช้ได้ทั้ง client และ server)
// UR8 (audit 1214): ย้ายมาจาก expense.ts (ซึ่งแตะ prisma) เพื่อให้ตัวสร้างลิงก์เอกสารกลาง (doc-links.ts) ใช้จากหน้า client ได้
//   expense.ts ยัง re-export ชื่อเดิมทั้งหมด — ผู้ใช้เดิมไม่ต้องแก้
import type { AccountDocType } from "@prisma/client";

// ─────────────────── ทะเบียน route ฝั่งจ่าย (แหล่งเดียว · WO 1.2) ───────────────────
export type ExpenseListTypeDef = {
  docType: AccountDocType;
  /** path ใต้ `/app/sys/<systemId>/account/` (ไม่มี / นำหน้า) */
  route: string;
  label: string;
  prefix: string;
};

export const EXPENSE_LIST_TYPES: readonly ExpenseListTypeDef[] = [
  { docType: "PURCHASE_ORDER", route: "po", label: "ใบสั่งซื้อ (PO)", prefix: "PO" },
  { docType: "ASSET_PURCHASE_ORDER", route: "asset-po", label: "ใบสั่งซื้อสินทรัพย์", prefix: "APO" },
  { docType: "DEPOSIT_PAYMENT", route: "deposit-payment", label: "ใบจ่ายเงินมัดจำ", prefix: "DP" },
  { docType: "PURCHASE", route: "purchase", label: "บันทึกซื้อสินค้า", prefix: "PC" },
  { docType: "EXPENSE", route: "expense", label: "บันทึกค่าใช้จ่าย", prefix: "EX" },
  { docType: "ASSET_PURCHASE", route: "asset-buy", label: "ซื้อสินทรัพย์", prefix: "AP" },
  { docType: "PURCHASE_TAX_INVOICE", route: "purchase-tax-invoice", label: "ใบกำกับภาษีซื้อ", prefix: "PTX" },
  { docType: "CREDIT_NOTE_RECEIVED", route: "credit-note-received", label: "รับใบลดหนี้", prefix: "CNR" },
  { docType: "DEBIT_NOTE_RECEIVED", route: "debit-note-received", label: "รับใบเพิ่มหนี้", prefix: "DNR" },
  // WO 1.7 — ใบรวมจ่าย (ฟอร์มพิเศษ §5.2 K: เลือกผู้ขาย → ติ๊กบิลค้างจ่าย → จ่ายครั้งเดียวกระจายให้ใบลูก)
  { docType: "COMBINED_PAYMENT", route: "combined-payment", label: "ใบรวมจ่าย", prefix: "CP" },
  // ACC T6.11 — ใบรับสินค้า (สร้างจากใบสั่งซื้อที่อนุมัติแล้วเท่านั้น)
  { docType: "GOODS_RECEIPT", route: "goods-receipt", label: "ใบรับสินค้า", prefix: "GR" },
];

/** docType → route (ตัวเดียวกับ EXPENSE_LIST_TYPES · ห้ามพิมพ์แมปซ้ำที่อื่น) */
export const EXP_ROUTE: Partial<Record<AccountDocType, string>> = Object.fromEntries(
  EXPENSE_LIST_TYPES.map((t) => [t.docType, t.route]),
) as Partial<Record<AccountDocType, string>>;
