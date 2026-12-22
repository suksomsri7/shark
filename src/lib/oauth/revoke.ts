// revoke.ts — ตัดการเชื่อมผู้ช่วยภายนอก (OAuth) ของคนหนึ่งในร้านหนึ่ง "ภายในธุรกรรมของผู้เรียก" (HRAPI-FINAL-FIX · F4 F5)
//
//   ถอนสมาชิกภาพ (staff/service.ts · hr/lifecycle.ts) และเชื่อมใหม่โดยไม่ติ๊กงานบุคคล (token-endpoint.ts) ต้องตัดของเดิมในธุรกรรมเดียวกัน:
//   สำเร็จด้วยกันหรือไม่เกิดอะไรเลย — ไม่มีช่วงที่คนออกไปแล้วแต่การเชื่อมยังรอวันเชิญกลับ
// 🔴 ไฟล์นี้ไม่ import อะไรที่ลาก `@/lib/env` (โมดูล HR โหลดแบบ static · fitness F10)
import type { Prisma } from "@prisma/client";

type Tx = Pick<Prisma.TransactionClient, "mcpOAuthGrant" | "mcpOAuthToken" | "auditLog">;
export type RevokeBy = { actorId: string | null; reason: string };

/** ตัดการเชื่อมที่ยังใช้งานของคนนี้ในร้านนี้ (`ids` = เฉพาะแถวเหล่านี้) + โทเคนทุกใบ + ประวัติต่อการเชื่อม — ล้ม = โยน (ผู้เรียก rollback) · คืนจำนวนที่ตัด */
export async function revokeGrantsInTx(tx: Tx, w: { tenantId: string; userId: string; ids?: readonly string[] }, by: RevokeBy): Promise<number> {
  const live = { tenantId: w.tenantId, userId: w.userId, revokedAt: null, ...(w.ids ? { id: { in: [...w.ids] } } : {}) };
  const rows = await tx.mcpOAuthGrant.findMany({ where: live, select: { id: true, clientName: true } });
  if (!rows.length) return 0;
  const ids = rows.map((r) => r.id);
  const now = new Date();
  await tx.mcpOAuthGrant.updateMany({ where: { tenantId: w.tenantId, id: { in: ids }, revokedAt: null }, data: { revokedAt: now, revokedById: by.actorId, revokeReason: by.reason } });
  await tx.mcpOAuthToken.updateMany({ where: { tenantId: w.tenantId, grantId: { in: ids }, revokedAt: null }, data: { revokedAt: now } });
  await tx.auditLog.createMany({
    data: rows.map((g) => ({ tenantId: w.tenantId, actorType: by.actorId ? ("USER" as const) : ("SYSTEM" as const), actorId: by.actorId, action: "mcp.oauth.revoke", targetType: "McpOAuthGrant", targetId: g.id, after: { client: g.clientName, ofUser: w.userId, reason: by.reason } })),
  });
  return rows.length;
}

/** เผื่อนาฬิกาของเซิร์ฟเวอร์กับฐานต่างกัน */
const CLOCK_SLACK_MS = 60_000;
/**
 * การเชื่อมเกิดก่อนการรับเข้าร้านครั้งปัจจุบันไหม — ถอนแล้วเชิญกลับ/เปิดสิทธิ์คืน = `acceptedAt` ใหม่ ⇒ การเชื่อมเดิมตายถาวร ต้องอนุญาตใหม่
 *   (ชั้นที่สอง: ครอบการเชื่อมที่หลุดจากการตัด เช่น แลกรหัสสวนทางกับการถอน หรือถูกถอนก่อนมีใบนี้)
 */
export const grantBeforeRejoin = (grantCreatedAt: Date, acceptedAt: Date): boolean => acceptedAt.getTime() - grantCreatedAt.getTime() > CLOCK_SLACK_MS;
