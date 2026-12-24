// ops/plans.ts — op ของ "แพ็กเกจสมาชิกแบบเสียเงิน" รุ่นแรก (A115–A118 · native M2b)
//
// บริการตัวเดียวกับปุ่มเว็บ (`subscription.ts` ← `subscription-actions.ts`): ราคา ใบเสร็จ VAT และการลงบัญชีทั้งหมดมาจาก
// `pos.createSale` ที่บริการเรียกอยู่แล้ว — ที่นี่ไม่มีสูตรเงินใด ๆ
// 🔴 สิ่งที่ op ตรวจเพิ่มจากปุ่มเว็บ (action ของเว็บไม่ตรวจ): ลูกค้าต้องเป็นสมาชิกของระบบนี้ที่ผู้เรียกมองเห็น (ร้านอื่น/นอกสาขา = ไม่พบ) ·
//    แพ็กเกจต้องเปิดขายและรอบยังไม่หมดอายุ · สมาชิกที่ถูกรวม/ปิดบัญชีแล้วสมัครไม่ได้ · ยกเลิกแทรกตอนกำลังเก็บเงินไม่ได้ · เก็บเงินไม่ผ่าน = ไม่ทิ้งแพ็กเกจที่ใช้งานได้โดยไม่มีบิล
// 🔴 ตัวเลขเงินใช้ `z.number()` ไม่ใช่ `z.coerce`: null/"" จะกลายเป็น 0 = แพ็กเกจฟรีเงียบ ๆ

import { z } from "zod";
import { actorAuditId, actorAuditType } from "@/lib/api/actor";
import { writeAudit } from "@/lib/core/audit";
import { coversUnit, isUnitScoped } from "../../access";
import { MemberConflictError, MemberNotFoundError } from "../../errors";
import { actorScopeWhere } from "../../list";
import { loadVisibleMember, memberRefs } from "../../profile";
import * as plans from "../../subscription";
import { memberActorOf, memberCtxOf } from "../actor";
import { audited, defineMemberOp, type ApiOp } from "../op";
import { jsonSafe } from "../serialize";

const idOf = (v: string | undefined): string => (v ?? "").trim();
const PLAN_NOT_FOUND = "ไม่พบแพ็กเกจนี้";
const SUB_NOT_FOUND = "ไม่พบรายการสมัครแพ็กเกจนี้";

const plansList = defineMemberOp({
  id: "plans.list",
  method: "GET",
  path: "/plans",
  kind: "read",
  action: "member.customer.read",
  summary: "Paid membership packages of the shop, newest first: price in satang, how many days one period lasts and whether the package is on sale.",
  label: "แพ็กเกจสมาชิก",
  input: z.object({ activeOnly: z.enum(["true", "false"]).optional().describe("`true` = only packages on sale. Default false.") }).strict(),
  test: "M21.1-S7.4",
  async handler({ actor, input }) {
    const items = await plans.listPlans(memberCtxOf(actor), input.activeOnly === "true");
    return jsonSafe({ items, total: items.length });
  },
});

const plansCreate = defineMemberOp({
  id: "plans.create",
  method: "POST",
  path: "/plans",
  kind: "write",
  action: "member.plan.create",
  summary: "Add a paid membership package. It goes on sale straight away. A price of 0 makes it a free package: subscribing to it issues no bill.",
  label: "เพิ่มแพ็กเกจสมาชิก",
  input: z
    .object({
      name: z.string().trim().min(1).max(200),
      priceSatang: z.number().int().min(0).max(2_000_000_000).describe("Price of one period in satang, VAT included. Must be sent; 0 = free."),
      periodDays: z.number().int().min(1).max(36_500).describe("Length of one period in days, for example 30 or 365."),
    })
    .strict(),
  test: "M21.1-S7.1",
  async handler({ actor, input }) {
    const res = await plans.createPlan(memberCtxOf(actor), input);
    return audited(res, "MemberPlan", res.id, { current: input });
  },
});

const plansToggle = defineMemberOp({
  id: "plans.toggle",
  method: "POST",
  path: "/plans/{id}/toggle",
  kind: "write",
  action: "member.plan.update",
  summary: "Put a package on sale or take it off sale. Members who already hold it keep it until their period ends.",
  label: "เปิด/ปิดขายแพ็กเกจ",
  input: z.object({ active: z.boolean() }).strict(),
  test: "M21.1-S7.3",
  async handler({ actor, params, input }) {
    const id = idOf(params.id);
    if (!(await plans.setPlanActive(memberCtxOf(actor), id, input.active))) throw new MemberNotFoundError(PLAN_NOT_FOUND);
    return audited({ id, active: input.active }, "MemberPlan", id, { current: { active: input.active } });
  },
});

