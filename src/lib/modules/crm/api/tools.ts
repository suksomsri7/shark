// tools.ts — สะพานระหว่าง "ทะเบียน op ของ REST CRM" กับ "ผู้ช่วย AI" (ใบ C1.10 · แบบเดียวกับ member/api/tools.ts)
//
// 🔴 ไม่มีตรรกะของ CRM เป็นของตัวเอง: ทุกอย่างที่ผู้ช่วยทำได้ = op ที่ประกาศ `tool` ไว้ใน `CRM_OPS` (14 ตัวของ R-E.4)
//    สคีมา · ตรวจ input · สิทธิ์ · audit = ตัวเดียวกับ REST (ผ่าน `src/lib/api/run.ts`)
//   อ่าน (kind read)            → รันทันทีด้วย actor `assistant` = สิทธิ์ของ "คนที่ถาม" ∩ ชุดอ่านของผู้ช่วย (AUDIT H3)
//                                  + ทีม/สาขาของคนนั้น (การมองเห็น C1.7 อ่านจาก userId ของเขา) · ไม่รู้ว่าใครถาม = ปฏิเสธ (ปิดไว้ก่อน)
//   เขียน (write/danger)        → **ไม่ทำ** คืน "ข้อเสนอ" kind `crm.<op id>` ให้คนกดยืนยัน · ตอนยืนยันรันด้วยสิทธิ์ของคนกดจริง
// 🔴 ผู้ช่วยไม่เห็นค่าอ่อนไหว (present() ของ op ตัดทิ้งเสมอเมื่อ actor เป็น assistant — แม้เจ้าของร้านถาม)
// 🔴 R-E.14 (PERMANENT RULE): ระบบ CRM รุ่นเดิม (uiVersion 1) — ทุก tool ตอบ error ภาษาไทย **ยกเว้น** `crm_create_lead`
//    ที่ยังเสนอ "kind เดิม" (`crm_create_lead` · payload name/phone/email) ให้ทางเดิมของ proposals.ts สร้างผู้ติดต่อเหมือนก่อน C1.10
// 🔴 ไฟล์นี้อยู่ในโมดูล จึงห้าม import `@/lib/ai/*` (วงกลม + เส้นข้ามโมดูล)

import { cardBody, cardText } from "@/lib/core/card-text"; // H2-R2 (M1) ◂
import { detailLines, idNamesWithin, missingIds, type IdNameMap } from "@/lib/api/payload-detail"; // H2-R2 (M4) ◂
import { OP_KIND_MISMATCH_TH } from "@/lib/api/op-kind-match"; // H2-R2 (M5) ◂
import { createHash } from "node:crypto";
import { tenantDb } from "@/lib/core/db";
import type { MembershipCtx } from "@/lib/core/rbac";
import type { ApiActor } from "@/lib/api/actor";
import { jsonSchemaOf, type JsonSchema } from "@/lib/api/openapi";
import type { ApiOp } from "@/lib/api/op";
import { mapError } from "@/lib/api/respond";
import { needsProposal } from "@/lib/api/risk";
import { detailsMessageTh, runOpAsActor, validateOpInput } from "@/lib/api/run";
import { crmCan } from "../access";
import { LEAD_STATUS_LABEL } from "../contacts-shared";
import { eraseRequestMessage, MEMBER_ERASE_REACH_TH } from "../erase-wait";
import { getCrmSettings } from "../settings";
import { shownStaffName } from "../staff-name";
import { visibleIdsAmong } from "../visibility"; // H2-R2 (M4 · X2) ◂
import { CRM_DENY_TH, crmScopesCan } from "./actor";
import { NAMED_TARGET_OPS, proposalTargets } from "./proposal-targets";
import { CRM_OPS } from "./registry";
import { maskPiiDeep } from "./serialize";

// ─────────────────────────────────────────────────────────────────────────────
// 1. ผู้กระทำของฝั่ง AI
// ─────────────────────────────────────────────────────────────────────────────

/** ชุดอ่านของผู้ช่วย — ตัดกับสิทธิ์จริงของคนที่ถามทุกครั้ง (คนที่ไม่มีคีย์อ่านรายงาน = ผู้ช่วยก็อ่านรายงานให้ไม่ได้) */
// CRM C2.11 ▸ + `crm.email.read` — tool `crm_email_thread` / `crm_draft_email` ต้องอ่านเธรดจดหมายได้เมื่อ **คนที่ถาม**
//   มีสิทธิ์นั้นจริง (ตัดกับสิทธิ์ของเขาทุกครั้ง — พนักงานที่ไม่มีคีย์อ่านอีเมล ผู้ช่วยก็อ่านให้ไม่ได้ · ข้อสอบ X2.5) ◂
// CRM C3.4 ▸ + `crm.commission.view` — tool `crm_commissions_mine` (op `commissions.mine`) · ตัดกับสิทธิ์ของคนที่ถามเสมอ (พนักงานที่ไม่มีคีย์นี้
//   ผู้ช่วยก็อ่านให้ไม่ได้) และบริการคืนเฉพาะแถวของ "คนที่ถาม" เอง ◂
// AI-COVERAGE (20 ธ.ค.) ▸ + คีย์ "จัดการ" ของ op อ่านที่เปิดเพิ่ม (คนซ้ำ · โควตา · คอมมิชชันรออนุมัติ · ลำดับติดตาม · กฎแจกลีด/คะแนน/อัตโนมัติ ·
//   ลิงก์ติดตาม · พอร์ทัล) — ยังตัดกับสิทธิ์จริงของคนที่ถาม (`crmCan`) ทุกครั้ง และผู้ช่วยรันเองได้เฉพาะ op read ⇒ ไม่เห็นเกินหน้าจอของคนนั้น ◂
const ASSISTANT_READ_SCOPES = [
  "crm.contact.read", "crm.company.read", "crm.deal.read", "crm.activity.read", "crm.record.read", "crm.report.view", "crm.email.read", "crm.commission.view",
  "crm.contact.merge", "crm.company.merge", "crm.quota.manage", "crm.commission.approve", "crm.sequence.manage", "crm.assignment.manage",
  "crm.score.manage", "crm.tracking.manage", "crm.automation.manage", "crm.portal.manage",
  "crm.contact.delete", // ใบ ง-E3 ▸ op อ่าน `contacts.privacy.eraseList` ใช้คีย์ลบ — ผู้ช่วยยังรันเองได้เฉพาะ op อ่าน (ขอ/ยกเลิก = ข้อเสนอ) ◂
  "crm.activity.create", // native C2a ▸ op อ่าน `activities.calls.prompt` ใช้คีย์ของแผ่นบันทึกสาย — ผู้ช่วยยังรันเองได้เฉพาะ op อ่าน ◂
] as const;

