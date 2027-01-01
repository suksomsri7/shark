// purchase.ts — ให้แต้มจากยอดซื้อที่พนักงานกรอกเอง (native M5a รอบ 2)
//
// ผู้เรียกส่ง **ยอดเงิน** เท่านั้น — จำนวนแต้มคิดที่นี่ด้วย `computeEarn` ตัวเดียวกับหน้าขาย แล้วลงเป็น EARN ผ่าน `earnWithLot`
//   ⇒ กฎ · ตัวคูณ · เพดานต่อวัน · ล็อต · วันหมดอายุ เหมือนแต้มจากการขาย (ต่างจาก `adjust.ts` ที่คนกำหนดจำนวนแต้มเองและไม่นับเพดาน)
// 🔴 ยอดเงินมาจากคนกรอก ไม่มีบิลยืนยัน ⇒ อำนาจให้แต้มเท่ากับการปรับแต้มด้วยมือ: เกินเพดานของคนเรียก = เข้าสายอนุมัติเดียวกัน (`adjustVerdictOf`)
//    ต่างจุดเดียว: STAFF เกินเพดานที่นี่ "ขออนุมัติ" ได้ถ้าร้านตั้งสายไว้ (ทางปรับแต้มเดิมปฏิเสธเสมอ) · ไม่มีสาย = ปฏิเสธ
// ⚠️ แต้มที่เข้าหลังอนุมัติลงเป็น ADJUST (`applyPointAdjust`): ไม่มีสาขา ไม่นับเพดานต่อวัน — ยอด/สาขา/ผู้ขออยู่ในเหตุผล
// 🔴 คิดและลงใน tx เดียวใต้ล็อกของ (ระบบแต้ม, สมาชิก): กดพร้อมกันหลายเครื่องต้องไม่ทะลุเพดานต่อวัน
//    (แต้มจากหน้าขายวิ่งในคิวคนละล็อก — ชนกันพอดียังเกินเพดานได้เท่าบิลเดียว เหมือนที่หน้าขายสองบิลชนกันวันนี้)
// ⚠️ ไม่ผูกกับบิล ⇒ ถ้าหน้าขายให้แต้มของการซื้อนั้นไปแล้ว ที่นี่ไม่รู้

import { shownStaffName } from "@/lib/core/staff-name";
import * as approval from "@/lib/modules/approval/service";
import type { MemberActor } from "@/lib/modules/member/access";
import { adjustVerdictOf } from "./adjust";
import { balanceIn, getSettings, pointError, prisma, type Client, type PointCtx } from "./internal";
import { earnWithLot, lotExpiryFor } from "./lots";
import { computeEarn } from "./rules";

/** ยอดซื้อสูงสุดต่อครั้ง (สตางค์) = 1 ล้านบาท — เกินนี้คือพิมพ์ผิด */
export const MAX_PURCHASE_SATANG = 100_000_000;

export type PurchaseEarnRefusal = "points_off" | "below_minimum" | "daily_cap" | "over_limit";

/** ยอดนี้ไม่ได้แต้ม (ไม่มีอะไรถูกเขียน) */
export class PurchaseEarnRefused extends Error {
  constructor(readonly reason: PurchaseEarnRefusal, message: string) {
    super(message);
    this.name = "PurchaseEarnRefused";
  }
}

export type EarnFromPurchaseInput = { customerId: string; amountSatang: number; unitId?: string | null; note?: string | null; idempotencyKey: string };
/** เกินเพดานปรับแต้มของคนเรียก — ส่งขออนุมัติแล้ว ยังไม่มีแต้มเข้า */
export type EarnFromPurchasePending = { pending: true; approvalRequestId: string; points: number };
export type EarnFromPurchaseResult = { points: number; balanceAfter: number; capped: boolean; expiresAt: Date | null; ledgerId: string };

const wasCapped = (data: unknown): boolean => {
  const rows = (data as { breakdown?: unknown } | null)?.breakdown;
  return Array.isArray(rows) && rows.some((r) => (r as { kind?: unknown } | null)?.kind === "DAILY_CAP");
};

const bahtOf = (satang: number): string => (satang / 100).toLocaleString("th-TH");

/** เหตุผลของคำขออนุมัติ — รายการ ADJUST ไม่มีช่องยอดซื้อ/สาขา จึงต้องอ่านย้อนได้จากข้อความนี้ */
async function requestReason(tx: Client, ctx: PointCtx, input: EarnFromPurchaseInput, requesterId: string): Promise<string> {
  const [unit, by] = await Promise.all([
    input.unitId ? tx.businessUnit.findFirst({ where: { id: input.unitId, tenantId: ctx.tenantId }, select: { name: true } }) : null,
    requesterId ? tx.user.findUnique({ where: { id: requesterId }, select: { name: true } }) : null,
  ]);
  const note = input.note?.trim();
  return [`แต้มจากยอดซื้อ ${bahtOf(input.amountSatang)} บาท`, `สาขา: ${unit?.name ?? "ไม่ระบุ"}`, `ผู้ขอ: ${shownStaffName(by?.name, "ไม่ทราบชื่อ")}`, ...(note ? [note] : [])].join(" — ");
}

