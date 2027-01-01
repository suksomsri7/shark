// ops/rewards.ts — op ของ "ของรางวัล" (MEMBER-API §2.8 · M2.10)
//
// 🔴 สามคีย์ สามความหมาย (§6.1 — อย่ารวบเป็นคีย์เดียว):
//    `member.loyalty.manage` = ตั้งของรางวัล/ราคาแต้ม · `member.loyalty.read` = ดูแคตตาล็อก
//    `member.loyalty.fulfil` = แลกให้ลูกค้า · ส่งมอบของจริง · ยกเลิกแล้วคืนแต้ม (คนที่ยืนจ่ายของหน้าร้าน · native M5b: ทุกทางเข้าเท่ากัน)
// 🔴 "แลก" กับ "ส่งมอบ" แยกกันเสมอ: แลกแล้วได้ QR ไว้มารับทีหลัง ⇒ ตัดแต้มตอนแลก ไม่ใช่ตอนรับของ
//    (ถ้ารวมเป็นขั้นเดียว ลูกค้าที่จองของไว้แล้วมารับวันหลังจะโดนคนอื่นแย่งสต็อกไปก่อน)

import { z } from "zod";
import type { ApiActor } from "@/lib/api/actor";
import { PointShortError } from "@/lib/modules/point";
import * as reward from "@/lib/modules/reward";
import { StampShortError } from "@/lib/modules/stamp";
import { memberActorOf } from "../actor";
import { apiRoleOf, isUnitScoped } from "../../access";
import { ApiError, nothingWritten } from "@/lib/api/respond";
import { assertRedeemFor, recordedUnitOf, redeemKey, soleUnitOf } from "../app-loyalty";
import { retrySafe } from "../http-errors";
import { loyaltyCtx, rewardCtx } from "../loyalty";
import { defineMemberOp, type ApiOp } from "../op";
import { jsonSafe } from "../serialize";
import { shownStaffName, staffNameOrNull } from "@/lib/core/staff-name";

const idOf = (v: string | undefined): string => (v ?? "").trim();

/** ชื่อคนส่งมอบ: บริการใช้อีเมลแทนเมื่อไม่ได้ตั้งชื่อ (หน้าเว็บแสดงแบบนั้น) — op ไม่ส่งอีเมล · แอปได้ null ให้จอเขียน "พนักงานอีกคน" */
const staffNameFor = (actor: ApiActor, name: string | null): string | null => (actor.via === "app" ? staffNameOrNull(name) : shownStaffName(name));
const withFulfiller = <T extends { fulfilledBy?: { name: string | null } } | null>(actor: ApiActor, r: T) => (r?.fulfilledBy ? { ...r, fulfilledBy: { name: staffNameFor(actor, r.fulfilledBy.name) } } : r);

const rewardFields = {
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).nullish(),
  kind: z.enum(["ITEM", "SERVICE", "VOUCHER", "DISCOUNT"]),
  pointsCost: z.coerce.number().int().min(0).describe("Points the member pays. 0 with `stampsCost` means it is paid in stamps only."),
  stampCardId: z.string().trim().max(40).nullish(),
  stampsCost: z.coerce.number().int().min(0).nullish(),
  stock: z.coerce.number().int().min(0).nullish().describe("Null means unlimited."),
  tierDefIds: z.array(z.string().trim().max(40)).max(20).optional(),
  perMemberMonthly: z.coerce.number().int().min(1).max(99).nullish(),
  startAt: z.coerce.date().nullish(),
  endAt: z.coerce.date().nullish(),
  unitIds: z.array(z.string().trim().max(40)).max(50).optional(),
  pickupDays: z.coerce.number().int().min(1).max(365).optional().describe("How long the member has to collect before the redemption expires."),
  showToCustomer: z.boolean().optional(),
  imageFileId: z.string().trim().max(60).nullish(),
};

const list = defineMemberOp({
  id: "rewards.list",
  method: "GET",
  path: "/rewards",
  kind: "read",
  action: "member.loyalty.read",
  summary: "The reward catalogue with what each one costs in points or stamps, what is left in stock and how many are waiting to be collected.",
  label: "รายการของรางวัล",
  tool: { name: "member_rewards_list", hint: "Use this to answer 'what can I get with my points' and to find the reward id." },
  test: "M2.10-S2.5",
  async handler({ actor }) {
    const b = await loyaltyCtx(actor);
    const items = await reward.listRewardsV2(rewardCtx(b));
    return jsonSafe({ items, total: items.length });
  },
});