/** "ใครกำลังเรียก tool นี้" — ก้อนเดียวใช้ทั้งตอนผู้ช่วยเสนอและตอนคนกดยืนยัน */
export type CrmToolCtx = {
  tenantId: string;
  systemId?: string | null;
  /** คนที่ถาม/คนที่กดยืนยัน */
  userId?: string | null;
  role?: MembershipCtx["role"];
  unitAccess?: string[];
  permissions?: Record<string, unknown>;
  /** id ข้อเสนอ — คีย์กันซ้ำตอนลงมือ */
  proposalId?: string | null;
  /** SEC S1.8 รอบ 2 ▸ ป้ายผู้กระทำใน audit (`after.actor`) ของ dispatchCrmKind · ปริยาย "ai-assistant" · การย้อนของเลขาส่ง "ai-undo" ◂ */
  auditActor?: string;
  /** HRAPI-INT-3 (X1) ▸ แอปภายนอกที่คนเชื่อมโดยไม่ได้ติ๊กหัวข้อกะ/เวลา/ลา — คำตอบต้องไม่บอกกลาย ๆ ว่าใครลา แม้คนนั้นเองมีสิทธิ์ดู ◂ */
  leaveHidden?: boolean;
};

export type CrmCardViewer = Viewer;
type Viewer = { userId: string; role: MembershipCtx["role"]; unitAccess: string[]; permissions: Record<string, unknown> };

/**
 * คนที่ถามผู้ช่วยอยู่ตอนนี้ (AUDIT H3): ผู้เรียกบอกมาเอง (ctx มี role/permissions) → ไม่บอก = session ของคำขอปัจจุบัน
 * → ไม่มีทั้งสอง (คิว · เว็บฮุก · คีย์ API ของ /api/v1/ai/*) = null ⇒ อ่านไม่ได้ (มติผู้คุมงาน C1.10 ข้อ 8)
 */
async function viewerOf(ctx: CrmToolCtx): Promise<Viewer | null> {
  if (ctx.role !== undefined || ctx.permissions !== undefined) {
    if (!ctx.userId) return null;
    return { userId: ctx.userId, role: ctx.role ?? "STAFF", unitAccess: ctx.unitAccess ?? [], permissions: ctx.permissions ?? {} };
  }
  try {
    const { getAuth } = await import("@/lib/core/context");
    const auth = await getAuth();
    const active = auth?.active;
    if (!auth || !active || active.tenantId !== ctx.tenantId) return null;
    return {
      userId: auth.user.id,
      role: active.role,
      unitAccess: Array.isArray(active.unitAccess) ? (active.unitAccess as string[]) : [],
      permissions: (active.permissions ?? {}) as Record<string, unknown>,
    };
  } catch {
    return null; // นอกขอบเขตคำขอ (ไม่มี cookies()) = ไม่มีคนเปิดหน้าอยู่
  }
}

const memberActorOfViewer = (v: Viewer) => ({ userId: v.userId, role: v.role, unitAccess: v.role === "OWNER" ? ["*"] : v.unitAccess, permissions: v.permissions });

/** AUDIT-CLASS X2 / H3: actor ของผู้ช่วย = คนที่ถาม (บทบาท ทีม สาขา) · scope = ชุดอ่าน ∩ สิ่งที่คนนั้นทำได้จริง */
function assistantActor(tenantId: string, systemId: string, v: Viewer, leaveHidden = false): ApiActor {
  const m = memberActorOfViewer(v);
  const scopes = ASSISTANT_READ_SCOPES.filter((s) => crmCan(m, s));
  return {
    kind: "assistant",
    module: "crm",
    tenantId,
    systemId,
    userId: v.userId,
    keyName: "ผู้ช่วย AI",
    scopes,
    membership: { role: m.role, unitAccess: m.unitAccess, permissions: m.permissions },
    ...(leaveHidden ? { leaveHidden: true } : {}),
    can: (action) => (scopes as readonly string[]).includes(action),
    denyMessageTh: "ผู้ช่วยไม่มีสิทธิ์อ่านข้อมูลส่วนนี้ — บัญชีที่ถามยังไม่ได้รับสิทธิ์นี้จากเจ้าของร้าน",
  };
}

/** actor ของ "คนกดยืนยันข้อเสนอ" — สิทธิ์ = Membership จริง (K3.5) ตัดสินด้วย crmCan เดียวกับหน้าจอ · native B1: ประตูแอปใช้ตัวนี้ด้วย */
export function userActor(tenantId: string, systemId: string, ctx: CrmToolCtx): ApiActor {
  const m = { userId: ctx.userId ?? "", role: ctx.role ?? "STAFF", unitAccess: ctx.unitAccess ?? [], permissions: ctx.permissions ?? {} };
  return {
    kind: "user",
    module: "crm",
    tenantId,
    systemId,
    userId: ctx.userId ?? null,
    keyName: "ผู้ช่วย AI (ผู้ใช้ยืนยัน)",
    scopes: [],
    membership: { role: m.role, unitAccess: m.unitAccess, permissions: m.permissions },
    can: (action) => crmCan(m, action),
    denyMessageTh: CRM_DENY_TH,
  };
}

