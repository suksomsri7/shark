// tools.ts — สะพานระหว่าง "ทะเบียน op ของ API ระบบสมาชิก" กับ "ผู้ช่วย AI" (M1.11)
//
// 🔴 หลักการเดียวของไฟล์นี้ (เหมือน `ai/kanban-ops.ts` เป๊ะ ๆ): **ไม่มีตรรกะของโมดูลเป็นของตัวเอง**
//    ทุกอย่างที่ผู้ช่วยทำได้ = op ที่ประกาศ `tool` ไว้ในทะเบียน (`MEMBER_OPS`) เท่านั้น
//    ⇒ เพิ่มความสามารถให้ผู้ช่วย = ใส่ `tool: { name, hint }` ให้ op นั้น ไม่ต้องแก้ไฟล์นี้
//    ⇒ สคีมา · การตรวจ input · สิทธิ์ · audit = ตัวเดียวกับ REST (ผ่าน `src/lib/api/run.ts`) ห้ามลอกซ้ำ
//
// ทางเดินของงาน:
//   อ่าน (kind read)            → รันทันทีด้วย actor `assistant` (อ่านอย่างเดียว) → คืน JSON ให้โมเดลเรียบเรียง
//   เขียน/อันตราย (write/danger) → **ไม่ทำ** แต่คืน "ข้อเสนอ" ให้เจ้าของกดยืนยัน (`ai/proposals.ts`)
//                                  ตอนยืนยันจึงรันด้วย actor `user` = สิทธิ์ Membership ของคนกดจริง (K3.5)
//
// 🔴 ผู้ช่วย AI **ไม่เห็นข้อมูลอ่อนไหวของสมาชิก**: actor ของมันเป็นพนักงานระดับ STAFF ที่ไม่มีตำแหน่ง HR
//    ⇒ ตกด่านนโยบาย D8 ทุกครั้ง (ค่าปริยาย = เจ้าของ/ผู้จัดการเท่านั้น) เหมือนคนที่ไม่ได้รับมอบสิทธิ์
// 🔴 ไฟล์นี้อยู่ในโมดูล จึงห้าม import `@/lib/ai/*` (จะกลายเป็นวงกลม + เส้นข้ามโมดูล)

// 🔴 ใช้ `tenantDb` เท่านั้น (ผูก tenant ให้แล้ว) — โมดูลนี้ไม่ import `prisma` ดิบ (ด่าน F5)
import { cardBody, cardText } from "@/lib/core/card-text"; // H2-R2 (M1) · H2-R3 ◂
import { detailLines, idNamesWithin, IdNameMap, missingIds, type DetailLine } from "@/lib/api/payload-detail"; // H2-R2 (M4) ◂
import { OP_KIND_MISMATCH_TH } from "@/lib/api/op-kind-match"; // H2-R2 (M5) ◂
import { createHash, randomUUID } from "node:crypto";
import { getChannel } from "@/lib/core/channels";
import { tenantDb } from "@/lib/core/db";
import type { MembershipCtx } from "@/lib/core/rbac";
import { membershipFromScopes, type ApiActor } from "@/lib/api/actor";
import { jsonSchemaOf, type JsonSchema } from "@/lib/api/openapi";
import type { ApiOp } from "@/lib/api/op";
import { mapError } from "@/lib/api/respond";
import { needsProposal } from "@/lib/api/risk";
import { detailsMessageTh, runOpAsActor, validateOpInput } from "@/lib/api/run";
import { latin, maskContactText, maskPhone, maskStrangerPhone } from "../contact-mask";
import { CONSENT_SOURCE_LABELS } from "../member-source-labels";
import { getNotifEvent } from "../notification-events";
import { journeyPreset } from "../journey-presets";
import type { JourneyAction } from "../journeys-shared";
import { carriesMasked, MASKED_INPUT_TH, maskResultNote } from "./agent-secrets";
import { MEMBER_DENY_TH, memberApiRoleForScopes, memberScopesCan } from "./actor";
import { ONE_AUDIENCE_TH, twoAudiences } from "./campaign-audience";
import { couponsByCode, unknownCouponCode, UNKNOWN_COUPON_TH } from "./campaign-coupon";
import { audienceCard, segmentUnchanged, type AudienceCard } from "./card-audience";
import { linkRanges, messageLinks, usesVar, type MessageVars } from "./card-links";
import { CHANNEL_TH, contentMessages, journeyMessages, plainMessage, REVIEW_REQUEST_TEXT, templateMessages, type MessageLine } from "./card-messages";
import { TEMPLATE_KEYS } from "./ops/fields";
import { MEMBER_OPS } from "./registry";
import { campaignSendLines, campaignUnchanged, ownCampaignIds, sendStatus, sendStatusLine, storedCampaign, type CampaignSeen } from "./send-status";

// ─────────────────────────────────────────────────────────────────────────────
// 1. ผู้กระทำ (actor) ของฝั่ง AI
// ─────────────────────────────────────────────────────────────────────────────

/**
 * สิทธิ์ของ actor `assistant` — **อ่านอย่างเดียวเท่านั้น**
 * ครอบ scope ของ op read ทุกตัวที่เปิดเป็น tool · ด่านจริงที่กันการเขียนคือ `runMemberTool`
 * ที่ยอมรันทันทีเฉพาะ `op.kind === "read"`
 * 🔴 ไม่มี `member.sensitive.read` และไม่มี `apiRole` ⇒ ข้อมูลอ่อนไหวปิดสนิทสำหรับผู้ช่วย
 */
export const ASSISTANT_READ_SCOPES = [
  "member.customer.read",
  "member.tier.read",
  // `member_tier_simulate` (op `tiers.rules.dryRun`) เป็นการอ่านล้วน แต่คีย์สิทธิ์ของมันคือ tier.manage
  // (มันตอบว่า "ถ้าเปลี่ยนกฎแล้วใครขยับบ้าง" = ข้อมูลของคนตั้งกฎ) ⇒ ต้องมีตัวนี้ ไม่งั้น tool ตายเงียบ
  "member.tier.manage",
  "member.report.view",
  // M2.10 — ชุดสอง: ผู้ช่วยต้องตอบได้ว่า "แต้มเหลือเท่าไหร่ · มีของรางวัลอะไร · บัตรเหลือเท่าไหร่"
  // ทั้งสามเป็นคีย์ **อ่าน** ล้วน (เขียนยังต้องผ่านข้อเสนอให้คนกดยืนยันเหมือนเดิมทุกตัว)
  "member.point.read",
  "member.loyalty.read",
  "member.promo.read",
  // M3.10 — ชุดสาม: ผู้ช่วยต้องอ่านรีวิว (สรุป/สถิติ/รายการ) ได้ ส่วนการตอบรีวิวยังเป็นข้อเสนอให้คนกดเหมือนเดิม
  "member.review.read",
  // AI-COVERAGE (20 ธ.ค.) ▸ เครื่องมืออ่านของหน้าตั้งค่า/ผู้ดูแลโปรแกรม (กฎแต้ม · ค่าตั้งแต้ม · แบบ voucher · ลิงก์สมัคร · ค่าตั้งระบบ ·
  //   ค้นรหัสแลกรางวัล · สถานะนำเข้า · เทียบคนซ้ำ) — คีย์ของ op อ่านเหล่านี้เป็นคีย์ "จัดการ" · ยังตัดกับสิทธิ์จริงของคนที่ถามทุกครั้ง
  //   (`memberMembershipCan` ⇒ MANAGER ไม่ได้ settings.manage โดยปริยาย §6.1) และผู้ช่วยรันได้เฉพาะ op read ⇒ ไม่ขยายสิทธิ์เกินหน้าจอ ◂
  "member.settings.manage",
  "member.promo.manage",
  "member.loyalty.fulfil",
  "member.customer.import",
  "member.customer.merge",
] as const;

/**
 * 🔴 AUDIT H3: สิทธิ์จริงของ "คนที่เปิดหน้าผู้ช่วย" — ผู้ช่วยยืมสิทธิ์ของเขา ไม่ใช่ถือชุดคงที่ของตัวเอง
 * `null` = ไม่รู้ว่าใครถาม (คิว/เว็บฮุก/ตัวเรียกรุ่นเก่าที่ส่งมาแต่ tenantId) ⇒ พฤติกรรมเดิมทุกประการ
 */
/** userId = คนจริงที่ถาม (คีย์ API/ไม่รู้ตัว = null) — ใช้ตัดชื่อแถวที่คนนั้นมองไม่เห็น */
export type AssistantViewer = { userId?: string | null; role: MembershipCtx["role"]; unitAccess: string[]; permissions: Record<string, unknown> };

/**
 * actor ของผู้ช่วย
 * 🔴 AUDIT H3: เดิม scope เป็นชุดคงที่ + `membership` สร้างจาก scope (unitAccess ว่าง = ทุกสาขา)
 *    ⇒ พนักงานสาขาเดียวที่มีแค่ `member.loyalty.stamp` ถามผู้ช่วย แล้วได้รายชื่อ/รายงานทั้งร้าน
 *    ตอนนี้: scope = ASSISTANT_READ_SCOPES ∩ สิ่งที่คนเปิดหน้าทำได้จริง · unitAccess = ของคนนั้น
 * 🔴 บทบาทของ membership ยังถูกกดเป็น STAFF เสมอ (แม้คนเปิดหน้าเป็นเจ้าของร้าน) — ผู้ช่วยต้อง
 *    ตกด่านนโยบายข้อมูลอ่อนไหว D8 เหมือนเดิม ไม่ใช่เห็นเบอร์เต็ม/ฟิลด์อ่อนไหวเพราะคนถามเป็นเจ้าของ
 *    (เจ้าของมี unitAccess ทั้งร้านอยู่แล้ว ⇒ ใส่ `["*"]` ให้ชัด กันกรณีแถว Membership ถูกจำกัดสาขาไว้)
 */
function assistantActor(tenantId: string, systemId: string, viewer: AssistantViewer | null): ApiActor {
  const m: MembershipCtx | null = viewer
    ? { role: viewer.role, unitAccess: viewer.unitAccess, permissions: viewer.permissions }
    : null;
  const scopes = [...ASSISTANT_READ_SCOPES].filter((s) => (m ? memberMembershipCan(m, s) : true));
  return {
    kind: "assistant",
    module: "member",
    tenantId,
    systemId,
    keyName: "ผู้ช่วย AI",
    scopes,
    membership: m
      ? { role: "STAFF", unitAccess: m.role === "OWNER" ? ["*"] : m.unitAccess, permissions: Object.fromEntries(scopes.map((s) => [s, true])) }
      : membershipFromScopes(scopes),
    // REVIEW-FIX S3: ตัดสินด้วย "อยู่ในรายชื่อพอดี" (ไม่เดินผ่านตารางนัยของบทบาท — เจ้าของ/ผู้ถือ settings.manage จะกลายเป็น MANAGER ที่ผ่านเกือบทุกคีย์
    //   ทำให้รายชื่ออ่านไม่จำกัดอะไรเลย) + กฎอ่านโดยนัยแบบชัดเจน: `X.read` ผ่านได้เมื่อรายชื่อมี `X.manage`
    can: (action) => {
      const listed = (scopes as readonly string[]).includes(action) || (action.endsWith(".read") && (scopes as readonly string[]).includes(`${action.slice(0, -5)}.manage`));
      return listed && (m ? memberMembershipCan(m, action) : true);
    },
    denyMessageTh: MEMBER_DENY_TH,
  };
}

/**
 * คนที่เปิดหน้าผู้ช่วยอยู่ตอนนี้ (AUDIT H3)
 * 1) ผู้เรียกบอกมาเอง (`MemberToolCtx` ที่มี role/unitAccess/permissions — หน้าจอ/ข้อสอบ)
 * 2) ไม่บอก = ถามจาก session ของคำขอปัจจุบัน (`ai/tools.ts` ส่งมาแต่ tenantId · ยังไม่มีช่องให้ส่ง membership)
 * 3) ไม่มี session (คิว outbox · เว็บฮุก · เรียกด้วย tenantId ลอย ๆ) = null ⇒ พฤติกรรมเดิม
 */
async function viewerOf(target: MemberToolCtx | string, tenantId: string): Promise<AssistantViewer | null> {
  if (typeof target !== "string" && (target.role !== undefined || target.permissions !== undefined || target.unitAccess !== undefined)) {
    return { userId: target.userId ?? null, role: target.role ?? "STAFF", unitAccess: target.unitAccess ?? [], permissions: target.permissions ?? {} };
  }
  try {
    const { getAuth } = await import("@/lib/core/context");
    const auth = await getAuth();
    const active = auth?.active;
    if (!active || active.tenantId !== tenantId) return null;
    return {
      userId: auth.user.id,
      role: active.role,
      unitAccess: Array.isArray(active.unitAccess) ? (active.unitAccess as string[]) : [],
      permissions: (active.permissions ?? {}) as Record<string, unknown>,
    };
  } catch {
    // อยู่นอกขอบเขตคำขอ (ไม่มี cookies()) — ไม่ใช่ความผิดพลาด แค่แปลว่า "ไม่มีคนเปิดหน้าอยู่"
    return null;
  }
}

/** actor ของ "คนที่กดยืนยันข้อเสนอ" — สิทธิ์คือ Membership จริงของคนคนนั้น (K3.5) · native B1: ประตูแอปใช้ตัวนี้ด้วย */
export function userActor(tenantId: string, systemId: string, m: MembershipCtx, userId?: string | null): ApiActor {
  return {
    kind: "user",
    module: "member",
    tenantId,
    systemId,
    userId: userId ?? null,
    keyName: "ผู้ช่วย AI (ผู้ใช้ยืนยัน)",
    scopes: [],
    membership: m,
    can: (action) => memberMembershipCan(m, action),
    denyMessageTh: MEMBER_DENY_TH,
  };
}

/**
 * สิทธิ์ของ "คน" ต่อ action ของระบบสมาชิก — ความหมายเดียวกับ `access.hasMemberPerm`
 * 🔴 §6.1: MANAGER ผ่านทุกคีย์ **ยกเว้น** 4 ตัว (settings/privacy/api/giftcard.manage) ที่ต้องได้รับมอบเจาะจง
 *    ⇒ ห้ามใช้ `evaluate()` ของ RBAC ทั่วไป (ตัวนั้นให้ MANAGER ผ่านทุก action)
 */
const MANAGER_EXCLUDED = new Set([
  "member.settings.manage",
  "member.privacy.manage",
  "member.api.manage",
  "member.giftcard.manage",
]);

function memberMembershipCan(m: MembershipCtx, action: string): boolean {
  if (m.role === "OWNER") return true;
  if (m.permissions["member.*"] === true) return true;
  if (m.permissions[action] === true) return true;
  if (m.role === "MANAGER" && !MANAGER_EXCLUDED.has(action)) return true;
  // §6.1 "อ่านโดยนัย": มีคีย์ `member.*` ตัวใดก็ได้ = อ่านโมดูลได้
  if (action === "member.customer.read") {
    return Object.entries(m.permissions).some(([k, v]) => v === true && k.startsWith("member."));
  }
  return false;
}

