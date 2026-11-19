// ACC T6.6 (เลน 2) — ใบพิมพ์ภาษาอังกฤษครบ: ชื่อเอกสาร · วันที่ · จำนวนเงินเป็นตัวอักษร · ป้ายของกล่องที่ยังเป็นไทย (ใบลด/เพิ่มหนี้ · ได้รับเงินแล้ว · สกุลเงิน · ใบรับสินค้า)
//   skill common-vat-invoice §5 [V]: ใบกำกับทำเป็นภาษาไทยหรือภาษาอังกฤษก็ได้ แต่ต้องเป็นหน่วยเงินตราไทย (ป.86/2542 ข้อ 8) — ภาษาอื่นไม่มีในระบบ
import { bahtText } from "./totals";

export type Lang = "TH" | "EN";

/** ชื่อเอกสารภาษาอังกฤษ (ทุกชนิดที่พิมพ์ได้) */
export const DOC_TITLE_EN: Record<string, string> = {
  QUOTATION: "Quotation",
  INVOICE: "Invoice / Delivery Note",
  RECEIPT: "Receipt",
  TAX_INVOICE: "Tax Invoice",
  TAX_INVOICE_ABB: "Abbreviated Tax Invoice",
  DEPOSIT_RECEIPT: "Deposit Receipt",
  CREDIT_NOTE: "Credit Note",
  DEBIT_NOTE: "Debit Note",
  BILLING_NOTE: "Billing Note",
  PURCHASE: "Purchase Record",
  EXPENSE: "Expense Record",
  PURCHASE_ORDER: "Purchase Order",
  ASSET_PURCHASE_ORDER: "Asset Purchase Order",
  ASSET_PURCHASE: "Asset Purchase",
  PURCHASE_TAX_INVOICE: "Purchase Tax Invoice",
  DEPOSIT_PAYMENT: "Deposit Payment Voucher",
  CREDIT_NOTE_RECEIVED: "Credit Note Received",
  DEBIT_NOTE_RECEIVED: "Debit Note Received",
  COMBINED_PAYMENT: "Payment Voucher (Combined)",
  GOODS_ISSUE: "Goods Issue",
  GOODS_ISSUE_RETURN: "Goods Issue Return",
  COST_ADJUSTMENT: "Cost Adjustment",
  WHT_CERT: "Withholding Tax Certificate",
  GOODS_RECEIPT: "Goods Receipt",
};

const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** วันที่ภาษาอังกฤษ (ปฏิทินไทยเวลา +07 · ค.ศ.) "19 November 2026" */
export function formatDateEn(d: Date): string {
  const t = new Date(d.getTime() + 7 * 3600_000);
  return `${t.getUTCDate()} ${MONTHS_EN[t.getUTCMonth()]} ${t.getUTCFullYear()}`;
}

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function under1000(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const parts: string[] = [];
  if (h) parts.push(`${ONES[h]} Hundred`);
  if (r) parts.push(r < 20 ? ONES[r]! : `${TENS[Math.floor(r / 10)]}${r % 10 ? `-${ONES[r % 10]}` : ""}`);
  return parts.join(" ");
}

export function numberWordsEn(n: number): string {
  if (n === 0) return "Zero";
  const scales: [number, string][] = [[1_000_000_000_000, "Trillion"], [1_000_000_000, "Billion"], [1_000_000, "Million"], [1000, "Thousand"]];
  const out: string[] = [];
  let rest = Math.floor(n);
  for (const [v, name] of scales) {
    if (rest >= v) {
      out.push(`${under1000(Math.floor(rest / v))} ${name}`);
      rest %= v;
    }
  }
  if (rest) out.push(under1000(rest));
  return out.join(" ");
}

/** จำนวนเงินบาทเป็นตัวอักษรภาษาอังกฤษ — 105050 สตางค์ → "One Thousand Fifty Baht and Fifty Satang Only" */
export function bahtTextEn(satang: number): string {
  const neg = satang < 0;
  const s = Math.abs(Math.round(satang));
  const b = Math.floor(s / 100);
  const st = s % 100;
  const body = `${b ? `${numberWordsEn(b)} Baht` : st ? "" : "Zero Baht"}${st ? `${b ? " and " : ""}${numberWordsEn(st)} Satang` : ""} Only`;
  return `${neg ? "Minus " : ""}${body}`.trim();
}

export function amountInWords(satang: number, lang: Lang): string {
  return lang === "EN" ? bahtTextEn(satang) : bahtText(satang);
}

