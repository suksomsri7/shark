// legacy-giftcard.ts — audit 1214 RV2 (MF4): บัตรของขวัญที่ "หน้าขายรุ่นเดิม" (ค่าเริ่มต้นของร้าน · registerV2 ไม่เปิด)
//   pure: ไม่มี prisma/server import (ใช้ได้ทั้ง server action และข้อสอบ)
//
// ปัญหา: S2-H3 (audit 1214 S2-B) ปิดทาง "บัตรกำนัลเป็นส่วนลด" ในกระเป๋าสิทธิ์ (wallet ปฏิเสธเสมอ — ส่วนลดทำให้ส่วนนั้นไม่มี VAT ขาย)
//   แล้วชี้ไปที่แถวชำระ GIFT_CARD ของหน้าขายใหม่ — แต่หน้าขายรุ่นเดิมมีแค่ เงินสด/พร้อมเพย์ และยังส่งบัตรเป็นส่วนลด ⇒ ใช้บัตรไม่ได้เลย
// ทางแก้ (เล็กที่สุด): ช่องบัตรบนแผงสมาชิกของหน้ารุ่นเดิมยังเหมือนเดิม แต่ฝั่ง server แปลงเป็น "แถวชำระ GIFT_CARD" ของบิล
//   (createSale ตัวเดียวกับหน้าขายใหม่ · ตัดยอดใน tx ของบิล · PIN ตรวจตอนขาย · บิลคิด VAT เต็ม = กติกาเดียวกับแถว GIFT_CARD ของหน้าขายใหม่)
//   ส่วนที่บัตรไม่ครอบ = วิธีชำระที่แคชเชียร์เลือก (เงินสด/พร้อมเพย์) · บัตรยอดเกินบิล = ใช้เท่ายอดบิล

export type LegacyGiftCardChoice = { number: string; pin: string; satang: number };
export type LegacyMemberChoices = { voucherIds?: string[]; points?: number; giftCard?: { number?: string; pin?: string; satang?: number } | null };

/** แยกบัตรออกจากสิทธิ์สมาชิก (สิทธิ์ที่เหลือ = ส่วนลดจริง: voucher/แต้ม) · ไม่มีเลขบัตร/ยอด ≤ 0 = ไม่มีบัตร */
export function legacyGiftCardSplit<T extends LegacyMemberChoices>(choices: T | undefined | null): { choices: Omit<T, "giftCard"> | undefined; gift: LegacyGiftCardChoice | null } {
  if (!choices) return { choices: undefined, gift: null };
  const { giftCard, ...rest } = choices;
  const number = String(giftCard?.number ?? "").trim();
  const satang = Math.floor(Number(giftCard?.satang ?? 0));
  const gift = number && Number.isFinite(satang) && satang > 0 ? { number, pin: String(giftCard?.pin ?? "").trim(), satang } : null;
  return { choices: rest, gift };
}

export type LegacyPayMethod = { type: "GIFT_CARD" | "CASH" | "PROMPTPAY" | "TRANSFER"; amountSatang: number; giftCard?: { number: string; pin: string } };

/**
 * แถวชำระของบิล: บัตร (ไม่เกินยอดบิล) + ส่วนที่เหลือด้วยวิธีที่เลือก
 *   dueSatang = ยอดที่แคชเชียร์ต้องเก็บเพิ่ม (เงินสด/พร้อมเพย์) · giftSatang = ยอดที่ตัดจากบัตร
 */
export function legacyPayMethods(
  payType: "CASH" | "PROMPTPAY" | "TRANSFER",
  grandTotalSatang: number,
  gift: LegacyGiftCardChoice | null,
): { payMethods: LegacyPayMethod[]; dueSatang: number; giftSatang: number } {
  const total = Math.max(0, Math.round(grandTotalSatang));
  const giftSatang = gift ? Math.min(gift.satang, total) : 0;
  const dueSatang = total - giftSatang;
  const payMethods: LegacyPayMethod[] = [];
  if (gift && giftSatang > 0) payMethods.push({ type: "GIFT_CARD", amountSatang: giftSatang, giftCard: { number: gift.number, pin: gift.pin } });
  if (dueSatang > 0 || payMethods.length === 0) payMethods.push({ type: payType, amountSatang: dueSatang });
  return { payMethods, dueSatang, giftSatang };
}