/**
 * ระบบสมาชิกของร้าน
 * 🔴 ค้นผ่าน `tenantDb` เสมอ ⇒ id ของร้านอื่นหาไม่เจอ (คืน null) ไม่ใช่ "หาไม่เจอแล้วตกไประบบแรก"
 */
async function findMemberSystem(
  tenantId: string,
  opts: { systemName?: string; systemId?: string } = {},
): Promise<{ id: string; name: string } | null> {
  if (opts.systemId) {
    return tenantDb({ tenantId }).appSystem.findFirst({
      where: { id: opts.systemId, type: "MEMBER" },
      select: { id: true, name: true },
    });
  }
  const systems = await tenantDb({ tenantId }).appSystem.findMany({
    where: { type: "MEMBER" },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true },
  });
  if (systems.length === 0) return null;
  const want = opts.systemName?.trim().toLowerCase();
  if (want) {
    const hit = systems.find((s) => s.name.toLowerCase().includes(want));
    if (hit) return hit;
  }
  return systems[0] ?? null;
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. ทะเบียน tool ของสกิล (สร้างจาก MEMBER_OPS ตัวเดียว)
// ─────────────────────────────────────────────────────────────────────────────

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * ชื่ออาร์กิวเมนต์ของ path param — `{id}` ของ `/members/{id}/tier` = `customerId`
 * (ผู้ช่วยคุยกับคนด้วยคำว่า "ลูกค้า/สมาชิก" ไม่ใช่ "id" ลอย ๆ)
 */
function pathArgsOf(op: ApiOp): { arg: string; param: string }[] {
  const segments = op.path.split("/").filter(Boolean);
  const out: { arg: string; param: string }[] = [];
  segments.forEach((seg, i) => {
    if (!seg.startsWith("{") || !seg.endsWith("}")) return;
    const param = seg.slice(1, -1);
    if (param !== "id") {
      out.push({ arg: param, param });
      return;
    }
    const owner = segments[i - 1] ?? "";
    // `/members/{id}` → customerId (คำที่ทุก tool ของโมดูลนี้ใช้ตรงกัน) · อื่น ๆ = เอกพจน์ + Id
    if (owner === "members") {
      out.push({ arg: "customerId", param });
      return;
    }
    const singular = owner.replace(/s$/, "");
    const camel = singular.replace(/-([a-z])/g, (_m, c: string) => c.toUpperCase());
    out.push({ arg: `${camel}Id`, param });
  });
  return out;
}

/** สคีมา JSON ของ tool = path param + สคีมา input ของ op */
function parametersOf(op: ApiOp): JsonSchema {
  const base = op.input ? jsonSchemaOf(op.input, "input") : {};
  const hidden = new Set<string>([...(op.tool?.omit ?? []), ...Object.keys(op.tool?.force ?? {})]);
  const properties: Record<string, unknown> = {};
  const required: string[] = [];
  for (const { arg } of pathArgsOf(op)) {
    properties[arg] = {
      type: "string",
      minLength: 1,
      description: "Id of the record this operation works on (use the matching search or list tool to find it).",
    };
    required.push(arg);
  }
  const baseProps = isRecord(base.properties) ? base.properties : {};
  for (const [k, v] of Object.entries(baseProps)) if (!hidden.has(k)) properties[k] = v;
  if (Array.isArray(base.required)) for (const r of base.required) if (!hidden.has(String(r))) required.push(String(r));
  const schema: JsonSchema = { type: "object", properties, additionalProperties: false };
  if (required.length > 0) schema.required = required;
  if (base.$defs !== undefined) schema.$defs = base.$defs;
  return schema;
}

export type MemberToolInfo = {
  name: string;
  opId: string;
  /** read = ทำทันที · write/danger = ต้องมีคนยืนยัน */
  write: boolean;
  danger: boolean;
  description: string;
  parameters: JsonSchema;
};

let toolCache: MemberToolInfo[] | null = null;

/** op ทุกตัวที่ประกาศ `tool` — แหล่งความจริงเดียวของทั้งสกิล */
export function memberToolOps(): ApiOp[] {
  return MEMBER_OPS.filter((o) => o.tool);
}

export function memberToolInfos(): MemberToolInfo[] {
  if (toolCache) return toolCache;
  toolCache = memberToolOps().map((op) => {
    const tool = op.tool!;
    return {
      name: tool.name,
      opId: op.id,
      write: needsProposal("member", op),
      danger: op.kind === "danger" || tool.risk === "DESTRUCTIVE",
      description: [op.summary, tool.hint ?? ""].filter(Boolean).join(" "),
      parameters: parametersOf(op),
    };
  });
  return toolCache;
}

export function memberToolNames(): string[] {
  return memberToolInfos().map((t) => t.name);
}

const KIND_PREFIX = "member.";

/** ประเภทข้อเสนอของ op ระบบสมาชิก — `member.<op id>` เช่น `member.members.setTags` */
export function memberKindOf(opId: string): string {
  return `${KIND_PREFIX}${opId}`;
}

export function isMemberKind(kind: string): boolean {
  return kind.startsWith(KIND_PREFIX) && memberToolOps().some((o) => memberKindOf(o.id) === kind);
}

/** สิทธิ์ต่อ kind — ดึงจาก `op.action` ตรง ๆ (ห้ามพิมพ์ซ้ำ) */
export function memberKindAccess(): Record<string, { module: string; action: string }> {
  const out: Record<string, { module: string; action: string }> = {};
  for (const op of memberToolOps()) {
    if (!needsProposal("member", op)) continue; // อ่านทันที = ไม่ใช่ข้อเสนอ
    out[memberKindOf(op.id)] = { module: "member", action: op.action };
  }
  return out;
}

/**
 * kind ที่ต้องยืนยัน 2 ชั้น = op ชนิด `danger` ทุกตัวที่เปิดเป็น tool
 * + AI-COVERAGE (20 ธ.ค.) ▸ op เขียนที่ประกาศ `tool.risk: "DESTRUCTIVE"` (ส่งข้อความถึงลูกค้า เช่น ขอรีวิว · เปิด journey) ◂
 */
export function memberDestructiveKinds(): string[] {
  return memberToolOps().filter((o) => o.kind === "danger" || o.tool?.risk === "DESTRUCTIVE").map((o) => memberKindOf(o.id));
}

/** scope ที่ต้องมีเพื่อเรียก tool นี้ (= `op.action`) · null = ไม่ใช่ tool ของสกิลสมาชิก */
export function memberToolScope(toolName: string): string | null {
  return memberToolOps().find((o) => o.tool?.name === toolName)?.action ?? null;
}

/**
 * tool รุ่นแรกของสกิล `members` ที่เขียนมือไว้ใน `ai/tools.ts` (ก่อนมีทะเบียน op) — **ไม่มี scope ของตัวเอง**
 * 🔴 M3.10: คีย์ที่ถือ scope ของระบบสมาชิกไม่เห็น/เรียก 8 ตัวนี้ผ่าน `/api/v1/ai/*` — ทุกตัวมีคู่ในทะเบียนที่ผูก scope แล้ว
 *    (`customer_search` → `member_search` · `point_adjust` → `member_points_credit` · …) ถ้าปล่อยไว้ คีย์อ่านอย่างเดียว
 *    ก็ยื่นข้อเสนอ "ปรับแต้ม" ได้ และ manifest จะโฆษณาเครื่องมือที่ไม่ผ่านด่าน scope (ข้อสอบ M3.10-S2.1 นับเท่าทะเบียน)
 *    ผู้ช่วยในแอป (ไม่ใช่คีย์) ยังใช้ครบเหมือนเดิม · คีย์รุ่นเก่าที่ไม่มี scope เลยก็ยังเรียกได้เหมือนเดิม
 */
export const LEGACY_MEMBER_TOOLS: ReadonlySet<string> = new Set([
  "member_count",
  "member_create",
  "customer_search",
  "customer_points",
  "point_adjust",
  "reward_redeem",
  "reward_list_redemptions",
  "coupon_create",
]);

/** คีย์ที่มี scope ชุดนี้ เรียก tool ของระบบสมาชิกตัวนี้ได้ไหม (tool นอกสกิลนี้ = ไม่เกี่ยว คืน true) */
export function memberToolAllowedForScopes(toolName: string, scopes: string[]): boolean {
  const action = memberToolScope(toolName);
  if (action === null) {
    // 🔴 AUDIT H1: tool รุ่นเก่า 8 ตัวไม่มี scope ของตัวเอง ⇒ **คีย์ทุกใบ** ถูกปฏิเสธ ไม่ใช่เฉพาะคีย์ที่ถือ
    //    scope ของระบบสมาชิก · เดิมคีย์ที่ไม่มี scope `member.*` เลย (คีย์ของบัญชี/บอร์ดงาน หรือคีย์เปล่า)
    //    ยังเรียกได้ = อ่านเบอร์เต็ม/ยื่นข้อเสนอปรับแต้มข้ามโมดูลได้ · ทุกตัวมีคู่ในทะเบียนที่ผูก scope แล้ว
    //    (ผู้ช่วยในแอปไม่ได้เดินผ่านฟังก์ชันนี้ — มันเป็นด่านของ `/api/v1/ai/*` ที่ยืนยันตัวด้วยคีย์เท่านั้น)
    if (LEGACY_MEMBER_TOOLS.has(toolName)) return false;
    return true;
  }
  // 🔴 19 ธ.ค.: แลกของรางวัลใช้สิทธิ์ระดับอ่านตามปุ่มบนเว็บ แต่เป็นการเขียน ⇒ คีย์ชุดอ่านอย่างเดียวไม่ได้เครื่องมือนี้ (คู่กับด่านใน ops/rewards.ts)
  if (toolName === "member_rewards_redeem" && memberApiRoleForScopes(scopes) === "READONLY") return false;
  return memberScopesCan(scopes, action);
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. เตรียมคำสั่ง: args ของผู้ช่วย → { op, input, params }
// ─────────────────────────────────────────────────────────────────────────────

type Prepared = { op: ApiOp; input: unknown; params: Record<string, string> };
type PrepareResult = { ok: true; prepared: Prepared } | { ok: false; error: string };

function prepareCall(op: ApiOp, rawArgs: unknown): PrepareResult {
  const args = isRecord(rawArgs) ? { ...rawArgs } : {};
  delete args.systemName;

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

  // REVIEW-FIX M1/M2: ฟิลด์ที่ทางเครื่องมือห้ามส่ง (ตั้งเวลาส่ง · เปิด journey) ⇒ ปฏิเสธชัดเจน · ค่าที่บังคับ ⇒ ทับเสมอ
  for (const k of op.tool?.omit ?? []) {
    if (rest[k] !== undefined) return { ok: false, error: `ผู้ช่วยตั้งค่า "${k}" ไม่ได้ — ทำบนหน้าจอเองหรือใช้ขั้นตอนเฉพาะที่ให้คนกดยืนยัน 2 ชั้น` };
  }
  for (const [k, v] of Object.entries(op.tool?.force ?? {})) rest[k] = v;
  const parsed = validateOpInput(op, rest);
  if (!parsed.ok) return { ok: false, error: detailsMessageTh(parsed.details) };
  // บริการปฏิเสธที่มาที่ไม่อยู่ในรายการ (422) — บอกตั้งแต่ตอนเสนอ ไม่ให้คนกดยืนยันใบที่ล้มแน่ · ไม่ทวนค่าที่ส่งมา (อาจเป็นข้อมูลติดต่อ)
  const consents = op.id === "members.create" && isRecord(parsed.input) && Array.isArray(parsed.input.consents) ? parsed.input.consents : [];
  if (consents.some((c) => isRecord(c) && typeof c.source === "string" && !Object.hasOwn(CONSENT_SOURCE_LABELS, c.source.trim().toUpperCase()))) {
    return { ok: false, error: `ที่มาของความยินยอม (consents.source) ไม่อยู่ในรายการของระบบ — ไม่ต้องส่งช่องนี้ หรือใช้ ${Object.keys(CONSENT_SOURCE_LABELS).join(", ")}` };
  }
  return { ok: true, prepared: { op, input: parsed.input, params } };
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. ผลลัพธ์ที่ส่งกลับให้โมเดล — ตัดให้สั้นพอคุยรู้เรื่อง (ไทยกิน token ~4 เท่าของอังกฤษ)
// ─────────────────────────────────────────────────────────────────────────────

const MAX_ROWS = 20;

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

// ─────────────────────────────────────────────────────────────────────────────
// 5. สรุปภาษาไทยของข้อเสนอ (การ์ดยืนยัน — ต้องบอกให้ชัดว่ากำลังจะทำอะไรกับใคร)
// ─────────────────────────────────────────────────────────────────────────────

const NAME_AREAS = ["member", "customer", "shop", "org"] as const;

/**
 * ช่อง → ชนิดแถวที่ช่องนั้นรับ (ชื่อช่องตัวแทนที่ตัวค้นกลางรู้จัก) · ช่องที่ไม่อยู่ในนี้ (`id` ลอย ๆ · ช่องที่ร้านตั้งเอง · ช่องที่ไม่มีตาราง) = ไม่แสดงชื่อ
 */
const ROW_KIND: ReadonlyMap<string, string> = new Map(
  Object.entries({
    customerId: ["customerId", "customerIds", "memberId", "memberIds", "mergeId", "keepId", "toCustomerId", "fromCustomerId", "buyerCustomerId", "referrerCustomerId"],
    unitId: ["unitId", "unitIds", "homeUnitId", "applicableUnitIds"],
    tierDefId: ["tierDefId", "tierDefIds", "tierId", "moveToTierId"],
    userId: ["userId", "userIds", "ownerUserId", "assigneeUserId", "staffUserId"],
    templateId: ["templateId", "attachVoucherTemplateId"],
    voucherId: ["voucherId", "voucherIds"],
    itemId: ["itemId", "itemIds", "productId", "productIds"],
    segmentId: ["segmentId"],
    campaignId: ["campaignId"],
    couponId: ["couponId"],
    journeyId: ["journeyId"],
    reviewId: ["reviewId"],
    rewardId: ["rewardId"],
    appointmentId: ["appointmentId"],
  }).flatMap(([kind, keys]) => keys.map((k): [string, string] => [k, kind])),
);
/** ชื่อที่ตัวค้นกลางประกอบจากหลายส่วน (มีตัวคั่นของเซิร์ฟเวอร์อยู่ข้างใน) */
const COMPOSED = new Set(["voucherId", "reviewId", "appointmentId"]);
/** ชื่อที่เป็นชื่อคน (หรือมีชื่อคนอยู่ข้างใน) — คนที่สมัครด้วยเบอร์/อีเมลอย่างเดียว ชื่อ = เบอร์ ⇒ ปิดบังก่อนขึ้นการ์ดทุกบรรทัด */
const PERSON_KINDS = new Set(["customerId", "userId", ...COMPOSED]);

/** อักขระที่อ่านเป็นเครื่องหมายคำพูดคู่ / ตัวคั่นของการ์ด — ตัวที่ NFKC ยุบเข้าหาตัวในชุดนี้ (＂ ･ U+0387) ไม่ต้องใส่ */
const QUOTES = /["\u00ab\u00bb\u02ba\u02dd\u02ee\u05f4\u201c-\u201f\u2033-\u2037\u2057\u275d\u275e\u2e42\u3003\u301d-\u301f]/;
/** จุด/วงกลม/สี่เหลี่ยมเล็กที่วางกลางบรรทัดแล้วอ่านเป็นตัวคั่น ` · ` — เรียงตามกลุ่ม: จุดกลางของอักษรต่าง ๆ · หัวข้อย่อย (bullet) · จุดคณิต · เหลี่ยม/วงกลมเล็ก · จุดท้ายประโยคกลางบรรทัด · จุดจีน/ญี่ปุ่น/เกาหลี · ชุดเสริม */
const DOTS = /[\u00b7\u02d9\u1427\u16eb-\u16ed\u2022-\u2024\u2027\u2043\u204c\u204d\u2218\u2219\u22c4-\u22c6\u25aa\u25ab\u25cb\u25cf\u25d8\u25d9\u25e6\u25fb-\u25fe\u26aa\u26ab\u2981\u29be\u29bf\u2b1d\u2b1e\u2b24\u2b29\u2b2a\u2e30-\u2e33\u30fb\u318d\ua78f\u{10101}\u{1f784}-\u{1f790}]/u;

/**
 * ค่าที่คนพิมพ์: ปิดเครื่องหมายคำพูดหรือสร้างตัวคั่น ` · ` ของการ์ดไม่ได้ (การขึ้นบรรทัด/อักขระซ่อน `cardBody`/`cardText` จัดการแล้ว) · ค่าที่บันทึกจริงไม่ถูกแตะ
 *   NFKC ใช้ตัดสินทีละอักขระเท่านั้น — ไม่ยุบทั้งข้อความ (สระอำจะแตกเป็นสองตัว · ยกกำลังกลายเป็นเลขธรรมดา)
 */
const say = (v: string): string =>
  v.replace(/["\u0080-\u0dff\u0e80-\u{10ffff}]/gu, (c) => {
    const seen = c + c.normalize("NFKC");
    return QUOTES.test(seen) ? "'" : DOTS.test(seen) ? "-" : c;
  });

/** ทั้งก้อน (ค่าและชื่อช่อง) ผ่าน `say` · ชื่อช่องที่ซ้ำกันหลังแทนอักขระ = เติมลำดับ ไม่ให้ช่องไหนหายจากการ์ด */
function sayDeep(v: unknown): unknown {
  if (typeof v === "string") return say(v);
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString();
  if (Array.isArray(v)) return v.map(sayDeep);
  if (!isRecord(v)) return v;
  const out = new Map<string, unknown>();
  for (const [k, x] of Object.entries(v)) {
    const key = say(k);
    let name = key;
    for (let n = 2; out.has(name) || (name !== k && Object.hasOwn(v, name)); n++) name = `${key} (${n})`;
    out.set(name, sayDeep(x));
  }
  return Object.fromEntries(out);
}

/**
 * ชื่อของแถว ผูกกับ **คู่ (ช่อง, รหัส)** — รหัสเดียวกันในสองช่องชนิดเดียวกันได้ชื่อทั้งคู่ · รหัสผิดชนิด/ช่องไม่รู้ชนิดไม่ได้ชื่อ และไม่กระทบช่องอื่น
 *   ตัวเขียนบรรทัดของกลาง (`detailLines`) จำชื่อตามรหัสอย่างเดียว ⇒ ก่อนส่งให้ แทนรหัสที่มีชื่อด้วยป้ายสุ่มเฉพาะชนิด (`bind`)
 *   ย้ายไปใช้ `IdNameMap.nameFor(key, id)` ของกลางเมื่อมีบนสาขานี้: ผู้เรียกใช้ `nameFor` ตัวเดียวกันอยู่แล้ว เหลือลบ `bind`
 */
class FieldNames {
  /** ป้าย → ชื่อ (+ `guards` ตามป้าย · `searched` ตามชื่อช่อง) */
  readonly rows = new IdNameMap();
  private readonly refs = new Map<string, Map<string, string>>(); // ชนิด → รหัส → ป้าย

  add(kind: string, id: string, name: string, guard?: Parameters<IdNameMap["guards"]["set"]>[1]): void {
    const ref = randomUUID();
    if (!this.refs.has(kind)) this.refs.set(kind, new Map());
    this.refs.get(kind)!.set(id, ref);
    const said = COMPOSED.has(kind) ? name : say(name);
    this.rows.set(ref, PERSON_KINDS.has(kind) ? maskContactText(said) : said);
    if (guard) this.rows.guards.set(ref, guard);
  }
  private refOf(key: string, id: string): string | undefined {
    const ref = this.refs.get(ROW_KIND.get(key) ?? "")?.get(id);
    return ref !== undefined && this.rows.has(ref) ? ref : undefined;
  }
  nameFor(key: string, id: string): string | undefined {
    const ref = this.refOf(key, id);
    return ref === undefined ? undefined : this.rows.get(ref);
  }
  /** รหัสของชนิดนี้ที่ยังมีชื่อ */
  idsOf(kind: string): string[] {
    return [...(this.refs.get(kind) ?? [])].filter(([, ref]) => this.rows.has(ref)).map(([id]) => id);
  }
  hideIds(kind: string, ids: Iterable<string>): void {
    for (const id of ids) this.rows.delete(this.refs.get(kind)?.get(id) ?? "");
  }
  private bind(v: unknown, key = ""): unknown {
    if (typeof v === "string") return this.refOf(key, v) ?? v;
    if (Array.isArray(v)) return v.map((x) => this.bind(x, key));
    return isRecord(v) && !(v instanceof Date) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, this.bind(x, k)])) : v;
  }
  lines(fields: Record<string, unknown>, skip?: ReadonlySet<string>): DetailLine[] {
    return detailLines(this.bind(fields) as Record<string, unknown>, this.rows, skip);
  }
  missing(value: unknown): string[] {
    return missingIds(this.rows, this.bind(value));
  }
}

