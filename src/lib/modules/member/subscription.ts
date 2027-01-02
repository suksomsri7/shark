import { tenantDb } from "@/lib/core/db";
import type { PosPayType } from "@prisma/client";
import * as pos from "@/lib/modules/pos/service";
import { systemForUnit, unitsForSystem } from "@/lib/modules/system/service";
import type { MemberActor } from "./access";
import { MemberNotFoundError } from "./errors";
import { mayHandleValue } from "./visibility";

// Subscription (WO-0027) — สมาชิกรายเดือน/รายปี ในระบบ MEMBER (fitness/สปา/คอร์ส)
// scope: ใช้ tenantDb({ tenantId, systemId }) — inject tenantId+systemId ทุก query (defense-in-depth)
//   MemberPlan/MemberSubscription เป็น system-scoped ใน scope.ts
// cron-ready: expireDue รับ now เป็น argument — ไม่ผูก request context เรียกจาก cron ได้
//
// สถานะ: ACTIVE (กำลังใช้งาน) · EXPIRED (หมดอายุตามรอบ) · CANCELLED (ยกเลิกก่อนกำหนด)

export type Ctx = { tenantId: string; systemId: string };

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// ── สร้างแพ็กเกจ (แผน) ──
export type CreatePlanInput = { name: string; priceSatang: number; periodDays: number };

export async function createPlan(ctx: Ctx, input: CreatePlanInput): Promise<{ id: string }> {
  const periodDays = Math.round(input.periodDays);
  if (!Number.isFinite(periodDays) || periodDays < 1) {
    throw new Error("รอบของแพ็กเกจต้องอย่างน้อย 1 วัน");
  }
  const name = input.name.trim();
  if (!name) throw new Error("กรุณาระบุชื่อแพ็กเกจ");
  const priceSatang = Math.max(0, Math.round(input.priceSatang));

  const plan = await tenantDb(ctx).memberPlan.create({
    data: {
      tenantId: ctx.tenantId,
      systemId: ctx.systemId,
      name,
      priceSatang,
      periodDays,
    },
  });
  return { id: plan.id };
}

// ── รายการแผน (ค่าเริ่มต้น = เฉพาะที่เปิดขาย) ──
export async function listPlans(ctx: Ctx, activeOnly = true) {
  return tenantDb(ctx).memberPlan.findMany({
    where: activeOnly ? { active: true } : {},
    orderBy: { createdAt: "desc" },
  });
}

// ── เปิด/ปิดการขายแผน (ไม่กระทบ subscription ที่ออกไปแล้ว) ──
export async function setPlanActive(ctx: Ctx, planId: string, active: boolean): Promise<boolean> {
  const r = await tenantDb(ctx).memberPlan.updateMany({
    where: { id: planId },
    data: { active },
  });
  return r.count > 0;
}

// ── resolve จุดตัดเงิน POS ที่ผูก unit เดียวกับระบบ MEMBER (+ POINT ถ้ามี) ──
// MEMBER เป็น feature system → หา unit ที่ระบบนี้ผูกผ่าน appSystemUnit → หา POS/POINT บน unit นั้น
// (pattern เดียวกับ reward.resolvePointSystemId · ผ่าน system facade = ไม่ใช้ raw prisma ในโมดูล)
// null = ไม่ผูก POS → ร้าน standalone: สมัครได้ ข้ามการเก็บเงิน (เหมือน school/ticket/hotel)
export async function resolvePosForMember(
  ctx: Ctx,
): Promise<{ unitId: string; posSystemId: string; pointSystemId: string | null } | null> {
  const unitIds = await unitsForSystem(ctx.tenantId, ctx.systemId);
  for (const unitId of unitIds) {
    const posSystemId = await systemForUnit(ctx.tenantId, unitId, "POS");
    if (posSystemId) {
      const pointSystemId = await systemForUnit(ctx.tenantId, unitId, "POINT");
      return { unitId, posSystemId, pointSystemId };
    }
  }
  return null;
}

// ── สมัครสมาชิกให้ลูกค้า — endAt = startAt + periodDays ──
// ลูกค้าที่มีแพ็กเกจ ACTIVE อยู่แล้ว สมัครซ้อนไม่ได้ (ต้องรอหมดอายุ/ยกเลิกก่อน)
// เก็บเงินจริง (WO-Wave4-D): plan.priceSatang > 0 + ผูก POS → pos.createSale (chokepoint C-2) ลงบัญชีอัตโนมัติ
export type SubscribeInput = { customerId: string; planId: string; startAt?: Date; payMethod?: PosPayType };

/** คนกดสมัครให้ลูกค้า — คนที่ถูกจำกัดสาขา: เฉพาะลูกค้าที่สังกัดสาขาตน (รอบ 16) ไม่งั้น = ไม่พบ */
export async function subscribeAs(ctx: Ctx, actor: MemberActor, input: SubscribeInput): Promise<{ id: string }> {
  if (!(await mayHandleValue(ctx, actor, { customerId: input.customerId }))) throw new MemberNotFoundError();
  return subscribe(ctx, input);
}

