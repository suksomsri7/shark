// tools.ts — สะพานระหว่าง "ทะเบียน op ของ HR" กับผู้ช่วย AI / MCP (HRAPI-0 · แบบ pos/api/tools.ts)
//
// ไม่มีตรรกะ HR ของตัวเอง: เครื่องมือ = op ที่ประกาศ `tool` ใน HR_OPS ⇒ สคีมา · สิทธิ์ · ผู้ดู · audit ตัวเดียวกับ REST
//   อ่าน          → รันทันที: คน = สมาชิกภาพของเขา (ไม่กว้างกว่าหน้าจอ) · คีย์ = scope ของคีย์ + ผู้ออกคีย์ยังเป็นเจ้าของร้าน
//   เขียน/อันตราย → คืนข้อเสนอ kind `hr.<op id>` (ai/proposals.ts เก็บ) — ลงมือเมื่อคนกดยืนยัน ด้วยสิทธิ์ของ "คนกด" ที่อ่านจากฐานใหม่
//                   idempotencyKey = id ข้อเสนอ · danger หรือ risk DESTRUCTIVE = ยืนยัน 2 ชั้น
//   การ์ดยืนยัน = ทุกช่องที่จะเขียน (card.ts) — ช่องไหนไม่มีบรรทัด/ยาวเกิน = เสนอไม่ได้ · ระบุชื่อระบบเมื่อร้านมีระบบงานบุคคลหลายระบบ
//   ไม่มีสิทธิ์/มองไม่เห็นเป้าหมายตอนกด · คนอื่นกดงานของตัวพนักงานเอง · คีย์ที่เสนอถูกเพิกถอน = ปฏิเสธก่อนจอง (ข้อเสนอคง PENDING) ·
//   ข้อมูลเปลี่ยนหลังเสนอ / บริการปฏิเสธ (ok:false) = ล้ม ไม่ขึ้นว่าสำเร็จ
//   ข้อความส่วนตัว (`hr.private` — บันทึก/เหตุผล/คะแนน): กติกาเดียวกัน — ห้องที่มีคนอื่น = ปฏิเสธ หรือตัดช่องแล้วบอกใน `withheld`
//   ผลที่ส่งไม่ครบบอกใน `cut` เสมอว่ารายการไหน แสดงกี่แถวจากกี่แถว (ไม่มี nextCursor ค้างไว้ให้ข้ามแถวที่ถูกตัด)
//   ตัวเลขเงิน/เรื่องส่วนตัว: ใครเห็นทางไหนได้ ตัดสินที่ caller.ts ที่เดียว (แชทส่วนตัว · ห้องร่วม · คีย์ · แอปที่คนเชื่อมด้วย OAuth)
// ผล ≤ 8 KB (HR_AI_CAPS) · ตัดคีย์ต้องห้ามซ้ำอีกชั้น (มติ R3) · ข้อความจากผู้ใช้ตัดอักขระควบคุม + ป้าย "ไม่ใช่คำสั่ง"
// 🔴 ห้าม import `@/lib/ai/*` (วงกลม) · ห้ามลาก `@/lib/env` (fitness F10) · ห้าม prisma ดิบ
import { createHash } from "node:crypto";
import { actorCanOp, type ApiActor } from "@/lib/api/actor";
import { jsonSchemaOf, type JsonSchema } from "@/lib/api/openapi";
import { rateKindOf } from "@/lib/api/op";
import { API_RATE_LIMITS } from "@/lib/api/require";
import { ApiError, mapError } from "@/lib/api/respond";
import { needsProposal } from "@/lib/api/risk";
import { detailsMessageTh, runOpAsActor, validateOpInput } from "@/lib/api/run";
import { writeAudit } from "@/lib/core/audit";
import { tenantDb } from "@/lib/core/db";
import { checkRateLimitDb } from "@/lib/core/rate-limit-db";
import { capHrToolResult, HR_AI_CAPS, HR_AI_TEXT } from "../ai-rules";
import { employeeOfUser } from "../service";
import { hrPersonCanOp, hrPersonKeysOf, isHrPayOp, type HrApiOp, type HrBasis, type HrViewer } from "./access";
import { assertHrActor, assertHrSelf, bindHrGrant, bindHrOp, HR_DENY_TH, hrPayWithheld, hrPersonActor, hrToolKeyActor, loadHrPerson } from "./actor";
import { hrCallerOf, hrGrantAlive, isPrivateHrChat, type HrCaller } from "./caller";
import { cardProblems, line, nothingChanges, renderCard, tooLongTh, typed } from "./card";
import { HR_GRANT_PAY_TH, HR_OP_SKILLS } from "./consent";
import { hrChannelRefusal, hrForbidden, hrNotFound, hrPersonForbidden, hrPersonWording, hrScopeMissing, hrUnprocessable, RESULT_CODE_HINT } from "./http-errors";
import { hrRawResult, typedValues } from "./op";
import { hasMoneyKey, hasMoneyText, isBlockedKey, withoutKeys } from "./output";
import { HR_OPS } from "./registry";

type Obj = Record<string, unknown>;
const T = HR_AI_TEXT.th;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

// ═════════════ 1. ทะเบียนเครื่องมือ ═════════════
export type HrOpToolInfo = { name: string; opId: string; skill: string; write: boolean; danger: boolean; description: string; parameters: JsonSchema };
export { HR_OP_SKILLS, isPrivateHrChat };

export const hrToolOps = (): HrApiOp[] => HR_OPS.filter((o) => o.tool);
const opOfTool = (name: string): HrApiOp | undefined => hrToolOps().find((o) => o.tool!.name === name);
const isDestructive = (o: HrApiOp): boolean => o.kind === "danger" || (o.kind === "write" && o.tool?.risk === "DESTRUCTIVE");
const pathParamsOf = (op: HrApiOp): string[] => [...op.path.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!);
const REASON_ARG = { type: "string", minLength: 5, description: "Why this is being done (at least 5 characters). Ask the user; stored in the audit log." };

function parametersOf(op: HrApiOp): JsonSchema {
  const base = op.input ? jsonSchemaOf(op.input, "input") : {};
  const path = pathParamsOf(op);
  const properties: Obj = {};
  for (const p of path) properties[p] = { type: "string", ...(op.hr.params?.[p] ?? { description: "Id of the record (from the matching list tool)." }) };
  Object.assign(properties, isObj(base.properties) ? base.properties : {});
  const required = new Set<string>([...path, ...(Array.isArray(base.required) ? base.required.map(String) : [])]);
  if (op.kind === "danger") {
    properties.reason ??= REASON_ARG;
    required.add("reason");
  }
  properties.hrSystemId = { type: "string", description: "Only when the shop has more than one HR system." };
  return { type: "object", properties, additionalProperties: false, ...(required.size ? { required: [...required] } : {}), ...(base.$defs !== undefined ? { $defs: base.$defs } : {}) };
}

