// tools-coupon.ts — เครื่องมืออ่านของระบบคูปอง (MCP batch A · 16 ธ.ค.) · สกิล `coupons` (คู่กับ coupon_create ที่ยังอยู่ในสกิล members)
//
// ประตูเว็บที่เลียนแบบ: `/app/sys/[id]/coupon/list` (CouponContent — รายการ + ทดลองเช็คส่วนลด) = `requireTenant` อย่างเดียว ไม่มีคีย์อ่าน ·
//   ปุ่ม "ทดลองเช็ค" = `testValidateAction` (requireTenant · เรียก `validate` ซึ่งอ่านอย่างเดียว ไม่จอง/ไม่ล็อกโค้ด)
//   ⇒ tool-access.ts แถว OPEN · ทุก query ผูก tenantId + systemId ของระบบ COUPON ของร้านนี้
//   (หมายเหตุ: REST ของสมาชิก `coupons.list` ใช้คีย์ member.promo.manage — คนละประตูกับหน้าเว็บ ดูรายงานใบงาน)
//   โค้ดเฉพาะคน (perMemberCode) = สิทธิ์ของลูกค้ารายคน ⇒ ไม่แสดงในรายการเว้นแต่ขอ (includePersonal) และมีสิทธิ์ — หน้าเว็บก็ปิดโค้ดไว้ (coupon/ui.tsx)
//   🔴 แม้มีสิทธิ์ AI ก็ได้โค้ดเฉพาะคนแบบปิดบัง (ใครถือก็ใช้แทนส่วนลดได้) — ทำงานต่อด้วย couponId · คนดูโค้ดเต็มในแอป/เว็บเหมือนเดิม

import { prisma } from "@/lib/core/db";
import { aiActorMembership, aiActorUserId } from "./actor";
import { maskPersonalCode } from "./proposals-batch-b";
import { membershipCan } from "./tool-access";
import type { AiTool, ToolCtx } from "./tools";
import { baht, bkkDateTime, clampInt, json, readTool, str } from "./tools-read-kit";

const svc = () => import("@/lib/modules/coupon/service");
const SYSTEM_ARG = { type: "string", description: "Coupon system id, only when the shop has more than one. Absent = all." } as const;

// MCP batch A fix ▸ โค้ดเฉพาะคน (perMemberCode) = สิทธิ์ของลูกค้ารายคน ⇒ แสดงเฉพาะผู้ที่จัดการโปรโมชันของระบบสมาชิกได้ —
//   คีย์เดียวกับ REST `coupons.*` ของระบบสมาชิก (`member.promo.manage`) ตัดสินด้วยตัวเดียวกับประตูนั้น:
//   คน/งานภายใน = `membershipCan` (module member ⇒ `hasMemberPerm`) · คีย์ API = `memberScopesCan(scopes)` (ตัวตัดสินของคีย์ใน REST สมาชิก —
//   คีย์กลาง scope ว่าง ⇒ ไม่ผ่าน · ต้องมี scope member.promo.manage / member.* หรือ scope ผู้ดูแลของสมาชิก) ◂
export const PERSONAL_CODE_KEY = "member.promo.manage";
export async function canSeePersonalCodes(ctx: ToolCtx): Promise<boolean> {
  if (ctx.actor.kind === "apiKey") {
    const { memberScopesCan } = await import("@/lib/modules/member/api/actor");
    return memberScopesCan(ctx.actor.scopes, PERSONAL_CODE_KEY);
  }
  const m = aiActorMembership(ctx.actor);
  return !!m && membershipCan(m, { module: "member", action: PERSONAL_CODE_KEY }, aiActorUserId(ctx.actor) ?? "");
}
export const PERSONAL_HIDDEN = `โค้ดนี้เป็นโค้ดเฉพาะคน (ออกให้สมาชิกรายคน) — ดูได้เฉพาะผู้มีสิทธิ์จัดการโปรโมชันของระบบสมาชิก (${PERSONAL_CODE_KEY})`;

export async function couponSystems(ctx: ToolCtx, systemId: string) {
  return prisma.appSystem.findMany({ where: { tenantId: ctx.tenantId, type: "COUPON", ...(systemId ? { id: systemId } : {}) }, orderBy: { createdAt: "asc" }, select: { id: true, name: true }, take: 10 });
}

/** คำค้นตรงกับคูปองไหม (q ตัวพิมพ์เล็กแล้ว) — โค้ดเฉพาะคนต้องส่งมาเต็มโค้ด (ค้นบางส่วน = ไล่เดาตัวที่ปิดบังทีละตัวได้) */
export function couponMatches(c: { code: string; name: string; perMemberCode: boolean }, q: string): boolean {
  const code = c.code.toLowerCase();
  return !q || (c.perMemberCode ? code === q : code.includes(q)) || c.name.toLowerCase().includes(q);
}

