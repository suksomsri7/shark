import { notFound } from "next/navigation";
import { requireTenant } from "@/lib/core/context";
import { prisma } from "@/lib/core/db";
import { accountCan, accountCanDoc, accountCanViewAnySide, assertAccountCan } from "./access";
import { ensureJournalSequences } from "./gl";

// โหลดระบบบัญชี (feature) + ตรวจว่าเป็นของ tenant + ชนิด ACCOUNT
// opts.can = action สิทธิ์ที่ต้องมี "ก่อนโหลดข้อมูลใด ๆ" (WO 0.2 — ด่านระดับ page)
//   ไม่ผ่าน → notFound() (G2-F · เดิมโยน ForbiddenError ⇒ 500) · action/route ไม่ส่ง can แล้วเรียก assertAccountCan เอง (403 เหมือนเดิม)
export async function loadAccountSystem(systemId: string, opts?: { can?: string }) {
  const auth = await requireTenant();
  const tenantId = auth.active.tenantId;
  const sys = await prisma.appSystem.findFirst({ where: { id: systemId, tenantId } });
  if (!sys || sys.type !== "ACCOUNT") notFound();
  if (opts?.can) {
    accountPageGate(auth, opts.can); // SVC G2-F F2 ▸ หน้า: ไม่มีสิทธิ์ ⇒ ไม่พบ (เดิม ForbiddenError ⇒ 500) ◂
    assertAccountCan(auth, opts.can); // ด่านเดิมคงไว้ (ถึงบรรทัดนี้ = ผ่านแล้วเสมอ)
  }
  await ensureJournalSequences(systemId); // CRM C5.4-N r2 ▸ sequence เลขที่ใบสำคัญ สร้าง autocommit ก่อนแอ็กชันเงินใด ๆ (จำต่อโปรเซส) ◂
  return { auth, tenantId, systemId, sys, userId: auth.user.id };
}

/**
 * SVC G2-F F2 ▸ ด่านสิทธิ์ของ **หน้า** (render) — ไม่ผ่าน ⇒ `notFound()` (หน้า "ไม่พบ" แบบเดียวกับหน่วย/ระบบผิดร้าน และหน้าหอ)
 *   เดิมหน้าเรียก `assertAccountCan` ตรง ⇒ ForbiddenError ไม่มีใครรับ ⇒ ผู้ใช้เห็น 500 "This page couldn't load"
 *   กติกาเดียวกับ `assertAccountCan` ทุกประการ (`accountCan` + IMPLIES) — เปลี่ยนแค่ผลที่เห็นเมื่อเข้าไม่ได้ · ไม่เปลี่ยนว่าใครเข้าได้
 *   🔴 ใช้ในหน้าเท่านั้น — server action / route / REST คงโยน ForbiddenError (403) ผ่าน `assertAccountCan` เหมือนเดิม
 */
export function accountPageGate(auth: Parameters<typeof accountCan>[0], action: string): void {
  if (!accountCan(auth, action)) notFound();
}

/**
 * ด่านหน้าเพจบัญชี — บรรทัดเดียวต่อหน้า: โหลดระบบ + ตรวจสิทธิ์ก่อนแตะข้อมูล
 * (เท่ากับ `loadAccountSystem(id, { can: action })` — มีชื่อแยกเพื่อ grep/ตรวจครบทุก route ได้)
 */
export async function requireAccountPage(systemId: string, action: string) {
  return loadAccountSystem(systemId, { can: action });
}

/**
 * ธงสิทธิ์สำหรับ "ซ่อน/แสดงปุ่ม" บนหน้าเอกสาร (WO 8.3 · เกณฑ์ผ่าน BLUEPRINT 8.3)
 *
 * 🔴 ปุ่มที่ซ่อนคือ **ผิวหน้า** ของกติกาเดียวกับ action: ทั้งคู่ถาม `accountCan()` ตัวเดียวกัน
 *    ⇒ ปิดสิทธิ์ "รับ/จ่ายเงิน" แล้วปุ่มหาย **และ** ยิง action ตรง ๆ ก็ยังถูกปฏิเสธ (403)
 *    ห้ามใช้ธงพวกนี้แทนด่านจริง — ด่านจริงยังอยู่ที่ `assertAccountCan` ในทุก action เหมือนเดิม
 */