let infoCache: HrOpToolInfo[] | null = null;
export function hrToolInfos(): HrOpToolInfo[] {
  infoCache ??= hrToolOps().map((op) => ({
    name: op.tool!.name,
    opId: op.id,
    skill: op.tool!.skill ?? "hr",
    write: needsProposal("hr", op),
    danger: isDestructive(op),
    description: [op.summary, op.tool!.hint].filter(Boolean).join(" "),
    parameters: parametersOf(op),
  }));
  return infoCache;
}

const PREFIX = "hr.";
export const hrKindOf = (opId: string): string => `${PREFIX}${opId}`;
const opOfKind = (kind: string): HrApiOp | undefined => (kind.startsWith(PREFIX) ? hrToolOps().find((o) => needsProposal("hr", o) && hrKindOf(o.id) === kind) : undefined);
export const isHrOpKind = (kind: string): boolean => !!opOfKind(kind);
/** ชื่องานไทยของ kind (การ์ดยืนยันสองชั้นบนเว็บ) */
export const hrOpKindLabel = (kind: string): string | null => opOfKind(kind)?.label ?? null;
const writeOps = () => hrToolOps().filter((o) => needsProposal("hr", o));
/** คีย์ของคนกดยืนยันต่อ kind (ตารางข้อเสนอ) — คีย์ RBAC ของปุ่มจริง ไม่ใช่ scope ของคีย์ API */
export const hrKindAccess = (): Record<string, { module: string; action: string }> => Object.fromEntries(writeOps().map((o) => [hrKindOf(o.id), { module: "hr", action: hrPersonKeysOf(o)[0]! }]));
/** ข้อเสนอของตัวพนักงานเอง — ไม่มีคีย์ RBAC (ด่าน = ผู้ขอคนเดิม + บัญชีผูกกับพนักงาน ที่ hrOpPreClaim) */
export const isHrSelfKind = (kind: string): boolean => opOfKind(kind)?.hr.person === true;
/** ชื่อเครื่องมือแบบไม่มีคำนำหน้าเซิร์ฟเวอร์ที่ลูกข่ายบางตัวเติม: `mcp__<เซิร์ฟเวอร์>__<ชื่อ>` (HRAPI-INT-3 X7) */
export const bareToolName = (name: string): string => name.trim().replace(/^mcp__.+?__/i, "");
/** เครื่องมือเขียนมือรุ่นเดิม (ai/tools-hr.ts · ai/tools.ts) ไม่มีแถวในทะเบียน — ชื่อไทยสำหรับหน้ายินยอม (HRAPI-INT-3: เดิมพนักงานเห็น "late report · labor percent") */
const HAND_LABEL: Readonly<Record<string, string>> = {
  pending_leaves: "ใบลาที่รออนุมัติ", hr_who_is_on_today: "วันนี้ใครเข้างาน", hr_late_report: "รายงานมาสาย", hr_labor_percent: "ค่าแรงต่อยอดขาย", hr_leave_balance: "วันลาคงเหลือ",
  hr_draft_roster: "ร่างตารางกะ", hr_flag_pattern: "รูปแบบการมาสายและการลาที่ควรดู", hr_decide_leave: "อนุมัติหรือไม่อนุมัติใบลา", hr_create_employee: "เพิ่มพนักงาน",
};
/** ชื่องานไทยของเครื่องมือ (null = ไม่ใช่ HR) */
export const hrToolLabel = (name: string): string | null => opOfTool(name)?.label ?? HAND_LABEL[name] ?? null;
/** เครื่องมือที่แตะเงินเดือน หรือเป็นของตัวพนักงานเอง (HRAPI-10 — ยอดเบิก เหตุผลลา) — บันทึกการเรียก MCP ไม่เก็บอาร์กิวเมนต์/เจตนาเลย */
export function isHrPayTool(name: string): boolean {
  const op = opOfTool(bareToolName(name));
  return !!op && (op.tool!.skill === "hr_payroll" || isHrPayOp(op) || op.hr.person);
}
/** เครื่องมือเขียนมือของ HR (ไม่อยู่ในทะเบียน op) ที่ **ไม่** มีเรื่องเงิน/เรื่องส่วนตัวในคำสั่ง — ชื่อแนวงานบุคคลอื่นที่ไม่อยู่ในทะเบียน = ลับไว้ก่อน (HRAPI-FINAL-FIX F3 F6) */
const PLAIN_HAND_TOOLS: ReadonlySet<string> = new Set(["hr_who_is_on_today", "hr_late_report", "hr_draft_roster"]);
/** ชื่อนี้เป็นแนวงานบุคคลไหม (รวมชื่อที่โมเดลเดาเอง — ขีดล่าง ขีดกลาง หรือตัวพิมพ์ใหญ่ต่อจาก hr) */
const looksHr = (name: string): boolean => /^\s*hr([^a-z]|$)/i.test(name) || /^\s*hr[A-Z]/.test(name) || name === "pending_leaves";
/** จุดเดียวที่ตัดสินว่าเครื่องมือ HR ตัวไหนมีเรื่องเงินหรือเรื่องส่วนตัวของคน (HRAPI-INT) — ทะเบียน op · เขียนมือ (ai/tools-hr.ts) · ชื่อที่ไม่มีจริง · เทิร์นที่ใช้ = ไม่เข้าชุดฝึกโมเดล (ai/service.ts) · เจตนาที่ลูกข่าย MCP พิมพ์มา = ไม่เก็บ (mcp/call-log.ts) */
export function isHrSecretTool(raw: string): boolean {
  const name = bareToolName(raw);
  const op = opOfTool(name);
  if (!op) return looksHr(name) && !PLAIN_HAND_TOOLS.has(name);
  if (isHrPayTool(name)) return true;
  if (op.hr.person || op.tool!.skill === "hr_self") return true; // ของตัวพนักงานเอง = เรื่องส่วนตัวทุกตัว
  const p = op.hr.private;
  return (op.hr.money !== undefined && op.hr.money !== false) || (p !== undefined && !(typeof p === "object" && "none" in p));
}
/** ข้อเสนองานบุคคลที่มีเรื่องเงิน/เรื่องส่วนตัว (ai/secretary/learn.ts — ข้อความที่ผู้ตีกลับพิมพ์ก็ไม่เก็บ) · kind `hr.*` ที่ไม่รู้จัก = ถือว่าใช่ */
export function isHrSecretKind(kind: string): boolean {
  if (kind.startsWith("hr_")) return isHrSecretTool(kind); // งานเขียนมือ: ชื่อ kind = ชื่อเครื่องมือ
  if (!kind.startsWith(PREFIX)) return false;
  const op = opOfKind(kind);
  return !op || isHrSecretTool(op.tool!.name);
}
/** ข้อความในบันทึกการกระทำของผู้ช่วย (เจ้าของร้านอ่านได้ทุกแถว): งานของตัวพนักงานเอง = ชื่องานเท่านั้น — การ์ดมีเหตุผล/ยอดเงินที่ให้เจ้าตัวเห็นคนเดียว · อื่น ๆ = เดิม (HRAPI-10) */
export const hrActionSummary = (kind: string, summary: string): string => (isHrSelfKind(kind) ? opOfKind(kind)!.label : summary);
/** kind ที่ปุ่มจริงยอมหลายคีย์ (ตัวใดตัวหนึ่ง) */
export const hrKindAnyOf = (): Record<string, readonly string[]> => Object.fromEntries(writeOps().filter((o) => hrPersonKeysOf(o).length > 1).map((o) => [hrKindOf(o.id), hrPersonKeysOf(o)]));
/** L2 ▸ ชั้นของงานจากทะเบียน (แท็บของกล่องรออนุมัติ · เหตุผลที่ต้องอนุมัติ): เงิน = ด่านเงินของ op · ยกเลิก/ลบ = DELETE หรือคำกริยาของรหัส op (ถอน ยกเลิก โมฆะ กลับรายการ ปิดใช้ สิ้นสุด) — ไม่ใช่ "ยืนยันสองชั้น" */
const UNDOES = /\.(delete|clear|cancel|void|revoke|reverse|withdraw|withdrawMine|archive|offboard)$/;
export const hrKindClass = (): Record<string, { money: boolean; cancels: boolean }> =>
  Object.fromEntries(writeOps().map((o) => [hrKindOf(o.id), { money: o.hr.money === undefined ? isHrPayOp(o) : o.hr.money !== false, cancels: o.method === "DELETE" || UNDOES.test(o.id) }]));
