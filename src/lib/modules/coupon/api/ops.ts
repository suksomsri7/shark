// ops.ts — op ของระบบคูปอง 6 ตัว (`/api/v1/coupon/*` · native M2b)
//
// เรียกบริการ `coupon/service.ts` ตัวเดียวกับหน้าเว็บ `coupon/list` และ op `coupons.*` ของระบบสมาชิก (ซึ่งไม่ถูกแตะ)
// ต่างจากทางสมาชิก: ทำงานกับ **ระบบคูปองที่คีย์ผูก** ตรง ๆ ไม่ต้องมีระบบสมาชิก ไม่ต้องหาผ่านสาขา
// 🔴 ทุก handler เริ่มที่ `ctxOf` — systemId ของร้านอื่น/ระบบชนิดอื่น = ไม่พบ (server action ของเว็บไม่ตรวจข้อนี้)
// 🔴 โค้ดเฉพาะคนที่ผู้เรียกไม่มีสิทธิ์เห็น = ไม่พบ ทั้งอ่านและแก้
// 🔴 ตัวเลขใช้ `z.number()` ไม่ใช่ `z.coerce`: null/"" จะกลายเป็น 0 เงียบ ๆ

import type { Coupon } from "@prisma/client";
import { z } from "zod";
import type { ApiActor } from "@/lib/api/actor";
import type { ApiOp } from "@/lib/api/op";
import { ApiError } from "@/lib/api/respond";
import * as coupon from "../service";
import { canSeePersonalCodes, COUPON_READ } from "./actor";
import { audited, defineCouponOp } from "./op";

const notFound = (th: string) => new ApiError(404, "not_found", th, "The requested resource was not found.");
const refused = (th: string) => new ApiError(422, "unprocessable", th, "The coupon operation was refused. See message_th for the shop facing reason.");

async function ctxOf(actor: ApiActor): Promise<{ tenantId: string; systemId: string }> {
  if (!(await coupon.isCouponSystem(actor.tenantId, actor.systemId))) throw notFound("ไม่พบระบบคูปองนี้");
  return { tenantId: actor.tenantId, systemId: actor.systemId };
}

async function visibleCoupon(actor: ApiActor, id: string | undefined): Promise<Coupon> {
  const { tenantId, systemId } = await ctxOf(actor);
  const c = await coupon.getCoupon(tenantId, systemId, (id ?? "").trim());
  if (!c || (c.perMemberCode && !canSeePersonalCodes(actor))) throw notFound("ไม่พบคูปองนี้");
  return c;
}

async function assertUnits(tenantId: string, unitIds: string[] | undefined): Promise<void> {
  if (unitIds && !(await coupon.unitsBelongToShop(tenantId, unitIds))) throw notFound("ไม่พบสาขาที่เลือกในร้านนี้");
}

/** ช่องที่ไม่มีผลกับชนิดของคูปอง = บอกตรง ๆ (บริการจะข้ามให้เงียบ ๆ ผู้เรียกจะนึกว่าเปลี่ยนแล้ว) */
function assertFieldsOfType(type: "PERCENT" | "FIXED", v: { percent?: unknown; valueSatang?: unknown; maxDiscountSatang?: unknown }): void {
  if (type === "FIXED" && (v.percent != null || v.maxDiscountSatang != null)) throw refused("คูปองแบบลดเป็นบาทไม่มีเปอร์เซ็นต์และเพดานส่วนลด — ใช้ valueSatang");
  if (type === "PERCENT" && v.valueSatang != null) throw refused("คูปองแบบลดเป็นเปอร์เซ็นต์ไม่มีมูลค่าเป็นบาท — ใช้ percent");
}

const iso = (d: Date | null) => (d ? d.toISOString() : null);
const dto = (c: Coupon) => ({
  id: c.id,
  code: c.code,
  name: c.name,
  type: c.type,
  percent: c.percent,
  valueSatang: c.valueSatang,
  minSpendSatang: c.minSpendSatang,
  maxDiscountSatang: c.maxDiscountSatang,
  usageLimit: c.usageLimit,
  perMemberLimit: c.perMemberLimit,
  usedCount: c.usedCount,
  applicableUnitIds: c.applicableUnitIds,
  startAt: iso(c.startAt),
  endAt: iso(c.endAt),
  active: c.active,
  perMemberCode: c.perMemberCode,
  saveToWallet: c.saveToWallet,
  stackWithVoucher: c.stackWithVoucher,
  createdAt: iso(c.createdAt),
  updatedAt: iso(c.updatedAt),
});

