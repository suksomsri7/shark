// pdpa.ts — PDPA: export ข้อมูลร้าน + ขอลบร้าน + purge หลัง 30 วัน (WO-0042)
// อยู่ระดับ platform → ใช้ prisma ตรงได้ (กวาด/ลบข้ามหลายร้านในรอบ cron เดียว)
// 🔴 กติกาเหล็ก: ทุก query ในไฟล์นี้กรอง { tenantId } เท่านั้น — ห้ามลบข้ามร้านเด็ดขาด
//    (sweepPendingDeletes ลบร้าน A ต้องไม่แตะข้อมูลร้าน B)

import { prisma } from "@/lib/core/db";
import { logOps } from "@/lib/core/ops";
import { registeredModels, scopeOf } from "@/lib/core/scope";
import { isMissingTable } from "./missing-table";

// delegate แบบหลวม ๆ สำหรับเข้าถึง model ด้วยชื่อ dynamic
type ModelDelegate = {
  findMany: (a: unknown) => Promise<Record<string, unknown>[]>;
  deleteMany: (a: unknown) => Promise<{ count: number }>;
};
const client = prisma as unknown as Record<string, ModelDelegate>;

// ชื่อ model (PascalCase) → client key (ตัวแรกเล็ก) — เช่น "AppNotification" → "appNotification"
const clientKey = (model: string): string => model.charAt(0).toLowerCase() + model.slice(1);

// ทุก model ที่ผูก tenant จริง (axis tenant/unit/system มี tenantId ทุกตัว)
// ข้าม global (Tenant/User/Session/Membership/…) + platform (backoffice)
function tenantScopedModels(): string[] {
  return registeredModels().filter((m) => {
    const a = scopeOf(m).axis;
    return a === "tenant" || a === "unit" || a === "system";
  });
}

const DAY_MS = 86_400_000;

// ─────────────────────────────────────────────────────────────
// EXPORT — ดึงข้อมูลทุกตารางของร้านเป็น JSON (PDPA data portability)
// โครง: { exportedAt, tenantId, data: { <ModelName>: rows[] } }
// วนทะเบียน scope → findMany({ where: { tenantId } }) ต่อ model → ไม่มีข้อมูลร้านอื่นปน
// ─────────────────────────────────────────────────────────────
// CAL1.1 ▸ R-CAL-33 (M4): ข้อมูลส่วนตัวของพนักงานที่มี tenantId แต่ร้านห้ามเห็น — ไม่อยู่ใน export ของร้าน
//   (purge ร้านยังลบตามปกติ · ลบบัญชี = deleteUserTraces) · CalLink/CalExternalEvent เป็นแกน global อยู่แล้ว (ไม่ถูกวน) ◂
// Lekha AI (W06) ▸ แถวงานมีข้อความที่พนักงานถาม ซึ่งเจ้าของร้านไม่เห็น (คำตอบเจ้าของ 30 ธ.ค.) ⇒ ไม่อยู่ใน export ของร้านเช่นกัน · purge ร้านยังลบ ◂
const STAFF_QUESTION_MODELS: readonly string[] = ["LekhaAiTask"];
export const PERSONAL_MODELS: readonly string[] = ["CalItem", "CalPref", "CalRoomCard", "CalTravelRule", "CalTravelDismissal"];

// audit 1214 POST ▸ แถวของร้านมีคอลัมน์ BigInt (เช่น Customer.spent12mSatang · f3c0f49da) ⇒ JSON.stringify เดิมโยน "Do not know how to serialize a BigInt"
//   ทั้ง export ล้ม · แปลงทุก BigInt เป็นสตริงทศนิยม (ไม่เสียความแม่นยำ — แบบเดียวกับ export ของ CRM `crm/privacy.ts` jsonClean/cell) ·
//   ใช้กับทุกที่ในไฟล์นี้ที่แปลงแถวเป็น JSON ⇒ คอลัมน์ BigInt ที่เพิ่มในอนาคตไม่ทำให้ล้มอีก ◂
export const pdpaJsonReplacer = (_key: string, v: unknown): unknown => (typeof v === "bigint" ? v.toString() : v);

