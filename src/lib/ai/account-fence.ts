// account-fence.ts — รั้วความปลอดภัยของเลขาบัญชี (ACC T7.6 · ledger/wo-notes/T7.6.md)
//
// ไฟล์นี้ตัดสิน "ข้อเสนอนี้ต้องยืนยันแบบไหน · เกินวงเงินไหม · ต้องเตือนอะไรล่วงหน้า" — ไม่เคยลงมือเอง
//   ผู้เรียก: `account-ops.runAccountTool` (ตอนเสนอ) · `account-ops.dispatchAccountKind` + `proposals.executeProposal` (ตอนยืนยัน)
// 🔴 ห้าม import `./account-ops` หรือ `./proposals` (วงโหลด) — อ่านทะเบียน op ตรงจาก registry
// 🔴 ไม่ใช่ด่านกฎหมาย: วงเงิน = การควบคุมภายในของร้าน · คำเตือนกฎหมายยังเป็นแบบ "เตือน + คนกดรับทราบ" ตาม T0.4

import { postingAmountOf } from "./account-amounts"; // H2-R2 (S1–S2) ◂
export { POSTING_AMOUNT, postingAmountOf, type PostingAmount } from "./account-amounts";
import { FENCE_CONFIRM_KINDS, type ConfirmKind } from "./kind-tables";
import { ownAiEnabled } from "@/lib/core/own-ai"; // H2-R1 ▸ ข้อความตามสวิตช์ AI ของเราเอง ◂
import { tenantDb } from "@/lib/core/db";
import { evaluate, permissionValue, type MembershipCtx } from "@/lib/core/rbac";
import type { ApiOp } from "@/lib/modules/account/api/op";
import { ACCOUNT_OPS } from "@/lib/modules/account/api/registry";
import { ACCOUNT_DENY_TH, membershipCanAccount, membershipFromScopes, type ApiActor } from "@/lib/modules/account/api/actor";
import { runOpAsActor } from "@/lib/modules/account/api/run";
import { APPROVE_CAP_KEY, allRoles } from "@/lib/modules/account/permissions-matrix";

// ─────────────────────────────────────────────────────────────────────────────
// 1. งานที่กลับไม่ได้ (ยืนยันสองชั้น + สรุปไทยว่าเกิดอะไร / อะไรย้อนไม่ได้)
// ─────────────────────────────────────────────────────────────────────────────

export type IrreversibleCategory = "NUMBERED" | "FILING" | "PERIOD" | "VOID" | "ETAX" | "SHOP_SETTINGS" | "FILED_MONTH" | "SEND";

/** ทุกหมวดต้องมีประเภทของการยืนยัน (ขาดแถว = typecheck แดง) */
FENCE_CONFIRM_KINDS satisfies Record<IrreversibleCategory, ConfirmKind>;

export const IRREVERSIBLE_TEXT: Record<IrreversibleCategory, { titleTh: string; cannotUndoTh: string }> = {
  NUMBERED: { titleTh: "ออกเลขที่เอกสาร", cannotUndoTh: "เลขที่ที่ออกแล้วใช้ซ้ำหรือคืนไม่ได้ — แก้ได้ด้วยการยกเลิกแล้วออกใบใหม่เท่านั้น (เลขเดิมยังอยู่ในรายงาน)" },
  FILING: { titleTh: "ทำเครื่องหมายยื่นแบบภาษี", cannotUndoTh: "ระบบไม่ได้ยื่นแบบกับกรมสรรพากรให้ — เป็นการบันทึกว่าร้านยื่นแล้ว · ยกเลิกเครื่องหมายภายหลังได้แต่ประวัติยังอยู่" },
  PERIOD: { titleTh: "ปิด/เปิดงวดบัญชี", cannotUndoTh: "การปิดหรือเปิดงวดถูกบันทึกในประวัติถาวร · ปิดแล้วลงรายการย้อนเข้างวดนั้นไม่ได้จนกว่าจะเปิดใหม่พร้อมเหตุผล" },
  VOID: { titleTh: "ยกเลิก/ตัดจำหน่าย/กลับรายการ", cannotUndoTh: "การยกเลิกลงเป็นรายการกลับในสมุดรายวัน — ย้อนกลับเป็นสถานะเดิมไม่ได้ ต้องทำรายการใหม่" },
  ETAX: { titleTh: "ส่ง e-Tax Invoice by Email", cannotUndoTh: "อีเมลที่ส่งออกไปแล้วเรียกคืนไม่ได้" },
  SHOP_SETTINGS: { titleTh: "เปลี่ยนค่าตั้งระดับร้าน", cannotUndoTh: "มีผลกับเอกสารและรายการใหม่ทุกใบของสมุดนี้ทันที · ตั้งกลับได้แต่รายการที่เกิดระหว่างนั้นไม่เปลี่ยนตาม" },
  SEND: { titleTh: "ส่งข้อความถึงลูกค้า", cannotUndoTh: "อีเมล/ข้อความ LINE ที่ส่งออกไปแล้วเรียกคืนไม่ได้" }, // ACC T6.1 (เลน 2) ◂
  FILED_MONTH: { titleTh: "ลงรายการในเดือนที่ยื่นแบบแล้ว", cannotUndoTh: "ตัวเลขของเดือนที่ยื่นแล้วจะต่างจากแบบที่ยื่น — อาจต้องยื่นแบบเพิ่มเติม (ให้นักบัญชีของร้านตัดสิน)" },
};

