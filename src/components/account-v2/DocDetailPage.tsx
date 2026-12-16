import { DateInput } from "@/components/account-v2/DateInput";
import { isAssetDocRegistered } from "@/lib/modules/account/asset";
import { DocFlashErr } from "./DocFlashErr";
import { legalWarning } from "@/lib/core/settings/legal/warnings";
import { T6DocPanel } from "./T6DocPanel"; // ACC T6.5–T6.11 (เลน 2) ◂
import { decideApprovalAction as chainDecideAction, submitApprovalAction as chainSubmitAction } from "@/lib/modules/account/t6-actions"; // ACC T6 Job 0 ข้อ 2 (เลน 2) ◂
import { chainState } from "@/lib/modules/account/approval-chain";
import { PRINT_TEMPLATES, PRINT_TEMPLATE_LABEL } from "@/lib/modules/account/settings-schema";
import { docPrintChoice } from "@/lib/modules/account/print-assets";
import { SEND_DOC_TYPES, sendContext } from "@/lib/modules/account/doc-send"; // ACC T6.1 (เลน 2) ◂
import { publicOrigin } from "@/lib/core/origin";
import { listPaymentChannels } from "@/lib/modules/account/payment";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { AccountDocType } from "@prisma/client";
import { getDocDetailData, type DocDetailData, type RelatedSlot, type JvEntryView } from "@/lib/modules/account/doc-detail";
import { getSettings, DOC_LABEL, visibleConvertTargets } from "@/lib/modules/account/service";
import { payChannelLabel } from "@/lib/modules/account/pay-channel-label";
import { editorListPath, editorDetailPath, editorEditPath, editorNewPath, sideOf, canCreateDirect, isAdjustType } from "@/lib/modules/account/doc-editor-config";
import { EXP_DOC_LABEL } from "@/lib/modules/account/expense";
import { accountTone, StatusBadge } from "@/lib/modules/account/ui";
import { auditActionLabelTh } from "@/lib/modules/account/access";
import { storageEnabled } from "@/lib/storage/service";
import {
  issueDocumentAction,
  replaceTaxInvoiceAction,
  convertDocumentAction,
  quotationResponseAction,
  voidDocumentAction,
} from "@/lib/modules/account/actions";
// WO 9.4 §0.3 ข้อ 8 — ยกเลิกร่าง (ไม่กินเลขที่/ไม่ลงเงิน) ⇒ เลิกทำได้ภายใน 5 นาที
import { cancelDraftFormAction } from "@/lib/modules/account/undo-stack";
import { DocTagsBlock } from "./DocTagsBlock";
import { LegalWarnings } from "./LegalWarnings";
import { issueLegalWarnings, saleWithoutVatWarnings } from "@/lib/modules/account/legal-gate";
import { filedPeriodPreview, filedVatPeriodKeys } from "@/lib/modules/account/filed-guard";
import { invoiceTaxPointView } from "@/lib/modules/account/tax-point";
import { ParkedVatInvoicePanel } from "./ParkedVatPanel";
import { InputVatPanel } from "./InputVatPanel";
import { inputVatDocView } from "@/lib/modules/account/input-vat";
import type { LegalWarning } from "@/lib/core/settings/legal/warnings";
import {
  issueExpenseDocAction,
  voidExpenseDocAction,
  markAssetReceivedAction,
  submitApprovalAction,
  approvePOAction,
  rejectPOAction,
  convertPOAction,
} from "@/lib/modules/account/expense-actions";
import { refundDepositFormAction, forfeitDepositFormAction } from "@/lib/modules/account/payment-actions";
import { depositSettlePreview } from "@/lib/modules/account/service"; // ACC T2.4 ◂
import { DepositSettleDialog } from "./DepositSettleDialog"; // ACC T2.4 ◂
import { accountPermFlags, loadAccountSystem, type AccountPermFlags } from "@/lib/modules/account/guard";
import { accountCan } from "@/lib/modules/account/access";
// WO 1.9 — ⋯ "เตือนชำระ" (ส่งอีเมลจริง) + "ตั้งเป็นเอกสารประจำ"
import { isRecurringDocType } from "@/lib/modules/account/recurring-shared";
import { isGroupDocType, groupDefOf } from "@/lib/modules/account/group";
import { PaymentPanel } from "./PaymentPanel";
// WO 5.5 — ลิงก์ชำระเงิน / QR PromptPay (§0.3 ข้อ 5)
import type { PayLinkView } from "./PayLinkButton";
import { PAYMENT_REQUEST_DOC_TYPES } from "@/lib/modules/account/payment-request";
import { confirmPaymentRequestAction, cancelPaymentRequestAction } from "@/lib/modules/account/payment-actions";
import { GroupPaymentPanel } from "./GroupPaymentPanel";
import { SendMenu } from "./SendMenu";
import { PrintMenu } from "./PrintMenu"; // ACC T2.7 ◂
import { PRINT_CHANNEL_LABEL_TH } from "@/lib/modules/account/print-shared";
import { Stepper, type StepDef } from "./Stepper";
import type { RowActionItem } from "./RowActions";
import { DocMoreMenu, type DangerMenuItem } from "./DocMoreMenu";
import { CollectionHoldPanel } from "./CollectionHoldPanel"; // ACC T7.9 ◂
// ACC T7.9 ▸ ต้องตรงกับ COLLECTION_HOLD_ANCHOR ใน CollectionHoldPanel — ห้าม import ค่าคงที่จากไฟล์ "use client" ใน server component (ได้ client reference ไม่ใช่สตริง) ◂
const COLLECTION_HOLD_ANCHOR = "collection-hold";
import { collectionHoldEligible, collectionHoldSetterName } from "@/lib/modules/account/collection-hold"; // ACC T7.9 ◂
import { setCollectionHoldAction } from "@/lib/modules/account/collection-hold-actions"; // ACC T7.9 ◂
import { DocAttachments } from "./DocAttachments";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { MoneyText } from "@/components/ui/MoneyText";
import { formatThaiDateLong as fmtDateLong, formatDateTh as fmtDate } from "@/lib/ui/date";

// ─────────────────────────────────────────────────────────────
// DocDetailPage — WO 1.5 · หน้าเอกสาร 1 ใบ ใช้ร่วมกันทั้งฝั่งรายรับ+รายจ่าย (DESIGN-SPEC-V2 §5.3)
// อ้างเฟรม g4-invoice-detail.png (เดสก์ท็อป) + f14-m-doc-detail.png (มือถือ)
// แทนที่ src/app/.../docs/[docType]/[docId]/page.tsx (ฝั่งรายรับ) และ ExpenseDetail (ฝั่งรายจ่าย)
// ─────────────────────────────────────────────────────────────

/** T2c A3 ▸ ชนิดที่ยอดท้ายเป็น "จำนวนเงินรวมทั้งสิ้น" (ไม่ใช่ยอดที่ลูกค้าต้องชำระ) */
const GRAND_RECEIVED_TYPES = new Set<string>(["TAX_INVOICE", "RECEIPT", "DEPOSIT_RECEIPT", "CREDIT_NOTE", "DEBIT_NOTE"]);

function Hidden({ systemId, docType, id }: { systemId: string; docType: string; id: string }) {
  return (
    <>
      <input type="hidden" name="systemId" value={systemId} />
      <input type="hidden" name="docType" value={docType} />
      <input type="hidden" name="id" value={id} />
    </>
  );
}

const PO_TYPES: readonly AccountDocType[] = ["PURCHASE_ORDER", "ASSET_PURCHASE_ORDER"];
const ADJUST_RECEIVED_TYPES: readonly AccountDocType[] = ["CREDIT_NOTE_RECEIVED", "DEBIT_NOTE_RECEIVED"];
const REVENUE_PAYABLE_TYPES: readonly AccountDocType[] = ["INVOICE", "DEPOSIT_RECEIPT", "BILLING_NOTE", "DEBIT_NOTE"];
const EXPENSE_PAYABLE_TYPES: readonly AccountDocType[] = ["PURCHASE", "EXPENSE", "ASSET_PURCHASE", "DEPOSIT_PAYMENT", "COMBINED_PAYMENT"];
const DEPOSIT_TYPES: readonly AccountDocType[] = ["DEPOSIT_RECEIPT", "DEPOSIT_PAYMENT"];
const ACTIVE_STATUSES = new Set(["DRAFT", "VOIDED", "CANCELLED", "REJECTED"]);
// WO 1.9 — ชนิดที่เมนู ⋯ โชว์รายการ "เตือนชำระ" (ตรงกับ PAYMENT_REMINDER_TYPES ฝั่ง service)

function labelOf(dt: AccountDocType): string {
  return DOC_LABEL[dt] ?? EXP_DOC_LABEL[dt] ?? dt;
}

// §5.2 C: VAT ต่อบรรทัด — -1 = ยกเว้น (ไม่ใช่ 0%)
function vatLabel(vatRateBp: number): string {
  if (vatRateBp < 0) return "ยกเว้น";
  return `${vatRateBp / 100}%`;
}

