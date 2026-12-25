// risk-modules.mts — รายชื่อโมดูลที่มีตารางชั้นความเสี่ยง + ของที่ตัวตรวจต้องใช้ (native B2a) · ใช้ร่วม: fitness F13.42/F13.43 · qc-risk-tiers.mts
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { ApiOp } from "@/lib/api/op";
import type { RiskTable } from "@/lib/api/risk";
import type { RiskModule } from "@/lib/api/risk-problems";

const ROOT = join(import.meta.dirname, "..");

/** 🔴 โมดูลที่ทุกคำสั่งต้องมีชั้น (ขาดหนึ่งแถว = แดง) — เพิ่มได้อย่างเดียว เมื่อ session ของระบบนั้นเติมตารางครบ */
export const RISK_COMPLETE: readonly string[] = ["kanban", "assistant"];

const TABLES = ["kanban", "member", "coupon", "crm", "account", "assistant"] as const;

/**
 * F6 (B2d) — บอร์ดงาน: คำสั่งที่ทำกับการ์ดที่มีอยู่แล้วต้องตรวจว่าการ์ดผูกระบบอื่น/แจ้งซ่อมไหมก่อนทำทันที ·
 *   คำสั่งชั้น 2 ที่ยิง event ของการ์ดต้องมีตัวตรวจตั้งแต่ตอนประกาศชั้น (กฎอัตโนมัติต่อจาก event จนการ์ดเสร็จได้) · `undo` ผลขึ้นกับโทเคน ตรวจล่วงหน้าไม่ได้
 */
export const KANBAN_EVENT_OPS: readonly string[] = ["cards.move", "cards.assignees.set", "cards.mirror", "checklist-items.update", "comments.create"];
const ON_EXISTING_CARD = /^\/(cards|checklists|checklist-items|comments|attachments)\//;
export const kanbanGuards: NonNullable<RiskModule["guards"]> = (op) => ({
  checks: op.id === "cards.create" ? ["outboundEffect"] : ON_EXISTING_CARD.test(op.path) ? ["linkedCard", "dormRepairCard", ...(op.id === "cards.move" ? ["doneColumn", "outboundEffect"] : [])] : [],
  always: op.id === "cards.create" || KANBAN_EVENT_OPS.includes(op.id),
  ...(op.id === "undo" ? { never: "คำสั่งย้อนกลับ" } : {}),
});

/** หลักฐานของ `immediate` ยังมีอยู่จริงไหม: row = ไฟล์ใต้ src/ ที่ยังมีชื่อฟังก์ชัน · test = รหัสข้อสอบในไฟล์ scripts/ (`<ไฟล์>#<รหัส>`) · review = ไฟล์จากรากรีโป */
function evidenceOk(what: "row" | "test" | "review", ref: string): boolean {
  const has = (path: string, text: string) => existsSync(path) && readFileSync(path, "utf8").includes(text);
  if (what === "review") return ref.startsWith("ledger/") && existsSync(join(ROOT, ref));
  if (what === "test") {
    const [, file, code] = /^(qc-[\w.-]+\.mts)#(\S+)$/.exec(ref) ?? [];
    return !!file && !!code && has(join(ROOT, "scripts", file), code);
  }
  const [, file, symbol] = /^(\S+):\d+ (\S+)$/.exec(ref) ?? [];
  return !!file && !!symbol && has(join(ROOT, "src", file), symbol);
}

export async function loadRiskModules(): Promise<RiskModule[]> {
  const { APP_MODULES, loadAppModule } = await import("@/lib/api/app-modules");
  const { UNDOABLE_KINDS } = await import("@/lib/ai/secretary/actions");
  const undoableKinds = new Set(Object.keys(UNDOABLE_KINDS));
  return Promise.all(
    TABLES.map(async (name): Promise<RiskModule> => {
      const dir = `src/lib/modules/${name}/api`;
      const { [`${name.toUpperCase()}_RISK`]: table } = (await import(`@/lib/modules/${name}/api/risk-tiers`)) as Record<string, RiskTable>;
      // ทะเบียนคูปองอยู่บนสาขาของ session สมาชิก — ยังไม่มีไฟล์ = ไม่มีคำสั่ง (แถวใด ๆ ในตารางจะถูกจับ)
      const ops = existsSync(join(ROOT, dir, "registry.ts")) ? ((await import(`@/lib/modules/${name}/api/registry`)) as Record<string, ApiOp[]>)[`${name.toUpperCase()}_OPS`]! : [];
      const app = (APP_MODULES as readonly string[]).includes(name) ? await loadAppModule(name) : null;
      return { name, ops, table: table!, complete: RISK_COMPLETE.includes(name), open: new Set(Object.keys(app?.access.open ?? {})), undoableKinds, evidenceOk, ...(name === "kanban" ? { guards: kanbanGuards } : {}) };
    }),
  );
}