/** ชนิดแถว → ช่องที่พบ + รหัส (ทุกชั้น) */
function idsByKind(v: unknown, key: string, out: Map<string, { keys: Set<string>; ids: Set<string> }>): void {
  if (typeof v === "string") {
    const kind = ROW_KIND.get(key);
    if (!kind) return;
    const e = out.get(kind) ?? { keys: new Set<string>(), ids: new Set<string>() };
    out.set(kind, e);
    e.keys.add(key);
    e.ids.add(v);
  } else if (Array.isArray(v)) for (const x of v) idsByKind(x, key, out);
  else if (isRecord(v)) for (const [k, x] of Object.entries(v)) idsByKind(x, k, out);
}

/** ค้นชื่อทีละชนิด เฉพาะตารางของชนิดนั้น */
async function fieldNamesOf(tenantId: string, values: unknown[]): Promise<FieldNames> {
  const byKind = new Map<string, { keys: Set<string>; ids: Set<string> }>();
  for (const v of values) idsByKind(v, "", byKind);
  const names = new FieldNames();
  await Promise.all(
    [...byKind].map(async ([kind, { keys, ids }]) => {
      const found = await idNamesWithin(tenantId, NAME_AREAS, {}, { [kind]: [...ids] });
      for (const [id, name] of found) names.add(kind, id, name, found.guards.get(id));
      if (found.searched.has(kind)) for (const k of keys) names.rows.searched.add(k);
    }),
  );
  return names;
}

/** ตัดชื่อแถวของระบบสมาชิกอื่นในร้านเดียวกัน (สมาชิก/voucher/รีวิว ตัดที่ `visibleNames` ตามสมาชิกเจ้าของแถว) */
async function hideOtherSystems(names: FieldNames, tenantId: string, systemId: string): Promise<void> {
  const db = tenantDb({ tenantId, systemId });
  type Find = (where: { id: { in: string[] } }) => Promise<{ id: string }[]>;
  const select = { id: true } as const;
  const mine: [string, Find][] = [
    ["tierDefId", (where) => db.memberTierDef.findMany({ where, select })],
    ["templateId", (where) => db.voucherTemplate.findMany({ where, select })],
    ["segmentId", (where) => db.memberSegment.findMany({ where, select })],
    ["journeyId", (where) => tenantDb({ tenantId }).automationRule.findMany({ where: { ...where, memberSystemId: systemId }, select })],
  ];
  for (const [kind, find] of mine) {
    const ids = names.idsOf(kind);
    if (ids.length === 0) continue;
    const ok = new Set((await find({ id: { in: ids } })).map((r) => r.id));
    names.hideIds(kind, ids.filter((id) => !ok.has(id)));
  }
  // แคมเปญของทุกระบบสมาชิกอยู่ในระบบการตลาดตัวเดียวของร้าน ⇒ แยกด้วยเจ้าของของแคมเปญ ไม่ใช่ `systemId`
  const campaigns = names.idsOf("campaignId");
  if (campaigns.length > 0) {
    const ok = await ownCampaignIds(tenantId, systemId, campaigns);
    names.hideIds("campaignId", campaigns.filter((id) => !ok.has(id)));
  }
  // คูปอง/รางวัล อยู่ได้ทั้งในระบบสมาชิกเองและระบบคูปอง/รางวัลของร้าน ⇒ ตัดเฉพาะแถวที่เป็นของระบบสมาชิกอื่น
  const shared = ["couponId", "rewardId"].filter((k) => names.idsOf(k).length > 0);
  if (shared.length === 0) return;
  const others = await tenantDb({ tenantId }).appSystem.findMany({ where: { type: "MEMBER", id: { not: systemId } }, select });
  for (const { id: other } of others) {
    const theirs = tenantDb({ tenantId, systemId: other });
    const foreign: Record<string, Find> = {
      couponId: (where) => theirs.coupon.findMany({ where, select }),
      rewardId: (where) => theirs.reward.findMany({ where, select }),
    };
    for (const kind of shared) names.hideIds(kind, (await foreign[kind]!({ id: { in: names.idsOf(kind) } })).map((r) => r.id));
  }
}

/**
 * H2-R3 (ก1) ▸ ชื่อของรหัสที่อ้าง เฉพาะแถวที่คนที่ถามมองเห็น: สมาชิก/รีวิว/voucher ตามขอบเขตสาขาของคนนั้น (`visibleCustomerIds`) ·
 *   กลุ่มลูกค้าส่วนตัวเห็นเฉพาะเจ้าของกลุ่ม · มองไม่เห็น = เหมือนไม่พบ · `viewers` ว่าง = ไม่รู้ตัวคน (คิว/งานระบบ — พฤติกรรมเดิม) ◂
 */
async function visibleNames(tenantId: string, systemId: string, viewers: readonly AssistantViewer[], ...values: unknown[]): Promise<FieldNames> {
  const names = await fieldNamesOf(tenantId, values);
  if (names.rows.size === 0) return names;
  await hideOtherSystems(names, tenantId, systemId);
  const customers = [...names.rows.guards].filter(([, g]) => g.kind === "CUSTOMER"); // [ป้าย, สมาชิกเจ้าของแถว]
  if (customers.length > 0) {
    // สมาชิกของระบบสมาชิกอื่นในร้านเดียวกัน = ไม่ใช่เป้าหมายของงานนี้
    const mine = new Set((await tenantDb({ tenantId, systemId }).customer.findMany({ where: { id: { in: customers.map(([, g]) => g.id) } }, select: { id: true } })).map((c) => c.id));
    names.rows.hide(customers.filter(([, g]) => !mine.has(g.id)).map(([ref]) => ref));
  }
  const segments = names.idsOf("segmentId");
  for (const v of viewers) {
    if (customers.length > 0) {
      const [{ visibleCustomerIds }, { toMemberActor }] = await Promise.all([import("../service"), import("../access")]);
      const seen = await visibleCustomerIds(tenantId, systemId, toMemberActor(v.userId ?? "", v), [...new Set(customers.map(([, g]) => g.id))]);
      names.rows.hide(customers.filter(([, g]) => !seen.has(g.id)).map(([ref]) => ref));
    }
    if (segments.length > 0) {
      const open = new Set((await tenantDb({ tenantId, systemId }).memberSegment.findMany({ where: { id: { in: segments }, OR: [{ scope: "TEAM" }, { ownerUserId: v.userId ?? "" }] }, select: { id: true } })).map((x) => x.id));
      names.hideIds("segmentId", segments.filter((id) => !open.has(id)));
      if (!v.userId && open.size < segments.length) names.rows.searched.delete("segmentId"); // คีย์ API ไม่รู้ว่าเป็นของใคร — กลุ่มส่วนตัวของเจ้าของร้านมีจริง ห้ามบอกว่าไม่พบ
    }
  }
  return names;
}

/** Q2 (รวม B2) ▸ รหัสที่คนแก้ใบใส่มาใหม่ แต่คนนั้นมองไม่เห็นหรือไม่มีจริง (แยกไม่ออกโดยตั้งใจ) ◂ */
export async function unseenMemberIds(viewer: AssistantViewer, added: Record<string, unknown>, tenantId: string, systemId: string): Promise<string[]> {
  return (await visibleNames(tenantId, systemId, [viewer], added)).missing(added);
}

/** `{id}` ใน path คือรหัสสมาชิก (ไม่ใช่คูปอง แคมเปญ ฯลฯ) */
const memberInPath = (op: Prepared["op"]): boolean => /^\/members\/\{id\}(\/|$)/.test(op.path);

/** สมาชิกทุกคนที่คำสั่งนี้อ้าง (path `/members/{id}` · customerId/mergeId/toCustomerId/customerIds รวมที่ซ้อนหนึ่งชั้น เช่นผู้รับโอน) · exported for qc-b2-r2 */
export function memberTargets({ op, input, params }: Prepared): string[] {
  const out = new Set<string>();
  if (memberInPath(op) && params.id) out.add(params.id);
  const walk = (v: unknown, depth: number): void => {
    if (!isRecord(v)) return;
    for (const [k, x] of Object.entries(v)) {
      if ((k === "customerId" || k === "mergeId" || k === "toCustomerId") && typeof x === "string" && x) out.add(x);
      else if (k === "customerIds" && Array.isArray(x)) for (const id of x) if (typeof id === "string") out.add(id);
      else if (depth === 0) walk(x, 1);
    }
  };
  walk(input, 0);
  return [...out];
}