export async function earnFromPurchase(ctx: PointCtx, actor: MemberActor, input: EarnFromPurchaseInput): Promise<EarnFromPurchaseResult | EarnFromPurchasePending> {
  if (!Number.isInteger(input.amountSatang) || input.amountSatang < 1 || input.amountSatang > MAX_PURCHASE_SATANG) {
    throw pointError("ยอดซื้อต้องมากกว่า 0 และไม่เกิน 1 ล้านบาทต่อครั้ง — ตรวจตัวเลขแล้วลองใหม่");
  }
  const { active, adjustApprovalOver } = await getSettings(prisma, ctx.tenantId);
  if (!active) throw new PurchaseEarnRefused("points_off", "ร้านปิดการให้แต้มอยู่ — เปิดได้ที่หน้าตั้งค่าแต้มของร้าน");
  const expiresAt = await lotExpiryFor(ctx, input.customerId);

  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`point-earn:${ctx.systemId}:${input.customerId}`}, 0))`;
      const done = await tx.pointLedger.findUnique({ where: { tenantId_idempotencyKey: { tenantId: ctx.tenantId, idempotencyKey: input.idempotencyKey } } });
      if (done) {
        return { points: done.delta, balanceAfter: await balanceIn(tx, ctx.systemId, input.customerId), capped: wasCapped(done.data), expiresAt: done.expiresAt, ledgerId: done.id };
      }
      const asked = await tx.pointAdjustRequest.findUnique({ where: { tenantId_idempotencyKey: { tenantId: ctx.tenantId, idempotencyKey: input.idempotencyKey } } });
      if (asked) return { pending: true, approvalRequestId: asked.approvalRequestId, points: asked.delta };
      const quote = await computeEarn(ctx, { customerId: input.customerId, sale: { lines: [], netSatang: input.amountSatang } }, tx);
      if (quote.points <= 0) {
        throw quote.cappedBy
          ? new PurchaseEarnRefused("daily_cap", "วันนี้สมาชิกคนนี้ได้แต้มครบเพดานต่อวันแล้ว — ให้แต้มเพิ่มได้อีกครั้งพรุ่งนี้")
          : new PurchaseEarnRefused("below_minimum", "ยอดซื้อนี้ยังไม่ถึงขั้นต่ำที่จะได้ 1 แต้ม");
      }
      const verdict = adjustVerdictOf(adjustApprovalOver, actor, quote.points);
      if (verdict !== "DIRECT") {
        const requestedById = ctx.actorUserId ?? actor.userId;
        const submitted = await approval.submitForApproval(
          { tenantId: ctx.tenantId },
          // ยอด+สาขาไปกับคำขอ: สายที่ผูกสาขาถูกจับ · ผู้ตัดสินต้องเข้าสาขานั้นได้ · หน้าอนุมัติแสดงยอด (สมาชิก/แต้ม/เหตุผลอยู่ใน PointAdjustRequest)
          { entityType: "member.point.adjust", entityId: `${input.customerId}:${input.idempotencyKey}`, systemId: ctx.systemId, unitId: input.unitId ?? null, amountSatang: input.amountSatang, requestedById },
          { tx },
        );
        if ("requestId" in submitted) {
          await tx.pointAdjustRequest.create({
            data: {
              tenantId: ctx.tenantId,
              systemId: ctx.systemId,
              customerId: input.customerId,
              delta: quote.points,
              reason: await requestReason(tx, ctx, input, requestedById),
              expiresAt,
              idempotencyKey: input.idempotencyKey,
              approvalRequestId: submitted.requestId,
              actorUserId: requestedById,
            },
          });
          return { pending: true, approvalRequestId: submitted.requestId, points: quote.points };
        }
        if (verdict === "REFUSED") throw new PurchaseEarnRefused("over_limit", "ยอดนี้ให้แต้มเกินเพดานของคุณ ให้ผู้จัดการทำรายการ");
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
          reason: `แต้มจากยอดซื้อ ${bahtOf(input.amountSatang)} บาท${note ? ` — ${note}` : ""}`,
        },
        tx,
      );
      return { points: quote.points, balanceAfter: led.balance, capped: quote.cappedBy !== undefined, expiresAt: led.expiresAt, ledgerId: led.ledgerId };
    },
    { timeout: 30_000, maxWait: 15_000 },
  );
}
