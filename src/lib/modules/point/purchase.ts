// purchase.ts — ให้แต้มจากยอดซื้อที่พนักงานกรอกเอง (native M5a รอบ 2)
//
// ผู้เรียกส่ง **ยอดเงิน** เท่านั้น — จำนวนแต้มคิดที่นี่ด้วย `computeEarn` ตัวเดียวกับหน้าขาย แล้วลงเป็น EARN ผ่าน `earnWithLot`
//   ⇒ กฎ · ตัวคูณ · เพดานต่อวัน · ล็อต · วันหมดอายุ เหมือนแต้มจากการขาย (ต่างจาก `adjust.ts` ที่คนกำหนดจำนวนแต้มเองและไม่นับเพดาน)
// 🔴 คิดและลงใน tx เดียวใต้ล็อกของ (ระบบแต้ม, สมาชิก): กดพร้อมกันหลายเครื่องต้องไม่ทะลุเพดานต่อวัน
//    (แต้มจากหน้าขายวิ่งในคิวคนละล็อก — ชนกันพอดียังเกินเพดานได้เท่าบิลเดียว เหมือนที่หน้าขายสองบิลชนกันวันนี้)
// ⚠️ ไม่ผูกกับบิล ⇒ ถ้าหน้าขายให้แต้มของการซื้อนั้นไปแล้ว ที่นี่ไม่รู้

import { balanceIn, getSettings, pointError, prisma, type PointCtx } from "./internal";
import { earnWithLot, lotExpiryFor } from "./lots";
import { computeEarn } from "./rules";

/** ยอดซื้อสูงสุดต่อครั้ง (สตางค์) = 1 ล้านบาท — เกินนี้คือพิมพ์ผิด */
export const MAX_PURCHASE_SATANG = 100_000_000;

export type PurchaseEarnRefusal = "points_off" | "below_minimum" | "daily_cap";

/** ยอดนี้ไม่ได้แต้ม (ไม่มีอะไรถูกเขียน) */
export class PurchaseEarnRefused extends Error {
  constructor(readonly reason: PurchaseEarnRefusal, message: string) {
    super(message);
    this.name = "PurchaseEarnRefused";
  }
}

export type EarnFromPurchaseInput = { customerId: string; amountSatang: number; unitId?: string | null; note?: string | null; idempotencyKey: string };
export type EarnFromPurchaseResult = { points: number; balanceAfter: number; capped: boolean; expiresAt: Date | null; ledgerId: string };

const wasCapped = (data: unknown): boolean => {
  const rows = (data as { breakdown?: unknown } | null)?.breakdown;
  return Array.isArray(rows) && rows.some((r) => (r as { kind?: unknown } | null)?.kind === "DAILY_CAP");
};

export async function earnFromPurchase(ctx: PointCtx, input: EarnFromPurchaseInput): Promise<EarnFromPurchaseResult> {
  if (!Number.isInteger(input.amountSatang) || input.amountSatang < 1 || input.amountSatang > MAX_PURCHASE_SATANG) {
    throw pointError("ยอดซื้อต้องมากกว่า 0 และไม่เกิน 1 ล้านบาทต่อครั้ง — ตรวจตัวเลขแล้วลองใหม่");
  }
  const { active } = await getSettings(prisma, ctx.tenantId);
  if (!active) throw new PurchaseEarnRefused("points_off", "ร้านปิดการให้แต้มอยู่ — เปิดได้ที่หน้าตั้งค่าแต้มของร้าน");
  const expiresAt = await lotExpiryFor(ctx, input.customerId);

  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`point-earn:${ctx.systemId}:${input.customerId}`}, 0))`;
      const done = await tx.pointLedger.findUnique({ where: { tenantId_idempotencyKey: { tenantId: ctx.tenantId, idempotencyKey: input.idempotencyKey } } });
      if (done) {
        return { points: done.delta, balanceAfter: await balanceIn(tx, ctx.systemId, input.customerId), capped: wasCapped(done.data), expiresAt: done.expiresAt, ledgerId: done.id };
      }
      const quote = await computeEarn(ctx, { customerId: input.customerId, sale: { lines: [], netSatang: input.amountSatang } }, tx);
      if (quote.points <= 0) {
        throw quote.cappedBy
          ? new PurchaseEarnRefused("daily_cap", "วันนี้สมาชิกคนนี้ได้แต้มครบเพดานต่อวันแล้ว — ให้แต้มเพิ่มได้อีกครั้งพรุ่งนี้")
          : new PurchaseEarnRefused("below_minimum", "ยอดซื้อนี้ยังไม่ถึงขั้นต่ำที่จะได้ 1 แต้ม");
      }
      const note = input.note?.trim();
      const led = await earnWithLot(
        ctx,
        {
          customerId: input.customerId,
          points: quote.points,
          refType: "PURCHASE",
          refId: input.idempotencyKey,
          idempotencyKey: input.idempotencyKey,
          unitId: input.unitId ?? null,
          breakdown: quote.breakdown,
          expiresAt,
          reason: `แต้มจากยอดซื้อ ${(input.amountSatang / 100).toLocaleString("th-TH")} บาท${note ? ` — ${note}` : ""}`,
        },
        tx,
      );
      return { points: quote.points, balanceAfter: led.balance, capped: quote.cappedBy !== undefined, expiresAt: led.expiresAt, ledgerId: led.ledgerId };
    },
    { timeout: 30_000, maxWait: 15_000 },
  );
}