/**
 * B2-R1 (R1-5) ▸ คนที่เสนอต้องมองเห็นสมาชิกทุกคนที่อ้าง (สาขา/เคยใช้บริการ — ตัวตัดสินเดียวกับหน้าโปรไฟล์) ก่อนสรุปหรือสร้างข้อเสนอ
 *   ไม่เห็น = ไม่มีจริง · คีย์ API (ไม่มีคน) = เห็นทั้งร้านแบบเดิม ◂
 */
async function seesTargets(target: MemberToolCtx | string, prepared: Prepared, tenantId: string, systemId: string): Promise<boolean> {
  if (typeof target === "string" || !target.userId) return true;
  const ids = memberTargets(prepared);
  if (ids.length === 0) return true;
  const { visibleCustomerIds } = await import("../service");
  const m = membershipOf(target);
  const seen = new Set<string>();
  for (let i = 0; i < ids.length; i += 50) {
    for (const id of await visibleCustomerIds(tenantId, systemId, { userId: target.userId, role: m.role, unitAccess: m.unitAccess, permissions: m.permissions }, ids.slice(i, i + 50))) seen.add(id);
  }
  return ids.every((id) => seen.has(id));
}

/**
 * ความยินยอมรับข่าวสารที่การสมัครสมาชิกจะบันทึก (PDPA) — คนกดยืนยันต้องเห็นก่อนเสมอ · ไม่มีอะไรจะบันทึก = ไม่มีบรรทัด
 * มีความยินยอมจะบันทึก = บอกที่มาเสมอ: ทุกทางที่มาถึงการ์ดนี้คือ AI/คีย์ API ⇒ บันทึก `API` เสมอ (`api/actor.ts` `recordedConsentSource`) · ค่าที่ผู้เรียกอ้างไม่ขึ้นการ์ด
 * 🔴 บรรทัดนี้อยู่ก่อนเป้าหมาย ⇒ ประกอบจากค่าในทะเบียนเท่านั้น: รหัสช่องทางที่ไม่รู้จัก = คำคงที่ (ค่าที่พิมพ์มาอยู่ในบรรทัดรายละเอียด)
 * อ่านแบบเดียวกับตอนบันทึก (`normalizeConsents` · `consentEverywhere`): รหัสตัวใหญ่ · ช่องซ้ำ = ค่าแรก · ช่องที่ระบุเองชนะสวิตช์รวม
 */
const CONSENT_FROM = `ที่มาของความยินยอม: ${CONSENT_SOURCE_LABELS.API}`;

function consentParts(body: Record<string, unknown>): string[] {
  const given = new Map<string, boolean>();
  for (const c of Array.isArray(body.consents) ? body.consents : []) {
    if (!isRecord(c) || typeof c.channel !== "string") continue;
    const key = c.channel.trim().toUpperCase();
    if (given.has(key)) continue;
    given.set(key, c.granted === true);
  }
  const label = (k: string) => getChannel(k)?.label ?? "ช่องทางที่ระบบไม่รู้จัก";
  const names = (granted: boolean) => [...new Set([...given].filter(([, g]) => g === granted).map(([k]) => label(k)))].join(", ");
  const [yes, no] = [names(true), names(false)];
  const all = body.marketingConsent === true;
  const out: string[] = [];
  if (all) out.push(`ลูกค้ายินยอมรับข่าวสารจากร้านทุกช่องทางที่ร้านเชื่อมต่ออยู่${no ? ` ยกเว้น ${no}` : ""}`);
  if (yes) out.push(`ลูกค้ายินยอมรับข่าวสารทาง ${yes}`);
  if (no && !all) out.push(`ลูกค้าไม่ยินยอมรับข่าวสารทาง ${no}`);
  if (out.length > 0) out.push(CONSENT_FROM);
  return out;
}

/** สวิตช์ความยินยอมของการแจ้งเตือน — บอกผลจริงหลังบันทึก (ค่าที่ส่งมา · ไม่ส่ง = ค่าปัจจุบัน) เหมือนด่าน `consentAllows` */
async function notifyConsentParts(body: Record<string, unknown>, tenantId: string, systemId: string): Promise<string[]> {
  const sent = [body.respectConsent, body.transactionalOverride];
  if (!sent.some((v) => typeof v === "boolean")) return [];
  const cur = sent.every((v) => typeof v === "boolean") ? null : await (await import("../notifications")).getNotificationSettings({ tenantId, systemId, actorUserId: null });
  const respect = typeof body.respectConsent === "boolean" ? body.respectConsent : cur!.respectConsent;
  const override = typeof body.transactionalOverride === "boolean" ? body.transactionalOverride : cur!.transactionalOverride;
  if (!respect) {
    return [
      `คำเตือน: ${body.respectConsent === false ? "ปิดการส่งตามความยินยอม" : "การส่งตามความยินยอมปิดอยู่"} — ระบบจะส่งแจ้งเตือนแม้ลูกค้าไม่ได้ยินยอมรับข่าวสาร`,
      ...(typeof body.transactionalOverride === "boolean" ? [`${override ? "ยกเว้น" : "ไม่ยกเว้น"}ความยินยอมให้แจ้งเตือนเกี่ยวกับรายการ (มีผลเมื่อเปิดการส่งตามความยินยอม)`] : []),
    ];
  }
  return [override ? "ส่งข่าวสารเฉพาะช่องทางที่ลูกค้ายินยอม แต่แจ้งเตือนเกี่ยวกับรายการของลูกค้ายังส่งได้แม้ไม่ได้ยินยอม" : "ส่งเฉพาะช่องทางที่ลูกค้ายินยอมรับข่าวสาร รวมแจ้งเตือนเกี่ยวกับรายการของลูกค้าด้วย"];
}

const PERSON_FIELD_TH: Record<string, string> = { firstName: "ชื่อ", lastName: "นามสกุล", name: "ชื่อ", nickname: "ชื่อเล่น", phone: "เบอร์โทร", email: "อีเมล", birthDate: "วันเกิด", gender: "เพศ" };

/** ชื่อช่องข้อมูลส่วนบุคคลที่จะถูกบันทึก/แก้ — ชื่อช่องเท่านั้น ค่าไม่ขึ้นการ์ด (สรุปถูกอ้างต่อในบันทึกการกระทำ) */
async function personFieldNames(body: Record<string, unknown>, tenantId: string, systemId: string): Promise<string> {
  const custom = isRecord(body.fields) ? Object.keys(body.fields) : [];
  const keys = [...Object.keys(PERSON_FIELD_TH).filter((k) => typeof body[k] === "string" && body[k] !== ""), ...custom];
  const unknown = custom.filter((k) => !PERSON_FIELD_TH[k]);
  const defs = unknown.length ? await tenantDb({ tenantId, systemId }).memberField.findMany({ where: { key: { in: unknown } }, select: { key: true, label: true } }) : [];
  const label = new Map(defs.map((d) => [d.key, d.label]));
  return [...new Set(keys.map((k) => PERSON_FIELD_TH[k] ?? maskContactText(say(label.get(k) ?? k))))].join(", ");
}

/** ช่องอื่นของการสมัคร/แก้ไขที่มีผลต่อสมาชิก — บอกว่าจะเกิดอะไร ไม่แสดงข้อความอิสระ (รหัสผู้แนะนำ/ชื่อแท็กอยู่ในบรรทัดรายละเอียด) · `null`/ว่างตอนแก้ไข = ล้างค่า (สาขาประจำอยู่ใน `summarize` เพราะมีชื่อจากการค้นรหัส) */
function memberExtraParts(body: Record<string, unknown>, edit: boolean): string[] {
  const out: string[] = [];
  const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  if (text(body.referralCode)) out.push("มีรหัสผู้แนะนำ");
  if (isRecord(body.sourceDetail) && Object.keys(body.sourceDetail).length > 0) out.push("มีรายละเอียดที่มา");
  if (edit && !text(body.homeUnitId) && body.homeUnitId !== undefined) out.push("เอาสาขาประจำออก");
  if (Array.isArray(body.tags) && (edit || body.tags.length > 0)) out.push(!edit ? `ใส่แท็ก ${body.tags.length} แท็ก` : body.tags.length > 0 ? `แทนที่แท็กทั้งชุด ${body.tags.length} แท็ก` : "เอาแท็กออกทั้งหมด");
  if (edit && body.ownerUserId !== undefined) out.push(text(body.ownerUserId) ? "เปลี่ยนผู้ดูแลสมาชิก" : "เอาผู้ดูแลสมาชิกออก");
  return out;
}

/**
 * เลขบัตรของขวัญ (`GC-`) และเครดิตร้าน (`SC-`) เต็มในข้อความ → เหลือ 4 ตัวท้าย (ทุกบรรทัดของการ์ด) · รูปจริง = คำนำ + 8 หลัก (`nextNumber` ใน giftcard/service.ts)
 *   อ่านแบบ NFKC ทีละอักขระ (เต็มความกว้าง) + เลขไทย + ขีดทุกแบบ · คั่นได้ด้วย `GIFT_SEP` (รวมวงเล็บและ `⏎` ของ `cardBody`) · มีคำว่า "เลขที่/no." คั่นหน้าเลขได้
 *   ต้องขึ้นต้นคำ (`XGC2026` ไม่ใช่เลขบัตร) และครบ 8 หลักพอดี · ไม่ใช่เลขบัตร: วันที่ (`GC 2026 12 31`) · รหัสสั้นตามด้วยยอด (`GC 1234 5000 บาท`)
 *   อยู่ในลิงก์เว็บ (`https://gc12345678.co/x`) = ไม่ปิด: คนอนุมัติต้องเห็นชื่อโดเมนจริง
 *   ขีดติด `GC` (`GC-1234 5678 บาท`) = เลขบัตรเสมอแม้ตามด้วยหน่วย: แยกจากรหัส+ยอดด้วยรูปไม่ได้ ปิดเกินดีกว่าเลขหลุด · เว้นยอดที่คั่นหลักพัน (`GC-1234 5,000 บาท`)
 *   `SC` เป็นชื่อรุ่นสินค้าได้: ต้องมีตัวคั่นก่อนเลข และสี่หลัก + ยอดพร้อมหน่วย (`SC-2000 1500 บาท`) ไม่ใช่เลขบัตร
 */
const GIFT_SEP = "[-\\s:#/,._⏎()\\[\\]{}=~]{0,4}";
const GIFT_NUMBER = new RegExp(`(?<![A-Za-z0-9])(?:GC|(SC)(?!\\d))(-?)${GIFT_SEP}(?:(?:หมายเลข|เลขที่|เลข|number|no|№)${GIFT_SEP})?(\\d(?:${GIFT_SEP}\\d){7})(?!\\d)`, "gi");
const GIFT_LOOKALIKE = /^(?:(?:19|2[0-6])\d\d\D+(?:0[1-9]|1[0-2])\D+(?:0[1-9]|[12]\d|3[01])|(?:0[1-9]|[12]\d|3[01])\D+(?:0[1-9]|1[0-2])\D+(?:19|2[0-6])\d\d)$/;
const AMOUNT_AFTER = /^\s?(?:บาท|฿|แต้ม|คะแนน|ใบ|คน|baht|thb)/i;

function maskGiftNumbers(t: string): string {
  const chars = [...t];
  // หนึ่งอักขระต่อหนึ่งตัวเสมอ ⇒ ตำแหน่งใน `folded` = ตำแหน่งใน `chars`
  const folded = chars.map((c) => {
    const n = c === "№" ? c : latin(c.normalize("NFKC"));
    return n.length !== 1 ? "\ufffd" : /[\u2010-\u2015\u2212]/.test(n) ? "-" : n;
  }).join("");
  let out = "";
  let last = 0;
  let links: [number, number][] | null = null;
  for (const m of folded.matchAll(GIFT_NUMBER)) {
    const digits = m[3]!;
    const end = m.index + m[0].length;
    // ตำแหน่งแบบนับอักขระ → แบบที่ `linkRanges` ใช้ (อิโมจินับสอง)
    if (!links) {
      const at = new Map<number, number>([[t.length, chars.length]]);
      let unit = 0;
      chars.forEach((c, i) => { at.set(unit, i); unit += c.length; });
      links = linkRanges(t).map(([a, b]) => [at.get(a) ?? 0, at.get(b) ?? chars.length]);
    }
    if (links.some(([a, b]) => a < end && b > m.index)) continue;
    if (GIFT_LOOKALIKE.test(digits)) continue;
    if ((m[2] && !m[1] ? /[\s⏎]\d{1,3}(?:,\d{3})+$/ : /[\s⏎][\d,.]+$/).test(digits) && AMOUNT_AFTER.test(folded.slice(end))) continue;
    out += `${chars.slice(last, m.index).join("")}${m[1] ? "SC" : "GC"}-****${chars.slice(m.index, end).filter((_c, i) => /\d/.test(m[0][i]!)).slice(-4).join("")}`;
    last = end;
  }
  return out + chars.slice(last).join("");
}

/** โค้ดคูปองที่แนบ: แสดงได้เฉพาะโค้ดสาธารณะของร้าน — โค้ดเฉพาะคน/โค้ดที่ไม่รู้จัก เหลือ 4 ตัวท้าย */
async function couponCodeText(tenantId: string, systemId: string, code: string): Promise<string> {
  const rows = await couponsByCode(tenantId, systemId, code);
  return rows.length > 0 && rows.every((r) => !r.perMemberCode) ? rows[0]!.code : `${rows.length > 0 ? "โค้ดเฉพาะคน" : "ไม่ใช่โค้ดสาธารณะของร้าน"} (ลงท้าย ${code.slice(-4)})`;
}

/** กล่องรวมแสดงแค่เท่านี้ของสรุป (นับแบบความยาวสตริง) — สถานะการส่งต้องจบภายในนี้ */
const HEAD_SHOWN = 200;
/** ชื่อเป้าหมายบนบรรทัดหัวเมื่อมีสถานะการส่งต่อท้าย: ไม่เกินกี่อักขระที่มองเห็น (ชื่อเต็มอยู่บรรทัดรายละเอียด) */
const TARGET_NAME_MAX = 60;
const GRAPHEMES = new Intl.Segmenter("th", { granularity: "grapheme" });

/** ตัดที่ขอบอักขระที่มองเห็น (อิโมจิ/สระไม่ขาดกลาง) ให้ไม่เกินทั้งจำนวนอักขระและความยาวสตริงที่เหลือ */
function clipName(name: string, room: number): string {
  let out = "", n = 0;
  for (const { segment } of GRAPHEMES.segment(name)) {
    if (n >= TARGET_NAME_MAX || out.length + segment.length > room) return `${out}…`;
    out += segment;
    n++;
  }
  return out;
}

/** ช่องใน input ที่ชี้เป้าหมายของงาน (ไม่ใช่ค่าที่จะบันทึก) — ขึ้นหัวก่อนข้อความที่ผู้เรียกพิมพ์ */
const TARGET_KEYS = ["segmentId", "campaignId", "rewardId"];

