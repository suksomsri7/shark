// immediate.ts — สวิตช์ชั้นการเชื่อมของ "ให้ AI ทำทันที" (native B2c) · ชั้นร้านอยู่ที่ `lib/ai/secretary/immediate.ts`
//
// คนที่เชื่อมเปิดให้ตัวเองเท่านั้น (ตอนเชื่อมเขาเห็นข้อความว่าทุกอย่างเป็นแค่ข้อเสนอ) · เชื่อมใหม่ = แถวใหม่ = ปิด
// 🔴 ผู้อ่านสวิตช์สองชั้นเพื่อลงมือจริงมีรายเดียว = `lockLiveSwitches` ข้างล่าง (เรียกจาก `lib/ai/immediate.ts` · B2d)

import { prisma } from "@/lib/core/db";
import { ApiError } from "@/lib/api/respond";
import type { Prisma } from "@prisma/client";
import { evaluate, type MembershipCtx } from "@/lib/core/rbac";
import { allowedImmediateSystems } from "@/lib/core/immediate-shops";
import { connectionName, scopeAllowsPropose } from "./config";
import { grantTooOld, listConnections } from "./grants";
import { grantBeforeRejoin, lockedMember } from "./revoke";

const notFound = () => new ApiError(404, "not_found", "ไม่พบการเชื่อมต่อนี้ หรือตัดไปแล้ว", "Connection not found.");

async function liveRole(tenantId: string, userId: string): Promise<string | null> {
  const m = userId ? await prisma.membership.findUnique({ where: { userId_tenantId: { userId, tenantId } }, select: { role: true, acceptedAt: true } }) : null;
  return m?.acceptedAt ? m.role : null;
}

/** ใครตั้งสวิตช์ของการเชื่อมนี้ได้: เปิด = เจ้าของการเชื่อมเท่านั้น · ปิด = เจ้าของการเชื่อมหรือเจ้าของร้าน · ของคนอื่น = ไม่พบ (ด่านของทางเข้าแอปใช้ตัวนี้ก่อนตอบทุกครั้งด้วย) */
export async function grantForSwitch(tenantId: string, grantId: string, userId: string, on: boolean) {
  const role = await liveRole(tenantId, userId);
  const g = role ? await prisma.mcpOAuthGrant.findFirst({ where: { id: grantId, tenantId } }) : null;
  if (!g || g.revokedAt || grantTooOld(g.createdAt) || (g.userId !== userId && role !== "OWNER")) throw notFound();
  if (on && g.userId !== userId) throw new ApiError(403, "forbidden", "เปิดได้เฉพาะคนที่เชื่อมแอปนี้เอง — เจ้าของร้านปิดได้อย่างเดียว", "Only the person who connected this app can turn this on.");
  return { g, role };
}

/** เปิด/ปิดสวิตช์ของการเชื่อมหนึ่ง (สิทธิ์ = `grantForSwitch`) · audit อยู่ในธุรกรรมเดียวกัน */
export async function setGrantImmediate(tenantId: string, grantId: string, userId: string, on: boolean): Promise<{ id: string; enabled: boolean }> {
  const { g, role } = await grantForSwitch(tenantId, grantId, userId, on);
  if (on && !scopeAllowsPropose(g.scope)) throw new ApiError(409, "state_conflict", "แอปนี้เชื่อมไว้แบบอ่านอย่างเดียว — ต้องเชื่อมใหม่โดยไม่เลือกอ่านอย่างเดียวก่อน", "This connection is read only.");
  await prisma.$transaction(async (tx) => {
    if ((await lockedMember(tx, tenantId, userId)) !== role) throw new ApiError(409, "state_conflict", "สิทธิ์ของคุณเพิ่งเปลี่ยน — เปิดดูใหม่แล้วลองอีกครั้ง", "Your role changed at the same time. Read it again."); // B2-R2 (F5)
    const { count } = await tx.mcpOAuthGrant.updateMany({
      where: { id: g.id, tenantId, revokedAt: null, immediateAt: on ? null : { not: null } },
      data: { immediateAt: on ? new Date() : null },
    });
    if (count === 0) return; // เป็นค่านั้นอยู่แล้ว
    await tx.auditLog.create({
      data: { tenantId, actorType: "USER", actorId: userId, action: "ai.immediate.connection.set", targetType: "McpOAuthGrant", targetId: g.id, before: { enabled: !on }, after: { enabled: on, client: g.clientName, ofUser: g.userId } },
    });
  });
  return { id: g.id, enabled: on };
}

export type LiveSwitches = { membership: MembershipCtx; redirectHost: string };

/**
 * สวิตช์ทำทันทีของการเชื่อมนี้มีผล **ตอนนี้** ไหม (B2d) — อ่านสดและล็อกทุกแถวที่ตัดสินจนจบธุรกรรม: คนอื่นปิดสวิตช์ ลดบทบาท ถอดคน ตัดการเชื่อม
 * หรือระงับร้านสวนกัน = รอผลของธุรกรรมนี้ หรือธุรกรรมนี้เห็นค่าใหม่ของเขา · ข้อใดไม่ครบ = null
 *   ชั้นการเชื่อม: ยังไม่ถูกตัด ไม่เกินอายุ เปิดสวิตช์ มีสิทธิ์เสนอ เกิดหลังรับเข้าร้านครั้งล่าสุด · คนที่เชื่อม: ยังเป็นสมาชิกและใช้ผู้ช่วยได้ ·
 *   ชั้นร้าน: แพลตฟอร์มอนุญาตร้านนี้ (ส่ง `systemId` = ใบของระบบที่จะลงมือ) ระบบนี้เปิด และคนที่เปิดยังเป็นเจ้าของร้าน · ร้าน: ใช้งานปกติ
 * ลำดับล็อก: สมาชิก (เรียง id) → การเชื่อม → สวิตช์ร้าน = ลำดับเดียวกับ `clearImmediateInTx` ของทางเปลี่ยนบทบาท/ถอนสิทธิ์ (กันล็อกค้างกันเอง) · แถวร้านไม่ล็อก (คนบันทึกตั้งค่าร้านอยู่ไม่ทำให้รอ) อ่านสถานะหลังได้ล็อกอื่นครบ · แถวการเชื่อมล็อกแบบเขียน ⇒ คำขอของการเชื่อมเดียวกันจองทีละใบ
 */