// Lekha AI (W01) ▸ ใครในทีมแพลตฟอร์มสั่งเปิด/พัก และเหตุผลภายใน = ข้อมูลของเรา ไม่ใช่ของร้าน (openedBy ก็มาจาก --by ของสคริปต์) · สถานะ เวลา รุ่นข้อความยังส่งออก ◂
const PLATFORM_STAFF_FIELDS = ["allowedBy", "openedBy", "pausedBy", "pauseReason", "by", "reason"];
function withoutPlatformStaff(model: string, row: Record<string, unknown>): Record<string, unknown> {
  const cut = (v: unknown): unknown => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([k]) => !PLATFORM_STAFF_FIELDS.includes(k))) : v);
  if (model === "LekhaAiShop") return Object.fromEntries(Object.entries(row).filter(([k]) => !PLATFORM_STAFF_FIELDS.includes(k)));
  if (model === "AuditLog" && row.action === "platform.lekha_ai.set") return { ...row, before: cut(row.before), after: cut(row.after) };
  return row;
}

export async function exportTenantData(tenantId: string): Promise<string> {
  const data: Record<string, unknown[]> = {};
  for (const model of tenantScopedModels().filter((m) => !PERSONAL_MODELS.includes(m) && !STAFF_QUESTION_MODELS.includes(m))) {
    try {
      const rows = await client[clientKey(model)].findMany({ where: { tenantId } });
      if (rows.length > 0) data[model] = rows.map((r) => withoutPlatformStaff(model, r)); // เก็บเฉพาะตารางที่มีข้อมูลจริง (export กระชับ)
    } catch {
      // ตารางที่ query ไม่ได้ (เช่นยังไม่ migrate) → ข้าม ไม่ให้ทั้ง export ล้ม
    }
  }
  return JSON.stringify({ exportedAt: new Date().toISOString(), tenantId, data }, pdpaJsonReplacer, 2); // audit 1214 POST ◂
}

// ─────────────────────────────────────────────────────────────
// REQUEST / CANCEL — สลับสถานะร้าน (ฝั่งร้าน OWNER เรียกผ่าน action; service ไม่เช็ค role)
// ─────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────
// ACC T4.5 (K2) ▸ log การลบร้าน — ตาราง TenantDeletionLog (ไม่มี FK · อยู่ต่อหลังร้านถูกลบ · trigger กันแก้/ลบ)
//   ล้มห้ามทำให้การกระทำหลักล้ม (กลืน error เหมือน writeAudit) ◂
// ─────────────────────────────────────────────────────────────
export type TenantDeletionEvent = "REQUESTED" | "CANCELLED" | "EXPORTED" | "PURGED" | "PURGE_FAILED";

export async function logTenantDeletion(tenantId: string, event: TenantDeletionEvent, actorUserId: string | null, detail?: Record<string, unknown>): Promise<void> {
  try {
    const t = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { name: true, slug: true } });
    await prisma.tenantDeletionLog.create({
      // audit 1214 POST ▸ detail ผ่าน pdpaJsonReplacer ก่อนลง Json (BigInt ในสรุปการส่งออก/สมุด จะไม่ทำให้ log หายเงียบ) ◂
      data: { tenantId, tenantName: t?.name ?? String(detail?.tenantName ?? ""), tenantSlug: t?.slug ?? String(detail?.tenantSlug ?? ""), event, actorUserId, detail: (detail ? JSON.parse(JSON.stringify(detail, pdpaJsonReplacer)) : undefined) as never },
    });
  } catch {
    /* log ล้มห้ามทำให้การลบ/ยกเลิกล้ม */
  }
}

