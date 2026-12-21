// tools.ts — สะพานระหว่าง "ทะเบียน op ของ HR" กับผู้ช่วย AI / MCP (HRAPI-0 · แบบ pos/api/tools.ts)
//
// ไม่มีตรรกะ HR ของตัวเอง: เครื่องมือ = op ที่ประกาศ `tool` ใน HR_OPS ⇒ สคีมา · สิทธิ์ · ผู้ดู · audit ตัวเดียวกับ REST
//   อ่าน          → รันทันที: คน = สมาชิกภาพของเขา (ไม่กว้างกว่าหน้าจอ) · คีย์ = scope ของคีย์ + ผู้ออกคีย์ยังเป็นเจ้าของร้าน
//   เขียน/อันตราย → คืนข้อเสนอ kind `hr.<op id>` (ai/proposals.ts เก็บ) — ลงมือเมื่อคนกดยืนยัน ด้วยสิทธิ์ของ "คนกด" ที่อ่านจากฐานใหม่
//                   idempotencyKey = id ข้อเสนอ · danger หรือ risk DESTRUCTIVE = ยืนยัน 2 ชั้น
//   ไม่มีสิทธิ์/มองไม่เห็นเป้าหมายตอนกด = ปฏิเสธก่อนจอง (ข้อเสนอคง PENDING) · ข้อมูลเปลี่ยนหลังเสนอ = ล้ม ไม่เขียนอะไร
// ผล ≤ 8 KB (HR_AI_CAPS) · ตัดคีย์ต้องห้ามซ้ำอีกชั้น (มติ R3) · ข้อความจากผู้ใช้ตัดอักขระควบคุม + ป้าย "ไม่ใช่คำสั่ง"
// 🔴 ห้าม import `@/lib/ai/*` (วงกลม) · ห้ามลาก `@/lib/env` (fitness F10) · ห้าม prisma ดิบ
import { createHash } from "node:crypto";
import { actorCanOp, type ApiActor } from "@/lib/api/actor";
import { jsonSchemaOf, type JsonSchema } from "@/lib/api/openapi";
import { rateKindOf } from "@/lib/api/op";
import { API_RATE_LIMITS } from "@/lib/api/require";
import { ApiError, mapError } from "@/lib/api/respond";
import { detailsMessageTh, runOpAsActor, validateOpInput } from "@/lib/api/run";
import { writeAudit } from "@/lib/core/audit";
import { tenantDb } from "@/lib/core/db";
import { checkRateLimitDb } from "@/lib/core/rate-limit-db";
import { capHrToolResult, HR_AI_CAPS, HR_AI_TEXT } from "../ai-rules";
import { hrPersonCanOp, hrPersonKeysOf, type HrApiOp, type HrViewer } from "./access";
import { assertHrActor, HR_DENY_TH, hrPersonActor, hrToolKeyActor, loadHrPerson } from "./actor";
import { hrChannelRefusal, hrNotFound, hrPersonForbidden, hrScopeMissing } from "./http-errors";
import { HR_OPS } from "./registry";

type Obj = Record<string, unknown>;
const T = HR_AI_TEXT.th;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

// ═════════════ 1. ทะเบียนเครื่องมือ ═════════════
export type HrOpToolInfo = { name: string; opId: string; skill: string; write: boolean; danger: boolean; description: string; parameters: JsonSchema };
export const HR_OP_SKILLS = ["hr", "hr_time", "hr_payroll", "hr_settings", "hr_self"] as const;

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
    write: op.kind !== "read",
    danger: isDestructive(op),
    description: [op.summary, op.tool!.hint].filter(Boolean).join(" "),
    parameters: parametersOf(op),
  }));
  return infoCache;
}

