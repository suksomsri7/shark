// tools.ts — "คีย์ใบนี้เห็น/เรียกเครื่องมืออะไรได้ทาง Leka MCP" (Leka MCP phase 1)
//
// 🔴 หลัก: MCP ต้องไม่กว้างกว่าประตู REST `/api/v1/ai/tools/<name>` สำหรับคีย์ใบเดียวกัน
//   `gatewayVerdict` เรียก **ฟังก์ชันด่านชุดเดียวกัน ลำดับเดียวกัน** กับ route นั้น (ไม่มีกติกาใหม่):
//     ไม่รู้จักชื่อ → posToolNeedsPosKey → generalToolGate → toolAllowedForApiKey → toolVerdict (+ ระดับต่อระบบ `getAccess`)
//   แล้ว MCP ตัดเพิ่ม (แคบลงเท่านั้น): ระบบที่ร้านยังไม่เปิด (สารบัญ `/api/v1/ai/skills` ใช้กติกานี้อยู่แล้ว — skillsForTenant)
//   และตัวกรองของ URL `?skills=` / `?mode=read` ที่เจ้าของใช้ส่ง "พื้นผิวที่เล็กลง" ให้ AI
// รูปเครื่องมือ (annotations) มาจากทะเบียน: `AiTool.action` · `toolIsWrite` · op.kind ของทะเบียน 5 โมดูล (danger/batch) · kind ของเครื่องมือเขียนมือ × DESTRUCTIVE_KINDS
import { ownAiEnabled } from "@/lib/core/own-ai"; // H2-R2 ▸ ข้อความตามสวิตช์ ◂
import { toolRegistry, type AiTool } from "@/lib/ai/tools";
import { CORE_TOOLS, SKILLS, estimateTokens, expandSkillIds, skillOfTool, skillsForTenant, toolAllowedForApiKey, toolNamesOfSkills } from "@/lib/ai/skills";
import { HAND_ACTION_KIND, HAND_TOOL_ACCESS, toolIsWrite, toolVerdict, secondModulesOf } from "@/lib/ai/tool-access";
import { irreversibleCategoryOf } from "@/lib/ai/account-fence";
import { ACCOUNT_OPS } from "@/lib/modules/account/api/registry";
import { DESTRUCTIVE_KINDS } from "@/lib/ai/kind-tables";
import { aiApiKeyActor, type AiMemberActor } from "@/lib/ai/actor";
import type { AccessMap } from "@/lib/ai/secretary/access-rules";
import { accountToolInfos } from "@/lib/ai/account-ops";
import { kanbanToolInfos } from "@/lib/ai/kanban-ops";
import { memberToolInfos } from "@/lib/modules/member/api/tools";
import { posToolInfos } from "@/lib/modules/pos/api/tools";
import { hrToolInfos, hrToolScopesMissing } from "@/lib/modules/hr/api/tools"; // HRAPI-0 ◂
import { hrGrantHasSkill, isHrSkillId } from "@/lib/modules/hr/api/consent"; // HRAPI-SYNC ◂
import { crmApi } from "@/lib/modules/crm";
import { generalToolGate, posToolNeedsPosKey } from "@/app/api/v1/ai/general-key-gate";
import { isGeneralApiKey } from "@/lib/api-keys/route-auth";
import { permissionLabel } from "@/lib/core/permissions";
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

