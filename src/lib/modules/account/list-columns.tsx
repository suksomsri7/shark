// ตัวช่วยสร้างคอลัมน์ของหน้ารายการ V2 (DocListPage) ต่อชนิดเอกสาร — DESIGN-SPEC-V2.md §5.1
// ใช้ร่วมทั้งฝั่งรายรับ (docs/[docType]/page.tsx) และฝั่งรายจ่าย (expense-page.tsx) — โครงแถวจาก
// AccountDocument เหมือนกันทั้งคู่ (structural typing กันไม่ต้อง generic ซ้อน)
import Link from "next/link";
import type { AccountDocStatus, AccountPayChannel } from "@prisma/client";
import { MoneyText } from "@/components/ui/MoneyText";
import { StatusChip } from "@/components/ui/StatusChip";
import { DateText } from "@/lib/ui/DateText";
import type { DocColumn } from "@/components/account-v2/DocTable";
import { STATUS_LABEL, isOverdue, docOutstandingOf } from "./service";
import { accountTone } from "./ui";
import { depositOutcomeLabel } from "./deposit-outcome";
import { badDebtStatusOf } from "./bad-debt-shared"; // ACC T5c ◂

export type ListRow = {
  id: string;
  docNo: string | null;
  issueDate: Date;
  dueDate: Date | null;
  validUntil: Date | null;
  grandTotal: number;
  paidTotal: number;
  subTotal: number;
  vatAmount: number;
  sourceDocId: string | null;
  status: AccountDocStatus;
  contact: { id: string; name: string } | null;
  payments?: { channel: AccountPayChannel; amount?: number }[];
  /** ACC T3 (A2) ▸ ใบรับ/จ่ายมัดจำที่คืน/ริบแล้ว — ป้ายตามจริงแทน "หักมัดจำแล้ว" (deposit-outcome.ts) ◂ */
  docType?: string;
  depositOutcome?: unknown;
  /** audit 1214 G2 ▸ Σ ใบลดหนี้ที่ยังมีผลของครอบครัวใบแจ้งหนี้ (listDocumentsPaged) */
  creditNoteTotal?: number;
};

// f3 mockup ใช้ป้ายสั้นกว่า STATUS_LABEL กลาง (ซึ่งหลายที่อื่นในแอปยังใช้ "รอชำระเงิน"/"ชำระเงินแล้ว" อยู่ —
// ไม่แตะ STATUS_LABEL กลางเพื่อกันแตกวงกว้าง) — override เฉพาะคอลัมน์ "สถานะ" ของหน้ารายการ V2 เท่านั้น
const ROW_STATUS_LABEL: Partial<Record<AccountDocStatus, string>> = {
  AWAITING_PAYMENT: "รอชำระ",
  PAID: "ชำระแล้ว",
};

export const PAY_CHANNEL_LABEL: Record<AccountPayChannel, string> = {
  CASH: "เงินสด",
  TRANSFER: "โอนเงิน",
  PROMPTPAY: "พร้อมเพย์",
  CARD: "บัตร",
  E_WALLET: "e-Wallet",
  CHEQUE: "เช็ค",
  DEPOSIT_APPLY: "หักมัดจำ",
  CREDIT_APPLY: "หักเครดิต",
  OTHER: "อื่น ๆ",
  BAD_DEBT: "ตัดหนี้สูญ",
};

export function rowStatusLabel(status: AccountDocStatus, row?: { docType?: string; grandTotal: number; depositOutcome?: unknown; payments?: { channel: string; amount?: number }[] }): string {
  const dep = row?.docType ? depositOutcomeLabel({ docType: row.docType, status, grandTotal: row.grandTotal, depositOutcome: row.depositOutcome }) : null;
  // ACC T5c ▸ ใบที่ตัดหนี้สูญ — ไม่ใช่ "ชำระแล้ว" ◂
  const bd = badDebtStatusOf({ status }, row?.payments?.map((p) => ({ channel: p.channel, amount: p.amount ?? 0 })));
  return dep ?? bd?.labelTh ?? ROW_STATUS_LABEL[status] ?? STATUS_LABEL[status];
}

export function StatusCell({ row }: { row: ListRow }) {
  if (isOverdue(row)) return <StatusChip value="พ้นกำหนด" tone="danger" />;
  // ACC T3 (A2) ▸ คืน/ริบมัดจำแล้ว — ป้ายตามจริง (ไม่ใช่ "หักมัดจำแล้ว"/"ยกเลิก") ◂
  const dep = row.docType ? depositOutcomeLabel({ docType: row.docType, status: row.status, grandTotal: row.grandTotal, depositOutcome: row.depositOutcome }) : null;
  if (dep) return <StatusChip value={dep} tone="muted" />;
  // ACC T5c ▸ ตัดหนี้สูญ (ทั้งใบ/บางส่วน) — ป้ายคำนวณจากรายการชำระ ไม่ใช่ "ชำระแล้ว" ◂
  const bd = badDebtStatusOf({ status: row.status }, row.payments?.map((p) => ({ channel: p.channel, amount: p.amount ?? 0 })));
  if (bd) return <StatusChip value={bd.labelTh} tone="muted" />;
  return <StatusChip value={row.status} map={ROW_STATUS_LABEL_FULL()} toneOf={accountTone} />;
}
// StatusChip เตือน console.warn เมื่อ value ไม่อยู่ใน map — ต้องส่ง map ครบทุก enum (ผสาน override เข้ากับ STATUS_LABEL เต็ม)
function ROW_STATUS_LABEL_FULL(): Record<AccountDocStatus, string> {
  return { ...STATUS_LABEL, ...ROW_STATUS_LABEL };
}

