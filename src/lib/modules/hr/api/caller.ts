// caller.ts — จุดตัดสินเดียว: "ผู้เรียกเครื่องมืองานบุคคลคนนี้ เห็นเรื่องเงิน/เรื่องส่วนตัวได้ไหม และได้ข้อความการ์ดกลับไปแค่ไหน" (HRAPI-SYNC)
//
//   ผู้เรียก                                   | เงิน/ส่วนตัว (อ่าน+เสนอ)              | ข้อความที่คืนหลังเสนอ | ใครกดยืนยัน
//   คีย์ API (REST เครื่องมือ · MCP)              | ได้ตาม scope ของคีย์                  | ชื่องานเท่านั้น         | คนในแอป
//   คนในแอป — แชทส่วนตัวที่ตัวเองสร้าง             | ได้                                 | การ์ดเต็ม             | คนนั้น/ผู้มีสิทธิ์
//   คนในแอป — ห้องที่มีคนอื่น (มีแถว AiRoom) / ไม่รู้ห้อง | ไม่ได้                               | การ์ดเต็ม (ไม่มีเงิน)     | เดิม
//   แอปที่คนเชื่อมด้วย OAuth + ติ๊กสกิลนั้นไว้           | ได้ (ช่องส่วนตัวของคนนั้นกับแอปของเขาเอง)     | ชื่องานเท่านั้น          | คนนั้นในแอปเลขาเท่านั้น
//   แอปที่คนเชื่อมด้วย OAuth ไม่ได้ติ๊ก / การเชื่อมเก่า     | ใช้เครื่องมือไม่ได้เลย                     | —                    | —
//   แอปที่เชื่อมแบบอ่านอย่างเดียว                    | อ่านได้ · เสนอไม่ได้                      | —                    | —
//   ผู้เรียกชนิดที่ไม่รู้จัก / ไม่ใช่ทั้งคนและคีย์            | ใช้เครื่องมือไม่ได้เลย (HRAPI-FINAL-FIX N8)  | —                    | —
//
//   เครื่องมือของระบบอื่นที่พาข้อมูล HR ติดมาด้วย (ปฏิทิน · บอร์ดงาน · สายอนุมัติ · บัญชี) ถามที่นี่เหมือนกัน — `hrDataHidden` (HRAPI-FINAL-FIX B1)
//
//   การเชื่อมอ่านจากแถวในฐานทุกครั้ง (ร้านนี้ · คนนี้ · ยังไม่ถูกตัด) — ไม่เชื่อค่าที่ส่งมา · แอปภายนอกกดยืนยันเองไม่ได้ (ไม่มีเครื่องมือยืนยันใน MCP)
// 🔴 ห้ามลาก `@/lib/env` (fitness F10)
import { tenantDb } from "@/lib/core/db";
import { HR_GRANT_READ_ONLY_TH, HR_GRANT_SKILL_TH, HR_UNKNOWN_CALLER_TH, hrGrantHasSkill, type HrSkillId } from "./consent";

export type HrCallerCtx = {
  tenantId: string;
  person?: { userId: string } | null;
  key?: { keyId: string } | null;
  /** การเชื่อม OAuth ที่คำขอนี้มาทาง (คน = person) */
  grant?: { grantId: string } | null;
  conversationId?: string | null;
  ownChat?: boolean;
  /** มาจากภายนอกแต่ไม่ใช่สองแบบข้างบน (คีย์ · การเชื่อมของคน) — ปฏิเสธเสมอ (N8) */
  unknown?: boolean;
};
export type HrCallerKind = "key" | "app_private" | "app_shared" | "grant";
export type HrCaller =
  | { ok: true; grantId: string | null; card: "full" | "name"; /** false = แอปที่คนเชื่อมไม่ได้ติ๊กหัวข้อเงินเดือน ⇒ เครื่องมือของหัวข้ออื่นไม่ส่งยอดเงินรายคน */ payTopic: boolean; /** true = เรื่องเงิน/เรื่องส่วนตัวออกทางนี้ได้ (ถามฐานครั้งเดียวต่อการเรียก) */ sensitive: () => Promise<boolean>; /** แบบเดียวกัน สำหรับเครื่องมืออ่านเขียนมือรุ่นเดิม: ในแอปที่ไม่มีบทสนทนาเลย = คำตอบกลับถึงผู้เรียกคนเดียว ⇒ ได้ */ sensitiveReply: () => Promise<boolean>; kind: () => Promise<HrCallerKind> }
  | { ok: false; error: string };

/**
 * แชทส่วนตัวของผู้ถามเอง (F2): เขาเป็นผู้สร้าง และ **ไม่มีแถว AiRoom**
 *   ห้องเลขา = ไม่ใช่ทุกกรณี แม้ยังมีคนเดียว (เพิ่มสมาชิกพร้อมประวัติทีหลังได้ · เจ้าของร้านเห็นห้อง) · แชทเดิมไม่มีทางกลายเป็นห้อง (AiRoom เกิดพร้อมบทสนทนาเท่านั้น — rooms.ts)
 */