// ─────────────────── ปุ่มดำหลัก + แถบปุ่มรอง ตามสถานะ (§5.3 "ปุ่มดำ action หลักตามสถานะ") ───────────────────
function ActionRow({
  data,
  systemId,
  side,
  base,
  editPath,
  vatRegistered,
  targets,
  perm,
  legalWarnings = [],
  cashSale = null,
  depositSettle = null,
  chain = null,
  selfPath = "",
}: {
  /** ACC T6 Job 0 ข้อ 2 (เลน 2) ▸ สายอนุมัติของร้านที่ยังไม่ครบ — ปุ่มหัวเอกสารชุดเดียวทำงานกับขั้นปัจจุบัน (ไม่มีแถวปุ่มที่สอง) */
  chain?: { nextStep: number | null; total: number; label: string; rejected: boolean; contentHash?: string | null } | null;
  selfPath?: string;
  /** ACC T2.4 — ใบรับมัดจำ: ข้อมูลก่อนคืน/ริบ (null = ไม่ใช่/ยังรับไม่ครบ) */
  depositSettle?: (NonNullable<Awaited<ReturnType<typeof depositSettlePreview>>> & { todayIso: string }) | null;
  /** T0.4 — คำเตือนกฎหมายของการออกเอกสารร่างนี้ (ช่องติ๊กยืนยันอยู่ในฟอร์มออกเอกสาร) */
  legalWarnings?: LegalWarning[];
  /** ACC T2.8 — ร่างใบเสร็จขายสด: ช่องทางรับเงินให้เลือกตอนออก (ใบเสร็จ = มีรายการรับเงินเสมอ) */
  cashSale?: { channels: { id: string; name: string; type: string }[]; defaultId: string | null; paidAt: string } | null;
  data: DocDetailData;
  systemId: string;
  side: "revenue" | "expense";
  base: string;
  editPath: string;
  vatRegistered: boolean;
  targets: AccountDocType[];
  /** WO 8.3 — ธงสิทธิ์ของผู้ใช้ปัจจุบัน (ปุ่มหาย = ไม่มีสิทธิ์ · action ก็ปฏิเสธด้วยกติกาเดียวกัน) */
  perm: AccountPermFlags;
}) {
  const dt = data.docType;
  const isPO = PO_TYPES.includes(dt);
  const isAdjustReceived = ADJUST_RECEIVED_TYPES.includes(dt);
  // ACC T6 Job 0 ข้อ 2 ▸ สายอนุมัติที่ยังเปิด: ร่าง (ไม่ใช่ PO) หรือ PO รออนุมัติ ◂
  const chainOpen = !!chain && ((isPO && data.status === "AWAITING_APPROVAL") || (!isPO && data.status === "DRAFT"));
  const chainHidden = (
    <>
      <input type="hidden" name="systemId" value={systemId} />
      <input type="hidden" name="docId" value={data.id} />
      <input type="hidden" name="back" value={selfPath} />
      {/* audit 1214 RV2 (SF3) ▸ ลายนิ้วมือของเนื้อหาที่ผู้อนุมัติเห็นบนหน้านี้ — ถูกแก้หลังเปิดหน้า = ปฏิเสธการกด ◂ */}
      <input type="hidden" name="contentHash" value={chain?.contentHash ?? ""} />
    </>
  );
  const canPay =
    perm.recordPayment &&
    (data.status === "AWAITING_PAYMENT" || data.status === "PARTIAL") &&
    (REVENUE_PAYABLE_TYPES.includes(dt) || EXPENSE_PAYABLE_TYPES.includes(dt));
  const canRefundDeposit = DEPOSIT_TYPES.includes(dt) && data.status === "AWAITING_DEDUCT";
  const hasTaxAlready = data.related.some((s) => s.kind === "TX" && s.doc);
  const canIssueTax = targets.includes("TAX_INVOICE") && !hasTaxAlready;

  let primary: React.ReactNode = null;

  if (data.status === "DRAFT" && (dt as string) === "GOODS_RECEIPT") {
    // ACC merge ▸ ใบรับสินค้าออกได้ทางเดียว = ปุ่ม "ออกใบรับสินค้า (รับเข้าคลัง)" ในบล็อกใบรับสินค้า (ลงสต็อก + Dr สินค้า/Cr 2150)
    //   เดิมหัวเอกสารแสดง "บันทึก/ตั้งเจ้าหนี้" ของฝั่งรายจ่าย ⇒ ออกผ่านทางค่าใช้จ่าย (ตั้งเจ้าหนี้ผิด) ◂
    primary = null;
  } else if (data.status === "DRAFT" && !isPO && !perm.issue) {
    // audit 1214 H-10 — ไม่มีสิทธิ์ออกเอกสาร: ไม่แสดงปุ่มที่กดแล้วถูกปฏิเสธ · บอกเหตุผลแทน (BLUEPRINT §0.3 ข้อ 9 ห้ามซ่อนเงียบ)
    primary = (
      <p className="text-sm text-[color:var(--color-muted)]" data-testid="doc-no-issue">
        ร่างนี้รอผู้มีสิทธิ์อนุมัติออกเอกสาร — บัญชีของคุณแก้ไขร่างได้ แต่ออกเอกสารไม่ได้
      </p>
    );
  } else if (data.status === "DRAFT") {
    primary = isPO ? (
      <form action={submitApprovalAction}>
        <Hidden systemId={systemId} docType={dt} id={data.id} />
        <SubmitButton className="w-full h-11 md:h-9 md:w-auto">ส่งอนุมัติ</SubmitButton>
      </form>
    ) : side === "expense" ? (
      <form action={issueExpenseDocAction} className={legalWarnings.length ? "flex flex-col gap-2" : undefined}>
        <Hidden systemId={systemId} docType={dt} id={data.id} />
        <LegalWarnings warnings={legalWarnings} ackName="ack" testId="doc-legal-warnings" />
        <SubmitButton className="w-full h-11 md:h-9 md:w-auto">{isAdjustReceived ? "บันทึก" : "บันทึก/ตั้งเจ้าหนี้"}</SubmitButton>
      </form>
    ) : (
      <form action={issueDocumentAction} className={legalWarnings.length || cashSale ? "flex flex-col gap-2" : undefined}>
        <Hidden systemId={systemId} docType={dt} id={data.id} />
        <LegalWarnings warnings={legalWarnings} ackName="ack" testId="doc-legal-warnings" />
        {cashSale && (
          <div className="flex flex-col gap-2 rounded-md border p-3 text-sm" data-testid="cash-sale-payment">
            <span className="font-medium">รับเงินตามใบเสร็จนี้ <MoneyText satang={data.grandTotal} decimals /></span>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2">
                <span className="whitespace-nowrap text-xs text-[color:var(--color-muted)]">วันที่รับเงิน</span>
                <span className="w-40"><DateInput name="payPaidAt" defaultValue={cashSale.paidAt} testId="cash-sale-date" /></span>
              </label>
              <label className="flex items-center gap-2">
                <span className="whitespace-nowrap text-xs text-[color:var(--color-muted)]">รับเข้าบัญชี</span>
                <select name="payFinanceId" defaultValue={cashSale.defaultId ?? ""} className="input h-9" data-testid="cash-sale-finance">
                  {cashSale.defaultId === null && <option value="">เงินสด (ตามผังบัญชี)</option>}
                  {cashSale.channels.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </label>
            </div>
            <span className="text-xs text-[color:var(--color-muted)]">ระบบบันทึกรายการรับเงินพร้อมการออกใบเสร็จ — หัวเอกสาร แท็บการชำระ และบัญชีตรงกัน</span>
          </div>
        )}
        <SubmitButton className="w-full h-11 md:h-9 md:w-auto">{cashSale ? "รับเงินและออกใบเสร็จ" : "ออกเอกสาร"}</SubmitButton>
      </form>
    );
  } else if (dt === "QUOTATION" && data.status === "AWAITING_ACCEPT") {
    primary = (
      <form action={quotationResponseAction}>
        <Hidden systemId={systemId} docType={dt} id={data.id} />
        <input type="hidden" name="accepted" value="1" />
        <SubmitButton className="w-full h-11 md:h-9 md:w-auto">ลูกค้ายอมรับ</SubmitButton>
      </form>
    );
  } else if (isPO && data.status === "AWAITING_APPROVAL" && !perm.approve) {
    primary = (
      <p className="text-sm text-[color:var(--color-muted)]" data-testid="doc-no-approve">
        ใบสั่งซื้อนี้รอผู้มีสิทธิ์อนุมัติ
      </p>
    );
  } else if (isPO && data.status === "AWAITING_APPROVAL") {
    primary = (
      <form action={approvePOAction}>
        <Hidden systemId={systemId} docType={dt} id={data.id} />
        <SubmitButton className="w-full h-11 md:h-9 md:w-auto">อนุมัติ</SubmitButton>
      </form>
    );
  } else if (isPO && data.status === "APPROVED") {
    primary = (
      <form action={convertPOAction}>
        <Hidden systemId={systemId} docType={dt} id={data.id} />
        <SubmitButton className="w-full h-11 md:h-9 md:w-auto">แปลงเป็น{dt === "ASSET_PURCHASE_ORDER" ? "ซื้อสินทรัพย์" : "บันทึกซื้อ"}</SubmitButton>
      </form>
    );
  } else if (dt === "QUOTATION" && data.status === "ACCEPTED" && targets.length > 0) {
    // §9.3: ใบเสนอราคาที่ลูกค้ายอมรับแล้ว → ปุ่มหลัก = ปลายทางเริ่มต้นตามนโยบาย (ใบแจ้งหนี้ หรือ ใบรับเงินมัดจำ)
    //   ACCOUNT-FIX A1: เดิมเป็นลิงก์ `docs/<ชนิดปลายทาง>/<id ใบเสนอราคา>` → 404 เพราะชนิดไม่ตรง
    //   ⇒ ยิง convertDocumentAction (สร้างร่างใบปลายทาง แล้วพาไปหน้าร่างนั้น) · SubmitButton กันกดซ้ำ
    primary = (
      <form action={convertDocumentAction} data-testid="btn-convert-qt">
        <Hidden systemId={systemId} docType={dt} id={data.id} />
        <input type="hidden" name="toDocType" value={targets[0]} />
        <SubmitButton className="w-full h-11 md:h-9 md:w-auto" pendingText="กำลังสร้างร่าง…">
          แปลงเป็น{DOC_LABEL[targets[0]] ?? targets[0]}
        </SubmitButton>
      </form>
    );
  } else if (dt === "PURCHASE_TAX_INVOICE" && data.status === "AWAITING_RECEIVE") {
    // ACC T1.5 — รับใบกำกับต้องกรอกวันที่ในใบ/วันที่ลงภาษีซื้อ ⇒ ปุ่มหลักพาไปฟอร์มในแผงภาษีซื้อ (InputVatPanel)
    primary = (
      <a href="#input-vat-panel" className="btn btn-primary h-11 w-full text-sm md:h-9 md:w-auto" data-testid="btn-ptx-receive">
        รับใบกำกับแล้ว
      </a>
    );
  } else if (canPay && isGroupDocType(dt)) {
    // WO 1.7 §5.2 K — เอกสารกลุ่ม: 1 ครั้ง = กระจายลงใบลูกทุกใบ (แผงคนละตัวกับ §5.2 F)
    primary = (
      <GroupPaymentPanel
        systemId={systemId}
        docId={data.id}
        triggerLabel={groupDefOf(dt)?.texts.payAction ?? "รับชำระ"}
        triggerClassName="btn btn-primary h-11 w-full text-sm md:h-9 md:w-auto"
      />
    );
  } else if (canPay) {
    primary = (
      <PaymentPanel
        systemId={systemId}
        docId={data.id}
        triggerLabel={side === "expense" ? "บันทึกจ่าย" : "รับชำระ"}
        triggerClassName="btn btn-primary h-11 w-full text-sm md:h-9 md:w-auto"
        autoOpenOnQuery
      />
    );
  } else if (canRefundDeposit && dt === "DEPOSIT_RECEIPT" && depositSettle && !depositSettle.forfeited && depositSettle.gross > 0) {
    // ACC T2.4 ▸ ใบรับมัดจำ: มีใบกำกับ = ใบลดหนี้อ้างใบกำกับ (ใบเดิมคงอยู่) · ไม่มี = ยกเลิกใบ + กลับรายการ (เดิม) ◂
    primary = (
      <DepositSettleDialog
        action={refundDepositFormAction}
        fields={{ systemId, docType: dt, id: data.id }}
        triggerLabel="คืนมัดจำ"
        triggerClassName="btn btn-primary h-11 w-full text-sm md:h-9 md:w-auto"
        title="คืนเงินมัดจำใบนี้?"
        detail={
          depositSettle.taxInvoiceNo
            ? `ออกใบลดหนี้อ้างใบกำกับภาษีเลขที่ ${depositSettle.taxInvoiceNo} ยอด ฿${(depositSettle.gross / 100).toLocaleString("th-TH", { minimumFractionDigits: 2 })} (ส่วนที่ยังไม่ได้หัก) และจ่ายเงินคืนจากบัญชีที่รับมัดจำ — ใบรับมัดจำและใบกำกับเดิมคงอยู่`
            : "ระบบจะกลับรายการบัญชีของใบมัดจำทั้งใบและปิดใบนี้เป็นยกเลิก"
        }
        confirmLabel="ยืนยันคืนมัดจำ"
        reasonLabel="เหตุผลการคืนมัดจำ"
        todayIso={depositSettle.todayIso}
        warnings={depositSettle.refundWarnings}
        danger
        testId="deposit-refund"
      />
    );
  } else if (canRefundDeposit) {
    primary = (
      <ConfirmDialog
        action={refundDepositFormAction}
        fields={{ systemId, docType: dt, id: data.id }}
        reasonField={{ name: "reason", label: dt === "DEPOSIT_RECEIPT" ? "เหตุผลการคืนมัดจำ" : "เหตุผลการรับคืนมัดจำ" }}
        triggerLabel="คืนมัดจำ"
        triggerClassName="btn btn-primary h-11 w-full text-sm md:h-9 md:w-auto"
        title={dt === "DEPOSIT_RECEIPT" ? "คืนเงินมัดจำใบนี้?" : "รับเงินมัดจำคืนจากผู้ขาย?"}
        detail="ระบบจะกลับรายการบัญชีของใบมัดจำทั้งใบและปิดใบนี้เป็นยกเลิก"
        confirmLabel="ยืนยันคืนมัดจำ"
        danger
      />
    );
  } else if (canIssueTax) {
    primary = (
      <form action={convertDocumentAction}>
        <Hidden systemId={systemId} docType={dt} id={data.id} />
        <input type="hidden" name="toDocType" value="TAX_INVOICE" />
        <SubmitButton className="w-full h-11 md:h-9 md:w-auto">ออกใบกำกับ</SubmitButton>
      </form>
    );
  }

  if (chainOpen && chain) {
    primary = chain.rejected ? (
      <form action={chainSubmitAction}>
        {chainHidden}
        <SubmitButton className="w-full h-11 md:h-9 md:w-auto" data-testid="chain-resubmit">ส่งอนุมัติใหม่</SubmitButton>
      </form>
    ) : (
      <form action={chainDecideAction}>
        {chainHidden}
        <input type="hidden" name="decision" value="APPROVE" />
        <SubmitButton className="w-full h-11 md:h-9 md:w-auto" data-testid="chain-approve">
          อนุมัติขั้นที่ {chain.nextStep} จาก {chain.total}
        </SubmitButton>
      </form>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div data-testid="btn-primary-action" className="w-full md:w-auto">
        {primary}
      </div>
      {data.status === "DRAFT" && (
        <Link href={editPath} className="btn btn-ghost text-sm">
          แก้ไข
        </Link>
      )}
      {dt === "DEPOSIT_RECEIPT" && perm.void && depositSettle && !depositSettle.forfeited && depositSettle.gross > 0 && (
        <DepositSettleDialog
          action={forfeitDepositFormAction}
          fields={{ systemId, docType: dt, id: data.id }}
          triggerLabel="ริบมัดจำ"
          title="ริบเงินมัดจำใบนี้?"
          detail={
            depositSettle.taxInvoiceNo && depositSettle.forfeitMode === "KEEP_VAT"
              ? `เงินมัดจำส่วนที่ยังไม่ได้หัก ฿${(depositSettle.gross / 100).toLocaleString("th-TH", { minimumFractionDigits: 2 })} — ฐาน ฿${(depositSettle.base / 100).toLocaleString("th-TH", { minimumFractionDigits: 2 })} เป็นรายได้อื่น (ค่าเสียหาย) · ไม่ออกใบลดหนี้ ภาษีขาย ฿${(depositSettle.vat / 100).toLocaleString("th-TH", { minimumFractionDigits: 2 })} คงไว้ (ค่าตั้งของร้าน)`
              : `เงินมัดจำส่วนที่ยังไม่ได้หัก ฿${(depositSettle.gross / 100).toLocaleString("th-TH", { minimumFractionDigits: 2 })} จะเป็นรายได้อื่น (ค่าเสียหาย) — ${depositSettle.taxInvoiceNo ? "ร้านตั้งให้ออกใบลดหนี้อ้างใบกำกับ" : "ใบนี้ไม่มีใบกำกับภาษี"}`
          }
          confirmLabel="ยืนยันริบมัดจำ"
          reasonLabel="เหตุผล (เช่น ลูกค้ายกเลิกการจอง)"
          todayIso={depositSettle.todayIso}
          warnings={depositSettle.forfeitWarnings}
          danger
          testId="deposit-forfeit"
        />
      )}
      {dt === "QUOTATION" && data.status === "AWAITING_ACCEPT" && (
        <form action={quotationResponseAction}>
          <Hidden systemId={systemId} docType={dt} id={data.id} />
          <input type="hidden" name="accepted" value="0" />
          <SubmitButton variant="ghost">ปฏิเสธ</SubmitButton>
        </form>
      )}
      {chainOpen && chain && !chain.rejected && (
        <ConfirmDialog
          action={chainDecideAction}
          fields={{ systemId, docId: data.id, back: selfPath, decision: "REJECT", contentHash: chain.contentHash ?? "" }}
          reasonField={{ name: "note", label: "เหตุผลที่ไม่อนุมัติ (ผู้สร้างแก้แล้วส่งอนุมัติใหม่ได้)" }}
          triggerLabel={`ไม่อนุมัติขั้นที่ ${chain.nextStep}`}
          triggerClassName="btn btn-ghost text-sm text-[color:var(--color-danger)]"
          title={`ไม่อนุมัติขั้นที่ ${chain.nextStep} (${chain.label})?`}
          detail="เอกสารถูกตีกลับในสายอนุมัติ — แก้แล้วส่งอนุมัติใหม่ได้"
          confirmLabel="ยืนยันไม่อนุมัติ"
          danger
          testId="chain-reject"
        />
      )}
      {isPO && data.status === "AWAITING_APPROVAL" && !(chainOpen && chain && !chain.rejected) && perm.approve && (
        <ConfirmDialog
          action={rejectPOAction}
          fields={{ systemId, docType: dt, id: data.id }}
          reasonField={{ name: "reason", label: "เหตุผลไม่อนุมัติ" }}
          triggerLabel="ไม่อนุมัติ"
          triggerClassName="btn btn-ghost text-sm text-[color:var(--color-danger)]"
          title="ไม่อนุมัติใบสั่งซื้อนี้?"
          detail="ใบสั่งซื้อจะถูกปฏิเสธและนำไปทำรายการต่อไม่ได้"
          confirmLabel="ยืนยันไม่อนุมัติ"
          danger
          testId="reject-po"
        />
      )}
      {dt === "TAX_INVOICE" && data.status === "ISSUED" && !data.replacedById && data.docSource !== "DORM" && perm.issue && perm.void && (
        // ACC T2.2 — ใบกำกับที่ผิด: ยกเลิกและออกแทน (เลขใหม่ · วันที่เดิม · หมายเหตุอ้างเลขเดิม) · ยอดผิดเพราะลด/เพิ่มราคา ใช้ใบลดหนี้/เพิ่มหนี้
        <details className="w-full" data-testid="replace-tax-invoice">
          <summary className="btn btn-ghost cursor-pointer text-sm">ยกเลิกและออกแทน</summary>
          <form action={replaceTaxInvoiceAction} className="mt-2 flex flex-col gap-2 rounded-md border p-3 text-sm">
            <Hidden systemId={systemId} docType={dt} id={data.id} />
            <input type="hidden" name="key" value={`rp-${data.id}-${data.docNo ?? ""}`} />
            <p className="text-xs text-[color:var(--color-muted)]">
              ใบนี้จะถูกยกเลิก (เก็บไว้พร้อมเหตุผล) และออกฉบับใหม่ <b>เลขที่ใหม่</b> ลงวันที่เดิม {fmtDate(data.issueDate)} พร้อมหมายเหตุอ้างเลขที่ {data.docNo ?? "-"} · ยอดเงินคงเดิม
            </p>
            <label className="flex flex-col gap-1">
              <span className="text-xs text-[color:var(--color-muted)]">เหตุผล (พิมพ์ในหมายเหตุของใบใหม่และรายงานภาษีขาย)</span>
              <input name="reason" required maxLength={300} className="input h-9" data-testid="replace-reason" />
            </label>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              <label className="flex flex-col gap-1"><span className="text-xs text-[color:var(--color-muted)]">ชื่อผู้ซื้อ</span><input name="buyerName" defaultValue={data.buyerSnapshot?.name ?? ""} className="input h-9" data-testid="replace-buyer-name" /></label>
              <label className="flex flex-col gap-1"><span className="text-xs text-[color:var(--color-muted)]">เลขผู้เสียภาษีผู้ซื้อ</span><input name="buyerTaxId" defaultValue={data.buyerSnapshot?.taxId ?? ""} className="input h-9" /></label>
              <label className="flex flex-col gap-1"><span className="text-xs text-[color:var(--color-muted)]">สาขา (00000 = สำนักงานใหญ่)</span><input name="buyerBranchCode" defaultValue={data.buyerSnapshot?.branchCode ?? ""} className="input h-9" /></label>
              <label className="flex flex-col gap-1"><span className="text-xs text-[color:var(--color-muted)]">ที่อยู่ผู้ซื้อ</span><input name="buyerAddress" defaultValue={data.buyerSnapshot?.address ?? ""} className="input h-9" /></label>
            </div>
            <LegalWarnings warnings={[legalWarning("TAX_INVOICE_REPLACE", { oldNo: data.docNo ?? "-", oldDate: fmtDate(data.issueDate), newDate: fmtDate(data.issueDate) })]} ackName="ack" testId="replace-legal" />
            <SubmitButton className="h-11 md:h-9 md:w-auto">ยกเลิกและออกฉบับใหม่แทน</SubmitButton>
          </form>
        </details>
      )}
      {dt === "ASSET_PURCHASE" &&
        (data.status === "AWAITING_PAYMENT" || data.status === "PARTIAL" || data.status === "PAID") && (
          <form action={markAssetReceivedAction}>
            <Hidden systemId={systemId} docType={dt} id={data.id} />
            <SubmitButton variant="ghost">รับใบเสร็จแล้ว</SubmitButton>
          </form>
        )}
    </div>
  );
}

// Fable QC WO 1.5 รอบ 1: "ยกเลิกร่าง/ยกเลิกเอกสาร" ห้ามอยู่ข้างปุ่มดำหลัก — ย้ายเข้าเมนู "⋯" (รายการสุดท้าย)
function dangerMenuItemFor(data: DocDetailData, systemId: string, side: "revenue" | "expense"): DangerMenuItem | undefined {
  const dt = data.docType;
  const voidAction = side === "expense" ? voidExpenseDocAction : voidDocumentAction;
  if (data.status === "DRAFT") {
    return {
      // WO 9.4 §0.3 ข้อ 8 — ร่างไม่เคยลง GL ⇒ ยกเลิกแล้ว "เลิกทำ" คืนสภาพเดิมได้สะอาด 100% ภายใน 5 นาที
      // (redirect+`?undo=` เพราะ DocDetailPage เป็น server component — ส่ง client closure ลง DocMoreMenu ตรง ๆ ไม่ได้)
      action: cancelDraftFormAction,
      fields: { systemId, docType: dt, id: data.id },
      triggerLabel: "ยกเลิกร่าง",
      title: "ยกเลิกร่างนี้?",
      detail: "ร่างเอกสารจะถูกยกเลิก — เลิกทำได้ภายใน 5 นาทีหลังกด",
      confirmLabel: "ยืนยันยกเลิก",
    };
  }
  if (!ACTIVE_STATUSES.has(data.status)) {
    return {
      action: voidAction,
      fields: { systemId, docType: dt, id: data.id },
      reasonField: { name: "reason", label: "เหตุผลการยกเลิก", required: true }, // ACC T4.4 (G2) ◂
      triggerLabel: "ยกเลิกเอกสาร",
      title: "ยกเลิกเอกสารนี้?",
      detail: "เอกสารจะถูกยกเลิก แก้ไขไม่ได้ และต้องออกใหม่เท่านั้น",
      confirmLabel: "ยืนยันยกเลิก",
    };
  }
  return undefined;
}

// ─────────────────── "⋯" ทำรายการ (§3) — แปลงเอกสารที่ยังทำได้จริง + placeholder "เร็ว ๆ นี้" ───────────────────
// WO 1.6 §5.2 J — เอกสารต้นทางที่ "ออกใบลดหนี้/เพิ่มหนี้" ได้จริง (สถานะที่ไม่ใช่ร่าง/ยกเลิก)
const CN_DN_SOURCE_TYPES: readonly AccountDocType[] = ["INVOICE", "RECEIPT", "TAX_INVOICE"];
const CNR_DNR_SOURCE_TYPES: readonly AccountDocType[] = ["PURCHASE", "EXPENSE"];

function moreActionsFor(data: DocDetailData, base: string, targets: AccountDocType[], systemId: string, detailPath: string, held = false): RowActionItem[] {
  const dt = data.docType;
  const items: RowActionItem[] = [];
  const wizard = (adjustType: AccountDocType) => `${editorNewPath(base, adjustType)}?ref=${data.id}`;

  for (const t of targets) {
    if (t === "TAX_INVOICE" && data.related.some((s) => s.kind === "TX" && s.doc)) continue;
    // WO 1.6: CN/DN ไม่ใช่ "แปลง" ตรง ๆ อีกต่อไป — ข้ามที่นี่ (เติมทีเดียวรวม RE/TX ด้านล่าง แหล่งเดียว กัน href พังแบบเดิม
    // ที่เคยชี้ `docs/CREDIT_NOTE/<id ของใบต้นทาง>` ซึ่งไม่มีเอกสารนั้นจริง — CONVERT_MAP มี CN/DN แค่จาก INVOICE เท่านั้น)
    if (t === "CREDIT_NOTE" || t === "DEBIT_NOTE") continue;
    // ACCOUNT-FIX A1: เดิม href `docs/<ชนิดปลายทาง>/<id ใบต้นทาง>` → 404 · ตอนนี้ส่งฟอร์มไป convertDocumentAction
    //   (สร้างร่างใบปลายทาง + relation แล้ว redirect ไปหน้าร่าง) — ทางเดียวกับปุ่ม "ออกใบกำกับ"
    items.push({
      label: t === "TAX_INVOICE" ? "ออกใบกำกับภาษี" : `แปลงเป็น${labelOf(t)}`,
      submit: {
        action: convertDocumentAction,
        fields: { systemId, docType: dt, id: data.id, toDocType: t },
      },
    });
  }
  // WO 1.6 §5.2 J — deep-link เข้า wizard ขั้น ② โดยเลือกเอกสารนี้อ้างอิงไว้ล่วงหน้า (`?ref=<id>`)
  //   ฝั่งขาย: ออกใบลดหนี้/เพิ่มหนี้จาก IV/RE/TX · ฝั่งซื้อ: บันทึกรับใบลดหนี้/เพิ่มหนี้จาก PUR/EXP (`targets` ฝั่งนี้ว่างเสมอ)
  if (!ACTIVE_STATUSES.has(data.status)) {
    if (CN_DN_SOURCE_TYPES.includes(dt)) {
      items.push(
        { label: "ออกใบลดหนี้", href: wizard("CREDIT_NOTE") },
        { label: "ออกใบเพิ่มหนี้", href: wizard("DEBIT_NOTE") },
      );
    }
    if (CNR_DNR_SOURCE_TYPES.includes(dt)) {
      items.push(
        { label: "บันทึกรับใบลดหนี้", href: wizard("CREDIT_NOTE_RECEIVED") },
        { label: "บันทึกรับใบเพิ่มหนี้", href: wizard("DEBIT_NOTE_RECEIVED") },
      );
    }
  }
  // ACCOUNT-FIX A7 — "ส่งอีเมล" เอาออก (ยังไม่มีระบบส่งเอกสารทางอีเมล · ledger "ค้าง")

  // WO 1.9 §5.3 — "เตือนชำระ" ส่งอีเมลถึงลูกค้าจริง (IV/BN/DN ที่ยังค้างชำระ)
  //   ไม่มีอีเมล / ไม่มียอดค้าง → รายการยังอยู่ในเมนูแต่กดไม่ได้ **พร้อมเหตุผลไทย**
  //   (ห้ามซ่อนทิ้ง — ผู้ใช้ต้องรู้ว่าต้องไปเติมอีเมลที่ผู้ติดต่อ ไม่ใช่หาปุ่มไม่เจอ)
  // ACC T6.1 (เลน 2) ▸ "เตือนชำระ" ย้ายไปเมนู "ส่ง ▾ › ส่งถึงลูกค้า" (อีเมล/LINE · บันทึกการส่ง) — ไม่มีปุ่มซ้ำในเมนูนี้ ◂

  // WO 1.9 §0.3 ข้อ 7 — "ตั้งเป็นเอกสารประจำ" จากเอกสารที่ออกแล้ว (เติมแม่แบบให้ล่วงหน้า)
  if (isRecurringDocType(dt) && !ACTIVE_STATUSES.has(data.status)) {
    items.push({ label: "ตั้งเป็นเอกสารประจำ", href: `${base}/recurring/new?from=${data.id}` });
  }

  // ACC T7.9 ▸ พักการตามหนี้ (แทนป้าย "โต้แย้ง") — ยังไม่พัก = เปิดฟอร์มเหตุผล · พักอยู่ = เลิกพัก (แถบบนหน้ามีปุ่มเดียวกัน) ◂
  if (collectionHoldEligible(dt, data.status) && !held) {
    items.push({ label: "พักการตามหนี้…", href: `${detailPath}#${COLLECTION_HOLD_ANCHOR}` });
  } else if (held) {
    items.push({ label: "เลิกพักการตามหนี้", submit: { action: setCollectionHoldAction, fields: { systemId, id: data.id, hold: "0", backTo: detailPath } } });
  }

  if (dt === "INVOICE") {
    // WO 1.7: ลิงก์จริงเข้าฟอร์มใบวางบิลรวมพร้อมติ๊กใบนี้ไว้ให้ — ใบที่อยู่ในใบวางบิลแล้วไม่โชว์ซ้ำ
    if (!data.groupChip && (data.status === "AWAITING_PAYMENT" || data.status === "PARTIAL")) {
      items.push({ label: "ใส่ในใบวางบิล", href: `${editorNewPath(base, "BILLING_NOTE")}?ids=${data.id}` });
    }
  }
  if ((dt === "PURCHASE" || dt === "EXPENSE" || dt === "DEBIT_NOTE_RECEIVED" || dt === "DEPOSIT_PAYMENT") &&
      !data.groupChip && (data.status === "AWAITING_PAYMENT" || data.status === "PARTIAL")) {
    items.push({ label: "ใส่ในใบรวมจ่าย", href: `${base}/combined-payment/new?ids=${data.id}` });
  }
  // ACCOUNT-FIX A7 — "คัดลอก" = ร่างใหม่ชนิดเดียวกันจากใบนี้ (ผู้ติดต่อ/รายการ/หมายเหตุ · วันที่และเลขที่ใหม่) ผ่านฟอร์มสร้างเอกสารเดิม
  if (canCreateDirect(dt) && !isGroupDocType(dt) && !isAdjustType(dt)) {
    items.push({ label: "คัดลอกเป็นร่างใหม่", href: `${editorNewPath(base, dt)}?copy=${data.id}`, sepBefore: true });
  }
  return items;
}

// ─────────────────── แถบเอกสารที่เกี่ยวข้อง ───────────────────
function RelatedChip({ slot, base }: { slot: RelatedSlot; base: string }) {
  const testId = `related-${slot.kind}`;
  if (!slot.doc) {
    return (
      <span
        data-testid={testId}
        className="inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs text-[color:var(--color-muted)]"
        style={{ borderColor: "var(--color-line)" }}
      >
        {slot.label} —
      </span>
    );
  }
  const href = editorDetailPath(base, slot.doc.docType, slot.doc.id);
  const tone = accountTone(slot.doc.status);
  return (
    <Link
      href={href}
      data-testid={testId}
      className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs"
      style={{ borderColor: "var(--color-line)" }}
    >
      {slot.label} {slot.doc.docNo ?? "(ร่าง)"}
      {slot.doc.status === "PARTIAL" && <span className="text-[color:var(--color-accent)]">บางส่วน</span>}
      {tone === "strong" && <span aria-hidden>✓</span>}
    </Link>
  );
}

// ─────────────────── แท็บเนื้อหา ───────────────────
type TabKey = "detail" | "payments" | "gl" | "attachments" | "history";
const TABS: { key: TabKey; label: (n: number) => string }[] = [
  { key: "detail", label: () => "รายละเอียด" },
  { key: "payments", label: (n) => `การชำระเงิน${n ? ` ${n}` : ""}` },
  { key: "gl", label: () => "บัญชี" },
  { key: "attachments", label: (n) => `ไฟล์แนบ${n ? ` ${n}` : ""}` },
  { key: "history", label: () => "ประวัติ" },
];

function JvTable({ entries, testPrefix }: { entries: JvEntryView[]; testPrefix: string }) {
  if (entries.length === 0) {
    return <p className="text-sm text-[color:var(--color-muted)]">ยังไม่มีรายการบัญชีสำหรับเอกสารนี้</p>;
  }
  let n = 0;
  return (
    <div className="flex flex-col gap-4">
      {entries.map((e) => (
        <div key={e.id} className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-xs text-[color:var(--color-muted)]">
            <span>
              {e.docNo} · {fmtDate(e.date)} {e.memo ? `· ${e.memo}` : ""}
              {e.status === "REVERSED" && " · กลับรายการแล้ว"}
              {e.needsReview && " · ⚑ ต้องตรวจ"}
            </span>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-[color:var(--color-muted)]">
                <th className="py-1.5 font-normal">บัญชี</th>
                <th className="py-1.5 text-right font-normal">เดบิต</th>
                <th className="py-1.5 text-right font-normal">เครดิต</th>
              </tr>
            </thead>
            <tbody>
              {e.lines.map((l) => {
                n += 1;
                return (
                  <tr key={l.id} className="border-b last:border-0" data-testid={`${testPrefix}-${n}`}>
                    <td className="py-1.5">
                      {l.accountCode} · {l.accountName}
                    </td>
                    <td className="py-1.5 text-right tabular-nums">{l.debit > 0 ? <MoneyText satang={l.debit} decimals /> : "—"}</td>
                    <td className="py-1.5 text-right tabular-nums">{l.credit > 0 ? <MoneyText satang={l.credit} decimals /> : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}

// WO 1.7 §5.2 K — ตาราง "เอกสารในกลุ่ม" ของ BN/CP (แทนตารางสินค้า/บริการ)
// แต่ละแถว = ใบลูก 1 ใบ พร้อมยอดค้างและสถานะปัจจุบัน (คลิกเข้าเอกสารนั้นได้)
function GroupChildrenTable({ data, base }: { data: DocDetailData; base: string }) {
  const rows = data.groupChildren ?? [];
  const label = groupDefOf(data.docType)?.texts.childrenTitle ?? "เอกสารในกลุ่ม";
  const outstandingLabel = groupDefOf(data.docType)?.texts.outstandingLabel ?? "ค้างชำระ";
  const sumOutstanding = rows.reduce((s, r) => s + r.outstanding, 0);
  return (
    <div className="card overflow-x-auto" data-testid="group-children">
      <h3 className="mb-2 text-sm font-semibold">
        {label} <span data-testid="group-children-count">{rows.length}</span> ใบ
      </h3>
      {/* colgroup กำหนดความกว้างต่อคอลัมน์ชัดเจน — กัน "ค้างชำระ" กับ "สถานะ" ชนกัน
          (บั๊กที่ Fable เจอตอน QC ภาพจริง: "฿92,448.00รอชำระเงิน") · แบบเดียวกับ wizard ขั้น ① */}
      <table className="w-full min-w-[640px] table-fixed text-sm" data-testid="group-table">
        <colgroup>
          <col style={{ width: 170 }} />
          <col style={{ width: 100 }} />
          <col style={{ width: 110 }} />
          <col style={{ width: 130 }} />
          <col style={{ width: 130 }} />
          <col style={{ width: 130 }} />
        </colgroup>
        <thead>
          <tr className="border-b text-left text-xs text-[color:var(--color-muted)]">
            <th className="py-2 pr-3 font-normal">เลขที่</th>
            <th className="py-2 pr-3 font-normal">วันที่</th>
            <th className="py-2 pr-3 font-normal">ครบกำหนด</th>
            <th className="py-2 pr-3 text-right font-normal">มูลค่า</th>
            <th className="py-2 pr-4 text-right font-normal">{outstandingLabel}</th>
            <th className="py-2 pl-1 font-normal">สถานะ</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b last:border-0" data-testid={`group-child-${r.docNo ?? r.id}`}>
              <td className="py-2 pr-3">
                <Link href={editorDetailPath(base, r.docType, r.id)} className="font-medium underline">
                  {r.docNo ?? "(ร่าง)"}
                </Link>
                <span className="block truncate text-xs text-[color:var(--color-muted)]">{r.docLabel}</span>
              </td>
              <td className="py-2 pr-3 whitespace-nowrap">{fmtDate(r.issueDate)}</td>
              <td className="py-2 pr-3 whitespace-nowrap">{r.dueDate ? fmtDate(r.dueDate) : "—"}</td>
              <td className="py-2 pr-3 text-right tabular-nums whitespace-nowrap">
                <MoneyText satang={r.grandTotal} decimals />
              </td>
              <td className="py-2 pr-4 text-right tabular-nums font-medium whitespace-nowrap">
                <MoneyText satang={r.outstanding} decimals />
              </td>
              <td className="py-2 pl-1 truncate">{r.statusLabel}</td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={6} className="py-4 text-center text-[color:var(--color-muted)]">
                ไม่มีเอกสารในกลุ่มนี้
              </td>
            </tr>
          )}
        </tbody>
      </table>
      <div className="mt-3 ml-auto flex w-full max-w-xs flex-col gap-1 text-sm">
        <TotalRow label="รวมยอดกลุ่ม" satang={data.grandTotal} />
        <div className="flex w-full justify-between border-t pt-1 font-semibold">
          <span>{outstandingLabel}</span>
          <span data-testid="group-children-outstanding">
            <MoneyText satang={sumOutstanding} decimals />
          </span>
        </div>
      </div>
    </div>
  );
}

function DetailTab({ data, vatRegistered, base }: { data: DocDetailData; vatRegistered: boolean; base: string }) {
  // ACC T2 (lane 1 · Job A3) ▸ ใบกำกับภาษีซื้อ = ทะเบียนภาษีซื้อ: บรรทัดของมันคือ "ยอดภาษีซื้อ" (ไม่ใช่มูลค่าก่อนภาษี)
  //   และหัวเอกสารเก็บ subTotal 0 · vatAmount = grandTotal = ภาษีซื้อ ⇒ เดิมโชว์ "ก่อนภาษี ฿210" คู่ "รวมเป็นเงิน ฿0" ขัดกันเอง
  //   ⇒ หัวคอลัมน์/ยอดรวมของชนิดนี้พูดเป็น "ภาษีซื้อ" และไม่โชว์ "รวมเป็นเงิน"/"ยอดที่ต้องชำระ" (ไม่มีอะไรต้องจ่ายในใบนี้) ◂
  const isPtx = data.docType === "PURCHASE_TAX_INVOICE";
  return (
    <div className="flex flex-col gap-4">
      <div className="card text-sm">
        <div className="text-xs text-[color:var(--color-muted)]">ผู้ติดต่อ</div>
        <div className="font-medium">{data.contact?.name ?? "ไม่ระบุ"}</div>
        {/* ACCOUNT-FIX B2 — ข้อมูลผู้ซื้อตามที่พิมพ์บนเอกสาร (snapshot): เลขภาษี · สาขา · ที่อยู่ */}
        {(data.buyerSnapshot?.taxId || data.contact?.taxId) && (
          <div className="text-xs text-[color:var(--color-muted)]" data-testid="detail-buyer-taxid">
            เลขประจำตัวผู้เสียภาษี {data.buyerSnapshot?.taxId || data.contact?.taxId}
            {data.buyerSnapshot?.branchCode ? ` · ${data.buyerSnapshot.branchCode === "00000" ? "สำนักงานใหญ่" : `สาขาที่ ${data.buyerSnapshot.branchCode}`}` : ""}
          </div>
        )}
        {data.buyerSnapshot?.address && (
          <div className="text-xs text-[color:var(--color-muted)]" data-testid="detail-buyer-address">
            {data.buyerSnapshot.address}
          </div>
        )}
        {/* ACC T2.9 ▸ ผู้ขายที่พิมพ์บนเอกสาร = ค่าที่ตรึงไว้ตอนออก (แก้ค่าตั้งกิจการภายหลัง ใบนี้ไม่เปลี่ยน) ◂ */}
        {data.seller && (
          <div className="mt-2 border-t pt-2 text-xs text-[color:var(--color-muted)]" data-testid="detail-seller-frozen">
            ผู้ขายบนเอกสาร: {data.seller.name}
            {data.seller.taxId ? ` · เลขผู้เสียภาษี ${data.seller.taxId}` : ""}
            {data.seller.branch ? ` · ${data.seller.branch}` : ""}
            {` · ตรึงไว้เมื่อ${data.seller.via === "ISSUE" ? "ออกเอกสาร" : "แก้ค่าตั้ง"} ${fmtDate(new Date(data.seller.frozenAt))}`}
          </div>
        )}
      </div>
      {(data.docType === "CREDIT_NOTE" || data.docType === "DEBIT_NOTE" || data.docType === "CREDIT_NOTE_RECEIVED" || data.docType === "DEBIT_NOTE_RECEIVED") && (
        <AdjustInfoCard data={data} base={base} />
      )}
      {data.groupChildren ? <GroupChildrenTable data={data} base={base} /> : (
      <div className="card">
        {/* WO 9.1 (§13 · f14): มือถือ = ลิสต์ย่อ (ชื่อ · จำนวน×ราคา · ยอด) ไม่ใช่ตารางเลื่อนแนวนอน — เดิม (1.5) ใช้ตารางเดียวกันทั้ง 2 จอ ทำให้มือถือต้องเลื่อนในการ์ด */}
        <div className="flex flex-col gap-3 md:hidden" data-testid="detail-lines-mobile">
          {data.lines.map((l, i) => (
            <div key={l.id} className="flex flex-col gap-0.5 border-b pb-3 last:border-0 last:pb-0" data-testid={`detail-line-m-${i + 1}`}>
              <div className="flex items-start justify-between gap-2">
                <span className="min-w-0 text-sm font-medium">{l.description}</span>
                <span className="shrink-0 text-sm font-medium tabular-nums"><MoneyText satang={l.amount} decimals /></span>
              </div>
              <span className="text-xs text-[color:var(--color-muted)]">
                {l.qty} {l.unitName ?? ""} × <MoneyText satang={l.unitPrice} decimals />
                {l.discount > 0 && <> · ส่วนลด <MoneyText satang={l.discount} decimals /></>}
                {isPtx ? null : <>{" · "}{vatLabel(l.vatRateBp)}</>}
              </span>
              {l.account && <span className="text-xs text-[color:var(--color-muted)]">{l.account.code} {l.account.name}</span>}
            </div>
          ))}
        </div>
        <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-[color:var(--color-muted)]">
              <th className="py-2 font-normal">สินค้า/บริการ</th>
              <th className="py-2 text-right font-normal">จำนวน</th>
              <th className="py-2 pl-3 font-normal">หน่วย</th>
              <th className="py-2 text-right font-normal">ราคา/หน่วย</th>
              <th className="py-2 text-right font-normal">ส่วนลด</th>
              <th className="py-2 text-right font-normal">VAT</th>
              <th className="py-2 text-right font-normal">{isPtx ? "ภาษีซื้อ" : "ก่อนภาษี"}</th>
            </tr>
          </thead>
          <tbody>
            {data.lines.map((l) => (
              <tr key={l.id} className="border-b last:border-0">
                <td className="py-2">
                  {l.description}
                  {l.account && <span className="block text-xs text-[color:var(--color-muted)]">{l.account.code} {l.account.name}</span>}
                </td>
                <td className="py-2 text-right tabular-nums">{l.qty}</td>
                {/* Job A3: เดิม "1" ชิดขวา + "—" ชิดซ้ายติดกัน อ่านเป็น "1—" ⇒ เว้นช่อง + ไม่มีหน่วย = ว่าง */}
                <td className="py-2 pl-3">{l.unitName ?? ""}</td>
                <td className="py-2 text-right tabular-nums"><MoneyText satang={l.unitPrice} decimals /></td>
                <td className="py-2 text-right tabular-nums">{l.discount > 0 ? <MoneyText satang={l.discount} decimals /> : "—"}</td>
                <td className="py-2 text-right tabular-nums">{isPtx ? "—" : vatLabel(l.vatRateBp)}</td>
                <td className="py-2 text-right tabular-nums"><MoneyText satang={isPtx ? l.amount : l.netBeforeVat} decimals /></td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        <div className="mt-3 ml-auto flex w-full max-w-xs flex-col gap-1 text-sm">
          {isPtx ? (
            <div className="flex w-full justify-between border-t pt-1 font-semibold" data-testid="ptx-vat-total">
              <span>ยอดภาษีซื้อ</span>
              <span><MoneyText satang={data.vatAmount} decimals /></span>
            </div>
          ) : (
            <>
              <TotalRow label="รวมเป็นเงิน" satang={data.subTotal} />
              {data.discountAmount > 0 && <TotalRow label="ส่วนลดท้ายบิล" satang={-data.discountAmount} />}
              {vatRegistered && <TotalRow label="ภาษีมูลค่าเพิ่ม" satang={data.vatAmount} />}
              {data.whtAmount > 0 && <TotalRow label="หัก ณ ที่จ่าย" satang={-data.whtAmount} />}
              {data.depositDeducted > 0 && <TotalRow label="หักเงินมัดจำ" satang={-data.depositDeducted} />}
              <div className="flex w-full justify-between border-t pt-1 font-semibold" data-testid="detail-grand-label">
                {/* T2c A3 ▸ ใบกำกับ/ใบเสร็จ/ใบรับมัดจำ = เอกสารของเงินที่รับแล้ว (หรือมูลค่าตามใบ) — ไม่ใช่ "ยอดที่ต้องชำระ" ◂ */}
                <span>{GRAND_RECEIVED_TYPES.has(data.docType) ? `จำนวนเงินรวมทั้งสิ้น${data.moneyReceived ? " (ได้รับชำระแล้ว)" : ""}` : (data.docType as string) === "GOODS_RECEIPT" ? "มูลค่าสินค้าที่รับ (ก่อน VAT)" /* ACC T6.11 ◂ */ : "ยอดที่ต้องชำระ"}</span>
                <span><MoneyText satang={data.grandTotal} decimals /></span>
              </div>
            </>
          )}
        </div>
      </div>
      )}
      {(data.note || data.internalNote) && (
        <div className="card flex flex-col gap-1 text-sm">
          {data.note && (
            <div>
              <span className="text-xs text-[color:var(--color-muted)]">หมายเหตุ (พิมพ์บนเอกสาร): </span>
              {data.note}
            </div>
          )}
          {data.internalNote && (
            <div>
              <span className="text-xs text-[color:var(--color-muted)]">หมายเหตุภายใน: </span>
              {data.internalNote}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ACCOUNT-FIX B2 — ใบลด/เพิ่มหนี้: เหตุผล + เอกสารเดิม (ลิงก์) บนหน้าเอกสาร (เดิมเห็นแค่บนใบพิมพ์)
function AdjustInfoCard({ data, base }: { data: DocDetailData; base: string }) {
  const ref = data.related.find((r) => r.kind === "REFERENCE")?.doc ?? null;
  return (
    <div className="card flex flex-col gap-1 text-sm" data-testid="detail-adjust">
      <div>
        <span className="text-xs text-[color:var(--color-muted)]">เหตุผลการออก: </span>
        <span data-testid="detail-adjust-reason">{data.adjustReason || "—"}</span>
      </div>
      <div>
        <span className="text-xs text-[color:var(--color-muted)]">เอกสารเดิม: </span>
        {ref ? (
          <Link href={editorDetailPath(base, ref.docType, ref.id)} className="underline" data-testid="detail-adjust-orig">
            {labelOf(ref.docType)} {ref.docNo ?? "(ร่าง)"}
          </Link>
        ) : data.reference ? (
          <span data-testid="detail-adjust-orig">
            {data.reference}
            {data.vendorInvoiceDate ? ` ลงวันที่ ${fmtDate(data.vendorInvoiceDate)}` : ""}
          </span>
        ) : (
          <span data-testid="detail-adjust-orig">ไม่ได้อ้างอิงเอกสารเดิมในระบบ</span>
        )}
      </div>
    </div>
  );
}

// ผู้บันทึก (§5.3 แท็บ "การชำระเงิน") — วงกลมอักษรย่อ + ชื่อเต็ม (g4)
function Avatar({ name }: { name: string }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[color:var(--color-surface-2)] text-[10px] font-medium">
        {name.trim().charAt(0).toUpperCase() || "?"}
      </span>
      <span className="truncate">{name}</span>
    </span>
  );
}

function TotalRow({ label, satang }: { label: string; satang: number }) {
  return (
    <div className="flex w-full justify-between text-[color:var(--color-muted)]">
      <span>{label}</span>
      <span className={satang < 0 ? "text-[color:var(--color-danger)]" : ""}>
        {satang < 0 && "−"}
        <MoneyText satang={Math.abs(satang)} decimals />
      </span>
    </div>
  );
}

/**
 * WO 5.5 — ตารางลิงก์เก็บเงินของเอกสารนี้ (สถานะ · ยอด · หมดอายุ · การกระทำ)
 * โหมด QR นิ่งที่ยังรอชำระ: ปุ่ม "ยืนยันรับเงินแล้ว" (เส้นทางเงินเดียวกับ webhook) + "ยกเลิกลิงก์"
 */
function PayRequestsCard({ data, systemId }: { data: DocDetailData; systemId: string }) {
  const now = new Date();
  return (
    <div className="card overflow-x-auto" data-testid="pay-request-card">
      <h3 className="mb-2 text-sm font-semibold">ลิงก์ชำระเงิน / QR พร้อมเพย์</h3>
      <table className="w-full min-w-[620px] table-fixed text-sm">
        {/* คอลัมน์กว้างคงที่ — กันหัวคอลัมน์ชนกันเป็นคำเดียว ("ยอดสถานะ") เวลาข้อความสั้น */}
        <colgroup>
          <col />
          <col className="w-32" />
          <col className="w-24" />
          <col className="w-28" />
          <col className="w-64" />
        </colgroup>
        <thead>
          <tr className="border-b text-left text-xs text-[color:var(--color-muted)]">
            <th className="py-2 font-normal">วิธี</th>
            <th className="py-2 pr-4 text-right font-normal">ยอด</th>
            <th className="py-2 font-normal">สถานะ</th>
            <th className="py-2 font-normal">ใช้ได้ถึง</th>
            <th className="py-2 font-normal">การกระทำ</th>
          </tr>
        </thead>
        <tbody>
          {data.paymentRequests.map((r, i) => {
            const expired = r.status === "EXPIRED" || (r.status === "PENDING" && r.expiresAt <= now);
            const label = expired && r.status === "PENDING" ? "หมดอายุ" : r.statusLabel;
            return (
              <tr key={r.id} className="border-b last:border-0" data-testid={`pay-request-row-${i + 1}`}>
                <td className="py-2">{r.methodLabel}</td>
                <td className="py-2 pr-4 text-right tabular-nums"><MoneyText satang={r.amountSatang} decimals /></td>
                <td className="py-2">
                  <span
                    className="inline-flex items-center rounded-full border px-2 py-0.5 text-xs"
                    style={{ borderColor: "var(--color-line)" }}
                    data-testid={`pay-request-status-${i + 1}`}
                  >
                    {label}
                  </span>
                </td>
                <td className="py-2">{fmtDate(r.expiresAt)}</td>
                <td className="py-2">
                  {r.status === "PENDING" && !expired ? (
                    <span className="flex flex-wrap items-center gap-2">
                      {r.method === "PROMPTPAY_STATIC" && (
                        <form action={confirmPaymentRequestAction}>
                          <input type="hidden" name="systemId" value={systemId} />
                          <input type="hidden" name="requestId" value={r.id} />
                          <input type="hidden" name="docType" value={data.docType} />
                          <input type="hidden" name="docId" value={data.id} />
                          <SubmitButton variant="ghost" className="text-xs">
                            ยืนยันรับเงินแล้ว
                          </SubmitButton>
                        </form>
                      )}
                      <form action={cancelPaymentRequestAction}>
                        <input type="hidden" name="systemId" value={systemId} />
                        <input type="hidden" name="requestId" value={r.id} />
                        <input type="hidden" name="docType" value={data.docType} />
                        <input type="hidden" name="docId" value={data.id} />
                        <SubmitButton variant="ghost" className="text-xs">
                          ยกเลิกลิงก์
                        </SubmitButton>
                      </form>
                    </span>
                  ) : (
                    <span className="text-[color:var(--color-muted)]">—</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function PaymentsTab({
  data,
  systemId,
  side,
  perm,
  base,
  journalOk = true,
}: {
  journalOk?: boolean;
  data: DocDetailData;
  base: string;
  systemId: string;
  side: "revenue" | "expense";
  perm: AccountPermFlags;
}) {
  const canPay =
    perm.recordPayment &&
    (data.status === "AWAITING_PAYMENT" || data.status === "PARTIAL") &&
    (REVENUE_PAYABLE_TYPES.includes(data.docType) || EXPENSE_PAYABLE_TYPES.includes(data.docType));
  return (
    <div className="flex flex-col gap-4">
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[680px] table-fixed text-sm">
          <colgroup>
            <col className="w-14" />
            <col className="w-24" />
            <col />
            <col className="w-28" />
            <col className="w-20" />
            <col className="w-32" />
            <col className="w-44" />
          </colgroup>
          <thead>
            <tr className="border-b text-left text-xs text-[color:var(--color-muted)]">
              <th className="py-2 font-normal">ครั้งที่</th>
              <th className="py-2 font-normal">วันที่</th>
              <th className="py-2 font-normal">ช่องทาง</th>
              <th className="py-2 text-right font-normal">จำนวน</th>
              <th className="py-2 text-right font-normal">WHT</th>
              <th className="py-2 pl-3 font-normal">50 ทวิ</th>
              <th className="py-2 font-normal">ผู้บันทึก</th>
            </tr>
          </thead>
          <tbody>
            {data.payments.map((p, i) => (
              <tr
                key={p.id}
                className={`border-b last:border-0 ${p.voidedAt ? "opacity-50 line-through" : ""}`}
                data-testid={`pay-row-${i + 1}`}
              >
                <td className="py-2">{i + 1}</td>
                <td className="py-2">{fmtDate(p.paidAt)}</td>
                <td className="truncate py-2">
                  {p.financeName ?? payChannelLabel(p.channel)}
                  {p.chequeNo ? ` · เช็ค ${p.chequeNo}` : ""}
                </td>
                <td className="py-2 text-right tabular-nums"><MoneyText satang={p.amount} decimals /></td>
                <td className="py-2 text-right tabular-nums">{p.whtAmount > 0 ? <MoneyText satang={p.whtAmount} decimals /> : "—"}</td>
                {/* ACCOUNT-FIX B2 — เลข 50 ทวิ เป็นลิงก์ไปหน้าพิมพ์หนังสือรับรอง */}
                <td className="truncate py-2 pl-3">
                  {p.certId ? (
                    <Link href={`${base}/wht/${p.certId}/print`} className="underline" data-testid={`pay-cert-${i + 1}`}>
                      {p.certNo ?? "ดู"}
                    </Link>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="py-2">{p.createdByName ? <Avatar name={p.createdByName} /> : "—"}</td>
              </tr>
            ))}
            {data.payments.length === 0 && (
              <tr>
                <td colSpan={7} className="py-4 text-center text-[color:var(--color-muted)]">
                  ยังไม่มีการรับชำระ
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {/* ACCOUNT-FIX B1 — ใบที่ชำระครบแล้วยังยกเลิกรายการชำระได้ (แผงเดียวกันแสดงประวัติ + ปุ่มยกเลิกต่อรายการ) */}
        {/* UR6: ชำระบางส่วนก็ต้องมีทางยกเลิกรายการชำระ (เดิมแสดงเฉพาะใบที่ชำระครบ) — ลิงก์จากข้อความ ?err= ชี้มาที่นี่ */}
        {hasVoidablePayment(data, perm) && (
          <div className="mt-3" id="pay-void-entry" data-testid="pay-void-entry">
            <PaymentPanel systemId={systemId} docId={data.id} triggerLabel="ยกเลิกรายการชำระ…" triggerClassName="btn btn-ghost text-sm" />
          </div>
        )}
        {canPay && (
          <div className="mt-3" id="pay-void-entry-pay">
            {isGroupDocType(data.docType) ? (
              <GroupPaymentPanel
                systemId={systemId}
                docId={data.id}
                triggerLabel={side === "expense" ? "+ บันทึกจ่ายเพิ่ม" : "+ รับชำระเพิ่ม"}
                triggerClassName="btn btn-ghost text-sm"
              />
            ) : (
              <PaymentPanel
                systemId={systemId}
                docId={data.id}
                triggerLabel={side === "expense" ? "+ บันทึกจ่ายเพิ่ม" : "+ รับชำระเพิ่ม"}
                triggerClassName="btn btn-ghost text-sm"
              />
            )}
          </div>
        )}
      </div>
      {/* WO 5.5 — ลิงก์ชำระเงิน / QR พร้อมเพย์ ของเอกสารนี้ (§0.3 ข้อ 5) */}
      {data.paymentRequests.length > 0 && <PayRequestsCard data={data} systemId={systemId} />}

      {/* g4: preview สมุดรายวันโชว์ใต้ตารางการชำระเงินเสมอ (ไม่ต้องสลับไปแท็บ "บัญชี") */}
      <div className="card">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-semibold">บัญชี (ตัวอย่างสมุดรายวัน)</h3>
          {data.jv[0] && journalOk ? (
            <Link href={journalHref(base, data.jv[0])} className="text-xs underline" data-testid="pay-journal-link">
              ดูสมุดรายวัน ›
            </Link>
          ) : null}
        </div>
        <JvTable entries={data.jv.slice(0, 1)} testPrefix="jv-line" />
      </div>
    </div>
  );
}

/** ACCOUNT-FIX B2 — ลิงก์ไปสมุดรายวันกรองที่รายการของเอกสารนี้ (ค้นเลขที่ JV ตรงตัว + ช่วงวันที่ของรายการ) */
function journalHref(base: string, e: JvEntryView): string {
  const day = new Date(e.date.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
  return `${base}/journal?q=${encodeURIComponent(e.docNo ?? "")}&from=${day}&to=${day}`;
}

function GlTab({ data, base, journalOk = true }: { data: DocDetailData; base: string; journalOk?: boolean }) {
  return (
    <div className="card flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">รายการบัญชี (Dr/Cr)</h3>
        {data.jv[0] && journalOk && (
          <Link href={journalHref(base, data.jv[0])} className="text-xs underline" data-testid="gl-journal-link">
            ดูสมุดรายวัน ›
          </Link>
        )}
      </div>
      <JvTable entries={data.jv} testPrefix="jv-line" />
    </div>
  );
}

function AttachmentsTab({ data, systemId }: { data: DocDetailData; systemId: string }) {
  return (
    <div className="card">
      <DocAttachments systemId={systemId} documentId={data.id} storageEnabled={storageEnabled()} initial={data.attachments} />
    </div>
  );
}

/** ACC T2.7 ▸ รายละเอียดแถวประวัติการพิมพ์ (ช่องทาง · ใบแทนครั้งที่ · สาเหตุ) */
function printDetailTh(after: unknown): string {
  const a = (after ?? {}) as { channel?: string; substituteSeq?: number; reason?: string };
  const ch = a.channel && a.channel in PRINT_CHANNEL_LABEL_TH ? PRINT_CHANNEL_LABEL_TH[a.channel as keyof typeof PRINT_CHANNEL_LABEL_TH] : "";
  return [ch ? ` · ${ch}` : "", a.substituteSeq ? ` · ครั้งที่ ${a.substituteSeq}` : "", a.reason ? ` · ${a.reason}` : ""].join("");
}

function HistoryTab({ data }: { data: DocDetailData }) {
  if (data.auditLogs.length === 0) {
    return <p className="text-sm text-[color:var(--color-muted)]">ยังไม่มีประวัติ</p>;
  }
  return (
    <div className="card flex flex-col gap-2 text-sm">
      {data.auditLogs.map((l) => (
        <div key={l.id} className="flex items-center justify-between border-b pb-2 last:border-0">
          <span>
            {l.actionLabel ?? auditActionLabelTh(l.action)}
            {/* ACC T2.7 ▸ ประวัติการพิมพ์: ช่องทาง + ครั้งที่ใบแทน ◂ */}
            {l.action.startsWith("account.doc.print.") && printDetailTh(l.after)}
          </span>
          <span className="text-xs text-[color:var(--color-muted)]">
            {fmtDateLong(l.createdAt)} · {l.actorName}
          </span>
        </div>
      ))}
    </div>
  );
}

// ─────────────────── ส่วนหัว ───────────────────
function HeaderStat({ label, testId, danger, children }: { label: string; testId: string; danger?: boolean; children: React.ReactNode }) {
  return (
    <div className="shrink-0 whitespace-nowrap">
      <div className="text-xs text-[color:var(--color-muted)]">{label}</div>
      <div
        className="text-lg font-semibold tabular-nums whitespace-nowrap"
        style={danger ? { color: "var(--color-danger)" } : undefined}
        data-testid={testId}
      >
        {children}
      </div>
    </div>
  );
}

/** UR6 — หน้านี้มีปุ่ม "ยกเลิกรายการชำระ…" (#pay-void-entry) ไหม: มีสิทธิ์ยกเลิก + มีรายการชำระที่ยังไม่ยกเลิก (ไม่ใช่เอกสารกลุ่ม) */
function hasVoidablePayment(data: { docType: AccountDocType; payments: { voidedAt: unknown; derived?: boolean }[] }, perm: { voidPayment?: boolean }): boolean {
  return !!perm.voidPayment && data.payments.some((p) => !p.voidedAt && !p.derived) && !isGroupDocType(data.docType);
}

export async function DocDetailPage({
  tenantId,
  systemId,
  docId,
  expectDocType,
  tab,
  err,
  msg,
}: {
  tenantId: string;
  systemId: string;
  docId: string;
  /** เส้นทางฝั่งรายรับมี docType ใน path — ต้องตรงกับเอกสารจริง มิฉะนั้น 404 (กัน route สลับชนิด) */
  expectDocType?: AccountDocType;
  /** ?tab= — แท็บที่เปิดอยู่ (ค่าเริ่มต้น "รายละเอียด") */
  tab?: string;
  err?: string;
  /** WO 1.9 — ข้อความสำเร็จ (เช่น "ส่งอีเมลเตือนชำระถึง … แล้ว") */
  msg?: string;
}) {
  const [data, settings] = await Promise.all([getDocDetailData(tenantId, systemId, docId), getSettings(tenantId, systemId)]);
  // audit 1214 H-10 — "ดูสมุดรายวัน ›" แสดงเฉพาะคนที่เปิดสมุดรายวันได้ (เดิมพนักงานขายกดแล้ว 404)
  const viewerAuth = (await loadAccountSystem(systemId)).auth;
  const journalOk = accountCan(viewerAuth, "account.journal.view");
  if (!data) notFound();
  if (expectDocType && data.docType !== expectDocType) notFound();
  // WO 8.3 (§9.4): ธงสิทธิ์จริงของผู้ใช้ที่เปิดหน้านี้ — ใช้ซ่อนปุ่มที่เขากดไม่ได้
  // audit 1214 รอบ 2 (A) ▸ ธงตามฝั่งของเอกสาร + ดูฝั่งนั้นไม่ได้ = ไม่พบ (route ใดก็ตามที่พาเอกสารอีกฝั่งมาเปิด) ◂
  const perm = await accountPermFlags(systemId, data.docType);
  if (!perm.view) notFound();

  const base = `/app/sys/${systemId}/account`;
  const dt = data.docType;
  const side = sideOf(dt);
  const listPath = editorListPath(base, dt);
  const editPath = editorEditPath(base, dt, data.id);
  const selfPath = editorDetailPath(base, dt, data.id);
  const rawTargets =
    side === "revenue" && !ACTIVE_STATUSES.has(data.status) ? visibleConvertTargets(dt, settings.vatRegistered) : [];
  // §9.3 "การออกเอกสารต่อ": ปลายทางที่ตั้งไว้ต้องมาก่อนเสมอ (ปุ่มหลัก + อันแรกในเมนู ⋯)
  const preferred = dt === "QUOTATION" ? settings.policy.convertQtTo : null;
  const targets = preferred
    ? [...rawTargets].sort((a, b) => (a === preferred ? -1 : b === preferred ? 1 : 0))
    : rawTargets;
  // ACCOUNT-FIX B1 — แชร์ลิงก์กดไม่ได้ต้องบอกเหตุผลจริง (เดิม "เร็ว ๆ นี้")
  const SHARE_TYPES = ["RECEIPT", "DEPOSIT_RECEIPT", "INVOICE"];
  const shareBlockReason = !SHARE_TYPES.includes(dt)
    ? "แชร์ลิงก์ได้เฉพาะใบแจ้งหนี้ ใบเสร็จ และใบรับมัดจำ"
    : data.status === "DRAFT"
      ? "ต้องออกเอกสารก่อนจึงแชร์ลิงก์ได้"
      : ACTIVE_STATUSES.has(data.status)
        ? "เอกสารนี้ถูกยกเลิกแล้ว"
        : null;
  // WO 5.5 — "ลิงก์ชำระเงิน" ใช้ได้เฉพาะเอกสารรายรับที่ออกแล้วและยังค้างชำระ
  //   กดไม่ได้ต้องบอกเหตุผลไทยเสมอ (BLUEPRINT §0.3 ข้อ 9 — ห้ามซ่อนปุ่มเงียบ ๆ)
  const payLinkBlockReason = !PAYMENT_REQUEST_DOC_TYPES.includes(dt)
    ? "เอกสารชนิดนี้ยังขอเก็บเงินผ่านลิงก์ไม่ได้"
    : data.status === "DRAFT"
      ? "ต้องออกเอกสารก่อนจึงสร้างลิงก์เก็บเงินได้"
      : !["AWAITING_PAYMENT", "PARTIAL"].includes(data.status)
        ? "เอกสารนี้ไม่มียอดค้างชำระแล้ว"
        : null;
  const canPayLink = payLinkBlockReason === null;
  const currentPayLink: PayLinkView | null = (() => {
    const r = data.paymentRequests.find((x) => x.status === "PENDING" && x.expiresAt > new Date());
    if (!r) return null;
    return {
      id: r.id,
      url: r.url,
      amountSatang: r.amountSatang,
      method: r.method,
      status: r.status,
      statusLabel: r.statusLabel,
      qrPayload: r.qrPayload,
      providerUrl: r.providerUrl,
      financeName: r.financeName,
      expiresAtText: fmtDate(r.expiresAt),
      note: r.note,
    };
  })();

  // ACC T2.8 — ร่างใบเสร็จขายสด: เลือกวันที่/บัญชีรับเงินตอนออก (ค่าเริ่ม = วันที่ใบ · บัญชีเงินสดบัญชีแรก)
  const cashSale =
    dt === "RECEIPT" && data.status === "DRAFT" && !data.sourceDocId && data.payments.filter((p) => !p.voidedAt).length === 0
      ? await (async () => {
          const channels = (await listPaymentChannels(tenantId, systemId)).map((c) => ({ id: c.id, name: c.name, type: c.type }));
          const cash = channels.find((c) => c.type === "CASH");
          return { channels, defaultId: cash?.id ?? null, paidAt: new Date(data.issueDate.getTime() + 7 * 3_600_000).toISOString().slice(0, 10) };
        })()
      : null;
  // ACC T2.4 — ใบรับเงินมัดจำที่รับครบ: ดูก่อนคืน/ริบ (ใบลดหนี้ไหม · ยอดคงเหลือ · คำเตือน) — โหลดเฉพาะชนิดนี้
  const depositSettle =
    dt === "DEPOSIT_RECEIPT" && (data.status === "AWAITING_DEDUCT" || data.status === "DEDUCTED")
      ? await depositSettlePreview(tenantId, systemId, data.id).then((p) => (p ? { ...p, todayIso: new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10) } : null))
      : null;
  // T0.4 — ร่างที่จะออก: แสดงคำเตือนกฎหมายล่วงหน้า (ทะเบียนกลาง) · ด่านจริงอยู่ที่ service (ไม่เชื่อจอ)
  // ACC T1.2 — จุดรับผิดของใบแจ้งหนี้/ใบเสร็จ: ร่าง = คำเตือนของใบกำกับที่จะออกพร้อมกัน · ออกแล้ว = VAT ที่ยังพัก + คำเตือนข้ามเดือน
  const taxPoint = dt === "INVOICE" || dt === "RECEIPT" ? await invoiceTaxPointView({ tenantId, systemId }, data.id) : null;
  // ACC T1.7 — ร่างที่ลงวันที่ในเดือนที่ยื่น ภ.พ.30 แล้ว: บอกล่วงหน้า + ช่องติ๊กยืนยัน (ด่านจริงอยู่ชั้นลงบัญชี)
  //   ใบกำกับซื้อที่รอรับ: วันที่ลงภาษีซื้อเลือกได้ในฟอร์มรับ (T1.5) ⇒ ฟอร์มคิดคำเตือนสดจากรายชื่อเดือนที่ยื่นแล้ว (filedVatMonths)
  const filedPreview =
    data.status === "DRAFT" && !PO_TYPES.includes(dt)
      ? await filedPeriodPreview(
          { tenantId, systemId },
          {
            date: data.issueDate,
            ref: `${labelOf(dt)}${data.docNo ? ` ${data.docNo}` : " ฉบับร่าง"}`,
            ...(side === "revenue" ? { output: data.vatAmount } : { input: data.vatAmount }),
          },
        )
      : [];
  const filedVatMonths = dt === "PURCHASE_TAX_INVOICE" && data.status === "AWAITING_RECEIVE" ? await filedVatPeriodKeys({ tenantId, systemId }) : [];
  // ACC T1.4/T1.5 — ภาษีซื้อของใบซื้อ/ใบกำกับภาษีซื้อ (สถานะ · ยอดพัก · เคลมข้ามเดือน) + คำเตือนของร่าง
  const inputVat = side === "expense" ? await inputVatDocView({ tenantId, systemId }, data.id) : null;
  const legalWarnings =
    data.status === "DRAFT" && !PO_TYPES.includes(dt)
      ? [
          ...issueLegalWarnings({ docType: dt, adjustReason: data.adjustReason, vatAmount: data.vatAmount, adjustReasonCode: data.adjustReasonCode, sourceDocId: data.sourceDocId, reference: data.reference, vendorInvoiceDate: data.vendorInvoiceDate, buyer: dt === "TAX_INVOICE" ? data.taxBuyer : null }, side === "revenue" ? settings : null), // ACC T2.3 · T2.1 ผู้ซื้อ ◂
          ...(side === "revenue" ? saleWithoutVatWarnings({ docType: dt, vatMode: data.vatMode, sourceDocId: data.sourceDocId, lines: data.lines }, settings) : []),
          ...(taxPoint?.draftWarnings ?? []),
          ...filedPreview,
          ...(inputVat?.draftWarnings ?? []),
        ]
      : filedPreview;

  // ACC T7.9 ▸ พักการตามหนี้ (เฉพาะใบที่ตามหนี้ได้) ◂
  //   ธงมากับ getDocDetailData แล้ว (ไม่เพิ่มคำสั่ง) · ชื่อผู้ตั้งอ่านเฉพาะใบที่พักอยู่ (1 คำสั่ง)
  const collectionHold = data.collectionHold ? { hold: data.collectionHold, byName: await collectionHoldSetterName(tenantId, data.collectionHold.byId) } : { hold: null, byName: null };

  // ACC T6.1 (เลน 2) ▸ ส่งถึงลูกค้า (อีเมล · LINE) — เอกสารขาออกที่ส่งได้เท่านั้น ◂
  const sendCtx = side === "revenue" && SEND_DOC_TYPES.includes(dt) ? await sendContext({ tenantId, systemId }, data.id, await publicOrigin()) : null;
  const sendProps = sendCtx ? { systemId, docId: data.id, email: sendCtx.email, line: sendCtx.line, remindBlockReason: sendCtx.remindBlockReason, linkNote: sendCtx.linkNote, blockReason: sendCtx.blockReason } : null;
  // ACC T6 Job 0 ข้อ 1 (เลน 2) ▸ แม่แบบ/ภาษาของใบนี้อยู่ในเมนูพิมพ์ (ไม่ใช่บล็อกบนหน้า) ◂
  const printRow = await docPrintChoice({ tenantId, systemId }, data.id);
  const printStyle = {
    template: printRow?.printTemplate ?? null,
    language: printRow?.printLanguage ?? null,
    templates: PRINT_TEMPLATES.map((t) => ({ value: t, label: PRINT_TEMPLATE_LABEL[t] })),
    backPath: dt === ("GOODS_RECEIPT" as AccountDocType) ? `${base}/goods-receipt/${data.id}` : selfPath,
    summary: `${printRow?.printTemplate ? PRINT_TEMPLATE_LABEL[printRow.printTemplate as (typeof PRINT_TEMPLATES)[number]] : "ตามค่าตั้ง"} · ${printRow?.printLanguage === "EN" ? "อังกฤษ" : printRow?.printLanguage === "TH" ? "ไทย" : "ภาษาตามค่าตั้ง"}`,
  };
  // ACC T6 Job 0 ข้อ 2 (เลน 2) ▸ สายอนุมัติของร้าน (ยังไม่ครบ) → ปุ่มหัวเอกสารชุดเดียว ◂
  const chainView = ["DRAFT", "AWAITING_APPROVAL"].includes(data.status)
    ? await chainState({ tenantId, systemId }, { id: data.id, docType: dt, grandTotal: data.grandTotal }).then((c) =>
        c.required && !c.complete ? { nextStep: c.nextStep, total: c.steps.length, label: c.steps[(c.nextStep ?? 1) - 1]?.label ?? "", rejected: !!c.rejected, contentHash: c.contentHash } : null,
      )
    : null;
  const steps: StepDef[] = data.timeline.map((s) => ({
    code: s.code,
    label: s.label,
    docNo: s.date ? `${fmtDate(s.date)}${s.note ? ` · ${s.note}` : ""}` : "—",
    state: s.state,
  }));

  return (
    <div className="flex max-w-4xl flex-col gap-5">
      {/* ACCOUNT-FIX B2 — searchParams ถอดรหัสมาแล้ว · ถอดซ้ำทำข้อความที่มี % โยน URIError (หน้าแตก) */}
      {err && <DocFlashErr err={err} payVoidAnchor={hasVoidablePayment(data, perm) ? "pay-void-entry" : null} />}
      {msg && (
        <p className="text-sm font-medium" data-testid="doc-msg">
          {msg}
        </p>
      )}

      {/* หัว (g4/f14) — แถวเดียวบนจอกว้าง (lg+) ตาม g4: [เลขที่·chip]·ยอดสุทธิ·ค้างชำระ·ครบกำหนด …[ปุ่มรอง] · ปุ่มดำหลักแยกบรรทัดล่าง */}
      <div className="card flex flex-col gap-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:flex-nowrap lg:items-start lg:justify-between">
          <div className="flex flex-wrap items-center gap-4 lg:flex-nowrap lg:gap-6">
            <div className="whitespace-nowrap">
              <Link href={listPath} className="text-xs text-[color:var(--color-muted)] underline">
                {data.label}เลขที่
              </Link>
              <h1 className="text-2xl font-semibold whitespace-nowrap" data-testid="doc-h1">
                {data.docNo ?? "(ร่าง)"}
              </h1>
            </div>
            <span data-testid="doc-status" className="shrink-0">
              <StatusBadge status={data.status} overdue={data.overdue} label={data.depositSettlement?.labelTh ?? data.badDebt?.labelTh ?? null} />
            </span>
            <HeaderStat label="ยอดสุทธิ" testId="doc-grand">
              <MoneyText satang={data.grandTotal} decimals />
            </HeaderStat>
            {/* 🔴 10.1 (g4): แดงเมื่อยังมียอดค้าง (remain > 0) เสมอ ไม่ใช่แค่ตอนพ้นกำหนดเท่านั้น — g4 ตัวอย่าง
                ฿62,250.00 เป็นแดงทั้งที่ยังไม่พ้นกำหนด (ชำระบางส่วน ไม่ใช่ overdue) */}
            {(REVENUE_PAYABLE_TYPES.includes(dt) || EXPENSE_PAYABLE_TYPES.includes(dt)) && (
              <HeaderStat label="ค้างชำระ" testId="doc-outstanding" danger={data.remain > 0}>
                <MoneyText satang={data.remain} decimals />
              </HeaderStat>
            )}
            {data.dueDate && (
              <HeaderStat label={dt === "QUOTATION" ? "ใช้ได้ถึง" : "ครบกำหนด"} testId="doc-due" danger={data.overdue}>
                {fmtDate(data.dueDate)}
              </HeaderStat>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:flex-nowrap">
            {/* ACCOUNT-FIX B1 — แชร์ลิงก์ + ลิงก์ชำระเงิน รวมเป็นเมนู "ส่ง ▾" · ชนิดที่ไม่รองรับทั้งคู่ = ไม่มีเมนู */}
            {(SHARE_TYPES.includes(dt) || PAYMENT_REQUEST_DOC_TYPES.includes(dt) || !!sendProps) && (
              <SendMenu
                systemId={systemId}
                docId={data.id}
                docNo={data.docNo}
                shareBlockReason={shareBlockReason}
                payLinkBlockReason={canPayLink ? null : payLinkBlockReason}
                currentPayLink={currentPayLink}
                send={sendProps}
                showShare={SHARE_TYPES.includes(dt) || PAYMENT_REQUEST_DOC_TYPES.includes(dt)}
                showPayLink={SHARE_TYPES.includes(dt) || PAYMENT_REQUEST_DOC_TYPES.includes(dt)}
              />
            )}
            {/* ACC T2.7 ▸ ปุ่มพิมพ์จริง (ต้นฉบับ/สำเนา/ชุด/ใบแทน/ต้นฉบับซ้ำ) + บันทึกประวัติการพิมพ์ — แทนลิงก์ PDF เดิม ◂ */}
            <PrintMenu systemId={systemId} docId={data.id} base={base} isTaxInvoice={dt === "TAX_INVOICE"} isDraft={data.status === "DRAFT"} originalPrinted={data.originalPrinted} style={printStyle} />
            <DocMoreMenu
              testId="doc-more-actions"
              items={moreActionsFor(data, base, targets, systemId, selfPath, !!collectionHold.hold)}
              danger={dangerMenuItemFor(data, systemId, side)}
            />
          </div>
        </div>

        {/* WO 9.4 §0.3 ข้อ 8/9 — แท็กเอกสาร: ลบทีละแท็กได้ (เลิกทำได้ภายใน 5 นาที) — ไม่มีแท็ก = ไม่แสดงอะไร */}
        {data.tags.length > 0 && <DocTagsBlock systemId={systemId} docId={data.id} tags={data.tags} />}

        {(collectionHold.hold || collectionHoldEligible(dt, data.status)) && (
          <CollectionHoldPanel systemId={systemId} docId={data.id} backTo={selfPath} hold={collectionHold.hold ? { reason: collectionHold.hold.reason, at: collectionHold.hold.at } : null} byName={collectionHold.byName} />
        )}

        <ActionRow data={data} systemId={systemId} side={side} base={base} editPath={editPath} vatRegistered={settings.vatRegistered} targets={targets} perm={perm} legalWarnings={legalWarnings} cashSale={cashSale} depositSettle={depositSettle} chain={chainView} selfPath={selfPath} />
      </div>

      {/* audit 1214 H-04b — ซื้อสินทรัพย์ลงบัญชีแล้วแต่ยังไม่ขึ้นทะเบียน: ชวนขึ้นทะเบียน (ค่าเริ่มจากเอกสารนี้) ไม่ให้สมุดกับทะเบียนห่างกันเงียบ ๆ */}
      {dt === "ASSET_PURCHASE" &&
        !ACTIVE_STATUSES.has(data.status) &&
        accountCan(viewerAuth, "account.asset.manage") &&
        !(await isAssetDocRegistered({ tenantId, systemId }, data.id)) && (
          <div className="card flex flex-wrap items-center justify-between gap-2 text-sm" data-testid="asset-register-cta">
            <span>เอกสารนี้ลงบัญชีสินทรัพย์แล้ว แต่ยังไม่ได้ขึ้นทะเบียนสินทรัพย์ — ขึ้นทะเบียนเพื่อให้ระบบคิดค่าเสื่อมให้</span>
            <Link href={`${base}/assets?add=1&from=${data.id}`} className="btn btn-primary text-sm" data-testid="asset-register-cta-link">
              ขึ้นทะเบียนสินทรัพย์
            </Link>
          </div>
        )}

      {taxPoint?.parked && (
        <ParkedVatInvoicePanel
          systemId={systemId}
          docId={data.id}
          back={selfPath}
          goods={taxPoint.parked.goods}
          service={taxPoint.parked.service}
          warning={taxPoint.parked.warning}
          hint={taxPoint.hint}
          canRelease={perm.issue}
          filedWarnings={await filedPeriodPreview(
            { tenantId, systemId },
            { date: data.issueDate, ref: `ปล่อยภาษีขายที่พักของ ${data.docNo ?? labelOf(dt)} (ถ้าเลือกลงวันที่ใบแจ้งหนี้)`, output: taxPoint.parked.goods },
          )}
        />
      )}

      {inputVat && (
        <div id="input-vat-panel">
          <InputVatPanel
            view={inputVat}
            systemId={systemId}
            docId={data.id}
            docType={dt}
            status={data.status}
            base={base}
            today={new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10)}
            canReceive={perm.recordPayment}
            filedVatMonths={filedVatMonths}
            ptxHref={inputVat.pendingPtx ? editorDetailPath(base, "PURCHASE_TAX_INVOICE", inputVat.pendingPtx.id) : null}
            sourceHref={inputVat.ptx?.source ? editorDetailPath(base, inputVat.ptx.source.docType as AccountDocType, inputVat.ptx.source.id) : null}
          />
        </div>
      )}

      {/* ไทม์ไลน์เอกสาร */}
      {steps.length > 0 && (
        <div className="card overflow-x-auto">
          <Stepper steps={steps} testId="timeline" />
        </div>
      )}

      {/* เอกสารที่เกี่ยวข้อง */}
      {data.related.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {data.related.map((s) => (
            <RelatedChip key={s.kind} slot={s} base={base} />
          ))}
        </div>
      )}

      {/* แท็บ (?tab= — ฝั่ง server เลือก panel โดยตรง ไม่ต้องส่ง client JS เพิ่มเพื่อสลับแท็บ) */}
      <DocDetailTabsPanel
        data={data}
        systemId={systemId}
        base={base}
        side={side}
        vatRegistered={settings.vatRegistered}
        activeTab={TABS.some((t) => t.key === tab) ? (tab as TabKey) : "detail"}
        perm={perm}
        journalOk={journalOk}
      />
      {/* ACC T6.5–T6.11 (เลน 2) ▸ สกุลเงิน · มิติ · สายอนุมัติ · ใบรับสินค้า · แม่แบบพิมพ์ — แท็บรายละเอียดเท่านั้น ◂ */}
      {(!tab || tab === "detail") && <T6DocPanel tenantId={tenantId} systemId={systemId} docId={data.id} backPath={data.docType === ("GOODS_RECEIPT" as AccountDocType) ? `${base}/goods-receipt/${data.id}` : editorDetailPath(base, data.docType, data.id)} />}
    </div>
  );
}

function DocDetailTabsPanel({
  data,
  systemId,
  base,
  side,
  vatRegistered,
  activeTab,
  perm,
  journalOk = true,
}: {
  data: DocDetailData;
  systemId: string;
  base: string;
  side: "revenue" | "expense";
  vatRegistered: boolean;
  activeTab: TabKey;
  perm: AccountPermFlags;
  journalOk?: boolean;
}) {
  const active = activeTab;
  const counts: Record<TabKey, number> = {
    detail: 0,
    payments: data.payments.filter((p) => !p.voidedAt).length,
    gl: 0,
    attachments: data.attachments.length,
    history: 0,
  };
  const detailPath = editorDetailPath(base, data.docType, data.id);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-1 overflow-x-auto border-b" role="tablist">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={t.key === "detail" ? detailPath : `${detailPath}?tab=${t.key}`}
            data-testid={`tab-${t.key}`}
            aria-current={active === t.key ? "page" : undefined}
            className="whitespace-nowrap border-b-2 px-3 py-2 text-sm"
            style={active === t.key ? { borderColor: "var(--color-ink)", fontWeight: 600 } : { borderColor: "transparent", color: "var(--color-muted)" }}
          >
            {t.label(counts[t.key])}
          </Link>
        ))}
      </div>
      {active === "detail" && <DetailTab data={data} vatRegistered={vatRegistered} base={base} />}
      {active === "payments" && <PaymentsTab data={data} systemId={systemId} side={side} perm={perm} base={base} journalOk={journalOk} />}
      {active === "gl" && <GlTab data={data} base={base} journalOk={journalOk} />}
      {active === "attachments" && <AttachmentsTab data={data} systemId={systemId} />}
      {active === "history" && <HistoryTab data={data} />}
    </div>
  );
}

export default DocDetailPage;