/** op id → หมวดงานที่กลับไม่ได้ (op ชนิด danger ทุกตัวเป็น VOID อัตโนมัติ) */
const IRREVERSIBLE_OPS: Record<string, IrreversibleCategory> = {
  "documents.issue": "NUMBERED",
  "documents.approve": "NUMBERED",
  "documents.convert": "NUMBERED",
  "documents.replace-tax-invoice": "NUMBERED",
  "wht.issue-cert": "NUMBERED",
  "wht.replace-cert": "NUMBERED",
  "settings.documents.next-no": "NUMBERED",
  "periods.vat-filed": "FILING",
  "periods.vat-additional": "FILING",
  "wht.mark-filed": "FILING",
  "wht.additional-filing": "FILING",
  "periods.close": "PERIOD",
  "bad-debt.write-off": "VOID",
  "etax.send": "ETAX",
  "settings.update": "SHOP_SETTINGS",
  "settings.documents.update": "SHOP_SETTINGS",
  "settings.policy.update": "SHOP_SETTINGS",
  "settings.tax.update": "SHOP_SETTINGS",
  "settings.vat-rounding.update": "SHOP_SETTINGS", // TAXOPT2 ◂
  "settings.compliance.update": "SHOP_SETTINGS",
  "settings.statement-meeting": "SHOP_SETTINGS",
  "settings.assistant-limits.update": "SHOP_SETTINGS",
  "etax.settings.update": "SHOP_SETTINGS",
  "branches.update": "SHOP_SETTINGS",
  "links.connect": "SHOP_SETTINGS",
  "links.update": "SHOP_SETTINGS",
  "mappings.set": "SHOP_SETTINGS",
  "doc-type-accounts.set": "SHOP_SETTINGS",
  "chart.set-tax-add-back": "SHOP_SETTINGS",
  // ACC T6.5 T6.6 T6.7 T6.11 (เลน 2) ▸ ออกเลขใบรับสินค้า · อนุมัติขั้นสุดท้ายของใบสั่งซื้อ = อนุมัติ PO (ออกเลข) · ยกเลิกใบรับสินค้า · ค่าตั้งระดับร้าน ◂
  "goods-receipts.issue": "NUMBERED",
  "documents.approval.decide": "NUMBERED",
  "goods-receipts.void": "VOID",
  "fx.settings.update": "SHOP_SETTINGS",
  "print.templates.update": "SHOP_SETTINGS",
  "print.images.update": "SHOP_SETTINGS",
  "approval.settings.update": "SHOP_SETTINGS",
  "dimensions.update": "SHOP_SETTINGS",
  "goods-receipts.settings.update": "SHOP_SETTINGS",
  // ACC T6.1 T6.3 T6.4 T6.9 (เลน 2 · T6b) ▸ ส่งถึงลูกค้า · ค่าตั้งระดับร้าน · ลงนามปิดงวด · ยกเลิกการนำเข้า ◂
  "documents.send": "SEND",
  "documents.remind": "SEND", // audit 1214 S2-A (R2 กลาง 3) ▸ ทวงถาม = ส่งอีเมลถึงลูกค้า ◂
  "reminders.settings.update": "SHOP_SETTINGS",
  "reconcile.statement-mapping.update": "SHOP_SETTINGS",
  "marketplace.mapping.update": "SHOP_SETTINGS",
  "postings.acknowledge": "PERIOD", // AI-COVERAGE ▸ รับทราบรายการที่ลงไม่ได้ = เลิกกันปิดงวด (ยืนยันสองชั้น) ◂
  "periods.signoff": "PERIOD",
  "periods.signoff-revoke": "PERIOD",
  "marketplace.void": "VOID",
  // ACC T6.13 · T6.10 ▸ จับคู่ผังงบ DBD · แม่แบบไฟล์รายการโอน = ค่าตั้งระดับร้าน · ยกเลิกไฟล์รายการโอน = ยกเลิก (ไม่มีงานลงเงิน — ไฟล์ไม่บันทึกการจ่าย) ◂
  "reports.dbd-mapping.update": "SHOP_SETTINGS",
  "payment-files.templates.update": "SHOP_SETTINGS",
  "payment-files.void": "VOID",
};

