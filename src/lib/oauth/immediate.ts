// immediate.ts — สวิตช์ชั้นการเชื่อมของ "ให้ AI ทำทันที" (native B2c) · ชั้นร้านอยู่ที่ `lib/ai/secretary/immediate.ts`
//
// คนที่เชื่อมเปิดให้ตัวเองเท่านั้น (ตอนเชื่อมเขาเห็นข้อความว่าทุกอย่างเป็นแค่ข้อเสนอ) · เชื่อมใหม่ = แถวใหม่ = ปิด
// 🔴 ผู้อ่านสวิตช์สองชั้นเพื่อลงมือจริงมีรายเดียว = `lockLiveSwitches` ข้างล่าง (เรียกจาก `lib/ai/immediate.ts` · B2d)

import { prisma } from "@/lib/core/db";
import { ApiError, nothingWritten } from "@/lib/api/respond";
import type { Prisma } from "@prisma/client";
import { evaluate, type MembershipCtx } from "@/lib/core/rbac";
import { allowedImmediateSystems } from "@/lib/core/immediate-shops";
import { connectionName, scopeAllowsPropose } from "./config";
import { grantTooOld, listConnections, revokeConnection } from "./grants";
import { grantBeforeRejoin, lockedMember } from "./revoke";

// B2-R6 (B-2): โยนก่อนเขียน หรือในธุรกรรมที่ถอยกลับ ⇒ ไม่เก็บเป็นคำตอบซ้ำ
const conflict = (th: string, en: string) => nothingWritten(new ApiError(409, "state_conflict", th, en));
const notFound = () => new ApiError(404, "not_found", "ไม่พบการเชื่อมต่อนี้ หรือตัดไปแล้ว", "Connection not found.");

async function liveRole(tenantId: string, userId: string): Promise<string | null> {
  const m = userId ? await prisma.membership.findUnique({ where: { userId_tenantId: { userId, tenantId } }, select: { role: true, acceptedAt: true } }) : null;
  return m?.acceptedAt ? m.role : null;
}

/** เวลารับเข้าร้านครั้งปัจจุบันของแต่ละคน (ไม่ใช่สมาชิกแล้ว = ไม่มีในผล) */
async function joinedAt(tenantId: string, userIds: string[]): Promise<Map<string, Date>> {
  const rows = await prisma.membership.findMany({ where: { tenantId, userId: { in: userIds }, acceptedAt: { not: null } }, select: { userId: true, acceptedAt: true } });
  return new Map(rows.map((r) => [r.userId, r.acceptedAt!]));
}

/** การเชื่อมของตัวเอง หรือของใครก็ได้ในร้านเมื่อเป็นเจ้าของร้าน (รวมที่ตัดไปแล้ว/หมดอายุ) · นอกนั้น = ไม่พบ — ด่านของการตัด: คำตอบซ้ำหลังตัดสำเร็จต้องไม่ถูกกัน */
export async function assertOwnsConnection(tenantId: string, grantId: string, userId: string): Promise<{ userId: string; role: string }> {
  const role = await liveRole(tenantId, userId);
  const g = role ? await prisma.mcpOAuthGrant.findFirst({ where: { id: grantId, tenantId }, select: { userId: true } }) : null;
  if (!role || !g || (g.userId !== userId && role !== "OWNER")) throw notFound();
  return { userId, role };
}