const PREFIX = "hr.";
export const hrKindOf = (opId: string): string => `${PREFIX}${opId}`;
const opOfKind = (kind: string): HrApiOp | undefined => (kind.startsWith(PREFIX) ? hrToolOps().find((o) => o.kind !== "read" && hrKindOf(o.id) === kind) : undefined);
export const isHrOpKind = (kind: string): boolean => !!opOfKind(kind);
const writeOps = () => hrToolOps().filter((o) => o.kind !== "read");
/** คีย์ของคนกดยืนยันต่อ kind (ตารางข้อเสนอ) — คีย์ RBAC ของปุ่มจริง ไม่ใช่ scope ของคีย์ API */
export const hrKindAccess = (): Record<string, { module: string; action: string }> => Object.fromEntries(writeOps().map((o) => [hrKindOf(o.id), { module: "hr", action: hrPersonKeysOf(o)[0]! }]));
/** kind ที่ปุ่มจริงยอมหลายคีย์ (ตัวใดตัวหนึ่ง) */
export const hrKindAnyOf = (): Record<string, readonly string[]> => Object.fromEntries(writeOps().filter((o) => hrPersonKeysOf(o).length > 1).map((o) => [hrKindOf(o.id), hrPersonKeysOf(o)]));
export const hrDestructiveKinds = (): string[] => writeOps().filter(isDestructive).map((o) => hrKindOf(o.id));

/** scope ของเครื่องมือจากทะเบียน HR (= op.action) · เครื่องมือเขียนมือของ HR / นอก HR = null */
export const hrToolScope = (name: string): string | null => opOfTool(name)?.action ?? null;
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
export type HrToolCtx = { tenantId: string; systemId?: string | null; person?: { userId: string; role: string } | null; key?: { keyId: string } | null };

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
  if (op.kind === "danger" && reasonOf(parsed.input).length < 5) return { error: "ต้องระบุเหตุผล (reason) อย่างน้อย 5 ตัวอักษร — ถามผู้ใช้ก่อนแล้วค่อยเสนออีกครั้ง" };
  return { input: parsed.input, params, ...(hrSystemId ? { hrSystemId } : {}) };
}
const reasonOf = (input: unknown): string => (isObj(input) && typeof input.reason === "string" ? input.reason.trim() : "");
const messageOf = (e: unknown): string => {
  const m = mapError(e);
  return m.hint ? `${m.message_th} (${m.hint})` : m.message_th;
};

// ═════════════ 3. ผลให้โมเดล ═════════════
/** คีย์ที่ไม่มีวันออกถึงโมเดล (มติ R3 · ชั้นที่สองหลัง serialize.ts) */
const BLOCKED = /^(nationalId|citizenId|sso(No|Number)|bank\w*|pin(Code|Hash)?|hasPin|phone\w*|email|address\w*|houseReg\w*|birthDate|emergency\w*|photo\w*|lat|lng|device\w*|linkedUserId|lineUserId|filedBy\w*)$/i;
// eslint-disable-next-line no-control-regex
const UNSAFE = /[\u0000-\u001f\u007f-\u009f؜​-‏‪-‮⁠-⁩﻿]+/g;
const clean = (s: string, max = 500): string => {
  const chars = Array.from(s.replace(UNSAFE, " "));
  return chars.length > max ? `${chars.slice(0, max).join("")}…` : chars.join("");
};
function safe(v: unknown, keepNull = true): unknown {
  if (typeof v === "string") return clean(v);
  if (Array.isArray(v)) return v.map((x) => safe(x, keepNull));
  if (!isObj(v)) return v;
  return Object.fromEntries(Object.entries(v).filter(([k, x]) => x !== undefined && !BLOCKED.test(k) && (keepNull || x !== null)).map(([k, x]) => [k, safe(x, keepNull)]));
}
const fits = (v: unknown): boolean => Buffer.byteLength(JSON.stringify(v), "utf8") <= HR_AI_CAPS.bytes;
/** ผลอ่าน → ≤ 8 KB: รายการ = `rows` · เกิน = ตัดช่องว่าง (null) ก่อน แล้วตัดแถวท้ายของรายการที่ยาวสุด (truncated: true) */
export function hrToolBody(data: unknown, extra: Obj = {}): Obj {
  const shape = (d: unknown): Obj => ({ ...(isObj(d) ? d : { rows: Array.isArray(d) ? d : [d] }), ...extra, notice: T.dataNotOrders });
  const full = shape(safe(data));
  if (fits(full)) return full;
  const slim = shape(safe(data, false));
  if (fits(slim)) return slim;
  const [key] = Object.entries(slim).filter(([, v]) => Array.isArray(v)).sort((a, b) => JSON.stringify(b[1]).length - JSON.stringify(a[1]).length)[0] ?? [];
  if (key) {
    const { [key]: rows, ...rest } = slim;
    const { rows: kept, ...cut } = capHrToolResult({ ...rest, rows } as Obj);
    const out = { ...cut, [key]: kept };
    if (fits(out)) return out;
  }
  return { error: "ผลลัพธ์ยาวเกินกว่าจะส่งให้ผู้ช่วยได้ — ขอช่วงเวลาที่สั้นลง หรือระบุสาขา/พนักงาน" };
}

