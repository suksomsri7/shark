// prepaid-vat.ts — TAXOPT F1 ▸ ส่วนของ "ภาษีขายที่ออกไปแล้วตอนขายบัตรแลกบริการ" ที่การใช้/คืนเข้าบัตรแต่ละครั้งพาไป (บริสุทธิ์ล้วน · ไม่ import อะไร) ◂
//
// กติกา (skill shark-thai-law common-vat-invoice §8 แถวแรก [V]: บัตรแลกบริการที่ระบุของผู้ออกเอง = VAT + ใบกำกับตอนรับเงินขายบัตร · ตอนใช้ไม่ออกซ้ำ):
//   ขายบัตร G (รวม VAT) ภาษี V  → Dr เงิน G / Cr 2110 (G − V) / Cr ภาษีขาย V
//   ใช้ x จากบัตร                → ส่วนภาษีที่ "ปล่อย" v(x) ⇒ Dr 2110 (x − v) / Cr รายได้ (x − v) · ไม่มีภาษีขายเพิ่ม
//   ⇒ ใช้ครบทั้งใบ: Σ v = V พอดี · Σ (x − v) = G − V = ยอด 2110 ตอนขาย · รายได้รับรู้ครั้งเดียว (ตอนใช้) · ภาษีขายครั้งเดียว (ตอนขาย)
// วิธีปัด (common-vat-invoice §20 [V] ครึ่งขึ้น · ต่อรายการ vs ต่อเอกสาร [U]): ยอดสะสมที่ปล่อยแล้ว = ปัดครึ่งขึ้นของ V × (ยอดที่ใช้สะสม) / G
//   ส่วนของครั้งนี้ = เป้าสะสมหลังใช้ − ที่ปล่อยไปแล้ว (ผลต่างของยอดสะสม ⇒ ไม่มีเศษหาย) · ใช้หมดยอดคงเหลือ = ส่วนที่เหลือทั้งหมด
//   คืนเข้าบัตร r = กลับทิศ: ส่วนที่คืน = ที่ปล่อยไปแล้ว − เป้าสะสมหลังคืน (ไม่เกินที่ปล่อยไปแล้ว)

/** ปัดครึ่งขึ้นของ a × b / c (จำนวนเต็มล้วน · c > 0) */
export function mulDivHalfUpInt(a: number, b: number, c: number): number {
  if (!(c > 0)) return 0;
  return Number((BigInt(2) * BigInt(a) * BigInt(b) + BigInt(c)) / (BigInt(2) * BigInt(c)));
}

export type PrepaidCardVatState = {
  /** มูลค่าบัตรตอนขาย (รวม VAT) */
  initialSatang: number;
  /** ยอดคงเหลือก่อนรายการนี้ */
  balanceSatang: number;
  /** ภาษีขายตอนขายบัตร (0 = ไม่มี เช่น สมุดไม่จด VAT ตอนขาย) */
  saleVatSatang: number;
  /** ภาษีที่ปล่อยไปแล้วสุทธิ (Σ USE.vatSatang − Σ REFUND.vatSatang) */
  releasedVatSatang: number;
};

/** ส่วนภาษีที่การใช้ `satang` พาไป (0 ≤ ผล ≤ min(satang, ที่เหลือ)) */
export function prepaidVatOnUse(s: PrepaidCardVatState, satang: number): number {
  const V = Math.max(0, s.saleVatSatang);
  if (V === 0 || satang <= 0) return 0;
  const left = Math.max(0, V - s.releasedVatSatang);
  if (satang >= s.balanceSatang) return Math.min(left, satang);
  const usedAfter = Math.max(0, s.initialSatang - s.balanceSatang + satang);
  const target = Math.min(V, mulDivHalfUpInt(V, Math.min(usedAfter, s.initialSatang), s.initialSatang));
  return Math.max(0, Math.min(left, satang, target - s.releasedVatSatang));
}

/** ส่วนภาษีที่คืนกลับเข้าบัตรเมื่อคืนยอด `satang` เข้าบัตร (0 ≤ ผล ≤ ที่ปล่อยไปแล้ว) */
export function prepaidVatOnRestore(s: PrepaidCardVatState, satang: number): number {
  const V = Math.max(0, s.saleVatSatang);
  if (V === 0 || satang <= 0 || s.releasedVatSatang <= 0) return 0;
  const balAfter = s.balanceSatang + satang;
  if (balAfter >= s.initialSatang) return s.releasedVatSatang;
  const usedAfter = Math.max(0, s.initialSatang - balAfter);
  const target = mulDivHalfUpInt(V, usedAfter, s.initialSatang);
  return Math.max(0, Math.min(s.releasedVatSatang, satang, s.releasedVatSatang - target));
}

/** ภาษีที่ยังค้างกับยอดคงเหลือ (ออกไปแล้วตอนขาย · ยังไม่ถูกใช้) — ใช้ตอนหมดอายุ: Dr 2110 = คงเหลือ − ส่วนนี้ */
export function prepaidVatLeft(s: Pick<PrepaidCardVatState, "saleVatSatang" | "releasedVatSatang">): number {
  return Math.max(0, Math.max(0, s.saleVatSatang) - s.releasedVatSatang);
}

/**
 * TAXOPT2 REVIEW-FIX S4 ▸ ส่วนของ VAT บิลที่ตกกับแถวชำระที่ "ไม่คิด VAT ตอนใช้" (บัตรแลกบริการที่ขายก่อนจด VAT · เจ้าของเลือก NO_VAT) —
 *   ตามสัดส่วนของบิลจริง: ส่วน = VAT ของบิล × ยอดที่บัตรจ่าย ÷ ยอดบิล (บิลที่มีรายการยกเว้น/0%/เก็บแทน VAT ของบิลน้อยกว่า 7/107 ของยอด ⇒ ส่วนของบัตรน้อยลงตาม)
 *   ปัดครึ่งขึ้นจาก "ยอดสะสม" ของแถวตามลำดับ (ส่วนของแถว = เป้าสะสม − ที่ให้ไปแล้ว ⇒ ไม่มีเศษหาย) · แถวที่ทำให้ยอดสะสมครบยอดบิล = รับเศษที่เหลือ (Σ = VAT บิลพอดี ⇒ VAT บิล 0)
 *   ยอดสะสมเกินยอดบิล (แถวบัตรจ่ายทิปด้วย) = นับแค่ยอดบิล · VAT บิล/ยอดบิล ≤ 0 = 0 ทุกแถว
 *   เฉลยมือ: บิล 207,000 (ยกเว้น 100,000 + มาตรฐาน 107,000 ⇒ VAT 7,000) บัตร 100,000 ⇒ 7,000 × 100,000 ÷ 207,000 = 3,381.64 → 3,382 ◂
 */
export function proRataVatShares(billVatSatang: number, billGrossSatang: number, tenderSatang: readonly number[]): number[] {
  const V = Math.max(0, Math.trunc(billVatSatang));
  const G = Math.max(0, Math.trunc(billGrossSatang));
  if (V === 0 || G === 0) return tenderSatang.map(() => 0);
  let cum = 0;
  let given = 0;
  return tenderSatang.map((a) => {
    cum = Math.min(G, cum + Math.max(0, Math.trunc(a)));
    const target = cum >= G ? V : Math.min(V, mulDivHalfUpInt(V, cum, G));
    const share = Math.max(0, target - given);
    given += share;
    return share;
  });
}
