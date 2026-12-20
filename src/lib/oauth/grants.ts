// grants.ts — การเชื่อม (grant) ของ OAuth ของ Leka MCP: โทเคน → "คน" ของคำขอนี้ · รายการการเชื่อมต่อ · ตัดการเชื่อม
//
// 🔴 ทุกคำขอโหลดใหม่ทั้งหมด (ไม่แคช): โทเคน (hash · หมดอายุ · เพิกถอน · audience) → การเชื่อม (ยังไม่ถูกตัด) →
//    สมาชิกภาพของคนนั้นในร้านนั้น (รับคำเชิญแล้ว · ร้านไม่ถูกระงับ · ยังใช้ผู้ช่วยได้ `ai.chat.send`) → actor แบบเดียวกับแผงผู้ช่วยในแอป
//    ⇒ ถูกถอดออกจากร้าน / ลดสิทธิ์ / ตัดการเชื่อม มีผลที่คำขอถัดไปทันที · โทเคนของร้าน A ไม่มีทางแตะร้าน B (ร้านมาจากแถวการเชื่อมเท่านั้น)
import { prisma, tenantDb } from "@/lib/core/db";
import { evaluate } from "@/lib/core/rbac";
import { writeAudit } from "@/lib/core/audit";
import { aiMemberActor, type AiMemberActor } from "@/lib/ai/actor";
import { ACCESS_PREFIX, mcpResource, oauthOrigin, scopeAllowsPropose } from "./config";
import { findToken, revokeGrantFamily, sameHex, hashSecret } from "./tokens";

export type OAuthPrincipal = {
  tenantId: string;
  userId: string;
  grantId: string;
  clientId: string;
  clientName: string;
  scope: string;
  propose: boolean;
  actor: AiMemberActor;
  conversationId: string | null;
};

export type ResolveFail = { ok: false; status: 401 | 403; code: string; message: string };

export const isOAuthAccessToken = (raw: string | null | undefined) => !!raw && raw.startsWith(ACCESS_PREFIX);

/** โทเคนจากหัว Authorization ของปลายทาง MCP → คน (ตรวจทุกชั้นทุกครั้ง) */
export async function resolveAccessToken(raw: string): Promise<{ ok: true; p: OAuthPrincipal } | ResolveFail> {
  const o = oauthOrigin();
  if (!o.ok) return { ok: false, status: 401, code: "invalid_token", message: "OAuth ยังไม่ได้ตั้งค่าบนเซิร์ฟเวอร์นี้" };
  const t = await findToken(raw, "access");
  const dead: ResolveFail = { ok: false, status: 401, code: "invalid_token", message: "โทเคนไม่ถูกต้อง หมดอายุ หรือการเชื่อมถูกตัดแล้ว — เชื่อมใหม่อีกครั้ง" };
  if (!t || t.revokedAt || t.expiresAt.getTime() <= Date.now()) return dead;
  // audience (RFC 8707): โทเคนต้องออกให้ปลายทางนี้ ณ origin ตามแบบปัจจุบัน
  if (!sameHex(hashSecret(t.resource), hashSecret(mcpResource(o.origin)))) return dead;
  const g = await prisma.mcpOAuthGrant.findFirst({ where: { id: t.grantId, tenantId: t.tenantId } });
  if (!g || g.revokedAt || g.clientId !== t.clientId) return dead;
  const m = await prisma.membership.findUnique({ where: { userId_tenantId: { userId: g.userId, tenantId: g.tenantId } }, include: { tenant: { select: { status: true } } } });
  if (!m || !m.acceptedAt) return { ok: false, status: 401, code: "invalid_token", message: "บัญชีที่เชื่อมไว้ไม่ได้เป็นสมาชิกของร้านนี้แล้ว" };
  if (m.tenant.status === "SUSPENDED" || m.tenant.status === "CLOSED") return { ok: false, status: 403, code: "tenant_suspended", message: "ร้านนี้ถูกระงับการใช้งาน" };
  const actor = aiMemberActor(g.tenantId, g.userId, { role: m.role, unitAccess: m.unitAccess, permissions: m.permissions });
  if (!evaluate(actor.membership, { module: "ai", action: "ai.chat.send" })) {
    return { ok: false, status: 403, code: "ai_not_allowed", message: "บัญชีนี้ไม่มีสิทธิ์ใช้ผู้ช่วยเลขาในร้านนี้แล้ว — ขอให้เจ้าของร้านเปิดสิทธิ์ \"คุยกับผู้ช่วย AI\"" };
  }
  // ใช้ล่าสุด (เขียนไม่ถี่กว่านาทีละครั้ง)
  if (!g.lastUsedAt || Date.now() - g.lastUsedAt.getTime() > 60_000) {
    await prisma.mcpOAuthGrant.updateMany({ where: { id: g.id, tenantId: g.tenantId }, data: { lastUsedAt: new Date() } }).catch(() => undefined);
  }
  return {
    ok: true,
    p: { tenantId: g.tenantId, userId: g.userId, grantId: g.id, clientId: g.clientId, clientName: g.clientName, scope: t.scope, propose: scopeAllowsPropose(t.scope), actor, conversationId: g.conversationId },
  };
}

