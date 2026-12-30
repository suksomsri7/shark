// consent.ts — ความยินยอมของร้านให้ใช้ข้อมูลที่ลบตัวตนแล้วพัฒนาโมเดล (ใบ W06 · ตาราง LekhaAiConsent) — ค่าเริ่มต้น = ไม่ยินยอม
//
//   • เพิ่มแถวทุกครั้งที่เปลี่ยน (หลักฐานว่าใคร เมื่อไร ข้อความรุ่นไหน) · แถวล่าสุด = ค่าปัจจุบัน · อ่านไม่ได้ = ไม่ยินยอม
//   • 🔴 ทางเดียวที่โค้ดใต้ lekha/ จะแตะที่เก็บชุดฝึกเดิม (ai/dataset.ts · ai/secretary/learn.ts) ได้ คือผ่านไฟล์นี้ — วันนี้ยังไม่มีการเก็บใด ๆ (ข้อสอบ LAI-6.7)
import { prisma, tenantDb } from "@/lib/core/db";
import { ForbiddenError } from "@/lib/core/rbac";
import type { AiMemberActor } from "../actor";

const TRAINING = "TRAINING";
export type TrainingConsent = { granted: boolean; termsVersion: string | null };
const NONE: TrainingConsent = { granted: false, termsVersion: null };

/** ค่าความยินยอมปัจจุบันของร้าน */
export async function trainingConsentOf(tenantId: string): Promise<TrainingConsent> {
  try {
    const r = await tenantDb({ tenantId }).lekhaAiConsent.findFirst({ where: { kind: TRAINING }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { granted: true, termsVersion: true } });
    return r?.granted === true ? { granted: true, termsVersion: r.termsVersion } : NONE;
  } catch {
    return NONE;
  }
}

/** ให้/ถอนความยินยอม — เจ้าของร้านเท่านั้น */
export async function setTrainingConsent(actor: AiMemberActor, granted: boolean, termsVersion: string): Promise<TrainingConsent> {
  if (actor.membership.role !== "OWNER") throw new ForbiddenError({ module: "ai", action: "lekha_ai.training_consent.set" });
  if (!/^[\w.-]{1,40}$/.test(termsVersion)) throw new Error("รุ่นข้อความไม่ถูกต้อง");
  const cur = await trainingConsentOf(actor.tenantId);
  if (cur.granted === granted && (!granted || cur.termsVersion === termsVersion)) return cur;
  await prisma.$transaction([
    prisma.lekhaAiConsent.create({ data: { tenantId: actor.tenantId, kind: TRAINING, granted: granted === true, termsVersion, byUserId: actor.userId } }),
    prisma.auditLog.create({ data: { tenantId: actor.tenantId, actorType: "USER", actorId: actor.userId, action: "lekha_ai.training_consent.set", targetType: "LekhaAiConsent", before: { granted: cur.granted }, after: { granted: granted === true, termsVersion } } }),
  ]);
  return trainingConsentOf(actor.tenantId);
}

/** ระบบที่ไม่เข้าชุดฝึกเด็ดขาด (DESIGN 10.3): งานบุคคล/เงินเดือน · ปฏิทิน (ข้อจำกัดของ Google) · แชทลูกค้า */
const NEVER_SYSTEMS = ["HR", "PAYROLL", "CALENDAR", "CHAT"];

/**
 * รหัสแถวงานที่ใช้สร้างชุดฝึกได้: ร้านยินยอมตอนสั่ง **และ** ยังยินยอมอยู่ตอนนี้ · ไม่มีไฟล์/กล้อง · ไม่แตะระบบต้องห้าม · ข้อความยังอยู่
 *   คืนแค่รหัส — การลบตัวตนและการเก็บเป็นงานแยกหลังข้อความกฎหมายพร้อม
 */
export async function trainingTaskIds(tenantId: string, take = 100): Promise<string[]> {
  if (!(await trainingConsentOf(tenantId)).granted) return [];
  const rows = await tenantDb({ tenantId }).lekhaAiTask.findMany({
    where: { trainingConsent: true, wipedAt: null, commandText: { not: null }, fileCount: 0, source: { not: "CAMERA" }, status: "DONE", NOT: { systems: { hasSome: NEVER_SYSTEMS } } },
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(1, Math.floor(take) || 1), 1000),
    select: { id: true, screen: true },
  });
  return rows.filter((r) => !NEVER_SYSTEMS.includes(String((r.screen as { system?: unknown } | null)?.system ?? ""))).map((r) => r.id);
}