export function irreversibleCategoryOf(op: Pick<ApiOp, "id" | "kind">): IrreversibleCategory | null {
  if (op.kind === "danger") return IRREVERSIBLE_OPS[op.id] ?? "VOID";
  return IRREVERSIBLE_OPS[op.id] ?? null;
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. งานที่มียอดเงิน (วงเงินของเลขาต่อบทบาทบัญชี)
// ─────────────────────────────────────────────────────────────────────────────

/** op ที่ "ลงเงิน" — วงเงินของเลขาใช้กับชุดนี้เท่านั้น (ร่างเอกสาร/ตั้งค่า/ป้าย ไม่ใช่การลงเงิน) */
export const POSTING_OPS: ReadonlySet<string> = new Set([
  "documents.issue", "documents.approve", "documents.convert", "documents.release-vat", "documents.receive",
  "documents.set-deposits", "documents.refund-deposit", "documents.forfeit-deposit",
  "payments.record", "payments.record-group", "payment-requests.confirm",
  "finance.transfer", "petty-cash.top-up", "petty-cash.reimburse", "finance-accounts.add-opening",
  "cheques.create", "cheques.deposit", "cheques.clear",
  "wht.issue-cert", "journal.create", "reconcile.create-entry",
  "assets.register", "assets.depreciation-run", "products.add-opening-lot", "stock-documents.approve",
  "deferrals.create", "deferrals.recognize", "inbox.create-expense", "import.run",
  "bad-debt.write-off", "bad-debt.allowance", "bad-debt.recover", "pos.shift-variances.post",
  "fx.revaluation", "goods-receipts.issue", // ACC T6.5 T6.11 (เลน 2) ▸ JV ปรับค่าสิ้นงวด · ใบรับสินค้าลง Dr สินค้า / Cr 2150 ◂
  "reconcile.accept-proposal", "marketplace.post", // ACC T6.3 T6.9 (เลน 2) ▸ รับชำระ/ค่าธรรมเนียม/โอนจากแถว statement · ลงบัญชีไฟล์แพลตฟอร์ม ◂
  // H2-R3 (ส1) ▸ เปิดตัวลงมือของงานเขียนทุกตัวแล้วพบว่าลงสมุด/กลับรายการ/ออกใบที่ลงบัญชี/เปลี่ยนมูลค่าสต็อก ◂
  "stock-documents.create", "finance-accounts.create", "assets.dispose", "documents.approval.decide",
  "documents.void", "documents.replace-tax-invoice", "documents.input-vat-not-claimable", "payments.void", "payments.void-group",
  "cheques.bounce", "cheques.void", "journal.reverse", "deferrals.cancel", "goods-receipts.void", "marketplace.void", "bad-debt.recovery-void",
  "reconcile.auto-match", "reconcile.smart-match", "postings.retry", "products.update",
  "recurring.run", "recurring.create", "recurring.update", "recurring.set-active",
]);

/**
 * H2-R3 (ส1) ▸ งานเขียนของบัญชีที่ **ไม่ลงเงิน** (ไม่มีใบสำคัญ ไม่ขยับช่องทางเงิน ไม่เปลี่ยนมูลค่าสต็อก) พร้อมเหตุผล — ตรวจจากตัวลงมือจริงทุกตัว
 *   งานเขียนที่เปิดเป็นเครื่องมือต้องอยู่ใน `POSTING_OPS` หรือที่นี่ อย่างใดอย่างหนึ่ง (ข้อสอบ HIDEWEB-13.1) · ไม่แน่ใจ = `POSTING_OPS` ◂
 */
export const NON_POSTING_OPS: Readonly<Record<string, string>> = {
  "contacts.create": "ข้อมูลผู้ติดต่อเท่านั้น ไม่มีรายการบัญชี",
  "contacts.update": "ข้อมูลผู้ติดต่อเท่านั้น ไม่มีรายการบัญชี",
  "contacts.archive": "ข้อมูลผู้ติดต่อเท่านั้น ไม่มีรายการบัญชี",
  "contacts.restore": "ข้อมูลผู้ติดต่อเท่านั้น ไม่มีรายการบัญชี",
  "contacts.dismiss-merge": "ข้อมูลผู้ติดต่อเท่านั้น ไม่มีรายการบัญชี",
  "contacts.link": "ข้อมูลผู้ติดต่อเท่านั้น ไม่มีรายการบัญชี",
  "contacts.reminder-opt-out": "ข้อมูลผู้ติดต่อเท่านั้น ไม่มีรายการบัญชี",
  "contacts.payee-bank": "ข้อมูลผู้ติดต่อเท่านั้น ไม่มีรายการบัญชี",
  "contacts.merge": "ย้ายการอ้างอิงผู้ติดต่อ ยอดในสมุดไม่เปลี่ยน",
  "documents.create": "สร้าง/แก้/ทิ้งร่าง — ลงบัญชีตอนออกเอกสาร (ใบวางบิล/ใบรวมจ่ายออกเลขทันทีแต่ไม่มีใบสำคัญ)",
  "documents.update": "สร้าง/แก้/ทิ้งร่าง — ลงบัญชีตอนออกเอกสาร (ใบวางบิล/ใบรวมจ่ายออกเลขทันทีแต่ไม่มีใบสำคัญ)",
  "documents.delete": "สร้าง/แก้/ทิ้งร่าง — ลงบัญชีตอนออกเอกสาร (ใบวางบิล/ใบรวมจ่ายออกเลขทันทีแต่ไม่มีใบสำคัญ)",
  "goods-receipts.create": "สร้าง/แก้/ทิ้งร่าง — ลงบัญชีตอนออกเอกสาร (ใบวางบิล/ใบรวมจ่ายออกเลขทันทีแต่ไม่มีใบสำคัญ)",
  "goods-receipts.to-purchase": "สร้าง/แก้/ทิ้งร่าง — ลงบัญชีตอนออกเอกสาร (ใบวางบิล/ใบรวมจ่ายออกเลขทันทีแต่ไม่มีใบสำคัญ)",
  "documents.currency": "สร้าง/แก้/ทิ้งร่าง — ลงบัญชีตอนออกเอกสาร (ใบวางบิล/ใบรวมจ่ายออกเลขทันทีแต่ไม่มีใบสำคัญ)",
  "documents.respond": "เปลี่ยนสถานะใบเสนอราคา/ใบสั่งซื้อ ซึ่งไม่มีใบสำคัญ",
  "documents.reject": "เปลี่ยนสถานะใบเสนอราคา/ใบสั่งซื้อ ซึ่งไม่มีใบสำคัญ",
  "documents.approval.submit": "เปลี่ยนสถานะใบเสนอราคา/ใบสั่งซื้อ ซึ่งไม่มีใบสำคัญ",
  "documents.set-tags": "ป้าย ไฟล์แนบ หรือข้อมูลประกอบของเอกสาร ไม่แตะยอด",
  "documents.add-attachment": "ป้าย ไฟล์แนบ หรือข้อมูลประกอบของเอกสาร ไม่แตะยอด",
  "documents.delete-attachment": "ป้าย ไฟล์แนบ หรือข้อมูลประกอบของเอกสาร ไม่แตะยอด",
  "documents.branch": "ป้าย ไฟล์แนบ หรือข้อมูลประกอบของเอกสาร ไม่แตะยอด",
  "documents.dimensions": "ป้าย ไฟล์แนบ หรือข้อมูลประกอบของเอกสาร ไม่แตะยอด",
  "documents.print-template": "ป้าย ไฟล์แนบ หรือข้อมูลประกอบของเอกสาร ไม่แตะยอด",
  "documents.discount-funder": "ป้าย ไฟล์แนบ หรือข้อมูลประกอบของเอกสาร ไม่แตะยอด",
  "documents.stamp-duty-ref": "ป้าย ไฟล์แนบ หรือข้อมูลประกอบของเอกสาร ไม่แตะยอด",
  "files.update": "ป้าย ไฟล์แนบ หรือข้อมูลประกอบของเอกสาร ไม่แตะยอด",
  "stock.waste-evidence": "ป้าย ไฟล์แนบ หรือข้อมูลประกอบของเอกสาร ไม่แตะยอด",
  "products.deposit-kind": "ป้าย ไฟล์แนบ หรือข้อมูลประกอบของเอกสาร ไม่แตะยอด",
  "documents.public-link": "ส่งเอกสาร/ลิงก์/อีเมล หรือพักการทวง ไม่มีรายการบัญชี",
  "documents.remind": "ส่งเอกสาร/ลิงก์/อีเมล หรือพักการทวง ไม่มีรายการบัญชี",
  "documents.send": "ส่งเอกสาร/ลิงก์/อีเมล หรือพักการทวง ไม่มีรายการบัญชี",
  "documents.collection-hold": "ส่งเอกสาร/ลิงก์/อีเมล หรือพักการทวง ไม่มีรายการบัญชี",
  "documents.collection-hold.clear": "ส่งเอกสาร/ลิงก์/อีเมล หรือพักการทวง ไม่มีรายการบัญชี",
  "reports.email": "ส่งเอกสาร/ลิงก์/อีเมล หรือพักการทวง ไม่มีรายการบัญชี",
  "etax.send": "ส่งเอกสาร/ลิงก์/อีเมล หรือพักการทวง ไม่มีรายการบัญชี",
  "etax.stamped": "ส่งเอกสาร/ลิงก์/อีเมล หรือพักการทวง ไม่มีรายการบัญชี",
  "payment-requests.create": "คำขอรับเงิน — เงินลงบัญชีตอนยืนยันรับ",
  "payment-requests.cancel": "คำขอรับเงิน — เงินลงบัญชีตอนยืนยันรับ",
  "recurring.delete": "ลบกฎ เอกสารที่ออกแล้วคงเดิม",
  "finance-accounts.update": "ข้อมูลช่องทางเงิน ยอดยกมาแก้ที่นี่ไม่ได้",
  "finance-accounts.archive": "ข้อมูลช่องทางเงิน ยอดยกมาแก้ที่นี่ไม่ได้",
  "wht.mark-filed": "เครื่องหมาย/ภาพนิ่งของแบบภาษี ไม่มีใบสำคัญ",
  "wht.unmark-filed": "เครื่องหมาย/ภาพนิ่งของแบบภาษี ไม่มีใบสำคัญ",
  "wht.additional-filing": "เครื่องหมาย/ภาพนิ่งของแบบภาษี ไม่มีใบสำคัญ",
  "wht.mark-received": "เครื่องหมาย/ภาพนิ่งของแบบภาษี ไม่มีใบสำคัญ",
  "wht.unmark-received": "เครื่องหมาย/ภาพนิ่งของแบบภาษี ไม่มีใบสำคัญ",
  "periods.vat-filed": "เครื่องหมาย/ภาพนิ่งของแบบภาษี ไม่มีใบสำคัญ",
  "periods.vat-additional": "เครื่องหมาย/ภาพนิ่งของแบบภาษี ไม่มีใบสำคัญ",
  "periods.vat-credit-carry": "เครื่องหมาย/ภาพนิ่งของแบบภาษี ไม่มีใบสำคัญ",
  "periods.vat-unfiled": "เครื่องหมาย/ภาพนิ่งของแบบภาษี ไม่มีใบสำคัญ",
  "wht.replace-cert": "ออก 50 ทวิ ใบใหม่แทนใบเดิม ยอดและใบสำคัญเดิม",
  "journal.approve": "ใบสำคัญลงไปแล้ว — เปลี่ยนแค่ผู้อนุมัติ/ธงตรวจ",
  "journal.flag": "ใบสำคัญลงไปแล้ว — เปลี่ยนแค่ผู้อนุมัติ/ธงตรวจ",
  "chart.create": "ผังบัญชี/การผูกบัญชี มีผลกับรายการใหม่ ไม่ย้ายยอดเดิม",
  "chart.update": "ผังบัญชี/การผูกบัญชี มีผลกับรายการใหม่ ไม่ย้ายยอดเดิม",
  "chart.set-active": "ผังบัญชี/การผูกบัญชี มีผลกับรายการใหม่ ไม่ย้ายยอดเดิม",
  "chart.set-tax-add-back": "ผังบัญชี/การผูกบัญชี มีผลกับรายการใหม่ ไม่ย้ายยอดเดิม",
  "mappings.set": "ผังบัญชี/การผูกบัญชี มีผลกับรายการใหม่ ไม่ย้ายยอดเดิม",
  "doc-type-accounts.set": "ผังบัญชี/การผูกบัญชี มีผลกับรายการใหม่ ไม่ย้ายยอดเดิม",
  "reports.dbd-mapping.update": "ผังบัญชี/การผูกบัญชี มีผลกับรายการใหม่ ไม่ย้ายยอดเดิม",
  "periods.close": "สถานะงวด/การรับทราบ/การลงนาม ไม่มีใบสำคัญ",
  "periods.reopen": "สถานะงวด/การรับทราบ/การลงนาม ไม่มีใบสำคัญ",
  "periods.signoff": "สถานะงวด/การรับทราบ/การลงนาม ไม่มีใบสำคัญ",
  "periods.signoff-revoke": "สถานะงวด/การรับทราบ/การลงนาม ไม่มีใบสำคัญ",
  "postings.acknowledge": "สถานะงวด/การรับทราบ/การลงนาม ไม่มีใบสำคัญ",
  "audit.dismiss": "สถานะงวด/การรับทราบ/การลงนาม ไม่มีใบสำคัญ",
  "audit.reopen": "สถานะงวด/การรับทราบ/การลงนาม ไม่มีใบสำคัญ",
  "review.add": "สถานะงวด/การรับทราบ/การลงนาม ไม่มีใบสำคัญ",
  "review.resolve": "สถานะงวด/การรับทราบ/การลงนาม ไม่มีใบสำคัญ",
  "settings.statement-meeting": "สถานะงวด/การรับทราบ/การลงนาม ไม่มีใบสำคัญ",
  "assets.set-tax-class": "ประเภททางภาษีของสินทรัพย์ ค่าเสื่อมลงตอนรันงวด",
  "products.create": "ข้อมูลสินค้า/สูตรชุด — สินค้าใหม่คงเหลือ 0",
  "products.archive": "ข้อมูลสินค้า/สูตรชุด — สินค้าใหม่คงเหลือ 0",
  "products.set-bundle": "ข้อมูลสินค้า/สูตรชุด — สินค้าใหม่คงเหลือ 0",
  "reconcile.import-statement": "นำเข้า/จับคู่กับรายการที่มีอยู่แล้ว ไม่สร้างรายการบัญชี",
  "reconcile.match": "นำเข้า/จับคู่กับรายการที่มีอยู่แล้ว ไม่สร้างรายการบัญชี",
  "reconcile.unmatch": "นำเข้า/จับคู่กับรายการที่มีอยู่แล้ว ไม่สร้างรายการบัญชี",
  "reconcile.skip": "นำเข้า/จับคู่กับรายการที่มีอยู่แล้ว ไม่สร้างรายการบัญชี",
  "reconcile.confirm": "นำเข้า/จับคู่กับรายการที่มีอยู่แล้ว ไม่สร้างรายการบัญชี",
  "reconcile.reopen": "นำเข้า/จับคู่กับรายการที่มีอยู่แล้ว ไม่สร้างรายการบัญชี",
  "reconcile.statement-mapping.update": "นำเข้า/จับคู่กับรายการที่มีอยู่แล้ว ไม่สร้างรายการบัญชี",
  "reconcile.aliases.add": "นำเข้า/จับคู่กับรายการที่มีอยู่แล้ว ไม่สร้างรายการบัญชี",
  "reconcile.aliases.remove": "นำเข้า/จับคู่กับรายการที่มีอยู่แล้ว ไม่สร้างรายการบัญชี",
  "marketplace.import": "นำเข้า/จับคู่กับรายการที่มีอยู่แล้ว ไม่สร้างรายการบัญชี",
  "marketplace.fee-invoice": "นำเข้า/จับคู่กับรายการที่มีอยู่แล้ว ไม่สร้างรายการบัญชี",
  "marketplace.mapping.update": "นำเข้า/จับคู่กับรายการที่มีอยู่แล้ว ไม่สร้างรายการบัญชี",
  "payment-files.prepare": "ไฟล์รายการโอนไม่บันทึกการจ่าย — ลงบัญชีตอนบันทึกจ่ายชำระ",
  "payment-files.mark-sent": "ไฟล์รายการโอนไม่บันทึกการจ่าย — ลงบัญชีตอนบันทึกจ่ายชำระ",
  "payment-files.void": "ไฟล์รายการโอนไม่บันทึกการจ่าย — ลงบัญชีตอนบันทึกจ่ายชำระ",
  "inbox.read": "อ่านรูปบิลเป็นข้อความ ยังไม่สร้างรายการ",
  "settings.assistant-limits.update": "ค่าตั้ง มีผลกับรายการหลังจากนี้ ไม่ลงบัญชีเอง",
  "settings.compliance.update": "ค่าตั้ง มีผลกับรายการหลังจากนี้ ไม่ลงบัญชีเอง",
  "settings.update": "ค่าตั้ง มีผลกับรายการหลังจากนี้ ไม่ลงบัญชีเอง",
  "settings.documents.update": "ค่าตั้ง มีผลกับรายการหลังจากนี้ ไม่ลงบัญชีเอง",
  "settings.documents.next-no": "ค่าตั้ง มีผลกับรายการหลังจากนี้ ไม่ลงบัญชีเอง",
  "settings.tags.create": "ค่าตั้ง มีผลกับรายการหลังจากนี้ ไม่ลงบัญชีเอง",
  "settings.policy.update": "ค่าตั้ง มีผลกับรายการหลังจากนี้ ไม่ลงบัญชีเอง",
  "settings.tax.update": "ค่าตั้ง มีผลกับรายการหลังจากนี้ ไม่ลงบัญชีเอง",
  "settings.vat-rounding.update": "ค่าตั้ง มีผลกับรายการหลังจากนี้ ไม่ลงบัญชีเอง",
  "links.connect": "ค่าตั้ง มีผลกับรายการหลังจากนี้ ไม่ลงบัญชีเอง",
  "links.update": "ค่าตั้ง มีผลกับรายการหลังจากนี้ ไม่ลงบัญชีเอง",
  "links.disconnect": "ค่าตั้ง มีผลกับรายการหลังจากนี้ ไม่ลงบัญชีเอง",
  "branches.update": "ค่าตั้ง มีผลกับรายการหลังจากนี้ ไม่ลงบัญชีเอง",
  "dimensions.update": "ค่าตั้ง มีผลกับรายการหลังจากนี้ ไม่ลงบัญชีเอง",
  "fx.settings.update": "ค่าตั้ง มีผลกับรายการหลังจากนี้ ไม่ลงบัญชีเอง",
  "print.templates.update": "ค่าตั้ง มีผลกับรายการหลังจากนี้ ไม่ลงบัญชีเอง",
  "print.images.update": "ค่าตั้ง มีผลกับรายการหลังจากนี้ ไม่ลงบัญชีเอง",
  "approval.settings.update": "ค่าตั้ง มีผลกับรายการหลังจากนี้ ไม่ลงบัญชีเอง",
  "goods-receipts.settings.update": "ค่าตั้ง มีผลกับรายการหลังจากนี้ ไม่ลงบัญชีเอง",
  "reminders.settings.update": "ค่าตั้ง มีผลกับรายการหลังจากนี้ ไม่ลงบัญชีเอง",
  "etax.settings.update": "ค่าตั้ง มีผลกับรายการหลังจากนี้ ไม่ลงบัญชีเอง",
};

const rec = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/** ยอดของบรรทัดเอกสาร (รวม VAT แบบแยกนอก) — เดียวกับคำสรุปของการ์ด */
export function estimateLinesTotal(input: unknown): number | null {
  const d = rec(input);
  const lines = Array.isArray(d.lines) ? d.lines : [];
  if (lines.length === 0) return null;
  const vatMode = typeof d.vatMode === "string" ? d.vatMode : "EXCLUDE";
  let total = 0;
  for (const raw of lines) {
    const l = rec(raw);
    if ("debitSatang" in l) continue; // บรรทัด JV — นับที่ debitSatang ข้างล่าง
    const gross = num(l.qty) * num(l.unitPriceSatang) - num(l.discountSatang);
    const rateBp = num(l.vatRateBp) > 0 ? num(l.vatRateBp) : 0;
    total += vatMode === "EXCLUDE" ? gross + (gross * rateBp) / 10000 : gross;
  }
  return Math.round(total - num(d.discountSatang));
}

/**
 * H2-R3 ▸ วิธีคิด VAT ที่ตัวลงมือใช้จริงของการสร้าง/แก้ร่างเอกสาร — สมุดไม่จด VAT ⇒ ไม่มี VAT เสมอ ไม่ว่าส่งอะไรมา (ยกเว้นใบกำกับภาษี) ·
 *   (`createDocument` `updateDocument` `createExpenseDoc` `updateExpenseDoc` · โหมด NONE ⇒ `computeTotals` ไม่ใช้อัตราต่อบรรทัดเลย) · null = op อื่น ◂
 */
export async function docVatModeOf(opId: string, input: unknown, params: Record<string, string>, tenantId: string, systemId: string): Promise<string | null> {
  const d = rec(input);
  const db = tenantDb({ tenantId, systemId });
  if (opId === "recurring.create" || opId === "recurring.update") {
    // เอกสารประจำ (H2-R3b): `computeDocTotals` → `vatModeOf(priceMode, vatRegistered)` — ไม่จด VAT หรือ NO_VAT = ไม่คิด VAT
    if (!d.template) return null;
    const st = await db.accountSettings.findFirst({ where: { systemId }, select: { vatRegistered: true } });
    return st?.vatRegistered === false || rec(d.template).priceMode === "NO_VAT" ? "NONE" : null;
  }
  if (opId !== "documents.create" && opId !== "documents.update") return null;
  const [st, cur] = await Promise.all([
    db.accountSettings.findFirst({ where: { systemId }, select: { vatRegistered: true } }),
    opId === "documents.update" && params.id ? db.accountDocument.findFirst({ where: { id: params.id }, select: { docType: true, vatMode: true } }) : null,
  ]);
  const type = cur?.docType ?? d.type;
  if (st?.vatRegistered === false && type !== "TAX_INVOICE") return "NONE";
  return typeof d.vatMode === "string" ? d.vatMode : (cur?.vatMode ?? "EXCLUDE");
}

/**
 * ยอดที่แสดงบนการ์ด (สตางค์) — 0 = ไม่มียอดที่อ่านได้
 *   op ลงเงิน = ตารางยอดของ account-amounts (ตัวเดียวกับรั้ว · อ่านไม่ได้ = 0 และการ์ดบอกว่าอ่านไม่ได้) ·
 *   op อื่น (ร่างเอกสาร ฯลฯ ไม่ลงเงิน) = บรรทัดเอกสาร → rows/items → amountSatang → ยอดของเอกสารที่อ้าง
 */
export async function fenceAmountOf(opId: string, input: unknown, params: Record<string, string>, tenantId: string, systemId: string): Promise<number> {
  if (POSTING_OPS.has(opId)) return (await postingAmountOf(opId, input, params, tenantId, systemId))?.satang ?? 0;
  const d = rec(input);
  const vatMode = Array.isArray(d.lines) ? await docVatModeOf(opId, d, params, tenantId, systemId) : null;
  const est = estimateLinesTotal(vatMode ? { ...d, vatMode } : d);
  if (est && est > 0) return est;
  let rows = 0;
  for (const k of ["rows", "items", "children", "allocations"]) {
    if (Array.isArray(d[k])) for (const r of d[k] as unknown[]) rows += num(rec(r).amountSatang) + num(rec(r).whtAmountSatang);
  }
  if (rows > 0) return rows;
  if (num(d.amountSatang) > 0) return num(d.amountSatang);
  const docId = params.id ?? (typeof d.documentId === "string" ? d.documentId : null);
  if (docId && opId.startsWith("documents.")) {
    const doc = await tenantDb({ tenantId, systemId }).accountDocument.findFirst({ where: { id: docId }, select: { grandTotal: true } });
    return doc?.grandTotal ?? 0;
  }
  return 0;
}

export type AssistantLimit = { roleKey: string; roleName: string; limitSatang: number | null; origin: "SHOP" | "APPROVE_CAP" | "NONE" };

/** ค่าตั้งวงเงินของร้าน `{ roleKey: satang|null }` (อ่านผิดรูป = ว่าง) */
export function parseAssistantLimits(v: unknown): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  for (const [k, x] of Object.entries(rec(v))) {
    if (x === null) out[k] = null;
    else if (typeof x === "number" && Number.isInteger(x) && x >= 0) out[k] = x;
  }
  return out;
}