/** ชื่อห้องของการเชื่อม (ห้องผู้ช่วยของคนนั้นเอง) */
export const grantRoomTitle = (clientName: string) => `ผู้ช่วยภายนอก · ${clientName}`.slice(0, 120);

/**
 * ห้องผู้ช่วยของการเชื่อมนี้ — สร้างครั้งแรกที่ต้องใช้ แล้วจำไว้ที่แถวการเชื่อม
 *   รหัสห้อง = `u~<userId>~…` (newConversationId ของ actor คน) ⇒ เจ้าของห้อง = คนที่เชื่อม · การมองเห็น/การกดยืนยันใช้ด่านเดิมทุกข้อ
 */
export async function grantConversation(p: Pick<OAuthPrincipal, "tenantId" | "grantId" | "clientName" | "actor" | "conversationId">): Promise<string> {
  if (p.conversationId) return p.conversationId;
  const { newConversationId } = await import("@/lib/ai/conversation-owner");
  const db = tenantDb({ tenantId: p.tenantId });
  const id = newConversationId({ tenantId: p.tenantId, actor: p.actor });
  await db.aiConversation.create({ data: { id, tenantId: p.tenantId, title: grantRoomTitle(p.clientName) } });
  // แข่งกันสร้าง: ผู้ชนะคือคนแรกที่ตั้งค่า · ห้องของผู้แพ้ไม่มีอะไรอยู่ (ไม่ใช้)
  const set = await prisma.mcpOAuthGrant.updateMany({ where: { id: p.grantId, tenantId: p.tenantId, conversationId: null }, data: { conversationId: id } });
  if (set.count === 1) return id;
  const g = await prisma.mcpOAuthGrant.findFirst({ where: { id: p.grantId, tenantId: p.tenantId }, select: { conversationId: true } });
  return g?.conversationId ?? id;
}

/** ห้องของการเชื่อม → ชื่อแอป (ป้ายบนการ์ดข้อเสนอ) — เฉพาะห้องของคนนี้ในร้านนี้ */
export async function grantRoomsOf(tenantId: string, userId: string): Promise<Map<string, string>> {
  const rows = await prisma.mcpOAuthGrant.findMany({ where: { tenantId, userId, conversationId: { not: null } }, select: { conversationId: true, clientName: true } });
  return new Map(rows.map((r) => [r.conversationId as string, r.clientName]));
}

// ── รายการการเชื่อมต่อ + ตัดการเชื่อม (หน้า ตั้งค่า › API) ─────────────────────────────

export type ConnectionView = {
  id: string;
  clientName: string;
  redirectHost: string;
  scope: string;
  readOnly: boolean;
  createdAt: Date;
  lastUsedAt: Date | null;
  mine: boolean;
  userLabel: string;
};

/** การเชื่อมที่ยังใช้งานของร้านนี้ที่ผู้ดูเห็น: ของตัวเองเสมอ · เจ้าของร้าน (OWNER) เห็นของทุกคนในร้าน */
export async function listConnections(tenantId: string, viewer: { userId: string; role: string }): Promise<ConnectionView[]> {
  const owner = viewer.role === "OWNER";
  const rows = await prisma.mcpOAuthGrant.findMany({
    where: { tenantId, revokedAt: null, ...(owner ? {} : { userId: viewer.userId }) },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  const userIds = [...new Set(rows.map((r) => r.userId))];
  const users = userIds.length ? await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true, email: true } }) : [];
  const label = new Map(users.map((u) => [u.id, u.name || u.email]));
  return rows.map((r) => ({
    id: r.id,
    clientName: r.clientName,
    redirectHost: r.redirectHost,
    scope: r.scope,
    readOnly: !scopeAllowsPropose(r.scope),
    createdAt: r.createdAt,
    lastUsedAt: r.lastUsedAt,
    mine: r.userId === viewer.userId,
    userLabel: label.get(r.userId) ?? "",
  }));
}

/** ตัดการเชื่อม: เจ้าของการเชื่อม หรือ OWNER ของร้านเดียวกัน · การเชื่อม + โทเคนทุกใบใช้ไม่ได้ทันที */
export async function revokeConnection(tenantId: string, grantId: string, by: { userId: string; role: string }): Promise<{ ok: true } | { ok: false; message: string }> {
  const g = await prisma.mcpOAuthGrant.findFirst({ where: { id: grantId, tenantId } });
  if (!g || g.revokedAt) return { ok: false, message: "ไม่พบการเชื่อมต่อนี้ หรือตัดไปแล้ว" };
  const mine = g.userId === by.userId;
  if (!mine && by.role !== "OWNER") return { ok: false, message: "ตัดได้เฉพาะการเชื่อมต่อของคุณเอง — เจ้าของร้านตัดของทุกคนได้" };
  await revokeGrantFamily(tenantId, grantId, { userId: by.userId, reason: mine ? "user" : "owner" });
  await writeAudit({ tenantId, actorId: by.userId, action: "mcp.oauth.revoke", targetType: "McpOAuthGrant", targetId: grantId, after: { client: g.clientName, ofUser: g.userId, byOwner: !mine } });
  return { ok: true };
}