export type AccountPermFlags = {
  recordPayment: boolean;
  approve: boolean;
  void: boolean;
  issue: boolean;
  create: boolean;
  /** ACCOUNT-FIX B1 — ยกเลิกรายการชำระ (แผงการชำระของใบที่ชำระครบแล้ว) */
  voidPayment?: boolean;
};

export async function accountPermFlags(systemId: string, docType?: string | null): Promise<AccountPermFlags & { view: boolean }> {
  const { auth } = await loadAccountSystem(systemId);
  // audit 1214 รอบ 2 (A) ▸ ส่ง docType ⇒ ธงของฝั่งเอกสารนั้น (ฝั่งรายจ่าย = account.expense.*) · ไม่ส่ง = ฝั่งรายรับเหมือนเดิม ◂
  return {
    view: accountCanDoc(auth, "account.doc.view", docType),
    recordPayment: accountCan(auth, "account.payment.record"),
    approve: accountCanDoc(auth, "account.doc.approve", docType),
    void: accountCan(auth, "account.doc.void"),
    issue: accountCanDoc(auth, "account.doc.issue", docType),
    create: accountCanDoc(auth, "account.doc.create", docType),
    voidPayment: accountCan(auth, "account.payment.void"),
  };
}

/**
 * audit 1214 รอบ 2 (A) — ด่านหน้าที่ใช้ร่วมทั้งสองฝั่ง (หน้าหลัก · คู่มือ · รายการเอกสารประจำ · พิมพ์หลายใบ):
 * เปิดได้เมื่อดูเอกสารได้อย่างน้อยฝั่งหนึ่ง (`account.doc.view` หรือ `account.expense.view`) · ไม่ผ่าน = ไม่พบ
 * ทะเบียน ACCOUNT_PAGE_PERMISSIONS เขียนหน้าแบบนี้เป็น "account.doc.view|account.expense.view"
 */
export async function requireAccountPageAnySide(systemId: string, mode: "view" | "create" = "view") {
  const loaded = await loadAccountSystem(systemId);
  // audit 1214 S2-A (ของค้างรอบ 2) ▸ "create" = สร้างได้อย่างน้อยฝั่งหนึ่ง (ฟอร์มกฎเอกสารประจำ — ฝั่งจริงตรวจที่ชนิดเอกสารของกฎ) ◂
  const ok = mode === "create" ? accountCan(loaded.auth, "account.doc.create") || accountCan(loaded.auth, "account.expense.create") : accountCanViewAnySide(loaded.auth);
  if (!ok) notFound();
  return loaded;
}

/** audit 1214 S2-A — ทะเบียนของหน้าที่ "สร้างได้อย่างน้อยฝั่งหนึ่ง" */
export const ANY_SIDE_CREATE = "account.doc.create|account.expense.create";

