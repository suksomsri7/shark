import type { AccountVatMode } from "@prisma/client";

// ─────────────────────────────────────────────────────────────
// totals.ts — คณิตศาสตร์เงินของโมดูลบัญชี **ที่เดียว** (WO 1.3)
//
// 🔴 ไฟล์นี้ต้อง "บริสุทธิ์" เสมอ: ห้าม import prisma / next/headers / อะไรที่เป็น server-only
//    เพราะฟอร์ม `DocEditorV2` (client component) import ตรงมาใช้พรีวิวยอดสด ๆ ระหว่างพิมพ์
//    และ server action ก็เรียกตัวเดียวกันคำนวณใหม่ก่อนบันทึก ⇒ ตัวเลขฝั่งจอกับฝั่ง DB
//    ไม่มีวันต่างกันเพราะ "สองสูตร" (บั๊กคลาสสิกของฟอร์มเอกสาร)
//    ⚠️ import type จาก @prisma/client ได้ (type ถูกลบตอน compile ไม่ติดไปใน bundle)
//
// หน่วยเงิน = **สตางค์ (integer)** ทุกตัวแปร ทุก return — ห้ามมี float บาทโผล่ในไฟล์นี้
//
// ของเดิม (computeTotals/lineAmount/allocateProportional) ย้ายมาจาก service.ts ทั้งดุ้น
// แล้ว service.ts re-export กลับ ⇒ ผู้เรียกเดิม (expense.ts · gl · qc-account-cpa) ไม่ต้องแก้แม้แต่บรรทัดเดียว
// ─────────────────────────────────────────────────────────────

// ─────────────────── ชั้นที่ 1: ของเดิม (ย้ายมาจาก service.ts) ───────────────────

export type LineInput = {
  description: string;
  qty: number;
  unitName?: string | null;
  unitPrice: number; // สตางค์
  discount?: number; // สตางค์
  vatRateBp?: number;
};

export function lineAmount(l: LineInput): number {
  const gross = Math.round((l.qty || 0) * (l.unitPrice || 0));
  return Math.max(0, gross - (l.discount || 0));
}

// กระจายยอด (เช่น ส่วนลดท้ายบิล) ตามสัดส่วนน้ำหนักแต่ละบรรทัด — largest remainder ให้ผลรวมตรงเป๊ะ
// (ledger-M11: ส่วนลดท้ายบิลข้ามหลายอัตรา VAT → allocate ตามสัดส่วนฐานแต่ละบรรทัด/อัตรา)
export function allocateProportional(total: number, weights: number[]): number[] {
  const sumW = weights.reduce((a, b) => a + b, 0);
  if (total <= 0 || sumW <= 0) return weights.map(() => 0);
  const raw = weights.map((w) => (total * w) / sumW);
  const out = raw.map((r) => Math.floor(r));
  let rem = total - out.reduce((a, b) => a + b, 0);
  const order = raw
    .map((r, i) => ({ i, frac: r - Math.floor(r) }))
    .sort((a, b) => b.frac - a.frac);
  for (let k = 0; rem > 0 && order.length > 0; k++, rem--) out[order[k % order.length].i] += 1;
  return out;
}

// อัตรา VAT ต่อบรรทัด (basis point): -1 = ยกเว้น, 0 = 0% → คิดเป็น 0 · ไม่จด VAT / vatMode NONE → 0 ทุกบรรทัด
function lineRateBp(
  l: LineInput,
  vatMode: AccountVatMode,
  vatRegistered: boolean,
  fallbackBp: number,
): number {
  if (vatMode === "NONE" || !vatRegistered) return 0;
  const bp = l.vatRateBp ?? fallbackBp;
  return bp > 0 ? Math.round(bp) : 0;
}