/**
 * รอบแก้ MCP (19 ธ.ค. · A4) ▸ เครื่องมือของแชทในแอปที่ไม่มีความหมายนอกแอป — ไม่อยู่ในรายการ และเรียกไม่ได้ทาง MCP (ประตู REST ไม่เปลี่ยน)
 *   ask_clarify (ปุ่มตัวเลือกในแผงแชท) · propose_plan (การ์ดแผนในแชท) · open_system (ลิงก์เปิดหน้าในแอป) · list_memories (ความจำของผู้ช่วยในแอป)
 *   review_summary (B2-R1) = โมเดลของเราเขียนสรุปรีวิวและตัดเครดิตร้าน — ขัดมติ "ไม่มีเครื่องมือที่คิดแทน" (CONTRACT 2ก) · AI ภายนอกอ่าน `member_reviews…`/`reviews.list` แล้วสรุปเอง
 *   load_skill ไม่อยู่ในทะเบียน (เป็นเครื่องมือเทียมของแชทในแอป) จึงไม่ต้องตัด · list_systems คงไว้ (อ่านว่าร้านเปิดระบบอะไร — มีประโยชน์กับผู้ช่วยภายนอก)
 */
export const MCP_EXCLUDED_TOOLS: ReadonlySet<string> = new Set(["ask_clarify", "propose_plan", "open_system", "list_memories", "review_summary"]);

/** ชื่อระบบ (ไทย) ของเครื่องมือที่ต้องใช้คีย์ของระบบนั้น — null = ไม่ใช่เครื่องมือของ 5 โมดูลที่มีคีย์ของตัวเอง */
const MODULE_LABEL: [() => { name: string }[], string][] = [
  [accountToolInfos, "บัญชี"],
  [kanbanToolInfos, "บอร์ดงาน"],
  [memberToolInfos, "สมาชิก"],
  [() => crmApi.crmToolInfos(), "CRM"],
  [posToolInfos, "ขายหน้าร้าน (POS)"],
  [hrToolInfos, "งานบุคคล"], // HRAPI-0 ◂
];
let moduleOfCache: Map<string, string> | null = null;
export function moduleLabelOf(name: string): string | null {
  if (!moduleOfCache) {
    moduleOfCache = new Map();
    for (const [list, label] of MODULE_LABEL) for (const t of list()) if (!moduleOfCache.has(t.name)) moduleOfCache.set(t.name, label);
  }
  return moduleOfCache.get(name) ?? null;
}
/** ข้อความของ MCP เมื่อคีย์กลางเรียกเครื่องมือของระบบที่มีคีย์ของตัวเอง (C1) */
export const moduleKeyMessage = (label: string) => `เครื่องมือนี้ต้องใช้คีย์ของระบบ${/^[A-Za-z]/.test(label) ? " " : ""}${label} — สร้างที่หน้า API ของระบบนั้น`;
/** HRAPI-FINAL-FIX (L5) ◂ */
export const hrScopeMissingMessage = (scopes: readonly string[]) => `คีย์นี้เป็นคีย์ของระบบงานบุคคล แต่ยังไม่มีสิทธิ์ที่เครื่องมือนี้ต้องใช้: ${scopes.map((s) => `${permissionLabel(s)} (${s})`).join(", ")} — ให้เจ้าของร้านออกคีย์ใหม่ที่มีชุดสิทธิ์นี้`;
/** ข้อความของ MCP เมื่อเครื่องมือเป็นของคนในแอปเท่านั้น (ห้องประชุม · ปฏิทินส่วนตัว · งานที่เขียนทันที ฯลฯ) */
export const IN_APP_ONLY_MESSAGE = "เครื่องมือนี้ใช้ได้เฉพาะคนในแอป เลขา ไม่เปิดให้ผู้ช่วยภายนอก";

/** ด่านของประตู REST `/api/v1/ai/tools/<name>` — ฟังก์ชันเดียวกัน ลำดับเดียวกัน (ไม่รวมด่านคีย์/หัวระบบระดับคำขอ ซึ่งตรวจก่อนถึงนี่)
 *  ผล allow/deny ตรงกับ REST ทุกตัว · ข้อความปฏิเสธถูกแปลงเป็นของ MCP (ไม่แตะ body ของ REST) */
