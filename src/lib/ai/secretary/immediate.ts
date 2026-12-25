// immediate.ts — สวิตช์ชั้นร้านของ "ให้ AI ทำทันที" (native B2c · CONTRACT 8.6 · ใบงาน B2 ข้อ 3.4)
//
// แพลตฟอร์มต้องอนุญาตร้านนี้ก่อน (`core/immediate-shops.ts`) · จากนั้นสองชั้น ขาดชั้นใด = ข้อเสนอ: (1) เจ้าของร้านเปิดรายระบบ = ที่นี่ (2) เจ้าของการเชื่อมเปิดของตัวเอง = `lib/oauth/immediate.ts`
// เก็บที่ `AiSystemAccess.level = "AUTO"` — ตัวอ่านเดิม (`getAccess`) แปลงเป็น DRAFT ⇒ โค้ดเก่า/ถอยรุ่น/จอเดิม = ข้อเสนอเสมอ
// 🔴 ตั้ง AUTO ได้ทางเดียว = `setImmediate` · ตั้งระดับอื่นจากจอเดิม = ปิดทำทันทีไปด้วย
// 🔴 ผู้อ่านที่ลงมือจริงมีได้รายเดียว (B2d) และต้องใช้ `liveImmediateModules` — ห้ามอ่านคอลัมน์เอง

import { prisma, tenantDb } from "@/lib/core/db";
import type { ApiOp } from "@/lib/api/op";
import { ApiError, nothingWritten } from "@/lib/api/respond";
import { declaredAtOnce, immediateSinceOf, type RiskTable } from "@/lib/api/risk";
import { allowedImmediateSystems } from "@/lib/core/immediate-shops";
import { lockedMember } from "@/lib/oauth/revoke";
import { defaultLevelOf, isAiModule, moduleLabel } from "./access-rules";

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

/** `id` = `<โมดูล>.<คำสั่ง>` — รหัสที่จอแสดงและส่งกลับตอนยินยอม */
type Command = { id: string; label: string; system: string; since: number };
/** ฉบับที่ส่งให้จอ */
export type ShownCommand = Omit<Command, "since">;
export const shownCommands = (commands: readonly Command[]): ShownCommand[] => commands.map(({ id, label, system }) => ({ id, label, system }));
/** คำสั่งที่ทำทันทีได้ของระบบตอนนี้ (เงื่อนไขเดียวกับตัวลงมือ: `declaredAtOnce`) · [] = ยังไม่พร้อม */
export async function immediateCommands(module: string): Promise<Command[]> {
  const load = Object.hasOwn(RISK_OF, module) ? RISK_OF[module] : undefined;
  if (!load) return [];
  const { ops, table } = await load();
  return ops.filter((o) => declaredAtOnce(table, o)).map((o) => ({ id: `${module}.${o.id}`, label: o.label, system: moduleLabel(module), since: immediateSinceOf(o)! }));
}
/** คำสั่งทำทันทีของทุกระบบ — ชั้นการเชื่อมใช้ผูกความยินยอม (B2-R6 B-3) */
export const allImmediateCommands = async (): Promise<Command[]> => (await Promise.all(Object.keys(RISK_OF).map(immediateCommands))).flat();
/** คำสั่งที่เพิ่มเข้ามาหลังเวลาที่ยินยอม = ยังไม่ได้ยินยอม */
export const commandsAfter = (commands: readonly Command[], consentAt: Date): Command[] => commands.filter((c) => c.since >= consentAt.getTime());

// B2-R6 (B-2): 409 ทุกจุดของไฟล์นี้โยนก่อนเขียน หรือในธุรกรรมที่ถอยกลับ ⇒ ไม่เก็บเป็นคำตอบซ้ำ
const conflict = (th: string, en: string) => nothingWritten(new ApiError(409, "state_conflict", th, en));
/** คนยินยอมตามรายการที่จอแสดง — ไม่ตรงกับของเซิร์ฟเวอร์ตอนนี้ (หรือไม่ส่งมา) = ไม่ใช่ความยินยอมของชุดนี้ (B2-R7 S-2) */
export function assertShown(commands: readonly Command[], shown: readonly string[] | undefined): void {
  const [now, seen] = [new Set(commands.map((c) => c.id)), new Set(shown ?? [])];
  if (!shown || now.size !== seen.size || [...now].some((id) => !seen.has(id))) {
    throw conflict("รายการที่ AI ทำทันทีได้เปลี่ยนไปแล้ว — เปิดดูรายการล่าสุดแล้วยืนยันอีกครั้ง", "The list of commands you confirmed is not the current one. Read it again and send it back in `commands`.");
  }
}
const isDuplicate = (e: unknown): boolean => (e as { code?: string } | null)?.code === "P2002";