/** ตัดการเชื่อมจากแอป (B2-R6) — ตัวตัดเดิมของหน้าเว็บ · ตัดไปแล้ว = ไม่พบ */
export async function cutConnection(tenantId: string, grantId: string, userId: string): Promise<{ id: string; revoked: true }> {
  const by = await assertOwnsConnection(tenantId, grantId, userId);
  if (!(await revokeConnection(tenantId, grantId, by)).ok) throw notFound();
  return { id: grantId, revoked: true };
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
  if (on && !scopeAllowsPropose(g.scope)) throw conflict("แอปนี้เชื่อมไว้แบบอ่านอย่างเดียว — ต้องเชื่อมใหม่โดยไม่เลือกอ่านอย่างเดียวก่อน", "This connection is read only.");
  const joined = on ? (await joinedAt(tenantId, [userId])).get(userId) : undefined;
  if (on && (!joined || grantBeforeRejoin(g.createdAt, joined))) throw conflict("การเชื่อมนี้เกิดก่อนคุณกลับเข้าร้าน จึงใช้ไม่ได้แล้ว — เชื่อมใหม่จากแอป AI", "This connection is older than your current membership. Connect again.");
  // เปิดทับของที่เปิดอยู่ = ยินยอมใหม่ เมื่อมีคำสั่งที่เพิ่มหลังเปิดครั้งก่อน (B2-R6 B-3)
  const { allImmediateCommands } = await import("@/lib/ai/secretary/immediate");
  const commands = on ? await allImmediateCommands() : [];
  const newest = new Date(Math.max(0, ...commands.map((c) => c.since)));
  await prisma.$transaction(async (tx) => {
    if ((await lockedMember(tx, tenantId, userId)) !== role) throw conflict("สิทธิ์ของคุณเพิ่งเปลี่ยน — เปิดดูใหม่แล้วลองอีกครั้ง", "Your role changed at the same time. Read it again."); // B2-R2 (F5)
    const { count } = await tx.mcpOAuthGrant.updateMany({
      where: { id: g.id, tenantId, revokedAt: null, ...(on ? { OR: [{ immediateAt: null }, { immediateAt: { lte: newest } }] } : { immediateAt: { not: null } }) },
      data: { immediateAt: on ? new Date() : null },
    });
    if (count === 0) return; // เป็นค่านั้นอยู่แล้ว
    await tx.auditLog.create({
      data: { tenantId, actorType: "USER", actorId: userId, action: "ai.immediate.connection.set", targetType: "McpOAuthGrant", targetId: g.id, before: { enabled: !on }, after: { enabled: on, client: g.clientName, ofUser: g.userId, ...(on ? { commands: commands.map((c) => c.id) } : {}) } },
    });
  });
  return { id: g.id, enabled: on };
}

export type LiveSwitches = { membership: MembershipCtx; redirectHost: string; /** เวลายินยอมที่เก่ากว่าของสองชั้น — คำสั่งที่เริ่มหลังเวลานี้ยังไม่ได้รับความยินยอม (B2-R6 B-3) */ consentAt: Date };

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
  const [g] = await tx.$queryRaw<{ createdAt: Date; scope: string; redirectHost: string; immediateAt: Date }[]>`
    SELECT "createdAt", "scope", "redirectHost", "immediateAt" FROM "McpOAuthGrant"
     WHERE "id" = ${w.grantId} AND "tenantId" = ${w.tenantId} AND "userId" = ${w.userId} AND "revokedAt" IS NULL AND "immediateAt" IS NOT NULL
     FOR UPDATE`;
  if (!g || grantTooOld(g.createdAt) || grantBeforeRejoin(g.createdAt, me.acceptedAt) || !scopeAllowsPropose(g.scope)) return null;
  const [s] = await tx.$queryRaw<{ updatedAt: Date }[]>`
    SELECT "updatedAt" FROM "AiSystemAccess" WHERE "tenantId" = ${w.tenantId} AND "module" = ${w.module} AND "level" = 'AUTO' AND "setById" = ${setter} FOR SHARE`;
  if (!s) return null;
  const allowed = await allowedImmediateSystems(tx, w.tenantId, w.module);
  if (allowed.length === 0 || (w.systemId && !allowed.includes(w.systemId))) return null;
  if ((await tx.tenant.findUnique({ where: { id: w.tenantId }, select: { status: true } }))?.status !== "ACTIVE") return null;
  const membership: MembershipCtx = {
    role: me.role,
    unitAccess: Array.isArray(me.unitAccess) ? me.unitAccess.map(String) : [],
    permissions: me.permissions && typeof me.permissions === "object" && !Array.isArray(me.permissions) ? (me.permissions as Record<string, unknown>) : {},
  } as MembershipCtx;
  return evaluate(membership, { module: "ai", action: "ai.chat.send" }) ? { membership, redirectHost: g.redirectHost, consentAt: g.immediateAt < s.updatedAt ? g.immediateAt : s.updatedAt } : null;
}