// ═════════════ 4. ผู้ช่วยเรียกเครื่องมือ ═════════════
/** `summary` = ข้อความบนการ์ดยืนยัน (คนเห็น) · `say` = ข้อความที่คืนผู้เรียก (คีย์ที่ไม่มีสิทธิ์อ่านรายชื่อไม่เห็นชื่อคน) */
export type HrOpToolOutcome = { mode: "error"; error: string } | { mode: "read"; body: Obj } | { mode: "propose"; kind: string; summary: string; say: string; payload: Obj };
const fail = (error: string): HrOpToolOutcome => ({ mode: "error", error });

export async function runHrTool(tc: HrToolCtx, name: string, rawArgs: unknown): Promise<HrOpToolOutcome> {
  const op = opOfTool(name);
  if (!op) return fail(`ไม่รู้จักเครื่องมือ "${name}"`);
  const call = callOf(op, rawArgs);
  if ("error" in call) return fail(call.error);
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
    const systemId = await hrSystemOf(tc.tenantId, call.hrSystemId, tc.systemId);
    if (!systemId) return fail(T.no);
    actor = hrPersonActor("assistant", { tenantId: tc.tenantId, systemId }, person, op);
  }
  if (!actor) return fail(T.person);
  try {
    return op.kind === "read" ? await read(op, actor, call) : await propose(op, actor, call);
  } catch (e) {
    // คำปฏิเสธของเรา (ApiError) = ข้อความให้โมเดล · อย่างอื่น = ของพังจริง ⇒ โยนต่อให้ runTool (MCP เก็บเป็นเรื่องแจ้งทีม)
    if (e instanceof ApiError) return fail(messageOf(e));
    throw e;
  }
}

async function read(op: HrApiOp, actor: ApiActor, call: Call): Promise<HrOpToolOutcome> {
  // ถังเดียวกับ REST: สลิป/รายงานผ่าน MCP ไม่ได้โควตาเพิ่ม
  if (actor.keyId && rateKindOf(op) === "report") {
    const rl = await checkRateLimitDb(`hr:api:report:${actor.keyId}`, API_RATE_LIMITS.report);
    if (!rl.ok) return fail(`เรียกใช้ถี่เกินไป — รออีก ${rl.retryAfterSec ?? 60} วินาทีแล้วลองใหม่`);
  }
  const env = await runOpAsActor(op, actor, { input: call.input, params: call.params, requestId: `ai-${Date.now().toString(36)}` });
  return { mode: "read", body: hrToolBody(env.data, { ...(env.page ? { page: env.page } : {}), ...(env.extra ?? {}) }) };
}

const targetCtx = (op: HrApiOp, actor: ApiActor, call: Call) => ({ actor, ctx: { tenantId: actor.tenantId, systemId: actor.systemId }, params: call.params, input: isObj(call.input) ? call.input : {} });
const basisOf = async (op: HrApiOp, actor: ApiActor, call: Call): Promise<string | null> => (op.hr.basis ? createHash("sha256").update(await op.hr.basis(targetCtx(op, actor, call))).digest("base64url") : null);