export const hrDestructiveKinds = (): string[] => writeOps().filter(isDestructive).map((o) => hrKindOf(o.id));

/** scope ของเครื่องมือจากทะเบียน HR (= op.action) · เครื่องมือเขียนมือของ HR / นอก HR = null */
export const hrToolScope = (name: string): string | null => opOfTool(name)?.action ?? null;
/** L5 ▸ คีย์ของระบบงานบุคคลเองที่ขาด scope ของเครื่องมือนี้: scope ที่ขาด · [] = ไม่ขาด · null = เครื่องมือ/คีย์ไม่ใช่ของงานบุคคล หรือเป็นของพนักงานแต่ละคน */
export function hrToolScopesMissing(name: string, scopes: readonly string[]): string[] | null {
  const op = opOfTool(name);
  if (!op || op.hr.person || !scopes.some((s) => s.startsWith("hr."))) return null;
  return [op.action, ...op.hr.needs].filter((s) => !scopes.includes(s));
}
/** คีย์ที่ถือ scope ชุดนี้ใช้เครื่องมือนี้ได้ไหม (นอกทะเบียน HR = ไม่เกี่ยว คืน true) · ของตัวพนักงานเอง = ไม่ได้ทุกคีย์ */
export function hrToolAllowedForScopes(name: string, scopes: readonly string[]): boolean {
  const op = opOfTool(name);
  return !op || (!op.hr.person && [op.action, ...op.hr.needs].every((s) => scopes.includes(s)));
}
/** คนนี้ใช้เครื่องมือนี้ไม่ได้เพราะอะไร (null = ใช้ได้) — ด่านของการยื่นเครื่องมือ (ai/tool-access.ts) */
export function hrPersonToolRefusal(name: string, v: HrViewer): string | null {
  const op = opOfTool(name);
  if (!op) return `ไม่รู้จักเครื่องมือ "${name}"`;
  if (op.hr.handTool) return `ใช้เครื่องมือ ${op.hr.handTool} แทน (ข้อมูลชุดเดียวกัน)`;
  return hrPersonCanOp(v, op) ? null : hrPersonForbidden().message_th;
}

// ═════════════ 2. ผู้กระทำ + คำสั่ง ═════════════
/** คน = id + บทบาทของ session (สิทธิ์อ่านจากฐานใหม่เสมอ) · คีย์ = id (scope/ผู้ออก/ระบบ อ่านจากแถวคีย์) */
export type HrToolCtx = {
  tenantId: string;
  systemId?: string | null;
  person?: { userId: string; role: string } | null;
  key?: { keyId: string } | null;
  /** มาทางแอปภายนอกที่คนนี้เชื่อมด้วย OAuth (ToolCtx.external ของ MCP) — กติกาอยู่ที่ caller.ts */
  grant?: { grantId: string } | null;
  /** บทสนทนาของคำขอนี้ + ผู้ถามเป็นคนสร้างเองไหม (ai/tools-hr.ts อ่านจากรหัสบทสนทนา) — ไม่ส่ง = ไม่ใช่แชทส่วนตัว */
  conversationId?: string | null;
  ownChat?: boolean;
  /** มาจากภายนอกแต่ไม่รู้ชนิด (caller.ts N8) */
  unknown?: boolean;
};
export const HR_PRIVATE_CHAT_TH = "ข้อมูลเงินเดือน ยอดเงิน และเรื่องส่วนตัวของพนักงานตอบได้เฉพาะในแชทส่วนตัวของคุณกับผู้ช่วย เพราะห้องนี้มีคนอื่นอ่านได้ — เปิดแชทส่วนตัวแล้วถามใหม่อีกครั้ง";
/** เรื่องที่ไม่ใช่เงิน (บันทึก เหตุผล ประเภทการลา ตำแหน่งร้าน) — ข้อความไม่พูดถึงเงินเดือน */
export const HR_PRIVATE_CONTENT_TH = "เรื่องส่วนตัวของพนักงานและข้อมูลที่ร้านไม่เปิดให้ทุกคนเห็น คุยได้เฉพาะในแชทส่วนตัวของคุณกับผู้ช่วย เพราะห้องนี้มีคนอื่นอ่านได้ — เปิดแชทส่วนตัวแล้วสั่งใหม่อีกครั้ง";
const HR_WITHHELD_TH = "ตัดข้อความส่วนตัวของพนักงานออกแล้ว เพราะห้องนี้มีคนอื่นอ่านได้ — บอกผู้ใช้ว่ามีข้อความที่ไม่ได้แสดง และให้ถามใหม่ในแชทส่วนตัวถ้าต้องการอ่าน";