const MAX_SATANG = 2_000_000_000;
const instant = z.iso.datetime({ offset: true }).transform((s) => new Date(s));
const percent = z.number().int().min(1).max(100).describe("PERCENT coupons only.");
const valueSatang = z.number().int().min(1).max(MAX_SATANG).describe("FIXED coupons only: amount off in satang.");
const rules = {
  minSpendSatang: z.number().int().min(0).max(MAX_SATANG).nullish().describe("Smallest bill it works on, in satang. Null = no minimum."),
  maxDiscountSatang: z.number().int().min(0).max(MAX_SATANG).nullish().describe("PERCENT coupons only: most it can take off, in satang."),
  usageLimit: z.number().int().min(1).max(MAX_SATANG).nullish().describe("Total uses across everybody. Null = unlimited."),
  perMemberLimit: z.number().int().min(1).max(MAX_SATANG).nullish().describe("Uses per member. When set, the member must be known at checkout."),
  applicableUnitIds: z.array(z.string().trim().min(1).max(40)).max(50).optional().describe("Branches it works in. Empty = every branch."),
  startAt: instant.nullish().describe("First moment it works, ISO-8601 with offset."),
  endAt: instant.nullish().describe("Last moment it works, ISO-8601 with offset."),
};

const list = defineCouponOp({
  id: "list",
  method: "GET",
  path: "/coupons",
  kind: "read",
  action: COUPON_READ,
  summary:
    "Discount codes of this coupon system, switched-on codes first, then newest first, with their limits and how often they were used. Personal codes issued to one member are left out and only counted in `hiddenPersonal`, unless the caller holds `member.promo.manage`.",
  label: "รายการคูปอง",
  input: z
    .object({
      activeOnly: z.enum(["true", "false"]).optional().describe("`true` = only codes that are switched on. Default false."),
      q: z.string().trim().max(60).optional().describe("Part of the code or the name."),
      page: z.coerce.number().int().min(1).max(10_000).optional().describe("1 based page number. Default 1."),
      take: z.coerce.number().int().min(1).max(200).optional().describe("Rows per page, 1-200. Default 50."),
    })
    .strict(),
  test: "M21.1-S5.3",
  async handler({ actor, input }) {
    const { tenantId, systemId } = await ctxOf(actor);
    const take = input.take ?? 50;
    const page = input.page ?? 1;
    const res = await coupon.listCouponsPage(tenantId, systemId, {
      activeOnly: input.activeOnly === "true",
      q: input.q,
      includePersonal: canSeePersonalCodes(actor),
      skip: (page - 1) * take,
      take,
    });
    return { items: res.rows.map(dto), total: res.total, page, take, hiddenPersonal: res.hiddenPersonal };
  },
});

const get = defineCouponOp({
  id: "get",
  method: "GET",
  path: "/coupons/{id}",
  kind: "read",
  action: COUPON_READ,
  summary: "One coupon in full. A personal code answers 404 to callers without `member.promo.manage`.",
  label: "คูปองหนึ่งใบ",
  test: "M21.1-S2.1",
  async handler({ actor, params }) {
    return dto(await visibleCoupon(actor, params.id));
  },
});

// ชั้น 3 (M3) — ส่วนลดเป็นเงิน
const create = defineCouponOp({
  id: "create",
  method: "POST",
  path: "/coupons",
  kind: "write",
  action: "coupon.coupon.create",
  summary:
    "Create a discount code. It works straight away, or from `startAt`. The code is stored in capitals, must be unique in this coupon system and may only use A-Z, digits, hyphen and underscore. Send `percent` for PERCENT and `valueSatang` for FIXED. A refused or failed answer is remembered with its Idempotency-Key for 24 hours: after fixing the cause (for example choosing a free code), send the request again with a new Idempotency-Key.",
  label: "สร้างคูปอง",
  input: z
    .object({
      code: z.string().trim().min(3).max(40),
      name: z.string().trim().min(1).max(80).optional().describe("What customers see. Default: the code."),
      type: z.enum(["PERCENT", "FIXED"]),
      percent: percent.optional(),
      valueSatang: valueSatang.optional(),
      ...rules,
    })
    .strict(),
  test: "M21.1-S3.1",
  async handler({ actor, input }) {
    const { tenantId, systemId } = await ctxOf(actor);
    assertFieldsOfType(input.type, input);
    await assertUnits(tenantId, input.applicableUnitIds);
    const res = await coupon.createCoupon({ ...input, tenantId, systemId, name: input.name ?? input.code });
    if (!res.ok) throw refused(res.reason);
    return audited({ couponId: res.couponId }, res.couponId, { current: { ...input } });
  },
});

