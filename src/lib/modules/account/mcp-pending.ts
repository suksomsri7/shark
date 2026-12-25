// mcp-pending.ts — ACC T6.12 ข้อเสนอจากผู้ช่วยภายนอก (MCP) ที่รอยืนยัน (แยกจาก api/mcp.ts ไม่ให้หน้าตั้งค่าโหลดทะเบียน op ทั้งชุด)

import type { MembershipCtx } from "@/lib/core/rbac";

/** ห้องของคีย์ API (conversation-owner: `k~<apiKeyId>~…`) */
const KEY_ROOM_PREFIX = "k~";

/**
 * ข้อเสนอที่รอยืนยันจากผู้ช่วยภายนอก (หน้าตั้งค่า MCP)
 *   Leka MCP phase 2 (A7) ▸ เฉพาะห้องของคีย์ API — ข้อเสนอจากแอปที่ "คน" เชื่อมด้วย OAuth อยู่ในห้องส่วนตัวของคนนั้น (u~…)
 *   ผู้มีสิทธิ์ account.settings.manage ต้องไม่เห็นสรุปจากห้องส่วนตัวของสมาชิกคนอื่น ◂
 *   🔴 รวม B2 ▸ การ์ดของคีย์มีชื่อ เลขเอกสาร และยอดครบ เพราะมีแต่เจ้าของร้านที่อ่าน (`ownerReads` ใน ai/account-ops.ts) ⇒ เนื้อหาคืนเฉพาะ OWNER
 *     ที่ผ่านด่านผู้อนุมัติเดียวกับกล่องรวม · คนอื่น (รวมผู้จัดการ) ได้แค่ `count` · `viewer` บังคับส่ง ไม่มีค่าเริ่มต้น ◂
 */
export type PendingViewer = { userId: string; membership: Pick<MembershipCtx, "role"> };
export type PendingExternal = { count: number; hidden: boolean; items: { id: string; summary: string; createdAt: Date; risk: string; keyName: string }[] };

export async function pendingExternalProposals(viewer: PendingViewer, tenantId: string, systemId: string, take = 30): Promise<PendingExternal> {
  const { tenantDb } = await import("@/lib/core/db");
  const { likeStartsWith } = await import("@/lib/core/ci-equals");
  const rows = await tenantDb({ tenantId }).aiProposal.findMany({
    where: { status: "PENDING", expiresAt: { gt: new Date() }, conversationId: likeStartsWith(KEY_ROOM_PREFIX), payload: { path: ["_fence", "external", "channel"], equals: "mcp" } },
    orderBy: { createdAt: "desc" },
    take: take * 2,
    select: { id: true, summary: true, createdAt: true, risk: true, payload: true, conversationId: true },
  });
  const mine = rows
    .filter((r) => r.conversationId.startsWith(KEY_ROOM_PREFIX) && (r.payload as Record<string, unknown> | null)?.systemId === systemId)
    .slice(0, take);
  if (viewer.membership.role !== "OWNER") return { count: mine.length, hidden: true, items: [] };
  const { canConfirmerSeeConversation } = await import("@/lib/ai/conversations");
  const seen = new Set<string>();
  for (const c of new Set(mine.map((r) => r.conversationId))) if (await canConfirmerSeeConversation(tenantId, viewer.membership, viewer.userId, c)) seen.add(c);
  const items = mine.filter((r) => seen.has(r.conversationId)).map((r) => {
    const f = ((r.payload as Record<string, unknown>)._fence ?? {}) as Record<string, unknown>;
    const ext = (f.external ?? {}) as Record<string, unknown>;
    return { id: r.id, summary: r.summary, createdAt: r.createdAt, risk: r.risk, keyName: typeof ext.keyName === "string" ? ext.keyName : "" };
  });
  return { count: mine.length, hidden: items.length < mine.length, items };
}