type CouponRow = Awaited<ReturnType<Awaited<ReturnType<typeof svc>>["listCoupons"]>>[number];
export function couponOut(c: CouponRow, now: Date) {
  const state = !c.active ? "ปิดใช้" : c.endAt && c.endAt < now ? "หมดอายุ" : c.startAt && c.startAt > now ? "ยังไม่เริ่ม" : c.usageLimit != null && c.usedCount >= c.usageLimit ? "ใช้ครบแล้ว" : "ใช้ได้";
  return {
    couponId: c.id,
    โค้ด: maskPersonalCode(c.code, c.perMemberCode),
    ชื่อ: c.name,
    ส่วนลด: c.type === "PERCENT" ? `${c.percent ?? 0}%${c.maxDiscountSatang != null ? ` สูงสุด ${baht(c.maxDiscountSatang)} บาท` : ""}` : `${baht(c.valueSatang ?? 0)} บาท`,
    สถานะ: state,
    ใช้แล้ว: c.usedCount,
    ...(c.usageLimit != null ? { จำกัด: c.usageLimit } : {}),
    ...(c.perMemberLimit != null ? { ต่อคน: c.perMemberLimit } : {}),
    ...(c.minSpendSatang != null ? { ขั้นต่ำบาท: baht(c.minSpendSatang) } : {}),
    ...(c.startAt ? { เริ่ม: bkkDateTime(c.startAt) } : {}),
    ...(c.endAt ? { หมดเขต: bkkDateTime(c.endAt) } : {}),
    ...(c.perMemberCode ? { โค้ดเฉพาะคน: true } : {}),
  };
}

const list = readTool(
  {
    name: "coupon_list",
    description: "Discount coupons (รายการคูปอง): code, name, discount, status (usable / off / expired / not started / used up), uses and limits, validity window. Personal one-person codes are left out unless includePersonal and you may manage member promotions (otherwise only their count is given); their code comes partly hidden, use couponId. Default 30, max 50.",
    parameters: {
      type: "object",
      properties: {
        activeOnly: { type: "boolean", description: "Only switched-on coupons." },
        q: { type: "string", description: "Part of the code or name. A personal code matches only when complete." },
        includePersonal: { type: "boolean", description: "Also list one-person codes issued to members." },
        systemId: SYSTEM_ARG,
        limit: { type: "integer", minimum: 1, maximum: 50 },
      },
      additionalProperties: false,
    },
  },
  async (ctx, a) => {
    const systems = await couponSystems(ctx, str(a.systemId, 60));
    if (systems.length === 0) return json({ error: "ร้านนี้ยังไม่ได้เปิดระบบคูปอง" });
    const { listCoupons } = await svc();
    const q = str(a.q, 60).toLowerCase();
    const limit = clampInt(a.limit, 30, 50);
    const now = new Date();
    let rows: CouponRow[] = [];
    let personal = 0;
    const showPersonal = a.includePersonal === true && (await canSeePersonalCodes(ctx));
    for (const s of systems) {
      for (const c of await listCoupons(ctx.tenantId, s.id, a.activeOnly === true)) {
        // MCP batch B fix (M1) ▸ ตัดโค้ดเฉพาะคนออก **ก่อน** กรองด้วย q และนับจำนวนที่ซ่อนแบบไม่ผ่าน q —
        //   ไม่งั้นคนที่ไม่มี member.promo.manage เดาโค้ดทีละตัวอักษรจากตัวนับได้ (q ไม่มีผลต่อตัวนับเลย) ◂
        if (c.perMemberCode && !showPersonal) {
          personal += 1;
          continue;
        }
        if (!couponMatches(c, q)) continue;
        rows.push(c);
      }
    }
    const total = rows.length;
    rows = rows.slice(0, limit);
    if (total === 0) return json({ คูปอง: [], ข้อความ: "ไม่พบคูปองตามเงื่อนไขนี้", ...(personal ? { โค้ดเฉพาะคนที่ซ่อนไว้: personal, ...(a.includePersonal === true ? { หมายเหตุ: PERSONAL_HIDDEN } : {}) } : {}) });
    return json({ คูปอง: rows.map((c) => couponOut(c, now)), ...(total > limit ? { truncated: true, ทั้งหมด: total } : {}), ...(personal ? { โค้ดเฉพาะคนที่ซ่อนไว้: personal, ...(a.includePersonal === true ? { หมายเหตุ: PERSONAL_HIDDEN } : {}) } : {}) });
  },
);

