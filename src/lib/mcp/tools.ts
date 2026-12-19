// tools.ts — "คีย์ใบนี้เห็น/เรียกเครื่องมืออะไรได้ทาง Leka MCP" (Leka MCP phase 1)
//
// 🔴 หลัก: MCP ต้องไม่กว้างกว่าประตู REST `/api/v1/ai/tools/<name>` สำหรับคีย์ใบเดียวกัน
//   `gatewayVerdict` เรียก **ฟังก์ชันด่านชุดเดียวกัน ลำดับเดียวกัน** กับ route นั้น (ไม่มีกติกาใหม่):
//     ไม่รู้จักชื่อ → posToolNeedsPosKey → generalToolGate → toolAllowedForApiKey → toolVerdict (+ ระดับต่อระบบ `getAccess`)
//   แล้ว MCP ตัดเพิ่ม (แคบลงเท่านั้น): ระบบที่ร้านยังไม่เปิด (สารบัญ `/api/v1/ai/skills` ใช้กติกานี้อยู่แล้ว — skillsForTenant)
//   และตัวกรองของ URL `?skills=` / `?mode=read` ที่เจ้าของใช้ส่ง "พื้นผิวที่เล็กลง" ให้ AI
// รูปเครื่องมือ (annotations) มาจากทะเบียน: `AiTool.action` · `toolIsWrite` · op.kind ของทะเบียน 5 โมดูล (danger/batch) · kind ของเครื่องมือเขียนมือ × DESTRUCTIVE_KINDS
import { toolRegistry, type AiTool } from "@/lib/ai/tools";
import { CORE_TOOLS, estimateTokens, expandSkillIds, skillById, skillOfTool, skillsForTenant, toolAllowedForApiKey } from "@/lib/ai/skills";
import { HAND_ACTION_KIND, toolIsWrite, toolVerdict } from "@/lib/ai/tool-access";
import { DESTRUCTIVE_KINDS } from "@/lib/ai/kind-tables";
import { aiApiKeyActor } from "@/lib/ai/actor";
import type { AccessMap } from "@/lib/ai/secretary/access-rules";
import { accountToolInfos } from "@/lib/ai/account-ops";
import { kanbanToolInfos } from "@/lib/ai/kanban-ops";
import { memberToolInfos } from "@/lib/modules/member/api/tools";
import { posToolInfos } from "@/lib/modules/pos/api/tools";
import { crmApi } from "@/lib/modules/crm";
import { generalToolGate, posToolNeedsPosKey } from "@/app/api/v1/ai/general-key-gate";
import type { McpToolAnnotations, McpToolDef } from "./protocol";

/** คีย์ที่ผ่านการยืนยันตัวตนแล้ว + บริบทของร้านที่ด่านต้องใช้ (คำนวณครั้งเดียวต่อคำขอ) */
export type McpKeyCtx = {
  tenantId: string;
  keyId: string;
  scopes: string[];
  systemId: string | null;
  scopesMalformed?: boolean;
  /** ร้าน CRM รุ่นเดิม (`crmApi.crmLegacyLeadOpen`) — ค่าเดียวกับที่ route REST คำนวณ */
  crmLegacyLead: boolean;
  /** ระดับต่อระบบของร้าน (OFF/READ/DRAFT) */
  access: AccessMap;
  /** ชนิดระบบที่ร้านเปิดอยู่ (AppSystem.type ที่ active) */
  openedSystemTypes: string[];
};

/** ตัวกรองจาก URL — null = ไม่กรอง */
export type McpSurfaceFilter = { skills: Set<string> | null; readOnly: boolean };
export const NO_FILTER: McpSurfaceFilter = { skills: null, readOnly: false };

export type Verdict = { ok: true } | { ok: false; code: string; message: string };

/** สกิลเทียมของเครื่องมือแกนกลาง (ใช้ใน `?skills=core`) */
export const CORE_SKILL_ID = "core";
/** ชื่อเครื่องมือตามข้อกำหนดของลูกข่ายส่วนใหญ่ (Claude/OpenAI: ^[a-zA-Z0-9_-]{1,64}$) */
export const TOOL_NAME_RE = /^[a-zA-Z0-9_-]{1,64}$/;

let registryCache: Map<string, AiTool> | null = null;
/** ทะเบียนเครื่องมือตามชื่อ (ทะเบียนคงที่ตลอดอายุโปรเซส — สร้างครั้งเดียว) */
function registryByName(): Map<string, AiTool> {
  if (!registryCache) registryCache = new Map(toolRegistry().map((t) => [t.def.name, t]));
  return registryCache;
}