/**
 * ทะเบียนสิทธิ์ต่อ route ของโมดูลบัญชี — **แหล่งเดียว** ที่บอกว่าแต่ละหน้าต้องมีสิทธิ์อะไร
 * key = path ใต้ `src/app/app/sys/[id]/account/` (ตรงกับชื่อไฟล์จริง) · value = action ใน permissions.ts §account
 * ใช้โดย `scripts/qc-acc-v2-guard.mts` เป็นเฉลยตรวจว่าทุก route มีด่านจริงและตรงตัว
 *
 * หลักการแมป (ระบบยังไม่มี action ชนิด "read" แยก — ดู permissions.ts:432-461):
 *   - หน้าเอกสาร **อ่านอย่างเดียว** (list/detail/print ทั้งรายรับและรายจ่าย) → `account.doc.view` (WO 0.3)
 *     ⚠️ ไม่ใช่การลดความปลอดภัย: การสร้าง/แก้/ออกเอกสารยังตรวจ `account.doc.create`/`.issue` ที่ตัว
 *     server action เองทุกตัว (actions.ts / expense-actions.ts) · หน้าเป็นแค่ชั้นแรก
 *     และคนที่มี `account.doc.create` อยู่เดิม **ยังเข้าได้เหมือนเดิม** เพราะตาราง IMPLIES ใน access.ts
 *   - **หน้าฟอร์ม V2 (`…/new` · `…/[docId]/edit`, WO 1.3)** → `account.doc.create` (ไม่ใช่ `.view`)
 *     เพราะเปิดหน้าแล้ว autosave สร้างร่างได้ทันที ⇒ คนที่ดูได้อย่างเดียวต้องเข้าไม่ได้ตั้งแต่หน้า
 *   - หน้าอ่านรายงาน → `account.report.view` · สมุดรายวัน/แยกประเภท → `account.journal.view`
 *   - หน้าทะเบียน/ตั้งค่า → action `.manage` ของหมวดนั้น
 */
/** audit 1214 รอบ 2 (A) — ค่าในทะเบียนของหน้าที่ใช้ร่วมทั้งสองฝั่ง (`requireAccountPageAnySide`) · "a|b" = ผ่านเมื่อมีข้อใดข้อหนึ่ง */
export const ANY_SIDE_VIEW = "account.doc.view|account.expense.view";