/**
 * วงเงินของ "คนคนนี้" เมื่อเลขาเสนอรายการเงินแทน
 *   บทบาทบัญชี = OWNER/MANAGER ตามบทบาทร้าน · STAFF = `accountRoleMembers[membershipId]` (ไม่มี = "CUSTOM")
 *   ค่าของร้านที่ตั้งไว้ต่อบทบาทชนะ (null = ไม่จำกัด) · ไม่ได้ตั้ง = เพดานอนุมัติของคนนั้น (`_maxApproveSatang`) · ไม่มี = ไม่จำกัด
 */
export async function assistantLimitFor(tenantId: string, systemId: string, m: MembershipCtx, userId: string | null): Promise<AssistantLimit> {
  const db = tenantDb({ tenantId, systemId });
  const st = await db.accountSettings.findFirst({ where: { systemId }, select: { assistantLimits: true, accountRoleMembers: true, accountRoles: true } });
  let roleKey: string = m.role === "OWNER" || m.role === "MANAGER" ? m.role : "CUSTOM";
  if (roleKey === "CUSTOM" && userId) {
    const ms = await tenantDb({ tenantId }).membership.findFirst({ where: { tenantId, userId }, select: { id: true } });
    const assigned = ms ? rec(st?.accountRoleMembers)[ms.id] : undefined;
    if (typeof assigned === "string" && assigned) roleKey = assigned;
  }
  const roleName = roleKey === "CUSTOM" ? "สิทธิ์กำหนดเอง" : (allRoles(st?.accountRoles).find((r) => r.key === roleKey)?.name ?? roleKey);
  const limits = parseAssistantLimits(st?.assistantLimits);
  // audit 1214 S2-A ▸ R2 ต่ำ "วงเงินบทบาทแทนเพดานของคน" ไม่แก้: ขัดกับมติ T7.6 ที่ข้อสอบ qc-account-api-ai-fence F3.5 ยืนยัน ("วงเงินของร้านชนะเพดานอนุมัติ") — รอผู้คุมตัดสิน ◂
  if (Object.prototype.hasOwnProperty.call(limits, roleKey)) return { roleKey, roleName, limitSatang: limits[roleKey] ?? null, origin: "SHOP" };
  const cap = permissionValue(m, APPROVE_CAP_KEY);
  return cap === undefined ? { roleKey, roleName, limitSatang: null, origin: "NONE" } : { roleKey, roleName, limitSatang: Math.max(0, Math.trunc(cap)), origin: "APPROVE_CAP" };
}

