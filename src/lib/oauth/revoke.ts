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

type SwitchTx = Pick<Prisma.TransactionClient, "aiSystemAccess" | "mcpOAuthGrant" | "auditLog">;
/**
 * B2-R2 (F5) ▸ บทบาทเปลี่ยนหรือถูกถอนสมาชิกภาพ = ดับ "ให้ AI ทำทันที" ทั้งสองชั้นที่คนนี้เปิดไว้ (ระบบของร้าน + การเชื่อมของเขา) ต้องยืนยันใหม่
 *   เรียก **หลัง** เขียนแถว Membership ในธุรกรรมเดียวกัน: คนที่กำลังเปิดสวิตช์ถือล็อกแถวนั้นอยู่ (`lockedMember`) ⇒ รอจนเห็นค่าที่เขาเพิ่งเขียน ◂
 */
export async function clearImmediateInTx(tx: SwitchTx, w: { tenantId: string; userId: string }, by: RevokeBy): Promise<void> {
  const mine = { tenantId: w.tenantId, level: "AUTO", setById: w.userId };
  const on = { tenantId: w.tenantId, userId: w.userId, immediateAt: { not: null } };
  const systems = await tx.aiSystemAccess.findMany({ where: mine, select: { module: true } });
  const grants = await tx.mcpOAuthGrant.findMany({ where: on, select: { id: true, clientName: true } });
  // ลำดับล็อกเดียวกับตัวอ่านสวิตช์เพื่อลงมือ (oauth/immediate.ts): สมาชิก → การเชื่อม → สวิตช์ร้าน
  if (grants.length) await tx.mcpOAuthGrant.updateMany({ where: on, data: { immediateAt: null } });
  if (systems.length) await tx.aiSystemAccess.updateMany({ where: mine, data: { level: "DRAFT" } });
  const who = { tenantId: w.tenantId, actorType: by.actorId ? ("USER" as const) : ("SYSTEM" as const), actorId: by.actorId, before: { enabled: true } };
  const data = [
    ...systems.map((s) => ({ ...who, action: "ai.immediate.system.set", targetType: "AiSystemAccess", targetId: s.module, after: { enabled: false, level: "DRAFT", ofUser: w.userId, reason: by.reason } })),
    ...grants.map((g) => ({ ...who, action: "ai.immediate.connection.set", targetType: "McpOAuthGrant", targetId: g.id, after: { enabled: false, client: g.clientName, ofUser: w.userId, reason: by.reason } })),
  ];
  if (data.length) await tx.auditLog.createMany({ data });
}

/** บทบาทปัจจุบันของสมาชิกที่ยังอยู่ในร้าน พร้อมล็อกแถวจนจบธุรกรรม (คนอื่นเปลี่ยนบทบาทสวนไม่ได้) · ไม่ใช่สมาชิก = null */
export async function lockedMember(tx: Pick<Prisma.TransactionClient, "$queryRaw">, tenantId: string, userId: string): Promise<string | null> {
  const [m] = await tx.$queryRaw<{ role: string }[]>`SELECT "role"::text AS "role" FROM "Membership" WHERE "tenantId" = ${tenantId} AND "userId" = ${userId} AND "acceptedAt" IS NOT NULL FOR SHARE`;
  return m?.role ?? null;
}

/** เผื่อนาฬิกาของเซิร์ฟเวอร์กับฐานต่างกัน */
const CLOCK_SLACK_MS = 60_000;
/**
 * การเชื่อมเกิดก่อนการรับเข้าร้านครั้งปัจจุบันไหม — ถอนแล้วเชิญกลับ/เปิดสิทธิ์คืน = `acceptedAt` ใหม่ ⇒ การเชื่อมเดิมตายถาวร ต้องอนุญาตใหม่
 *   (ชั้นที่สอง: ครอบการเชื่อมที่หลุดจากการตัด เช่น แลกรหัสสวนทางกับการถอน หรือถูกถอนก่อนมีใบนี้)
 */
export const grantBeforeRejoin = (grantCreatedAt: Date, acceptedAt: Date): boolean => acceptedAt.getTime() - grantCreatedAt.getTime() > CLOCK_SLACK_MS;