/** log การลบของร้านหนึ่ง (เก่า → ใหม่) — หน้าความเป็นส่วนตัว + ข้อสอบ */
export async function listTenantDeletionLog(tenantId: string) {
  return prisma.tenantDeletionLog.findMany({ where: { tenantId }, orderBy: { createdAt: "asc" } });
}

// ACTIVE → PENDING_DELETE + ประทับเวลา (เริ่มนับถอยหลัง 30 วัน)
//   ACC T4.5 ▸ `actor` (ไม่ส่ง = ระบบ) + `detail` (คำเตือนที่กดยืนยัน · สมุดที่ส่งออกแล้ว) ลง log การลบ ◂
export async function requestTenantDeletion(tenantId: string, actor: { userId?: string | null; detail?: Record<string, unknown> } = {}): Promise<boolean> {
  const res = await prisma.tenant.updateMany({
    where: { id: tenantId, status: "ACTIVE" },
    data: { status: "PENDING_DELETE", deleteRequestedAt: new Date() },
  });
  if (res.count > 0) await logTenantDeletion(tenantId, "REQUESTED", actor.userId ?? null, { graceDays: 30, ...(actor.detail ?? {}) });
  return res.count > 0;
}

// PENDING_DELETE → ACTIVE + ล้างเวลา (ยกเลิกก่อนครบกำหนด)
export async function cancelTenantDeletion(tenantId: string, actorUserId: string | null = null): Promise<boolean> {
  const res = await prisma.tenant.updateMany({
    where: { id: tenantId, status: "PENDING_DELETE" },
    data: { status: "ACTIVE", deleteRequestedAt: null },
  });
  if (res.count > 0) await logTenantDeletion(tenantId, "CANCELLED", actorUserId); // ACC T4.5 ◂
  return res.count > 0;
}

// ─────────────────────────────────────────────────────────────
// PURGE — ลบข้อมูลร้าน 1 ร้านให้หมดเกลี้ยง (children-first ผ่านการวนซ้ำ)
// FK ชน (ลบ parent ก่อน child) = catch แล้วเก็บไว้รอบถัดไป · สูงสุด 5 รอบ
// 🔴 ทุก deleteMany กรอง { tenantId } เท่านั้น — ไม่มีทางลบข้ามร้าน
// ─────────────────────────────────────────────────────────────
async function purgeTenantRows(tenantId: string): Promise<string[]> {
  let remaining = tenantScopedModels();
  for (let round = 0; round < 5 && remaining.length > 0; round++) {
    const failed: string[] = [];
    for (const model of remaining) {
      try {
        // ACC T4.4 ▸ ด่านฐานข้อมูลของสมุดรายวัน/AuditLog บัญชียอมลบเฉพาะธุรกรรมที่ประกาศว่า "ลบร้านนี้" (shark.ledger_purge = tenantId · SET LOCAL) —
        //   ตารางอื่นไม่สนค่านี้ · ห่อทุกตารางแบบเดียวกัน (ลบเท่าเดิม ไม่เร็วขึ้น ไม่มากขึ้น) ◂
        await prisma.$transaction(async (tx) => {
          await tx.$executeRaw`SELECT set_config('shark.ledger_purge', ${tenantId}, true)`;
          await (tx as unknown as Record<string, ModelDelegate>)[clientKey(model)].deleteMany({ where: { tenantId } });
        });
      } catch (e) {
        // เฉพาะตารางของ Lekha AI (โค้ดขึ้นก่อน migration ได้): ยังไม่มี = ไม่มีอะไรให้ลบ · ตารางอื่นหาย = ผิดปกติ ⇒ PURGE_FAILED ตามเดิม
        if (model.startsWith("LekhaAi") && isMissingTable(e, model)) {
          await logOps("WARN", "pdpa", `ลบร้าน: ข้ามตาราง ${model} เพราะยังไม่มีในฐาน`, { tenantId }).catch(() => {});
          continue;
        }
        failed.push(model); // ติด FK — child ยังไม่ถูกลบ → รอรอบถัดไป
      }
    }
    if (failed.length === remaining.length) break; // ไม่คืบในรอบนี้ → หยุด (กันวนเปล่า)
    remaining = failed;
  }
  return remaining; // ควรว่าง — ถ้าเหลือ = ยังลบไม่หมด (จะไม่ลบ Tenant รอบนี้)
}