const PAGE = 30;
/**
 * การเชื่อมที่คนนี้เห็น (กติกาเดียวกับหน้าเว็บ) + สวิตช์ + คนนี้เปิด/ปิดได้ไหม · ที่เปิดทำทันทีมาก่อน แล้วใหม่→เก่า · แบ่งหน้า (B2-R6 B-6)
 *   เรียงจากรายการรหัสทั้งหมดก่อนแล้วค่อยตัดหน้า: `immediateAt` ว่างได้ ใช้ cursor ของฐานตรง ๆ ไม่ได้
 */
export async function connectionsWithSwitch(tenantId: string, userId: string, opts: { take?: number; cursor?: string } = {}) {
  const role = await liveRole(tenantId, userId);
  if (!role) return { items: [], nextCursor: null };
  const order = await prisma.mcpOAuthGrant.findMany({
    where: { tenantId, revokedAt: null, ...(role === "OWNER" ? {} : { userId }) },
    orderBy: [{ immediateAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }, { id: "desc" }],
    select: { id: true },
  });
  const from = opts.cursor ? order.findIndex((g) => g.id === opts.cursor) + 1 : 0;
  if (opts.cursor && from === 0) return { items: [], nextCursor: null };
  const take = Math.min(Math.max(opts.take ?? PAGE, 1), 100);
  const ids = order.slice(from, from + take).map((g) => g.id);
  const { allImmediateCommands, commandsAfter } = await import("@/lib/ai/secretary/immediate");
  const [views, grants, commands] = await Promise.all([
    listConnections(tenantId, { userId, role }, ids),
    prisma.mcpOAuthGrant.findMany({ where: { tenantId, id: { in: ids } }, select: { id: true, userId: true, clientId: true, redirectHost: true, immediateAt: true } }),
    allImmediateCommands(),
  ]);
  const owners = [...new Set(grants.map((g) => g.userId))];
  const joined = await joinedAt(tenantId, owners);
  const people = new Map((await prisma.user.findMany({ where: { id: { in: owners } }, select: { id: true, name: true } })).map((u) => [u.id, u.name?.trim() || "คนในร้าน"])); // ไม่ส่งอีเมล (B2-R2 F8)
  const items = ids.flatMap((id) => {
    const [g, view] = [grants.find((x) => x.id === id), views.find((x) => x.id === id)];
    if (!g || !view) return []; // เพิ่งถูกตัด
    const { clientName, ...r } = view;
    // 🔴 แอปที่ไม่รู้จัก: `appName` เป็นคำที่แอปอ้างเอง — จอต้องแสดง `redirectHost` และป้าย `known` คู่กันเสมอ (B2-R3 M5)
    const { name, known, vendor } = connectionName({ ...g, clientName });
    const since = joined.get(g.userId);
    const expired = grantTooOld(r.createdAt) || !since || grantBeforeRejoin(r.createdAt, since);
    return [{
      ...r,
      userLabel: people.get(g.userId) ?? "คนในร้าน",
      createdAt: r.createdAt.toISOString(),
      lastUsedAt: r.lastUsedAt?.toISOString() ?? null,
      appName: name,
      known,
      vendor,
      /** ใช้ไม่ได้แล้ว (เกินหนึ่งปี หรือเกิดก่อนคนนั้นกลับเข้าร้าน) — ต้องเชื่อมใหม่ */
      expired,
      immediate: !!g.immediateAt && !expired,
      /** เปิดไว้ก่อนมีคำสั่งใหม่ — คำสั่งใหม่ยังเป็นข้อเสนอจนกว่าจะเปิดซ้ำ */
      needsRenewal: !!g.immediateAt && !expired && commandsAfter(commands, g.immediateAt).length > 0,
      canTurnOn: r.mine && !r.readOnly && !expired,
      canTurnOff: (r.mine || role === "OWNER") && !expired,
      canRevoke: r.mine || role === "OWNER",
    }];
  });
  return { items, nextCursor: from + take < order.length ? ids[ids.length - 1]! : null };
}