// ─────────────────── TAXOPT F2 · การปัด VAT ต่อบรรทัด/ต่อเอกสาร ───────────────────
// skill shark-thai-law common-vat-invoice.md §20 [V]: ป.86/2542 ข้อ 4(6) เศษตัวที่สามหลังจุดทศนิยม < 5 ปัดทิ้ง · ≥ 5 ปัดขึ้น
//   ราคารวม VAT ถอดด้วย r/(100+r) · ปัดต่อบรรทัดหรือต่อเอกสาร: ไม่พบกฎ [U] ⇒ ตัวเลือกของสมุด
//   LINE (ค่าเริ่ม = พฤติกรรมเดิม) = VAT ต่อบรรทัดแล้วรวม · DOCUMENT = VAT ของฐานรวมต่ออัตรา แล้วเกลี่ยกลับลงบรรทัด
//   (largest remainder จำนวนเต็มล้วน) ให้ VAT บรรทัดรวม = VAT หัวเอกสารพอดี (รายงาน/ใบพิมพ์/e-Tax ใช้ VAT ต่อบรรทัด)
// คณิตศาสตร์ = จำนวนเต็มล้วน (สตางค์ × basis point · BigInt) — ไม่มี float ที่ .5 (ดู halfUpDiv)

/** วิธีปัด VAT ของเอกสาร — ตรงกับ enum `AccountVatRounding` ใน schema · null/ไม่ส่ง = LINE (เอกสารเดิมทุกใบ) */
export type VatRounding = "LINE" | "DOCUMENT";
export const VAT_ROUNDINGS: readonly VatRounding[] = ["LINE", "DOCUMENT"];
export function isVatRounding(v: unknown): v is VatRounding {
  return v === "LINE" || v === "DOCUMENT";
}
export function vatRoundingOf(v: string | null | undefined): VatRounding {
  return v === "DOCUMENT" ? "DOCUMENT" : "LINE";
}
/**
 * TAXOPT-REVIEW ข้อ 10 (มติผู้คุม) ▸ ชนิดเอกสารที่ "ปัดต่อเอกสาร" ของสมุดมีผล = เอกสารฝั่งขาย (OUT) เท่านั้น ·
 *   ฝั่งซื้อ/ค่าใช้จ่าย/ใบที่รับมา (IN · ใบสั่งซื้อ · ใบรับสินค้า) = ต่อบรรทัดเสมอ — ภาษีซื้อต้องตรงใบกำกับของผู้ขาย (skill CVI §17)
 */
export const VAT_ROUNDING_DOC_TYPES: readonly string[] = ["QUOTATION", "INVOICE", "RECEIPT", "TAX_INVOICE", "TAX_INVOICE_ABB", "DEPOSIT_RECEIPT", "CREDIT_NOTE", "DEBIT_NOTE", "BILLING_NOTE"];
export function vatRoundingAppliesTo(docType: string): boolean {
  return VAT_ROUNDING_DOC_TYPES.includes(docType);
}

/** ปัดครึ่งขึ้นของ num/den แบบตรงตัว (num ≥ 0 · den > 0) — floor((2·num + den) / (2·den)) */
export function halfUpDiv(num: number | bigint, den: number | bigint): number {
  const n = BigInt(num);
  const d = BigInt(den);
  if (n <= BigInt(0)) return 0;
  return Number((BigInt(2) * n + d) / (BigInt(2) * d));
}

/** VAT ของฐาน (สตางค์) ที่อัตรา bp — EXCLUDE: ฐาน × r · INCLUDE: ฐานรวม VAT × r/(1+r) · ปัดครึ่งขึ้นตรงตัว (§20) */
export function vatOfBase(base: number, bp: number, vatMode: AccountVatMode): number {
  if (bp <= 0 || base <= 0) return 0;
  const n = BigInt(Math.round(base)) * BigInt(bp);
  return vatMode === "INCLUDE" ? halfUpDiv(n, 10000 + bp) : halfUpDiv(n, 10000);
}

/**
 * กระจายจำนวนเต็ม `total` ตามน้ำหนัก (จำนวนเต็ม ≥ 0) — largest remainder แบบจำนวนเต็มล้วน · ผลรวม = total พอดี
 * เศษเท่ากัน → บรรทัดที่มาก่อนได้ก่อน (กำหนดได้แน่นอน) · น้ำหนัก 0 ไม่ได้ส่วนเลย
 */