const get = readTool(
  {
    name: "coupon_get",
    description: "One coupon in full by code or id (รายละเอียดคูปอง): discount rule, minimum spend, cap, limits, uses, validity window, branches it is limited to, wallet/stacking flags. A personal one-person code comes partly hidden.",
    parameters: { type: "object", properties: { code: { type: "string" }, couponId: { type: "string" } }, additionalProperties: false },
  },
  async (ctx, a) => {
    const code = str(a.code, 60).toUpperCase();
    const id = str(a.couponId, 60);
    if (!code && !id) return json({ error: "ต้องระบุ code หรือ couponId" });
    const systems = await couponSystems(ctx, "");
    if (systems.length === 0) return json({ error: "ร้านนี้ยังไม่ได้เปิดระบบคูปอง" });
    const c = await prisma.coupon.findFirst({ where: { tenantId: ctx.tenantId, systemId: { in: systems.map((s) => s.id) }, ...(id ? { id } : { code }) } });
    if (!c) return json({ error: "ไม่พบคูปองนี้" });
    if (c.perMemberCode && !(await canSeePersonalCodes(ctx))) return json({ error: PERSONAL_HIDDEN });
    const units = c.applicableUnitIds.length
      ? await prisma.businessUnit.findMany({ where: { tenantId: ctx.tenantId, id: { in: c.applicableUnitIds } }, select: { name: true } })
      : [];
    return json({
      ...couponOut(c, new Date()),
      ...(c.maxDiscountSatang != null ? { ลดสูงสุดบาท: baht(c.maxDiscountSatang) } : {}),
      ใช้ได้ที่: units.length ? units.map((u) => u.name) : "ทุกสาขา",
      แสดงในกระเป๋าสิทธิ์: c.saveToWallet,
      ใช้ร่วมกับบัตรกำนัลได้: c.stackWithVoucher,
      สร้างเมื่อ: bkkDateTime(c.createdAt),
    });
  },
);

const validate = readTool(
  {
    name: "coupon_validate",
    description: "Check whether a coupon code can be used on a bill amount and how much it takes off (ตรวจคูปอง). Read only: it never reserves or uses the code. Give memberId when the coupon has a per-member limit.",
    parameters: {
      type: "object",
      properties: {
        code: { type: "string" },
        amountBaht: { type: "number", minimum: 0, description: "Bill amount in baht before the coupon." },
        memberId: { type: "string", description: "Member (customer) id, for per-member limits." },
        unitId: { type: "string", description: "Branch where it would be used (branch-limited coupons)." },
      },
      required: ["code", "amountBaht"],
      additionalProperties: false,
    },
  },
  // โค้ดเฉพาะคน: ไม่ตัดเพิ่ม — เท่าปุ่ม "ทดลองเช็ค" (testValidateAction: requireTenant อย่างเดียว · คืน ใช้ได้/ส่วนลด/ชื่อ/โค้ด หรือเหตุผล
  //   ให้ทุกคนในร้านที่พิมพ์โค้ดเต็มมา) · ต้องรู้โค้ดเต็มก่อน ไม่มีการค้นบางส่วน ⇒ ไม่เปิดโค้ดที่ผู้ถามไม่รู้อยู่แล้ว
  async (ctx, a) => {
    const code = str(a.code, 60);
    const amount = Number(a.amountBaht);
    if (!code) return json({ error: "ต้องระบุโค้ดคูปอง" });
    if (!Number.isFinite(amount) || amount < 0) return json({ error: "ยอดเงินต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป" });
    const systems = await couponSystems(ctx, "");
    if (systems.length === 0) return json({ error: "ร้านนี้ยังไม่ได้เปิดระบบคูปอง" });
    const { validate: check, couponReasonText } = await svc();
    let last: Awaited<ReturnType<typeof check>> | null = null;
    for (const s of systems) {
      last = await check({ code, tenantId: ctx.tenantId, systemId: s.id, amountSatang: Math.round(amount * 100), memberId: str(a.memberId, 60) || null, unitId: str(a.unitId, 60) || null });
      if (last.ok || last.reason !== "NOT_FOUND") break;
    }
    if (!last) return json({ error: "ตรวจคูปองไม่สำเร็จ" });
    return json(last.ok ? { ใช้ได้: true, โค้ด: last.code, ชื่อ: last.name, ส่วนลดบาท: baht(last.discountSatang), ยอดหลังลดบาท: baht(Math.round(amount * 100) - last.discountSatang) } : { ใช้ได้: false, เหตุผล: couponReasonText(last.reason) });
  },
);

/** เครื่องมืออ่านของระบบคูปอง 3 ตัว — ลงทะเบียนใน tools.ts ด้วย `...couponReadTools()` */
export function couponReadTools(): AiTool[] {
  return [list, get, validate];
}