const create = defineMemberOp({
  id: "rewards.create",
  method: "POST",
  path: "/rewards",
  kind: "write",
  action: "member.loyalty.manage",
  summary: "Add a reward to the catalogue.",
  label: "เพิ่มของรางวัล",
  tool: { name: "member_reward_create", hint: "Use to add a reward to the catalogue (cost in points or stamps). Needs a human to confirm." },
  input: z.object(rewardFields).strict(),
  test: "M2.10-S1.1",
  async handler({ actor, input }) {
    const b = await loyaltyCtx(actor);
    return jsonSafe(await reward.createRewardV2(rewardCtx(b), memberActorOf(actor), input));
  },
});

const update = defineMemberOp({
  id: "rewards.update",
  method: "PATCH",
  path: "/rewards/{id}",
  kind: "write",
  action: "member.loyalty.manage",
  summary: "Change a reward. Redemptions already made keep the cost they were made at.",
  label: "แก้ไขของรางวัล",
  tool: { name: "member_reward_update", hint: "Use to change a reward's name, cost or stock by its id (from member_rewards_list). Needs a human to confirm." },
  input: z
    .object({
      name: rewardFields.name.optional(),
      description: rewardFields.description,
      kind: rewardFields.kind.optional(),
      pointsCost: rewardFields.pointsCost.optional(),
      stampCardId: rewardFields.stampCardId,
      stampsCost: rewardFields.stampsCost,
      stock: rewardFields.stock,
      tierDefIds: rewardFields.tierDefIds,
      perMemberMonthly: rewardFields.perMemberMonthly,
      startAt: rewardFields.startAt,
      endAt: rewardFields.endAt,
      unitIds: rewardFields.unitIds,
      pickupDays: rewardFields.pickupDays,
      showToCustomer: rewardFields.showToCustomer,
      imageFileId: rewardFields.imageFileId,
    })
    .strict(),
  test: "M2.10-S1.1",
  async handler({ actor, params, input }) {
    const b = await loyaltyCtx(actor);
    return jsonSafe(await reward.updateRewardV2(rewardCtx(b), memberActorOf(actor), idOf(params.id), input));
  },
});

const toggle = defineMemberOp({
  id: "rewards.toggle",
  method: "POST",
  path: "/rewards/{id}/toggle",
  kind: "write",
  action: "member.loyalty.manage",
  summary: "Show or hide a reward. Hiding it stops new redemptions; ones already waiting can still be collected.",
  label: "เปิด/ปิดของรางวัล",
  tool: { name: "member_reward_toggle", hint: "Use to show or hide a reward by its id. Needs a human to confirm." },
  input: z.object({ active: z.boolean() }).strict(),
  test: "M2.10-S1.1",
  async handler({ actor, params, input }) {
    const b = await loyaltyCtx(actor);
    return jsonSafe(await reward.toggleReward(rewardCtx(b), memberActorOf(actor), idOf(params.id), input.active));
  },
});

/** native M5b — เหตุที่แลกไม่ได้ → `error.hint` ของจอ (ข้อความไทยของบริการส่งต่อเหมือนเดิม) */
const REFUSED_EN: Record<string, string> = {
  points_not_enough: "The member does not have enough points for this reward.",
  stamps_not_enough: "The member does not have enough stamps for this reward.",
  reward_closed: "This reward is not open for redemption right now.",
  reward_out_of_stock: "This reward is out of stock.",
  reward_tier_required: "The member's tier is not eligible for this reward.",
  reward_unit_mismatch: "This reward is not available at this branch.",
  reward_monthly_limit: "The member has already redeemed this reward as often as allowed this month.",
};
const refusalOf = (e: unknown): string | null =>
  e instanceof PointShortError ? "points_not_enough" : e instanceof StampShortError ? "stamps_not_enough" : e instanceof reward.RewardRefusedError ? e.reason : null;

