// consent.ts — ความยินยอมของร้านให้ใช้ข้อมูลที่ลบตัวตนแล้วพัฒนาโมเดล (ใบ W06 · ตาราง LekhaAiConsent) — ค่าเริ่มต้น = ไม่ยินยอม
//
//   • เพิ่มแถวทุกครั้งที่เปลี่ยน (หลักฐานว่าใคร เมื่อไร ข้อความรุ่นไหน) · แถวล่าสุด = ค่าปัจจุบัน · อ่านไม่ได้ = ไม่ยินยอม
//   • 🔴 ทางเดียวที่โค้ดใต้ lekha/ จะแตะที่เก็บชุดฝึกเดิม (ai/dataset.ts · ai/secretary/learn.ts) ได้ คือผ่านไฟล์นี้ — วันนี้ยังไม่มีการเก็บใด ๆ (ข้อสอบ LAI-6.7)
import type { Prisma } from "@prisma/client";
import { prisma, tenantDb } from "@/lib/core/db";
import { ForbiddenError } from "@/lib/core/rbac";
import type { AiMemberActor } from "../actor";

const TRAINING = "TRAINING";
export type TrainingConsent = { granted: boolean; termsVersion: string | null };
const NONE: TrainingConsent = { granted: false, termsVersion: null };
const LATEST = [{ createdAt: "desc" }, { id: "desc" }] satisfies Prisma.LekhaAiConsentOrderByWithRelationInput[];

/** ค่าความยินยอมปัจจุบันของร้าน */
export async function trainingConsentOf(tenantId: string): Promise<TrainingConsent> {
  try {
    const r = await tenantDb({ tenantId }).lekhaAiConsent.findFirst({ where: { kind: TRAINING }, orderBy: LATEST, select: { granted: true, termsVersion: true } });
    return r?.granted === true ? { granted: true, termsVersion: r.termsVersion } : NONE;
  } catch {
    return NONE;
  }
}

/** ให้/ถอนความยินยอม — เจ้าของร้านเท่านั้น · ถอน = เขียนแถวเสมอ และปลดงานเก่าทั้งร้านออกจากชุดฝึก · ล้ม = โยน (ห้ามตอบสำเร็จโดยไม่ได้เขียน) */
export async function setTrainingConsent(actor: AiMemberActor, granted: boolean, termsVersion: string): Promise<TrainingConsent> {
  if (actor.membership.role !== "OWNER") throw new ForbiddenError({ module: "ai", action: "lekha_ai.training_consent.set" });
  if (!/^[\w.-]{1,40}$/.test(termsVersion)) throw new Error("รุ่นข้อความไม่ถูกต้อง");
  const { tenantId } = actor;
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`lekha-ai-consent:${tenantId}`}, 0))`;
    // อ่านในธุรกรรมและโยนเมื่อล้ม — ใช้ตัวอ่านที่กลืนเป็น "ไม่ยินยอม" ไม่ได้ (การถอนจะถูกมองว่าไม่มีอะไรต้องทำ)
    const cur = await tx.lekhaAiConsent.findFirst({ where: { tenantId, kind: TRAINING }, orderBy: LATEST, select: { granted: true, termsVersion: true, createdAt: true } });
    if (granted === true && cur?.granted && cur.termsVersion === termsVersion) return { granted: true, termsVersion };
    const createdAt = new Date(Math.max(Date.now(), (cur?.createdAt.getTime() ?? 0) + 1)); // แถวใหม่ต้องใหม่กว่าเสมอ
    await tx.lekhaAiConsent.create({ data: { tenantId, kind: TRAINING, granted: granted === true, termsVersion, byUserId: actor.userId, createdAt } });
    if (granted !== true) await tx.lekhaAiTask.updateMany({ where: { tenantId, trainingConsent: true }, data: { trainingConsent: false } });
    await tx.auditLog.create({ data: { tenantId, actorType: "USER", actorId: actor.userId, action: "lekha_ai.training_consent.set", targetType: "LekhaAiConsent", before: { granted: cur?.granted ?? false }, after: { granted: granted === true, termsVersion } } });
    return granted === true ? { granted: true, termsVersion } : NONE;
  });
}

/** ระบบที่ไม่เข้าชุดฝึกเด็ดขาด (DESIGN 10.3): งานบุคคล/เงินเดือน · ปฏิทิน (ข้อจำกัดของ Google) · แชทลูกค้า */
const NEVER_SYSTEMS = ["HR", "PAYROLL", "CALENDAR", "CHAT"];

/**
 * รหัสแถวงานที่ใช้สร้างชุดฝึกได้: สั่งหลังการยินยอมครั้งปัจจุบัน ใต้ข้อความรุ่นปัจจุบัน · ไม่มีไฟล์/กล้อง · รู้ว่าแตะระบบไหนและไม่ใช่ระบบต้องห้าม · ข้อความยังอยู่
 *   คืนแค่รหัส — การลบตัวตนและการเก็บเป็นงานแยกหลังข้อความกฎหมายพร้อม
 */
export async function trainingTaskIds(tenantId: string, take = 100): Promise<string[]> {
  const cur = await tenantDb({ tenantId }).lekhaAiConsent.findFirst({ where: { kind: TRAINING }, orderBy: LATEST, select: { granted: true, termsVersion: true, createdAt: true } });
  if (!cur?.granted) return [];
  const rows = await tenantDb({ tenantId }).lekhaAiTask.findMany({
    where: { trainingConsent: true, wipedAt: null, commandText: { not: null }, fileCount: 0, source: { not: "CAMERA" }, status: "DONE", consentVersion: cur.termsVersion, createdAt: { gte: cur.createdAt }, systems: { isEmpty: false }, NOT: { systems: { hasSome: NEVER_SYSTEMS } } },
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(1, Math.floor(take) || 1), 1000),
    select: { id: true, screen: true },
  });
  return rows.filter((r) => !NEVER_SYSTEMS.includes(String((r.screen as { system?: unknown } | null)?.system ?? ""))).map((r) => r.id);
}