/**
 * ระบบ HR ของคำถามที่ไม่ระบุระบบ — สำหรับเครื่องมือเขียนมือนอกทะเบียน (pending_leaves · HRAPI-10-FIX F8)
 *   ปกติ = ระบบของบทสนทนา (ถ้าเป็นระบบ HR) → ระบบที่บัญชีผู้ถามผูกอยู่ → ระบบแรกของร้าน · `own` = คำตอบมีแต่แถวของผู้ถามเอง ⇒ ระบบที่ผูกมาก่อน
 */
export async function hrCallerSystem(tc: Pick<HrToolCtx, "tenantId" | "systemId" | "person">, own: boolean): Promise<string | null> {
  const linked = tc.person ? ((await employeeOfUser(tc.tenantId, tc.person.userId))?.systemId ?? null) : null;
  if (own && linked) return linked;
  const here = tc.systemId ? await hrSystemOf(tc.tenantId, tc.systemId) : null;
  return here ?? linked ?? hrSystemOf(tc.tenantId, undefined);
}

async function hrSystemOf(tenantId: string, asked: unknown, current?: string | null): Promise<string | null> {
  const db = tenantDb({ tenantId });
  const find = async (id: string) => (await db.appSystem.findFirst({ where: { id, type: "HR" }, select: { id: true } }))?.id ?? null;
  if (typeof asked === "string" && asked) return find(asked);
  return (current ? await find(current) : null) ?? (await db.appSystem.findFirst({ where: { type: "HR" }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true } }))?.id ?? null;
}

type Call = { input: unknown; params: Record<string, string>; hrSystemId?: string };
function callOf(op: HrApiOp, raw: unknown): Call | { error: string } {
  const { hrSystemId, ...rest } = isObj(raw) ? raw : {};
  if (hrSystemId !== undefined && hrSystemId !== null && typeof hrSystemId !== "string") return { error: T.bad };
  const params: Record<string, string> = {};
  for (const p of pathParamsOf(op)) {
    const v = rest[p];
    delete rest[p];
    if (typeof v !== "string" || !/^[\w.-]{1,64}$/.test(v)) return { error: `ต้องระบุ ${p} ให้ถูกต้อง` };
    params[p] = v;
  }
  const parsed = validateOpInput(op, rest);
  if (!parsed.ok) return { error: detailsMessageTh(parsed.details) };
  if (op.kind === "danger" && reasonOf(op, parsed.input).length < 5) return { error: "ต้องระบุเหตุผล (reason) อย่างน้อย 5 ตัวอักษร — ถามผู้ใช้ก่อนแล้วค่อยเสนออีกครั้ง" };
  return { input: parsed.input, params, ...(hrSystemId ? { hrSystemId } : {}) };
}
/** เหตุผลที่คัดลอกลงการ์ด/บันทึก = ของ op danger เท่านั้น (op อื่น ช่อง reason อาจเป็นเรื่องสุขภาพ — มติ R3) */
const reasonOf = (op: HrApiOp, input: unknown): string => (op.kind === "danger" && isObj(input) && typeof input.reason === "string" ? input.reason.trim() : "");
/** `person` = ผู้เรียกเป็นคน (คำของคน ไม่ใช่ของคีย์ — L5) · `human` = ข้อความขึ้นจอให้คนกดอ่าน (ไม่มีรหัสสำหรับโปรแกรม) */
const messageOf = (e: unknown, human = false, person = human): string => {
  const m = mapError(e);
  const own = person ? hrPersonWording(m.message_th) : null;
  if (own) return own;
  return m.hint && !(human && m.hint.startsWith(RESULT_CODE_HINT)) ? `${m.message_th} (${m.hint})` : m.message_th;
};

// ═════════════ 3. ผลให้โมเดล ═════════════
// eslint-disable-next-line no-control-regex
const UNSAFE = /[\u0000-\u001f\u007f-\u009f؜​-‏‪-‮⁠-⁩﻿]+/g;
const clean = (s: string, max = 500): string => {
  const chars = Array.from(s.replace(UNSAFE, " "));
  return chars.length > max ? `${chars.slice(0, max).join("")}…` : chars.join("");
};
/** ข้อความสะอาด + ตัดช่องต้องห้ามซ้ำ (output.ts — ผลของ op ผ่านชั้นนี้มาแล้วใน defineHrOp) */
function safe(v: unknown, keepNull = true, exposes: readonly string[] = [], whole: readonly string[] = []): unknown {
  if (typeof v === "string") return clean(v);
  if (Array.isArray(v)) return v.map((x) => safe(x, keepNull, exposes, whole));
  if (!isObj(v)) return v;
  return Object.fromEntries(Object.entries(v).filter(([k, x]) => x !== undefined && !isBlockedKey(k, exposes) && (keepNull || x !== null)).map(([k, x]) => [k, typeof x === "string" && whole.includes(k) ? clean(x, Infinity) : safe(x, keepNull, exposes, whole)]));
}
const fits = (v: unknown): boolean => Buffer.byteLength(JSON.stringify(v), "utf8") <= HR_AI_CAPS.bytes;
/** ผลอ่าน → ≤ 8 KB: รายการ = `rows` · เกิน = ตัดช่องว่าง (null) ก่อน แล้วตัดแถวท้ายของรายการที่ยาวสุด (truncated: true) */
export function hrToolBody(data: unknown, extra: Obj = {}, exposes: readonly string[] = [], whole: readonly string[] = []): Obj {
  const shape = (d: unknown): Obj => ({ ...(isObj(d) ? d : { rows: Array.isArray(d) ? d : [d] }), ...extra, notice: T.dataNotOrders });
  const full = shape(safe(data, true, exposes, whole));
  if (fits(full)) return full;
  const slim = shape(safe(data, false, exposes, whole));
  if (fits(slim)) return slim;
  const [key] = Object.entries(slim).filter(([, v]) => Array.isArray(v)).sort((a, b) => JSON.stringify(b[1]).length - JSON.stringify(a[1]).length)[0] ?? [];
  if (key) {
    // ตัวตัดรู้จักแต่ชื่อ `rows` — ผลที่มี `rows` ของตัวเองอยู่แล้ว (แต่รายการที่ยาวสุดชื่ออื่น) พักชื่อไว้ก่อน ไม่ทับทิ้ง
    const { [key]: long, ...rest } = slim;
    const { rows: other, ...base } = rest;
    // หน้าถัดไปนับจากหน้าเต็ม ไม่ใช่จากแถวที่ส่งจริง ⇒ ถูกตัดแล้วต้องไม่มีตัวชี้หน้าถัดไป (ใช้ต่อ = ข้ามแถวเงียบ ๆ)
    const { nextCursor: _cursor, page, ...keep } = base as Obj;
    const { hasMore: _more, ...pageLeft } = isObj(page) ? page : {};
    const { rows: kept, otherRows, cut: at, ...rest2 } = capHrToolResult({ ...keep, ...(isObj(page) ? { page: pageLeft } : {}), ...(other === undefined ? {} : { otherRows: other }), rows: long } as Obj, HR_AI_CAPS.bytes - 40);
    const out = { ...rest2, ...(other === undefined ? {} : { rows: otherRows }), cut: { ...(at as Obj), list: key }, [key]: kept };
    if (fits(out)) return out;
  }
  return { error: "ผลลัพธ์ยาวเกินกว่าจะส่งให้ผู้ช่วยได้ — ขอช่วงเวลาที่สั้นลง หรือระบุสาขา/พนักงาน" };
}

