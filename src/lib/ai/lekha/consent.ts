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
export async function setTrainingConsent(actor: AiMemberActor, granted: boolean, terms?: string): Promise<TrainingConsent> {
  if (actor.membership.role !== "OWNER") throw new ForbiddenError({ module: "ai", action: "lekha_ai.training_consent.set" });
  // ให้ = ต้องรู้ว่าตกลงข้อความรุ่นไหน · ถอน = ทำได้เสมอ ไม่ติดเรื่องรุ่น
  const valid = typeof terms === "string" && /^[\w.-]{1,40}$/.test(terms) ? terms : null;
  if (granted === true && !valid) throw new Error("รุ่นข้อความไม่ถูกต้อง");
  const { tenantId } = actor;
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`lekha-ai-consent:${tenantId}`}, 0))`;
    // อ่านในธุรกรรมและโยนเมื่อล้ม — ใช้ตัวอ่านที่กลืนเป็น "ไม่ยินยอม" ไม่ได้ (การถอนจะถูกมองว่าไม่มีอะไรต้องทำ)
    const cur = await tx.lekhaAiConsent.findFirst({ where: { tenantId, kind: TRAINING }, orderBy: LATEST, select: { granted: true, termsVersion: true, createdAt: true } });
    const termsVersion = valid ?? cur?.termsVersion ?? "-";
    if (granted === true && cur?.granted && cur.termsVersion === termsVersion) return { granted: true, termsVersion };
    const createdAt = new Date(Math.max(Date.now(), (cur?.createdAt.getTime() ?? 0) + 1)); // แถวใหม่ต้องใหม่กว่าเสมอ
    await tx.lekhaAiConsent.create({ data: { tenantId, kind: TRAINING, granted: granted === true, termsVersion, byUserId: actor.userId, createdAt } });
    if (granted !== true) await tx.lekhaAiTask.updateMany({ where: { tenantId, trainingConsent: true }, data: { trainingConsent: false } });
    await tx.auditLog.create({ data: { tenantId, actorType: "USER", actorId: actor.userId, action: "lekha_ai.training_consent.set", targetType: "LekhaAiConsent", before: { granted: cur?.granted ?? false }, after: { granted: granted === true, termsVersion } } });
    return granted === true ? { granted: true, termsVersion } : NONE;
  });
}

/**
 * ใช้ฝึกได้เฉพาะงานที่ทุกบริบทอยู่ในรายการนี้ — ไม่รู้จัก/ไม่ได้บอก = ไม่ใช้ (จอหรือระบบใหม่ต้องมีคนตัดสินก่อนจึงเพิ่ม)
 *   ไม่อยู่ในรายการโดยตั้งใจ (DESIGN 10.3): แชทลูกค้า (customers · CHAT) · งานบุคคล/พนักงาน (HR · secretary/staff · STAFF) · ปฏิทิน (secretary/calendar · CAL_DAY ข้อจำกัดของ Google) · ประชุม
 */
const TRAIN_SYSTEMS = new Set(["KANBAN", "CRM", "MEMBER", "POINT", "REWARD", "COUPON", "POS", "ACCOUNT", "INVENTORY", "MARKETING", "BOOKING"]);
/** คำแรกของที่อยู่จอ · "index" = หน้าเว็บของระบบในแอป (ต้องบอกระบบด้วย) */
const TRAIN_ROUTES = new Set(["kanban", "crm", "member", "members", "account", "pos", "point", "reward", "coupon", "inventory", "marketing", "index"]);
const TRAIN_FOCUS = new Set(["KANBAN_CARD", "KANBAN_BOARD", "KANBAN_COLUMN", "KANBAN_CHECKLIST", "KANBAN_CHECKLIST_ITEM", "CRM_CONTACT", "CRM_DEAL", "CRM_COMPANY", "MEMBER", "BOOKING_APPT", "ACCOUNT_DOC"]);

function contextTrainable(t: { screen: unknown; focus: unknown; systems: string[] }): boolean {
  const { route, system } = (t.screen ?? {}) as { route?: unknown; system?: unknown };
  const zone = typeof route === "string" ? route.split("/")[0]! : "";
  if (!TRAIN_ROUTES.has(zone) || (zone === "index" && !system)) return false;
  if (system !== null && system !== undefined && !TRAIN_SYSTEMS.has(String(system))) return false;
  if (!t.systems.length || !t.systems.every((s) => TRAIN_SYSTEMS.has(s))) return false;
  return Array.isArray(t.focus) && t.focus.every((f) => TRAIN_FOCUS.has(String((f as { type?: unknown } | null)?.type)));
}

const PAGE = 500;
const MAX_PAGES = 20;
/**
 * รหัสแถวงานที่ใช้สร้างชุดฝึกได้: สั่งหลังการยินยอมครั้งปัจจุบัน ใต้ข้อความรุ่นปัจจุบัน · ไม่มีไฟล์/กล้อง · ข้อความยังอยู่ · บริบททุกอย่างอยู่ในรายการอนุญาต
 *   คืนแค่รหัส — การลบตัวตนและการเก็บเป็นงานแยกหลังข้อความกฎหมายพร้อม และต้องตรวจความยินยอมซ้ำตอนเก็บจริง
 */
export async function trainingTaskIds(tenantId: string, take = 100): Promise<string[]> {
  const db = tenantDb({ tenantId });
  const cur = await db.lekhaAiConsent.findFirst({ where: { kind: TRAINING }, orderBy: LATEST, select: { granted: true, termsVersion: true, createdAt: true } });
  if (!cur?.granted) return [];
  const want = Math.min(Math.max(1, Math.floor(take) || 1), 1000);
  const out: string[] = [];
  for (let page = 0; page < MAX_PAGES && out.length < want; page++) {
    const rows = await db.lekhaAiTask.findMany({
      where: { trainingConsent: true, wipedAt: null, commandText: { not: null }, fileCount: 0, source: { not: "CAMERA" }, status: "DONE", consentVersion: cur.termsVersion, createdAt: { gte: cur.createdAt }, systems: { isEmpty: false } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: page * PAGE,
      take: PAGE,
      select: { id: true, screen: true, focus: true, systems: true },
    });
    out.push(...rows.filter(contextTrainable).map((r) => r.id));
    if (rows.length < PAGE) break;
  }
  return out.slice(0, want);
}