/** ระบบ CRM ของร้าน (id ที่ระบุต้องเป็นของร้านนี้ · ไม่ระบุ = ระบบแรก) + รุ่นหน้าจอ */
async function findCrmSystem(tenantId: string, systemId?: string | null): Promise<{ id: string; v2: boolean } | null> {
  // systemId ที่ส่งมาแต่ไม่ใช่ระบบ CRM ของร้าน (คีย์ผูกสมุดบัญชี/ระบบสมาชิก) = ใช้ระบบ CRM แรกของร้าน เหมือนเครื่องมือรุ่นเดิม
  const bound = systemId ? await tenantDb({ tenantId }).appSystem.findFirst({ where: { id: systemId, type: "CRM" }, select: { id: true } }) : null;
  const row = bound ?? (await tenantDb({ tenantId }).appSystem.findFirst({ where: { type: "CRM" }, orderBy: { createdAt: "asc" }, select: { id: true } }));
  if (!row) return null;
  let v2 = false;
  try {
    v2 = (await getCrmSettings({ tenantId, systemId: row.id })).uiVersion === 2;
  } catch {
    v2 = false;
  }
  return { id: row.id, v2 };
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. ทะเบียน tool (สร้างจาก CRM_OPS ตัวเดียว)
// ─────────────────────────────────────────────────────────────────────────────

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** ชื่ออาร์กิวเมนต์ของ path param — `/contacts/{id}` → contactId · `/objects/{key}/…` → objectKey */
function pathArgsOf(op: ApiOp): { arg: string; param: string }[] {
  const segs = op.path.split("/").filter(Boolean);
  const out: { arg: string; param: string }[] = [];
  segs.forEach((seg, i) => {
    if (!seg.startsWith("{") || !seg.endsWith("}")) return;
    const param = seg.slice(1, -1);
    if (param === "key") return void out.push({ arg: "objectKey", param });
    if (param !== "id") return void out.push({ arg: param, param });
    const owner = segs[i - 1] ?? "";
    const singular = owner === "companies" ? "company" : owner === "activities" ? "activity" : owner === "records" ? "record" : owner.replace(/s$/, "");
    out.push({ arg: `${singular}Id`, param });
  });
  return out;
}

/** C9 ▸ รหัสของแต่ละช่องหาได้จากเครื่องมือไหน — `crm_search` หาได้แค่ลูกค้า บริษัท ดีล ◂ */
const ARG_HINT: Readonly<Record<string, string>> = {
  contactId: "Contact id - find it with crm_search.",
  companyId: "Company id - find it with crm_search.",
  dealId: "Deal id - find it with crm_search.",
  activityId: "Activity id - find it with crm_list_activities or crm_activities_due.",
  objectKey: "Key of the custom object type - find it with crm_objects.",
  recordId: "Record id - find it with crm_records_query.",
  pipelineId: "Pipeline id - find it with crm_pipelines.",
  stageId: "Stage id - find it with crm_pipelines.",
  threadKey: "Thread key - find it with crm_email_thread.",
  sequenceId: "Sequence id - find it with crm_sequences.",
  enrollmentId: "Enrollment id (not the sequence id). No tool lists enrollments.",
  linkId: "Tracked link id - find it with crm_tracking_links.",
  commissionId: "Commission row id - find it with crm_commissions_pending or crm_commissions.",
  tab: "Report tab: overview, forecast, funnel, reps, activities, lost, sources or scores.",
};

function parametersOf(op: ApiOp): JsonSchema {
  const base = op.input ? jsonSchemaOf(op.input, "input") : {};
  const properties: Record<string, unknown> = {};
  const required: string[] = [];
  for (const { arg } of pathArgsOf(op)) {
    properties[arg] = { type: "string", minLength: 1, maxLength: 64, description: ARG_HINT[arg] ?? "Id of the record this operation works on." };
    required.push(arg);
  }
  const baseProps = isRecord(base.properties) ? base.properties : {};
  for (const [k, v] of Object.entries(baseProps)) properties[k] = v;
  if (Array.isArray(base.required)) for (const r of base.required) required.push(String(r));
  const schema: JsonSchema = { type: "object", properties, additionalProperties: false };
  if (required.length > 0) schema.required = required;
  if (base.$defs !== undefined) schema.$defs = base.$defs;
  return schema;
}

export type CrmToolInfo = { name: string; opId: string; write: boolean; danger: boolean; description: string; parameters: JsonSchema };

let toolCache: CrmToolInfo[] | null = null;

export function crmToolOps(): ApiOp[] {
  return CRM_OPS.filter((o) => o.tool);
}

export function crmToolInfos(): CrmToolInfo[] {
  if (toolCache) return toolCache;
  toolCache = crmToolOps().map((op) => ({
    name: op.tool!.name,
    opId: op.id,
    write: needsProposal("crm", op),
    danger: op.kind === "danger" || op.tool!.risk === "DESTRUCTIVE",
    description: [op.summary, op.tool!.hint ?? ""].filter(Boolean).join(" "),
    parameters: parametersOf(op),
  }));
  return toolCache;
}

export function crmToolNames(): string[] {
  return crmToolInfos().map((t) => t.name);
}

const KIND_PREFIX = "crm.";

/** ประเภทข้อเสนอของ op CRM — `crm.<op id>` เช่น `crm.deals.create` */
export function crmKindOf(opId: string): string {
  return `${KIND_PREFIX}${opId}`;
}

export function isCrmKind(kind: string): boolean {
  return kind.startsWith(KIND_PREFIX) && crmToolOps().some((o) => needsProposal("crm", o) && crmKindOf(o.id) === kind);
}

/** สิทธิ์ต่อ kind (ด่าน `assertCan` ของ proposals.ts ตอนกดยืนยัน) — ดึงจาก `op.action` ตรง ๆ */
export function crmKindAccess(): Record<string, { module: string; action: string }> {
  const out: Record<string, { module: string; action: string }> = {};
  for (const op of crmToolOps()) if (needsProposal("crm", op)) out[crmKindOf(op.id)] = { module: "crm", action: op.action };
  return out;
}

/** kind ที่ต้องยืนยัน 2 ชั้น = op ชนิด danger ที่เปิดเป็น tool + AI-COVERAGE ▸ op เขียนที่ประกาศ `tool.risk: "DESTRUCTIVE"` (ถึงลูกค้า · เงิน) ◂ */
export function crmDestructiveKinds(): string[] {
  return crmToolOps().filter((o) => o.kind === "danger" || o.tool?.risk === "DESTRUCTIVE").map((o) => crmKindOf(o.id));
}

/** scope ที่ต้องมีเพื่อเรียก tool นี้ (= op.action) · null = ไม่ใช่ tool ของ CRM */
export function crmToolScope(toolName: string): string | null {
  return crmToolOps().find((o) => o.tool?.name === toolName)?.action ?? null;
}

/**
 * AUDIT H1: คีย์ API ที่มี scope ชุดนี้เรียก tool ของ CRM ตัวนี้ได้ไหม (tool นอก CRM = ไม่เกี่ยว → true)
 * คีย์ที่ไม่มี `crm.*` สักตัว (คีย์ของโมดูลอื่น/คีย์เปล่า) = ปฏิเสธ **ทุก** tool ของ CRM รวม `crm_create_lead` รุ่นเดิม
 */
export function crmToolAllowedForScopes(toolName: string, scopes: string[]): boolean {
  const action = crmToolScope(toolName);
  if (action === null) return true;
  return crmScopesCan(scopes, action);
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. เตรียมคำสั่ง · ผลลัพธ์ · สรุปไทย
// ─────────────────────────────────────────────────────────────────────────────

type Prepared = { op: ApiOp; input: unknown; params: Record<string, string> };

function prepareCall(op: ApiOp, rawArgs: unknown): { ok: true; prepared: Prepared } | { ok: false; error: string } {
  const args = isRecord(rawArgs) ? { ...rawArgs } : {};
  const params: Record<string, string> = {};
  const rest: Record<string, unknown> = {};
  const pathArgs = pathArgsOf(op);
  for (const [k, v] of Object.entries(args)) {
    const hit = pathArgs.find((p) => p.arg === k);
    if (hit) {
      if (typeof v !== "string" || v.trim() === "") return { ok: false, error: `ค่า ${k} ต้องเป็นรหัส (id) ที่ไม่ว่าง` };
      params[hit.param] = v.trim();
      continue;
    }
    rest[k] = v;
  }
  const missing = pathArgs.filter((p) => params[p.param] === undefined).map((p) => p.arg);
  if (missing.length > 0) return { ok: false, error: `ต้องระบุ ${missing.join(", ")} ด้วย` };
  const parsed = validateOpInput(op, rest);
  if (!parsed.ok) return { ok: false, error: detailsMessageTh(parsed.details) };
  return { ok: true, prepared: { op, input: parsed.input, params } };
}

const MAX_ROWS = 20;

/** ผลที่ส่งให้โมเดล — ตัดให้สั้นพอคุยรู้เรื่อง (ไทยกิน token ~4 เท่าของอังกฤษ) */
function trimResult(value: unknown): unknown {
  if (Array.isArray(value)) {
    const rows = value.slice(0, MAX_ROWS).map(trimResult);
    return value.length > MAX_ROWS ? [...rows, `…แสดง ${MAX_ROWS} จาก ${value.length} รายการ`] : rows;
  }
  if (!isRecord(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    if (v === null || v === undefined) continue;
    out[k] = trimResult(v);
  }
  return out;
}

const baht = (satang: number) => `฿${(satang / 100).toLocaleString("th-TH")}`;

const thaiWhen = (v: unknown): string => {
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isNaN(d.getTime()) ? "เวลาที่ระบุ" : d.toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" });
};

/** ช่องที่บรรทัดหัวแสดงค่าเต็มแล้ว (ที่เหลือทุกช่องอยู่ในบรรทัดรายละเอียด) · `rows` = นำเข้าทีละหลายร้อยแถว บอกจำนวน */
const HEAD_KEYS = ["firstName", "lastName", "name", "title", "valueSatang", "expectedCloseAt", "nextStep", "subject", "body", "note", "description", "optOut", "targetSatang", "targetDeals", "enabled", "rows"];
/** ช่องในเนื้อคำสั่งที่ `proposalTargets` ตั้งชื่อให้ (ของ `NAMED_TARGET_OPS`) */
const TARGET_KEYS = ["contactId", "dealId", "companyId", "pipelineId", "parentCompanyId"];

/**
 * AUDIT-CLASS X2 ▸ ชื่อของรหัสที่อ้าง เฉพาะแถวที่ **คนที่ถามมองเห็น** (ผู้ติดต่อ/บริษัท/ดีล/กิจกรรม/ระเบียนของทีมอื่น = เหมือนไม่พบ — ไม่บอกว่ามีอยู่) ·
 *   การติดตามตามลูกค้าที่มันสังกัด · ค่าคอมมิชชันตามดีล + สิทธิ์อนุมัติ (H2-R3 ก1)
 *   ไม่รู้ตัวคน (คีย์ API) = ครบทุกชื่อ: การ์ดนั้นมีแต่เจ้าของร้านที่เห็น และ AI ได้กลับแค่บรรทัดหัวซึ่งไม่มีชื่อแถว
 */
async function visibleNames(tenantId: string, systemId: string, viewers: readonly Viewer[], ...values: unknown[]): Promise<IdNameMap> {
  const names = await idNamesWithin(tenantId, ["crm", "shop", "org"], { crm: systemId }, ...values);
  names.bound = true;
  // native C8 ▸ ชื่อพนักงานในทุกข้อความของข้อเสนอ (หัวที่กลับไปถึง AI ภายนอก · บรรทัดรายละเอียด) = กติกาเดียวกับคำตอบของ op ◂
  for (const [id, n] of names) if (names.nameFor("userId", id) !== undefined) names.set(id, shownStaffName(n));
  if (viewers.length === 0 || names.guards.size === 0) return names;
  const { toMemberActor } = await import("@/lib/modules/member"); // แบบเดียวกับ visibility.visibleIdsForViewer (กันวงโหลด)
  for (const viewer of viewers) {
    const m = memberActorOfViewer(viewer);
    const actor = toMemberActor(viewer.userId, m);
    for (const entity of ["CONTACT", "COMPANY", "DEAL", "ACTIVITY", "RECORD"] as const) {
      const rows = [...names.guards].filter(([, g]) => g.kind === entity);
      if (rows.length === 0) continue;
      const seen = await visibleIdsAmong(tenantId, actor, entity, rows.map(([, g]) => g.id), { systemId });
      names.hide(rows.filter(([, g]) => !seen.has(g.id)).map(([id]) => id));
    }
    // ค่าคอมมิชชัน: ตัวตัดสินเดียวกับด่านตอนเสนอและจออนุมัติ (`commissions.get`) + สิทธิ์อนุมัติ — เดิมเทียบแถวดีลเอง ⇒ ดีลหายไปแล้วเจ้าของร้านไม่เห็นยอดที่กำลังจะอนุมัติ ◂
    const comms = [...names.guards].filter(([, g]) => g.kind === "COMMISSION").map(([id]) => id);
    if (comms.length === 0) continue;
    const { get } = await import("../commissions");
    const ok = await Promise.all(comms.map((id) => (crmCan(m, "crm.commission.approve") ? get({ tenantId, systemId, actorUserId: viewer.userId }, m, id).then(() => true, () => false) : false)));
    names.hide(comms.filter((_id, i) => !ok[i]));
  }
  return names;
}

/**
 * สรุปภาษาไทยของข้อเสนอ (การ์ดยืนยัน) — ทำอะไรกับใคร + **ค่าใหม่ทุกช่องที่จะเปลี่ยน** (H2-R2 M4: เบอร์ · อีเมล · ชื่อขั้น · ชื่อผู้ดูแล)
 *   `targets` = ชื่อเป้าหมายจาก `proposalTargets` (คนที่เสนอมองเห็นทุกตัวแล้ว · ปิดเบอร์/อีเมลในชื่อ) — อยู่บนการ์ดเท่านั้น ไม่เข้าบรรทัดหัวและ `publicHead`
 *   ค่าติดต่ออยู่ในบรรทัดรายละเอียดเท่านั้น: โมเดล/บันทึกการกระทำได้แค่บรรทัดแรก (`summaryHead`) · คนที่ยืนยันงานนี้ไม่ได้เห็นแบบปิดเบอร์/อีเมล (ai/pii-view.ts)
 */
async function summarize(p: Prepared, tenantId: string, systemId: string, viewers: readonly Viewer[], targets: readonly string[]): Promise<{ text: string; publicHead: string }> {
  const b = isRecord(p.input) ? p.input : {};
  // H2-R3 (ก1) ▸ รหัสใน path ใช้ชื่อช่องที่บอกชนิดแถว (activityId · commissionId …) ⇒ รู้ว่าต้องค้นตารางไหน ◂
  const own = Object.fromEntries(pathArgsOf(p.op).filter(({ param }) => p.params[param] !== undefined).map(({ arg, param }) => [arg in b ? param : arg, p.params[param]!]));
  const names = await visibleNames(tenantId, systemId, viewers, own, b);
  // การ์ดของคำสั่งที่บอกเป้าหมายไม่มีเบอร์/อีเมลที่พิมพ์ไว้ในชื่อ — ทางที่ไม่มี `targets` (แก้ใบแล้วมีคนมองไม่เห็นบางตัว) ก็ต้องเหมือนกัน ◂
  if (NAMED_TARGET_OPS.has(p.op.id)) for (const [id, n] of names) names.set(id, String(maskPiiDeep(n)));
  const parts: string[] = [p.op.label]; // ข้อเท็จจริงของเซิร์ฟเวอร์ (มาก่อน)
  const ownKey = Object.keys(own).find((k) => own[k] === p.params.id);
  const target = p.params.id && ownKey ? names.nameFor(ownKey, p.params.id) : undefined;
  // 🔴 ชื่อในบรรทัดหัวกลับไปถึง AI ภายนอก ⇒ ใช้ได้เฉพาะแถวที่เป็นชนิดของช่องนั้นจริง (รหัสลูกค้า/ดีลในช่องขั้น = คำกลาง) ◂
  const picked = (k: "stageId" | "sequenceId" | "userId"): string => names.nameFor(k, String(b[k])) ?? "ที่เลือก";
  const free: string[] = []; // ค่าที่ผู้เรียกพิมพ์ (อยู่ท้าย)
  const name = [b.firstName, b.lastName].filter((x) => typeof x === "string" && x).join(" ");
  if (name) free.push(`"${name}"`);
  if (typeof b.name === "string" && b.name) free.push(`"${b.name}"`);
  if (typeof b.title === "string" && b.title) free.push(`"${b.title}"`);
  if (typeof b.valueSatang === "number") parts.push(`มูลค่า ${baht(b.valueSatang)}`);
  if (typeof b.stageId === "string") parts.push(`ไปขั้น "${picked("stageId")}"`);
  if (typeof b.expectedCloseAt === "string") parts.push(`คาดว่าปิด ${b.expectedCloseAt}`);
  if (typeof b.nextStep === "string" && b.nextStep) free.push(`ขั้นถัดไป: ${b.nextStep}`);
  if (isRecord(b.deal) && typeof b.deal.title === "string") free.push(`เปิดดีล "${b.deal.title}"`);
  if (isRecord(b.company) && isRecord(b.company.new) && typeof b.company.new.name === "string") free.push(`สร้างบริษัท "${b.company.new.name}"`);
  // CRM C2.11 ▸ ข้อเสนอของชุดที่สอง: หัวข้อจดหมาย · ลำดับที่จะใส่ · ผู้ดูแลที่จะมอบให้ (การ์ดยืนยันต้องบอกว่ากำลังจะทำอะไรกับใคร) ◂
  if (typeof b.subject === "string" && b.subject) free.push(`หัวข้อ "${b.subject}"`);
  // ข้อความที่จะถูกบันทึกแสดงทั้งหมด (ไม่ตัด) — คนอนุมัติต้องอ่านได้ครบ
  for (const [k, label] of [["body", "เนื้อหา"], ["note", "หมายเหตุ"], ["description", "รายละเอียด"]] as const) {
    const v = b[k];
    if (typeof v === "string" && v.trim()) free.push(`${label}: ${v.trim()}`);
  }
  if (typeof b.sequenceId === "string" && b.sequenceId) parts.push(`เข้าลำดับการติดตาม "${picked("sequenceId")}"`);
  if (typeof b.userId === "string" && b.userId) parts.push(`มอบให้ผู้ดูแล "${picked("userId")}"`);
  if (b.userId === null) parts.push("เอาผู้ดูแลออก");
  // REVIEW-FIX S2 ▸ การ์ดต้องบอก "ค่าที่ตัดสินใจ" ให้ชัด — ไม่ใช่แค่ชื่อคำสั่ง (ภาษาคนทั่วไป ไม่ใช้ศัพท์เทคนิค) ◂
  if (typeof b.optOut === "boolean") {
    if (p.op.id === "contacts.setTrackingOptOut") parts.push(b.optOut ? "ลูกค้าไม่ต้องการให้ติดตามการเปิดอ่านอีเมลและการกดลิงก์" : "ให้ติดตามการเปิดอ่านอีเมลและการกดลิงก์ได้อีก");
    else parts.push(b.optOut ? "ตั้งเป็น ไม่รับข่าวสาร (ลูกค้าไม่ต้องการรับการตลาด)" : "ตั้งเป็น กลับมารับข่าวสารได้ (เปิดรับการตลาดอีกครั้ง)");
  }
  if (Array.isArray(b.rows)) parts.push(`นำเข้า ${b.rows.length.toLocaleString("th-TH")} แถว`);
  if (typeof b.targetSatang === "number") parts.push(`เป้าขาย ${baht(b.targetSatang)}`);
  if (typeof b.targetDeals === "number") parts.push(`เป้าจำนวนดีล ${b.targetDeals.toLocaleString("th-TH")} ดีล`);
  if (b.ownerType === "TEAM" || b.ownerType === "USER") parts.push(`${b.ownerType === "TEAM" ? "ของทีมที่เลือก" : "ของพนักงานที่เลือก"}${typeof b.periodKey === "string" ? ` งวด ${b.periodKey}` : ""}`);
  if (typeof b.enabled === "boolean") parts.push(b.enabled ? "เปิดใช้งาน" : "ปิดไว้");
  // native C2a ▸ บันทึกสาย · ความยินยอม · ย้ายสายงาน · บริษัทแม่ — ค่าที่คนยืนยันต้องเห็นครบ (ค่าที่ผู้เรียกพิมพ์อยู่ท้าย) ◂
  const shown: string[] = []; // ช่องของสี่คำสั่งนี้ที่บอกในหัวแล้ว
  if (p.op.id === "activities.calls.log") {
    parts.push(b.direction === "IN" ? "สายเข้า" : "สายออก");
    if (typeof b.durationSec === "number") parts.push(`นาน ${b.durationSec.toLocaleString("th-TH")} วินาที`);
    if (b.startAt) parts.push(`เริ่ม ${thaiWhen(b.startAt)}`);
    if (b.remindAt) parts.push(`เตือน ${thaiWhen(b.remindAt)}`);
    free.push(`ผล: ${String(b.outcome)}`);
    if (isRecord(b.nextTask)) {
      parts.push(`มีงานถัดไป${b.nextTask.type === "CALL" ? " (โทร)" : b.nextTask.type === "MEETING" ? " (นัดหมาย)" : ""} กำหนด ${thaiWhen(b.nextTask.dueAt)}`);
      free.push(`งานถัดไป "${String(b.nextTask.title)}"`);
    }
    shown.push("direction", "outcome", "durationSec", "startAt", "remindAt", "nextTask", ...Object.keys(b).filter((k) => b[k] === null)); // null = ไม่ได้ระบุ (แถวใหม่ ไม่มีค่าให้ล้าง)
  }
  if (p.op.id === "contacts.consents.set") {
    parts.push(b.granted ? "ลูกค้ายินยอมให้ติดต่อ" : "ลูกค้าถอนความยินยอม");
    free.push(`ช่องทาง ${String(b.channel)}`);
    shown.push("channel", "granted");
    if (isRecord(b.expected)) {
      parts.push(`บันทึกเฉพาะเมื่อสถานะยังเป็น "${b.expected.granted === null ? "ยังไม่เคยบันทึก" : b.expected.granted ? "ยินยอม" : "ไม่ยินยอม"}"`); // native C2b ◂
      shown.push("expected");
    }
  }
  // ใบ ง-E3 ▸ คนยืนยันต้องรู้ว่ายังไม่ลบทันที และเรื่องสมาชิกขึ้นกับสิทธิ์ของคนยืนยันเอง ◂
  if (p.op.id === "contacts.privacy.eraseRequest") parts.push("ยังไม่ลบทันที รอ 7 วันนับจากวันที่ยืนยัน ระหว่างนั้นยกเลิกได้", "ครบกำหนดแล้วลบถาวร กู้คืนไม่ได้ — ถ้าไม่ได้ลบสมาชิกด้วย จะลบเฉพาะข้อมูลในระบบ CRM นี้", "ถ้าเป็นสมาชิกด้วย ข้อมูลสมาชิกถูกลบตามเฉพาะเมื่อผู้ยืนยันมีสิทธิ์ลบข้อมูลสมาชิก (ร้านที่ตั้งสายอนุมัติไว้ต้องอนุมัติก่อน)", MEMBER_ERASE_REACH_TH);
  if (p.op.id === "contacts.privacy.eraseCancel") parts.push("ข้อมูลของลูกค้าในระบบ CRM นี้จะไม่ถูกลบ");
  if (p.op.id === "contacts.setLeadStatus" && typeof b.expected === "string") {
    parts.push(`เปลี่ยนเฉพาะเมื่อสถานะยังเป็น "${LEAD_STATUS_LABEL[b.expected as keyof typeof LEAD_STATUS_LABEL] ?? b.expected}"`); // native C2b ◂
    shown.push("expected");
  }
  if (p.op.id === "deals.lines.set" && b.expected) {
    parts.push("บันทึกเฉพาะเมื่อรายการยังไม่ถูกแก้หลังจากที่อ่าน");
    shown.push("expected");
  }
  if (p.op.id === "companies.create" && typeof b.force === "boolean") {
    parts.push(b.force ? "เพิ่มแม้มีบริษัทชื่อคล้ายกัน" : "ถ้ามีบริษัทชื่อคล้ายกันจะยังไม่เพิ่ม");
    shown.push("force");
  }
  if (p.op.id === "deals.pipeline.set") parts.push("ไปขั้นแรกของสายงานนั้น");
  if (p.op.id === "companies.setParent" && b.parentCompanyId === null) {
    parts.push("เอาบริษัทแม่ออก");
    shown.push("parentCompanyId");
  }
  if (["contacts.setOptOut", "contacts.setTrackingOptOut", "contacts.consents.set"].includes(p.op.id)) {
    parts.push("บันทึกที่มาเป็น ระบบภายนอก (API)"); // native C2b ข้อ 16 ▸ ค่า source ที่ผู้เรียกส่งไม่มีผล ◂
    shown.push("source");
  }
  // ช่องที่หัวแสดงชื่อจริงแล้วไม่ซ้ำ · หาชื่อไม่เจอ = ให้บรรทัดรายละเอียดบอกว่าไม่พบ
  const skip = new Set([...HEAD_KEYS, ...shown]);
  if (target) for (const [k, v] of Object.entries(own)) if (v === p.params.id) skip.add(k);
  for (const k of ["stageId", "sequenceId", "userId"]) if (typeof b[k] === "string" && names.nameFor(k, b[k] as string) !== undefined) skip.add(k);
  if (b.userId === null) skip.add("userId");
  const lines = detailLines({ ...own, ...b }, names, skip).map((d) => `${d.label}: ${d.value}`);
  // H2-R3b ▸ ค่าคอมมิชชัน: หัวของการ์ด/บันทึกภายในบอกยอดเหมือนเดิม · AI ภายนอกไม่ได้ยอดที่อ่านจากฐาน ◂
  const publicHead = [...parts, ...free].map(cardBody).join(" · ");
  // 🔴 คำสั่งที่บอกเป้าหมาย: ข้อเท็จจริงของเซิร์ฟเวอร์ → เป้าหมายจริง → ค่าที่ผู้เรียกพิมพ์ (บรรทัดละค่า) — พิมพ์ชื่อปลอมในโน้ต/ผลสายให้ขึ้นก่อนไม่ได้ ·
  //   `targets` ว่าง (แก้ใบในห้องที่มีคนมองไม่เห็นบางตัว) = บรรทัดเป้าหมายจากชื่อที่กรองแล้ว ("ไม่พบในร้าน …") ◂
  if (NAMED_TARGET_OPS.has(p.op.id)) {
    const all = { ...own, ...b };
    const isTarget = (k: string) => k in own || TARGET_KEYS.includes(k);
    const pick = (want: boolean) => detailLines(Object.fromEntries(Object.entries(all).filter(([k]) => isTarget(k) === want && !shown.includes(k))), names, want ? undefined : skip).map((d) => `${d.label}: ${d.value}`);
    return { text: [parts.map(cardBody).join(" · "), ...(targets.length > 0 ? targets.map(cardText) : pick(true)), ...free.map(cardBody), ...pick(false)].join("\n"), publicHead };
  }
  if (p.op.id === "commissions.approve" && target) return { text: [`${publicHead} · ${target}`, ...lines].join("\n"), publicHead };
  // ชื่อแถวของร้านอยู่บรรทัดที่สองเสมอ — บรรทัดหัวกลับไปถึง AI ที่เสนอ (คีย์ API ไม่มีคนให้ตัดสินการมองเห็น) ◂
  return { text: [publicHead, ...(target ? [`ของ: ${target}`] : []), ...lines].join("\n"), publicHead };
}

/**
 * H2-R3 (ก4) ▸ คำสรุปของข้อเสนอที่ถูกแก้ก่อนอนุมัติ — ตัวเดียวกับตอนเสนอ · `viewers` = ทุกคนที่ต้องมองเห็นแถวนั้นจึงแสดงชื่อ
 *   (คนที่แก้ + เจ้าของห้องที่จะอ่านการ์ดต่อ) · null = ไม่รู้จักคำสั่ง ◂
 */
export async function summarizeCrmPayload(tenantId: string, viewers: readonly Viewer[], payload: { opId: string; input: unknown; params: Record<string, string>; systemId: string }): Promise<string | null> {
  const op = crmToolOps().find((o) => o.id === payload.opId);
  if (!op) return null;
  // เป้าหมายตัวใดที่คนใดคนหนึ่งมองไม่เห็น = ไม่ใช้ชื่อจาก `proposalTargets` เลย (บรรทัดรายละเอียดที่กรองแล้วบอกแทน) ◂
  const seen = await Promise.all((viewers.length > 0 ? viewers.map(memberActorOfViewer) : [null]).map((who) => proposalTargets({ tenantId, systemId: payload.systemId }, who, op.id, payload.input, payload.params)));
  const targets = seen.every((t) => t.ok) && seen[0]?.ok ? seen[0].names : [];
  return (await summarize({ op, input: payload.input, params: payload.params }, tenantId, payload.systemId, viewers, targets)).text;
}

/** Q2 (รวม B2) ▸ รหัสที่คนแก้ใบใส่มาใหม่ แต่คนนั้นมองไม่เห็นหรือไม่มีจริง (แยกไม่ออกโดยตั้งใจ) ◂ */
export async function unseenCrmIds(viewer: Viewer, added: Record<string, unknown>, tenantId: string, systemId: string): Promise<string[]> {
  return missingIds(await visibleNames(tenantId, systemId, [viewer], added), added);
}

function flatPayload(p: Prepared): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const { arg, param } of pathArgsOf(p.op)) if (p.params[param] !== undefined) out[arg] = p.params[param];
  if (isRecord(p.input)) for (const [k, v] of Object.entries(p.input)) out[k] = v;
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. ทางเข้าหลัก: ผู้ช่วยเรียก tool
// ─────────────────────────────────────────────────────────────────────────────

export type CrmToolOutcome =
  | { mode: "error"; error: string }
  | { mode: "read"; result: unknown }
  | { mode: "propose"; kind: string; summary: string; publicHead: string; payload: Record<string, unknown> };

const NO_SYSTEM = "ร้านนี้ยังไม่ได้เปิดระบบ CRM — เปิดระบบ CRM ก่อนแล้วค่อยสั่งอีกครั้ง";
const V1_TH = "ระบบ CRM นี้ยังใช้หน้าจอรุ่นเดิม — ผู้ช่วยทำรายการนี้ให้ได้เมื่อเจ้าของร้านเปิดใช้ CRM ใหม่แล้ว";
const NO_HUMAN = "ผู้ช่วยอ่านข้อมูล CRM ได้เฉพาะเมื่อรู้ว่าใครเป็นคนถาม — เปิดผู้ช่วยจากหน้าแอปแล้วถามอีกครั้ง";
const LEGACY_LEAD = "crm_create_lead";

/**
 * เรียก tool ของสกิล CRM 1 ตัว — ไม่โยน error (ผู้เรียกเป็น LLM) ทุกทางผิดคืน `{ mode: "error" }` ภาษาไทย
 */
export async function runCrmTool(ctx: CrmToolCtx, name: string, rawArgs: unknown): Promise<CrmToolOutcome> {
  try {
    const op = crmToolOps().find((o) => o.tool?.name === name);
    if (!op) return { mode: "error", error: `ไม่รู้จักเครื่องมือ "${name}"` };
    const system = await findCrmSystem(ctx.tenantId, ctx.systemId);
    if (!system) return { mode: "error", error: NO_SYSTEM };

    if (!system.v2) {
      // R-E.14 PERMANENT RULE: รุ่นเดิมยังบันทึก lead ได้ด้วยทางเดิมของ proposals.ts (kind `crm_create_lead`)
      if (name !== LEGACY_LEAD) return { mode: "error", error: V1_TH };
      return legacyLeadProposal(rawArgs);
    }

    const prep = prepareCall(op, rawArgs);
    if (!prep.ok) return { mode: "error", error: prep.error };
    const prepared = prep.prepared;

    if (needsProposal("crm", prepared.op)) {
      // B2-R1 (R1-5) ▸ สรุปของการอนุมัติค่าคอมมียอดเงิน ⇒ คนที่เสนอต้องเห็นแถวนั้น (ดีลในขอบเขตของเขา) · ไม่เห็น = ไม่มีจริง ◂
      const asker = prepared.op.id === "commissions.approve" ? await viewerOf(ctx) : null;
      if (asker) {
        const { get } = await import("../commissions");
        const seen = await get({ tenantId: ctx.tenantId, systemId: system.id, actorUserId: asker.userId }, memberActorOfViewer(asker), prepared.params.id ?? "").then(() => true, () => false);
        if (!seen) return { mode: "error", error: "ไม่พบค่าคอมมิชชันนี้" };
      }
      // S1/S2 ▸ การ์ดบอกชื่อเป้าหมาย ⇒ คนที่เสนอต้องเห็นเป้าหมายก่อน · คำตอบถึงผู้เรียก (AI ภายนอก · คีย์ API) = `publicHead` ซึ่งไม่มีชื่อ ◂
      const who = NAMED_TARGET_OPS.has(prepared.op.id) ? await viewerOf(ctx) : null;
      const t = await proposalTargets({ tenantId: ctx.tenantId, systemId: system.id }, who ? memberActorOfViewer(who) : null, prepared.op.id, prepared.input, prepared.params);
      if (!t.ok) return { mode: "error", error: t.error };
      // ผู้ช่วยไม่เคยเขียนเอง — สิทธิ์ตรวจตอนคนกดยืนยัน ไม่ใช่ตอนนี้
      const { text: summary, publicHead } = await summarize(prepared, ctx.tenantId, system.id, [await viewerOf(ctx)].filter((v): v is Viewer => v !== null), t.names);
      return {
        mode: "propose",
        kind: crmKindOf(prepared.op.id),
        summary,
        publicHead,
        payload: { ...flatPayload(prepared), opId: prepared.op.id, input: prepared.input, params: prepared.params, systemId: system.id },
      };
    }

    // AUDIT H3 · มติผู้คุมงาน C1.10 ข้อ 8: อ่านได้เฉพาะเมื่อรู้ตัวคนถาม — ไม่รู้ = ปิดไว้ก่อน
    const viewer = await viewerOf(ctx);
    if (!viewer) return { mode: "error", error: NO_HUMAN };
    const actor = assistantActor(ctx.tenantId, system.id, viewer, ctx.leaveHidden === true);
    if (!actor.can(prepared.op.action)) return { mode: "error", error: actor.denyMessageTh ?? CRM_DENY_TH };
    const env = await runOpAsActor(prepared.op, actor, { input: prepared.input, params: prepared.params, requestId: `ai-${Date.now().toString(36)}` });
    const body = trimResult(env.data);
    return { mode: "read", result: isRecord(body) || Array.isArray(body) ? body : { ผล: body } };
  } catch (e) {
    return { mode: "error", error: mapError(e).message_th };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 4b. `crm_create_lead` รุ่นเดิม (PERMANENT RULE R-E.14 · มติผู้คุมงาน C1.10 "Production v1")
// ─────────────────────────────────────────────────────────────────────────────

/**
 * นิยามเครื่องมือ `crm_create_lead` **ตัวเดิมทุกไบต์** (ก่อน C1.10 — B2-A1 ใน ai/tools.ts) — ร้านที่ยังใช้ CRM รุ่นเดิมเห็นสคีมานี้เหมือนเดิม
 * ร้าน CRM ใหม่ก็ใช้สคีมาเดียวกัน (แปลงเป็นอินพุตของ `contacts.create` ภายใน) ⇒ ผู้ช่วย/เอเจนต์ภายนอกไม่ต้องเปลี่ยนการเรียก
 */
export const LEGACY_CRM_LEAD_TOOL_DEF = {
  name: "crm_create_lead",
  description:
    "เสนอบันทึกลูกค้ามุ่งหวัง (lead) เข้าระบบ CRM (ยังไม่ทำทันที — สร้างข้อเสนอให้ผู้ใช้กดยืนยันก่อน) · ระบุ name (ชื่อผู้ติดต่อ) และ phone/email ถ้ามี",
  parameters: {
    type: "object",
    properties: {
      name: { type: "string", description: "ชื่อผู้ติดต่อ/ลูกค้ามุ่งหวัง" },
      phone: { type: "string", description: "เบอร์โทร (ถ้ามี)" },
      email: { type: "string", description: "อีเมล (ถ้ามี)" },
    },
    required: ["name"],
    additionalProperties: false,
  },
} as const;

/** ข้อเสนอ kind เดิม `crm_create_lead` — ตรรกะเดิมทุกบรรทัด (ชื่อ · เบอร์ · อีเมล · โน้ต · ข้อความสรุป) */
function legacyLeadProposal(rawArgs: unknown): CrmToolOutcome {
  const a = isRecord(rawArgs) ? rawArgs : {};
  const name = String(a.name ?? a.firstName ?? "").trim();
  if (!name) return { mode: "error", error: "ต้องระบุชื่อผู้ติดต่อ" };
  const payload: Record<string, unknown> = { name };
  const phone = String(a.phone ?? "").trim();
  const email = String(a.email ?? "").trim();
  const note = String(a.note ?? "").trim();
  if (phone) payload.phone = phone;
  if (email) payload.email = email;
  if (note) payload.note = note;
  const contact = phone ? ` (เบอร์ ${phone})` : email ? ` (อีเมล ${email})` : "";
  const summary = cardText(`บันทึกลูกค้ามุ่งหวัง "${name}"${contact}`); // ค่าที่ผู้เรียกพิมพ์เองทั้งหมด
  return { mode: "propose", kind: LEGACY_LEAD, summary, publicHead: summary, payload };
}

/**
 * ระบบ CRM ที่เครื่องมือของคีย์ใบนี้จะทำงานด้วยยังเป็นรุ่นเดิมไหม (หรือร้านยังไม่มี CRM — ทางเดิมเช่นกัน)
 * ใช้ที่ด่านคีย์ของ `/api/v1/ai/*`: รุ่นเดิม = `crm_create_lead` เปิดให้ทุกคีย์เหมือนก่อน C1.10 · CRM ใหม่ = กติกา scope ใหม่ (H1)
 */
export async function crmLegacyLeadOpen(tenantId: string, systemId?: string | null): Promise<boolean> {
  const sys = await findCrmSystem(tenantId, systemId);
  return !sys || !sys.v2;
}

/**
 * ทางเข้าของ AiTool `crm_create_lead` (สคีมาเดิม name/phone/email [+note]) — รุ่นเดิม = ข้อเสนอ kind เดิมทุกไบต์ ·
 * CRM ใหม่ = แปลงเป็นอินพุตของ op `contacts.create` (ชื่อแยกที่ช่องว่างแรก · โน้ตเก็บใน sourceDetail) แล้วเดินทางปกติ
 */
export async function runCrmLeadTool(ctx: CrmToolCtx, rawArgs: unknown): Promise<CrmToolOutcome> {
  try {
    if (await crmLegacyLeadOpen(ctx.tenantId, ctx.systemId)) return legacyLeadProposal(rawArgs);
    const a = isRecord(rawArgs) ? rawArgs : {};
    const full = String(a.name ?? a.firstName ?? "").trim().replace(/\s+/g, " ");
    if (!full) return { mode: "error", error: "ต้องระบุชื่อผู้ติดต่อ" };
    const at = full.indexOf(" ");
    const args: Record<string, unknown> = at < 0 ? { firstName: full } : { firstName: full.slice(0, at), lastName: full.slice(at + 1) };
    const phone = String(a.phone ?? "").trim();
    const email = String(a.email ?? "").trim();
    const note = String(a.note ?? "").trim();
    if (phone) args.phone = phone;
    if (email) args.email = email;
    if (note) args.sourceDetail = { note: note.slice(0, 500) };
    return runCrmTool(ctx, LEGACY_LEAD, args);
  } catch (e) {
    return { mode: "error", error: mapError(e).message_th };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. ลงมือจริงหลังคนกดยืนยัน (เรียกจาก ai/proposals.ts)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * รัน op ของข้อเสนอ `crm.*` ด้วยสิทธิ์ของ "คนกดยืนยัน" · ตรวจสคีมาซ้ำ (payload อาจมาจากสัญญาคนละรุ่น) ·
 * ระบบต้องยังเป็น CRM ใหม่ (รุ่นเดิม = ปฏิเสธ ไม่เขียนอะไร) · audit actorType USER + proposalId · โยน Error ไทยเมื่อไม่สำเร็จ
 */
export async function dispatchCrmKind(ctx: CrmToolCtx, kind: string, rawPayload: unknown): Promise<string> {
  const payload = isRecord(rawPayload) ? rawPayload : {};
  const proposalId =
    ctx.proposalId && ctx.proposalId.length > 0 ? ctx.proposalId : `kind-${createHash("sha256").update(`${kind}\n${JSON.stringify(payload)}`).digest("hex").slice(0, 24)}`;
  const opId = typeof payload.opId === "string" ? payload.opId : kind.slice(KIND_PREFIX.length);
  const op = crmToolOps().find((o) => o.id === opId);
  if (op && crmKindOf(op.id) !== kind) throw new Error(OP_KIND_MISMATCH_TH); // H2-R2 (M5) ◂
  if (!op || !needsProposal("crm", op)) throw new Error("ไม่รู้จักคำสั่งของ CRM ในข้อเสนอนี้");
  const system = await findCrmSystem(ctx.tenantId, typeof payload.systemId === "string" ? payload.systemId : ctx.systemId);
  if (!system) throw new Error(NO_SYSTEM);
  if (!system.v2) throw new Error(V1_TH);
  const parsed = validateOpInput(op, payload.input);
  if (!parsed.ok) throw new Error(detailsMessageTh(parsed.details));
  const params: Record<string, string> = {};
  for (const [k, v] of Object.entries(isRecord(payload.params) ? payload.params : {})) if (typeof v === "string") params[k] = v;
  const actor = userActor(ctx.tenantId, system.id, ctx);
  const body = isRecord(parsed.input) ? parsed.input : {};
  try {
    const env = await runOpAsActor(op, actor, {
      input: parsed.input,
      params,
      requestId: `ai-proposal-${proposalId}`,
      idempotencyKey: `ai-${proposalId}`,
      reason: typeof body.reason === "string" ? body.reason : undefined,
      audit: { proposalId, actor: ctx.auditActor ?? "ai-assistant" },
    });
    const d = op.kind !== "read" && isRecord(env.data) ? env.data : {};
    if (op.id === "companies.create" && d.created === false && d.companyId === null) return "ยังไม่ได้เพิ่มบริษัท — มีบริษัทชื่อหรือโดเมนอีเมลคล้ายกันอยู่แล้ว ตรวจในรายชื่อบริษัทก่อน แล้วสั่งเพิ่มอีกครั้งถ้าเป็นคนละบริษัท"; // native C2b ◂
    if (op.id === "contacts.privacy.eraseRequest" && d.already === true) return eraseRequestMessage(d as Parameters<typeof eraseRequestMessage>[0]); // ใบ ง-E3 · R1 ก-1: ตามสถานะจริงของคำขอเดิม ◂
    const title = isRecord(d.deal) && typeof d.deal.title === "string" ? d.deal.title : isRecord(d.contact) && typeof d.contact.name === "string" ? d.contact.name : null;
    if (!title && NAMED_TARGET_OPS.has(op.id)) {
      // บันทึกไปแล้ว ⇒ อ่านชื่อไม่สำเร็จ (หรือคนกดมองไม่เห็นแล้ว) ห้ามทำให้ผลเป็นล้มเหลว
      const viewer = { userId: ctx.userId ?? "", role: ctx.role ?? "STAFF", unitAccess: ctx.unitAccess ?? [], permissions: ctx.permissions ?? {} };
      const t = await proposalTargets({ tenantId: ctx.tenantId, systemId: system.id }, memberActorOfViewer(viewer), op.id, parsed.input, params).catch(() => null);
      if (t?.ok && t.names.length > 0) return `${op.label}เรียบร้อยแล้ว — ${t.names.join(" · ")}`;
    }
    return title ? `${op.label}เรียบร้อยแล้ว — "${title}"` : `${op.label}เรียบร้อยแล้ว`;
  } catch (e) {
    throw new Error(mapError(e).message_th);
  }
}