// ═════════════ 4. ผู้ช่วยเรียกเครื่องมือ ═════════════
/** `risk` = ใบนี้ต้องยืนยันสองชั้นแม้ kind เป็น NORMAL (`hr.escalate`) · `summary` = ข้อความบนการ์ดยืนยัน (คนเห็น) · `say` = ข้อความที่คืนผู้เรียก (คีย์ที่ไม่มีสิทธิ์อ่านรายชื่อไม่เห็นชื่อคน) */
export type HrOpToolOutcome = { mode: "error"; error: string } | { mode: "read"; body: Obj } | { mode: "propose"; kind: string; summary: string; say: string; payload: Obj; risk?: "DESTRUCTIVE" };
const fail = (error: string): HrOpToolOutcome => ({ mode: "error", error });

export async function runHrTool(tc: HrToolCtx, name: string, rawArgs: unknown): Promise<HrOpToolOutcome> {
  const op = opOfTool(name);
  if (!op) return fail(`ไม่รู้จักเครื่องมือ "${name}"`);
  const call = callOf(op, rawArgs);
  if ("error" in call) return fail(call.error);
  const caller = await hrCallerOf(tc, { skill: op.tool!.skill ?? "hr", write: needsProposal("hr", op) });
  if (!caller.ok) return fail(caller.error);
  let actor: ApiActor | null = null;
  if (tc.key) {
    actor = await hrToolKeyActor(tc.tenantId, tc.key.keyId);
    if (!actor) return fail(HR_DENY_TH);
    const no = op.hr.person ? hrChannelRefusal(op, { key: true, via: "tool" }) : null;
    if (no) return fail(no.message_th);
    if (call.hrSystemId && call.hrSystemId !== actor.systemId) return fail(T.no);
  } else if (tc.person) {
    const person = await loadHrPerson(tc.tenantId, tc.person.userId, tc.person.role);
    if (!person) return fail(T.no);
    const refused = hrPersonToolRefusal(name, person);
    if (refused) return fail(refused);
    // ของตัวพนักงานเอง: ไม่ระบุระบบ = ระบบที่บัญชีนี้ผูกอยู่ (ไม่ใช่ระบบแรกของร้าน/ระบบของหน้าที่เปิด)
    const mine = op.hr.person && !call.hrSystemId ? (await employeeOfUser(tc.tenantId, person.userId))?.systemId : undefined;
    const systemId = await hrSystemOf(tc.tenantId, call.hrSystemId ?? mine, tc.systemId);
    if (!systemId) return fail(T.no);
    actor = hrPersonActor("assistant", { tenantId: tc.tenantId, systemId }, person, op);
    if (caller.grantId) bindHrGrant(actor, caller.grantId, { payWithheld: !caller.payTopic && !op.hr.person }); // F2: ไม่ได้ติ๊กเงินเดือน = ไม่มียอดเงินจากเครื่องมือของหัวข้ออื่น
  }
  // เรื่องเงิน/ส่วนตัวออกทางนี้ไม่ได้ = "ห้องที่มีคนอื่น" (ตัดสินที่ caller.ts ที่เดียว)
  const shared = async (): Promise<boolean> => !(await caller.sensitive());
  if (!actor) return fail(T.person);
  try {
    bindHrOp(actor, op.id);
    const money = carriesMoney(op, actor, call);
    if ((money || isPrivateCall(op, actor, call)) && (await shared())) return fail(money ? HR_PRIVATE_CHAT_TH : HR_PRIVATE_CONTENT_TH);
    return !needsProposal("hr", op) ? await read(op, actor, call, shared) : await propose(op, actor, call, shared, caller);
  } catch (e) {
    // คำปฏิเสธของเรา (ApiError) = ข้อความให้โมเดล · อย่างอื่น = ของพังจริง ⇒ โยนต่อให้ runTool (MCP เก็บเป็นเรื่องแจ้งทีม)
    if (e instanceof ApiError) return fail(messageOf(e, false, !tc.key));
    throw e;
  }
}

/** ห้องที่มีคนอื่น: คำสั่งนี้ต้องปฏิเสธทั้งก้อนเพราะมีเรื่องส่วนตัว (`hr.private: true` / ฟังก์ชัน) */
const isPrivateCall = (op: HrApiOp, actor: ApiActor, call: Call): boolean => op.hr.private === true || (typeof op.hr.private === "function" && op.hr.private(targetCtx(op, actor, call)));
const carriesMoney = (op: HrApiOp, actor: ApiActor, call: Call): boolean => (typeof op.hr.money === "function" ? op.hr.money(targetCtx(op, actor, call)) : (op.hr.money ?? isHrPayOp(op)));

