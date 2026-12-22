// mcp-pending.ts — ACC T6.12 ข้อเสนอจากผู้ช่วยภายนอก (MCP) ที่รอยืนยัน (แยกจาก api/mcp.ts ไม่ให้หน้าตั้งค่าโหลดทะเบียน op ทั้งชุด)

/** ห้องของคีย์ API (conversation-owner: `k~<apiKeyId>~…`) */
const KEY_ROOM_PREFIX = "k~";

/**
 * ข้อเสนอที่รอยืนยันจากผู้ช่วยภายนอก (หน้าตั้งค่า MCP)
 *   Leka MCP phase 2 (A7) ▸ เฉพาะห้องของคีย์ API — ข้อเสนอจากแอปที่ "คน" เชื่อมด้วย OAuth อยู่ในห้องส่วนตัวของคนนั้น (u~…)
 *   ผู้มีสิทธิ์ account.settings.manage ต้องไม่เห็นสรุปจากห้องส่วนตัวของสมาชิกคนอื่น ◂
 */
export async function pendingExternalProposals(tenantId: string, systemId: string, take = 30) {
  const { tenantDb } = await import("@/lib/core/db");
  const { likeStartsWith } = await import("@/lib/core/ci-equals");
  const rows = await tenantDb({ tenantId }).aiProposal.findMany({
    where: { status: "PENDING", expiresAt: { gt: new Date() }, conversationId: likeStartsWith(KEY_ROOM_PREFIX), payload: { path: ["_fence", "external", "channel"], equals: "mcp" } },
    orderBy: { createdAt: "desc" },
    take: take * 2,
    select: { id: true, summary: true, createdAt: true, risk: true, payload: true, conversationId: true },
  });
  return rows
    .filter((r) => r.conversationId.startsWith(KEY_ROOM_PREFIX) && (r.payload as Record<string, unknown> | null)?.systemId === systemId)
    .slice(0, take)
    .map((r) => {
      const f = ((r.payload as Record<string, unknown>)._fence ?? {}) as Record<string, unknown>;
      const ext = (f.external ?? {}) as Record<string, unknown>;
      return { id: r.id, summary: r.summary, createdAt: r.createdAt, risk: r.risk, keyName: typeof ext.keyName === "string" ? ext.keyName : "" };
    });
}