export const ACCOUNT_PAGE_PERMISSIONS: Record<string, string> = {
  // WO 0.4: หน้า hub ราก /account (เดิม 404 เพราะไม่มี page.tsx — ledger/wo-notes/0.1.md ข้อ 8)
  "asset-buy/[docId]/edit/page.tsx": "account.expense.create",
  "asset-buy/new/page.tsx": "account.expense.create",
  "asset-po/[docId]/edit/page.tsx": "account.expense.create",
  "asset-po/new/page.tsx": "account.expense.create",
  // WO 1.7: ฟอร์มพิเศษเอกสารกลุ่ม (§5.2 K) — เปิดหน้าแล้วสร้างเอกสารได้ทันที ⇒ ต้องมี doc.create ตั้งแต่หน้า
  "combined-payment/new/page.tsx": "account.expense.create",
  "credit-note-received/[docId]/edit/page.tsx": "account.expense.create",
  "credit-note-received/new/page.tsx": "account.expense.create",
  "debit-note-received/[docId]/edit/page.tsx": "account.expense.create",
  "debit-note-received/new/page.tsx": "account.expense.create",
  "deposit-payment/[docId]/edit/page.tsx": "account.expense.create",
  "deposit-payment/new/page.tsx": "account.expense.create",
  "docs/[docType]/[docId]/edit/page.tsx": "account.doc.create",
  "docs/[docType]/new/page.tsx": "account.doc.create",
  // WO 7.2 — กล่องขาเข้า: หน้าอ่านไฟล์ที่ยังไม่ผูกเอกสาร (การสร้างเอกสารตรวจ account.doc.create ที่ action)
  "documents/inbox/page.tsx": "account.document.manage",
  "expense/[docId]/edit/page.tsx": "account.expense.create",
  "expense/new/page.tsx": "account.expense.create",
  "page.tsx": ANY_SIDE_VIEW,
  // WO 0.5: storybook-lite ส่วนประกอบกลาง V2 — ปิดเองบน production ผ่าน notFound() ในไฟล์ (APP_ENV check)
  // (เดิมชื่อ _dev/components — Next App Router ถือโฟลเดอร์ที่ขึ้นต้น _ เป็น private route ไม่ผูก URL เลย ⇒ 404 ย้ายมาที่นี่)
  "dev-components/page.tsx": ANY_SIDE_VIEW,
  "accounts/page.tsx": "account.chart.manage",
  "accounts/mapping/page.tsx": "account.mapping.manage", // WO 6.1 — ย้ายบล็อกผูกบัญชีอัตโนมัติออกจากหน้าผังบัญชี
  "accounts/print/page.tsx": "account.chart.manage", // WO 6.1 §11.1 — หน้าพิมพ์ผังบัญชี
  "aging/page.tsx": "account.report.view",
  "asset-buy/[docId]/page.tsx": "account.expense.view",
  "asset-buy/page.tsx": "account.expense.view",
  "asset-po/[docId]/page.tsx": "account.expense.view", // WO 1.2 (ASSET_PURCHASE_ORDER)
  "asset-po/page.tsx": "account.expense.view",
  "assets/[assetId]/page.tsx": "account.asset.manage", // WO 6.2 §11.5 — หน้าสินทรัพย์ + ตารางค่าเสื่อมรายงวด
  "assets/page.tsx": "account.asset.manage",
  "cheque/page.tsx": "account.cheque.manage",
  "combined-payment/[docId]/page.tsx": "account.expense.view", // WO 1.7 (COMBINED_PAYMENT)
  "combined-payment/page.tsx": "account.expense.view",
  "contacts/[contactId]/page.tsx": "account.contact.view", // audit 1214 A2 ▸ ดูอย่างเดียวเปิดได้ (ปุ่มแก้ตามสิทธิ์จัดการ) ◂ // WO 3.4 — โปรไฟล์ 360° เต็มหน้าจอ (§7.1 · g6/g19)
  "contacts/merge/page.tsx": "account.contact.merge", // WO 3.4 — รวมผู้ติดต่อซ้ำ (§7.3 · สิทธิ์แยกจาก manage)
  "contacts/overview/page.tsx": "account.contact.view", // WO 3.2 — ดูภาพรวมผู้ติดต่อ (§7.4)
  "contacts/page.tsx": "account.contact.view",
  "credit-note-received/[docId]/page.tsx": "account.expense.view", // WO 1.2 (CREDIT_NOTE_RECEIVED)
  "credit-note-received/page.tsx": "account.expense.view",
  "debit-note-received/[docId]/page.tsx": "account.expense.view", // WO 1.2 (DEBIT_NOTE_RECEIVED)
  "debit-note-received/page.tsx": "account.expense.view",
  "deposit-payment/[docId]/page.tsx": "account.expense.view", // WO 1.2 (DEPOSIT_PAYMENT)
  "deposit-payment/page.tsx": "account.expense.view",
  "docs/[docType]/[docId]/page.tsx": "account.doc.view",
  "docs/[docType]/page.tsx": "account.doc.view",
  "documents/page.tsx": "account.document.manage",
  "expense/[docId]/page.tsx": "account.expense.view",
  "expense/page.tsx": "account.expense.view",
  "finance/[financeId]/statement/page.tsx": "account.finance.manage",
  "finance/page.tsx": "account.finance.manage",
  // WO 5.2 (§10.2–§10.3) — ภาพรวมการเงิน · สำรองรับ/จ่าย · placeholder กระทบยอดธนาคาร (WO 5.3 ทำจริง) — สิทธิ์เดียวกับหน้าการเงินเดิม
  "finance/overview/page.tsx": "account.finance.manage",
  "finance/petty-cash/page.tsx": "account.finance.manage",
  "finance/reconcile/page.tsx": "account.finance.manage",
  "goods-issue/page.tsx": "account.product.manage",
  // WO 4.3 (§8.3–8.4) — หน่วยนับ · ฟอร์มใบเบิก · ใบปรับต้นทุนสินค้า (ทุกหน้าใช้สิทธิ์เดียวกับทะเบียนสินค้า)
  "goods-issue/new/page.tsx": "account.product.manage",
  "units/page.tsx": "account.product.manage",
  "cost-adjustment/page.tsx": "account.product.manage",
  "cost-adjustment/new/page.tsx": "account.product.manage",
  // WO 1.6: RPR wizard — เรียก requireAccountPage(id, "account.product.manage") ตรงกับ goods-issue/page.tsx (สิทธิ์เดียวกัน)
  "goods-issue/return/new/page.tsx": "account.product.manage",
  // WO 9.4 §0.3 ข้อ 9 — คู่มือเริ่มต้นในแอป (1 หน้า อ่านอย่างเดียว) สิทธิ์เดียวกับหน้าหลัก/หน้ารายการ
  "help/page.tsx": ANY_SIDE_VIEW,
  // WO 1.8: นำเข้า CSV (§8.5) — action เดียว account.import ครอบทั้งเอกสาร/ผู้ติดต่อ/สินค้า
  "import/chart-of-accounts/page.tsx": "account.import", // WO 6.1 §11.1 — นำเข้าผังบัญชี
  "import/contacts/page.tsx": "account.import",
  "import/documents/page.tsx": "account.import",
  "import/products/page.tsx": "account.import",
  "import/template/route.ts": "account.import",
  "journal/[entryId]/page.tsx": "account.journal.view",
  "journal/new/page.tsx": "account.journal.adjust",
  "journal/print/page.tsx": "account.journal.view", // WO 6.2 §11.2 — หน้าพิมพ์สมุดรายวัน
  "journal/page.tsx": "account.journal.view",
  "ledger/page.tsx": "account.journal.view",
  "ledger/print/page.tsx": "account.journal.view", // ACC T4.2 — ใบพิมพ์/ส่งออกบัญชีแยกประเภท
  "ledger/subsidiary/page.tsx": "account.journal.view", // ACC T4.2 — บัญชีย่อยลูกหนี้/เจ้าหนี้รายตัว
  // ACC T5 (เลน 2) ▸ ปฏิทินภาษี · เงินสดรับ-จ่าย · บวกกลับทางภาษี · หนี้สูญ (หน้าเขียน = ตรวจสิทธิ์ในตัว action) ◂
  "tax/calendar/page.tsx": "account.report.view",
  "reports/cash-book/page.tsx": "account.report.view",
  "reports/tax-add-back/page.tsx": "account.report.view",
  "aging/bad-debt/page.tsx": "account.report.view",
  "etax-file/[fileId]/route.ts": "account.doc.view", // ACC T5.4 ▸ ดาวน์โหลดไฟล์ e-Tax ที่เก็บไว้ ◂
  // WO 2.3: "ดูภาพรวม" รายรับ/รายจ่าย (§6) — อ่านอย่างเดียว เหมือน page.tsx หลัก
  "overview/expense/page.tsx": "account.expense.view",
  "overview/revenue/page.tsx": "account.doc.view",
  "periods/page.tsx": "account.period.close",
  "month-close/page.tsx": "account.period.close", // ACC T7.4 — เลขาปิดเดือน
  "audit/page.tsx": "account.report.view", // ACC T7.3 — ตรวจสมุดบัญชี
  "po/[docId]/edit/page.tsx": "account.expense.create",
  "po/[docId]/page.tsx": "account.expense.view",
  "po/new/page.tsx": "account.expense.create",
  "po/page.tsx": "account.expense.view",
  "print/[docId]/page.tsx": ANY_SIDE_VIEW,
  "print/batch/page.tsx": ANY_SIDE_VIEW, // ACCOUNT-FIX A4 — พิมพ์ที่เลือก (หลายใบ)
  "products/page.tsx": "account.product.view", // audit 1214 A2 ▸ ดูอย่างเดียวเปิดได้ (เพิ่ม/แก้/ปิดใช้งาน/สต็อก = product.manage) ◂
  "purchase-tax-invoice/[docId]/edit/page.tsx": "account.expense.create",
  "purchase-tax-invoice/[docId]/page.tsx": "account.expense.view", // WO 1.2 (PURCHASE_TAX_INVOICE)
  "purchase-tax-invoice/new/page.tsx": "account.expense.create",
  "purchase-tax-invoice/page.tsx": "account.expense.view",
  // WO 1.9: เอกสารประจำ (§0.3 ข้อ 7) — ดูรายการ = doc.view · สร้าง/แก้กฎ = doc.create
  //   (ไม่เพิ่ม permission key ใหม่: กฎเอกสารประจำ = "เครื่องออกเอกสารแทนคน" ⇒ คุมด้วยสิทธิ์สร้างเอกสาร
  //    ถ้าเพิ่ม key ใหม่ เจ้าของร้านทุกรายต้องไปติ๊กเพิ่มเอง = สิทธิ์หายเงียบ ๆ แบบเดียวกับบทเรียน IMPLIES ของ WO 0.3)
  "recurring/[ruleId]/edit/page.tsx": ANY_SIDE_CREATE, // audit 1214 S2-A ▸ กฎฝั่งจ่ายไม่ต้องมีคีย์ฝั่งรายรับ ◂
  "recurring/new/page.tsx": ANY_SIDE_CREATE,
  "recurring/page.tsx": ANY_SIDE_VIEW,
  "purchase/[docId]/edit/page.tsx": "account.expense.create",
  "purchase/[docId]/page.tsx": "account.expense.view",
  "purchase/new/page.tsx": "account.expense.create",
  "purchase/page.tsx": "account.expense.view",
  "reports/balance-sheet/page.tsx": "account.report.view",
  "reports/cash-flow/page.tsx": "account.report.view",
  "reports/page.tsx": "account.report.view",
  "reports/pp30/page.tsx": "account.report.view",
  "reports/profit-loss/page.tsx": "account.report.view",
  "reports/revenue-novat/page.tsx": "account.report.view", // ACC T1.9 — รายได้ที่ไม่มี VAT (loadReport)
  "reports/audit-trail/page.tsx": "account.report.view", // ACC T4.4 — รายงานการแก้ไขของบัญชี (loadReport)
  "reports/pos-link/page.tsx": "account.report.view", // ACC T4.7 — POS กับสมุดบัญชี (loadReport · ปุ่มลงบัญชีตรวจ journal.adjust ที่ action)
  "reports/postings/page.tsx": "account.report.view", // audit 1214 B2 — รายการลงบัญชีจากระบบอื่นที่ค้าง (loadReport · ปุ่มลองใหม่ตรวจ journal.adjust ที่ action — คีย์เดียวกับหน้า POS)
  "reports/dorm-deposits/page.tsx": "account.report.view", // ACC T4.8 — ตรวจเงินประกันหอพัก (loadReport)
  "reports/points-outstanding/page.tsx": "account.report.view", // ACC T4.8 — แต้มคงค้าง ณ วันสิ้นงวด (loadReport)
  "reports/equity/page.tsx": "account.report.view", // ACC T5.8 — งบแสดงการเปลี่ยนแปลงส่วนของเจ้าของ (loadReportWithPolicy)
  "reports/goods/page.tsx": "account.report.view", // ACC T5.9 — สินค้าและวัตถุดิบ · ของเสีย · ถือเป็นขาย (loadReport · ปุ่มตรวจสิทธิ์ใน action)
  "reports/deferrals/page.tsx": "account.report.view", // ACC T5.10 — รายได้รับล่วงหน้า (loadReport · ปุ่มตรวจสิทธิ์ใน action)
  "reports/branch-tax/page.tsx": "account.report.view", // ACC T5.11 — สาขา + รายงานภาษีแยกสาขา (loadReport · ปุ่มตรวจสิทธิ์ใน action)
  "export/books/route.ts": "account.report.view", // ACC T4.5 — ส่งออกสมุดบัญชี + ไฟล์แนบ (ZIP) ก่อนลบร้าน
  "reports/trial-balance/page.tsx": "account.report.view",
  "settings/page.tsx": "account.settings.manage",
  // WO 8.1 (§9.2): หน้า "ตั้งค่า › เอกสารและเลขที่" — แก้เลขรัน/นโยบายเอกสาร ⇒ ต้องมีสิทธิ์ตั้งค่าเต็ม
  "settings/documents/page.tsx": "account.settings.manage",
  "settings/policy/page.tsx": "account.settings.manage", // WO 8.2 §9.3
  "settings/tax/page.tsx": "account.settings.manage", // ACC T0.2 — ตารางค่ากฎหมาย
  // ACC T6.5 T6.6 T6.7 T6.11 (เลน 2) ◂
  "settings/advanced/page.tsx": "account.settings.manage", // สกุลเงิน · แม่แบบ · สายอนุมัติ · มิติ · รับสินค้า
  "reports/dimensions/page.tsx": "account.report.view", // กำไรขาดทุนแยกโครงการ/ศูนย์ต้นทุน (loadReport)
  "reports/fx/page.tsx": "account.report.view", // ยอดค้างสกุลต่างประเทศ (loadReport · ปุ่มบันทึกตรวจสิทธิ์ใน action)
  "goods-receipt/page.tsx": "account.expense.view", // ใบรับสินค้า (GOODS_RECEIPT)
  "goods-receipt/[docId]/page.tsx": "account.expense.view",
  "settings/advanced/upload/route.ts": "account.settings.manage", // อัปโหลดรูปตรา/ลายเซ็น (route handler · ตรวจสิทธิ์ในตัว)
  // ACC T6.1 T6.4 T6.8 T6.9 (เลน 2 · T6b) ◂
  "accountant/page.tsx": "account.journal.view", // พื้นที่นักบัญชี (เชิญ/ถอนตรวจ account.settings.manage ใน action · ลงนามตรวจ account.period.close)
  "accountant/closing-pack/route.ts": "account.report.view", // ชุดปิดบัญชี ZIP (route handler · ตรวจสิทธิ์ในตัว)
  "settings/connections/overview/page.tsx": "account.report.view", // ภาพรวมการเชื่อม (อ่านอย่างเดียว)
  "finance/marketplace/page.tsx": "account.import", // ตลาดออนไลน์
  // ACC T6.13 · T6.10 (งานปิดท้าย RUN ภาษี) ◂
  "reports/dbd/page.tsx": "account.report.view", // ส่งออกงบตามผังสำหรับกรอก DBD e-Filing (loadReportWithPolicy)
  "payment-files/page.tsx": "account.payment.record", // ไฟล์รายการโอน (รูปแบบที่ร้านตั้งเอง)
  // WO 8.3 (§9.4–§9.5): สิทธิ์ผู้ใช้งาน + การเชื่อมต่อ — แก้ได้ = แก้สิทธิ์คนอื่น/ท่อเงินเข้าบัญชี ⇒ สิทธิ์ตั้งค่าเต็ม
  //   (การแจกสิทธิ์ให้คนอื่นยังต้องผ่านด่านที่ 2 ของ staff/service ซึ่งบังคับ `settings.staff.write` อีกชั้น)
  "settings/permissions/page.tsx": "account.settings.manage",
  "settings/connections/page.tsx": "account.settings.manage",
  "tax/export/route.ts": "account.tax.view",
  "tax/page.tsx": "account.tax.view",
  "tax/parked-vat/page.tsx": "account.tax.view", // ACC T1.2 — ภาษีขายที่ค้างพัก
  "tax/pending-input-vat/page.tsx": "account.tax.view", // ACC T1.5 — ใบกำกับภาษีซื้อรอรับ
  "wht/[certId]/print/page.tsx": "account.wht.manage",
  "wht/page.tsx": "account.wht.manage",
};