/**
 * เปิด/ปิดทำทันทีของระบบหนึ่ง — เจ้าของร้านเท่านั้น (อ่าน Membership จากฐาน ไม่เชื่อผู้เรียก) · audit อยู่ในธุรกรรมเดียวกับการเปลี่ยน
 * เปิดได้เมื่อระบบพร้อมและระดับเดิม = "ร่างให้อนุมัติ" — สวิตช์นี้ไม่ยกระบบที่ตั้งปิด/ดูอย่างเดียวขึ้นมา
 * เปิดทับของที่เปิดอยู่ = ยินยอมใหม่เมื่อมีคำสั่งที่เพิ่มหลังเปิดครั้งก่อน (เวลายินยอม = `updatedAt` ของแถว AUTO ซึ่งไฟล์นี้เขียนรายเดียว · B2-R6 B-3)
 */
export async function setImmediate(tenantId: string, userId: string, module: string, on: boolean, /** รหัสคำสั่งที่จอแสดงตอนกดเปิด */ shown?: readonly string[]): Promise<{ module: string; enabled: boolean }> {
  if (!isAiModule(module) || !Object.hasOwn(RISK_OF, module)) throw new ApiError(422, "validation", "ระบบนี้ไม่มีคำสั่งที่ให้ AI ทำทันทีได้", "This system does not support immediate actions.");
  const ownerOnly = () => new ApiError(403, "forbidden", "เปิดหรือปิดได้เฉพาะเจ้าของร้าน", "Only the shop owner can change this switch.");
  const m = userId ? await prisma.membership.findUnique({ where: { userId_tenantId: { userId, tenantId } }, select: { role: true, acceptedAt: true } }) : null;
  if (m?.role !== "OWNER" || !m.acceptedAt) throw ownerOnly();
  // เวลายินยอม = ก่อนอ่านรายการคำสั่ง: คำสั่งที่เริ่มระหว่างอ่านกับเขียนต้องไม่ติดมาด้วย (B2-R8 ข้อ 7)
  const at = new Date();
  const commands = await immediateCommands(module);
  if (on && commands.length === 0) throw conflict(NOT_READY_TH, "This system is not ready for immediate actions yet.");
  if (on && (await allowedImmediateSystems(prisma, tenantId, module)).length === 0) throw conflict(NOT_ALLOWED_TH, "Immediate actions are not available for this shop yet.");
  if (on) assertShown(commands, shown);

  try {
    await prisma.$transaction(async (tx) => {
      // B2-R2 (F5): ตรวจซ้ำพร้อมล็อกแถวสมาชิก — ถูกลดบทบาทสวนกัน = ฝั่งนั้นรอแล้วล้างค่าที่เพิ่งเปิด
      if ((await lockedMember(tx, tenantId, userId)) !== "OWNER") throw ownerOnly();
      const row = await tx.aiSystemAccess.findUnique({ where: { tenantId_module: { tenantId, module } }, select: { level: true, setById: true, updatedAt: true } });
      const was = row?.level ?? defaultLevelOf(module);
      if (on ? was === "AUTO" && row?.setById === userId && commandsAfter(commands, row.updatedAt).length === 0 : was !== "AUTO") return;
      if (on && was !== "DRAFT" && was !== "AUTO") {
        throw conflict(`ระบบ${moduleLabel(module)}ตั้งไว้ให้เลขาใช้ไม่ได้หรือดูได้อย่างเดียว — ปรับเป็น "ร่างให้อนุมัติ" ก่อนแล้วค่อยเปิดทำทันที`, "The access level of this system must be DRAFT first.");
      }
      const next = { level: on ? "AUTO" : "DRAFT", setById: userId, updatedAt: at };
      if (!row) await tx.aiSystemAccess.create({ data: { tenantId, module, ...next } });
      // เงื่อนไขระดับเดิมอยู่ในคำสั่งเขียน: มีคนตั้งปิด/ดูอย่างเดียวแทรกระหว่างนี้ = ไม่ทับ
      else if ((await tx.aiSystemAccess.updateMany({ where: { tenantId, module, level: was }, data: next })).count !== 1) {
        throw conflict("มีคนเปลี่ยนการตั้งค่านี้พร้อมกัน — เปิดดูใหม่แล้วลองอีกครั้ง", "The setting changed at the same time. Read it again.");
      }
      await tx.auditLog.create({
        data: {
          tenantId, actorType: "USER", actorId: userId, action: "ai.immediate.system.set", targetType: "AiSystemAccess", targetId: module,
          before: { enabled: was === "AUTO", level: was, setById: row?.setById ?? null }, after: { enabled: on, level: next.level, ...(on ? { commands: commands.map((c) => c.id) } : {}) },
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

export type ImmediateRow = { module: string; label: string; enabled: boolean; /** ค่าที่ตั้งไว้ (เปิดอยู่แม้ยังไม่มีผล) — ตำแหน่งสวิตช์บนจอ · มีผลจริงไหม = `enabled` */ switchedOn: boolean; ready: boolean; reason: string; commands: ShownCommand[]; /** คำสั่งที่เพิ่มหลังเปิดครั้งล่าสุด — ยังเป็นข้อเสนอจนกว่าเจ้าของจะเปิดซ้ำ */ newCommands: ShownCommand[]; needsRenewal: boolean; /** เปิดไว้แต่ไม่มีผล และเจ้าของร้านคนปัจจุบันกดเปิดใหม่แล้วใช้ได้ (คนเปิดเดิมไม่ใช่เจ้าของแล้ว · ยังไม่ได้ยินยอมคำสั่งใดเลย) — จอแสดงปุ่ม "เปิดใหม่" */ needsReopen: boolean; setBy: string | null; setAt: string | null };

/** ข้อมูลจอตั้งค่า: ระบบที่ร้านเปิดใช้ + ทำทันทีเปิดอยู่ไหม + ทำอะไรได้เองบ้าง */
export async function immediateView(tenantId: string): Promise<ImmediateRow[]> {
  const db = tenantDb({ tenantId });
  const [systems, rows, live] = await Promise.all([
    db.appSystem.findMany({ where: { active: true }, select: { type: true } }),
    db.aiSystemAccess.findMany({ select: { module: true, level: true, setById: true, updatedAt: true } }),
    liveImmediateModules(tenantId),
  ]);
  const open = new Set(systems.map((s) => String(s.type).toLowerCase()));
  const names = new Map((await prisma.user.findMany({ where: { id: { in: rows.filter((r) => r.level === "AUTO").map((r) => r.setById ?? "") } }, select: { id: true, name: true } })).map((u) => [u.id, u.name?.trim() || "เจ้าของร้าน"])); // B2-R2 (F8): ห้ามส่งอีเมล
  return Promise.all(
    Object.keys(RISK_OF).filter((m) => open.has(m)).map(async (module): Promise<ImmediateRow> => {
      const row = rows.find((r) => r.module === module);
      const level = row?.level ?? defaultLevelOf(module as Parameters<typeof defaultLevelOf>[0]);
      const commands = await immediateCommands(module);
      const auto = level === "AUTO";
      const allowed = (await allowedImmediateSystems(prisma, tenantId, module)).length > 0;
      const added = auto && row ? commandsAfter(commands, row.updatedAt) : [];
      const enabled = auto && allowed && live.has(module) && added.length < commands.length;
      // ปุ่มเดียวบนจอ: ไม่มีผลเลย = "เปิดใหม่" ชนะ "ยืนยันคำสั่งใหม่" (B2-R9 ข้อ 5)
      const needsReopen = auto && !enabled && commands.length > 0 && allowed;
      const needsRenewal = enabled && added.length > 0;
      const reason = commands.length === 0 ? NOT_READY_TH
        : !allowed ? NOT_ALLOWED_TH
        : needsRenewal ? "มีคำสั่งใหม่ที่ AI ทำทันทีได้ — เปิดอีกครั้งเพื่อยืนยัน"
        : needsReopen && live.has(module) ? "ยังไม่ได้ยืนยันรายการที่ AI ทำทันทีได้ตอนนี้ — เปิดใหม่เพื่อยืนยัน"
        : auto && !enabled ? "คนที่เปิดไว้ไม่ได้เป็นเจ้าของร้านแล้ว — เจ้าของร้านปัจจุบันต้องเปิดใหม่"
        : !auto && level !== "DRAFT" ? "ระบบนี้ตั้งไว้ให้เลขาใช้ไม่ได้หรือดูได้อย่างเดียว — ปรับเป็นร่างให้อนุมัติก่อน"
        : "";
      return { module, label: moduleLabel(module), enabled, switchedOn: auto, ready: commands.length > 0 && allowed, reason, commands: shownCommands(commands), newCommands: shownCommands(added), needsRenewal, needsReopen, setBy: auto ? (names.get(row?.setById ?? "") ?? null) : null, setAt: auto && row ? row.updatedAt.toISOString() : null };
    }),
  );
}
