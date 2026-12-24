// immediate.ts — สวิตช์ชั้นการเชื่อมของ "ให้ AI ทำทันที" (native B2c) · ชั้นร้านอยู่ที่ `lib/ai/secretary/immediate.ts`
//
// คนที่เชื่อมเปิดให้ตัวเองเท่านั้น (ตอนเชื่อมเขาเห็นข้อความว่าทุกอย่างเป็นแค่ข้อเสนอ) · เชื่อมใหม่ = แถวใหม่ = ปิด
// 🔴 ผู้อ่าน `immediateAt` ที่ลงมือจริงมีได้รายเดียว (B2d)

import { prisma } from "@/lib/core/db";
import { ApiError } from "@/lib/api/respond";
import { scopeAllowsPropose } from "./config";
import { grantTooOld, listConnections } from "./grants";
import { lockedMember } from "./revoke";

const notFound = () => new ApiError(404, "not_found", "ไม่พบการเชื่อมต่อนี้ หรือตัดไปแล้ว", "Connection not found.");

async function liveRole(tenantId: string, userId: string): Promise<string | null> {
  const m = userId ? await prisma.membership.findUnique({ where: { userId_tenantId: { userId, tenantId } }, select: { role: true, acceptedAt: true } }) : null;
  return m?.acceptedAt ? m.role : null;
}

/** เปิด = เจ้าของการเชื่อมเท่านั้น · ปิด = เจ้าของการเชื่อมหรือเจ้าของร้าน · audit อยู่ในธุรกรรมเดียวกัน · ของคนอื่น = ไม่พบ */
export async function setGrantImmediate(tenantId: string, grantId: string, userId: string, on: boolean): Promise<{ id: string; enabled: boolean }> {
  const role = await liveRole(tenantId, userId);
  const g = role ? await prisma.mcpOAuthGrant.findFirst({ where: { id: grantId, tenantId } }) : null;
  if (!g || g.revokedAt || grantTooOld(g.createdAt) || (g.userId !== userId && role !== "OWNER")) throw notFound();
  if (on && g.userId !== userId) throw new ApiError(403, "forbidden", "เปิดได้เฉพาะคนที่เชื่อมแอปนี้เอง — เจ้าของร้านปิดได้อย่างเดียว", "Only the person who connected this app can turn this on.");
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

/** การเชื่อมที่คนนี้เห็น (กติกาเดียวกับหน้าเว็บ) + สวิตช์ + คนนี้เปิด/ปิดได้ไหม */
export async function connectionsWithSwitch(tenantId: string, userId: string) {
  const role = await liveRole(tenantId, userId);
  if (!role) return [];
  const rows = await listConnections(tenantId, { userId, role });
  const on = new Set((await prisma.mcpOAuthGrant.findMany({ where: { tenantId, id: { in: rows.map((r) => r.id) }, immediateAt: { not: null } }, select: { id: true } })).map((g) => g.id));
  return rows.map((r) => ({
    ...r,
    createdAt: r.createdAt.toISOString(),
    lastUsedAt: r.lastUsedAt?.toISOString() ?? null,
    immediate: on.has(r.id),
    canTurnOn: r.mine && !r.readOnly,
    canTurnOff: r.mine || role === "OWNER",
  }));
}
