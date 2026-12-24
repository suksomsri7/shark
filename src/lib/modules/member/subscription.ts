import { tenantDb } from "@/lib/core/db";
import type { PosPayType } from "@prisma/client";
import * as pos from "@/lib/modules/pos/service";
import { systemForUnit, unitsForSystem } from "@/lib/modules/system/service";
import type { Prisma, SubscriptionStatus } from "@prisma/client";
import { ApiError, isTransientInfraError, mapError, nothingWritten } from "@/lib/api/respond";
import { prisma } from "./db";
import { MemberConflictError, MemberNotFoundError } from "./errors";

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
type PosTarget = { unitId: string; posSystemId: string; pointSystemId: string | null };

export async function resolvePosForMember(ctx: Ctx): Promise<PosTarget | null> {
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
export type SubscribeInput = {
  customerId: string;
  planId: string;
  startAt?: Date;
  payMethod?: PosPayType;
  /** สาขาที่ออกบิล (ทาง API เท่านั้น — ฟอร์มเว็บไม่ส่ง) · ไม่ส่ง = สาขาแรกของระบบสมาชิกที่มี POS */
  billUnitId?: string;
};

const saleKeyOf = (subId: string) => `subscription-${subId}`;

/** ขั้นที่ 1 — เปิดแถวการสมัคร (ยังไม่เก็บเงิน) · `strict` = ทาง API: ไม่รับแพ็กเกจที่ปิดขาย (ฟอร์มเว็บไม่มีให้เลือกอยู่แล้ว) และไม่รับรอบที่หมดอายุไปแล้ว */
async function openSubscription(ctx: Ctx, input: SubscribeInput, strict = false) {
  const db = tenantDb(ctx);

  // 1) สร้าง subscription ก่อน (ไม่มี tx เปิดค้าง) — createSale เปิด tx ของตัวเอง จึงเรียกหลังได้ ไม่ nested
  // POS P5.1 ▸ MA6 (F6): ตรวจ ACTIVE + สร้าง ใต้ advisory lock ต่อ (ร้าน, ระบบ, ลูกค้า) ในธุรกรรมเดียว ⇒ กดสองครั้ง/สองเครื่องพร้อมกัน = 1 แพ็กเกจ 1 บิล
  //   (ผู้มาทีหลังรอล็อก แล้วเห็นแถว ACTIVE ที่ commit แล้ว ⇒ โยนข้อความเดิม) · createSale ยังอยู่นอก tx เหมือนเดิม ◂
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 AS x FROM (SELECT pg_advisory_xact_lock(hashtext(${ctx.tenantId}::text || ':subscription-active:' || ${ctx.systemId}::text || ':' || ${input.customerId}::text))) l`;
    const active = await tx.memberSubscription.findFirst({
      where: { customerId: input.customerId, status: "ACTIVE" },
    });
    if (active) throw new MemberConflictError("ลูกค้ารายนี้มีแพ็กเกจที่ยังใช้งานอยู่ ไม่สามารถสมัครซ้อนได้");

    const plan = await tx.memberPlan.findFirst({ where: { id: input.planId } });
    if (!plan) throw new Error("ไม่พบแพ็กเกจที่เลือก");
    if (strict && !plan.active) throw new MemberConflictError("แพ็กเกจนี้ปิดขายอยู่ — เปิดขายก่อนแล้วจึงสมัครให้ลูกค้า");

    const startAt = input.startAt ?? new Date();
    const endAt = new Date(startAt.getTime() + plan.periodDays * MS_PER_DAY);
    if (strict && endAt.getTime() <= Date.now()) {
      throw new ApiError(
        422,
        "unprocessable",
        `แพ็กเกจนี้มีอายุ ${plan.periodDays} วัน เริ่มวันที่ส่งมาแล้วหมดอายุไปก่อนวันนี้ ลูกค้าจะใช้ไม่ได้ — เปลี่ยน startAt ให้ใกล้วันนี้ขึ้น หรือไม่ส่ง startAt เพื่อเริ่มทันที`,
        "With this start date the period is already over. Send a later startAt, or leave it out to start now.",
        undefined,
        [{ path: "startAt", message: "The period would already be over." }],
      );
    }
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
}

/** ขั้นที่ 2 — เก็บค่าสมาชิก */
async function billSubscription(ctx: Ctx, sub: Awaited<ReturnType<typeof openSubscription>>, payMethod: PosPayType | undefined, billTo?: PosTarget): Promise<void> {
  const plan = sub.plan;
  // 2) เส้นเงิน C-2 — เก็บค่าสมาชิกผ่าน POS (idempotent ต่อ `subscription-<id>`) ถ้ามีราคา + ผูก POS
  //    ไม่ผูก POS = standalone → ข้าม (สมัครได้ ไม่ error) · ฟรี (ราคา 0) → ไม่ออกบิล
  if (plan.priceSatang > 0) {
    const target = billTo ?? (await resolvePosForMember(ctx));
    if (target) {
      await pos.createSale({
        tenantId: ctx.tenantId,
        unitId: target.unitId,
        systemId: target.posSystemId,
        pointSystemId: target.pointSystemId ?? undefined,
        memberId: sub.customerId,
        sourceModule: "MEMBER",
        sourceId: sub.id,
        idempotencyKey: saleKeyOf(sub.id),
        lines: [{ name: `ค่าสมาชิก ${plan.name}`, qty: 1, unitPriceSatang: plan.priceSatang }],
        payMethods: [{ type: payMethod ?? "CASH", amountSatang: plan.priceSatang }],
      });
    }
  }
}

export async function subscribe(ctx: Ctx, input: SubscribeInput): Promise<{ id: string }> {
  const sub = await openSubscription(ctx, input);
  await billSubscription(ctx, sub, input.payMethod);
  return { id: sub.id };
}

// ───────────── ทาง API (native M2b) — สองขั้นเดียวกับ `subscribe` + คำตอบที่บอกว่าเก็บเงินจริงหรือไม่ ─────────────

/** บิลค่าสมาชิกของการสมัครหนึ่งครั้ง — ไม่มี = ไม่ได้เก็บเงินผ่าน POS (แพ็กเกจฟรี · ร้านไม่ผูก POS · เก็บไม่สำเร็จ) */
export type SubscriptionBill = { saleId: string; receiptNo: string | null; totalSatang: number; payMethod: PosPayType | null; status: string };

async function billsOf(tenantId: string, subIds: string[]): Promise<Map<string, SubscriptionBill>> {
  if (subIds.length === 0) return new Map();
  const sales = await prisma.posSale.findMany({
    where: { tenantId, idempotencyKey: { in: subIds.map(saleKeyOf) } },
    select: { id: true, receiptNo: true, grandTotalSatang: true, status: true, sourceId: true, payments: { select: { type: true }, take: 1 } },
  });
  return new Map(
    sales.map((s) => [
      s.sourceId ?? "",
      { saleId: s.id, receiptNo: s.receiptNo, totalSatang: s.grandTotalSatang, payMethod: s.payments[0]?.type ?? null, status: s.status },
    ]),
  );
}

/**
 * จุดตัดเงินของสาขาที่ผู้เรียกระบุ — ต้องเป็นสาขาที่ผูกระบบสมาชิกนี้ (ไม่งั้นบิลจะคิดสิทธิ์สมาชิกของระบบอื่น) และมี POS
 * 🔴 สาขาของร้านอื่น/ไม่มีจริง = `null` ให้ผู้เรียกตอบ "ไม่พบ" (การตรวจขอบเขตของคนเรียกอยู่ที่ op)
 */
export async function posTargetOfUnit(ctx: Ctx, unitId: string): Promise<PosTarget | null> {
  const unit = await prisma.businessUnit.findFirst({ where: { id: unitId, tenantId: ctx.tenantId }, select: { id: true } });
  if (!unit) return null;
  const refuse = (th: string, en: string) => new ApiError(422, "unprocessable", th, en, undefined, [{ path: "unitId", message: en }]);
  if (!(await unitsForSystem(ctx.tenantId, ctx.systemId)).includes(unitId)) {
    throw refuse("สาขานี้ยังไม่ได้ใช้ระบบสมาชิกนี้ จึงออกบิลค่าแพ็กเกจที่สาขานี้ไม่ได้ — เลือกสาขาอื่น", "This branch does not use this member system.");
  }
  const posSystemId = await systemForUnit(ctx.tenantId, unitId, "POS");
  if (!posSystemId) throw refuse("สาขานี้ไม่มีระบบขายหน้าร้าน (POS) จึงออกบิลไม่ได้ — เลือกสาขาที่มี POS", "This branch has no POS to issue the bill.");
  return { unitId, posSystemId, pointSystemId: await systemForUnit(ctx.tenantId, unitId, "POINT") };
}

/** ล็อกตัวเดียวกับที่ `pos.createSale` ถือตลอดธุรกรรมออกบิล: hashtext(`<ร้าน>:<คีย์กันซ้ำของบิล>`) */
const saleLockText = (tenantId: string, subId: string) => `${tenantId}:${saleKeyOf(subId)}`;
const SETTLE_TRIES = 3;

/**
 * การออกบิลจบด้วย error — หาความจริงใต้ล็อกของการออกบิล (ธุรกรรมบิลที่ยังค้างในฐานต้องจบก่อนเราจึงได้ล็อก):
 *   มีบิล ⇒ `BILLED` · ไม่มีบิล ⇒ ยกเลิกแพ็กเกจที่เพิ่งเปิด `CANCELLED` · ขอล็อก/อ่านไม่ได้ทั้ง 3 รอบ ⇒ `UNKNOWN`
 * `createSale` คืน error แล้วจึงไม่มีการออกบิลของการสมัครนี้เริ่มใหม่ภายหลังอีก
 */
async function settleFailedBill(ctx: Ctx, subId: string): Promise<"BILLED" | "CANCELLED" | "UNKNOWN"> {
  for (let i = 0; i < SETTLE_TRIES; i++) {
    try {
      return await prisma.$transaction(
        async (tx) => {
          await tx.$executeRaw`SET LOCAL lock_timeout = '10s'`;
          await tx.$queryRaw`SELECT 1 AS x FROM (SELECT pg_advisory_xact_lock(hashtext(${saleLockText(ctx.tenantId, subId)}::text))) l`;
          const bill = await tx.posSale.findFirst({ where: { tenantId: ctx.tenantId, idempotencyKey: saleKeyOf(subId) }, select: { id: true } });
          if (bill) return "BILLED" as const;
          await tx.memberSubscription.updateMany({
            where: { id: subId, tenantId: ctx.tenantId, systemId: ctx.systemId, status: "ACTIVE" },
            data: { status: "CANCELLED", cancelledAt: new Date() },
          });
          return "CANCELLED" as const;
        },
        { timeout: 20_000, maxWait: 10_000 },
      );
    } catch (e) {
      // ไม่มี error ไหนที่นี่แปลว่า "ไม่มีบิล" ⇒ ลองใหม่จนครบรอบ แล้วตอบว่าไม่รู้ผล
      console.error("[member] settleFailedBill", { subId, try: i + 1, code: (e as { code?: unknown })?.code ?? null });
    }
  }
  return "UNKNOWN";
}

/** error ของการออกบิล → คำตอบที่ผู้เรียกเข้าใจ (แพ็กเกจถูกยกเลิกแล้ว ไม่มีบิล) */
function unbilledError(e: unknown): unknown {
  if (isTransientInfraError(e)) {
    return new ApiError(
      503,
      "upstream_unavailable",
      "ระบบไม่ว่างชั่วคราว ยังไม่ได้เก็บเงินและไม่ได้เปิดแพ็กเกจให้ลูกค้า — ลองใหม่อีกครั้งโดยใช้รหัสกันซ้ำ (Idempotency-Key) ใหม่",
      "Temporarily unavailable. No bill was issued and the package was not opened. Send the request again with a new Idempotency-Key.",
    );
  }
  // บิลนี้มีรายการเดียวจ่ายเต็มราคา ไม่มีคูปอง/แต้ม ⇒ ยอดไม่ตรงได้ทางเดียวคือสิทธิ์ลดอัตโนมัติของระดับสมาชิก
  //   แพ็กเกจควรได้ส่วนลดระดับหรือไม่ = รอเจ้าของตัดสิน (REQUESTS.md) — ที่นี่ไม่เดาราคาใหม่ให้
  if (e instanceof Error && e.message.startsWith("PAYMENT_MISMATCH")) {
    return new ApiError(
      422,
      "unprocessable",
      "สมาชิกระดับนี้มีส่วนลดอัตโนมัติ ระบบยังขายแพ็กเกจให้ไม่ได้ เพราะยอดบิลจะไม่เท่าราคาแพ็กเกจ — ยังไม่ได้เก็บเงินและไม่ได้เปิดแพ็กเกจให้ลูกค้า",
      "This member's tier has an automatic discount, so the bill would not match the package price. No bill was issued and the package was not opened.",
    );
  }
  return e;
}

export type FailedSubscription = { subscriptionId: string; planId: string; priceSatang: number; startAt: Date; endAt: Date; outcome: "CANCELLED" | "UNKNOWN"; reason: string };

/**
 * สมัครผ่าน API — ทางที่สำเร็จเท่าปุ่มเว็บทุกแถว · ต่างเฉพาะเมื่อ **เก็บเงินไม่ผ่าน** (POS บังคับเปิดกะ · ฐานสะดุด · ส่วนลดระดับ):
 * ปุ่มเว็บทิ้งแพ็กเกจ ACTIVE ที่ไม่มีบิลไว้ · ที่นี่ยกเลิกแถวที่เพิ่งเปิด ⇒ ลูกค้าไม่ได้แพ็กเกจฟรี และลองใหม่ได้
 * `onFailed` = ให้ผู้เรียกลง audit ของการสมัครที่ถูกยกเลิก/ไม่รู้ผล ก่อน error จะถูกโยนออกไป
 */
export async function subscribeWithBill(ctx: Ctx, input: SubscribeInput, onFailed: (f: FailedSubscription) => Promise<void>) {
  const customer = await prisma.customer.findFirst({
    where: { id: input.customerId, tenantId: ctx.tenantId, memberSystemId: ctx.systemId },
    select: { status: true },
  });
  if (!customer) throw new MemberNotFoundError();
  if (customer.status === "MERGED") throw new MemberConflictError("สมาชิกคนนี้ถูกรวมเข้ากับอีกคนแล้ว — สมัครแพ็กเกจให้คนที่เหลืออยู่แทน");
  if (customer.status === "CLOSED") throw new MemberConflictError("สมาชิกคนนี้ปิดบัญชีหรือถูกลบข้อมูลแล้ว สมัครแพ็กเกจให้ไม่ได้ — ให้ลูกค้าสมัครสมาชิกใหม่ก่อน");
  const billTo = input.billUnitId ? await posTargetOfUnit(ctx, input.billUnitId) : undefined;
  if (billTo === null) throw new MemberNotFoundError(UNIT_NOT_FOUND);

  const sub = await openSubscription(ctx, input, true);
  try {
    await billSubscription(ctx, sub, input.payMethod, billTo);
  } catch (e) {
    const outcome = await settleFailedBill(ctx, sub.id);
    if (outcome !== "BILLED") {
      const out =
        outcome === "CANCELLED"
          ? unbilledError(e)
          : new ApiError(
              409,
              "idempotency_outcome_unknown",
              `ระบบสะดุดระหว่างเก็บเงิน จึงยืนยันไม่ได้ว่าออกบิลแล้วหรือยัง — เปิด subscriptions.list ของลูกค้าคนนี้แล้วดูช่อง bill ของรายการ ${sub.id}: มีบิล = เก็บเงินแล้ว ไม่ต้องทำซ้ำ · bill เป็น null = ยังไม่ได้เก็บเงิน ให้ยกเลิกรายการนั้นก่อนแล้วสมัครใหม่`,
              "The connection failed while the bill was being issued. Look at `bill` of this subscription in subscriptions.list: with a bill the money was recorded; null means it was not, so cancel that subscription and subscribe again.",
            );
      await onFailed({ subscriptionId: sub.id, planId: sub.plan.id, priceSatang: sub.plan.priceSatang, startAt: sub.startAt, endAt: sub.endAt, outcome, reason: mapError(out).message_th });
      throw out;
    }
  }
  const { plan, ...opened } = sub;
  // อ่านใหม่หลังออกบิล: ปุ่มเว็บยกเลิกแทรกระหว่างเก็บเงินได้ ⇒ ต้องบอกสถานะจริง ไม่ใช่สถานะตอนเปิดแถว
  const [row, bills] = await Promise.all([getSubscription(ctx, sub.id), billsOf(ctx.tenantId, [sub.id])]);
  return { row: row ?? opened, plan, bill: bills.get(sub.id) ?? null };
}

export const UNIT_NOT_FOUND = "ไม่พบสาขานี้ในร้าน";

/** การสมัครที่ยังไม่มีบิลและอายุน้อยกว่านี้ = อาจกำลังเก็บเงินอยู่ (เท่าเพดานเวลาที่คำขอหนึ่งรันได้) */
const BILLING_WINDOW_MS = 5 * 60_000;

/**
 * ยกเลิกผ่าน API — ไม่แทรกกลางการเก็บเงิน: ถือล็อกของการออกบิล (ได้ล็อก = ไม่มีธุรกรรมบิลค้าง) แล้วจึงดูบิลและยกเลิกในธุรกรรมเดียว
 * ช่วงสั้น ๆ ก่อนที่การออกบิลจะได้ล็อก จับด้วยอายุแถว · คืน `false` = ไม่ได้ใช้งานอยู่แล้ว
 */
export async function cancelSubscriptionWhenBilled(ctx: Ctx, sub: { id: string; planId: string; createdAt: Date }): Promise<boolean> {
  const plan = await tenantDb(ctx).memberPlan.findFirst({ where: { id: sub.planId }, select: { priceSatang: true } });
  const billable = (plan?.priceSatang ?? 0) > 0 && (await resolvePosForMember(ctx)) !== null;
  return prisma.$transaction(async (tx) => {
    // ปฏิเสธก่อนเขียนทุกครั้ง ⇒ ส่งคีย์กันซ้ำเดิมอีกครั้งได้
    const busy = () => nothingWritten(new MemberConflictError("กำลังเก็บเงินค่าแพ็กเกจนี้อยู่ ยังยกเลิกไม่ได้ — รอสักครู่แล้วลองใหม่"));
    const got = await tx.$queryRaw<{ ok: boolean }[]>`SELECT pg_try_advisory_xact_lock(hashtext(${saleLockText(ctx.tenantId, sub.id)}::text)) AS ok`;
    if (!got[0]?.ok) throw busy();
    if (billable && Date.now() - sub.createdAt.getTime() < BILLING_WINDOW_MS) {
      const live = await tx.memberSubscription.findFirst({ where: { id: sub.id, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { status: true } });
      const bill = await tx.posSale.findFirst({ where: { tenantId: ctx.tenantId, idempotencyKey: saleKeyOf(sub.id) }, select: { id: true } });
      if (live?.status === "ACTIVE" && !bill) throw busy();
    }
    const r = await tx.memberSubscription.updateMany({
      where: { id: sub.id, tenantId: ctx.tenantId, systemId: ctx.systemId, status: "ACTIVE" },
      data: { status: "CANCELLED", cancelledAt: new Date() },
    });
    return r.count > 0;
  });
}

export async function getSubscription(ctx: Ctx, subId: string) {
  return tenantDb(ctx).memberSubscription.findFirst({ where: { id: subId } });
}

export type SubscriptionPageOptions = {
  customerId?: string;
  status?: SubscriptionStatus;
  /** จำกัดเฉพาะลูกค้าที่ผู้เรียกมองเห็น (`actorScopeWhere`) — ไม่ส่ง = ทั้งร้าน */
  customerScope?: Prisma.CustomerWhereInput;
  skip: number;
  take: number;
};

/** รายการสมัคร (ลำดับเดียวกับหน้าเว็บ) + แพ็กเกจ + บิล */
export async function listSubscriptionsPage(ctx: Ctx, o: SubscriptionPageOptions) {
  const db = tenantDb(ctx);
  const base: Prisma.MemberSubscriptionWhereInput = {
    ...(o.customerId ? { customerId: o.customerId } : {}),
    ...(o.status ? { status: o.status } : {}),
  };
  let where = base;
  if (o.customerScope) {
    const all = await db.memberSubscription.findMany({ where: base, distinct: ["customerId"], select: { customerId: true } });
    const seen = await prisma.customer.findMany({
      where: { AND: [{ tenantId: ctx.tenantId, memberSystemId: ctx.systemId, id: { in: all.map((x) => x.customerId) } }, o.customerScope] },
      select: { id: true },
    });
    where = { AND: [base, { customerId: { in: seen.map((c) => c.id) } }] };
  }
  const [rows, total] = await Promise.all([
    db.memberSubscription.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: o.skip, take: o.take }),
    db.memberSubscription.count({ where }),
  ]);
  const [plans, bills] = await Promise.all([
    db.memberPlan.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.planId))] } } }),
    billsOf(ctx.tenantId, rows.map((r) => r.id)),
  ]);
  const planOf = new Map(plans.map((p) => [p.id, p]));
  return { rows: rows.map((r) => ({ ...r, plan: planOf.get(r.planId) ?? null, bill: bills.get(r.id) ?? null })), total };
}

// ── ยกเลิกก่อนกำหนด — ACTIVE→CANCELLED + cancelledAt · สถานะอื่น = false (idempotent) ──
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