/** ป้ายของกล่องเสริมบนใบพิมพ์ */
export const PRINT_EXTRA: Record<Lang, {
  amountInWords: string;
  fxTitle: string;
  fxRate: (cur: string, rate: string) => string;
  fxRateDate: string;
  fxSource: string;
  fxForeignTotal: string;
  fxBahtNote: string;
  received: string;
  adjustRef: (section: string) => string;
  adjustOrigNo: (kind: string) => string;
  adjustNoOrig: (ref: string | null) => string;
  adjustOrigDate: string;
  adjustReason: string;
  adjustOrigValue: (prior: number) => string;
  adjustCorrect: string;
  adjustDiff: string;
  adjustVat: (credit: boolean) => string;
  grReceivedBy: string;
  grInspectedBy: string;
  grPo: string;
  sellerFrozen: (d: string) => string;
}> = {
  TH: {
    amountInWords: "จำนวนเงิน (ตัวอักษร)",
    fxTitle: "สกุลเงินต่างประเทศ",
    fxRate: (cur, rate) => `อัตราแลกเปลี่ยน 1 ${cur} = ${rate} บาท`,
    fxRateDate: "วันที่ของอัตรา",
    fxSource: "แหล่งอัตรา",
    fxForeignTotal: "ยอดรวมในสกุลเงินของเอกสาร (อ้างอิง)",
    fxBahtNote: "มูลค่าและภาษีมูลค่าเพิ่มแสดงเป็นเงินบาท",
    received: "ได้รับเงินตามรายการข้างต้นแล้ว",
    adjustRef: (s) => `อ้างอิงเอกสารเดิม (ตาม${s})`,
    adjustOrigNo: (k) => `เลขที่${k}เดิม: `,
    adjustNoOrig: (r) => `ไม่ได้อ้างอิงเอกสารเดิมในระบบ${r ? ` (อ้างอิง ${r})` : ""}`,
    adjustOrigDate: "ลงวันที่",
    adjustReason: "เหตุผลการออก",
    adjustOrigValue: (n) => `มูลค่าสินค้า/บริการตามเอกสารเดิม${n > 0 ? ` (รวมการปรับปรุงก่อนหน้า ${n} ฉบับ)` : ""}`,
    adjustCorrect: "มูลค่าที่ถูกต้อง",
    adjustDiff: "ผลต่าง",
    adjustVat: (c) => (c ? "ภาษีมูลค่าเพิ่มของผลต่าง (ภาษีที่ลดลง)" : "ภาษีมูลค่าเพิ่มของผลต่าง (ภาษีที่เพิ่มขึ้น)"),
    grReceivedBy: "ผู้รับสินค้า",
    grInspectedBy: "ผู้ตรวจรับ",
    grPo: "อ้างอิงใบสั่งซื้อ",
    sellerFrozen: (d) => `ข้อมูลผู้ขาย ณ วันที่ออก ${d}`,
  },
  EN: {
    amountInWords: "Amount in words",
    fxTitle: "Foreign currency",
    fxRate: (cur, rate) => `Exchange rate 1 ${cur} = ${rate} THB`,
    fxRateDate: "Rate date",
    fxSource: "Rate source",
    fxForeignTotal: "Total in document currency (reference)",
    fxBahtNote: "Values and VAT are stated in Thai Baht",
    received: "Received the payment for the items above",
    adjustRef: (s) => `Original document (under ${s})`,
    adjustOrigNo: (k) => `Original ${k} no.: `,
    adjustNoOrig: (r) => `No original document in the system${r ? ` (reference ${r})` : ""}`,
    adjustOrigDate: "Dated",
    adjustReason: "Reason",
    adjustOrigValue: (n) => `Value per original document${n > 0 ? ` (incl. ${n} earlier adjustment${n > 1 ? "s" : ""})` : ""}`,
    adjustCorrect: "Correct value",
    adjustDiff: "Difference",
    adjustVat: (c) => (c ? "VAT on the difference (decrease)" : "VAT on the difference (increase)"),
    grReceivedBy: "Received by",
    grInspectedBy: "Inspected by",
    grPo: "Purchase order",
    sellerFrozen: (d) => `Seller details as issued on ${d}`,
  },
};

/** ACC T6 Job 0 ข้อ 4 (เลน 2) ▸ เหตุผลใบลด/เพิ่มหนี้บนใบพิมพ์ภาษาอังกฤษ (รหัสเดียวกับ ADJUST_NOTE_REASONS · เหตุผลที่ร้านพิมพ์เองคงตามที่พิมพ์) */
export const ADJUST_REASON_EN: Record<string, string> = {
  CN_DEPOSIT_REFUND: "Refund of advance payment / security deposit / deposit / booking money as agreed",
  CN_SERVICE_DEFECT: "Defective service / service not as specified",
  CN_SERVICE_NOT_PROVIDED: "Service not provided under the contract",
  DN_GOODS_OVER: "Goods delivered in excess of the agreed quantity",
  DN_SERVICE_OVER: "Service provided in excess of the agreement",
  DN_PRICE_UNDER: "Price calculated lower than the actual price",
};