async function propose(op: HrApiOp, actor: ApiActor, call: Call): Promise<HrOpToolOutcome> {
  if (!actorCanOp(actor, op)) throw hrScopeMissing(op.action);
  if (actor.kind === "apikey") for (const s of op.hr.needs) if (!actor.can(s)) throw hrScopeMissing(s);
  await assertHrActor(actor);
  const t = op.hr.target ? await op.hr.target(targetCtx(op, actor, call)) : null;
  if (t && !t.ok) throw hrNotFound();
  const summary = clean([op.label, t?.ok ? t.label : "", reasonOf(call.input) ? `เหตุผล: ${reasonOf(call.input)}` : ""].filter(Boolean).join(" · ").replace(/[<>[\]{}`*_#|~\\]/g, " "));
  const basis = await basisOf(op, actor, call);
  return {
    mode: "propose",
    kind: hrKindOf(op.id),
    summary,
    say: actor.can("hr.employee.read") ? summary : op.label,
    payload: { ...call.params, ...(isObj(call.input) ? call.input : {}), opId: op.id, input: call.input, params: call.params, systemId: actor.systemId, ...(basis ? { basis } : {}) },
  };
}

// ═════════════ 5. คนกดยืนยัน (ai/proposals.ts) ═════════════
export type HrConfirmCtx = { tenantId: string; proposalId: string; userId: string | null; role: string };
type Confirm = { op: HrApiOp; actor: ApiActor; call: Call; basis: string | null };

/** ข้อเสนอ + คนกด → คำสั่งพร้อมลงมือ · code = เหตุผลที่คนนี้ลงมือไม่ได้ */
async function confirmOf(c: HrConfirmCtx, kind: string, raw: unknown): Promise<Confirm | { code: string }> {
  const op = opOfKind(kind);
  const p = isObj(raw) ? raw : {};
  if (!op || p.opId !== op.id || typeof p.systemId !== "string" || !p.systemId) return { code: "PAYLOAD" };
  const person = await loadHrPerson(c.tenantId, c.userId, c.role);
  if (!person) return { code: "VIEWER" };
  if (!hrPersonCanOp(person, op)) return { code: "ROLE" };
  const systemId = await hrSystemOf(c.tenantId, p.systemId);
  if (!systemId) return { code: "SYSTEM" };
  const parsed = validateOpInput(op, p.input);
  if (!parsed.ok) return { code: "PAYLOAD" };
  const params = Object.fromEntries(Object.entries(isObj(p.params) ? p.params : {}).filter((e): e is [string, string] => typeof e[1] === "string"));
  return { op, actor: hrPersonActor("user", { tenantId: c.tenantId, systemId }, person, op), call: { input: parsed.input, params }, basis: typeof p.basis === "string" ? p.basis : null };
}

/** ด่านก่อนจองข้อเสนอ: คนกดไม่มีสิทธิ์ของปุ่มนี้/มองไม่เห็นเป้าหมาย ⇒ ข้อความคงที่ + audit · ข้อเสนอคง PENDING ให้ผู้มีสิทธิ์กด · null = ผ่าน */
export async function hrOpPreClaim(c: HrConfirmCtx, kind: string, payload: unknown): Promise<string | null> {
  let code: string | null = null;
  try {
    const x = await confirmOf(c, kind, payload);
    if ("code" in x) code = x.code;
    else if (x.op.hr.target) {
      const t = await x.op.hr.target(targetCtx(x.op, x.actor, x.call));
      if (!t.ok && !t.gone) code = "SCOPE"; // gone = ข้อมูลหายหลังเสนอ ⇒ ปล่อยให้ลงมือแล้วล้มครั้งเดียว
    }
  } catch {
    code = "ERROR";
  }
  if (!code) return null;
  await writeAudit({ tenantId: c.tenantId, actorType: "USER", actorId: c.userId, action: "hr.ai.proposal.refused", targetType: "AiProposal", targetId: c.proposalId, after: { kind, code } });
  return T.no;
}

/** ลงมือหลังจอง — คืนข้อความไทย · ไม่สำเร็จ = โยน Error ไทย (ข้อเสนอเป็น FAILED) */
export async function dispatchHrOpKind(c: HrConfirmCtx, kind: string, payload: unknown): Promise<string> {
  const x = await confirmOf(c, kind, payload);
  if ("code" in x) throw new Error(T.no);
  const { op, actor, call } = x;
  try {
    if (op.hr.basis && x.basis !== (await basisOf(op, actor, call))) {
      await writeAudit({ tenantId: c.tenantId, actorType: "USER", actorId: c.userId, action: "hr.ai.proposal.stale", targetType: "AiProposal", targetId: c.proposalId, after: { kind, code: "CHANGED" } });
      throw new Error(T.stale);
    }
    await runOpAsActor(op, actor, {
      input: call.input,
      params: call.params,
      requestId: `ai-proposal-${c.proposalId}`,
      idempotencyKey: c.proposalId,
      ...(reasonOf(call.input) ? { reason: reasonOf(call.input) } : {}),
      audit: { proposalId: c.proposalId, actor: "ai-assistant" },
    });
  } catch (e) {
    throw new Error(messageOf(e));
  }
  return op.hr.doneTh ?? `${op.label}เรียบร้อยแล้ว`;
}