export function allocateExact(total: number, weights: readonly number[]): number[] {
  const w = weights.map((x) => BigInt(Math.max(0, Math.round(x))));
  const sumW = w.reduce((a, b) => a + b, BigInt(0));
  if (total <= 0 || sumW <= BigInt(0)) return weights.map(() => 0);
  const T = BigInt(total);
  const out = w.map((x) => Number((T * x) / sumW));
  const rems = w.map((x, i) => ({ i, r: (T * x) % sumW }));
  let left = total - out.reduce((a, b) => a + b, 0);
  rems.sort((a, b) => (a.r === b.r ? a.i - b.i : a.r > b.r ? -1 : 1));
  for (let k = 0; left > 0 && k < rems.length; k++, left--) out[rems[k].i] += 1;
  return out;
}

/** รายละเอียดต่อบรรทัดที่ `computeTotals` คิดไว้ระหว่างทาง — ฟอร์ม V2 ใช้แสดงคอลัมน์ "มูลค่าก่อนภาษี" */
export type LineBreakdown = {
  /** ฐานบรรทัดตามที่ป้อน (qty×ราคา − ส่วนลดบรรทัด) — INCL_VAT = รวม VAT แล้ว */
  base: number;
  /** ส่วนลดท้ายบิลที่ตกมาที่บรรทัดนี้ */
  docDiscount: number;
  /** มูลค่าก่อนภาษีหลังหักส่วนลดทุกชั้น (= ฐานรายได้/ค่าใช้จ่ายของบรรทัด) */
  net: number;
  /** VAT ของบรรทัด */
  vat: number;
  /** ยอดรวมของบรรทัด (net + vat) */
  gross: number;
};

export type Totals = {
  subTotal: number;
  vatAmount: number;
  grandTotal: number;
  /** WO 1.3 (additive): รายละเอียดต่อบรรทัด — ผู้เรียกเดิมไม่ต้องอ่านก็ได้ */
  lines: LineBreakdown[];
};