export function docNoCol(docHref: (row: ListRow) => string, rowTestPrefix?: string): DocColumn<ListRow> {
  return {
    key: "docNo",
    header: "เลขที่",
    sort: "docNo",
    // ร่าง (ยังไม่มีเลขที่) — ตัวหนังสือเทา ไม่ใช่สีลิงก์ฟ้า (ไม่มีเลขจริงให้กดอ้างอิง) แต่แถวยังกดเข้าดู/แก้ไขได้ปกติ
    render: (r) => (
      <Link
        href={docHref(r)}
        className={r.docNo ? "text-[color:var(--color-accent)] hover:underline" : "text-[color:var(--color-muted)] hover:underline"}
        data-testid={rowTestPrefix ? `${rowTestPrefix}-link` : undefined}
      >
        {r.docNo ?? "(ร่าง)"}
      </Link>
    ),
  };
}

export const contactCol: DocColumn<ListRow> = {
  key: "contact",
  header: "ผู้ติดต่อ",
  render: (r) => r.contact?.name ?? "—",
};

export const issueDateCol: DocColumn<ListRow> = {
  key: "issueDate",
  header: "วันที่",
  sort: "issueDate",
  render: (r) => <DateText value={r.issueDate} />,
};

export const dueDateCol: DocColumn<ListRow> = {
  key: "dueDate",
  header: "ครบกำหนด",
  render: (r) =>
    r.dueDate ? (
      <span style={isOverdue(r) ? { color: "var(--color-danger)", fontWeight: 600 } : undefined}>
        <DateText value={r.dueDate} />
      </span>
    ) : (
      "—"
    ),
};

export const validUntilCol: DocColumn<ListRow> = {
  key: "validUntil",
  header: "ใช้ได้ถึง",
  render: (r) =>
    r.validUntil ? (
      <span style={isOverdue(r) ? { color: "var(--color-danger)", fontWeight: 600 } : undefined}>
        <DateText value={r.validUntil} />
      </span>
    ) : (
      "—"
    ),
};

export const netCol: DocColumn<ListRow> = {
  key: "net",
  header: "มูลค่าสุทธิ",
  align: "right",
  sort: "amount",
  render: (r) => <MoneyText satang={r.grandTotal} decimals />,
};

export const outstandingCol: DocColumn<ListRow> = {
  key: "outstanding",
  header: "ค้างชำระ",
  align: "right",
  // audit 1214 G2/G6 ▸ หักใบลดหนี้ (listDocumentsPaged เติม creditNoteTotal) · ร่าง/ยกเลิก = 0 ◂
  render: (r) => <MoneyText satang={docOutstandingOf(r)} decimals />,
};

export const subTotalCol: DocColumn<ListRow> = {
  key: "subTotal",
  header: "ยอดก่อน VAT",
  align: "right",
  render: (r) => <MoneyText satang={r.subTotal} decimals />,
};

export const vatCol: DocColumn<ListRow> = {
  key: "vat",
  header: "VAT",
  align: "right",
  render: (r) => <MoneyText satang={r.vatAmount} decimals />,
};

export const paymentChannelCol: DocColumn<ListRow> = {
  key: "channel",
  header: "ช่องทางรับเงิน",
  render: (r) => (r.payments?.[0] ? PAY_CHANNEL_LABEL[r.payments[0].channel] : "—"),
};

export const statusCol: DocColumn<ListRow> = {
  key: "status",
  header: "สถานะ",
  render: (r) => <StatusCell row={r} />,
};

// "วันที่ออก · ครบกำหนด …" การ์ดมือถือ (f13 บรรทัด 3) — ครบกำหนดแดงเมื่อเกิน · ไม่มี dueDate/validUntil = แค่วันที่ออก
export function dateLineNode(r: ListRow, opts?: { dueLabel?: string }): React.ReactNode {
  const dueLabel = opts?.dueLabel ?? "ครบกำหนด";
  const overdueStyle = isOverdue(r) ? { color: "var(--color-danger)", fontWeight: 600 } : undefined;
  if (r.dueDate) {
    return (
      <>
        วันที่ออก <DateText value={r.issueDate} /> · {dueLabel}{" "}
        <span style={overdueStyle}>
          <DateText value={r.dueDate} />
        </span>
      </>
    );
  }
  if (r.validUntil) {
    return (
      <>
        วันที่ออก <DateText value={r.issueDate} /> · ใช้ได้ถึง{" "}
        <span style={overdueStyle}>
          <DateText value={r.validUntil} />
        </span>
      </>
    );
  }
  return (
    <>
      วันที่ออก <DateText value={r.issueDate} />
    </>
  );
}

// ─── ฝั่งรายจ่าย (§5.1 "PUR/EXP/AP/DP/CP") — คอลัมน์ชื่อต่างจากฝั่งรายรับแต่ render เหมือนกัน ───
export const vendorCol: DocColumn<ListRow> = { ...contactCol, header: "ผู้ขาย" };
export const dueDateExpenseCol: DocColumn<ListRow> = { ...dueDateCol, header: "กำหนดชำระ" };
export const payableCol: DocColumn<ListRow> = { ...outstandingCol, header: "มูลค่าที่ต้องชำระ" };

// "ใบกำกับ (รอรับ/รับแล้ว)" — เฉพาะ docType ที่โมเดลจริงมีสถานะ AWAITING_RECEIVE/RECEIVED (ASSET_PURCHASE/PURCHASE_TAX_INVOICE)
export const invoiceReceivedCol: DocColumn<ListRow> = {
  key: "invoiceReceived",
  header: "ใบกำกับ",
  render: (r) => (r.status === "RECEIVED" ? "✓ รับแล้ว" : "รอรับ"),
};