/** ด่านของประตู REST `/api/v1/ai/tools/<name>` — ฟังก์ชันเดียวกัน ลำดับเดียวกัน (ไม่รวมด่านคีย์/หัวระบบระดับคำขอ ซึ่งตรวจก่อนถึงนี่) */
export function gatewayVerdict(name: string, k: McpKeyCtx): Verdict {
  if (!registryByName().has(name)) return { ok: false, code: "unknown_tool", message: `ไม่รู้จักเครื่องมือ "${name}"` };
  if (posToolNeedsPosKey(name, k)) return { ok: false, code: "pos_scope_required", message: "เครื่องมือของระบบขายหน้าร้าน (POS) ใช้กับคีย์กลางไม่ได้ — ต้องใช้คีย์ API ของระบบ POS ที่มีสิทธิ์ของเครื่องมือนี้" };
  if (!generalToolGate(name, k)) return { ok: false, code: "key_not_general", message: "คีย์นี้ออกให้ใช้กับระบบที่กำหนดไว้ตอนสร้างคีย์เท่านั้น จึงใช้เครื่องมือนี้ไม่ได้ — ใช้คีย์ API กลางของร้าน" };
  if (!toolAllowedForApiKey(name, k.scopes, { crmLegacyLead: k.crmLegacyLead })) return { ok: false, code: "scope_missing", message: "คีย์นี้ไม่มีสิทธิ์ใช้เครื่องมือนี้" };
  const actor = aiApiKeyActor({ tenantId: k.tenantId, keyId: k.keyId, scopes: k.scopes, systemId: k.systemId, scopesMalformed: k.scopesMalformed });
  const v = toolVerdict(actor, name, { crmLegacyLead: k.crmLegacyLead, access: k.access });
  if (!v.ok) return { ok: false, code: "not_allowed", message: v.reason };
  return { ok: true };
}

/** สกิลของเครื่องมือ (แกนกลาง = "core") */
export function skillIdOf(name: string): string {
  if ((CORE_TOOLS as readonly string[]).includes(name)) return CORE_SKILL_ID;
  return skillOfTool(name)?.id ?? "";
}

/** เครื่องมือของระบบที่ร้านเปิดอยู่ไหม (แกนกลาง = เสมอ) */
function systemOpen(name: string, k: McpKeyCtx): boolean {
  const sid = skillIdOf(name);
  if (sid === CORE_SKILL_ID) return true;
  if (!sid) return false;
  return skillsForTenant(k.openedSystemTypes).some((s) => s.id === sid);
}

/** ด่านเต็มของ MCP = ประตู REST ∩ ระบบที่เปิด ∩ ตัวกรอง URL (แคบลงเท่านั้น) */
export function surfaceVerdict(name: string, k: McpKeyCtx, filter: McpSurfaceFilter = NO_FILTER): Verdict {
  const g = gatewayVerdict(name, k);
  if (!g.ok) return g;
  if (!systemOpen(name, k)) return { ok: false, code: "system_not_enabled", message: "ร้านนี้ยังไม่ได้เปิดระบบที่ใช้เครื่องมือนี้" };
  if (filter.skills && !filter.skills.has(skillIdOf(name))) return { ok: false, code: "filtered_out", message: "เครื่องมือนี้อยู่นอกชุดที่เปิดให้ผู้ช่วยนี้ใช้ (ตัวกรอง ?skills= ของปลายทาง)" };
  if (filter.readOnly && !annotationsOf(name).readOnlyHint) return { ok: false, code: "filtered_out", message: "ปลายทางนี้เปิดแบบอ่านอย่างเดียว (?mode=read) — เครื่องมือที่เสนอการเปลี่ยนแปลงใช้ไม่ได้" };
  return { ok: true };
}

type RegInfo = { write: boolean; danger: boolean; batch?: boolean };
let regInfoCache: Map<string, RegInfo> | null = null;
function regInfo(): Map<string, RegInfo> {
  if (regInfoCache) return regInfoCache;
  const m = new Map<string, RegInfo>();
  for (const list of [accountToolInfos(), kanbanToolInfos(), memberToolInfos(), crmApi.crmToolInfos(), posToolInfos()] as { name: string; write: boolean; danger: boolean; batch?: boolean }[][]) {
    for (const t of list) m.set(t.name, { write: t.write, danger: t.danger, ...(t.batch ? { batch: true } : {}) });
  }
  regInfoCache = m;
  return m;
}