export async function isPrivateHrChat(tc: Pick<HrCallerCtx, "tenantId" | "conversationId" | "ownChat">): Promise<boolean> {
  if (!tc.conversationId || tc.ownChat !== true) return false;
  return !(await tenantDb({ tenantId: tc.tenantId }).aiRoom.findFirst({ where: { conversationId: tc.conversationId }, select: { id: true } }));
}

type Grant = { skills: string[] | null; propose: boolean };
async function liveGrant(tenantId: string, grantId: string, userId: string): Promise<Grant | null> {
  const g = await tenantDb({ tenantId }).mcpOAuthGrant.findFirst({ where: { id: grantId, userId, revokedAt: null }, select: { skills: true, scope: true } });
  if (!g) return null;
  return { skills: Array.isArray(g.skills) ? (g.skills as unknown[]).filter((x): x is string => typeof x === "string") : null, propose: g.scope.split(/\s+/).includes("leka:propose") };
}

/** การเชื่อมที่เสนองานนี้ยังใช้ได้ไหม (ร้านนี้ · คนนี้ · ยังไม่ถูกตัด) — ชั้นที่สองตอนคนกดยืนยัน (N4 · ชั้นแรก = ห้องของการเชื่อม ai/key-room-pending.ts) */
export const hrGrantAlive = async (tenantId: string, grantId: string, userId: string): Promise<boolean> => (await liveGrant(tenantId, grantId, userId)) !== null;

/** คำขอในสายอนุมัติที่เป็นงานบุคคล (ApprovalRequest.entityType = ชื่อตารางของ HR: HrLeave · HrShiftSwapRequest · HrTimeCorrection …) */
export const isHrApprovalEntity = (entityType: string): boolean => /^hr([A-Z._]|$)/i.test(entityType);
/**
 * มติผู้คุม (HRAPI-INT-2B) ▸ แอปที่คนเชื่อมด้วย OAuth แต่ไม่ได้ติ๊กงานบุคคล ต้องไม่รู้ว่ามีคำขอของงานบุคคลรออยู่ (จำนวน · รหัส · วันที่ · ยอด)
 *   — ใช้กับเครื่องมือของแพลตฟอร์มที่รวมคำขอทุกชนิด (approvals_pending · approval_decide) · คนในแอป / ไม่ได้มาทางการเชื่อม = ไม่ซ่อน
 *   ติ๊ก "งานบุคคล" หรือ "เวลาและการลา" = เห็น (คำขอที่เข้าสายอนุมัติวันนี้ = ลา · สลับกะ · แก้เวลา)
 */
export const hrApprovalsHidden = (tc: HrCallerCtx): Promise<boolean> => hrDataHidden(tc, ["hr", "hr_time"]);
/** B1 ▸ ผู้เรียกนี้ใช้เครื่องมือของหัวข้อเหล่านี้ไม่ได้สักหัวข้อ ⇒ เครื่องมือของระบบอื่นต้องไม่พาข้อมูลชนิดเดียวกันออกไป (ตัดสินด้วย hrCallerOf ตัวเดียว ไม่มีกติกาใหม่) */
export async function hrDataHidden(tc: HrCallerCtx, skills: readonly HrSkillId[]): Promise<boolean> {
  for (const skill of skills) if ((await hrCallerOf(tc, { skill, write: false })).ok) return false;
  return true;
}

export async function hrCallerOf(tc: HrCallerCtx, need: { skill: string; write: boolean }): Promise<HrCaller> {
  if (tc.unknown || !tc.key === !tc.person) return { ok: false, error: HR_UNKNOWN_CALLER_TH }; // N8: ต้องเป็นคีย์ หรือคน อย่างใดอย่างหนึ่ง
  if (tc.key) return { ok: true, grantId: null, card: "name", payTopic: true, sensitive: async () => true, sensitiveReply: async () => true, kind: async () => "key" };
  let priv: Promise<boolean> | null = null;
  const isPrivate = () => (priv ??= isPrivateHrChat(tc));
  if (!tc.grant) return { ok: true, grantId: null, card: "full", payTopic: true, sensitive: isPrivate, sensitiveReply: async () => !tc.conversationId || (await isPrivate()), kind: async () => ((await isPrivate()) ? "app_private" : "app_shared") };
  const g = tc.person ? await liveGrant(tc.tenantId, tc.grant.grantId, tc.person.userId) : null;
  if (!g || !hrGrantHasSkill(g.skills, need.skill)) return { ok: false, error: HR_GRANT_SKILL_TH };
  if (need.write && !g.propose) return { ok: false, error: HR_GRANT_READ_ONLY_TH };
  // อ่าน = ไม่มีห้อง (คำตอบกลับถึงแอปของเขาเอง) · มีห้อง (งานเสนอ) = ต้องเป็นห้องของการเชื่อมซึ่งเป็นห้องส่วนตัวของคนนั้น — ห้องร่วม = ไม่ได้
  const own = async () => !tc.conversationId || (await isPrivate());
  return { ok: true, grantId: tc.grant.grantId, card: "name", payTopic: hrGrantHasSkill(g.skills, "hr_payroll"), sensitive: own, sensitiveReply: own, kind: async () => "grant" };
}
