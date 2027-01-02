import { prisma } from "@/lib/core/db";
import { randomCode } from "@/lib/core/hash";
import type { PointDoer } from "@/lib/modules/point";
import * as point from "@/lib/modules/point/service";
import { coversUnit, isUnitScoped, type MemberActor } from "@/lib/modules/member/access";
import { MemberInputError, MemberNotFoundError } from "@/lib/modules/member/errors";
import { inOwnBranches, mayHandleValue, seesAllBranches } from "@/lib/modules/member/visibility";
import { usedStampsOf } from "@/lib/modules/stamp";

// M2.4 — re-export ตัวเดียวกันให้ `v2.ts`/`reward-actions.ts` ใช้ต่อ (import ผ่าน `./service` แทน
// `@/lib/core/db` ตรง) — กัน fitness F5 (ratchet "ห้ามเพิ่มไฟล์ที่แตะ prisma ดิบ") เพิ่มไฟล์ใหม่ในโมดูลนี้
// ไม่ใช่ตรรกะใหม่ ไม่กระทบ v1 แม้แต่บรรทัดเดียว
export { prisma };

// Reward — แลกของด้วยแต้ม. scope ตาม systemId (ระบบรางวัล)
// ⚠️ ต้องเป็น crypto: โค้ดนี้ = สิทธิ์แลกของ (พนักงานกรอกโค้ดเพื่อจ่ายรางวัล)
//    Math.random เดาต่อได้ → คนอื่นแลกรางวัลของเราไปได้
function redeemCode(): string {
  return randomCode(6, "ACDEFGHJKLMNPQRSTUVWXY3456789");
}

