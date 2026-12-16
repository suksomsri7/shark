// doc-side.ts — สิทธิ์ของเอกสารแยกตาม "ฝั่ง" (audit 1214 รอบ 2 · A) — pure: ไม่มี prisma/server import (ใช้ได้ทั้ง client และ server)
//
// เดิม: คีย์ `account.doc.view|create|issue|approve` ตัวเดียวครอบทั้งฝั่งรายรับและรายจ่าย ⇒ บทบาท "พนักงานขาย"
//   (รายรับ ดู+สร้าง) เห็นค่าใช้จ่าย ใบสั่งซื้อ และเจ้าหนี้ทั้งหมด · สร้าง/ออกเอกสารฝั่งจ่ายได้ด้วย
// ตอนนี้: ฝั่งรายจ่าย (ทุกชนิดใน EXPENSE_LIST_TYPES = ทะเบียน route ฝั่งจ่ายตัวเดียว) ใช้ `account.expense.*`
//   ฝั่งรายรับคงใช้ `account.doc.*` เดิม · ผู้ถือ doc.<x> อยู่เดิมได้ expense.<x> จาก migration 20270117100000
//   (ไม่มีใครเสียสิทธิ์ตอน deploy — เจ้าของต้องเอาติ๊กออกเองจึงจะเปลี่ยน)
// ไม่แยก: รับ/จ่ายเงิน (payment.record) · ยกเลิก (doc.void · payment.void) — ช่องในตารางสิทธิ์ยังใช้ร่วม (ดู permissions-matrix.ts)
import type { AccountDocType } from "@prisma/client";
import { EXP_ROUTE } from "./doc-routes";

export const EXPENSE_VIEW = "account.expense.view";
export const EXPENSE_CREATE = "account.expense.create";
export const EXPENSE_ISSUE = "account.expense.issue";
export const EXPENSE_APPROVE = "account.expense.approve";

/** คีย์ฝั่งรายรับ → คีย์คู่ฝั่งรายจ่าย */
export const EXPENSE_SIDE_KEY: Readonly<Record<string, string>> = {
  "account.doc.view": EXPENSE_VIEW,
  "account.doc.create": EXPENSE_CREATE,
  "account.doc.issue": EXPENSE_ISSUE,
  "account.doc.approve": EXPENSE_APPROVE,
};

/** ชนิดเอกสารนี้อยู่ฝั่งรายจ่ายไหม (ทะเบียนเดียวกับ route ฝั่งจ่าย) */
export function isExpenseDocType(docType: string | null | undefined): boolean {
  return !!docType && !!EXP_ROUTE[docType as AccountDocType];
}

/**
 * audit 1214 RV2 (SF1) — ฝั่งของ "เอกสารใบหนึ่ง" (รู้ทิศ): 50 ทวิ (WHT_CERT) มีสองทิศ —
 *   IN = เราหักภาษีผู้ขายแล้วออกหนังสือรับรองให้ผู้ขาย (เกิดจากการจ่ายเงินฝั่งรายจ่าย · ชื่อ/เลขภาษี/ฐานของผู้ขาย) ⇒ ฝั่งรายจ่าย
 *   OUT = ลูกค้าหักเราแล้วให้หนังสือรับรองมา ⇒ ฝั่งรายรับ
 *   ชนิดอื่นตัดสินตามชนิด (isExpenseDocType) เท่าเดิม
 */
export function isExpenseSideDoc(docType: string | null | undefined, direction: string | null | undefined): boolean {
  if (docType === "WHT_CERT") return direction === "IN";
  return isExpenseDocType(docType);
}

/** docSideAction ที่รู้ทิศของเอกสาร (ใช้กับเอกสารใบเดียวที่อ่านแถวมาแล้ว) */
export function docSideActionOf(action: string, doc: { docType: string | null | undefined; direction?: string | null }): string {
  if (!isExpenseSideDoc(doc.docType, doc.direction ?? null)) return action;
  return EXPENSE_SIDE_KEY[action] ?? action;
}

/** ชนิดเอกสารฝั่งรายจ่ายทั้งหมด */
export const EXPENSE_DOC_TYPES: readonly AccountDocType[] = Object.keys(EXP_ROUTE) as AccountDocType[];

/**
 * action ที่ต้องถามจริงสำหรับเอกสารชนิดนี้ — ส่ง `account.doc.<x>` (คำถามฝั่งรายรับ) + ชนิดเอกสาร
 * ฝั่งรายจ่าย ⇒ `account.expense.<x>` · ฝั่งรายรับ/action อื่น ⇒ action เดิม
 */
export function docSideAction(action: string, docType: string | null | undefined): string {
  if (!isExpenseDocType(docType)) return action;
  return EXPENSE_SIDE_KEY[action] ?? action;
}

/**
 * ชนิดเอกสารที่ผู้ดูอ่านได้ (ใช้กรองรายการ/ค้นหาที่ไม่ได้ระบุชนิด)
 * `null` = ได้ทุกชนิด (ไม่ต้องกรอง) · [] = ไม่ได้สักชนิด
 */
export function viewableDocTypes(
  can: (action: string) => boolean,
  allTypes: readonly AccountDocType[],
): AccountDocType[] | null {
  const rev = can("account.doc.view");
  const exp = can(EXPENSE_VIEW);
  if (rev && exp) return null;
  // audit 1214 RV2 (SF1) ▸ 50 ทวิ มีทั้งสองทิศ (IN = ฝั่งจ่าย · OUT = ฝั่งรับ) — กรองด้วยชนิดอย่างเดียวแยกทิศไม่ได้ ⇒
  //   ผู้ที่ดูได้ฝั่งเดียวไม่เห็น 50 ทวิในรายการรวม (เปิดรายใบได้ตามทิศ · หน้า 50 ทวิ/ภ.ง.ด. ใช้ wht.manage/tax.view ของตัวเอง) ◂
  return allTypes.filter((t) => (t === "WHT_CERT" ? false : isExpenseDocType(t) ? exp : rev));
}