/** สมาชิกที่รหัสผู้แนะนำนี้ชี้ (อ่านแบบเดียวกับตอนสมัคร `createMember`) */
async function referrerOf(tenantId: string, systemId: string, code: string): Promise<string | null> {
  return (await tenantDb({ tenantId, systemId }).customer.findFirst({ where: { referralCode: code.toUpperCase() }, select: { id: true } }))?.id ?? null;
}

/** journey ที่บันทึกไว้ (ร้าน + ระบบสมาชิกของผู้เรียกเท่านั้น) */
async function storedJourneyActions(tenantId: string, systemId: string, id: string | undefined): Promise<unknown[] | null> {
  if (!id) return null;
  const row = await tenantDb({ tenantId }).automationRule.findFirst({ where: { id, memberSystemId: systemId, scope: "MEMBER_JOURNEY" }, select: { actions: true } });
  return row && Array.isArray(row.actions) ? row.actions : null;
}

/** คำสั่งที่ข้อความมาจากขั้นของ journey */
const JOURNEY_OPS = new Set(["journeys.create", "journeys.update", "journeys.toggle"]);
const JOURNEY_PARAM_TH: Record<string, string> = { days: "จำนวนวันที่รอ", ifVoucherUnused: "ทำต่อเฉพาะเมื่อยังไม่ใช้ voucher", points: "แต้ม", expiresDays: "อายุแต้ม (วัน)", tag: "แท็ก", boardId: "บอร์ด", role: "กลุ่มพนักงาน" };
/** ข้อความที่บันทึกไว้แล้ว (ผู้เสนอไม่ได้ส่งมา) แต่จะถูกส่งด้วยผลของคำสั่งนี้ */
const STORED_TAG = " (ข้อความที่บันทึกไว้)";

/**
 * ขั้นของ journey ที่คำสั่งนี้ทำให้มีผล: ที่ส่งมา · ของสำเร็จรูป (`presetKey` ชนะขั้นที่ส่งมาเอง) · ที่บันทึกไว้ (แก้ช่องอื่น/เปิดใช้)
 * `note` = สิ่งที่คนยืนยันต้องรู้เมื่อแสดงขั้นไม่ได้
 */
async function journeySteps({ op, input, params }: Prepared, tenantId: string, systemId: string): Promise<{ actions: unknown[]; note?: string }> {
  const body = isRecord(input) ? input : {};
  if (op.id === "journeys.create" && typeof body.presetKey === "string" && body.presetKey) {
    const preset = journeyPreset(body.presetKey);
    const templateId = typeof body.templateId === "string" && body.templateId ? { templateId: body.templateId } : {};
    const fit = (list: readonly JourneyAction[]): JourneyAction[] => list.map((a) => (a.type === "ISSUE_VOUCHER" ? { type: a.type, params: templateId } : Array.isArray(a.params?.thenActions) ? { ...a, params: { ...a.params, thenActions: fit(a.params.thenActions as JourneyAction[]) } } : a));
    return { actions: preset ? fit(preset.actions) : [], ...(preset ? (body.actions !== undefined ? { note: "ใช้ขั้นตอนของ journey สำเร็จรูป — ขั้นตอนที่ส่งมาเองไม่ถูกใช้" } : {}) : { note: "ไม่รู้จัก journey สำเร็จรูปนี้ — ทำไม่สำเร็จแน่นอน" }) };
  }
  if (op.id !== "journeys.toggle" && Array.isArray(body.actions)) return { actions: body.actions };
  if (op.id === "journeys.create" || (op.id === "journeys.toggle" && body.enabled !== true)) return { actions: [] };
  const stored = await storedJourneyActions(tenantId, systemId, params.id);
  return stored && stored.length > 0 ? { actions: stored } : { actions: [], note: "ระบบอ่านขั้นตอนของ journey นี้ไม่ได้ — เปิดดูข้อความบนหน้าจอก่อนยืนยัน" };
}

/** คำอธิบายที่ลูกค้าอ่าน (ของรางวัล · บัตรสะสมตรา · ระดับ) อยู่บรรทัดหัวเต็มแล้ว — เหลือบอกว่ามีลิงก์ไปไหน */
const descriptionLinks = (body: Record<string, unknown>): MessageLine[] => plainMessage("รายละเอียด", body.description).filter(([, label]) => label !== "รายละเอียด");

/**
 * ชื่อที่ตัวส่งเอาไปแทนในข้อความถึงลูกค้า ({ชื่อ} {ระดับ}) แล้วกลายเป็นลิงก์ได้ — เตือนตอนตั้งชื่อ
 */
function linkedNames(op: Prepared["op"], body: Record<string, unknown>): MessageLine[] {
  const person = op.id === "members.create" || op.id === "members.update";
  if (!person && op.id !== "tiers.create" && op.id !== "tiers.update") return [];
  const from = person ? [body, isRecord(body.fields) ? body.fields : {}].flatMap((o) => [o.firstName, o.lastName, o.name]) : [body.name];
  const to = messageLinks(from.filter((x) => typeof x === "string").join("\n"));
  return to ? [["", "คำเตือน", `ชื่อนี้มีรูปเป็นลิงก์ (${to}) และระบบนำไปแทน ${person ? "{ชื่อ}" : "{ระดับ}"} ในข้อความถึงลูกค้า`]] : [];
}

/** ชื่อระดับของระบบสมาชิกนี้ที่มีรูปเป็นลิงก์ — เตือนเมื่อข้อความใช้ {ระดับ} */
async function linkedTierNames(tenantId: string, systemId: string, used: boolean): Promise<MessageLine[]> {
  if (!used) return [];
  const rows = await tenantDb({ tenantId, systemId }).memberTierDef.findMany({ select: { name: true } });
  const to = messageLinks(rows.map((r) => r.name).join("\n"));
  return to ? [["", "คำเตือน", `ชื่อระดับบางระดับมีรูปเป็นลิงก์ (${to}) — จะอยู่ในข้อความที่ใช้ {ระดับ}`]] : [];
}

/**
 * ทุกข้อความที่ลูกค้าจะได้รับจากคำสั่งนี้ — รวมข้อความที่บันทึกไว้แล้วซึ่งคำสั่งนี้ทำให้ถูกส่ง (เปิด journey · แก้แคมเปญบางช่อง · เปิดแม่แบบ · ทดสอบส่ง)
 * 🔴 อ่านจากค่าดิบ ไม่ผ่าน `say`: คนยืนยันต้องเห็นเครื่องหมายตรงของจริง ⇒ อยู่บรรทัดของตัวเองท้ายการ์ดเท่านั้น ห้ามขึ้นหัว (ปลอมบรรทัดไม่ได้เพราะ `cardBody`)
 */
async function customerMessages(prepared: Prepared, tenantId: string, systemId: string, steps: { actions: unknown[]; note?: string }, details: (params: Record<string, unknown>) => string): Promise<MessageLine[]> {
  const { op, params } = prepared;
  const input = isRecord(prepared.input) ? prepared.input : {};
  if (JOURNEY_OPS.has(op.id)) {
    const lines = journeyMessages(steps.actions, details);
    return [...lines, ...(await linkedTierNames(tenantId, systemId, lines.some(([, , t]) => usesVar(t, "ระดับ")))), ...(steps.note ? [["", "ขั้นตอน", steps.note] as MessageLine] : [])];
  }
  if (op.id === "campaigns.create" || op.id === "campaigns.update" || op.id === "campaigns.testSend") {
    const cur = op.id === "campaigns.create" ? null : await storedCampaign(tenantId, systemId, params.id).catch(() => null); // อ่านไม่ได้ = การ์ดบอกว่าอ่านข้อความเดิมไม่ได้
    const template = input.attachVoucherTemplateId !== undefined ? input.attachVoucherTemplateId : cur?.attachVoucherTemplateId;
    const typed = input.couponCode !== undefined ? input.couponCode : cur?.couponCode;
    const raw = typeof typed === "string" ? typed.trim() : "";
    const coupons = raw ? await couponsByCode(tenantId, systemId, raw) : [];
    const code = coupons[0]?.code ?? raw; // บริการบันทึกโค้ดตามคูปองจริง (พิมพ์เล็กมา = ตัวใหญ่)
    const unread = op.id !== "campaigns.create" && !cur && typed === undefined; // ไม่รู้ว่าแคมเปญนี้แนบอะไรไว้
    // ตัวส่ง: `voucher?.code ?? couponCode ?? ""` — แนบแบบ voucher แล้วออกไม่ได้ = ไม่ส่งเลย ⇒ โค้ดคูปองไม่ถูกใช้
    const vars: MessageVars = { ชื่อ: null, ระดับ: null, รหัสสมาชิก: null, voucher: op.id === "campaigns.testSend" ? "V-TEST01" : template || unread ? null : code };
    const parts: [unknown, string][] = [
      [input.content ?? cur?.content, input.content === undefined && cur ? STORED_TAG : ""],
      [input.variantB !== undefined ? input.variantB : cur?.variantB, ` (แบบ B)${input.variantB === undefined && cur ? STORED_TAG : ""}`],
    ];
    const lines = parts.flatMap(([c, tag]) => contentMessages(c, tag, vars));
    const uses = (name: string) => lines.some(([, , t]) => usesVar(t, name));
    if (op.id !== "campaigns.testSend" && uses("voucher")) {
      const value = unread && !template ? "ระบบอ่านค่าที่บันทึกไว้ไม่ได้" : template ? "รหัส voucher เฉพาะคนที่ระบบสร้างตอนส่ง" : code ? `${cardBody(await couponCodeText(tenantId, systemId, code))} (โค้ดคูปองของแคมเปญ)` : "ว่าง (ไม่ได้แนบ voucher หรือโค้ดคูปอง — คำนี้จะหายไปจากข้อความ)";
      lines.push(["", "ตัวแปรในข้อความ", `เมื่อส่งจริง {voucher} = ${value}`]);
    }
    // บริการไม่บันทึกแคมเปญที่ถือโค้ดที่ไม่มีจริง แม้โค้ดนั้นค้างมาก่อนและครั้งนี้แก้ช่องอื่น
    if (op.id === "campaigns.update" && code && input.couponCode === undefined && coupons.every((c) => c.perMemberCode)) lines.push(["", "จะไม่สำเร็จ", `โค้ดคูปองที่บันทึกไว้ในแคมเปญนี้ใช้ไม่ได้ — ${UNKNOWN_COUPON_TH}`]);
    if (op.id !== "campaigns.create" && !cur && input.content === undefined) lines.push(["", "ข้อความ", "ระบบอ่านข้อความที่บันทึกไว้ของแคมเปญนี้ไม่ได้ — เปิดดูบนหน้าจอก่อนยืนยัน"]);
    return [...lines, ...(await linkedTierNames(tenantId, systemId, uses("ระดับ")))];
  }
  if (op.id === "notifications.templates.set" || op.id === "notifications.testSend") {
    const event = getNotifEvent((params.key ?? "").toUpperCase());
    const vars: MessageVars = Object.fromEntries((event?.vars ?? []).map((v) => [v, null]));
    const sent = isRecord(input.channels) ? input.channels : {};
    const lines = templateMessages(sent, "", vars);
    // เปิดใช้โดยไม่ส่งข้อความมา = ข้อความที่บันทึกไว้เริ่มถูกส่ง ⇒ ต้องแสดง · ทดสอบส่ง = ข้อความที่บันทึกไว้ของช่องทางนั้น
    const test = op.id === "notifications.testSend";
    const turnsOn = input.enabled === true || Object.values(sent).some((c) => isRecord(c) && c.enabled === true);
    if (event && (test || turnsOn)) {
      const cur = (await (await import("../notifications")).getNotificationSettings({ tenantId, systemId, actorUserId: null })).templates[event.key];
      const rest = Object.entries(cur?.channels ?? {}).flatMap(([ch, c]): [string, Record<string, unknown>][] => {
        const given = isRecord(sent[ch]) ? sent[ch] : {};
        const on = test ? input.channel === ch : given.enabled === true || (input.enabled === true && given.enabled !== false && c.enabled);
        return on ? [[ch, Object.fromEntries(Object.entries(c).filter(([k]) => given[k] === undefined))]] : [];
      });
      lines.push(...templateMessages(Object.fromEntries(rest), STORED_TAG, vars));
    }
    return [...lines, ...(await linkedTierNames(tenantId, systemId, lines.some(([, , t]) => usesVar(t, "ระดับ"))))];
  }
  if (op.id === "reviews.request") return [[CHANNEL_TH.LINE!, "ข้อความ LINE", REVIEW_REQUEST_TEXT]];
  return [
    ...plainMessage("ข้อความ", input.body),
    ...plainMessage("ข้อความ", input.message),
    ...plainMessage("ข้อความชวนเพื่อนที่สมาชิกส่งต่อ", input.shareText, { ร้าน: null, รางวัลเพื่อน: null, link: null }),
    ...plainMessage("ข้อความตั้งต้นสำหรับตอบรีวิว", input.replyTemplate),
  ];
}

/** ช่องที่บรรทัดหัวแสดงค่าเต็มแล้ว — ที่เหลือทุกช่องอยู่ในบรรทัดรายละเอียด (H2-R2 M4) */
const HEAD_KEYS = ["firstName", "lastName", "name", "status", "channel", "granted", "add", "remove", "points", "delta", "satang", "count", "content", "variantB", "body", "message", "description", "enabled", "scheduledAt", "reason", "channels", "number", "decision"];
/** การ์ดของ op เหล่านี้เขียน ก่อน → หลัง ครบทุกช่องเองแล้ว */
const FULL_CARD_OPS = new Set(["giftcards.settings.set", "giftcards.preRegVat", "points.settings.set"]);

/**
 * 🔴 หัวของสรุปถูกอ้างต่อในบันทึกและคืนให้ผู้เรียก — ห้ามมีเบอร์/อีเมลเต็ม: ปิดที่ค่าแต่ละตัว และปิดทั้งบรรทัดอีกชั้นสำหรับคำสั่ง `members.*`
 *    (ข้อความแคมเปญ/แจ้งเตือนของร้านไม่ขึ้นหัว — อยู่บรรทัดรายละเอียดของตัวเอง ไม่ปิด คนอนุมัติต้องอ่านข้อความจริง) · ค่าเต็มอยู่ในบรรทัดรายละเอียดเท่านั้น (H2-R2 M4)
 */