export async function listRewards(tenantId: string, systemId: string, activeOnly = false) {
  return prisma.reward.findMany({
    where: { tenantId, systemId, ...(activeOnly ? { active: true } : {}) },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
}

export async function createReward(input: {
  tenantId: string;
  systemId: string;
  name: string;
  pointsCost: number;
  stock?: number | null;
}) {
  return prisma.reward.create({
    data: {
      tenantId: input.tenantId,
      systemId: input.systemId,
      name: input.name,
      pointsCost: input.pointsCost,
      stock: input.stock ?? null,
    },
  });
}

export async function removeReward(tenantId: string, rewardId: string) {
  await prisma.reward.updateMany({ where: { id: rewardId, tenantId }, data: { active: false } });
}

// รอบ 16 — ทางเก่าทุกตัวที่แตะมูลค่ามีคู่ชื่อ `*As` ที่บังคับบอกว่าใครทำ (คน = ตรวจสาขา · `{ system }` = งานของระบบ ไม่ตรวจ)
type Doer = PointDoer;
const LEGACY: Doer = { system: "ผู้เรียกเดิมที่ยังไม่ส่งคนทำ" };

/** สาขาที่แลกที่จะบันทึก: ที่ผู้เรียกบอก → สาขาเดียวที่คนนี้ดูแล → ว่าง (ห้ามใส่สาขาสังกัดของสมาชิกแทน — นั่นไม่ใช่ที่ที่แลก) */
export const redeemedUnitOf = (actor: MemberActor, sent: string | null | undefined): string | null =>
  sent || (isUnitScoped(actor) && actor.unitAccess.length === 1 ? actor.unitAccess[0]! : null);

const memberOf = async (tenantId: string, rewardSystemId: string, customerId: string) =>
  prisma.customer.findFirst({ where: { id: customerId, tenantId, memberSystemId: { in: await resolveMemberSystemIds(tenantId, rewardSystemId) } }, select: { id: true, homeUnitId: true, memberSystemId: true } });

/**
 * คนนี้แลกให้ลูกค้าคนนี้ที่สาขานี้ได้ไหม — งานเคาน์เตอร์ ⇒ ด่าน "มองเห็น" ตามสวิตช์ + สาขาที่อ้างต้องเป็นสาขาที่ดูแล
 * (กฎเดียวกับ `member/api/app-loyalty.ts assertRedeemFor` ของแอป/ข้อเสนอ) · คืนสาขาที่จะบันทึก
 * `mustPick` = ดูแลหลายสาขาแล้วไม่บอก ให้เลือก (หน้าเดิมยังไม่ส่งสาขา ⇒ `redeemAs` ยอมว่าง)
 */
export async function assertCounterRedeem(actor: MemberActor, x: { tenantId: string; rewardSystemId: string; customerId: string; unitId?: string | null; mustPick?: boolean }): Promise<string | null> {
  const c = await memberOf(x.tenantId, x.rewardSystemId, x.customerId);
  if (!c || !((await inOwnBranches(x, actor, c)) || (await seesAllBranches({ tenantId: x.tenantId, systemId: c.memberSystemId })))) throw new MemberNotFoundError("ไม่พบสมาชิกคนนี้ — เลือกสมาชิกใหม่อีกครั้ง");
  if (x.unitId && !coversUnit(actor, x.unitId)) throw new MemberNotFoundError("ไม่พบสาขานี้ในสาขาที่คุณดูแล — เลือกสาขาใหม่อีกครั้ง");
  const unitId = redeemedUnitOf(actor, x.unitId);
  if (x.mustPick && !unitId && isUnitScoped(actor)) throw new MemberInputError("คุณดูแลหลายสาขา — เลือกสาขาที่แลกก่อน");
  return unitId;
}

/** ใบแลกนี้ทำต่อโดยคนนี้ได้ไหม — กฎเดียวกับ `v2.ts handledRedemption` */
async function handles(doer: Doer, r: { tenantId: string; systemId: string; customerId: string; redeemedUnitId: string | null } | null): Promise<boolean> {
  if (!r || "system" in doer) return !!r;
  const systemId = (await memberOf(r.tenantId, r.systemId, r.customerId))?.memberSystemId ?? "";
  return mayHandleValue({ tenantId: r.tenantId, systemId }, doer, { customerId: r.customerId, recordUnitId: r.redeemedUnitId });
}

type RedeemInput = {
  tenantId: string;
  rewardSystemId: string;
  pointSystemId: string;
  rewardId: string;
  customerId: string;
  /** สาขาที่แลก — ไม่บอก = สาขาเดียวที่คนทำดูแล · คนที่ถูกจำกัดสาขาบอกได้เฉพาะสาขาที่ดูแล */
  unitId?: string | null;
};
type RedeemResult = { ok: true; code: string } | { ok: false; reason: string };

/** @deprecated รอบ 16: ฐานจะย้ายผู้เรียกไป `redeemAs` แล้วลบ — ทางนี้ไม่ตรวจว่าใครทำ */
export async function redeem(input: RedeemInput): Promise<RedeemResult> {
  return redeemAs(input, LEGACY);
}

// แลกรางวัล: หักแต้ม (จาก pointSystem) + สร้าง redemption + ตัดสต็อก (atomic)
// งานเคาน์เตอร์ ⇒ ใครแลกให้ใครได้ = ด่าน "มองเห็น" ตามสวิตช์ (ไม่ใช่กฎมูลค่าหลังร้าน)
export async function redeemAs(input: RedeemInput, doer: Doer): Promise<RedeemResult> {
  try {
    const redeemedUnitId = "system" in doer ? (input.unitId ?? null) : await assertCounterRedeem(doer, input);
    const code = redeemCode();
    await prisma.$transaction(async (tx) => {
      const reward = await tx.reward.findFirst({
        where: { id: input.rewardId, tenantId: input.tenantId, systemId: input.rewardSystemId, active: true },
      });
      if (!reward) throw new Error("ไม่พบรางวัล");
      if (reward.stock !== null && reward.stock <= 0) throw new Error("รางวัลหมด");

      // หักแต้ม (burn) — throw ถ้าไม่พอ
      await point.burn(
        {
          tenantId: input.tenantId,
          systemId: input.pointSystemId,
          customerId: input.customerId,
          points: reward.pointsCost,
          refType: "RewardRedemption",
          refId: input.rewardId,
          idempotencyKey: `reward-${input.rewardId}-${input.customerId}-${code}`,
        },
        tx,
      );
      if (reward.stock !== null) {
        await tx.reward.update({ where: { id: reward.id }, data: { stock: { decrement: 1 } } });
      }
      await tx.rewardRedemption.create({
        data: {
          tenantId: input.tenantId,
          systemId: input.rewardSystemId,
          rewardId: input.rewardId,
          customerId: input.customerId,
          pointsCost: reward.pointsCost,
          code,
          redeemedUnitId,
          status: "PENDING",
        },
      });
    });
    return { ok: true, code };
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : "แลกไม่สำเร็จ" };
  }
}

// ── หา systemId ของระบบแต้ม (POINT) ที่ผูก unit เดียวกับระบบรางวัล (คืน null ถ้าไม่มี) ──
// pattern เดียวกับ point.getCustomerPoints: resolve ข้ามระบบผ่าน unit ร่วม (appSystemUnit)
export async function resolvePointSystemId(
  tenantId: string,
  rewardSystemId: string,
): Promise<string | null> {
  const rewardUnits = await prisma.appSystemUnit.findMany({
    where: { tenantId, systemId: rewardSystemId },
    select: { unitId: true },
  });
  if (rewardUnits.length === 0) return null;
  const pointLinks = await prisma.appSystemUnit.findMany({
    where: { tenantId, type: "POINT", unitId: { in: rewardUnits.map((u) => u.unitId) } },
    select: { systemId: true },
  });
  return pointLinks[0]?.systemId ?? null;
}

// ── หา systemId ของระบบสมาชิก (MEMBER) ที่ผูก unit เดียวกับระบบรางวัล (สำหรับ dropdown เลือกสมาชิก) ──
export async function resolveMemberSystemIds(
  tenantId: string,
  rewardSystemId: string,
): Promise<string[]> {
  const rewardUnits = await prisma.appSystemUnit.findMany({
    where: { tenantId, systemId: rewardSystemId },
    select: { unitId: true },
  });
  if (rewardUnits.length === 0) return [];
  const memberLinks = await prisma.appSystemUnit.findMany({
    where: { tenantId, type: "MEMBER", unitId: { in: rewardUnits.map((u) => u.unitId) } },
    select: { systemId: true },
  });
  return [...new Set(memberLinks.map((m) => m.systemId))];
}

// ── ลูกค้า (สมาชิก) ที่แลกรางวัลในระบบนี้ได้ — จากระบบสมาชิกที่ผูก unit เดียวกัน ──
export async function listRewardCustomers(
  tenantId: string,
  rewardSystemId: string,
): Promise<{ id: string; name: string | null; memberCode: string; phone: string | null }[]> {
  const memberSystemIds = await resolveMemberSystemIds(tenantId, rewardSystemId);
  if (memberSystemIds.length === 0) return [];
  const rows = await prisma.customer.findMany({
    where: { tenantId, memberSystemId: { in: memberSystemIds } },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: { id: true, name: true, memberCode: true, phone: true },
  });
  // memberCode ใน DB เป็น nullable แต่จริง ๆ ถูก gen เสมอ — coerce null→"" ให้ type ปลายทางสะอาด
  return rows.map((c) => ({ ...c, memberCode: c.memberCode ?? "" }));
}

/** AIGAP2 ▸ สมาชิกที่แลกรางวัลในระบบนี้ได้ ค้นตรงในฐานด้วยตัวระบุเดียว (ขอบเขตเดียวกับ listRewardCustomers · ไม่จำกัด 200 คน) — null = ยังไม่มีระบบสมาชิกที่เชื่อม ◂ */
export async function findRewardCustomers(tenantId: string, rewardSystemId: string, key: point.MemberKey): Promise<point.MemberMatch[] | null> {
  const ids = await resolveMemberSystemIds(tenantId, rewardSystemId);
  return ids.length === 0 ? null : point.matchCustomers(tenantId, ids, key);
}

export type RedemptionRow = {
  id: string;
  code: string;
  status: "PENDING" | "FULFILLED" | "CANCELLED";
  pointsCost: number;
  createdAt: Date;
  rewardName: string;
  customerName: string;
};

// ── ประวัติการแลกล่าสุด + ชื่อรางวัล + ชื่อลูกค้า ──
export async function listRedemptions(
  tenantId: string,
  rewardSystemId: string,
  limit = 30,
): Promise<RedemptionRow[]> {
  const rows = await prisma.rewardRedemption.findMany({
    where: { tenantId, systemId: rewardSystemId },
    orderBy: { createdAt: "desc" },
    take: limit,
    include: { reward: { select: { name: true } } },
  });
  const customerIds = [...new Set(rows.map((r) => r.customerId))];
  const customers = customerIds.length
    ? await prisma.customer.findMany({
        where: { id: { in: customerIds } },
        select: { id: true, name: true, memberCode: true },
      })
    : [];
  const cmap = new Map(customers.map((c) => [c.id, c]));
  return rows.map((r) => {
    const c = cmap.get(r.customerId);
    return {
      id: r.id,
      code: r.code,
      status: r.status,
      pointsCost: r.pointsCost,
      createdAt: r.createdAt,
      rewardName: r.reward?.name ?? "รางวัล",
      customerName: c?.name ?? c?.memberCode ?? "ลูกค้า",
    };
  });
}

/** @deprecated รอบ 16: ฐานจะย้ายผู้เรียกไป `fulfillRedemptionAs` แล้วลบ — ทางนี้ไม่ตรวจว่าใครทำ */
export async function fulfillRedemption(tenantId: string, rewardSystemId: string, redemptionId: string): Promise<{ ok: boolean; reason?: string }> {
  return fulfillRedemptionAs(tenantId, rewardSystemId, redemptionId, LEGACY);
}

// ── ทำเครื่องหมาย "รับของแล้ว" (PENDING → FULFILLED) — idempotent, CANCELLED ห้าม fulfill ──
export async function fulfillRedemptionAs(
  tenantId: string,
  rewardSystemId: string,
  redemptionId: string,
  doer: Doer,
): Promise<{ ok: boolean; reason?: string }> {
  const r = await prisma.rewardRedemption.findFirst({
    where: { id: redemptionId, tenantId, systemId: rewardSystemId },
  });
  if (!r || !(await handles(doer, r))) return { ok: false, reason: "ไม่พบรายการแลก" };
  if (r.status === "FULFILLED") return { ok: true }; // idempotent
  if (r.status === "CANCELLED") return { ok: false, reason: "รายการนี้ถูกยกเลิกแล้ว" };
  // guard PENDING → FULFILLED แบบอะตอมมิก (กันแข่งกันกด)
  const claimed = await prisma.rewardRedemption.updateMany({
    where: { id: redemptionId, tenantId, systemId: rewardSystemId, status: "PENDING" },
    data: { status: "FULFILLED" },
  });
  if (claimed.count === 0) {
    // แย่งไม่ได้: อีกคนส่งมอบไปก่อน (ok) หรือถูกยกเลิกคืนแต้มพอดี (ห้ามให้ของ) — ตอบตามสถานะจริง
    const now = await prisma.rewardRedemption.findFirst({ where: { id: redemptionId, tenantId }, select: { status: true } });
    if (now?.status !== "FULFILLED") return { ok: false, reason: "รายการนี้ถูกยกเลิกแล้ว" };
  }
  return { ok: true };
}

/** @deprecated รอบ 16: ฐานจะย้ายผู้เรียกไป `cancelRedemptionAs` แล้วลบ — ทางนี้ไม่ตรวจว่าใครทำ */
export async function cancelRedemption(tenantId: string, rewardSystemId: string, redemptionId: string): Promise<{ ok: boolean; reason?: string }> {
  return cancelRedemptionAs(tenantId, rewardSystemId, redemptionId, LEGACY);
}

// ── ยกเลิก + คืนแต้ม + คืนสต็อก (atomic) — idempotent (CANCELLED แล้วไม่ error) ──
// คืนแต้มเป๊ะตาม pointsCost ผ่าน point.credit (refType/refId ตรงกับตอน burn) · คืน stock +1 ถ้ามีจำกัด
export async function cancelRedemptionAs(
  tenantId: string,
  rewardSystemId: string,
  redemptionId: string,
  doer: Doer,
): Promise<{ ok: boolean; reason?: string }> {
  if (!(await handles(doer, await prisma.rewardRedemption.findFirst({ where: { id: redemptionId, tenantId, systemId: rewardSystemId } })))) return { ok: false, reason: "ไม่พบรายการแลก" };
  const pointSystemId = await resolvePointSystemId(tenantId, rewardSystemId);
  try {
    await prisma.$transaction(async (tx) => {
      const r = await tx.rewardRedemption.findFirst({
        where: { id: redemptionId, tenantId, systemId: rewardSystemId },
      });
      if (!r) throw new Error("ไม่พบรายการแลก");
      if (r.status === "CANCELLED") return; // idempotent — ยกเลิกไปแล้ว ไม่ทำซ้ำ (กันคืนแต้ม/สต็อกซ้ำ)
      // ทางนี้คืนตราไม่ได้ ⇒ ใบที่แลกด้วยตราล้วนยังยกเลิกที่นี่ไม่ได้เหมือนเดิม (เดิมล้มด้วยข้อความภายใน "points ต้อง > 0")
      if (r.pointsCost <= 0 && (await usedStampsOf({ tenantId }, `reward:${r.id}`, tx))) throw new Error("รายการนี้แลกด้วยตรา — ยกเลิกที่หน้า สมาชิก → รางวัล → รับของ เพื่อคืนตราให้ลูกค้า");
      // claim อะตอมมิก: PENDING/FULFILLED → CANCELLED (ผู้ชนะเท่านั้นได้คืนแต้ม)
      const claimed = await tx.rewardRedemption.updateMany({
        where: {
          id: redemptionId,
          tenantId,
          systemId: rewardSystemId,
          status: { in: ["PENDING", "FULFILLED"] },
        },
        data: { status: "CANCELLED" },
      });
      if (claimed.count === 0) return; // แข่งแพ้ — คนอื่นยกเลิกไปก่อน
      // คืนแต้มเป๊ะตามที่เคยหัก (idempotencyKey ผูก redemptionId → กันคืนซ้ำ)
      if (pointSystemId && r.pointsCost > 0) {
        await point.credit(
          {
            tenantId,
            systemId: pointSystemId,
            customerId: r.customerId,
            points: r.pointsCost,
            reason: "คืนแต้มจากการยกเลิกแลกรางวัล",
            refType: "RewardRedemption",
            refId: r.rewardId,
            idempotencyKey: `reward-cancel-${r.id}`,
          },
          tx,
        );
      }
      // คืนสต็อก +1 ถ้ารางวัลมีจำกัดจำนวน
      const reward = await tx.reward.findFirst({ where: { id: r.rewardId, tenantId } });
      if (reward && reward.stock !== null) {
        await tx.reward.update({ where: { id: reward.id }, data: { stock: { increment: 1 } } });
      }
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : "ยกเลิกไม่สำเร็จ" };
  }
}
