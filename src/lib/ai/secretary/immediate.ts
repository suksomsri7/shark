// immediate.ts — สวิตช์ชั้นร้านของ "ให้ AI ทำทันที" (native B2c · CONTRACT 8.6 · ใบงาน B2 ข้อ 3.4)
//
// แพลตฟอร์มต้องอนุญาตร้านนี้ก่อน (`core/immediate-shops.ts`) · จากนั้นสองชั้น ขาดชั้นใด = ข้อเสนอ: (1) เจ้าของร้านเปิดรายระบบ = ที่นี่ (2) เจ้าของการเชื่อมเปิดของตัวเอง = `lib/oauth/immediate.ts`
// เก็บที่ `AiSystemAccess.level = "AUTO"` — ตัวอ่านเดิม (`getAccess`) แปลงเป็น DRAFT ⇒ โค้ดเก่า/ถอยรุ่น/จอเดิม = ข้อเสนอเสมอ
// 🔴 ตั้ง AUTO ได้ทางเดียว = `setImmediate` · ตั้งระดับอื่นจากจอเดิม = ปิดทำทันทีไปด้วย
// 🔴 ผู้อ่านที่ลงมือจริงมีได้รายเดียว (B2d) และต้องใช้ `liveImmediateModules` — ห้ามอ่านคอลัมน์เอง

import { prisma, tenantDb } from "@/lib/core/db";
import { ownAiEnabled } from "@/lib/core/own-ai"; // Q5 (รวม B2) ▸ คำตามสวิตช์ ◂
import type { ApiOp } from "@/lib/api/op";
import { ApiError } from "@/lib/api/respond";
import type { RiskTable } from "@/lib/api/risk";
import { allowedImmediateSystems } from "@/lib/core/immediate-shops";
import { shownStaffName } from "@/lib/core/staff-name";
import { lockedMember } from "@/lib/oauth/revoke";
import { defaultLevelOf, isAiModule, moduleLabel } from "./access-rules";

/** ชื่อผู้ช่วยในข้อความ — สวิตช์ AI ของเราปิด = ผู้ที่ทำคือ AI ที่ร้านเชื่อมเอง (Q5) */
const aiName = (): string => (ownAiEnabled() ? "เลขา" : " AI ภายนอก ");
const draftName = (): string => (ownAiEnabled() ? "ร่างให้อนุมัติ" : "เสนอให้ยืนยัน"); // ป้ายเดียวกับหน้าสิทธิ์ต่อระบบ (access-rules.ts)

type ModuleRisk = { ops: readonly ApiOp[]; table: RiskTable };

/** ระบบที่มีทะเบียนคำสั่ง + ตารางชั้น — นอกนี้ทำทันทีไม่ได้เลย */
const RISK_OF: Readonly<Record<string, () => Promise<ModuleRisk>>> = {
  kanban: async () => ({ ops: (await import("@/lib/modules/kanban/api/registry")).KANBAN_OPS, table: (await import("@/lib/modules/kanban/api/risk-tiers")).KANBAN_RISK }),
  member: async () => ({ ops: (await import("@/lib/modules/member/api/registry")).MEMBER_OPS, table: (await import("@/lib/modules/member/api/risk-tiers")).MEMBER_RISK }),
  crm: async () => ({ ops: (await import("@/lib/modules/crm")).crmApi.CRM_OPS, table: (await import("@/lib/modules/crm")).crmApi.CRM_RISK }),
  account: async () => ({ ops: (await import("@/lib/modules/account/api/registry")).ACCOUNT_OPS, table: (await import("@/lib/modules/account/api/risk-tiers")).ACCOUNT_RISK }),
};

const NOT_READY_TH = "ระบบนี้ยังเปิดให้ AI ทำทันทีไม่ได้ — ทีมงานยังตรวจความปลอดภัยไม่ครบ ตอนนี้ทุกงานยังเป็นข้อเสนอให้คุณกดยืนยัน";

const NOT_ALLOWED_TH = "ร้านนี้ยังไม่ได้เปิดให้ AI ทำทันที — ตอนนี้ทุกงานยังเป็นข้อเสนอให้คุณกดยืนยัน";