// tenant PENDING_DELETE ที่ deleteRequestedAt < now-graceDays → ลบจริงทุกตาราง + Tenant
// คืนจำนวนร้านที่ลบสำเร็จ · idempotent (รันซ้ำ = 0 เพราะร้านหายไปแล้ว)
export async function sweepPendingDeletes(now: Date = new Date(), graceDays = 30): Promise<number> {
  const cutoff = new Date(now.getTime() - graceDays * DAY_MS);
  const due = await prisma.tenant.findMany({
    where: { status: "PENDING_DELETE", deleteRequestedAt: { not: null, lt: cutoff } },
    select: { id: true },
  });

  let purged = 0;
  for (const { id: tenantId } of due) {
    const who = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { name: true, slug: true, deleteRequestedAt: true } }); // ACC T4.5 ▸ ชื่อร้านลง log ก่อนแถวหาย ◂
    try {
      // CRM C5.4-N ▸ ลำดับเลขที่ใบสำคัญ (SEQUENCE ต่อระบบบัญชี · ตั้งชื่อตาม systemId) ไม่มี tenantId ⇒ ต้องลบเอง ก่อนแถว AppSystem หาย
      //   (DROP SEQUENCE IF EXISTS · รันซ้ำได้ · ล้ม = ไม่หยุดการลบร้าน — เหลือแค่ลำดับกำพร้าที่ไม่มีใครอ้าง) ◂
      const accountSystems = await prisma.appSystem.findMany({ where: { tenantId, type: "ACCOUNT" }, select: { id: true } });
      for (const sys of accountSystems)
        await prisma.$executeRawUnsafe(`SELECT account_jno_drop($1)`, sys.id).catch(() => undefined);
      // 1) ลบข้อมูลทุกตารางของร้าน (children-first วนซ้ำ)
      const leftover = await purgeTenantRows(tenantId);
      if (leftover.length > 0) {
        await logTenantDeletion(tenantId, "PURGE_FAILED", null, { leftover: leftover.slice(0, 50) }); // ACC T4.5 ◂
        continue; // ยังลบไม่หมด → ทิ้งไว้รอบหน้า ไม่ลบ Tenant
      }

      // 2) ล้าง session ของสมาชิกที่มีร้านนี้ร้านเดียว (บังคับ re-auth · ไม่แตะคนหลายร้าน)
      const memberships = await prisma.membership.findMany({
        where: { tenantId },
        select: { userId: true },
      });
      const userIds = [...new Set(memberships.map((m) => m.userId))];
      for (const userId of userIds) {
        const otherTenants = await prisma.membership.count({
          where: { userId, tenantId: { not: tenantId } },
        });
        if (otherTenants === 0) await prisma.session.deleteMany({ where: { userId } });
      }

      // 3) ลบ Membership ของร้าน แล้วลบ Tenant เป็นลำดับสุดท้าย
      await prisma.membership.deleteMany({ where: { tenantId } });
      await prisma.tenant.delete({ where: { id: tenantId } });
      purged++;
      // ACC T4.5 ▸ แถวร้านหายแล้ว ⇒ ส่งชื่อ/slug ที่จำไว้ ◂
      await logTenantDeletion(tenantId, "PURGED", null, { tenantName: who?.name ?? "", tenantSlug: who?.slug ?? "", requestedAt: who?.deleteRequestedAt?.toISOString() ?? null });
    } catch {
      // ร้านนี้ลบไม่สำเร็จ (FK ค้าง/ชนกันชั่วคราว) → ข้าม รอบถัดไปค่อยลองใหม่ (idempotent)
    }
  }
  return purged;
}