async function read(op: HrApiOp, actor: ApiActor, call: Call, shared: () => Promise<boolean>): Promise<HrOpToolOutcome> {
  // ถังเดียวกับ REST: สลิป/รายงานผ่าน MCP ไม่ได้โควตาเพิ่ม
  if (actor.keyId && rateKindOf(op) === "report") {
    const rl = await checkRateLimitDb(`hr:api:report:${actor.keyId}`, API_RATE_LIMITS.report);
    if (!rl.ok) return fail(`เรียกใช้ถี่เกินไป — รออีก ${rl.retryAfterSec ?? 60} วินาทีแล้วลองใหม่`);
  }
  const env = await runOpAsActor(op, actor, { input: call.input, params: call.params, requestId: `ai-${Date.now().toString(36)}` });
  // กันลืมประกาศ `money`: เห็นช่องเงินในผล = กติกาเดียวกัน
  if (op.hr.money === undefined && (hasMoneyKey(env.data) || hasMoneyKey(env.extra)) && (await shared())) return fail(HR_PRIVATE_CHAT_TH);
  const p = op.hr.private;
  const gone = new Set<string>();
  const data = typeof p === "object" && "strip" in p && (await shared()) ? withoutKeys(env.data, p.strip, gone) : env.data;
  // ตัวอ่านชนเพดานของมันเอง (ยังมีแถวนอกคำตอบ แต่ไม่รู้จำนวน) — บอกชื่อรายการ: ตัวผลเอง หรือรายการที่ยาวสุดในผล
  const capped = (env.extra as Obj | undefined)?.truncated === true;
  const [list, n] = Array.isArray(data) ? ["rows", data.length] : (Object.entries(isObj(data) ? data : {}).flatMap(([k, v]): [string, number][] => (Array.isArray(v) ? [[k, v.length]] : [])).sort((x, y) => y[1] - x[1])[0] ?? ["rows", 0]);
  return {
    mode: "read",
    body: hrToolBody(data, {
      ...(env.page ? { page: env.page } : {}),
      ...(env.extra ?? {}),
      ...(gone.size ? { withheld: { fields: [...gone].sort(), message: HR_WITHHELD_TH } } : {}),
      ...(typeof op.hr.money === "function" && hrPayWithheld(actor) ? { payWithheld: HR_GRANT_PAY_TH } : {}),
      ...(capped ? { cut: { list, shown: n, message: T.cut } } : {}),
    }, op.hr.exposes, op.hr.whole),
  };
}

const targetCtx = (op: HrApiOp, actor: ApiActor, call: Call) => ({ actor, ctx: { tenantId: actor.tenantId, systemId: actor.systemId }, params: call.params, input: isObj(call.input) ? call.input : {} });

type Basis = { hash: string; expect?: Exclude<HrBasis, string> };
const stable = (v: HrBasis): string => (typeof v === "string" ? v : JSON.stringify(Object.keys(v).sort().map((k) => [k, v[k]])));
const hashOf = (v: HrBasis): string => createHash("sha256").update(stable(v)).digest("base64url");
/** ข้อมูลที่ใช้ตัดสินใจ ณ ตอนนี้ — object = เก็บค่าไว้ใน payload ให้ handler (`hrExpected`) ด้วย */
async function basisOf(op: HrApiOp, actor: ApiActor, call: Call): Promise<Basis | null> {
  if (!op.hr.basis) return null;
  const v = await op.hr.basis(targetCtx(op, actor, call));
  const missing = (op.hr.expect ?? []).filter((k) => typeof v === "string" || v[k] === undefined || v[k] === null);
  if (missing.length) throw new Error(`HR op ${op.id}: basis ไม่มีค่า ${missing.join(", ")} ตามที่ประกาศใน hr.expect`);
  return typeof v === "string" ? { hash: hashOf(v) } : { hash: hashOf(v), expect: v };
}

/** ชื่อระบบบนการ์ด — เฉพาะร้านที่มีระบบงานบุคคลมากกว่าหนึ่ง */
async function systemLabel(actor: ApiActor): Promise<string> {
  const all = await tenantDb({ tenantId: actor.tenantId }).appSystem.findMany({ where: { type: "HR" }, select: { id: true, name: true }, take: 50 });
  return all.length > 1 ? `ระบบ ${typed(all.find((s) => s.id === actor.systemId)?.name) ?? actor.systemId}` : "";
}

/** การ์ดยืนยันทั้งใบ — ทุกช่องของ input ต้องมีบรรทัด (หรืออยู่ใน `covers` ของ target) */
async function cardOf(op: HrApiOp, actor: ApiActor, call: Call, t: { label: string; covers?: readonly string[] }): Promise<string> {
  const input = isObj(call.input) ? call.input : {};
  const lines = [...(await op.hr.card!(input, targetCtx(op, actor, call)))];
  const reason = reasonOf(op, input);
  if (reason && !lines.some((l) => l.f === "reason" || (Array.isArray(l.f) && l.f.includes("reason")))) lines.push(line("reason", "เหตุผล", typed(reason)));
  const bad = cardProblems(input, lines, t.covers ?? [], t.label, typedValues(op.input, input));
  if (bad.length) throw new Error(`HR op ${op.id}: การ์ดยืนยันไม่ครบ — ${bad.join(" · ")}`);
  if (nothingChanges(input, lines, t.covers ?? [])) throw hrUnprocessable("ไม่มีอะไรเปลี่ยน — ทุกช่องที่ส่งมาเท่ากับค่าปัจจุบันอยู่แล้ว จึงไม่ต้องเสนอ"); // HRAPI-FINAL-FIX L8 ◂
  const head = [op.label, t.label, await systemLabel(actor)];
  const card = renderCard(head, lines);
  if (!card) throw hrUnprocessable(tooLongTh(head, lines));
  return card;
}

/**
 * จุดเดียวที่ตัดสินว่า "ผู้เรียกเครื่องมือได้ข้อความอะไรกลับ" หลังเสนอ (`say`) · การ์ดเต็มอยู่ใน AiProposal.summary ให้คนกดเห็นเท่านั้น
 *   ผู้เรียกภายนอก (คีย์ API · แอปที่เชื่อมด้วย OAuth — caller.card = "name"): ชื่องานเท่านั้น (มติผู้คุม HRAPI-INT-2B) — ชื่อของเป้าหมายบอกเรื่องส่วนตัวได้ (ประเภทการลา · หัวข้อใบเตือน · ชื่อเพื่อนร่วมงาน · ยอด)
 *   ในแอป: งานของตัวพนักงานเองที่เป็นเรื่องส่วนตัว/เงิน = หัวการ์ด (งาน + เป้าหมาย) · อื่น ๆ = การ์ดเต็ม
 */
export function hrSayOf(op: Pick<HrApiOp, "label" | "hr">, card: "full" | "name", summary: string, targetLabel: string, secret: boolean): string {
  if (card === "name") return op.label;
  return op.hr.person && secret ? (renderCard([op.label, targetLabel], []) ?? op.label) : summary;
}