const subsList = defineMemberOp({
  id: "subscriptions.list",
  method: "GET",
  path: "/subscriptions",
  kind: "read",
  action: "member.customer.read",
  summary:
    "Package subscriptions, newest first, with the member, the package and the bill that collected the money. `bill` is null when no money went through the register: a free package, a shop without a POS, or a charge that never happened. Staff limited to some branches only see members of those branches.",
  label: "รายการสมัครแพ็กเกจ",
  input: z
    .object({
      customerId: z.string().trim().min(1).max(40).optional(),
      status: z.enum(["ACTIVE", "EXPIRED", "CANCELLED"]).optional(),
      page: z.coerce.number().int().min(1).max(10_000).optional().describe("1 based page number. Default 1."),
      take: z.coerce.number().int().min(1).max(200).optional().describe("Rows per page, 1-200. Default 50."),
    })
    .strict(),
  test: "M21.1-S10.1",
  async handler({ actor, input }) {
    const ctx = memberCtxOf(actor);
    const who = memberActorOf(actor);
    const take = input.take ?? 50;
    const page = input.page ?? 1;
    const res = await plans.listSubscriptionsPage(ctx, {
      customerId: input.customerId,
      status: input.status,
      skip: (page - 1) * take,
      take,
      ...(isUnitScoped(who) ? { customerScope: actorScopeWhere(who) ?? undefined } : {}),
    });
    const names = new Map((await memberRefs(ctx, res.rows.map((r) => r.customerId))).map((m) => [m.id, m]));
    const items = res.rows.map((r) => ({
      id: r.id,
      status: r.status,
      startAt: r.startAt,
      endAt: r.endAt,
      cancelledAt: r.cancelledAt,
      createdAt: r.createdAt,
      customer: names.get(r.customerId) ?? null,
      plan: r.plan ? { id: r.plan.id, name: r.plan.name, priceSatang: r.plan.priceSatang, periodDays: r.plan.periodDays } : null,
      bill: r.bill,
    }));
    return jsonSafe({ items, total: res.total, page, take });
  },
});