const redeem = defineMemberOp({
  id: "rewards.redeem",
  method: "POST",
  path: "/members/{id}/rewards/redeem",
  kind: "write",
  action: "member.loyalty.fulfil",
  summary:
    "Redeem a reward for a member. Needs the permission to hand rewards over; the member and the branch must be ones the caller works with (404 otherwise). The points or stamps are taken now and the answer carries the QR code the member shows when they come to collect.",
  label: "แลกของรางวัล",
  tool: { name: "member_rewards_redeem", hint: "Use this when a customer asks to spend their points on a reward. It always needs a human to confirm." },
  input: z
    .object({
      rewardId: z.string().trim().min(1).max(40),
      unitId: z.string().trim().max(40).nullish().describe("Branch handling the redemption."),
    })
    .strict(),
  test: "M2.10-S2.5",
  async handler({ actor, params, input, idempotencyKey }) {
    // 🔴 19 ธ.ค. (พบตอนทดสอบ MCP): คีย์ที่ถือ scope ส่งมอบแต่ไม่ถึงชุดงานหน้าร้าน (READONLY) เขียนอะไรไม่ได้ — ปฏิเสธก่อนแตะข้อมูล
    if (apiRoleOf(memberActorOf(actor)) === "READONLY") {
      throw nothingWritten(
        new ApiError(403, "scope_missing", "คีย์ชุดอ่านอย่างเดียวแลกของรางวัลแทนสมาชิกไม่ได้ — ใช้คีย์ชุดงานหน้าร้านหรือผู้ดูแล", "A read-only key cannot redeem rewards for a member. Use an operate or admin key."),
      );
    }
    const customerId = idOf(params.id);
    const app = actor.via === "app";
    // คีย์ API และคนที่กดยืนยันข้อเสนอ: มองเห็นสมาชิก + สาขาของตน — เท่ากับทางแอป (ซึ่งตรวจก่อนแถวกันซ้ำแล้ว)
    const sent = input.unitId || (app ? null : soleUnitOf(actor));
    if (!app) await assertRedeemFor(actor, customerId, sent).catch((e) => { throw nothingWritten(e as Error); });
    // native M5b: ในแอป ระบบรางวัล/แต้มเป็นตัวเดียวกับที่ `rewards.list` และกระเป๋าแสดง · สาขาที่ส่งมา = ที่บันทึกและที่ใช้ตรวจ "เฉพาะบางสาขา"
    const unitId = app ? recordedUnitOf(actor, input.unitId) : (sent ?? undefined);
    try {
      const res = await retrySafe(actor, async () =>
        reward.redeemV2(rewardCtx(await loyaltyCtx(actor, app ? null : sent)), memberActorOf(actor), {
          rewardId: input.rewardId,
          customerId,
          ...(unitId === undefined ? {} : { unitId }),
          idempotencyKey: redeemKey(idempotencyKey ?? `${customerId}:${input.rewardId}:${Date.now()}`),
        }),
      );
      return jsonSafe(app ? { redemptionId: res.redemptionId, qrCode: res.qrCode, code: res.code, expiresAt: res.expiresAt } : res);
    } catch (e) {
      const why = app ? refusalOf(e) : null;
      if (!why) throw e;
      throw nothingWritten(new ApiError(409, "state_conflict", (e as Error).message, REFUSED_EN[why]!, why)); // ธุรกรรมย้อนทั้งก้อนแล้ว — แก้เหตุแล้วส่งรหัสเดิมได้
    }
  },
});

const redemptionsList = defineMemberOp({
  id: "rewards.redemptions.list",
  method: "GET",
  path: "/rewards/redemptions",
  kind: "read",
  rate: "report",
  action: "member.loyalty.read",
  summary: "Redemptions across the shop, newest first: who redeemed what, whether it was collected and when it expires.",
  label: "ประวัติการแลกของรางวัล",
  input: z
    .object({
      status: z.enum(["PENDING", "FULFILLED", "CANCELLED"]).optional(),
      unitId: z.string().trim().max(40).optional(),
      take: z.coerce.number().int().min(1).max(500).optional(),
    })
    .strict(),
  test: "M2.10-S1.1",
  async handler({ actor, input }) {
    const b = await loyaltyCtx(actor, input.unitId ?? null);
    const items = await reward.listRedemptionsV2(rewardCtx(b), {
      ...(input.status ? { status: input.status } : {}),
      ...(input.unitId ? { unitId: input.unitId } : {}),
      ...(input.take ? { take: input.take } : {}),
      // native M5a: "คน" เห็นเฉพาะรายการของสมาชิกที่ตัวเองมองเห็น · คีย์ API เห็นทั้งร้านเหมือนเดิม
      ...(actor.kind === "apikey" ? {} : { visibleTo: memberActorOf(actor) }),
    });
    return jsonSafe({ items: items.map((r) => (r.fulfilledByName === undefined ? r : { ...r, fulfilledByName: staffNameFor(actor, r.fulfilledByName) })), total: items.length });
  },
});

const redemptionsLookup = defineMemberOp({
  id: "rewards.redemptions.lookup",
  method: "GET",
  path: "/rewards/redemptions/lookup",
  kind: "read",
  action: "member.loyalty.fulfil",
  summary:
    "Find one redemption by the code on the member's phone (QR content or the short code). Unknown or another shop's code answers `null` - it never hints that a code exists.",
  label: "ค้นรายการแลกจากรหัส",
  tool: { name: "member_reward_lookup", hint: "Use when staff read out or scan a redemption code, to see what the member is collecting before handing it over." },
  input: z.object({ code: z.string().trim().min(1).max(60) }).strict(),
  test: "M2.10-S1.1",
  async handler({ actor, input }) {
    const b = await loyaltyCtx(actor);
    return jsonSafe(withFulfiller(actor, await reward.lookupRedemption(rewardCtx(b), { code: input.code })));
  },
});

