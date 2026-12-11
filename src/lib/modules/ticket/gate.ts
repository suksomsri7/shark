// ─────────────────────────────────────────────────────────────
// ticket/gate.ts — ด่านผู้กระทำของคำสั่ง/ตัวอ่านฝั่งร้านของตั๋ว (K1.2 a2 · ใบ K1.2-current §8.1.1)
// แบบ trips/pickup.ts tripsUnitGate (เขียนในโมดูลตั๋ว · ห้าม import trips — CC :106)
//
// 🔴 สมาชิกภาพที่ยอมรับแล้ว (acceptedAt ไม่ว่าง) → หน่วย ACTIVE ของร้าน · type TICKET · canAccessUnit — ไม่ผ่านข้อใด ⇒ {ok:false, code:"NOT_FOUND"}
//    (ข้ามร้าน/หน่วยไม่ใช่ตั๋ว/ไม่มีสิทธิ์เข้าหน่วย = ข้อความเดียวกับ id ที่ไม่มีจริง)
// 🔴 ไม่ตัดสินสิทธิ์รายคำสั่ง — ผู้เรียกใช้ can(action) (rbac.evaluate module "ticket") · สัญญาผลตายตัว (a2v ใช้)
// 🔴 React.cache ต่อคำขอ (นอกคำขอ React = เรียกจริงทุกครั้ง)
// ─────────────────────────────────────────────────────────────
import { cache } from "react";
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import { canAccessUnit, evaluate, type MembershipCtx } from "@/lib/core/rbac";

/** ctx ของคำสั่ง/ตัวอ่านฝั่งร้าน (ผู้กระทำ = ผู้ใช้ที่ล็อกอิน) */
export type TicketScreenCtx = { tenantId: string; actorUserId: string };
export type TicketUnitGate = {
  tenantId: string;
  unitId: string;
  actorUserId: string;
  member: MembershipCtx;
  can(action: string): boolean;
  canAny(actions: readonly string[]): boolean;
};
export type TicketGateFail = { ok: false; code: "NOT_FOUND" };

const ID = z.string().trim().min(1).max(128);
const CTX = z.object({ tenantId: ID, actorUserId: ID });
const UNIT_REF = z.object({ unitId: ID });
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const NOT_FOUND: TicketGateFail = { ok: false, code: "NOT_FOUND" };

/** ด่าน: ผ่าน ⇒ TicketUnitGate · ไม่ผ่าน ⇒ {ok:false, code:"NOT_FOUND"} */
export async function ticketUnitGate(ctx: unknown, input: unknown): Promise<TicketUnitGate | TicketGateFail> {
  const c = CTX.safeParse(ctx);
  const u = UNIT_REF.safeParse(input);
  if (!c.success || !u.success) return NOT_FOUND;
  return gateOnce(c.data.tenantId, c.data.actorUserId, u.data.unitId);
}

export const isGateFail = (g: TicketUnitGate | TicketGateFail): g is TicketGateFail => "ok" in g && g.ok === false;

const gateOnce = cache(async (tenantId: string, actorUserId: string, unitId: string): Promise<TicketUnitGate | TicketGateFail> => {
  const tdb = tenantDb({ tenantId });
  const mem = await tdb.membership.findFirst({ where: { tenantId, userId: actorUserId, acceptedAt: { not: null } }, select: { role: true, unitAccess: true, permissions: true } });
  if (!mem) return NOT_FOUND;
  const member: MembershipCtx = {
    role: mem.role,
    unitAccess: Array.isArray(mem.unitAccess) ? mem.unitAccess.filter((x): x is string => typeof x === "string") : [],
    permissions: isRec(mem.permissions) ? mem.permissions : {},
  };
  const unit = await tdb.businessUnit.findFirst({ where: { id: unitId, tenantId, status: "ACTIVE" }, select: { id: true, type: true } });
  if (!unit || unit.type !== "TICKET" || !canAccessUnit(member, unit.id)) return NOT_FOUND;
  const can = (action: string) => evaluate(member, { module: "ticket", action, unitId: unit.id });
  return { tenantId, unitId: unit.id, actorUserId, member, can, canAny: (actions) => actions.some(can) };
});