/** ชื่อคำสั่งที่ทำทันทีได้ของระบบ · [] = ยังไม่พร้อม */
async function immediateCommands(module: string): Promise<string[]> {
  const load = Object.hasOwn(RISK_OF, module) ? RISK_OF[module] : undefined;
  if (!load) return [];
  const { ops, table } = await load();
  return table.immediateReady === null ? [] : ops.filter((o) => Object.hasOwn(table.rows, o.id) && table.rows[o.id]!.immediate).map((o) => o.label);
}

const conflict = (th: string, en: string) => new ApiError(409, "state_conflict", th, en);
const isDuplicate = (e: unknown): boolean => (e as { code?: string } | null)?.code === "P2002";

/**
 * เปิด/ปิดทำทันทีของระบบหนึ่ง — เจ้าของร้านเท่านั้น (อ่าน Membership จากฐาน ไม่เชื่อผู้เรียก) · audit อยู่ในธุรกรรมเดียวกับการเปลี่ยน
 * เปิดได้เมื่อระบบพร้อมและระดับเดิม = "ร่างให้อนุมัติ" — สวิตช์นี้ไม่ยกระบบที่ตั้งปิด/ดูอย่างเดียวขึ้นมา
 */
export async function setImmediate(tenantId: string, userId: string, module: string, on: boolean): Promise<{ module: string; enabled: boolean }> {
  if (!isAiModule(module) || !Object.hasOwn(RISK_OF, module)) throw new ApiError(422, "validation", "ระบบนี้ไม่มีคำสั่งที่ให้ AI ทำทันทีได้", "This system does not support immediate actions.");
  const ownerOnly = () => new ApiError(403, "forbidden", "เปิดหรือปิดได้เฉพาะเจ้าของร้าน", "Only the shop owner can change this switch.");
  const m = userId ? await prisma.membership.findUnique({ where: { userId_tenantId: { userId, tenantId } }, select: { role: true, acceptedAt: true } }) : null;
  if (m?.role !== "OWNER" || !m.acceptedAt) throw ownerOnly();
  if (on && (await immediateCommands(module)).length === 0) throw conflict(NOT_READY_TH, "This system is not ready for immediate actions yet.");
  if (on && (await allowedImmediateSystems(prisma, tenantId, module)).length === 0) throw conflict(NOT_ALLOWED_TH, "Immediate actions are not available for this shop yet.");

  try {
    await prisma.$transaction(async (tx) => {
      // B2-R2 (F5): ตรวจซ้ำพร้อมล็อกแถวสมาชิก — ถูกลดบทบาทสวนกัน = ฝั่งนั้นรอแล้วล้างค่าที่เพิ่งเปิด
      if ((await lockedMember(tx, tenantId, userId)) !== "OWNER") throw ownerOnly();
      const row = await tx.aiSystemAccess.findUnique({ where: { tenantId_module: { tenantId, module } }, select: { level: true, setById: true } });
      const was = row?.level ?? defaultLevelOf(module);
      if (on ? was === "AUTO" && row?.setById === userId : was !== "AUTO") return;
      if (on && was !== "DRAFT" && was !== "AUTO") {
        throw conflict(`ระบบ${moduleLabel(module)}ตั้งไว้ให้${aiName()}ใช้ไม่ได้หรือดูได้อย่างเดียว — ปรับเป็น "${draftName()}" ก่อนแล้วค่อยเปิดทำทันที`, "The access level of this system must be DRAFT first.");
      }
      const next = { level: on ? "AUTO" : "DRAFT", setById: userId };
      if (!row) await tx.aiSystemAccess.create({ data: { tenantId, module, ...next } });
      // เงื่อนไขระดับเดิมอยู่ในคำสั่งเขียน: มีคนตั้งปิด/ดูอย่างเดียวแทรกระหว่างนี้ = ไม่ทับ
      else if ((await tx.aiSystemAccess.updateMany({ where: { tenantId, module, level: was }, data: next })).count !== 1) {
        throw conflict("มีคนเปลี่ยนการตั้งค่านี้พร้อมกัน — เปิดดูใหม่แล้วลองอีกครั้ง", "The setting changed at the same time. Read it again.");
      }
      await tx.auditLog.create({
        data: {
          tenantId, actorType: "USER", actorId: userId, action: "ai.immediate.system.set", targetType: "AiSystemAccess", targetId: module,
          before: { enabled: was === "AUTO", level: was, setById: row?.setById ?? null }, after: { enabled: on, level: next.level },
        },
      });
    });
  } catch (e) {
    if (isDuplicate(e)) throw conflict("มีคนเปลี่ยนการตั้งค่านี้พร้อมกัน — เปิดดูใหม่แล้วลองอีกครั้ง", "The setting changed at the same time. Read it again.");
    throw e;
  }
  return { module, enabled: on };
}