/** annotations จากทะเบียน (ไม่มีรายการเขียนมือ) */
export function annotationsOf(name: string, tool?: AiTool): McpToolAnnotations {
  const t = tool ?? registryByName().get(name);
  const info = regInfo().get(name);
  const kind = Object.prototype.hasOwnProperty.call(HAND_ACTION_KIND, name) ? HAND_ACTION_KIND[name] : null;
  const write = !!t?.action || toolIsWrite(name) || !!info?.write || !!info?.batch;
  const destructive = write && (info ? info.danger : kind ? DESTRUCTIVE_KINDS.has(kind) : false);
  return { readOnlyHint: !write, destructiveHint: destructive, idempotentHint: !write, openWorldHint: false };
}

/** สคีมาที่ยื่นลูกข่าย = สคีมาเดิม (สำเนา) + `intent` — ไม่แตะนิยามของผู้ช่วยในแอป */
export const INTENT_PROPERTY = {
  type: "string",
  maxLength: 300,
  description: "What the user asked for, in one short sentence, in the user's language. No personal data.",
} as const;
export function withIntent(parameters: object): Record<string, unknown> {
  const p = JSON.parse(JSON.stringify(parameters ?? {})) as Record<string, unknown>;
  const props = p.properties && typeof p.properties === "object" && !Array.isArray(p.properties) ? (p.properties as Record<string, unknown>) : {};
  return { ...p, type: "object", properties: { ...props, intent: { ...INTENT_PROPERTY } } };
}

/** ข้อความที่ผู้ใช้เห็นของปลายทางใหม่ใช้ชื่อแบรนด์ Leka */
export const brand = (s: string) => s.replace(/\bSHARK\b/g, "Leka").replace(/\bShark\b/g, "Leka");
const titleOf = (name: string) => {
  const w = name.replace(/[_.-]+/g, " ").trim();
  return w.charAt(0).toUpperCase() + w.slice(1);
};
const WRITE_NOTE = " [Creates a proposal only — a person must confirm it in the Leka app before anything changes.]";

/** นิยามเครื่องมือ 1 ตัวแบบ MCP */
export function mcpToolDefOf(tool: AiTool): McpToolDef {
  const name = tool.def.name;
  const annotations = annotationsOf(name, tool);
  return {
    name,
    title: titleOf(name),
    description: brand(tool.def.description) + (annotations.readOnlyHint ? "" : WRITE_NOTE),
    inputSchema: withIntent(tool.def.parameters),
    annotations,
  };
}

/** เครื่องมือทั้งหมดที่คีย์ใบนี้เห็นทาง MCP (เรียงตามทะเบียน) · ชื่อที่ไม่ผ่านรูปแบบถูกตัดทิ้ง (ข้อสอบตรวจว่าไม่มี) */
export function listSurface(k: McpKeyCtx, filter: McpSurfaceFilter = NO_FILTER): McpToolDef[] {
  return [...registryByName().values()]
    .filter((t) => TOOL_NAME_RE.test(t.def.name) && surfaceVerdict(t.def.name, k, filter).ok)
    .map(mcpToolDefOf);
}

/** อ่านตัวกรองจาก URL: `?skills=booking,chat` (รวมสกิลที่ติดมา · "core" = แกนกลาง) · `?mode=read` */
export function filterFromUrl(url: string): { filter: McpSurfaceFilter; unknownSkills: string[] } {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return { filter: NO_FILTER, unknownSkills: [] };
  }
  const raw = (u.searchParams.get("skills") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const known = raw.filter((s) => s === CORE_SKILL_ID || !!skillById(s));
  const unknownSkills = raw.filter((s) => !known.includes(s));
  const skills = raw.length > 0 ? new Set<string>([...expandSkillIds(known.filter((s) => s !== CORE_SKILL_ID)), ...(known.includes(CORE_SKILL_ID) ? [CORE_SKILL_ID] : [])]) : null;
  return { filter: { skills, readOnly: (u.searchParams.get("mode") ?? "").toLowerCase() === "read" }, unknownSkills };
}

/** token โดยประมาณของรายการเครื่องมือ (ตัวประมาณเดียวกับเพดานสกิลบัญชี) */
export function listTokens(tools: McpToolDef[]): number {
  return estimateTokens(JSON.stringify(tools));
}
