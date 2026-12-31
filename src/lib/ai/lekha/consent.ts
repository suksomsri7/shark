// consent.ts — ความยินยอมของร้านให้ใช้ข้อมูลที่ลบตัวตนแล้วพัฒนาโมเดล (ใบ W06 · ตาราง LekhaAiConsent) — ค่าเริ่มต้น = ไม่ยินยอม
//
//   • เพิ่มแถวทุกครั้งที่เปลี่ยน (หลักฐานว่าใคร เมื่อไร ข้อความรุ่นไหน) · แถวล่าสุด = ค่าปัจจุบัน · อ่านไม่ได้ = ไม่ยินยอม
//   • 🔴 ทางเดียวที่โค้ดใต้ lekha/ จะแตะที่เก็บชุดฝึกเดิม (ai/dataset.ts · ai/secretary/learn.ts) ได้ คือผ่านไฟล์นี้ — วันนี้ยังไม่มีการเก็บใด ๆ (ข้อสอบ LAI-6.7)
import type { Prisma } from "@prisma/client";
import { prisma, tenantDb } from "@/lib/core/db";
import { logOps } from "@/lib/core/ops";
import { ForbiddenError } from "@/lib/core/rbac";
import type { AiMemberActor } from "../actor";
import { routeWords } from "./screen";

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