// คำนวณยอดทั้งเอกสาร — ใช้ vatRateBp จริงต่อบรรทัด (pipeline-M5) + กระจายส่วนลดท้ายบิลตามสัดส่วนฐาน (ledger-M11)
// contract กับ gl.postDocument: afterDiscount = subTotal − discountAmount = ฐานรายได้สุทธิ (สมดุลทั้ง EXCLUDE/INCLUDE)
// TAXOPT F2: `vatRounding` ไม่ส่ง/null/LINE = ต่อบรรทัด (เดิม · จำนวนเต็มล้วนแทน float — ผลที่ 7% เท่าเดิมทุกค่า) · DOCUMENT = ต่อเอกสาร
export function computeTotals(input: {
  lines: LineInput[];
  discountAmount?: number;
  depositDeducted?: number;
  vatMode: AccountVatMode;
  vatRegistered: boolean;
  vatRateBp: number;
  vatRounding?: VatRounding | string | null;
}): Totals {
  const bases = input.lines.map(lineAmount); // ฐานบรรทัด (ตามที่ป้อน: EXCLUDE=ก่อน VAT, INCLUDE=รวม VAT)
  const baseSum = bases.reduce((a, b) => a + b, 0);
  const docDiscount = Math.min(Math.max(0, input.discountAmount || 0), baseSum);
  const discAlloc = allocateProportional(docDiscount, bases);
  const afterBases = bases.map((b, i) => Math.max(0, b - discAlloc[i]));
  const rates = input.lines.map((l) => lineRateBp(l, input.vatMode, input.vatRegistered, input.vatRateBp));
  const vatMode: AccountVatMode = input.vatMode === "INCLUDE" ? "INCLUDE" : "EXCLUDE";

  // VAT ต่อบรรทัด
  const lineVats: number[] = afterBases.map((ab, i) => vatOfBase(ab, rates[i], vatMode));
  if (vatRoundingOf(input.vatRounding) === "DOCUMENT") {
    // ต่อเอกสาร: ต่อกลุ่มอัตรา VAT = ปัดครึ่งขึ้น(Σ ฐานกลุ่ม × อัตรา) → เกลี่ยกลับลงบรรทัดตามฐาน (largest remainder)
    const groups = new Map<number, number[]>();
    rates.forEach((bp, i) => {
      if (bp <= 0) return;
      const g = groups.get(bp) ?? [];
      g.push(i);
      groups.set(bp, g);
    });
    for (const [bp, idx] of groups) {
      const gVat = vatOfBase(idx.reduce((s, i) => s + afterBases[i], 0), bp, vatMode);
      const alloc = allocateExact(gVat, idx.map((i) => afterBases[i]));
      idx.forEach((i, k) => (lineVats[i] = alloc[k]));
    }
  }

  let vatAmount = 0;
  let incomeNet = 0; // ฐานรายได้สุทธิ (หลังหักส่วนลดท้ายบิล ก่อน VAT) ทุกบรรทัดรวมกัน
  let grandBeforeDeposit = 0;
  const breakdown: LineBreakdown[] = [];
  input.lines.forEach((_l, i) => {
    const afterBase = afterBases[i];
    let net = afterBase;
    let vat = 0;
    if (rates[i] > 0) {
      vat = lineVats[i];
      if (vatMode === "INCLUDE") {
        net = afterBase - vat;
        grandBeforeDeposit += afterBase; // ราคารวม VAT แล้ว
      } else {
        grandBeforeDeposit += afterBase + vat;
      }
    } else {
      grandBeforeDeposit += afterBase;
    }
    vatAmount += vat;
    incomeNet += net;
    breakdown.push({ base: bases[i], docDiscount: discAlloc[i], net, vat, gross: net + vat });
  });

  // subTotal นิยามให้ (subTotal − discountAmount) = incomeNet เพื่อให้ gl สมดุลทั้งสองโหมด
  const subTotal = incomeNet + docDiscount;
  const grandTotal = Math.max(0, grandBeforeDeposit - (input.depositDeducted || 0));
  return { subTotal, vatAmount, grandTotal, lines: breakdown };
}

// ─────────────────── ชั้นที่ 2: ตัวอักษรไทย (จำนวนเงิน) ───────────────────