export const bahtTh = (satang: number): string =>
  `฿${(satang / 100).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function overLimitMessage(who: "asker" | "confirmer", amount: number, lim: AssistantLimit): string {
  if (!ownAiEnabled()) {
    const h = who === "asker" ? "AI ภายนอกเสนอรายการนี้แทนคุณไม่ได้" : "คุณยืนยันรายการที่ AI ภายนอกเสนอนี้ไม่ได้";
    return `${h} — ยอด ${bahtTh(amount)} เกินวงเงินของ AI ภายนอกที่ร้านตั้งไว้สำหรับบทบาท "${lim.roleName}" (${bahtTh(lim.limitSatang ?? 0)} ต่อรายการ) · ให้ผู้ที่มีวงเงินสูงกว่าเป็นผู้สั่ง/ยืนยัน หรือทำรายการเองบนหน้าจอ`;
  }
  const head = who === "asker" ? "เลขาเสนอรายการนี้แทนคุณไม่ได้" : "คุณยืนยันรายการนี้แทนเลขาไม่ได้";
  return `${head} — ยอด ${bahtTh(amount)} เกินวงเงินที่ร้านตั้งให้เลขาสำหรับบทบาท "${lim.roleName}" (${bahtTh(lim.limitSatang ?? 0)} ต่อรายการ) · ให้ผู้ที่มีวงเงินสูงกว่าเป็นผู้สั่ง/ยืนยัน หรือทำรายการเองบนหน้าจอ`;
}

/** H2-R2 (S2) ▸ งานลงเงินที่ระบบอ่านยอดไม่ได้ + คนนั้นมีวงเงิน = ไม่ผ่าน (ปิดไว้ก่อน) ◂ */
export function unreadableAmountMessage(who: "asker" | "confirmer", lim: AssistantLimit): string {
  const own = ownAiEnabled();
  const head = who === "asker" ? `${own ? "เลขา" : "AI ภายนอก"}เสนอรายการนี้แทนคุณไม่ได้` : own ? "คุณยืนยันรายการนี้แทนเลขาไม่ได้" : "คุณยืนยันรายการที่ AI ภายนอกเสนอนี้ไม่ได้";
  return `${head} — ระบบอ่านยอดเงินของรายการนี้ไม่ได้ จึงตรวจไม่ได้ว่าเกินวงเงินของบทบาท "${lim.roleName}" (${bahtTh(lim.limitSatang ?? 0)} ต่อรายการ) หรือไม่ · ตรวจว่ารายการที่อ้างยังอยู่ หรือให้ผู้ที่ไม่จำกัดวงเงินเป็นผู้สั่ง/ยืนยัน หรือทำเองบนหน้าจอ`;
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. เดือนที่ยื่นแบบแล้ว (งานใดก็ได้ที่ลงวันที่ในเดือนนั้น = กลับไม่ได้)
// ─────────────────────────────────────────────────────────────────────────────

const DAY_RE = /^(\d{4}-\d{2})-\d{2}/;
const DATE_KEYS = ["issueDate", "date", "paidAt", "txDate", "postingDate", "receivedAt", "invoiceDate", "upTo"];
const DOC_DATE_OPS = new Set(["documents.issue", "documents.approve", "documents.release-vat", "documents.receive", "documents.input-vat-not-claimable", "documents.replace-tax-invoice"]);

/** เดือน (YYYY-MM) ที่ข้อเสนอจะลงรายการ — จากวันที่ใน input (รวม rows[]) + วันที่ของเอกสารที่อ้างสำหรับ op ที่ลงตามวันที่เอกสาร */
export async function monthsTouched(opId: string, input: unknown, params: Record<string, string>, tenantId: string, systemId: string): Promise<string[]> {
  const out = new Set<string>();
  const pick = (o: Record<string, unknown>) => {
    for (const k of DATE_KEYS) {
      const v = o[k];
      if (typeof v === "string") {
        const m = DAY_RE.exec(v);
        if (m) out.add(m[1]!);
      }
    }
  };
  const d = rec(input);
  pick(d);
  for (const k of ["rows", "items", "lines"]) if (Array.isArray(d[k])) for (const r of d[k] as unknown[]) pick(rec(r));
  if (DOC_DATE_OPS.has(opId) && params.id) {
    const doc = await tenantDb({ tenantId, systemId }).accountDocument.findFirst({ where: { id: params.id }, select: { issueDate: true } });
    if (doc) out.add(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(doc.issueDate).slice(0, 7));
  }
  return [...out].sort();
}

/** เดือนในชุดที่ทำเครื่องหมายยื่น ภ.พ.30 หรือ ภ.ง.ด.3/53 แล้ว (ยังไม่ถูกยกเลิกเครื่องหมาย) */
export async function filedMonthsAmong(tenantId: string, systemId: string, months: readonly string[]): Promise<string[]> {
  if (months.length === 0) return [];
  const db = tenantDb({ tenantId, systemId });
  const [vat, wht] = await Promise.all([
    db.accountVatFiling.findMany({ where: { periodKey: { in: [...months] }, unmarkedAt: null }, select: { periodKey: true } }),
    db.accountWhtFiling.findMany({ where: { periodKey: { in: [...months] }, unmarkedAt: null }, select: { periodKey: true } }),
  ]);
  return [...new Set([...vat, ...wht].map((r) => r.periodKey))].sort();
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. คำเตือนที่รู้ล่วงหน้า (แสดงบนการ์ดก่อนกด) — อ่านผ่าน op อ่านตัวเดิมของทะเบียน
// ─────────────────────────────────────────────────────────────────────────────

export type FenceWarning = { code: string; messageTh: string; lawTh: string | null; needsAck: boolean };

function readActor(tenantId: string, systemId: string): ApiActor {
  // audit 1214 รอบ 2 (A) ▸ ตัวอ่านคำเตือนภายใน (ไม่ใช่สิทธิ์ของผู้ใช้) ต้องอ่านเอกสารฝั่งจ่ายได้ด้วย — ด่านของผู้กดอยู่ที่การรัน op จริง ◂
  const membership = membershipFromScopes(["account.doc.view", "account.expense.view"]);
  return {
    kind: "assistant",
    module: "account",
    tenantId,
    systemId,
    keyName: "ผู้ช่วย AI (รั้ว)",
    scopes: ["account.doc.view", "account.expense.view"],
    membership,
    can: (a) => membershipCanAccount(membership, a),
    denyMessageTh: ACCOUNT_DENY_TH,
    asker: null,
  };
}

/** op ที่มีตัวอ่านคำเตือนล่วงหน้า: ออกเอกสาร (op `documents.legal-warnings`) */
export async function knownWarningsOf(opId: string, params: Record<string, string>, tenantId: string, systemId: string): Promise<FenceWarning[]> {
  if (opId !== "documents.issue" || !params.id) return [];
  const op = ACCOUNT_OPS.find((o) => o.id === "documents.legal-warnings");
  if (!op) return [];
  try {
    const env = await runOpAsActor(op, readActor(tenantId, systemId), { input: {}, params: { id: params.id }, requestId: `fence-${Date.now().toString(36)}` });
    const ws = Array.isArray(rec(env.data).warnings) ? (rec(env.data).warnings as unknown[]).map(rec) : [];
    return ws.map((w) => ({ code: String(w.code), messageTh: String(w.message_th ?? ""), lawTh: typeof w.law_th === "string" ? w.law_th : null, needsAck: w.needsAcknowledge === true }));
  } catch {
    return [];
  }
}

/** คำเตือนจาก 409 legal_ack_required (รูปของทะเบียน) → รูปบนการ์ด (ไม่มี citation/tag ภายใน) */
export function fenceWarningsOf(ws: readonly { code: string; messageTh: string; lawTh?: string; ack?: boolean }[]): FenceWarning[] {
  return ws.map((w) => ({ code: w.code, messageTh: w.messageTh, lawTh: w.lawTh ?? null, needsAck: w.ack === true }));
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. ข้อมูลรั้วที่ติดไปกับข้อเสนอ (`payload._fence`)
// ─────────────────────────────────────────────────────────────────────────────

export type ProposalFence = {
  askedBy: { userId: string | null; role: string | null } | null;
  irreversible: { category: IrreversibleCategory; titleTh: string; whatTh: string; cannotUndoTh: string } | null;
  filedMonths: string[];
  amountSatang: number;
  /** H2-R2 (S2) ▸ งานลงเงินที่อ่านยอดไม่ได้ (การ์ดบอกตรง ๆ · คนมีวงเงินยืนยันไม่ได้) ◂ */
  amountUnknown?: true;
  limit: { roleName: string; limitSatang: number | null } | null;
  warnings: FenceWarning[];
  /** โมเดลส่ง `acknowledge` มาเอง — ถูกตัดทิ้ง (บันทึกไว้ตรวจย้อน) */
  modelAckIgnored: string[];
  /** dependsOn = ลำดับในชุดของใบที่ต้องสำเร็จก่อน (ACC T7c · ปิดงวดขึ้นกับทุกใบก่อนหน้าเสมอ — ดู proposals.batchDependenciesOf) */
  batch?: { id: string; title: string; index: number; count: number; dependsOn?: number[] };
  /** ACC T6.12 ▸ ข้อเสนอจากผู้ช่วยภายนอก (MCP) — คีย์ API ที่สั่ง (ร่องรอย "ผ่านผู้ช่วยภายนอก <ชื่อคีย์>") · Leka MCP phase 2 ▸ หรือแอปที่คนเชื่อมด้วย OAuth ◂ */
  external?: ExternalVia;
};

/** ที่มาภายนอกของข้อเสนอ: คีย์ API (ACC T6.12) · แอปที่คนเชื่อมด้วย OAuth (Leka MCP phase 2 · A7 — ไม่แกล้งเป็นคีย์) */
export type ExternalVia = { keyId: string; keyName: string; channel: "mcp" } | { grantId: string; clientName: string; channel: "mcp" };
/** ชื่อที่แสดงในร่องรอย ("ผ่านผู้ช่วยภายนอก <ชื่อ>") */
export const externalViaName = (e: ExternalVia): string => ("keyName" in e ? e.keyName : e.clientName);

export function fenceOf(payload: unknown): ProposalFence | null {
  const f = rec(rec(payload)._fence);
  return Object.keys(f).length ? (f as unknown as ProposalFence) : null;
}

/** ผู้กด/ผู้ถามมีสิทธิ์ทำ op นี้ในบัญชีไหม (ตัวตัดสินเดียวกับหน้าจอ/REST) */
export function canDoAccount(m: MembershipCtx | null | undefined, action: string): boolean {
  if (!m) return false;
  return membershipCanAccount(m, action) || evaluate(m, { module: "account", action });
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. ผลพิเศษตอนยืนยัน (proposals.executeProposal แปลงเป็นคำตอบ — ไม่ใช่ FAILED)
// ─────────────────────────────────────────────────────────────────────────────

/** ต้องให้คนกดรับทราบคำเตือนก่อน — ใบกลับเป็น PENDING · คำเตือนไปอยู่บนการ์ด */
export class FenceAckNeeded extends Error {
  constructor(readonly warnings: FenceWarning[], message: string) {
    super(message);
    this.name = "FenceAckNeeded";
  }
}
export const isFenceAckNeeded = (e: unknown): e is FenceAckNeeded => e instanceof FenceAckNeeded;