export function gatewayVerdict(name: string, k: McpKeyCtx): Verdict {
  if (!registryByName().has(name)) return { ok: false, code: "unknown_tool", message: `ไม่รู้จักเครื่องมือ "${name}"` };
  const general = isGeneralApiKey(k);
  // HRAPI-FINAL-FIX (L5) ▸ คีย์ของระบบงานบุคคลอยู่แล้วแต่ขาดสิทธิ์ของเครื่องมือนี้ — บอกสิทธิ์ที่ขาด ไม่ใช่ "ต้องใช้คีย์ของระบบงานบุคคล" ◂
  const lacks = hrToolScopesMissing(name, k.scopes);
  if (lacks?.length) return { ok: false, code: "scope_missing", message: hrScopeMissingMessage(lacks) };
  if (posToolNeedsPosKey(name, k)) return { ok: false, code: "pos_scope_required", message: moduleKeyMessage("ขายหน้าร้าน (POS)") };
  if (!generalToolGate(name, k)) {
    // เครื่องมือของระบบที่มีคีย์ของตัวเอง (เช่น เครื่องมือขายของ POS) ⇒ ชี้ไปคีย์ของระบบนั้น ไม่ใช่ "คีย์กลาง" (คีย์กลางก็เรียกไม่ได้)
    const owner = moduleLabelOf(name);
    if (owner) return { ok: false, code: "key_not_general", message: moduleKeyMessage(owner) };
    return { ok: false, code: "key_not_general", message: "คีย์นี้ออกให้ใช้กับระบบที่กำหนดไว้ตอนสร้างคีย์เท่านั้น จึงใช้เครื่องมือนี้ไม่ได้ — ใช้คีย์ API กลางของร้าน (สร้างที่ ตั้งค่า › API สำหรับนักพัฒนา)" };
  }
  if (!toolAllowedForApiKey(name, k.scopes, { crmLegacyLead: k.crmLegacyLead })) {
    // คีย์ของระบบหนึ่งเรียกเครื่องมือของอีกระบบ ก็ชี้ไปที่คีย์ของระบบเจ้าของเครื่องมือเหมือนกัน (เดิมบอกแค่ "ไม่มีสิทธิ์")
    const label = moduleLabelOf(name);
    return { ok: false, code: "scope_missing", message: label ? moduleKeyMessage(label) : "คีย์นี้ไม่มีสิทธิ์ใช้เครื่องมือนี้" };
  }
  const actor = aiApiKeyActor({ tenantId: k.tenantId, keyId: k.keyId, scopes: k.scopes, systemId: k.systemId, scopesMalformed: k.scopesMalformed });
  const v = toolVerdict(actor, name, { crmLegacyLead: k.crmLegacyLead, access: k.access });
  if (!v.ok) {
    const hand = Object.prototype.hasOwnProperty.call(HAND_TOOL_ACCESS, name) ? HAND_TOOL_ACCESS[name] : null;
    const personOnly = name.startsWith("meeting_") || !!hand?.memberOnly || !!hand?.writesNow;
    return { ok: false, code: "not_allowed", message: personOnly && general ? IN_APP_ONLY_MESSAGE : v.reason };
  }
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

/** H2-R2 ▸ เครื่องมือของหน้าแชทในแอป: ปิด AI ของเราเอง = ไม่ชี้ไปแชทที่ซ่อนอยู่ ◂ */
const notForMcpMessage = (): string => (ownAiEnabled() ? "เครื่องมือนี้ใช้ได้เฉพาะในแชทของแอป เลขา ไม่เปิดให้ผู้ช่วยภายนอก" : "เครื่องมือนี้ไม่เปิดให้ผู้ช่วยภายนอก — ให้เสนอทีละรายการด้วยเครื่องมือของงานนั้น");

/** ด่านเต็มของ MCP = ประตู REST ∩ ระบบที่เปิด ∩ ตัวกรอง URL (แคบลงเท่านั้น) */
export function surfaceVerdict(name: string, k: McpKeyCtx, filter: McpSurfaceFilter = NO_FILTER): Verdict {
  if (MCP_EXCLUDED_TOOLS.has(name) && registryByName().has(name)) return { ok: false, code: "not_for_mcp", message: notForMcpMessage() };
  const g = gatewayVerdict(name, k);
  if (!g.ok) return g;
  if (!systemOpen(name, k)) return { ok: false, code: "system_not_enabled", message: "ร้านนี้ยังไม่ได้เปิดระบบที่ใช้เครื่องมือนี้" };
  if (filter.skills && !filter.skills.has(skillIdOf(name))) return { ok: false, code: "filtered_out", message: "เครื่องมือนี้อยู่นอกชุดที่เปิดให้ผู้ช่วยนี้ใช้ (ตัวกรอง ?skills= ของปลายทาง)" };
  if (filter.readOnly && !annotationsOf(name).readOnlyHint) return { ok: false, code: "filtered_out", message: "ปลายทางนี้เปิดแบบอ่านอย่างเดียว (?mode=read) — เครื่องมือที่เสนอการเปลี่ยนแปลงใช้ไม่ได้" };
  return { ok: true };
}

// ── Leka MCP phase 2 ▸ พื้นผิวของ "คน" ที่เชื่อมด้วย OAuth ─────────────────────────────────────────────
//   = สิ่งที่แผงผู้ช่วยในแอปยื่นให้คนคนนี้ในร้านนี้ (ห้องเลขา — ชุดที่กว้างที่สุดของแอป): แกนกลาง (CORE_TOOLS) ∪ เครื่องมือของสกิลที่ร้านเปิด
//     (`skillsForTenant` · รวมปฏิทินส่วนตัว) แล้วกรองด้วย **ฟังก์ชันเดียวกับ service.sendMessage**: `toolVerdict(actor คน, ชื่อ, { access })`
//     (= `toolsOfferedTo`) — ไม่มีตารางกติกาใหม่ · ระดับต่อระบบของร้าน (getAccess) ตัดเหมือนในแอป
//   แล้ว MCP ตัดเพิ่ม (แคบลงเท่านั้น):
//     • MCP_EXCLUDED_TOOLS (เครื่องมือของหน้าแชทในแอป)
//     • เครื่องมือที่ "เขียนทันที" ไม่ผ่านข้อเสนอ (`HAND_TOOL_ACCESS[*].writesNow` — ความจำ · คลังความรู้อัตโนมัติ · เปิดเคส · ปฏิทินเพิ่ม/แก้/ยกเลิก)
//       ⇒ ผู้ช่วยภายนอกเปลี่ยนข้อมูลเองไม่ได้เลย (ผู้เขียนทันทีมีแต่ leka_* แจ้งทีม)
//     • ขอบเขต leka:read ⇒ ไม่มีเครื่องมือเขียน/เสนอ
//     • ตัวกรอง URL ?skills= / ?mode=read
export type McpPersonCtx = {
  tenantId: string;
  actor: AiMemberActor;
  access: AccessMap;
  openedSystemTypes: string[];
  /** ขอบเขตมี leka:propose ไหม */
  propose: boolean;
  /**
   * รอบแก้ 20 ธ.ค. (B1) ▸ ระบบ (สกิล) ที่คนเลือกให้การเชื่อมนี้บนหน้าความยินยอม (McpOAuthGrant.skills) — แคบลงเท่านั้น ·
   *   แกนกลาง (CORE_TOOLS) ผ่านเสมอ · null = การเชื่อมรุ่นก่อนมีตัวเลือก (ไม่จำกัดเพิ่ม · ยกเว้นงานบุคคล = ไม่ได้) · ?skills= กรองต่อได้ภายในชุดนี้เท่านั้น ◂
   */
  grantSkills: ReadonlySet<string> | null;
  /** HRAPI-SYNC ▸ หน้าความยินยอมกำลังคำนวณ "ติ๊กอะไรได้บ้าง" (ยังไม่มีการเชื่อม) — ปลายทาง MCP ไม่ส่งช่องนี้ ◂ */
  choosing?: true;
};

/** เครื่องมือที่เขียนทันที (ไม่ผ่านข้อเสนอ) — ไม่เปิดให้คนทาง OAuth (คีย์ API ถูกปฏิเสธอยู่แล้วที่ toolVerdict) */
export function toolWritesNow(name: string): boolean {
  return Object.prototype.hasOwnProperty.call(HAND_TOOL_ACCESS, name) && HAND_TOOL_ACCESS[name]!.writesNow === true;
}
export const NOT_IN_CONNECTION_MESSAGE = "เครื่องมือนี้อยู่ในระบบที่ไม่ได้เลือกให้แอปนี้ตอนเชื่อม — ถ้าต้องการ ให้ตัดการเชื่อมแล้วเชื่อมใหม่โดยติ๊กระบบนั้นด้วย";
const WRITES_NOW_MESSAGE = "เครื่องมือนี้บันทึกข้อมูลทันทีโดยไม่ผ่านการยืนยัน จึงใช้ได้เฉพาะในแอปเลขา ไม่เปิดให้ผู้ช่วยภายนอก";

/** H2-R2 ▸ ปิด AI ของเราเอง = ไม่ชี้ไปแชทที่ซ่อนอยู่ ◂ */
export const writesNowMessage = (): string => (ownAiEnabled() ? WRITES_NOW_MESSAGE : "เครื่องมือนี้บันทึกข้อมูลทันทีโดยไม่ผ่านการยืนยัน จึงไม่เปิดให้ผู้ช่วยภายนอก");

/** ชื่อที่แผงผู้ช่วยในแอปอาจยื่นในร้านนี้ (ก่อนกรองด้วยสิทธิ์ของคน) */
export function inAppCandidateNames(openedSystemTypes: string[]): Set<string> {
  return new Set<string>([...CORE_TOOLS, ...toolNamesOfSkills(skillsForTenant(openedSystemTypes).map((s) => s.id))]);
}

/** เครื่องมือของสกิล sales ที่ร้านไม่มี POS ยังใช้ได้ (ทำงานกับระบบบัญชี) */
export const SALES_TOOLS_WITHOUT_POS: ReadonlySet<string> = new Set(["record_expense", "financial_summary"]);

export function personSurfaceVerdict(name: string, p: McpPersonCtx, filter: McpSurfaceFilter = NO_FILTER): Verdict {
  if (!registryByName().has(name)) return { ok: false, code: "unknown_tool", message: `ไม่รู้จักเครื่องมือ "${name}"` };
  if (MCP_EXCLUDED_TOOLS.has(name)) return { ok: false, code: "not_for_mcp", message: notForMcpMessage() };
  if (toolWritesNow(name)) return { ok: false, code: "not_for_mcp", message: writesNowMessage() };
  if (!inAppCandidateNames(p.openedSystemTypes).has(name)) return { ok: false, code: "system_not_enabled", message: "ร้านนี้ยังไม่ได้เปิดระบบที่ใช้เครื่องมือนี้" };
  // สกิล sales เปิดเมื่อร้านมี POS "หรือ" บัญชี — ร้านที่ไม่มี POS ใช้ได้เฉพาะเครื่องมือการเงิน (ไม่ยื่นเครื่องมือขายหน้าร้านที่ใช้ไม่ได้)
  if (skillIdOf(name) === "sales" && !p.openedSystemTypes.includes("POS") && !SALES_TOOLS_WITHOUT_POS.has(name)) return { ok: false, code: "system_not_enabled", message: "ร้านนี้ยังไม่ได้เปิดระบบขายหน้าร้าน" };
  // HRAPI-SYNC ▸ งานบุคคล = คนต้องติ๊กเองบนหน้าความยินยอมฉบับที่บอกว่าแอปจะอ่านอะไรได้ — การเชื่อมเก่า (null หรือ "hr" ที่ติ๊กไว้ให้อัตโนมัติ) ไม่ได้ (hr/api/consent.ts) ◂
  if (!p.choosing && isHrSkillId(skillIdOf(name)) && !hrGrantHasSkill(p.grantSkills, skillIdOf(name))) return { ok: false, code: "not_in_connection", message: NOT_IN_CONNECTION_MESSAGE };
  if (p.grantSkills) {
    const sid = skillIdOf(name);
    if (sid !== CORE_SKILL_ID && !p.grantSkills.has(sid)) return { ok: false, code: "not_in_connection", message: NOT_IN_CONNECTION_MESSAGE };
    // B2-R1 (R1-10) ▸ เครื่องมือที่อ่านระบบที่สองมาประกอบ (งานจากแชท → แชท): ไม่ได้ติ๊กระบบนั้น = ใช้ไม่ได้ (รหัสหัวข้อ "chat" = ชื่อโมดูล) ◂
    if (secondModulesOf(name).some((m) => !p.grantSkills!.has(m))) return { ok: false, code: "not_in_connection", message: NOT_IN_CONNECTION_MESSAGE };
  }
  const v = toolVerdict(p.actor, name, { access: p.access });
  if (!v.ok) return { ok: false, code: "not_allowed", message: v.reason };
  const write = !annotationsOf(name).readOnlyHint;
  if (write && !p.propose) return { ok: false, code: "insufficient_scope", message: "การเชื่อมนี้ได้รับอนุญาตแบบอ่านอย่างเดียว (leka:read) — ถ้าต้องการให้เสนอการเปลี่ยนแปลงได้ ให้ตัดการเชื่อมแล้วเชื่อมใหม่โดยไม่เลือก \"อ่านอย่างเดียว\"" };
  if (filter.skills && !filter.skills.has(skillIdOf(name))) return { ok: false, code: "filtered_out", message: "เครื่องมือนี้อยู่นอกชุดที่เปิดให้ผู้ช่วยนี้ใช้ (ตัวกรอง ?skills= ของปลายทาง)" };
  if (filter.readOnly && write) return { ok: false, code: "filtered_out", message: "ปลายทางนี้เปิดแบบอ่านอย่างเดียว (?mode=read) — เครื่องมือที่เสนอการเปลี่ยนแปลงใช้ไม่ได้" };
  return { ok: true };
}

/** เครื่องมือทั้งหมดที่คนนี้เห็นทาง MCP (เรียงตามทะเบียน) */
export function listPersonSurface(p: McpPersonCtx, filter: McpSurfaceFilter = NO_FILTER): McpToolDef[] {
  return [...registryByName().values()].filter((t) => TOOL_NAME_RE.test(t.def.name) && personSurfaceVerdict(t.def.name, p, filter).ok).map(mcpToolDefOf);
}

type RegInfo = { write: boolean; danger: boolean; batch?: boolean };
let regInfoCache: Map<string, RegInfo> | null = null;
function regInfo(): Map<string, RegInfo> {
  if (regInfoCache) return regInfoCache;
  const m = new Map<string, RegInfo>();
  for (const list of [accountToolInfos(), kanbanToolInfos(), memberToolInfos(), crmApi.crmToolInfos(), posToolInfos(), hrToolInfos()] as { name: string; write: boolean; danger: boolean; batch?: boolean }[][]) {
    for (const t of list) m.set(t.name, { write: t.write, danger: t.danger, ...(t.batch ? { batch: true } : {}) });
  }
  // งานบัญชีที่ย้อนกลับไม่ได้ (ออกเลขที่เอกสาร · ปิดงวด …) การ์ดเป็นแบบยืนยันสองชั้น ⇒ ป้าย destructive ด้วย แม้ op ไม่ใช่ kind "danger"
  for (const t of accountToolInfos() as { name: string; opId?: string }[]) {
    const op = t.opId ? ACCOUNT_OPS.find((o) => o.id === t.opId) : undefined;
    const cur = m.get(t.name);
    if (op && cur && cur.write && !cur.danger && irreversibleCategoryOf(op) !== null) m.set(t.name, { ...cur, danger: true });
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
export const WRITE_NOTE = " [Creates a proposal only — a person in the shop must confirm it in the Leka mobile app (Approvals) before anything changes.]";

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

/** พารามิเตอร์ของ URL ที่ตัวกรองรู้จัก (ตรงตัวพิมพ์) */
export const FILTER_PARAMS = ["skills", "mode"] as const;
export const MODE_VALUES = ["read"] as const;
/** รหัสสกิลที่ใช้ใน `?skills=` ได้ ("core" + ทะเบียนสกิล) */
export function validSkillIds(): string[] {
  return [CORE_SKILL_ID, ...SKILLS.map((s) => s.id)];
}

/**
 * อ่านตัวกรองจาก URL: `?skills=booking,chat` (รวมสกิลที่ติดมา · "core" = แกนกลาง) · `?mode=read`
 * รอบแก้ MCP (B5) ▸ เข้มงวด: ค่า mode ที่ไม่รู้จัก · พารามิเตอร์ซ้ำ · ตัวพิมพ์ผิด (Mode/Skills) · skills ว่างหรือมีรหัสที่ไม่รู้จัก ⇒ error (ผู้เรียกตอบ 400)
 *   ไม่ขยายหรือหดพื้นผิวเงียบ ๆ · ตัวกรองเป็นความสะดวกในการทำให้ AI เห็นน้อยลง ไม่ใช่ขอบเขตความปลอดภัย (ผู้ถือคีย์ละไว้ได้)
 */
export function filterFromUrl(url: string): { ok: true; filter: McpSurfaceFilter } | { ok: false; message: string } {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return { ok: true, filter: NO_FILTER };
  }
  const keys = [...u.searchParams.keys()];
  for (const k of keys) {
    const canon = FILTER_PARAMS.find((p) => p.toLowerCase() === k.toLowerCase());
    if (canon && canon !== k) return { ok: false, message: `พารามิเตอร์ "${k}" ต้องเขียนเป็น "${canon}" (ตัวพิมพ์เล็ก) — ใช้ได้: ${FILTER_PARAMS.join(", ")}` };
  }
  for (const p of FILTER_PARAMS) if (u.searchParams.getAll(p).length > 1) return { ok: false, message: `ระบุ "${p}" ได้ครั้งเดียว — รวมค่าด้วยจุลภาค เช่น ?skills=booking,chat` };
  const mode = u.searchParams.get("mode");
  if (mode !== null && !(MODE_VALUES as readonly string[]).includes(mode)) return { ok: false, message: `mode "${mode}" ใช้ไม่ได้ — ค่าที่ใช้ได้: ${MODE_VALUES.join(", ")}` };
  const rawSkills = u.searchParams.get("skills");
  let skills: Set<string> | null = null;
  if (rawSkills !== null) {
    const raw = rawSkills.split(",").map((s) => s.trim()).filter(Boolean);
    const valid = validSkillIds();
    const unknown = raw.filter((s) => !valid.includes(s));
    if (raw.length === 0 || unknown.length > 0) {
      return { ok: false, message: `${raw.length === 0 ? "skills ว่าง" : `ไม่รู้จักสกิล: ${unknown.join(", ")}`} — รหัสที่ใช้ได้: ${valid.join(", ")}` };
    }
    skills = new Set<string>([...expandSkillIds(raw.filter((s) => s !== CORE_SKILL_ID)), ...(raw.includes(CORE_SKILL_ID) ? [CORE_SKILL_ID] : [])]);
  }
  return { ok: true, filter: { skills, readOnly: mode === "read" } };
}

/** token โดยประมาณของรายการเครื่องมือ (ตัวประมาณเดียวกับเพดานสกิลบัญชี) */
export function listTokens(tools: McpToolDef[]): number {
  return estimateTokens(JSON.stringify(tools));
}