// ชั้น 3 (M3) — รับเงิน + ออกใบเสร็จ + ลงบัญชีทันที
const subsCreate = defineMemberOp({
  id: "subscriptions.create",
  method: "POST",
  path: "/members/{id}/subscriptions",
  kind: "write",
  action: "member.subscription.create",
  summary:
    "Subscribe a member to a package and record the payment. This is real money: when the package has a price and the shop has a POS, a paid bill is issued and posted to the books at once, so call it only after the money was received. One active package per member; a second one answers 409. If the bill cannot be issued the subscription is cancelled and the reason is returned. `bill` null in the reply means no money was recorded; `status` is the state after billing. A refused or failed answer is remembered with its Idempotency-Key for 24 hours: after fixing the cause (for example opening the shift), send the request again with a new Idempotency-Key.",
  label: "สมัครแพ็กเกจให้ลูกค้า (รับเงิน)",
  input: z
    .object({
      planId: z.string().trim().min(1).max(40).describe("Package id from GET /plans. It must be on sale."),
      payMethod: z.enum(["CASH", "PROMPTPAY"]).describe("How the money was received."),
      startAt: z
        .union([z.iso.date(), z.iso.datetime({ offset: true })])
        .optional()
        .describe("First day as YYYY-MM-DD or an ISO-8601 instant. Default now. The period must not be over already."),
      unitId: z.string().trim().min(1).max(40).optional().describe("Branch that issues the bill. It must use this member system and have a POS. Default: the shop's first such branch."),
    })
    .strict(),
  test: "M21.1-S8.1",
  async handler({ actor, params, input, requestId }) {
    const ctx = memberCtxOf(actor);
    const who = memberActorOf(actor);
    const member = await loadVisibleMember(ctx, who, idOf(params.id));
    if (input.unitId && !coversUnit(who, input.unitId)) throw new MemberNotFoundError(plans.UNIT_NOT_FOUND);
    const { row, plan, bill } = await plans.subscribeWithBill(
      ctx,
      {
        customerId: member.id,
        planId: input.planId,
        payMethod: input.payMethod,
        startAt: input.startAt ? new Date(input.startAt) : undefined,
        billUnitId: input.unitId,
      },
      // เก็บเงินไม่ผ่าน: แกนกลางไม่เขียน audit ให้คำสั่งที่ล้ม แต่แถวการสมัครที่ถูกเปิดแล้วยกเลิกอยู่ในฐานจริง ⇒ ต้องมีร่องรอยของมัน
      (f) =>
        writeAudit({
          tenantId: ctx.tenantId,
          actorType: actorAuditType(actor),
          actorId: actorAuditId(actor),
          action: "member.api.subscriptions.create.failed",
          targetType: "MemberSubscription",
          targetId: f.subscriptionId,
          after: {
            opId: "subscriptions.create",
            requestId,
            keyName: actor.keyName,
            outcome: f.outcome,
            reason: f.reason,
            customerId: member.id,
            planId: f.planId,
            priceSatang: f.priceSatang,
            payMethod: input.payMethod,
            unitId: input.unitId ?? null,
            saleId: null,
            startAt: f.startAt.toISOString(),
            endAt: f.endAt.toISOString(),
          },
        }),
    );
    const data = jsonSafe({
      id: row.id,
      status: row.status,
      startAt: row.startAt,
      endAt: row.endAt,
      customerId: row.customerId,
      plan: { id: plan.id, name: plan.name, priceSatang: plan.priceSatang, periodDays: plan.periodDays },
      bill,
    });
    return audited(data, "MemberSubscription", row.id, {
      customerId: row.customerId,
      planId: plan.id,
      priceSatang: plan.priceSatang,
      payMethod: input.payMethod,
      unitId: input.unitId ?? null,
      saleId: bill?.saleId ?? null,
      totalSatang: bill?.totalSatang ?? null,
      status: row.status,
      startAt: row.startAt.toISOString(),
      endAt: row.endAt.toISOString(),
    });
  },
});

// ชั้น 4 (M3) — สิทธิ์ของลูกค้าสิ้นสุดทันที ไม่มีคำสั่งย้อนกลับ
const subsCancel = defineMemberOp({
  id: "subscriptions.cancel",
  method: "POST",
  path: "/subscriptions/{id}/cancel",
  kind: "danger",
  action: "member.subscription.cancel",
  summary:
    "End a member's package now. The rest of the period is lost, no money is refunded and the bill stays as it is; refund the bill in the POS separately when that was agreed. It cannot be switched back on, only sold again. Not active any more answers 409, and so does a package whose bill is being issued right now: try again a little later.",
  label: "ยกเลิกแพ็กเกจของลูกค้า",
  input: z.object({ reason: z.string().trim().min(5).max(200).describe("Why. Stored in the audit log.") }).strict(),
  test: "M21.1-S9.1",
  async handler({ actor, params }) {
    const ctx = memberCtxOf(actor);
    const sub = await plans.getSubscription(ctx, idOf(params.id));
    if (!sub) throw new MemberNotFoundError(SUB_NOT_FOUND);
    const who = memberActorOf(actor);
    // แถวรุ่นเก่าที่ชี้ลูกค้าที่ไม่มีแล้ว ยังต้องยกเลิกได้ — ตรวจเฉพาะคนที่ถูกจำกัดสาขา
    if (isUnitScoped(who)) {
      await loadVisibleMember(ctx, who, sub.customerId).catch((e: unknown) => {
        throw e instanceof MemberNotFoundError ? new MemberNotFoundError(SUB_NOT_FOUND) : e;
      });
    }
    if (!(await plans.cancelSubscriptionWhenBilled(ctx, sub))) throw new MemberConflictError("แพ็กเกจนี้ไม่ได้ใช้งานอยู่แล้ว (หมดอายุหรือยกเลิกไปก่อนหน้า)");
    return audited({ id: sub.id, status: "CANCELLED" }, "MemberSubscription", sub.id, {
      customerId: sub.customerId,
      planId: sub.planId,
      previous: { status: sub.status, endAt: sub.endAt.toISOString() },
    });
  },
});

export const PLANS_OPS: ApiOp[] = [plansList, plansCreate, plansToggle, subsList, subsCreate, subsCancel];