// ชั้น 3 (M3) — ส่วนลดเป็นเงิน · คีย์สิทธิ์ = สร้างคูปอง (ทะเบียนสิทธิ์ยังไม่มีคีย์ "แก้คูปอง" แยก — REQUESTS.md)
const update = defineCouponOp({
  id: "update",
  method: "PATCH",
  path: "/coupons/{id}",
  kind: "write",
  action: "coupon.coupon.create",
  summary: "Change a coupon's amount, limits, window or name. Send only what changes; null clears a limit. The code and the discount type never change, because customers already hold them. A refused or failed answer is remembered with its Idempotency-Key for 24 hours: after fixing the cause, send the request again with a new Idempotency-Key.",
  label: "แก้ไขคูปอง",
  input: z
    .object({
      name: z.string().trim().min(1).max(80).optional(),
      percent: percent.optional(),
      valueSatang: valueSatang.optional(),
      ...rules,
      saveToWallet: z.boolean().optional().describe("Show this code in members' wallets."),
      stackWithVoucher: z.boolean().optional().describe("Allow it on the same bill as a voucher."),
    })
    .strict()
    .refine((v) => Object.values(v).some((x) => x !== undefined), { message: "ต้องส่งอย่างน้อยหนึ่งช่องที่จะแก้" }),
  test: "M21.1-S3.4",
  async handler({ actor, params, input }) {
    const before = await visibleCoupon(actor, params.id);
    assertFieldsOfType(before.type, input);
    await assertUnits(before.tenantId, input.applicableUnitIds);
    const res = await coupon.updateCoupon(before.tenantId, before.systemId, before.id, input);
    if (!res.ok) throw refused(res.reason);
    const keys = (Object.keys(input) as (keyof typeof input)[]).filter((k) => input[k] !== undefined);
    return audited({ couponId: before.id }, before.id, {
      previous: Object.fromEntries(keys.map((k) => [k, before[k]])),
      current: Object.fromEntries(keys.map((k) => [k, input[k]])),
    });
  },
});

const toggle = defineCouponOp({
  id: "toggle",
  method: "POST",
  path: "/coupons/{id}/toggle",
  kind: "write",
  action: "coupon.coupon.toggle",
  summary: "Switch a coupon on or off. Off means nobody can use the code any more until it is switched on again. Sending the state it already has changes nothing.",
  label: "เปิด/ปิดคูปอง",
  input: z.object({ active: z.boolean() }).strict(),
  test: "M21.1-S3.5",
  async handler({ actor, params, input }) {
    const c = await visibleCoupon(actor, params.id);
    const res = await coupon.setCouponActive(c.tenantId, c.systemId, c.id, input.active);
    if (!res.ok) throw notFound(res.reason);
    return audited({ couponId: c.id, active: res.active }, c.id, { previous: { active: c.active }, current: { active: res.active } });
  },
});

const validate = defineCouponOp({
  id: "validate",
  method: "POST",
  path: "/coupons/validate",
  kind: "read",
  // เดาโค้ดได้ทีละคำขอ ⇒ ถังเข้มสุดของแกน (30/นาที) ไม่ใช่ถังอ่าน (300/นาที)
  rate: "report",
  action: COUPON_READ,
  summary:
    "Can this code be used on this amount, and how much does it take off? Answers `ok: true` with `discountSatang`, or `ok: false` with `reason` and a Thai `message_th`. Writes nothing and never reserves the code.",
  label: "เช็คส่วนลด",
  input: z
    .object({
      code: z.string().trim().min(1).max(60),
      amountSatang: z.number().int().min(0).max(MAX_SATANG).describe("Bill amount before the coupon, in satang."),
      customerId: z.string().trim().max(40).nullish().describe("Needed when the coupon has a per member limit."),
      unitId: z.string().trim().max(40).nullish().describe("Branch where it would be used. Without it the branch rule is not checked."),
    })
    .strict(),
  test: "M21.1-S4.1",
  async handler({ actor, input }) {
    const { tenantId, systemId } = await ctxOf(actor);
    // โค้ดเฉพาะคน: ไม่ปิดเพิ่ม — เท่าปุ่ม "เช็คส่วนลด" (ต้องพิมพ์โค้ดเต็มถูกอยู่แล้ว คำตอบไม่เปิดโค้ดที่ผู้ถามไม่รู้)
    const res = await coupon.validate({ tenantId, systemId, code: input.code, amountSatang: input.amountSatang, memberId: input.customerId || null, unitId: input.unitId || null });
    return res.ok ? res : { ...res, message_th: coupon.couponReasonText(res.reason) };
  },
});

/** ทุก op ของ `/api/v1/coupon` */
export const COUPON_OPS: ApiOp[] = [list, get, create, update, toggle, validate];