const TH_DIGIT = ["", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"];
const TH_PLACE = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน"];

/** อ่านจำนวนเต็ม ≤ 6 หลัก เป็นคำไทย (ตัวช่วยภายในของ bahtText) */
function readSixDigits(n: number): string {
  let out = "";
  const s = String(n);
  const len = s.length;
  for (let i = 0; i < len; i++) {
    const d = Number(s[i]);
    const place = len - i - 1;
    if (d === 0) continue;
    if (place === 1 && d === 1) out += "สิบ"; // สิบ ไม่ใช่ หนึ่งสิบ
    else if (place === 1 && d === 2) out += "ยี่สิบ";
    else if (place === 0 && d === 1 && len > 1) out += "เอ็ด"; // ...เอ็ด ไม่ใช่ ...หนึ่ง
    else out += TH_DIGIT[d] + TH_PLACE[place];
  }
  return out;
}

/** อ่านจำนวนเต็มบวกเป็นคำไทย (รองรับหลักล้านซ้อน) */
export function readThaiInteger(n: number): string {
  const v = Math.floor(Math.abs(n));
  if (v === 0) return "ศูนย์";
  const chunks: number[] = []; // แบ่งทีละ 6 หลัก (หน่วย "ล้าน" ซ้อนกันได้)
  let rest = v;
  while (rest > 0) {
    chunks.unshift(rest % 1_000_000);
    rest = Math.floor(rest / 1_000_000);
  }
  return chunks
    .map((c, i) => {
      if (c === 0) return "";
      const isLast = i === chunks.length - 1;
      return readSixDigits(c) + (isLast ? "" : "ล้าน");
    })
    .join("");
}

/**
 * จำนวนเงิน (สตางค์) → ตัวอักษรไทยบนเอกสาร เช่น 2_490_000 → "สองหมื่นสี่พันเก้าร้อยบาทถ้วน"
 * ติดลบ → นำหน้าด้วย "ลบ" · มีเศษสตางค์ → "…บาทยี่สิบห้าสตางค์"
 */
export function bahtText(satang: number): string {
  const safe = Number.isFinite(satang) ? Math.round(satang) : 0;
  const sign = safe < 0 ? "ลบ" : "";
  const abs = Math.abs(safe);
  const baht = Math.floor(abs / 100);
  const st = abs % 100;
  const bahtWords = `${readThaiInteger(baht)}บาท`;
  return sign + bahtWords + (st === 0 ? "ถ้วน" : `${readThaiInteger(st)}สตางค์`);
}

// ─────────────────── ชั้นที่ 3: สูตรของฟอร์ม V2 (§5.2 C + E) ───────────────────

/** ประเภทราคา (§5.2 B) — ตรงกับ enum `AccountPriceMode` ใน schema */
export type PriceMode = "EXCL_VAT" | "INCL_VAT" | "NO_VAT";

/** ช่องที่กรอกได้ทั้ง "บาท" และ "%" (§5.2 C, E) */
export type AmountOrPercent = {
  mode: "amount" | "percent";
  /** โหมดบาท: จำนวนสตางค์ */
  satang: number;
  /** โหมด %: basis point (1000 = 10.00%) */
  percentBp: number;
};

export const ZERO_DISCOUNT: AmountOrPercent = { mode: "amount", satang: 0, percentBp: 0 };

/** บรรทัดในฟอร์ม V2 — ส่วนลดเป็น "ต่อหน่วย" ตามสเปค (§5.2 C) */
export type DocTotalsLine = {
  qty: number;
  unitPriceSatang: number;
  /** ส่วนลด/หน่วย — โหมดบาท = สตางค์ต่อหน่วย · โหมด % = % ของราคาทั้งบรรทัด */
  discount?: AmountOrPercent;
  /** 700 = 7% · 0 = 0% · -1 = ยกเว้น */
  vatRateBp?: number;
  /** หัก ณ ที่จ่ายต่อบรรทัด — 300 = 3% (null/0 = ไม่หัก) */
  whtRateBp?: number | null;
};

export type DocTotalsInput = {
  lines: DocTotalsLine[];
  priceMode: PriceMode;
  vatRegistered: boolean;
  /** อัตรา VAT ของกิจการ (ใช้เมื่อบรรทัดไม่ระบุ) */
  vatRateBp: number;
  /** ส่วนลดท้ายบิล (§5.2 E "ส่วนลดรวม ✏") */
  docDiscount?: AmountOrPercent;
  /** หักเงินมัดจำ — WO 1.4 เป็นคนเติมของจริง ฟอร์มนี้ส่ง 0 */
  depositDeductedSatang?: number;
  /** TAXOPT F2 ▸ วิธีปัด VAT (ค่าของสมุด/สำเนาบนเอกสาร) · ไม่ส่ง = LINE ◂ */
  vatRounding?: VatRounding | string | null;
};

export type DocTotalsLineOut = LineBreakdown & {
  /** qty × ราคา/หน่วย ก่อนส่วนลดใด ๆ */
  gross0: number;
  /** ส่วนลดของบรรทัด (แปลงเป็นสตางค์แล้ว ไม่ว่ากรอกมาแบบ ฿ หรือ %) */
  lineDiscount: number;
  /** หัก ณ ที่จ่ายของบรรทัด (คิดจาก net) */
  wht: number;
};

export type DocTotals = {
  lines: DocTotalsLineOut[];
  /** รวมเป็นเงิน (ก่อนหักส่วนลดท้ายบิล · ก่อน VAT) */
  subTotal: number;
  /** ส่วนลดรวมท้ายบิล (สตางค์ · clamp ไม่เกิน subTotal) */
  discountAmount: number;
  /** หลังหักส่วนลด (= subTotal − discountAmount) */
  afterDiscount: number;
  vatAmount: number;
  /** จำนวนเงินทั้งสิ้น (กล่องเข้ม · รวม VAT · **ยังไม่หัก** WHT/มัดจำ) */
  grandTotal: number;
  whtTotal: number;
  depositDeducted: number;
  /** ยอดที่ต้องชำระ = grandTotal − WHT − มัดจำ */
  dueTotal: number;
  /** ตัวอักษรของ grandTotal */
  grandTotalWords: string;
  /** vatMode ที่ต้องบันทึกลง DB (แปลงจาก priceMode + สถานะจด VAT) */
  vatMode: AccountVatMode;
  /** ACC T1.8b ▸ ฐาน/VAT ต่อกลุ่มอัตรา (มาตรฐาน · 0% · ยกเว้น) — ว่าง = เอกสารไม่มี VAT (ไม่จด/ไม่มี VAT) ◂ */
  rateGroups: VatRateGroup[];
};

/** ประเภทราคา (UI) → vatMode (DB) · ไม่จด VAT = NONE เสมอ (กติกา A3 เดิมของ service) */
export function vatModeOf(priceMode: PriceMode, vatRegistered: boolean): AccountVatMode {
  if (!vatRegistered) return "NONE";
  if (priceMode === "INCL_VAT") return "INCLUDE";
  if (priceMode === "NO_VAT") return "NONE";
  return "EXCLUDE";
}

/** vatMode (DB) → ประเภทราคา (UI) */
export function priceModeOf(vatMode: AccountVatMode): PriceMode {
  if (vatMode === "INCLUDE") return "INCL_VAT";
  if (vatMode === "NONE") return "NO_VAT";
  return "EXCL_VAT";
}

/** ส่วนลด/หน่วย (฿ หรือ %) → ส่วนลดรวมของบรรทัดเป็นสตางค์ */
export function lineDiscountSatang(l: DocTotalsLine): number {
  const gross = Math.round((l.qty || 0) * (l.unitPriceSatang || 0));
  const d = l.discount;
  if (!d) return 0;
  const raw =
    d.mode === "percent"
      ? Math.round((gross * (d.percentBp || 0)) / 10000)
      : Math.round((d.satang || 0) * (l.qty || 0)); // กรอกเป็น "ต่อหน่วย" → คูณจำนวน
  return Math.min(Math.max(0, raw), Math.max(0, gross));
}

/**
 * 🔵 สูตรเดียวของฟอร์มเอกสาร V2 (§5.2 C + E)
 * รับค่าที่ผู้ใช้กรอก → คืนตัวเลขทุกช่องในบล็อกสรุปยอด + รายละเอียดต่อบรรทัด
 * เรียกได้ทั้งฝั่ง client (พรีวิว) และ server action (คำนวณใหม่ก่อนบันทึก — ห้ามเชื่อค่าจากจอ)
 */
export function computeDocTotals(input: DocTotalsInput): DocTotals {
  const vatMode = vatModeOf(input.priceMode, input.vatRegistered);

  // 1) แปลงบรรทัด V2 → LineInput ของสูตรเดิม (ส่วนลด/หน่วย → ส่วนลดรวมบรรทัด)
  const lineDiscounts = input.lines.map(lineDiscountSatang);
  const legacy: LineInput[] = input.lines.map((l, i) => ({
    description: "",
    qty: l.qty || 0,
    unitPrice: l.unitPriceSatang || 0,
    discount: lineDiscounts[i],
    vatRateBp: l.vatRateBp,
  }));

  // 2) ส่วนลดท้ายบิล: % คิดจากผลรวมฐานบรรทัด
  const baseSum = legacy.reduce((s, l) => s + lineAmount(l), 0);
  const dd = input.docDiscount;
  const docDiscountRaw = !dd
    ? 0
    : dd.mode === "percent"
      ? Math.round((baseSum * (dd.percentBp || 0)) / 10000)
      : dd.satang || 0;
  const docDiscount = Math.min(Math.max(0, docDiscountRaw), baseSum);

  // 3) สูตรเดิมทำงานหลัก (VAT ต่อบรรทัด + กระจายส่วนลดท้ายบิล) — ไม่หักมัดจำที่ชั้นนี้
  const t = computeTotals({
    lines: legacy,
    discountAmount: docDiscount,
    depositDeducted: 0,
    vatMode,
    vatRegistered: input.vatRegistered,
    vatRateBp: input.vatRateBp,
    vatRounding: input.vatRounding,
  });

  // 4) หัก ณ ที่จ่ายต่อบรรทัด — ฐาน = มูลค่าก่อนภาษีของบรรทัด (หลังส่วนลดทุกชั้น)
  const lines: DocTotalsLineOut[] = t.lines.map((b, i) => {
    const src = input.lines[i];
    const rateBp = src?.whtRateBp ?? 0;
    const wht = rateBp > 0 ? Math.round((b.net * rateBp) / 10000) : 0;
    return {
      ...b,
      gross0: Math.round((src?.qty || 0) * (src?.unitPriceSatang || 0)),
      lineDiscount: lineDiscounts[i] ?? 0,
      wht,
    };
  });
  const whtTotal = lines.reduce((s, l) => s + l.wht, 0);

  const depositDeducted = Math.max(0, input.depositDeductedSatang ?? 0);
  const dueTotal = Math.max(0, t.grandTotal - whtTotal - depositDeducted);

  return {
    lines,
    subTotal: t.subTotal,
    discountAmount: docDiscount,
    afterDiscount: t.subTotal - docDiscount,
    vatAmount: t.vatAmount,
    grandTotal: t.grandTotal,
    whtTotal,
    depositDeducted,
    dueTotal,
    grandTotalWords: bahtText(t.grandTotal),
    vatMode,
    rateGroups: vatRateGroups(legacy.map((l) => l.vatRateBp), t.lines, vatMode, input.vatRegistered, input.vatRateBp),
  };
}

// ─────────────────── ACC T1.8b · กลุ่มอัตรา VAT ของเอกสาร (ฟอร์ม · หน้ารายละเอียด · ใบพิมพ์) ───────────────────
// skill common-vat-invoice.md §2 §19–§21: ยอดขายแยกตามอัตรา (มาตรฐาน · 0% · ยกเว้น) · ไม่มีบรรทัดเสียภาษี = ไม่มีแถว "VAT 7% ฿0.00"

/** ฐาน (ก่อน VAT หลังส่วนลดทุกชั้น) + VAT ต่อกลุ่มอัตรา · rateBp: >0 = อัตราจริง · 0 = 0% · −1 = ยกเว้น */
export type VatRateGroup = { rateBp: number; base: number; vat: number };

/** รวมผลต่อบรรทัดของ computeTotals เป็นกลุ่มอัตรา (อัตราไม่ระบุ = อัตราของกิจการ) · ไม่จด VAT / vatMode NONE = [] */
export function vatRateGroups(
  rates: readonly (number | null | undefined)[],
  breakdown: readonly { net: number; vat: number }[],
  vatMode: AccountVatMode,
  vatRegistered: boolean,
  fallbackBp: number,
): VatRateGroup[] {
  if (vatMode === "NONE" || !vatRegistered) return [];
  const by = new Map<number, VatRateGroup>();
  breakdown.forEach((b, i) => {
    const raw = rates[i] ?? fallbackBp;
    const bp = raw > 0 ? raw : raw === 0 ? 0 : -1;
    const g = by.get(bp) ?? { rateBp: bp, base: 0, vat: 0 };
    g.base += b.net;
    g.vat += b.vat;
    by.set(bp, g);
  });
  return [...by.values()].sort((a, b) => b.rateBp - a.rateBp);
}

/** กลุ่มอัตราของเอกสารที่บันทึกแล้ว (amount ต่อบรรทัด = ฐานตามที่ป้อน) — ตัวคิดเดียวกับฟอร์ม */
export function docVatRateGroups(doc: {
  lines: readonly { amount: number; vatRateBp: number | null }[];
  discountAmount: number;
  vatMode: AccountVatMode;
  vatRegistered: boolean;
  vatRateBp: number;
  /** TAXOPT F2 ▸ สำเนาวิธีปัดบนเอกสาร (null = LINE) ◂ */
  vatRounding?: VatRounding | string | null;
}): VatRateGroup[] {
  const t = computeTotals({
    lines: doc.lines.map((l) => ({ description: "", qty: 1, unitPrice: l.amount, vatRateBp: l.vatRateBp ?? undefined })),
    discountAmount: doc.discountAmount,
    vatMode: doc.vatMode,
    vatRegistered: doc.vatRegistered,
    vatRateBp: doc.vatRateBp,
    vatRounding: doc.vatRounding,
  });
  return vatRateGroups(doc.lines.map((l) => l.vatRateBp), t.lines, doc.vatMode, doc.vatRegistered, doc.vatRateBp);
}

export type VatSummaryRow = { key: string; label: string; satang: number; kind: "base" | "vat" };

const VAT_ROW_LABELS = {
  TH: { taxable: (r: string) => `มูลค่าที่เสียภาษี ${r}`, zero: "มูลค่าอัตราร้อยละ 0", exempt: "มูลค่าที่ได้รับยกเว้นภาษีมูลค่าเพิ่ม", vat: (r: string) => `ภาษีมูลค่าเพิ่ม ${r}` },
  EN: { taxable: (r: string) => `Taxable value ${r}`, zero: "Zero-rated value", exempt: "VAT-exempt value", vat: (r: string) => `VAT ${r}` },
} as const;
const pct = (bp: number) => `${(bp / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}%`;

/**
 * แถวสรุป VAT ของเอกสาร (ฟอร์ม/ใบพิมพ์ใช้ตัวเดียวกัน):
 *   · ไม่มีกลุ่มอัตราบวกที่มียอด = ไม่มีแถว VAT เลย (ไม่แสดง "VAT 7% ฿0.00")
 *   · มีกลุ่มที่มียอดมากกว่าหนึ่งกลุ่ม (ผสม) = แถวฐานต่อกลุ่ม แล้วแถว VAT ต่ออัตราบวก
 *   · กลุ่มเดียวที่เสียภาษี = แถว VAT แถวเดียว (รูปเดิม)
 *   vatOverride = VAT ระดับเอกสารที่บันทึกไว้ (ใบรับมัดจำ/ใบที่ถอด VAT จากกลุ่ม) — ใช้แทนผลรวมของกลุ่มเมื่อมีอัตราบวกกลุ่มเดียว
 */
export function vatSummaryRows(groups: readonly VatRateGroup[], lang: "TH" | "EN" = "TH", vatOverride?: number): VatSummaryRow[] {
  const L = VAT_ROW_LABELS[lang];
  const live = groups.filter((g) => g.base !== 0 || g.vat !== 0);
  const taxable = live.filter((g) => g.rateBp > 0);
  const out: VatSummaryRow[] = [];
  if (live.length > 1) {
    for (const g of live)
      out.push({ key: `base-${g.rateBp}`, kind: "base", satang: g.base, label: g.rateBp > 0 ? L.taxable(pct(g.rateBp)) : g.rateBp === 0 ? L.zero : L.exempt });
  }
  for (const g of taxable) out.push({ key: `vat-${g.rateBp}`, kind: "vat", satang: taxable.length === 1 && typeof vatOverride === "number" ? vatOverride : g.vat, label: L.vat(pct(g.rateBp)) });
  return out;
}