/** ระบบที่สวิตช์ชั้นร้านมีผล **ตอนนี้** — คนที่เปิดต้องยังเป็นเจ้าของร้าน (ถูกลดบทบาท/ออกจากร้าน = ปิดเอง) */
export async function liveImmediateModules(tenantId: string): Promise<ReadonlySet<string>> {
  const rows = await tenantDb({ tenantId }).aiSystemAccess.findMany({ where: { level: "AUTO" }, select: { module: true, setById: true } });
  if (rows.length === 0) return new Set();
  const owners = await prisma.membership.findMany({ where: { tenantId, role: "OWNER", acceptedAt: { not: null }, userId: { in: rows.map((r) => r.setById ?? "") } }, select: { userId: true } });
  return new Set(rows.filter((r) => owners.some((o) => o.userId === r.setById)).map((r) => r.module));
}

export type ImmediateRow = { module: string; label: string; enabled: boolean; ready: boolean; reason: string; commands: string[]; setBy: string | null; setAt: string | null };

/** ข้อมูลจอตั้งค่า: ระบบที่ร้านเปิดใช้ + ทำทันทีเปิดอยู่ไหม + ทำอะไรได้เองบ้าง */
export async function immediateView(tenantId: string): Promise<ImmediateRow[]> {
  const db = tenantDb({ tenantId });
  const [systems, rows, live] = await Promise.all([
    db.appSystem.findMany({ where: { active: true }, select: { type: true } }),
    db.aiSystemAccess.findMany({ select: { module: true, level: true, setById: true, updatedAt: true } }),
    liveImmediateModules(tenantId),
  ]);
  const open = new Set(systems.map((s) => String(s.type).toLowerCase()));
  const names = new Map((await prisma.user.findMany({ where: { id: { in: rows.filter((r) => r.level === "AUTO").map((r) => r.setById ?? "") } }, select: { id: true, name: true } })).map((u) => [u.id, shownStaffName(u.name, "เจ้าของร้าน")])); // B2-R2 (F8): ห้ามส่งอีเมล
  return Promise.all(
    Object.keys(RISK_OF).filter((m) => open.has(m)).map(async (module): Promise<ImmediateRow> => {
      const row = rows.find((r) => r.module === module);
      const level = row?.level ?? defaultLevelOf(module as Parameters<typeof defaultLevelOf>[0]);
      const commands = await immediateCommands(module);
      const auto = level === "AUTO";
      const allowed = (await allowedImmediateSystems(prisma, tenantId, module)).length > 0;
      const enabled = auto && allowed && live.has(module);
      const reason = commands.length === 0 ? NOT_READY_TH
        : !allowed ? NOT_ALLOWED_TH
        : auto && !enabled ? "คนที่เปิดไว้ไม่ได้เป็นเจ้าของร้านแล้ว — เจ้าของร้านปัจจุบันต้องเปิดใหม่"
        : !auto && level !== "DRAFT" ? `ระบบนี้ตั้งไว้ให้${aiName()}ใช้ไม่ได้หรือดูได้อย่างเดียว — ปรับเป็น${draftName()}ก่อน`
        : "";
      return { module, label: moduleLabel(module), enabled, ready: commands.length > 0 && allowed, reason, commands, setBy: auto ? (names.get(row?.setById ?? "") ?? null) : null, setAt: auto && row ? row.updatedAt.toISOString() : null };
    }),
  );
}
