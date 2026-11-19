// ACC T6.5 (เลน 2) — สกุลเงินต่างประเทศ: ตัวคิดล้วน (ใช้ได้ทั้ง server และ client) · design note ledger/wo-notes/T6.5.md
//
// skill shark-thai-law common-vat-invoice §6 [V]: ใบกำกับเป็นหน่วยเงินตราไทย (ม.86/4 ว.สอง) · แสดงมูลค่าและ VAT เป็นบาท
//   ด้วย (1) อัตราซื้อของธนาคารพาณิชย์ในแต่ละวัน หรือ (2) อัตราอ้างอิงประจำวัน ธปท. — ใช้วิธีหนึ่งแล้วใช้ตลอดไป (ป.132/2548 ข้อ 5)
// เงินทุกสกุลเก็บเป็นหน่วยย่อย ×100 (Int) · อัตรา = บาทต่อ 1 หน่วย ทศนิยม 6 ตำแหน่ง · คำนวณด้วย BigInt (ไม่มี float) ปัดครึ่งขึ้น

export const FX_RATE_SOURCES = ["BANK_BUY", "BOT_REF"] as const;
export type FxRateSource = (typeof FX_RATE_SOURCES)[number];
export const FX_RATE_SOURCE_LABEL_TH: Record<FxRateSource, string> = {
  BANK_BUY: "อัตราซื้อของธนาคารพาณิชย์ในแต่ละวัน",
  BOT_REF: "อัตราอ้างอิงประจำวันของธนาคารแห่งประเทศไทย (อัตราซื้อถัวเฉลี่ย)",
};
export const FX_RATE_SOURCE_LABEL_EN: Record<FxRateSource, string> = {
  BANK_BUY: "Commercial bank buying rate of the day",
  BOT_REF: "Bank of Thailand daily reference rate (average buying rate)",
};

/** สกุลที่เลือกได้บนจอ (พิมพ์ ISO 4217 อื่นได้ทาง REST) */
export const FX_COMMON_CURRENCIES = ["USD", "EUR", "JPY", "CNY", "GBP", "SGD", "AUD", "HKD", "MYR", "KRW", "CHF", "INR"] as const;

const M = BigInt(1_000_000);
const Z = BigInt(0);
const TWO = BigInt(2);

export const isThb = (c: string | null | undefined): boolean => !c || c.trim().toUpperCase() === "THB";

export function normCurrency(c: unknown): string | null {
  const t = String(c ?? "").trim().toUpperCase();
  if (!t || t === "THB") return null;
  return /^[A-Z]{3}$/.test(t) ? t : null;
}

/** "36.5" | 36.5 → 36500000 (micro-baht ต่อ 1 หน่วย) · ไม่ถูกต้อง/≤0 = null */
export function rateMicro(rate: unknown): bigint | null {
  const t = typeof rate === "number" ? (Number.isFinite(rate) ? rate.toFixed(6) : "") : String(rate ?? "").trim();
  const m = /^(\d{1,9})(?:\.(\d{1,6})\d*)?$/.exec(t);
  if (!m) return null;
  const v = BigInt(m[1]!) * M + BigInt((m[2] ?? "").padEnd(6, "0") || "0");
  return v > Z ? v : null;
}

/** micro → "36.500000" */
export function rateText(micro: bigint): string {
  const w = micro / M;
  const f = (micro % M).toString().padStart(6, "0");
  return `${w}.${f}`;
}

/** ปัดครึ่งขึ้น (ค่าบวก/ลบสมมาตร) ของ a/b */
function divRound(a: bigint, b: bigint): bigint {
  const neg = a < Z !== b < Z;
  const x = a < Z ? -a : a;
  const y = b < Z ? -b : b;
  const q = (x * TWO + y) / (y * TWO);
  return neg ? -q : q;
}

/** ยอดสกุลต่างประเทศ (×100) × อัตรา → สตางค์ */
export function fcToSatang(fcMinor: number, micro: bigint): number {
  return Number(divRound(BigInt(Math.round(fcMinor)) * micro, M));
}

/** สตางค์ ÷ อัตรา → ยอดสกุลต่างประเทศ (×100) */
export function satangToFc(satang: number, micro: bigint): number {
  return Number(divRound(BigInt(Math.round(satang)) * M, micro));
}

export type FxLineIn = { unitPrice: number; discount?: number };

/** ราคา/ส่วนลดบรรทัดที่กรอกเป็นสกุลเอกสาร → บาท (ต่อหน่วยราคา · ปัดครึ่งขึ้น) */
export function fxLineToBaht<T extends FxLineIn>(l: T, micro: bigint): T & { fcUnitPrice: number; fcDiscount: number } {
  return {
    ...l,
    fcUnitPrice: l.unitPrice,
    fcDiscount: l.discount ?? 0,
    unitPrice: fcToSatang(l.unitPrice, micro),
    discount: fcToSatang(l.discount ?? 0, micro),
  };
}

/**
 * กำไร(+)/ขาดทุน(−) จากอัตราแลกเปลี่ยนที่เกิดขึ้นจริงของรายการรับ/จ่าย 1 รายการ
 * - carrying = ยอดหนี้ที่ตัด (บาท ตามอัตราของเอกสาร · งวดปิดยอด = บาทคงเหลือทั้งหมด)
 * - settled  = ยอดสกุลต่างประเทศ × อัตราวันรับ/จ่าย
 * - ลูกหนี้ (รับเงิน): ได้บาทมากกว่าหนี้ = กำไร · เจ้าหนี้ (จ่ายเงิน): จ่ายบาทน้อยกว่าหนี้ = กำไร
 */
export function fxSettlement(o: {
  fcAmount: number;
  docMicro: bigint;
  payMicro: bigint;
  /** ยอดบาทคงค้างของเอกสาร (หลังหักรายการก่อน ๆ และ WHT ของรายการนี้) */
  bahtOutstanding: number;
  /** ยอดสกุลต่างประเทศคงค้าง (×100) ก่อนรายการนี้ */
  fcOutstanding: number;
  payable: boolean;
}): { carrying: number; settled: number; gainLoss: number; closes: boolean } {
  const closes = o.fcAmount >= o.fcOutstanding;
  const carrying = closes ? Math.max(0, o.bahtOutstanding) : Math.min(Math.max(0, o.bahtOutstanding), fcToSatang(o.fcAmount, o.docMicro));
  const settled = fcToSatang(o.fcAmount, o.payMicro);
  const gainLoss = o.payable ? carrying - settled : settled - carrying;
  return { carrying, settled, gainLoss, closes };
}

/** "1,234.56" ของหน่วยย่อย ×100 */
export function fcText(minor: number | null | undefined, currency: string | null | undefined): string {
  const v = (minor ?? 0) / 100;
  return `${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency ?? ""}`.trim();
}