async function propose(op: HrApiOp, actor: ApiActor, call: Call, shared: () => Promise<boolean>, caller: Extract<HrCaller, { ok: true }>): Promise<HrOpToolOutcome> {
  if (!actorCanOp(actor, op)) throw hrScopeMissing(op.action);
  if (actor.kind === "apikey") for (const s of op.hr.needs) if (!actor.can(s)) throw hrScopeMissing(s);
  await assertHrActor(actor);
  if (op.hr.person) await assertHrSelf(actor); // ในห้องเลขา: เจ้าตัวกดใบของตัวเองได้ คนอื่นกดไม่ได้ (ai/secretary/approval-gate.ts)
  if (!op.hr.target || !op.hr.card) throw new Error(`HR op ${op.id}: ไม่มี target/card`); // โหลดทะเบียนไม่ผ่านอยู่แล้ว
  const basis = await basisOf(op, actor, call);
  const t = await op.hr.target(targetCtx(op, actor, call));
  if (!t.ok) throw hrNotFound();
  const summary = await cardOf(op, actor, call, t);
  const twoStep = op.hr.escalate ? await op.hr.escalate(targetCtx(op, actor, call)) : false;
  // การ์ดกับ basis อ่านคนละคำสั่ง — ข้อมูลขยับระหว่างนั้น = คนจะเห็นค่าเก่าแต่ผ่านด่านด้วยค่าใหม่ ⇒ ไม่เสนอ
  if (basis && (await basisOf(op, actor, call))?.hash !== basis.hash) throw hrForbidden(T.stale, "The data changed while this was being prepared. Propose it again.");
  if (hasMoneyText(summary) && (await shared())) return fail(HR_PRIVATE_CHAT_TH);
  return {
    mode: "propose",
    kind: hrKindOf(op.id),
    ...(twoStep ? { risk: "DESTRUCTIVE" as const } : {}),
    summary,
    say: hrSayOf(op, caller.card, summary, t.label, carriesMoney(op, actor, call) || isPrivateCall(op, actor, call)),
    payload: {
      ...call.params,
      ...(isObj(call.input) ? call.input : {}),
      opId: op.id,
      input: call.input,
      params: call.params,
      systemId: actor.systemId,
      ...(actor.kind === "apikey" ? { proposedByKeyId: actor.keyId } : { requestedByUserId: actor.userId, ...(caller.grantId ? { viaGrantId: caller.grantId } : {}) }),
      ...(basis ? { basis: basis.hash, ...(basis.expect ? { expect: basis.expect } : {}) } : {}),
    },
  };
}

// ═════════════ 5. คนกดยืนยัน (ai/proposals.ts) ═════════════
export type HrConfirmCtx = { tenantId: string; proposalId: string; userId: string | null; role: string };
type Confirm = { op: HrApiOp; actor: ApiActor; call: Call; basis: string | null };
export const HR_SELF_ONLY_TH = "รายการนี้เป็นของพนักงานที่ขอเอง — ต้องให้เจ้าตัวเป็นคนกดยืนยัน";
/** เหตุผลที่คนนี้กดไม่ได้ (ข้อเสนอคง PENDING) — นอกจากนี้ = ข้อความกลาง (ไม่บอกว่ามีข้อมูลอยู่) */
const REFUSED_TH: Readonly<Record<string, string>> = {
  REQUESTER: HR_SELF_ONLY_TH,
  KEY: "คีย์ API ที่เสนอรายการนี้ถูกเพิกถอน หมดอายุ หรือหมดสิทธิ์แล้ว จึงยืนยันไม่ได้ — ปิดรายการนี้ แล้วให้ผู้มีสิทธิ์สั่งใหม่ถ้ายังต้องการ",
  GRANT: "แอปภายนอกที่เสนอรายการนี้ถูกตัดการเชื่อมแล้ว จึงยืนยันไม่ได้ — ปิดรายการนี้ แล้วสั่งใหม่ถ้ายังต้องการ",
  LINKED: "บัญชีนี้ยังไม่ได้ผูกกับพนักงานในระบบงานบุคคลนี้ — ให้ผู้ดูแลผูกบัญชีก่อน",
  ERROR: "ตรวจรายการนี้ไม่ได้ชั่วคราว ยังไม่ได้ทำอะไร — ลองกดใหม่อีกครั้ง",
};

/** คีย์ที่เสนอยังใช้ได้ไหม: ไม่ถูกเพิกถอน/หมดอายุ · ยังผูกระบบนี้ · ยังมี scope ของ op · ผู้ออกยังเป็นเจ้าของร้าน */
async function proposerKeyOk(tenantId: string, keyId: string, systemId: string, op: HrApiOp): Promise<boolean> {
  const key = await hrToolKeyActor(tenantId, keyId);
  if (!key || key.systemId !== systemId || ![op.action, ...op.hr.needs].every((s) => key.can(s))) return false;
  try {
    await assertHrActor(key);
    return true;
  } catch (e) {
    if (e instanceof ApiError) return false;
    throw e;
  }
}

/** N4 ▸ ข้อเสนอที่มาทางแอปที่คนเชื่อม (`viaGrantId`): การเชื่อมนั้นของผู้ขอคนนั้นต้องยังอยู่ ณ ตอนกด — ใช้ทั้งงานของทะเบียนและงานเขียนมือ (hr/ai.ts) · ไม่ได้มาทางการเชื่อม = ผ่าน */
export async function proposerGrantOk(tenantId: string, p: Readonly<Record<string, unknown>>): Promise<boolean> {
  if (p.viaGrantId === undefined) return true;
  return typeof p.viaGrantId === "string" && typeof p.requestedByUserId === "string" && (await hrGrantAlive(tenantId, p.viaGrantId, p.requestedByUserId));
}

/** ข้อเสนอ + คนกด → คำสั่งพร้อมลงมือ · code = เหตุผลที่คนนี้ลงมือไม่ได้ */
async function confirmOf(c: HrConfirmCtx, kind: string, raw: unknown): Promise<Confirm | { code: string }> {
  const op = opOfKind(kind);
  const p = isObj(raw) ? raw : {};
  const by = typeof p.requestedByUserId === "string" ? p.requestedByUserId : null;
  const keyId = typeof p.proposedByKeyId === "string" ? p.proposedByKeyId : null;
  // ข้อเสนอทุกใบต้องรู้ผู้เสนอ (คนหรือคีย์ อย่างใดอย่างหนึ่ง)
  if (!op || p.opId !== op.id || typeof p.systemId !== "string" || !p.systemId || !by === !keyId) return { code: "PAYLOAD" };
  if (op.hr.person && (!c.userId || by !== c.userId)) return { code: "REQUESTER" };
  const person = await loadHrPerson(c.tenantId, c.userId, c.role);
  if (!person) return { code: "VIEWER" };
  if (!hrPersonCanOp(person, op)) return { code: "ROLE" };
  const systemId = await hrSystemOf(c.tenantId, p.systemId);
  if (!systemId) return { code: "SYSTEM" };
  if (keyId && !(await proposerKeyOk(c.tenantId, keyId, systemId, op))) return { code: "KEY" };
  if (p.viaGrantId !== undefined && !(await proposerGrantOk(c.tenantId, p))) return { code: "GRANT" };
  const parsed = validateOpInput(op, p.input);
  if (!parsed.ok) return { code: "PAYLOAD" };
  const params = Object.fromEntries(Object.entries(isObj(p.params) ? p.params : {}).filter((e): e is [string, string] => typeof e[1] === "string"));
  const actor = hrPersonActor("user", { tenantId: c.tenantId, systemId }, person, op);
  if (op.hr.person) {
    try {
      await assertHrSelf(actor);
    } catch (e) {
      if (e instanceof ApiError) return { code: "LINKED" };
      throw e;
    }
  }
  const basis = typeof p.basis === "string" ? p.basis : null;
  const expect = isObj(p.expect) ? (p.expect as Exclude<HrBasis, string>) : undefined;
  if (expect && hashOf(expect) !== basis) return { code: "PAYLOAD" };
  bindHrOp(actor, op.id, expect);
  return { op, actor, call: { input: parsed.input, params }, basis };
}