export async function lockLiveSwitches(tx: Prisma.TransactionClient, w: { tenantId: string; grantId: string; userId: string; module: string; systemId?: string }): Promise<LiveSwitches | null> {
  const setter = (await tx.aiSystemAccess.findUnique({ where: { tenantId_module: { tenantId: w.tenantId, module: w.module } }, select: { setById: true } }))?.setById;
  if (!setter) return null;
  const members = await tx.$queryRaw<{ userId: string; role: MembershipCtx["role"]; unitAccess: unknown; permissions: unknown; acceptedAt: Date | null }[]>`
    SELECT "userId", "role"::text AS "role", "unitAccess", "permissions", "acceptedAt" FROM "Membership"
     WHERE "tenantId" = ${w.tenantId} AND "userId" IN (${w.userId}, ${setter})
     ORDER BY "id" FOR SHARE`;
  const me = members.find((m) => m.userId === w.userId);
  const owner = members.find((m) => m.userId === setter);
  if (!me?.acceptedAt || !owner?.acceptedAt || owner.role !== "OWNER") return null;
  const [g] = await tx.$queryRaw<{ createdAt: Date; scope: string; redirectHost: string }[]>`
    SELECT "createdAt", "scope", "redirectHost" FROM "McpOAuthGrant"
     WHERE "id" = ${w.grantId} AND "tenantId" = ${w.tenantId} AND "userId" = ${w.userId} AND "revokedAt" IS NULL AND "immediateAt" IS NOT NULL
     FOR UPDATE`;
  if (!g || grantTooOld(g.createdAt) || grantBeforeRejoin(g.createdAt, me.acceptedAt) || !scopeAllowsPropose(g.scope)) return null;
  const [s] = await tx.$queryRaw<{ ok: number }[]>`
    SELECT 1 AS ok FROM "AiSystemAccess" WHERE "tenantId" = ${w.tenantId} AND "module" = ${w.module} AND "level" = 'AUTO' AND "setById" = ${setter} FOR SHARE`;
  if (!s) return null;
  const allowed = await allowedImmediateSystems(tx, w.tenantId, w.module);
  if (allowed.length === 0 || (w.systemId && !allowed.includes(w.systemId))) return null;
  if ((await tx.tenant.findUnique({ where: { id: w.tenantId }, select: { status: true } }))?.status !== "ACTIVE") return null;
  const membership: MembershipCtx = {
    role: me.role,
    unitAccess: Array.isArray(me.unitAccess) ? me.unitAccess.map(String) : [],
    permissions: me.permissions && typeof me.permissions === "object" && !Array.isArray(me.permissions) ? (me.permissions as Record<string, unknown>) : {},
  } as MembershipCtx;
  return evaluate(membership, { module: "ai", action: "ai.chat.send" }) ? { membership, redirectHost: g.redirectHost } : null;
}

/** การเชื่อมที่คนนี้เห็น (กติกาเดียวกับหน้าเว็บ) + สวิตช์ + คนนี้เปิด/ปิดได้ไหม */
export async function connectionsWithSwitch(tenantId: string, userId: string) {
  const role = await liveRole(tenantId, userId);
  if (!role) return [];
  const rows = await listConnections(tenantId, { userId, role });
  const grants = await prisma.mcpOAuthGrant.findMany({ where: { tenantId, id: { in: rows.map((r) => r.id) } }, select: { id: true, userId: true, clientId: true, redirectHost: true, immediateAt: true } });
  const people = new Map((await prisma.user.findMany({ where: { id: { in: [...new Set(grants.map((g) => g.userId))] } }, select: { id: true, name: true } })).map((u) => [u.id, u.name?.trim() || "คนในร้าน"])); // ไม่ส่งอีเมล (B2-R2 F8)
  return rows.flatMap(({ clientName, ...r }) => {
    const g = grants.find((x) => x.id === r.id);
    if (!g) return []; // เพิ่งถูกลบ
    // 🔴 แอปที่ไม่รู้จัก: `appName` เป็นคำที่แอปอ้างเอง — จอต้องแสดง `redirectHost` และป้าย `known` คู่กันเสมอ (B2-R3 M5)
    const { name, known, vendor } = connectionName({ ...g, clientName });
    return [{
      ...r,
      userLabel: people.get(g.userId) ?? "คนในร้าน",
      createdAt: r.createdAt.toISOString(),
      lastUsedAt: r.lastUsedAt?.toISOString() ?? null,
      appName: name,
      known,
      vendor,
      immediate: !!g.immediateAt,
      canTurnOn: r.mine && !r.readOnly,
      canTurnOff: r.mine || role === "OWNER",
    }];
  });
}