/** ให้/ถอนความยินยอม — เจ้าของร้านเท่านั้น · ถอน = เขียนแถวเสมอ (มีผลทันที) แล้วค่อยปลดธงงานเก่า · ล้ม = โยน (ห้ามตอบสำเร็จโดยไม่ได้เขียน) */
export async function setTrainingConsent(actor: AiMemberActor, granted: boolean, terms?: string): Promise<TrainingConsent> {
  if (actor.membership.role !== "OWNER") throw new ForbiddenError({ module: "ai", action: "lekha_ai.training_consent.set" });
  // ให้ = ต้องรู้ว่าตกลงข้อความรุ่นไหน · ถอน = ทำได้เสมอ ไม่ติดเรื่องรุ่น
  const valid = typeof terms === "string" && /^[\w.-]{1,40}$/.test(terms) ? terms : null;
  if (granted === true && !valid) throw new Error("รุ่นข้อความไม่ถูกต้อง");
  const { tenantId } = actor;
  const out = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`lekha-ai-consent:${tenantId}`}, 0))`;
    // อ่านในธุรกรรมและโยนเมื่อล้ม — ใช้ตัวอ่านที่กลืนเป็น "ไม่ยินยอม" ไม่ได้ (การถอนจะถูกมองว่าไม่มีอะไรต้องทำ)
    const cur = await tx.lekhaAiConsent.findFirst({ where: { tenantId, kind: TRAINING }, orderBy: LATEST, select: { granted: true, termsVersion: true, createdAt: true } });
    const termsVersion = valid ?? cur?.termsVersion ?? "-";
    if (granted === true && cur?.granted && cur.termsVersion === termsVersion) return { granted: true, termsVersion, at: null };
    const createdAt = new Date(Math.max(Date.now(), (cur?.createdAt.getTime() ?? 0) + 1)); // แถวใหม่ต้องใหม่กว่าเสมอ
    await tx.lekhaAiConsent.create({ data: { tenantId, kind: TRAINING, granted: granted === true, termsVersion, byUserId: actor.userId, createdAt } });
    await tx.auditLog.create({ data: { tenantId, actorType: "USER", actorId: actor.userId, action: "lekha_ai.training_consent.set", targetType: "LekhaAiConsent", before: { granted: cur?.granted ?? false }, after: { granted: granted === true, termsVersion } } });
    return granted === true ? { granted: true, termsVersion, at: null } : { ...NONE, at: createdAt };
  });
  if (out.at) await releaseOldTasks(tenantId, out.at);
  return { granted: out.granted, termsVersion: out.termsVersion };
}

/**
 * ปลดธงของงานก่อนการถอน — ทีละชุดนอกธุรกรรมของการถอน (ร้านใหญ่ต้องถอนได้เสมอ) · เป็นการเก็บกวาดเท่านั้น:
 *   `trainingTaskIds` ปฏิเสธจากแถวถอนล่าสุดและเวลาของการยินยอมอยู่แล้ว ⇒ ล้ม = เตือน ไม่โยน
 */
async function releaseOldTasks(tenantId: string, until: Date): Promise<void> {
  try {
    for (;;) {
      const rows = await tenantDb({ tenantId }).lekhaAiTask.findMany({ where: { trainingConsent: true, createdAt: { lte: until } }, select: { id: true }, take: PAGE });
      if (!rows.length) return;
      await tenantDb({ tenantId }).lekhaAiTask.updateMany({ where: { id: { in: rows.map((x) => x.id) } }, data: { trainingConsent: false } });
      if (rows.length < PAGE) return;
    }
  } catch (e) {
    await logOps("WARN", "lekha-ai", "ถอนความยินยอมแล้ว แต่ปลดธงงานเก่าไม่ครบ", { tenantId, detail: e instanceof Error ? e.name : "unknown" }).catch(() => {});
  }
}

/**
 * ใช้ฝึกได้เฉพาะงานบนจอ native ของบอร์ดงานและคลัง ที่ทุกบริบทอยู่ในรายการนี้ — ไม่รู้จัก/ไม่ได้บอก = ไม่ใช้
 *   แคบโดยตั้งใจ (มติผู้คุม 31 ธ.ค.): CRM · สมาชิก · บัญชี · จอง · ขาย มีข้อมูลลูกค้า/เงินเดือนในคำสั่ง เปิดได้หลังมีตัวลบตัวตน + ผู้ตรวจ + เจ้าของตัดสิน
 *   🔴 หน้าเว็บในแอป ("index" + ชื่อระบบ) ใช้ไม่ได้ทุกระบบ: บอกไม่ได้ว่าอยู่หน้าไหน (เงินเดือน ค่าคอม จดหมายลูกค้า)
 */
const TRAIN_SYSTEMS = new Set(["KANBAN", "INVENTORY"]);
const TRAIN_ROUTES = new Set(["kanban", "inventory"]);
const TRAIN_FOCUS = new Set(["KANBAN_CARD", "KANBAN_BOARD", "KANBAN_COLUMN", "KANBAN_CHECKLIST", "KANBAN_CHECKLIST_ITEM"]);
const BANNED_WORDS = new Set(["customers", "chat", "staff", "hr", "payroll", "secretary", "team", "commissions", "emails", "members", "reports"]);
/**
 * เครื่องมือที่งานใช้ได้แล้วยังเข้าชุดฝึก — รายชื่อ ไม่ใช่รูปแบบชื่อ (เครื่องมือใหม่/ไม่รู้จัก = ไม่ใช้) · เฉพาะบอร์ดงานที่ทำกับตัวงาน และเปิดใช้แล้วในทะเบียน (LAI-6.7h)
 *   ไม่อยู่โดยตั้งใจ: มอบคน/สมาชิกบอร์ด/ภาระงาน/งานของฉัน (เรื่องพนักงาน) · ค้น/อ่าน/รายงาน/แก้หลายใบ (ดึงเนื้อการ์ดอื่น) · แก้ขั้นตอนย่อย (มอบคนได้) · สร้างจากแชท · เครื่องมือกลาง
 */
export const TRAIN_TOOLS: ReadonlySet<string> = new Set([
  "kanban_create_card", "kanban_update_card", "kanban_move_card", "kanban_complete_card", "kanban_set_due", "kanban_set_labels", "kanban_add_checklist",
]);
/** ที่อยู่จอมีคำต้องห้าม ณ ตำแหน่งใดก็ตาม — ผู้เรียก `startTask` ตรวจค่าดิบด้วย เพราะค่าที่เก็บถูกตัดเป็น [id] แล้ว */
export const hasBannedWord = (route: string | null | undefined): boolean => routeWords(route).some((w) => BANNED_WORDS.has(w));

function contextTrainable(t: { screen: unknown; focus: unknown; systems: string[]; tools: string[] }): boolean {
  const { route, system } = (t.screen ?? {}) as { route?: unknown; system?: unknown };
  if (typeof route !== "string" || !TRAIN_ROUTES.has(routeWords(route)[0] ?? "") || hasBannedWord(route)) return false;
  if (system !== null && system !== undefined && !TRAIN_SYSTEMS.has(String(system))) return false;
  if (!t.systems.length || !t.systems.every((s) => TRAIN_SYSTEMS.has(s))) return false;
  if (!t.tools.length || !t.tools.every((x) => TRAIN_TOOLS.has(x))) return false; // ไม่ได้จดเครื่องมือ = ไม่รู้ว่าทำอะไร
  return Array.isArray(t.focus) && t.focus.every((f) => TRAIN_FOCUS.has(String((f as { type?: unknown } | null)?.type)));
}

const PAGE = 500;
export type TrainingCursor = { at: Date; id: string };
/**
 * 🔴 ยังไม่มีผู้เรียก (ข้อสอบ LAI-6.7g แดงเมื่อมี) — ก่อนต่อใช้งาน: ต้องมีตัวลบตัวตน + ผู้ตรวจ + เจ้าของตัดสิน และผู้เก็บต้อง:
 *   (1) ตรวจความยินยอมของร้านซ้ำตอนเก็บจริง (2) ตอนดึงข้อความ อ่าน `trainingConsent` และ `wipedAt` **ของแถวนั้น** ซ้ำในคำสั่งเดียวกัน —
 *   รหัสที่ได้จากที่นี่อาจถูกปลดธง/ล้างเพราะคำขอลบข้อมูลไปแล้ว ความยินยอมของร้านอย่างเดียวไม่บอกเรื่องนี้
 *
 * รหัสแถวงานที่ใช้สร้างชุดฝึกได้ (ใหม่→เก่า): สั่งหลังการยินยอมครั้งปัจจุบัน ใต้ข้อความรุ่นปัจจุบัน · ไม่มีไฟล์/กล้อง · ข้อความยังอยู่ · บริบทผ่าน `contextTrainable`
 *   `next` ไม่ว่าง = ยังอ่านไม่หมด (ได้ครบ `take` หรือครบเพดานรอบ) ส่งกลับมาเป็น `after` เพื่ออ่านต่อ — ไม่หยุดเงียบ
 */
export async function trainingTaskIds(tenantId: string, take = 100, opts: { after?: TrainingCursor; maxPages?: number } = {}): Promise<{ ids: string[]; next: TrainingCursor | null }> {
  const db = tenantDb({ tenantId });
  const latest = () => db.lekhaAiConsent.findFirst({ where: { kind: TRAINING }, orderBy: LATEST, select: { id: true, granted: true, termsVersion: true, createdAt: true } });
  const cur = await latest();
  if (!cur?.granted) return { ids: [], next: null };
  // อ่านความยินยอมซ้ำก่อนคืนผล: เปลี่ยนระหว่างอ่าน (ถอน/ยินยอมใหม่) = ทิ้งทั้งหมด
  const give = async (next: TrainingCursor | null) => ((await latest())?.id === cur.id ? { ids, next } : { ids: [], next: null });
  const want = Math.min(Math.max(1, Math.floor(take) || 1), 1000);
  const ids: string[] = [];
  let at = opts.after ?? null;
  for (let page = 0; page < (opts.maxPages ?? 20); page++) {
    const rows = await db.lekhaAiTask.findMany({
      where: {
        trainingConsent: true, wipedAt: null, commandText: { not: null }, fileCount: 0, source: { not: "CAMERA" }, status: "DONE", consentVersion: cur.termsVersion, createdAt: { gte: cur.createdAt }, systems: { isEmpty: false },
        ...(at ? { OR: [{ createdAt: { lt: at.at } }, { createdAt: at.at, id: { lt: at.id } }] } : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: PAGE,
      select: { id: true, createdAt: true, screen: true, focus: true, systems: true, tools: true },
    });
    for (const r of rows) {
      at = { at: r.createdAt, id: r.id };
      if (contextTrainable(r) && ids.push(r.id) === want) return give(at);
    }
    if (rows.length < PAGE) return give(null);
  }
  return give(at);
}