/** ตัวลงมือ ไม่ถามว่าใครทำ — ทางที่มีคนกดใช้ `subscribeAs` */
export async function subscribe(ctx: Ctx, input: SubscribeInput): Promise<{ id: string }> {
  const db = tenantDb(ctx);

  // 1) สร้าง subscription ก่อน (ไม่มี tx เปิดค้าง) — createSale เปิด tx ของตัวเอง จึงเรียกหลังได้ ไม่ nested
  // POS P5.1 ▸ MA6 (F6): ตรวจ ACTIVE + สร้าง ใต้ advisory lock ต่อ (ร้าน, ระบบ, ลูกค้า) ในธุรกรรมเดียว ⇒ กดสองครั้ง/สองเครื่องพร้อมกัน = 1 แพ็กเกจ 1 บิล
  //   (ผู้มาทีหลังรอล็อก แล้วเห็นแถว ACTIVE ที่ commit แล้ว ⇒ โยนข้อความเดิม) · createSale ยังอยู่นอก tx เหมือนเดิม ◂
  const sub = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 AS x FROM (SELECT pg_advisory_xact_lock(hashtext(${ctx.tenantId}::text || ':subscription-active:' || ${ctx.systemId}::text || ':' || ${input.customerId}::text))) l`;
    const active = await tx.memberSubscription.findFirst({
      where: { customerId: input.customerId, status: "ACTIVE" },
    });
    if (active) throw new Error("ลูกค้ารายนี้มีแพ็กเกจที่ยังใช้งานอยู่ ไม่สามารถสมัครซ้อนได้");

    const plan = await tx.memberPlan.findFirst({ where: { id: input.planId } });
    if (!plan) throw new Error("ไม่พบแพ็กเกจที่เลือก");

    const startAt = input.startAt ?? new Date();
    const endAt = new Date(startAt.getTime() + plan.periodDays * MS_PER_DAY);
    const row = await tx.memberSubscription.create({
      data: {
        tenantId: ctx.tenantId,
        systemId: ctx.systemId,
        customerId: input.customerId,
        planId: input.planId,
        status: "ACTIVE",
        startAt,
        endAt,
      },
    });
    return { ...row, plan };
  });
  const plan = sub.plan;

  // 2) เส้นเงิน C-2 — เก็บค่าสมาชิกผ่าน POS (idempotent ต่อ `subscription-<id>`) ถ้ามีราคา + ผูก POS
  //    ไม่ผูก POS = standalone → ข้าม (สมัครได้ ไม่ error) · ฟรี (ราคา 0) → ไม่ออกบิล
  if (plan.priceSatang > 0) {
    const target = await resolvePosForMember(ctx);
    if (target) {
      await pos.createSale({
        tenantId: ctx.tenantId,
        unitId: target.unitId,
        systemId: target.posSystemId,
        pointSystemId: target.pointSystemId ?? undefined,
        memberId: input.customerId,
        sourceModule: "MEMBER",
        sourceId: sub.id,
        idempotencyKey: `subscription-${sub.id}`,
        lines: [{ name: `ค่าสมาชิก ${plan.name}`, qty: 1, unitPriceSatang: plan.priceSatang }],
        payMethods: [{ type: input.payMethod ?? "CASH", amountSatang: plan.priceSatang }],
      });
    }
  }

  return { id: sub.id };
}

// ── ยกเลิกก่อนกำหนด — ACTIVE→CANCELLED + cancelledAt · สถานะอื่น = false (idempotent) ──
/** คนกดยกเลิก — กฎเดียวกับ `subscribeAs` · ไม่ใช่ของสาขาตน = ไม่พบ เท่ากับรายการที่ไม่มีจริง */
export async function cancelSubscriptionAs(ctx: Ctx, actor: MemberActor, subId: string): Promise<boolean> {
  const sub = await tenantDb(ctx).memberSubscription.findFirst({ where: { id: subId }, select: { customerId: true } });
  if (!sub || !(await mayHandleValue(ctx, actor, { customerId: sub.customerId }))) throw new MemberNotFoundError("ไม่พบรายการสมัครแพ็กเกจนี้ — รีเฟรชหน้าแล้วลองใหม่");
  return cancelSubscription(ctx, subId);
}

/** ตัวลงมือ ไม่ถามว่าใครทำ — ทางที่มีคนกดใช้ `cancelSubscriptionAs` */
export async function cancelSubscription(ctx: Ctx, subId: string): Promise<boolean> {
  const r = await tenantDb(ctx).memberSubscription.updateMany({
    where: { id: subId, status: "ACTIVE" },
    data: { status: "CANCELLED", cancelledAt: new Date() },
  });
  return r.count > 0;
}

// ── มีแพ็กเกจใช้งานอยู่ ณ เวลาที่กำหนดหรือไม่ (ตรวจช่วง start..end จริง ไม่ดูแค่สถานะ) ──
export async function isSubscriptionActive(ctx: Ctx, customerId: string, at: Date = new Date()): Promise<boolean> {
  const sub = await tenantDb(ctx).memberSubscription.findFirst({
    where: {
      customerId,
      status: "ACTIVE",
      startAt: { lte: at },
      endAt: { gte: at },
    },
  });
  return !!sub;
}

// ── หมดอายุตามรอบ — ACTIVE ที่ endAt < now → EXPIRED (คืนจำนวน) · cron-ready idempotent ──
export async function expireDue(ctx: Ctx, now: Date = new Date()): Promise<number> {
  const r = await tenantDb(ctx).memberSubscription.updateMany({
    where: { status: "ACTIVE", endAt: { lt: now } },
    data: { status: "EXPIRED" },
  });
  return r.count;
}

// ── รายการสมัครล่าสุด (สำหรับหน้าจอ) ──
export async function listSubscriptions(ctx: Ctx, take = 50) {
  return tenantDb(ctx).memberSubscription.findMany({
    orderBy: { createdAt: "desc" },
    take,
  });
}