const fulfil = defineMemberOp({
  id: "rewards.fulfil",
  method: "POST",
  path: "/rewards/redemptions/{id}/fulfil",
  kind: "write",
  action: "member.loyalty.fulfil",
  summary: "Mark a redemption as collected. Calling it twice is safe: the second call changes nothing and says `already: true` with who handed it over and when.",
  label: "ส่งมอบของรางวัล",
  tool: { name: "member_reward_fulfil", hint: "Use to mark a redemption as handed over (find it with member_reward_lookup). Needs a human to confirm." },
  input: z.object({ unitId: z.string().trim().max(40).optional().describe("Branch that handed the item over.") }).strict(),
  test: "M2.10-S1.1",
  async handler({ actor, params, input }) {
    // native M5a: ในแอป สาขาที่ส่งมา = ที่บันทึกว่าส่งมอบ (ระบบรางวัลหาแบบเดียวกับหน้าเว็บ) · คีย์ API = เดิม
    // รอบ 16: คนยืนยันข้อเสนอที่ไม่บอกสาขา = สาขาเดียวที่เขาดูแล (เดิมตกไปสาขาแรกของร้าน) · ดูแลหลายสาขา = ให้ระบุ ไม่เดา
    const sent = input.unitId || soleUnitOf(actor);
    if (!sent && isUnitScoped(memberActorOf(actor))) {
      throw nothingWritten(new ApiError(422, "validation", "คุณดูแลหลายสาขา — ระบุสาขาที่ส่งมอบก่อน", "Say which of your branches handed the item over (`unitId`).", undefined, [{ path: "unitId", message: "เลือกสาขา" }]));
    }
    const b = await loyaltyCtx(actor, actor.via === "app" ? null : sent);
    try {
      return jsonSafe(
        withFulfiller(actor, await reward.fulfilV2(rewardCtx(b), memberActorOf(actor), {
          redemptionId: idOf(params.id),
          unitId: sent ?? b.systems.unitId ?? "",
        })),
      );
    } catch (e) {
      // จอต้องแยก "ถูกยกเลิกแล้ว ห้ามให้ของ" ออกจากข้อมูลผิด · คีย์ API ได้ 422 เหมือนเดิม
      if (actor.via === "app" && e instanceof reward.RewardCancelledError) {
        throw new ApiError(409, "state_conflict", "รายการนี้ถูกยกเลิกแล้ว — ห้ามส่งมอบของ", "This redemption was cancelled and refunded. Do not hand the item over.", "redemption_cancelled");
      }
      throw e;
    }
  },
});

const cancel = defineMemberOp({
  id: "rewards.cancel",
  method: "POST",
  path: "/rewards/redemptions/{id}/cancel",
  kind: "write",
  action: "member.loyalty.fulfil",
  summary: "Cancel a redemption and give the points, stamps and stock back to the member. Cancelling again refunds nothing more and says `already: true`.",
  label: "ยกเลิกการแลกของรางวัล",
  tool: { name: "member_reward_cancel", hint: "Use to cancel a redemption and give the points or stamps and stock back. Needs a human to confirm; say why." },
  input: z.object({ reason: z.string().trim().min(1).max(300) }).strict(),
  test: "M2.10-S1.1",
  async handler({ actor, params, input }) {
    const b = await loyaltyCtx(actor);
    const res = await reward.cancelV2(rewardCtx(b), memberActorOf(actor), { redemptionId: idOf(params.id), reason: input.reason });
    if (actor.via !== "app" || !res.previouslyRefunded) return jsonSafe(res);
    // ในแอป: ยกเลิกซ้ำ = บอกจำนวนที่คืนไปจริงตอนยกเลิกครั้งแรก · คีย์ API คง 0 (ผู้เชื่อมต่อบวกยอดคืนจากช่องนี้ได้)
    const { previouslyRefunded: before, ...rest } = res;
    return jsonSafe({ ...rest, refundedPoints: before.points, refundedStamps: before.stamps });
  },
});

export const REWARDS_OPS: ApiOp[] = [
  list,
  create,
  update,
  toggle,
  redeem,
  redemptionsList,
  redemptionsLookup,
  fulfil,
  cancel,
];
