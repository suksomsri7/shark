// actor.ts — ใครทำอะไรกับระบบคูปองได้ ทาง API (native M2b)
//
// เขียน = คีย์สิทธิ์เดียวกับปุ่มเว็บ (`coupon/actions.ts`): `coupon.coupon.create` · `coupon.coupon.toggle`
// อ่าน/เช็คส่วนลด: หน้าเว็บเปิดให้ทุกคนในร้าน (ไม่มีคีย์อ่านของคูปองในทะเบียนสิทธิ์) ⇒ คน = ทุกคนในร้าน ·
//   คีย์ API = ต้องถือ `coupon.*` ตัวใดตัวหนึ่ง หรือ `member.promo.read` ("ดู voucher/คูปอง/โปรโมชัน") — คีย์ของโมดูลอื่นอ่านไม่ได้
// โค้ดเฉพาะคน = ต้องมี `member.promo.manage` (กติกาเดียวกับเครื่องมือ coupon_list และ `coupons.*` ของระบบสมาชิก)

import type { Role } from "@prisma/client";
import { membershipFromScopes, type ApiActor } from "@/lib/api/actor";
import { evaluate, type MembershipCtx } from "@/lib/core/rbac";

export const COUPON_READ = "member.promo.read";
const PERSONAL_CODES = "member.promo.manage";
export const COUPON_DENY_TH = "ไม่มีสิทธิ์ทำรายการนี้ในระบบคูปอง";

/** คีย์ถือสิทธิ์นี้ไหม — คีย์ = STAFF ที่มีเฉพาะสิทธิ์ที่ติ๊ก (รวม `<module>.*`) */
export function couponScopesCan(scopes: readonly string[], action: string): boolean {
  const m = membershipFromScopes([...scopes]);
  if (evaluate(m, { module: action.split(".")[0]!, action })) return true;
  return action === COUPON_READ && scopes.some((s) => s.startsWith("coupon.") || s === PERSONAL_CODES);
}

/** `ApiModuleConfig.makeActor` */
export function couponKeyActor(input: { tenantId: string; systemId: string; keyId: string; keyName: string; scopes: string[]; createdById?: string | null }): ApiActor {
  return {
    kind: "apikey",
    module: "coupon",
    tenantId: input.tenantId,
    systemId: input.systemId,
    keyId: input.keyId,
    keyName: input.keyName,
    userId: input.createdById ?? null,
    createdById: input.createdById ?? null,
    scopes: input.scopes,
    membership: membershipFromScopes(input.scopes),
    can: (action) => couponScopesCan(input.scopes, action),
    denyMessageTh: COUPON_DENY_TH,
  };
}

/** คนในร้าน (จอแอป · คนกดยืนยันข้อเสนอ) — `membership` ต้องเป็นของร้าน `tenantId` */
export function couponPersonActor(input: {
  tenantId: string;
  systemId: string;
  userId: string;
  keyName: string;
  membership: { role: Role; unitAccess: unknown; permissions: unknown };
}): ApiActor {
  const membership: MembershipCtx = {
    role: input.membership.role,
    unitAccess: Array.isArray(input.membership.unitAccess) ? (input.membership.unitAccess as string[]) : [],
    permissions: (input.membership.permissions ?? {}) as Record<string, unknown>,
  };
  return {
    kind: "user",
    module: "coupon",
    tenantId: input.tenantId,
    systemId: input.systemId,
    userId: input.userId,
    keyName: input.keyName,
    scopes: [],
    membership,
    can: (action) => action === COUPON_READ || evaluate(membership, { module: action.split(".")[0]!, action }),
    denyMessageTh: COUPON_DENY_TH,
  };
}

export const canSeePersonalCodes = (actor: ApiActor): boolean => actor.can(PERSONAL_CODES);