async function summarize(prepared: Prepared, tenantId: string, systemId: string, viewers: readonly AssistantViewer[]): Promise<{ text: string; publicHead: string; audienceSeen?: AudienceCard["seen"]; campaignSeen?: CampaignSeen }> {
  const { op, input, params } = prepared;
  // 🔴 ทุกข้อความบนการ์ดมาจาก `body`/`own` ซึ่งผ่าน `sayDeep` แล้ว — ห้ามหยิบ `input`/`params` ดิบมาแสดง (ยกเว้น `customerMessages`: บรรทัดของตัวเองท้ายการ์ด)
  const body = isRecord(input) ? (sayDeep(input) as Record<string, unknown>) : {};
  const parts: string[] = [op.label];
  const create = op.id === "members.create";
  const update = op.id === "members.update";

  // native M5b รอบแก้ 7ข ▸ ความยินยอมมาก่อนชื่อและช่องอื่นเสมอ: กล่องรวมแสดงแค่ 200 ตัวแรกของสรุป ◂
  if (create) parts.push(...consentParts(body));

  // H2-R3 (ก1) ▸ รหัสใน path ใช้ชื่อช่องที่บอกชนิดแถว (customerId · segmentId …) ⇒ รู้ว่าต้องค้นตารางไหน · แสดงชื่อเฉพาะแถวที่คนถามมองเห็น ◂
  // H2-R3b ▸ หัวของการ์ด/บันทึกภายในมีชื่อสมาชิก/ระดับ/แบบเหมือนเดิม · `publicHead` (คืน AI ภายนอก) ไม่มีชื่อที่ได้จากการค้นรหัส ◂
  const looked = new Map<number, string | null>(); // ตำแหน่ง → ข้อความแทนใน publicHead (null = ตัดทั้งส่วน)
  const pushLooked = (t: string, pub: string | null = null) => void (looked.set(parts.length, pub), parts.push(t));
  const own = Object.fromEntries(pathArgsOf(op).filter(({ param }) => params[param] !== undefined).map(({ arg, param }) => [arg in body ? param : arg, say(params[param]!)]));
  const refCode = create && typeof body.referralCode === "string" ? body.referralCode.trim() : "";
  const referrer = { referrerCustomerId: refCode ? await referrerOf(tenantId, systemId, refCode) : null };
  const steps = JOURNEY_OPS.has(op.id) ? await journeySteps(prepared, tenantId, systemId) : { actions: [] };
  const names = await visibleNames(tenantId, systemId, viewers, own, body, referrer, { actions: steps.actions });
  const nameAt = (key: string, id: unknown): string | null => (typeof id === "string" ? (names.nameFor(key, id) ?? null) : null);
  const shownIds = new Set<string>(); // ช่องที่หัวบอกชื่อแล้ว
  const who = own.customerId ? nameAt("customerId", own.customerId) : null;
  if (who) pushLooked(`สมาชิก "${who}"`), shownIds.add("customerId");
  // 🔴 เป้าหมายจริงจากเซิร์ฟเวอร์มาก่อนทุกข้อความที่ผู้เรียกพิมพ์ (กันปลอมชื่อเป้าหมาย) · รหัสที่รูปไม่ใช่รหัสแถว = คำคงที่ ค่าที่พิมพ์มาอยู่ในบรรทัดรายละเอียด
  // สถานะการส่งจากฐาน (ตั้งเวลาไว้ · เปิดใช้อยู่) ถัดจากเป้าหมายใน path ก่อนค่าที่ผู้เรียกส่งมาทุกตัว
  const status = await sendStatus({ opId: op.id, input: isRecord(input) ? input : {}, params, tenantId, systemId });
  const current = op.id === "campaigns.update" ? await storedCampaign(tenantId, systemId, params.id).catch(() => null) : null;
  const audience = op.id === "campaigns.create" || op.id === "campaigns.update" ? await audienceCard({ create: op.id === "campaigns.create", input: isRecord(input) ? input : {}, stored: current?.segmentJson, tenantId, systemId, viewers, clean: (v) => cardBody(say(v)) }) : null;
  const goes = current ? await campaignSendLines(current, isRecord(input) ? input : {}, { tenantId, systemId }, viewers, (v) => cardBody(say(v)), audience?.people) : null;
  const publicOf = new Map((audience?.warn ?? []).map((w) => [w.text, w.pub])); // จำนวนคนไม่ออกไปถึง AI ภายนอก
  if (audience) status.push(...audience.warn.map((w) => w.text));
  const targets = { ...own, ...Object.fromEntries(TARGET_KEYS.filter((k) => typeof body[k] === "string" && body[k] !== "").map((k) => [k, String(body[k])])) };
  let said = params.key !== undefined; // เป้าหมายเป็นเหตุการณ์/แม่แบบ = ขึ้นหลังชื่อเหตุการณ์
  const sayStatus = () => { if (!said) for (const s of status) pushLooked(s, publicOf.get(s) ?? s); said = true; };
  for (const [k, id] of Object.entries(targets)) {
    if (!(k in own)) sayStatus();
    if (!/^id$|Id$/.test(k) || shownIds.has(k)) continue;
    const d = names.lines({ [k]: id })[0];
    if (!d) continue;
    const known = names.nameFor(k, id) !== undefined || /^[\w-]{16,64}$/.test(id);
    const full = cardBody(d.value);
    const short = known && k in own && status.length > 0 ? clipName(full, HEAD_SHOWN - [...parts, `${d.label}: …`, ...status].map(cardBody).join(" · ").length) : full;
    if (known && short === full) shownIds.add(k);
    pushLooked(`${d.label}: ${known ? short : "รหัสไม่ถูกต้อง"}`);
  }
  sayStatus();
  if (op.id === "notifications.settings.set") parts.push(...(await notifyConsentParts(body, tenantId, systemId)));
  if (nameAt("tierDefId", body.tierDefId)) pushLooked(`เป็นระดับ "${nameAt("tierDefId", body.tierDefId)}"`), shownIds.add("tierDefId");
  if (nameAt("mergeId", body.mergeId)) pushLooked(`รวมกับ "${nameAt("mergeId", body.mergeId)}"`), shownIds.add("mergeId");
  if (nameAt("templateId", body.templateId)) pushLooked(`แบบ "${nameAt("templateId", body.templateId)}"`), shownIds.add("templateId");
  const keyKnown = typeof params.key === "string" && (op.id === "fields.templates.apply" ? TEMPLATE_KEYS.includes(params.key) : !!getNotifEvent(params.key.toUpperCase()));
  if (typeof params.key === "string" && params.key) parts.push(`${op.id === "fields.templates.apply" ? "แม่แบบ" : "เหตุการณ์"} ${keyKnown ? params.key : "ที่ระบบไม่รู้จัก"}`, ...status);

  if (typeof body.firstName === "string" || typeof body.phone === "string") {
    const label = [body.firstName, body.lastName].filter((x) => typeof x === "string").join(" ").trim();
    const named = typeof body.name === "string" && body.name.trim() !== "";
    if (label) parts.push(`"${maskContactText(label)}"`);
    else if (!named && typeof body.phone === "string" && body.phone) parts.push(`"${body.phone.replace(/\D/g, "").length < 9 ? maskStrangerPhone(body.phone) : maskPhone(body.phone)}"`); // เบอร์สั้น: ต้น 3 ท้าย 4 = เกือบทั้งเบอร์
  }
  if (typeof body.name === "string" && body.name.trim()) parts.push(`"${create ? maskContactText(body.name) : body.name}"`);
  if (create || update) {
    const names = await personFieldNames(body, tenantId, systemId);
    if (names) parts.push(`${create ? "บันทึกข้อมูล" : "แก้ข้อมูล"}: ${names}`);
    parts.push(...memberExtraParts(body, update));
    if (typeof body.homeUnitId === "string" && body.homeUnitId.trim()) {
      const unit = nameAt("homeUnitId", body.homeUnitId);
      if (unit) pushLooked(`กำหนดสาขาประจำ "${unit}"`, "กำหนดสาขาประจำ"), shownIds.add("homeUnitId");
      else parts.push("กำหนดสาขาประจำ");
    }
  }
  if (op.id === "notifications.settings.set") {
    if (isRecord(body.quietHours)) {
      const q = body.quietHours;
      parts.push(`ช่วงเวลาห้ามส่ง${typeof q.enabled === "boolean" ? (q.enabled ? " เปิด" : " ปิด") : ""}${typeof q.from === "string" ? ` ตั้งแต่ ${q.from}` : ""}${typeof q.to === "string" ? ` ถึง ${q.to}` : ""}`);
    }
  }
  if (typeof body.status === "string") parts.push(`สถานะ ${body.status}`);
  const channelKnown = typeof body.channel === "string" && (body.channel === "PUSH" || !!getChannel(body.channel.toUpperCase()));
  if (typeof body.channel === "string") parts.push(`ช่องทาง ${channelKnown ? body.channel : "ที่ระบบไม่รู้จัก"}`);
  if (typeof body.granted === "boolean") parts.push(body.granted ? "ยินยอมรับข่าวสาร" : "ไม่ยินยอมรับข่าวสาร");
  if (op.id === "consents.set") parts.push(CONSENT_FROM);
  if (Array.isArray(body.add) && body.add.length > 0) parts.push(`เพิ่มแท็ก ${body.add.map((t) => maskContactText(String(t))).join(", ")}`);
  if (Array.isArray(body.remove) && body.remove.length > 0) parts.push(`เอาแท็กออก ${body.remove.map((t) => maskContactText(String(t))).join(", ")}`);
  // M2.10 — ชุดสอง: การ์ดยืนยันต้องบอก "เท่าไหร่" ให้ชัด (แต้ม/เงิน/จำนวนตรา) ก่อนคนกดยืนยัน
  if (typeof body.points === "number") parts.push(`${body.points.toLocaleString("th-TH")} แต้ม`);
  if (typeof body.delta === "number") parts.push(`${body.delta > 0 ? "+" : ""}${body.delta.toLocaleString("th-TH")} แต้ม`);
  if (typeof body.satang === "number") parts.push(`${(body.satang / 100).toLocaleString("th-TH")} บาท`);
  if (typeof body.count === "number") parts.push(`${body.count} ตรา`);
  if (Array.isArray(body.customerIds)) parts.push(`สมาชิก ${body.customerIds.length} คน`);
  // M3.10 — ชุดสาม: แคมเปญ/รีวิว/แจ้งเตือน ต้องบอกช่องทางและข้อความที่จะออกไปให้เห็นก่อนกดยืนยัน
  if (Array.isArray(body.channels) && body.channels.length > 0) parts.push(`ช่องทาง ${body.channels.join(", ")}`);
  const stepDetails = (p: Record<string, unknown>) => Object.entries(sayDeep(p) as Record<string, unknown>).flatMap(([k, v]) => names.lines({ [k]: v }).map((d) => `${JOURNEY_PARAM_TH[k] ?? d.label} ${d.value}`)).join(", ");
  const messages = await customerMessages(prepared, tenantId, systemId, steps, stepDetails);
  if (JOURNEY_OPS.has(op.id) ? messages.some(([ch]) => ch) : messages.length > 0) {
    const where = [...new Set(messages.map(([ch]) => ch).filter(Boolean))].join(", ");
    parts.push(`ข้อความถึงลูกค้าอยู่ในรายละเอียด${where ? `: ${where}` : ""}`);
  }
  if (typeof body.description === "string" && body.description.trim()) parts.push(`รายละเอียด: ${body.description.trim()}`);
  // M3.10 — การ์ดยืนยันของ "ออก voucher" ต้องบอกต้นทุนสูงสุด (กล่องข้อเสนอภาพ 27 ซ้าย: การกระทำ + ต้นทุนรวม)
  //   คิดได้เฉพาะ voucher ลดเป็นจำนวนเงิน (FIXED) = มูลค่าต่อใบ × จำนวนคน · แบบเปอร์เซ็นต์ขึ้นกับบิล จึงไม่เดาตัวเลข
  if (op.id === "vouchers.issue" && Array.isArray(body.customerIds)) {
    const count = body.customerIds.length;
    const adhoc = isRecord(body.adhoc) ? body.adhoc : null;
    const tpl =
      typeof body.templateId === "string" && body.templateId
        ? await tenantDb({ tenantId, systemId }).voucherTemplate.findFirst({ where: { id: body.templateId }, select: { kind: true, value: true } })
        : null;
    const kind = tpl?.kind ?? (typeof adhoc?.kind === "string" ? adhoc.kind : null);
    const value = tpl?.value ?? (typeof adhoc?.value === "number" ? adhoc.value : null);
    if (kind === "FIXED" && typeof value === "number" && count > 0) {
      parts.push(`ต้นทุนสูงสุด ฿${((value * count) / 100).toLocaleString("th-TH")}`);
    }
  }
  // TAXOPT2 งาน 4 ▸ ชนิดบัตร (จุดเกิด VAT) ก่อน → หลัง + ผลที่ตามมา · การเลือกการคิด VAT ของบัตรขายก่อนจด VAT ◂
  // TAXOPT2 REVIEW-FIX S6 ▸ การ์ดบอก ก่อน → หลัง ของ **ทุกช่องที่ส่งมา** (เดิมบอกเฉพาะชนิดบัตร — ปิดลงบัญชี/ปิดใช้บัตรผ่านได้โดยคนกดยืนยันมองไม่เห็น) + คำเตือนเมื่อปิด ◂
  if (op.id === "giftcards.settings.set") {
    const gc = await import("@/lib/modules/giftcard");
    const cur = await gc.getSettings({ tenantId, systemId });
    const same = (a: unknown, b: unknown) => (JSON.stringify(a) === JSON.stringify(b) ? " (เท่าเดิม)" : "");
    const onOff = (v: boolean) => (v ? "เปิด" : "ปิด");
    const can = (v: boolean) => (v ? "ได้" : "ไม่ได้");
    const bahts = (v: unknown) => (Array.isArray(v) && v.length ? v.map((x) => `฿${(Number(x) / 100).toLocaleString("th-TH")}`).join(", ") : "ไม่มี");
    if (typeof body.enabled === "boolean") parts.push(`เปิดใช้บัตรกำนัล: ${onOff(cur.enabled)} → ${onOff(body.enabled)}${same(cur.enabled, body.enabled)}`);
    if (typeof body.accountingLink === "boolean") parts.push(`ลงบัญชีการขายบัตร: ${onOff(cur.accountingLink)} → ${onOff(body.accountingLink)}${same(cur.accountingLink, body.accountingLink)}`);
    if (body.expiryMonths !== undefined) parts.push(`อายุบัตร: ${cur.expiryMonths} เดือน → ${Number(body.expiryMonths)} เดือน${same(cur.expiryMonths, Number(body.expiryMonths))}`);
    if (body.denominations !== undefined) parts.push(`มูลค่าบัตรสำเร็จรูป: ${bahts(cur.denominations)} → ${bahts(body.denominations)}${same(cur.denominations, Array.isArray(body.denominations) ? body.denominations.map(Number) : body.denominations)}`);
    if (typeof body.transferable === "boolean") parts.push(`โอนบัตรให้คนอื่น: ${can(cur.transferable)} → ${can(body.transferable)}${same(cur.transferable, body.transferable)}`);
    if (typeof body.reloadable === "boolean") parts.push(`เติมเงินบัตร: ${can(cur.reloadable)} → ${can(body.reloadable)}${same(cur.reloadable, body.reloadable)}`);
    if (body.vatTiming === "MONEY_VALUE" || body.vatTiming === "SPECIFIED_SERVICE") {
      const label = (v: string) => (v === "SPECIFIED_SERVICE" ? "บัตรแลกบริการที่ระบุ (VAT ตอนขาย)" : "บัตรมูลค่าเงิน (VAT ตอนใช้)");
      parts.push(`ชนิดบัตร ${label(cur.vatTiming)} → ${label(body.vatTiming)}${cur.vatTiming === body.vatTiming ? " (เท่าเดิม)" : ""}`);
      parts.push("มีผลกับบัตรที่ขายหลังจากนี้ · บัตรที่ขายแล้วคงชนิดเดิม");
      const linkAfter = typeof body.accountingLink === "boolean" ? body.accountingLink : cur.accountingLink;
      if (body.vatTiming === "SPECIFIED_SERVICE" && !linkAfter) parts.push(`จะไม่สำเร็จ: ${gc.SPECIFIED_SERVICE_NEEDS_LINK_MSG}`);
    }
    if (body.accountingLink === false && cur.accountingLink) parts.push("คำเตือน: ปิดลงบัญชี — บัตรที่ขายหลังจากนี้จะไม่เข้าสมุดบัญชีเลย (ไม่มีหนี้สินเงินรับล่วงหน้า · ตอนใช้/หมดอายุก็ไม่ลง) เปิดกลับภายหลังก็ไม่ลงย้อนหลังให้ · การใช้/หมดอายุของบัตรที่ขายไปแล้วจะหยุดลงบัญชีระหว่างที่ปิด");
    if (body.enabled === false && cur.enabled) parts.push("คำเตือน: ปิดใช้บัตรกำนัล — ร้านจะขายบัตรใบใหม่ไม่ได้ และจอชำระเงินจะไม่รับบัตรกำนัลจนกว่าจะเปิดอีกครั้ง");
  }
  if (op.id === "giftcards.preRegVat") {
    // TAXOPT2 REVIEW-FIX ▸ N4/S3: "ทุกใบ" = บอกจำนวน ณ ตอนเสนอ + ชัดว่ามีผลกับทุกใบที่ยังไม่เลือก ณ ตอนกดยืนยัน · S2(b): บัตรหนึ่งใบ = วันที่ขาย + สมุดที่ขาย + สถานะ VAT ปัจจุบัน ◂
    const gc = await import("@/lib/modules/giftcard");
    if (typeof body.number === "string") {
      parts.push(`บัตร ${gc.maskNumber(body.number)}`);
      const info = await gc.preRegCardSaleInfo({ tenantId, systemId }, body.number).catch(() => null);
      if (info) {
        parts.push(`ขายเมื่อ ${new Date(info.soldAt).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" })} · สมุดที่ขาย: ${info.sellingBookName ?? "ไม่พบสมุดของจุดขายที่ขายบัตร"} (${info.sellingBookVatRegistered === null ? "ไม่ทราบสถานะ VAT" : info.sellingBookVatRegistered ? "ตอนนี้จด VAT แล้ว" : "ตอนนี้ยังไม่จด VAT"}) · ${info.sellingBookVatSince ? `ค่าตั้งของสมุดถูกเปลี่ยนเป็นจด VAT ในระบบเมื่อ ${new Date(info.sellingBookVatSince).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" })} (วันที่ตั้งค่า ไม่ใช่วันจดทะเบียนจริง)` : "ระบบไม่มีประวัติวันที่จด VAT"} — ตรวจว่าขายก่อนวันจด VAT จริง`);
        if (body.decision === "NO_VAT" && !info.noVatAllowed) parts.push(`จะไม่สำเร็จ: ${gc.PRE_REG_NO_EVIDENCE_MSG}`);
      }
    } else {
      const n = await gc.preRegUndecidedCount({ tenantId, systemId }).catch(() => null);
      parts.push(`ทุกใบที่ยังไม่ได้เลือกทั้งระบบ${n === null ? "" : ` (ตอนนี้ ${n.toLocaleString("th-TH")} ใบ)`} — มีผลกับทุกใบที่ยังไม่ได้เลือก ณ เวลาที่กดยืนยัน (จำนวนอาจต่างจากตอนนี้)`);
      if (body.decision === "NO_VAT") parts.push("ใบที่ไม่มีหลักฐานว่าขายตอนสมุดยังไม่จด VAT จะถูกข้าม");
    }
    parts.push(body.decision === "NO_VAT" ? "ไม่คิด VAT ตอนใช้ (ส่วนที่จ่ายด้วยบัตรไม่อยู่ในใบกำกับภาษี/ภ.พ.30)" : "คิด VAT ตอนใช้ (แบบบัตรมูลค่าเงิน)");
    parts.push("ยังไม่มีคำวินิจฉัยของกรมสรรพากรยืนยัน — ควรถามนักบัญชีก่อน");
  }
  // REVIEW-FIX S2 ▸ การ์ดต้องบอก "ค่าที่ตัดสินใจ" ให้ชัด (เปิด/ปิด · ขอบเขต · ค่าที่ตั้ง · ข้อความ) ภาษาคนทั่วไป ◂
  // INTEGRATION (TAXOPT2 × AI-COVERAGE) ▸ บรรทัด "เปิดใช้งาน (เริ่มส่งข้อความ…)" เป็นของ op ที่ส่งข้อความถึงสมาชิก — การตั้งค่าบัตรกำนัลมีบรรทัด ก่อน → หลัง + คำเตือนของตัวเองข้างบน (TAXOPT2 REVIEW-FIX S6) ◂
  if (typeof body.enabled === "boolean" && op.id !== "giftcards.settings.set") parts.push(body.enabled ? "เปิดใช้งาน (เริ่มส่งข้อความถึงสมาชิก)" : "ปิดไว้ (ยังไม่ส่งอะไรถึงสมาชิก)");
  if (typeof body.scheduledAt === "string") parts.push(`ตั้งเวลาส่ง ${body.scheduledAt}`);
  if (op.id === "tiers.reviewNow" && !Array.isArray(body.customerIds)) parts.push("ทบทวนระดับสมาชิกทั้งร้าน (ทุกคน)");
  if (op.id === "points.settings.set") {
    const yesNo = (v: unknown) => (v ? "เปิด" : "ปิด");
    const bahtOf = (v: number) => `฿${(v / 100).toLocaleString("th-TH")}`;
    const L: [string, (v: unknown) => string][] = [
      ["satangPerPoint", (v) => `ยอดซื้อ ${bahtOf(Number(v))} ต่อ 1 แต้ม`],
      ["active", (v) => `ระบบแต้ม${yesNo(v)}`],
      ["expiryMode", (v) => `แต้มหมดอายุแบบ ${v === "MONTHS" ? "ตามจำนวนเดือน" : v === "END_OF_YEAR" ? "สิ้นปี" : "ไม่หมดอายุ"}`],
      ["expiryMonths", (v) => `หมดอายุใน ${v} เดือน`],
      ["remindDays", (v) => `เตือนก่อนหมดอายุ ${Array.isArray(v) ? v.join(", ") : v} วัน`],
      ["burnRateSatang", (v) => `ใช้แต้มได้แต้มละ ${bahtOf(Number(v))}`],
      ["burnMinPoints", (v) => `ใช้ขั้นต่ำ ${v} แต้ม`],
      ["burnMaxPct", (v) => `ใช้แต้มลดได้ไม่เกิน ${v}% ของบิล`],
      ["transferEnabled", (v) => `โอนแต้ม${yesNo(v)}`],
      ["transferMonthlyCap", (v) => `เพดานโอนต่อเดือน ${v ?? "ไม่จำกัด"}`],
      ["adjustApprovalOver", (v) => `ปรับแต้มเกิน ${v ?? "ไม่ตั้ง"} ต้องมีผู้อนุมัติ`],
      ["earnBase", (v) => `คิดแต้มจากยอด${v === "NET" ? "สุทธิ" : "ก่อนหักส่วนลด"}`],
      ["excludeGiftCard", (v) => `ไม่นับบัตรกำนัลเป็นยอดสะสมแต้ม: ${yesNo(v)}`],
      ["excludeVoucher", (v) => `ไม่นับ voucher เป็นยอดสะสมแต้ม: ${yesNo(v)}`],
      ["dailyCap", (v) => `เพดานแต้มต่อวัน ${v ?? "ไม่จำกัด"}`],
    ];
    for (const [k, f] of L) if (k in body) parts.push(f(body[k]));
  }
  if (isRecord(body.channels)) {
    for (const [ch, cfg] of Object.entries(body.channels)) if (isRecord(cfg) && typeof cfg.enabled === "boolean") parts.push(`${CHANNEL_TH[ch] ?? ch} ${cfg.enabled ? "เปิด" : "ปิด"}`);
  }
  if (typeof body.reason === "string") parts.push(`เหตุผล: ${maskContactText(body.reason)}`);
  const line = (xs: string[]) => { const t = maskGiftNumbers(xs.map(cardBody).join(" · ")); return op.id.startsWith("members.") ? maskContactText(t) : t; };
  const head = line(parts);
  const publicHead = line(parts.flatMap((p, i) => (looked.has(i) ? (looked.get(i) ?? []) : [p])));
  if (FULL_CARD_OPS.has(op.id)) return { text: head, publicHead };
  // H2-R2 (M4) ▸ ค่าใหม่ทุกช่องที่จะเปลี่ยน (เบอร์ · อีเมล · ผู้ดูแล · สาขา · ฟิลด์ที่ร้านสร้าง) — ค่าติดต่ออยู่เฉพาะบรรทัดรายละเอียด:
  //   โมเดล/บันทึกได้แค่บรรทัดแรก · คนที่ยืนยันงานนี้ไม่ได้เห็นแบบปิดเบอร์/อีเมล (ai/pii-view.ts) ◂
  const skip = new Set([...HEAD_KEYS, ...shownIds]);
  if (keyKnown) skip.add("key");
  if (op.id === "consents.set") skip.add("source");
  for (const k of ["shareText", "replyTemplate"]) if (typeof body[k] === "string") skip.add(k); // บรรทัดข้อความเต็มของตัวเอง
  if (JOURNEY_OPS.has(op.id)) skip.add("actions"); // แสดงทีละขั้นแล้ว
  if (body.channel !== undefined && !channelKnown) skip.delete("channel");
  if (Array.isArray(body.customerIds)) skip.add("customerIds"); // หัวบอกจำนวนแล้ว
  const coded = typeof body.couponCode === "string" && body.couponCode.trim() ? [`โค้ดคูปอง: ${cardBody(await couponCodeText(tenantId, systemId, body.couponCode.trim()))}`] : [];
  if (coded.length > 0) skip.add("couponCode");
  if (refCode) {
    skip.add("referralCode");
    const by = nameAt("referrerCustomerId", referrer.referrerCustomerId);
    coded.push(`รหัสผู้แนะนำ: ${cardBody(refCode)} (${by ? `ผู้แนะนำ: ${by}` : "ไม่พบสมาชิกที่ใช้รหัสนี้ หรือคุณไม่มีสิทธิ์ดู"})`);
  }
  // ที่มาของความยินยอมที่ผู้เรียกอ้างไม่ถูกบันทึก ⇒ ไม่แสดง
  const shown = Array.isArray(body.consents) ? { ...body, consents: body.consents.map((c) => (isRecord(c) ? Object.fromEntries(Object.entries(c).filter(([k]) => k !== "source")) : c)) } : body;
  const lines = [...names.lines({ ...own, ...shown }, skip).map((d) => `${d.label}: ${d.value}`), ...coded, ...(audience ? [`กลุ่มเป้าหมาย: ${audience.text}`] : []), ...(goes?.lines ?? []), ...status.map(sendStatusLine), ...[...messages, ...descriptionLinks(body), ...linkedNames(op, isRecord(input) ? input : {})].map(([, label, text]) => `${label}: ${text}`)].map(maskGiftNumbers);
  return { text: [head, ...lines].join("\n"), publicHead, ...(audience?.seen ? { audienceSeen: audience.seen } : {}), ...(goes ? { campaignSeen: goes.seen } : {}) };
}

/** H2-R3 (ก4) ▸ คำสรุปของข้อเสนอที่ถูกแก้ก่อนอนุมัติ — ตัวเดียวกับตอนเสนอ · null = ไม่รู้จักคำสั่ง ◂ */
export async function summarizeMemberPayload(tenantId: string, viewers: readonly AssistantViewer[], payload: { opId: string; input: unknown; params: Record<string, string>; systemId: string }): Promise<string | null> {
  const op = memberToolOps().find((o) => o.id === payload.opId);
  return op ? (await summarize({ op, input: payload.input, params: payload.params }, tenantId, payload.systemId, viewers)).text : null;
}

/**
 * ค่าที่ "อ่านออกโดยไม่ต้องแกะซอง" ของข้อเสนอ — path param (เป็นชื่ออาร์กิวเมนต์ เช่น `customerId`)
 * บวกฟิลด์ของ input ระดับบนสุด · ตัวที่ใช้ลงมือจริงยังเป็น `input`/`params` เท่านั้น
 */
function flatPayload(prepared: Prepared): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const { arg, param } of pathArgsOf(prepared.op)) {
    const v = prepared.params[param];
    if (v !== undefined) out[arg] = v;
  }
  if (isRecord(prepared.input)) for (const [k, v] of Object.entries(prepared.input)) out[k] = v;
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. ทางเข้าหลัก: ผู้ช่วยเรียก tool
// ─────────────────────────────────────────────────────────────────────────────

export type MemberToolOutcome =
  | { mode: "error"; error: string }
  | { mode: "read"; result: unknown }
  | { mode: "propose"; kind: string; summary: string; publicHead: string; payload: Record<string, unknown> };

const NO_SYSTEM = "ร้านนี้ยังไม่ได้เปิดระบบสมาชิก — เปิดระบบสมาชิกก่อนแล้วค่อยสั่งอีกครั้ง";
const NO_BOUND_SYSTEM = "ระบบสมาชิกที่ระบุใช้กับคีย์นี้ไม่ได้ — ตรวจหัว X-Shark-System หรือระบบที่ผูกกับคีย์";

/**
 * เรียก tool ของสกิลสมาชิก 1 ตัว
 * - read  → รันจริงทันที (actor assistant) แล้วคืนผล
 * - write/danger → **ไม่รัน** คืนข้อมูลสำหรับสร้างข้อเสนอให้เจ้าของกดยืนยัน
 * ไม่โยน error ออกไป (ผู้เรียกเป็น tool ของ LLM) — ทุกทางผิดคืน `{ mode: "error" }` ภาษาไทย
 */
/**
 * "ใครกำลังเรียก tool นี้" (M2.10) — รูปแบบเดียวที่ใช้ได้ทั้งตอนผู้ช่วยเสนอและตอนคนกดยืนยัน
 * 🔴 เดิมทั้งสองทางรับพารามิเตอร์คนละชุด (`tenantId` ลอย ๆ กับ `MembershipCtx` + tenantId + proposalId)
 *    ⇒ ผู้เรียกรายใหม่ต้องจำว่าอันไหนเรียงยังไง · รวมเป็นก้อนเดียวแล้วอ่านออกทันทีว่าใครทำอะไรที่ร้านไหน
 *    (รูปเดิมยังเรียกได้อยู่ — ดู overload ของ `dispatchMemberKind` ข้างล่าง)
 */
export type MemberToolCtx = {
  tenantId: string;
  systemId?: string | null;
  /** คนที่กดยืนยัน (ผู้ช่วยล้วน = ไม่ต้องส่ง) */
  userId?: string | null;
  membershipId?: string | null;
  role?: MembershipCtx["role"];
  unitAccess?: string[];
  permissions?: Record<string, unknown>;
  /** id ข้อเสนอ — ใช้เป็นคีย์กันซ้ำตอนลงมือ (ไม่ส่ง = คิดจากเนื้อข้อเสนอเอง) */
  proposalId?: string | null;
};

function isToolCtx(v: unknown): v is MemberToolCtx {
  return isRecord(v) && typeof v.tenantId === "string" && v.tenantId.length > 0;
}

function membershipOf(ctx: MemberToolCtx): MembershipCtx {
  return {
    role: ctx.role ?? "STAFF",
    unitAccess: ctx.unitAccess ?? [],
    permissions: ctx.permissions ?? {},
  };
}

export async function runMemberTool(
  target: MemberToolCtx | string,
  name: string,
  rawArgs: unknown,
  opts: { systemId?: string } = {},
): Promise<MemberToolOutcome> {
  const tenantId = typeof target === "string" ? target : target.tenantId;
  const boundSystemId = (typeof target === "string" ? opts.systemId : (target.systemId ?? opts.systemId)) || undefined;
  const op = memberToolOps().find((o) => o.tool?.name === name);
  if (!op) return { mode: "error", error: `ไม่รู้จักเครื่องมือ "${name}"` };

  const systemName = isRecord(rawArgs) && typeof rawArgs.systemName === "string" ? rawArgs.systemName : undefined;
  const system = await findMemberSystem(tenantId, { systemName, systemId: boundSystemId });
  if (!system) return { mode: "error", error: boundSystemId ? NO_BOUND_SYSTEM : NO_SYSTEM };

  const prep = prepareCall(op, rawArgs);
  if (!prep.ok) return { mode: "error", error: prep.error };
  const prepared = prep.prepared;

  if (needsProposal("member", prepared.op)) {
    // 🔴 ผู้ช่วยไม่เคยเขียนเอง — สร้างข้อเสนอให้คนกดยืนยัน (สิทธิ์ตรวจตอนกด ไม่ใช่ตอนนี้)
    if (carriesMasked(prepared.input, prepared.params)) return { mode: "error", error: MASKED_INPUT_TH }; // รอบ 17ง: คนกดยืนยันไม่ใช่ AI ⇒ ต้องหยุดตั้งแต่ก่อนออกข้อเสนอ
    if (!(await seesTargets(target, prepared, tenantId, system.id))) return { mode: "error", error: "ไม่พบสมาชิกนี้" };
    const badCoupon = prepared.op.id === "campaigns.create" || prepared.op.id === "campaigns.update" ? await unknownCouponCode(tenantId, system.id, prepared.input) : null;
    if (badCoupon) return { mode: "error", error: badCoupon };
    if (prepared.op.id.startsWith("campaigns.")) {
      if (isRecord(prepared.input) && twoAudiences(prepared.input)) return { mode: "error", error: ONE_AUDIENCE_TH };
      // ของระบบสมาชิกอื่น/ไม่มีจริง = ปฏิเสธก่อนสรุป · อ่านฐานไม่ได้ = ออกการ์ดที่บอกว่าไม่ทราบสถานะ
      if (prepared.op.id !== "campaigns.create" && (await storedCampaign(tenantId, system.id, prepared.params.id).catch(() => undefined)) === null) return { mode: "error", error: "ไม่พบแคมเปญนี้ — อาจถูกลบไปแล้ว" };
    }
    const viewer = await viewerOf(target, tenantId);
    const { text: summary, publicHead, audienceSeen, campaignSeen } = await summarize(prepared, tenantId, system.id, viewer ? [viewer] : []);
    return {
      mode: "propose",
      kind: memberKindOf(prepared.op.id),
      summary,
      publicHead,
      payload: {
        ...flatPayload(prepared),
        opId: prepared.op.id,
        input: prepared.input,
        params: prepared.params,
        systemId: system.id,
        ...(audienceSeen ? { audienceSeen } : {}),
        ...(campaignSeen ? { campaignSeen } : {}),
      },
    };
  }

  // 🔴 AUDIT H3: สิทธิ์/ขอบเขตสาขาของผู้ช่วย = ของคนที่กำลังถาม (ไม่ใช่ชุดคงที่ทั้งร้าน)
  const actor = assistantActor(tenantId, system.id, await viewerOf(target, tenantId));
  if (!actor.can(prepared.op.action)) return { mode: "error", error: "ผู้ช่วยไม่มีสิทธิ์อ่านข้อมูลส่วนนี้ — บัญชีที่ถามยังไม่ได้รับสิทธิ์นี้จากเจ้าของร้าน" };
  try {
    const env = await runOpAsActor(prepared.op, actor, {
      input: prepared.input,
      params: prepared.params,
      requestId: `ai-${Date.now().toString(36)}`,
    });
    const body = trimResult(env.data);
    const result = isRecord(body) || Array.isArray(body) ? body : { ผล: body };
    if (env.extra) {
      const extra: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(env.extra)) extra[k] = trimResult(v);
      return { mode: "read", result: { data: result, ...extra } };
    }
    return { mode: "read", result };
  } catch (e) {
    return { mode: "error", error: mapError(e).message_th };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 7. ลงมือจริงหลังเจ้าของกดยืนยัน (เรียกจาก ai/proposals.ts)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * รัน op ของข้อเสนอ `member.*` ด้วยสิทธิ์ของ "คนกดยืนยัน"
 * - อ่าน payload จากแถวข้อเสนอเท่านั้น และ **ตรวจ schema ซ้ำ** (payload เก่าอาจมาจากสัญญาคนละรุ่น)
 * - audit เขียนใน `runOpAsActor`: actorType USER + after { proposalId, opId }
 * - โยน Error ภาษาไทยเมื่อทำไม่สำเร็จ (proposals.ts แปลงเป็น FAILED + note)
 */
export async function dispatchMemberKind(ctx: MemberToolCtx, kind: string, rawPayload: unknown): Promise<string>;
export async function dispatchMemberKind(
  m: MembershipCtx,
  tenantId: string,
  proposalId: string,
  kind: string,
  rawPayload: unknown,
  userId?: string | null,
): Promise<string>;
export async function dispatchMemberKind(...args: unknown[]): Promise<string> {
  // รูปใหม่ (M2.10): (ctx, kind, payload) · รูปเดิม (M1.11): (membership, tenantId, proposalId, kind, payload, userId?)
  const compact = isToolCtx(args[0]);
  const ctx: MemberToolCtx = compact
    ? (args[0] as MemberToolCtx)
    : {
        tenantId: String(args[1] ?? ""),
        ...(args[0] as MembershipCtx),
        proposalId: String(args[2] ?? ""),
        userId: (args[5] as string | null | undefined) ?? null,
      };
  const kind = String((compact ? args[1] : args[3]) ?? "");
  const rawPayload = compact ? args[2] : args[4];
  const tenantId = ctx.tenantId;
  const m = membershipOf(ctx);
  const userId = ctx.userId ?? null;
  const payload = isRecord(rawPayload) ? rawPayload : {};
  // คีย์กันซ้ำของการลงมือ: มี proposalId ใช้ตัวนั้น · ไม่มี = คิดจาก "คำสั่ง + เนื้อข้อเสนอ" ให้คงที่
  // 🔴 ห้ามปล่อยว่าง: ยืนยันซ้ำ (กดสองครั้ง/คิวยิงซ้ำ) ต้องไม่บวกแต้มหรือออกใบซ้ำ
  const proposalId =
    ctx.proposalId && ctx.proposalId.length > 0
      ? ctx.proposalId
      : `kind-${createHash("sha256").update(`${kind}\n${JSON.stringify(payload)}`).digest("hex").slice(0, 24)}`;
  const opId = typeof payload.opId === "string" ? payload.opId : kind.slice(KIND_PREFIX.length);
  const op = memberToolOps().find((o) => o.id === opId);
  if (!op || !needsProposal("member", op)) throw new Error("ไม่รู้จักคำสั่งของระบบสมาชิกในข้อเสนอนี้");
  if (memberKindOf(op.id) !== kind) throw new Error(OP_KIND_MISMATCH_TH); // H2-R2 (M5) ◂

  const boundSystemId = typeof payload.systemId === "string" ? payload.systemId : (ctx.systemId ?? undefined);
  const system = await findMemberSystem(tenantId, { systemId: boundSystemId });
  if (!system) throw new Error(boundSystemId ? NO_BOUND_SYSTEM : NO_SYSTEM);

  // REVIEW-FIX M1/M2: ข้อเสนอเก่า/ปลอมที่พก ฟิลด์ต้องห้ามของทางเครื่องมือ (ตั้งเวลาส่ง · เปิด journey) มาด้วย = ไม่ลงมือ
  const rawInput = isRecord(payload.input) ? { ...payload.input } : payload.input;
  if (isRecord(rawInput)) {
    for (const k of op.tool?.omit ?? []) {
      if (rawInput[k] !== undefined) throw new Error(`ข้อเสนอนี้พก "${k}" มาด้วย ซึ่งผู้ช่วยตั้งไม่ได้ — ทำบนหน้าจอเอง`);
    }
    for (const [k, v] of Object.entries(op.tool?.force ?? {})) rawInput[k] = v;
  }
  // แคมเปญที่คนอ่านบนการ์ด: ถูกแก้หลังจากนั้น (ผู้รับ · voucher · ข้อความ · เวลา) ⇒ คนกดยืนยันจะรับผิดชอบของที่ไม่ได้เห็น · ส่งต่อให้บริการตรวจซ้ำตอนเขียน
  const seenCampaign = op.id === "campaigns.update" && isRecord(payload.campaignSeen) && typeof payload.campaignSeen.updatedAt === "string" ? (payload.campaignSeen as CampaignSeen) : null;
  if (seenCampaign && isRecord(rawInput)) {
    const id = isRecord(payload.params) && typeof payload.params.id === "string" ? payload.params.id : undefined;
    if (!(await campaignUnchanged({ tenantId, systemId: system.id }, id, seenCampaign, rawInput))) throw new Error("แคมเปญหรือแบบ voucher ที่แนบถูกแก้หลังจากเสนอ ให้เสนอใหม่ — สิ่งที่จะส่งไม่ตรงกับที่แสดงบนการ์ดแล้ว");
    rawInput.expectedUpdatedAt = seenCampaign.updatedAt;
    // แบบ voucher ถูกแก้หลังด่านข้างบน = บริการปฏิเสธ (เทียบกับแบบที่มันอ่านไปใช้จริง) · คนแก้ใบเสนอให้แนบแบบอื่น = ไม่มีตัวเทียบ
    const picked = rawInput.attachVoucherTemplateId;
    if (picked === undefined || ((typeof picked === "string" && picked.trim()) || null) === (seenCampaign.templateId ?? null)) rawInput.expectedVoucherMark = seenCampaign.voucher ?? null;
  }
  const parsed = validateOpInput(op, rawInput);
  if (!parsed.ok) throw new Error(detailsMessageTh(parsed.details));
  const params: Record<string, string> = {};
  for (const [k, v] of Object.entries(isRecord(payload.params) ? payload.params : {})) {
    if (typeof v === "string") params[k] = v;
  }

  const actor = userActor(tenantId, system.id, m, userId);
  const body = isRecord(parsed.input) ? parsed.input : {};
  const reason = typeof body.reason === "string" ? body.reason : undefined;
  // กลุ่มที่บันทึกไว้ถูกแก้ระหว่างออกการ์ดกับกดยืนยัน ⇒ ที่จะแช่แข็งลงแคมเปญไม่ใช่เงื่อนไขที่คนอ่าน (ใบที่เสนอก่อนมีลายนิ้วมือ/ใบที่คนแก้ให้ชี้กลุ่มอื่น = ไม่มีตัวเทียบ)
  const seen = isRecord(payload.audienceSeen) ? payload.audienceSeen : {};
  if (typeof seen.hash === "string" && typeof seen.segmentId === "string" && seen.segmentId === body.segmentId && !(await segmentUnchanged({ tenantId, systemId: system.id }, { segmentId: seen.segmentId, hash: seen.hash }))) throw new Error("กลุ่มถูกแก้หลังจากเสนอ ให้เสนอใหม่ — เงื่อนไขของกลุ่มเป้าหมายไม่ตรงกับที่แสดงบนการ์ดแล้ว");
  try {
    const env = await runOpAsActor(op, actor, {
      input: parsed.input,
      params,
      requestId: `ai-proposal-${proposalId}`,
      idempotencyKey: `ai-${proposalId}`,
      reason,
      audit: { proposalId, actor: "ai-assistant" },
    });
    return noteOf(op, op.kind === "read" ? null : env.data);
  } catch (e) {
    throw new Error(mapError(e).message_th);
  }
}

/** ข้อความผลลัพธ์ภาษาไทยที่แสดงใต้การ์ดยืนยัน */
export function noteOf(op: ApiOp, data: unknown): string {
  const d = isRecord(data) ? data : {};
  const bits: string[] = [];
  if (typeof d.memberCode === "string" && d.memberCode) bits.push(`รหัสสมาชิก ${d.memberCode}`);
  if (typeof d.name === "string" && d.name) bits.push(String(d.name));
  if (typeof d.status === "string" && d.status) bits.push(`สถานะ ${d.status}`);
  if (Array.isArray(d.tags) && d.tags.length > 0) bits.push(`แท็ก ${d.tags.join(", ")}`);
  if (d.applied === true) bits.push("มีผลแล้ว");
  if (d.pending === true) bits.push("ส่งเข้าสายอนุมัติแล้ว รอผู้มีอำนาจอนุมัติ");
  if (typeof d.note_th === "string" && d.note_th) bits.push(cardText(d.note_th)); // เช่น แคมเปญที่บันทึกแล้วแต่จะไม่ถูกส่ง
  return bits.length > 0 ? `${op.label}เรียบร้อยแล้ว — ${maskResultNote(bits.join(" · "), data)}` : `${op.label}เรียบร้อยแล้ว`;
}