/** การ์ดที่คนอื่นเสนอไม่บอกว่าเป็นเงินของคนกด ⇒ เพิ่มบรรทัดบนการ์ดแล้วให้กดอีกครั้ง (ครั้งต่อไปเห็นบรรทัดแล้ว = ผ่าน) */
async function ownNote(c: HrConfirmCtx, own: string): Promise<string | null> {
  const db = tenantDb({ tenantId: c.tenantId });
  const row = await db.aiProposal.findFirst({ where: { id: c.proposalId }, select: { summary: true } });
  if (!row || row.summary.includes(own)) return null;
  await db.aiProposal.updateMany({ where: { id: c.proposalId, status: "PENDING" }, data: { summary: `${row.summary}\n- ระวัง: ${own}` } });
  return `${own} — เพิ่มไว้บนการ์ดแล้ว ยังไม่ได้ทำอะไร · ตรวจแล้วกดยืนยันอีกครั้งถ้าต้องการทำต่อ`;
}
/** คนนี้กดใบนี้ได้ไหม — ตรวจอย่างเดียว ไม่เขียนอะไร (code = เหตุผลที่กดไม่ได้) · ด่านก่อนจองกับกล่องรออนุมัติใช้ตัวนี้ตัวเดียว */
async function preClaimOf(c: HrConfirmCtx, kind: string, payload: unknown): Promise<{ code: string | null; own: string | null }> {
  try {
    const x = await confirmOf(c, kind, payload);
    if ("code" in x) return { code: x.code, own: null };
    if (!x.op.hr.target) return { code: null, own: null };
    const t = await x.op.hr.target(targetCtx(x.op, x.actor, x.call));
    if (!t.ok) return { code: t.gone ? null : "SCOPE", own: null }; // gone = ข้อมูลหายหลังเสนอ ⇒ ปล่อยให้ลงมือแล้วล้มครั้งเดียว
    return { code: null, own: x.op.hr.ownTh ? await x.op.hr.ownTh(targetCtx(x.op, x.actor, x.call)) : null };
  } catch (e) {
    return { code: e instanceof ApiError ? "SCOPE" : "ERROR", own: null }; // คำปฏิเสธของ target = ไม่มีสิทธิ์ · อย่างอื่น = ฐานข้อมูล/ระบบสะดุด (ไม่ใช่เรื่องสิทธิ์)
  }
}
/** N5 ▸ กล่องรออนุมัติ (ai/secretary/inbox.ts): คนนี้อนุมัติใบนี้ได้จริงไหม (สาขา · ด่านของคน · เป้าหมาย · ที่มา) = คำตอบเดียวกับตอนกดยืนยัน */
export const hrOpCanConfirm = async (c: HrConfirmCtx, kind: string, payload: unknown): Promise<boolean> => (await preClaimOf(c, kind, payload)).code === null;
/** ด่านก่อนจองข้อเสนอ: คนกดไม่มีสิทธิ์ของปุ่มนี้/มองไม่เห็นเป้าหมาย/ไม่ใช่เจ้าตัว/คีย์ที่เสนอใช้ไม่ได้แล้ว ⇒ ข้อความคงที่ + audit · ข้อเสนอคง PENDING · null = ผ่าน */
export async function hrOpPreClaim(c: HrConfirmCtx, kind: string, payload: unknown): Promise<string | null> {
  const { code, own } = await preClaimOf(c, kind, payload);
  if (!code) return own && (isObj(payload) ? payload.requestedByUserId : null) !== c.userId ? ownNote(c, own) : null;
  await writeAudit({ tenantId: c.tenantId, actorType: "USER", actorId: c.userId, action: "hr.ai.proposal.refused", targetType: "AiProposal", targetId: c.proposalId, after: { kind, code } });
  return REFUSED_TH[code] ?? T.no;
}

/** ข้อความหลังทำสำเร็จ — งานเขียนเสร็จแล้ว ⇒ ตัวสร้างข้อความพังก็ยังต้องตอบว่าสำเร็จ */
function doneText(op: HrApiOp, data: unknown): string {
  const plain = `${op.label}เรียบร้อยแล้ว`;
  if (typeof op.hr.doneTh !== "function") return op.hr.doneTh ?? plain;
  try {
    return clean(op.hr.doneTh(hrRawResult(data))) || plain;
  } catch {
    return plain;
  }
}

/** ลงมือหลังจอง — คืนข้อความไทย · ไม่สำเร็จ (โยน หรือบริการคืน ok:false) = โยน Error ไทย (ข้อเสนอเป็น FAILED) */
export async function dispatchHrOpKind(c: HrConfirmCtx, kind: string, payload: unknown): Promise<string> {
  const x = await confirmOf(c, kind, payload);
  if ("code" in x) throw new Error(REFUSED_TH[x.code] ?? T.no);
  const { op, actor, call } = x;
  try {
    if (op.hr.basis && x.basis !== (await basisOf(op, actor, call))?.hash) {
      await writeAudit({ tenantId: c.tenantId, actorType: "USER", actorId: c.userId, action: "hr.ai.proposal.stale", targetType: "AiProposal", targetId: c.proposalId, after: { kind, code: "CHANGED" } });
      throw new Error(T.stale);
    }
    const reason = reasonOf(op, call.input);
    const env = await runOpAsActor(op, actor, {
      input: call.input,
      params: call.params,
      requestId: `ai-proposal-${c.proposalId}`,
      idempotencyKey: c.proposalId,
      ...(reason ? { reason } : {}),
      audit: { proposalId: c.proposalId, actor: "ai-assistant" },
    });
    return doneText(op, env.data);
  } catch (e) {
    throw new Error(messageOf(e, true));
  }
}
