// inbox.ts — กล่องรวมรออนุมัติทุกกิจการ (S1.11 · แบบ A6 · R-K1 · R-K4 · R-S1.6a · สัญญา docs/modules/31-secretary.md §5.12)
//
// ผู้ใช้ 1 คน → ทุกร้านที่มี Membership ที่รับคำเชิญแล้ว (หรือร้านเดียว) → ข้อเสนอ/แผน PENDING ที่ยังไม่หมดอายุ **ที่ผู้ใช้มองเห็น**
//   มองเห็น = ด่านเดียวกับประตูยืนยัน: `canConfirmerSeeConversation` (ห้องตัวเอง · ห้องเลขาที่เป็นสมาชิก · OWNER ทุกห้องเลขา/ห้องที่ไม่ได้สร้างโดยคนในร้าน)
//   + `withinSight(visibleSinceForUser…)` (สมาชิก seeHistory=false ไม่เห็นรายการก่อน addedAt — R-S1.6a)
// canApprove = ห้องเลขา ? `approvalGate` ผ่าน (OWNER/MANAGER + สิทธิ์ของโมดูล) : `actorCanConfirmKind` — และระดับเลขาของร้านยอม (`kindAllowedByAccess`)
//   ⇒ ปุ่มอนุมัติในกล่องตรงกับผลของ executeProposal/executePlan · การอนุมัติจริงยังผ่านประตูเดิมของร้านนั้น (ตรวจซ้ำทั้งหมด)
// DTO: ไม่มี payload · summary ของแถวผ่านตัวปิดเบอร์/อีเมลของ CRM (`crmApi.maskPiiDeep` — facade · ด่าน fitness ห้าม import ลึก)
// ร้านที่ query ล้ม ⇒ ข้าม + logOps WARN (กล่องของร้านอื่นยังแสดง)

import { prisma, tenantDb } from "@/lib/core/db";
import { logOps } from "@/lib/core/ops";
import type { MembershipCtx } from "@/lib/core/rbac";
import { aiMemberActor } from "../actor";
import { canSeeConversationId, conversationCreatorOf, likePrefix, sightOfConfirmer } from "../conversation-owner";
import { canConfirmerSeeConversation, canSeeConversationById } from "../conversations";
import { cardText } from "@/lib/core/card-text"; // H2-R2 ◂
import type { DetailLine } from "../payload-detail";
import { toPlanSteps } from "../pending-view";
import { summaryNeedsFullView } from "../full-view";
import { maskPiiLines } from "../pii-view"; // H2-R2 (M4) ▸ ย้ายออกไปใช้ร่วม ◂
import { keyRoomOrigins, type ProposalOrigin } from "../key-room-pending";
import { confirmKindField, DESTRUCTIVE_KINDS, kindAccessOf, planConfirmKindField } from "../kind-tables";
import type { ConfirmKind } from "../confirm-text";
import { actorCanConfirmKind } from "../tool-access";
import { getAccess, kindAllowedByAccess } from "./access";
import { approvalGate, planApprovalGate } from "./approval-gate";
import { visibleSinceForUser, withinSight } from "./members";
import { hrOpCanConfirm, isHrOpKind } from "@/lib/modules/hr/api/tools"; // HRAPI-FINAL-FIX (N5) ◂
import { deadOriginRooms, grantRoomOrigins, isExternalRoom, lekhaOriginOf, liveOriginOf, type ExternalOrigin } from "../grant-room-origins"; // Leka MCP phase 2 ▸ ที่มาของข้อเสนอจากแอปที่เชื่อม OAuth (B5 · รูปเดียวกับสาขามือถือ) ◂

export type InboxItem = {
  tenantId: string;
  tenantName: string;
  type: "proposal" | "plan";
  id: string;
  roomId: string | null;
  conversationId: string;
  summary: string;
  kind?: string;
  risk?: string;
  /** ประเภทของการยืนยันสองชั้น (ใบ/แผนชั้นเดียว = ไม่มี) */
  confirmKind?: ConfirmKind;
  /** แผนที่มีขั้นส่งถึงลูกค้าปนกับงานประเภทอื่น */
  alsoSends?: true;
  createdAt: Date;
  expiresAt: Date | null;
  canApprove: boolean;
  why?: string;
  /** S1.14 R-S1.14e ▸ แผน: kind ของทุกขั้น (ไม่มี payload) ◂ */
  kinds?: string[];
  /** Lekaa FAB ▸ ผู้ใช้อ่านห้องนี้ได้ไหม (ผู้สั่ง/สมาชิก) — false = ผู้อนุมัติเห็นแค่รายการ (แอปไม่เปิดห้อง) ◂ */
  canOpenRoom: boolean;
  /** MCP มือถือ (20 ธ.ค.) ▸ summary ถูกตัดที่ INBOX_SUMMARY_MAX ไหม + ความยาวเต็ม (หลังปิดเบอร์/อีเมล) — แอปรุ่นใหม่เปิดหน้าอ่านเต็มก่อนอนุมัติ ◂ */
  summaryTruncated: boolean;
  summaryLength: number;
  /**
   * แอปต้องเปิดใบเต็มก่อนอนุมัติไหม = ประตู approve ขอ `seenFull: true` (กติกาเดียวกัน · `needsFullView` ในไฟล์นี้) — แผน = เสมอ (แถวไม่มีขั้น) ·
   *   ข้อเสนอ = หลายบรรทัด/ยาว (full-view.ts · ทุกที่มา · 22 ธ.ค.) หรือ (จากผู้ช่วยภายนอก และเบอร์/อีเมลบนแถวถูกปิดไว้) ◂
   */
  requiresFullView: boolean;
  /** MCP มือถือ ▸ ที่มาของรายการ (ห้องของคีย์ API = external_key) · ไม่มี = งานจากคนในร้าน/เลขาในแอป ◂ */
  origin?: ProposalOrigin | ExternalOrigin;
};

const TAKE_DEFAULT = 50;
const TAKE_MAX = 100;
const PER_TENANT_SCAN = 200; // แถวล่าสุดต่อร้านต่อชนิดที่นำมาตรวจการมองเห็น
const EXTRA_USERS_MAX = 20; // badge ของ push กลุ่มใหญ่: เติมรายคนเฉพาะ 20 คนแรกเมื่อร้านมีใบค้างเกินเพดานสแกน
const SUMMARY_MAX = 200;
/** ความยาวที่กล่องรวมตัด summary (ตัวอักษร) — ประตูอนุมัติของแอปใช้ตัวเดียวกันตัดสินว่า "ต้องเปิดอ่านเต็มก่อน" */
export const INBOX_SUMMARY_MAX = SUMMARY_MAX;
const SIGHT_BATCH = 8; // ตรวจการมองเห็นทีละ 8 ห้อง (ไม่แย่ง pool)

/** summary ของกล่องรวม: ข้อความที่ส่ง (ตัดที่ INBOX_SUMMARY_MAX) + ถูกตัดไหม + มีเบอร์/อีเมลที่ถูกปิดไหม + ความยาวเต็ม + หลายบรรทัด/ยาวไหม (full-view.ts) */
export function inboxSummaryOf(raw: unknown): { text: string; truncated: boolean; masked: boolean; length: number; long: boolean } {
  const full = maskPiiLines(raw);
  const truncated = full.length > SUMMARY_MAX;
  return { text: full.slice(0, SUMMARY_MAX), truncated, masked: full !== String(raw ?? ""), length: full.length, long: truncated || summaryNeedsFullView(raw) };
}

/**
 * ข้อความถึงผู้ใช้เมื่อยังไม่ได้เปิดอ่านเต็ม (ประตู approve ของแอป) — ใช้ได้ทุกจอ (กล่องรวม · การ์ดในห้อง · แอปรุ่นเก่า):
 *   แอปรุ่นใหม่เปิดหน้าอ่านเต็มให้เองเมื่อได้ `needsFullView` (ผู้ใช้แทบไม่เห็นข้อความนี้) · แอปรุ่นเก่าแสดงข้อความนี้บนการ์ด
 */
export const NEEDS_FULL_VIEW_NOTE =
  "รายการนี้ต้องเปิดอ่านรายละเอียดทั้งหมดก่อนอนุมัติ — อัปเดตแอปเลขาให้เป็นรุ่นล่าสุด แล้วเปิดอ่านและอนุมัติที่กล่องรออนุมัติ";

/**
 * ผู้อนุมัติ (Membership + userId) เห็นรายการของบทสนทนานี้ที่สร้างเมื่อ createdAt ไหม — ด่านเดียวกับกล่องรวม/executeProposal/executePlan
 *   (`canConfirmerSeeConversation` + `withinSight(visibleSinceForUser…)`) · ใช้ก่อนตอบอะไรก็ตามที่บอกว่ารายการมีอยู่ (ไม่เปิดช่องเดารหัส)
 */
async function approverSees(tenantId: string, m: Pick<MembershipCtx, "role">, userId: string, conversationId: string, createdAt: Date): Promise<boolean> {
  if (!(await canConfirmerSeeConversation(tenantId, m, userId, conversationId))) return false;
  return withinSight(await visibleSinceForUser(tenantId, m.role, userId, conversationId), createdAt);
}

/**
 * MCP มือถือ (20 ธ.ค.) ▸ ประตูอนุมัติทุกประตูของแอปต้องได้ `seenFull` สำหรับข้อเสนอนี้ไหม = ผู้กดมองเห็น (ด่านเดียวกับกล่องรวม) และ PENDING และ
 *   (ก) หลายบรรทัด/ยาว (full-view.ts) — ทุกที่มา รวมข้อเสนอในห้องปกติของร้าน (MOBILE-CARDS 22 ธ.ค. · เดิมบังคับเฉพาะผู้ช่วยภายนอก) หรือ
 *   (ข) มาจากผู้ช่วยภายนอก (ห้องของคีย์ API · แอปที่เชื่อม OAuth) และเบอร์/อีเมลบนแถวถูกปิดไว้ ·
 *   ไม่พบ/มองไม่เห็น/ไม่ PENDING = false (ให้ประตูเดิมตอบข้อความของมันเอง เช่น "ไม่พบข้อเสนอนี้" — ไม่บอกว่ารหัสนี้มีอยู่/ยาว) ◂
 */
export async function needsFullView(tenantId: string, m: Pick<MembershipCtx, "role">, userId: string, proposalId: string): Promise<boolean> {
  const row = await tenantDb({ tenantId }).aiProposal.findFirst({ where: { id: proposalId }, select: { kind: true, summary: true, status: true, conversationId: true, createdAt: true, expiresAt: true } });
  if (!row || row.status !== "PENDING") return false;
  if (row.expiresAt && row.expiresAt.getTime() <= Date.now()) return false; // หมดอายุ = executeProposal ตอบ/ปิด EXPIRED เอง (แบบเดียวกับแผน)
  const sum = inboxSummaryOf(row.summary);
  if (!sum.long && !(sum.masked && (hidesDigits(row.kind) || (await isExternalRoom(tenantId, userId, row.conversationId))))) return false;
  return approverSees(tenantId, m, userId, row.conversationId, row.createdAt);
}

/**
 * MCP มือถือ (20 ธ.ค. รอบ 2) ▸ แผนต้อง "เปิดอ่านเต็มก่อน" เสมอ (แถวกล่องรวมแสดงแค่ชื่อแผน ไม่มีขั้น) — true = ผู้กดมองเห็น และแผนยัง PENDING ·
 *   ทุกที่มา รวมแผนในห้องปกติของร้าน (MOBILE-CARDS 22 ธ.ค. · เดิมบังคับเฉพาะผู้ช่วยภายนอก) ·
 *   ไม่พบ/มองไม่เห็น/ไม่ PENDING = false (executePlan ตอบแบบเดิม) ◂
 */
export async function planNeedsFullView(tenantId: string, m: Pick<MembershipCtx, "role">, userId: string, planId: string): Promise<boolean> {
  const row = await tenantDb({ tenantId }).aiPlan.findFirst({ where: { id: planId }, select: { status: true, conversationId: true, createdAt: true, expiresAt: true } });
  if (!row || row.status !== "PENDING") return false;
  if (row.expiresAt && row.expiresAt.getTime() <= Date.now()) return false; // รอบแก้ 21 ธ.ค. (e) ▸ หมดอายุ = ไม่มีอะไรให้อนุมัติ (executePlan ตอบ/ปิด EXPIRED เอง) ◂
  return approverSees(tenantId, m, userId, row.conversationId, row.createdAt);
}

/**
 * H2-R1 (L8) ▸ สถานะจบของใบ/แผน สำหรับคนที่มองเห็นมัน (ด่านเดียวกับกล่องรวม) — ยัง PENDING (และไม่หมดอายุ) / ไม่พบ / มองไม่เห็น = null (ไม่บอกว่ารหัสนี้มีอยู่) ·
 *   PENDING ที่เลยเวลา = "EXPIRED" ◂
 */
export async function endedStatusFor(tenantId: string, m: Pick<MembershipCtx, "role">, userId: string, type: "proposal" | "plan", id: string): Promise<string | null> {
  const db = tenantDb({ tenantId });
  const q = { where: { id }, select: { status: true, conversationId: true, createdAt: true, expiresAt: true } } as const;
  const row = type === "plan" ? await db.aiPlan.findFirst(q) : await db.aiProposal.findFirst(q);
  if (!row) return null;
  const status = liveStatus(row.status, row.expiresAt, new Date());
  if (status === "PENDING" || !(await approverSees(tenantId, m, userId, row.conversationId, row.createdAt))) return null;
  return status;
}

/** HRAPI-SYNC ▸ การ์ดงานบุคคล: เลขที่ขึ้นต้น 0 (เลขบัญชีจ่าย เลขนายจ้าง ค่าคงที่ในไฟล์) ถูกตัวปิดเบอร์โทรปิดบนแถว ⇒ แม้การ์ดสั้นและมาจากห้องปกติ ก็ต้องเปิดใบเต็ม (คนที่อนุมัติได้เห็นข้อความจริง) ก่อนกด ◂ */
const hidesDigits = (kind: string): boolean => kind.startsWith("hr.");

type Access = Awaited<ReturnType<typeof getAccess>>;
const hasRoom = async (tenantId: string, conversationId: string) => !!(await tenantDb({ tenantId }).aiRoom.findFirst({ where: { conversationId }, select: { id: true } }));

/** HRAPI-FINAL-FIX (N5) ▸ งานบุคคล: บทบาท + คีย์ยังไม่พอ — ตัวตรวจเดียวกับตอนกดยืนยัน (สาขา · ด่านของคน · เป้าหมาย · ที่มา · ไม่เขียนอะไร) ⇒ คนที่กดแล้วถูกปฏิเสธไม่เห็นเลขจริง ◂ */
async function hrConfirmable(tenantId: string, m: MembershipCtx, userId: string, p: { id: string; kind: string; payload: unknown }): Promise<boolean> {
  if (isHrOpKind(p.kind)) return hrOpCanConfirm({ tenantId, proposalId: p.id, userId, role: m.role }, p.kind, p.payload);
  if (p.kind === "hr_draft_roster" || p.kind === "hr_flag_pattern") return (await import("@/lib/modules/hr/ai")).hrAiCanConfirm(m, tenantId, p.kind, p.payload, userId);
  return true;
}
/** ผู้ใช้นี้อนุมัติข้อเสนอนี้ได้ไหม (canApprove ของแถว · ใช้ตัดสินว่าหน้าอ่านเต็มส่งข้อความจริงไหม) */
async function proposalApprovable(tenantId: string, m: MembershipCtx, userId: string, access: Access, inRoom: boolean, p: { id: string; kind: string; conversationId: string; payload: unknown }): Promise<{ ok: boolean; why?: string }> {
  if (!kindAllowedByAccess(access, p.kind).ok) return { ok: false };
  if (!inRoom) return { ok: actorCanConfirmKind({ kind: "member", tenantId, userId, membership: m }, p.kind) && (await hrConfirmable(tenantId, m, userId, p)) };
  const g = await approvalGate(tenantId, m, { kind: p.kind, conversationId: p.conversationId, payload: p.payload }, userId);
  return g.ok && (await hrConfirmable(tenantId, m, userId, p)) ? { ok: true, ...(g.why ? { why: g.why } : {}) } : { ok: false };
}

/** แผน: ทุกขั้นต้องผ่านระดับเลขา + สิทธิ์ของคนกด (แบบ executePlan) · ห้องเลขา = ด่านผู้อนุมัติต่อทุกขั้น (R-S1.7a) */
async function planApprovable(tenantId: string, m: MembershipCtx, userId: string, access: Access, inRoom: boolean, conversationId: string, steps: { kind?: unknown }[]): Promise<boolean> {
  const actor = { kind: "member" as const, tenantId, userId, membership: m };
  const kinds = steps.map((s) => String(s?.kind ?? ""));
  if (kinds.length === 0 || !kinds.every((k) => kindAllowedByAccess(access, k).ok && actorCanConfirmKind(actor, k))) return false;
  return !inRoom || (await planApprovalGate(tenantId, m, conversationId, steps, userId)) === null;
}

/** สถานะที่แอปเห็น: PENDING ที่หมดอายุแล้ว = EXPIRED (กล่องรวมไม่แสดงแล้ว) */
const liveStatus = (status: string, expiresAt: Date | null, now: Date) => (status === "PENDING" && expiresAt && expiresAt.getTime() <= now.getTime() ? "EXPIRED" : status);

/**
 * MCP มือถือ (20 ธ.ค.) ▸ ข้อเสนอเดียวแบบข้อความเต็ม สำหรับหน้าอ่านเต็มของกล่องรวม (GET secretary/proposals/[id]) —
 *   ด่านมองเห็น = ตัวเดียวกับกล่องรวม (`canConfirmerSeeConversation` + `withinSight`) · summary ไม่ตัด:
 *   คนที่อนุมัติรายการนี้ได้ = ข้อความจริง (เห็นเบอร์/อีเมลที่กำลังอนุมัติ — แบบเดียวกับการ์ดเว็บ) · คนที่เห็นแต่อนุมัติไม่ได้ = ปิดเบอร์/อีเมล ·
 *   ไม่เห็น/ไม่พบ/ยังเตรียมเนื้อไม่เสร็จ (`WORKING#` — กล่องรวมซ่อน) = null · ไม่ PENDING หรือหมดอายุ = ส่งแค่ `status` (ไม่มี summary) · ไม่มี payload
 */
export async function inboxProposalFull(tenantId: string, m: MembershipCtx, userId: string, id: string) {
  const row = await tenantDb({ tenantId }).aiProposal.findFirst({
    where: { id },
    select: { id: true, conversationId: true, kind: true, summary: true, risk: true, payload: true, status: true, createdAt: true, expiresAt: true, resultNote: true },
  });
  if (!row) return null;
  if (!(await approverSees(tenantId, m, userId, row.conversationId, row.createdAt))) return null;
  if (typeof row.resultNote === "string" && row.resultNote.startsWith("WORKING#")) return null; // แบบเดียวกับตัวกรองของกล่องรวม
  const status = liveStatus(row.status, row.expiresAt, new Date());
  if (status !== "PENDING") return { id: row.id, kind: row.kind, status };
  const origin = await liveOriginOf(tenantId, userId, row.conversationId);
  const verdict = await proposalApprovable(tenantId, m, userId, await getAccess(tenantId), await hasRoom(tenantId, row.conversationId), row);
  const summary = verdict.ok ? row.summary : maskPiiLines(row.summary);
  return {
    id: row.id,
    kind: row.kind,
    risk: row.risk,
    ...confirmKindField(row),
    status,
    summary,
    summaryLength: summary.length,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    ...(origin ? { origin } : {}),
  };
}

/** ขั้นของแผนในหน้าอ่านเต็ม (ไม่มี payload) — ป้ายชนิด/ระบบใส่ที่ route (`kindLabelsOf`) */
export type InboxPlanStep = { kind: string; module: string; risk: "NORMAL" | "DESTRUCTIVE"; confirmKind?: ConfirmKind; summary: string; /** H2-R2 (M6) ▸ ค่าจริงจาก payload — เฉพาะคนที่อนุมัติได้ ◂ */ details?: DetailLine[] };

/**
 * MCP มือถือ (20 ธ.ค. รอบ 2) ▸ แผนเดียวแบบเต็ม (GET secretary/plans/[id]) — ชื่อแผน + ทุกขั้น (kind · risk · summary ไม่ตัด · คนที่อนุมัติไม่ได้ = ปิดเบอร์/อีเมล) ·
 *   ด่านมองเห็นเดียวกับกล่องรวม · ไม่เห็น/ไม่พบ = null · ไม่ PENDING หรือหมดอายุ = ส่งแค่ `status` · ไม่มี payload ของขั้น
 */
export async function inboxPlanFull(tenantId: string, m: MembershipCtx, userId: string, id: string) {
  const row = await tenantDb({ tenantId }).aiPlan.findFirst({
    where: { id },
    select: { id: true, conversationId: true, title: true, stepsJson: true, hasDestructive: true, status: true, createdAt: true, expiresAt: true },
  });
  if (!row) return null;
  if (!(await approverSees(tenantId, m, userId, row.conversationId, row.createdAt))) return null;
  const status = liveStatus(row.status, row.expiresAt, new Date());
  if (status !== "PENDING") return { id: row.id, status };
  const origin = await liveOriginOf(tenantId, userId, row.conversationId);
  const rawSteps = Array.isArray(row.stepsJson) ? row.stepsJson : [];
  const approvable = await planApprovable(tenantId, m, userId, await getAccess(tenantId), await hasRoom(tenantId, row.conversationId), row.conversationId, rawSteps as { kind?: unknown }[]);
  const show = (v: unknown) => (approvable ? String(v ?? "") : maskPiiLines(v));
  const real = approvable ? await toPlanSteps(tenantId, rawSteps) : null; // H2-R2 (M6) ◂
  const steps: InboxPlanStep[] = rawSteps.map((x, n) => {
    const o = x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {};
    const kind = typeof o.kind === "string" ? o.kind : "";
    const risk = DESTRUCTIVE_KINDS.has(kind) ? "DESTRUCTIVE" : "NORMAL";
    return { kind, module: kindAccessOf(kind)?.module ?? "", risk, ...confirmKindField({ kind, risk, payload: o.payload }), summary: cardText(show(o.summary)), ...(real?.[n] ? { details: real[n].details } : {}) };
  });
  return {
    id: row.id,
    status,
    title: show(row.title),
    hasDestructive: row.hasDestructive || steps.some((s) => s.risk === "DESTRUCTIVE"),
    ...planConfirmKindField(row.stepsJson),
    steps,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    ...(origin ? { origin } : {}),
  };
}

type Tenancy = { tenantId: string; tenantName: string; m: MembershipCtx };

async function memberships(userId: string, tenantId?: string): Promise<Tenancy[]> {
  const rows = await prisma.membership.findMany({
    where: { userId, acceptedAt: { not: null }, ...(tenantId ? { tenantId } : {}) },
    select: { tenantId: true, role: true, unitAccess: true, permissions: true, tenant: { select: { name: true } } },
  });
  return rows.map((r) => {
    const a = aiMemberActor(r.tenantId, userId, { role: r.role, unitAccess: r.unitAccess, permissions: r.permissions });
    return { tenantId: r.tenantId, tenantName: r.tenant?.name ?? "", m: a.membership };
  });
}

/** เงื่อนไขบทสนทนาที่ส่งลง query (ก่อนตัดจำนวน) */
export type ConvFilter = { startsWith: string } | { equals: string } | { in: string[] };
/**
 * H2-R1 (M2) ▸ ห้องของ AI ภายนอกที่คนนี้มีส่วน แยกกลุ่ม: ห้องของคีย์ API (`k~`) · ห้องของแอปที่เขาเชื่อมเอง (OAuth) — แต่ละกลุ่มตัดจำนวนของตัวเอง
 *   ใบค้างจำนวนมากของคีย์หรือของคนอื่นจึงไม่บังใบของเขา (เพดานการสแกนเดิมนับรวมทั้งร้านก่อนตรวจการมองเห็น) ◂
 */
async function externalConvFilters(tenantId: string, userId: string): Promise<ConvFilter[]> {
  const grantRooms = [...(await grantRoomOrigins(tenantId, userId)).keys()];
  return [{ startsWith: "k~" }, ...(grantRooms.length ? [{ in: grantRooms }] : [])];
}

/** รายการของร้านหนึ่ง · `external` = เฉพาะห้องของ AI ภายนอก (≤ take ต่อกลุ่ม) · ปกติ = สแกนรวมแบบเดิม และเมื่อชนเพดานสแกนจึงเติมห้องของ AI ภายนอกกับห้องของเขาเอง */
async function tenantItems(t: Tenancy, userId: string, kind: "proposal" | "plan" | undefined, now: Date, take: number, external: boolean): Promise<InboxItem[]> {
  const cap = { hit: false };
  const lists = external ? [] : [await scanItems(t, userId, kind, now, take, undefined, cap)];
  if (external || cap.hit) {
    const filters = [...(await externalConvFilters(t.tenantId, userId)), ...(external ? [] : [{ startsWith: likePrefix(`u~${userId}~`) }])];
    lists.push(...(await Promise.all(filters.map((f) => scanItems(t, userId, kind, now, take, f, cap)))));
  }
  const seen = new Set<string>();
  const all = lists.flat().filter((i) => !seen.has(i.id) && !!seen.add(i.id));
  all.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  if (external || all.length <= take) return all;
  // เกินเพดานที่ผู้เรียกขอ: กันที่ให้แต่ละกลุ่มก่อน (ไม่งั้นกลุ่มที่ใบใหม่กว่ากินที่หมด) แล้วเติมด้วยใบใหม่สุด
  const share = Math.max(1, Math.floor(take / lists.length));
  const keep = new Set(lists.flatMap((l) => l.slice(0, share)).map((i) => i.id));
  for (const i of all) if (keep.size < take) keep.add(i.id);
  return all.filter((i) => keep.has(i.id)).slice(0, take);
}

/** ข้อเสนอ/แผนที่รออนุมัติของร้านหนึ่ง ที่ผู้ใช้นี้เห็น */
async function scanItems(t: Tenancy, userId: string, kind: "proposal" | "plan" | undefined, now: Date, take: number, conv: ConvFilter | undefined, cap: { hit: boolean }): Promise<InboxItem[]> {
  const db = tenantDb({ tenantId: t.tenantId });
  const live = { status: "PENDING" as const, expiresAt: { gt: now }, ...(conv ? { conversationId: conv } : {}) };
  const [props, plans] = await Promise.all([
    kind === "plan"
      ? Promise.resolve([])
      : db.aiProposal.findMany({
          where: live,
          orderBy: { createdAt: "desc" },
          take: PER_TENANT_SCAN,
          select: { id: true, conversationId: true, kind: true, summary: true, risk: true, payload: true, createdAt: true, expiresAt: true, resultNote: true },
        }),
    kind === "proposal"
      ? Promise.resolve([])
      : db.aiPlan.findMany({
          where: live,
          orderBy: { createdAt: "desc" },
          take: PER_TENANT_SCAN,
          select: { id: true, conversationId: true, title: true, stepsJson: true, createdAt: true, expiresAt: true },
        }),
  ]);
  if (props.length === 0 && plans.length === 0) return [];
  if (props.length === PER_TENANT_SCAN || plans.length === PER_TENANT_SCAN) cap.hit = true;

  const convIds = [...new Set([...props.map((p) => p.conversationId), ...plans.map((p) => p.conversationId)])];
  const rooms = await db.aiRoom.findMany({ where: { conversationId: { in: convIds } }, select: { id: true, conversationId: true } });
  const roomOf = new Map(rooms.map((r) => [r.conversationId, r.id]));
  const [access, origins] = await Promise.all([getAccess(t.tenantId), keyRoomOrigins(t.tenantId, convIds)]);
  const actor = { kind: "member" as const, tenantId: t.tenantId, userId, membership: t.m };
  const [grantOrigins, dead] = await Promise.all([grantRoomOrigins(t.tenantId, userId, convIds), deadOriginRooms(t.tenantId, convIds)]); // Leka MCP phase 2 (B5) · dead = ที่มาถูกเพิกถอน/หมดอายุ (MOBILE-CARDS) ◂
  const originOf = (c: string) => {
    const o = origins.get(c) ?? grantOrigins.get(c);
    return o && dead.has(c) ? { ...o, inactive: true as const } : o;
  };

  // การมองเห็นต่อบทสนทนา (คำนวณครั้งเดียวต่อห้อง)
  const sight = new Map<string, { visible: boolean; since: { gte: Date } | null; readable: boolean }>();
  for (let i = 0; i < convIds.length; i += SIGHT_BATCH) {
    const batch = await Promise.all(
      convIds.slice(i, i + SIGHT_BATCH).map(async (c) => {
        const visible = await canConfirmerSeeConversation(t.tenantId, t.m, userId, c);
        const since = visible && roomOf.has(c) ? await visibleSinceForUser(t.tenantId, t.m.role, userId, c) : null;
        // Lekaa FAB ▸ ผู้อนุมัติเห็นรายการได้ แต่ "อ่านห้อง" ได้เฉพาะผู้สั่ง/สมาชิก (OWNER ไม่อ่านห้องคนอื่นแล้ว)
        const readable = visible && (await canSeeConversationById({ tenantId: t.tenantId, actor }, c));
        return [c, { visible, since, readable }] as const;
      }),
    );
    for (const [c, v] of batch) sight.set(c, v);
  }
  const sees = (c: string, createdAt: Date) => {
    const s = sight.get(c);
    return !!s?.visible && withinSight(s.since, createdAt);
  };

  const out: InboxItem[] = [];
  for (const p of props) {
    if (!sees(p.conversationId, p.createdAt)) continue;
    if (typeof p.resultNote === "string" && p.resultNote.startsWith("WORKING#")) continue; // ยังเตรียมเนื้อไม่เสร็จ (ยืนยันไม่ได้)
    const roomId = roomOf.get(p.conversationId) ?? null;
    const verdict = await proposalApprovable(t.tenantId, t.m, userId, access, !!roomId, p);
    const why = verdict.why;
    const canApprove = verdict.ok && !dead.has(p.conversationId); // MOBILE-CARDS ▸ ที่มาถูกเพิกถอน/หมดอายุ = executeProposal ปฏิเสธอยู่แล้ว ⇒ ไม่เสนอปุ่ม ◂
    const sum = inboxSummaryOf(p.summary);
    const external = originOf(p.conversationId);
    const origin = external ?? lekhaOriginOf(p.conversationId); // W03a ▸ ป้ายอย่างเดียว — ด่านอ่านเต็มนับเฉพาะผู้ช่วยภายนอก (ตรงกับ needsFullView) ◂
    out.push({
      tenantId: t.tenantId,
      tenantName: t.tenantName,
      type: "proposal",
      id: p.id,
      roomId,
      conversationId: p.conversationId,
      summary: sum.text,
      summaryTruncated: sum.truncated,
      summaryLength: sum.length,
      requiresFullView: sum.long || (sum.masked && (!!external || hidesDigits(p.kind))),
      ...(origin ? { origin } : {}),
      kind: p.kind,
      risk: p.risk,
      ...confirmKindField(p),
      createdAt: p.createdAt,
      expiresAt: p.expiresAt,
      canApprove,
      canOpenRoom: sight.get(p.conversationId)?.readable === true,
      ...(why ? { why } : {}),
    });
  }
  for (const p of plans) {
    if (!sees(p.conversationId, p.createdAt)) continue;
    const roomId = roomOf.get(p.conversationId) ?? null;
    const steps = Array.isArray(p.stepsJson) ? (p.stepsJson as { kind?: unknown }[]) : [];
    const kinds = steps.map((s) => String(s?.kind ?? ""));
    const canApprove = !dead.has(p.conversationId) && (await planApprovable(t.tenantId, t.m, userId, access, !!roomId, p.conversationId, steps));
    const sum = inboxSummaryOf(p.title);
    const origin = originOf(p.conversationId);
    out.push({
      tenantId: t.tenantId,
      tenantName: t.tenantName,
      type: "plan",
      id: p.id,
      roomId,
      conversationId: p.conversationId,
      summary: sum.text,
      summaryTruncated: sum.truncated,
      summaryLength: sum.length,
      requiresFullView: true,
      ...(origin ? { origin } : {}),
      createdAt: p.createdAt,
      expiresAt: p.expiresAt,
      canApprove,
      canOpenRoom: sight.get(p.conversationId)?.readable === true,
      kinds,
      ...planConfirmKindField(p.stepsJson),
    });
  }
  return out.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, take);
}

/**
 * กล่องรวมของผู้ใช้ — ข้อเสนอ/แผนรออนุมัติทุกกิจการที่ผู้ใช้เป็นสมาชิก (รับคำเชิญแล้ว) และ **มองเห็น** · เรียง createdAt desc · take ≤ 100
 *   `opts.tenantId` = เฉพาะร้านนั้น (ไม่ได้เป็นสมาชิก = []) · `opts.kind` = เฉพาะชนิด · ร้านที่ล้ม = ข้าม (logOps)
 *   `opts.external` (หน้าเว็บ "รออนุมัติจาก AI") = เฉพาะห้องของ AI ภายนอก — `take` นับต่อกลุ่ม (คีย์ · แอปที่เชื่อมเอง) ◂
 */
export async function inboxForUser(userId: string, opts?: { tenantId?: string; kind?: "proposal" | "plan"; take?: number; external?: boolean }): Promise<InboxItem[]> {
  const uid = typeof userId === "string" ? userId.trim() : "";
  if (!uid) return [];
  const take = Math.max(1, Math.min(TAKE_MAX, Math.floor(Number(opts?.take) || TAKE_DEFAULT)));
  const kind = opts?.kind === "proposal" || opts?.kind === "plan" ? opts.kind : undefined;
  const now = new Date();
  const tenancies = await memberships(uid, typeof opts?.tenantId === "string" && opts.tenantId ? opts.tenantId : undefined);
  const lists = await Promise.all(
    tenancies.map((t) =>
      tenantItems(t, uid, kind, now, take, opts?.external === true).catch(async (e) => {
        await logOps("WARN", "ai", "inbox: อ่านรายการรออนุมัติของร้านนี้ไม่ได้ — ข้าม", { tenantId: t.tenantId, detail: e instanceof Error ? e.message : String(e) });
        return [] as InboxItem[];
      }),
    ),
  );
  const all = lists.flat().sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  return opts?.external ? all : all.slice(0, take);
}

/**
 * H1-R1 ▸ ตัวนับเบา: รายการ (ข้อเสนอ+แผน) ที่แต่ละคนในร้านเดียวกัน "กดอนุมัติได้" — ชุดเดียวกับ `inboxForUser(...).canApprove` แต่ไม่สร้างแถวของกล่อง
 *   (ไม่ปิดเบอร์ ไม่อ่านที่มา ไม่อ่าน summary/payload) และอ่านฐานครั้งเดียวสำหรับทุกคน: ไม่มีรายการค้าง = 2 query · มี = + สมาชิก · ห้องเลขา · ระดับของร้าน · ที่มาที่ตายแล้ว
 *   (payload + ด่านของห้อง/งานบุคคล อ่านเพิ่มเฉพาะเมื่อมีรายการชนิดนั้น) · `conv` = เฉพาะบทสนทนาที่ตรง (แจ้งเตือนข้อเสนอ)
 *   ใช้กับ badge ไอคอน (รวม push แชททีมหลายคน) และหาผู้รับแจ้งเตือน · กติกาตรงกับกล่อง: ข้อสอบ HIDEAI-7.8 / 7.20 ◂
 */
export async function approvableIdsFor(tenantId: string, userIds: readonly string[], conv?: ConvFilter): Promise<Map<string, Set<string>>> {
  const out = new Map<string, Set<string>>(userIds.filter(Boolean).map((u) => [u, new Set<string>()]));
  if (!tenantId || out.size === 0) return out;
  const db = tenantDb({ tenantId });
  const live = { status: "PENDING" as const, expiresAt: { gt: new Date() } };
  const [props, plans] = await Promise.all([
    db.aiProposal.findMany({ where: { ...live, ...(conv ? { conversationId: conv } : {}) }, orderBy: { createdAt: "desc" }, take: PER_TENANT_SCAN, select: { id: true, conversationId: true, kind: true, createdAt: true, resultNote: true } }),
    db.aiPlan.findMany({ where: { ...live, ...(conv ? { conversationId: conv } : {}) }, orderBy: { createdAt: "desc" }, take: PER_TENANT_SCAN, select: { id: true, conversationId: true, stepsJson: true, createdAt: true } }),
  ]);
  if (props.length === 0 && plans.length === 0) return out;
  // H2-R1 (M2) ▸ ชนเพดานสแกนรวมทั้งร้าน: นับเพิ่มจากห้องคีย์ + ห้องของแต่ละคนเอง (ใบท่วมของคนอื่นไม่ทำให้ badge เป็น 0) · ปกติ = ไม่ query เพิ่ม ◂
  if (!conv && (props.length === PER_TENANT_SCAN || plans.length === PER_TENANT_SCAN)) {
    const extra = [await approvableIdsFor(tenantId, userIds, { startsWith: "k~" })];
    for (const u of [...out.keys()].slice(0, EXTRA_USERS_MAX)) extra.push(await approvableIdsFor(tenantId, [u], { startsWith: likePrefix(`u~${u}~`) }));
    for (const m of extra) for (const [u, ids] of m) for (const id of ids) out.get(u)?.add(id);
  }
  const convIds = [...new Set([...props, ...plans].map((p) => p.conversationId))];
  const [members, rooms, access, dead] = await Promise.all([
    prisma.membership.findMany({ where: { tenantId, userId: { in: [...out.keys()] }, acceptedAt: { not: null } }, select: { userId: true, role: true, unitAccess: true, permissions: true } }),
    db.aiRoom.findMany({ where: { conversationId: { in: convIds } }, select: { conversationId: true, hiddenAt: true, members: { select: { userId: true, addedAt: true, seeHistory: true } } } }),
    getAccess(tenantId),
    deadOriginRooms(tenantId, convIds),
  ]);
  const roomOf = new Map(rooms.map((r) => [r.conversationId, r]));
  const needPayload = props.filter((p) => roomOf.has(p.conversationId) || p.kind.startsWith("hr")).map((p) => p.id);
  const payloads = needPayload.length ? new Map((await db.aiProposal.findMany({ where: { id: { in: needPayload } }, select: { id: true, payload: true } })).map((r) => [r.id, r.payload])) : new Map<string, unknown>();
  for (const row of members) {
    const m = aiMemberActor(tenantId, row.userId, { role: row.role, unitAccess: row.unitAccess, permissions: row.permissions }).membership;
    const sight = sightOfConfirmer(m, row.userId);
    // ด่านมองเห็นเดียวกับ canConfirmerSeeConversation + visibleSinceForUser (คำนวณจากแถวห้องที่อ่านมาแล้ว)
    const sees = (c: string, createdAt: Date): boolean => {
      const room = roomOf.get(c);
      const mine = room?.members.find((x) => x.userId === row.userId);
      if (!canSeeConversationId(sight, c) && !(room && !room.hiddenAt && (m.role === "OWNER" || mine))) return false;
      if (m.role === "OWNER" || !mine || mine.seeHistory) return true;
      const creator = conversationCreatorOf(c);
      return (creator?.kind === "member" && creator.id === row.userId) || withinSight({ gte: mine.addedAt }, createdAt);
    };
    const mineIds = out.get(row.userId)!;
    for (const p of props) {
      if (dead.has(p.conversationId) || (typeof p.resultNote === "string" && p.resultNote.startsWith("WORKING#")) || !sees(p.conversationId, p.createdAt)) continue;
      if ((await proposalApprovable(tenantId, m, row.userId, access, roomOf.has(p.conversationId), { id: p.id, kind: p.kind, conversationId: p.conversationId, payload: payloads.get(p.id) ?? null })).ok) mineIds.add(p.id);
    }
    for (const p of plans) {
      if (dead.has(p.conversationId) || !sees(p.conversationId, p.createdAt)) continue;
      const steps = Array.isArray(p.stepsJson) ? (p.stepsJson as { kind?: unknown }[]) : [];
      if (await planApprovable(tenantId, m, row.userId, access, roomOf.has(p.conversationId), p.conversationId, steps)) mineIds.add(p.id);
    }
  }
  return out;
}

/** จำนวนรออนุมัติที่กดได้ต่อคน (เพดานเดียวกับกล่อง) — ตัวเลขของ badge */
export async function approvableCounts(tenantId: string, userIds: readonly string[]): Promise<Map<string, number>> {
  return new Map([...(await approvableIdsFor(tenantId, userIds))].map(([u, ids]) => [u, Math.min(ids.size, TAKE_MAX)]));
}

/** จำนวนในกล่องรวม (badge) — total = ที่เห็น · canApprove = ที่ผู้ใช้กดอนุมัติได้ (นับจากชุดเดียวกับ inboxForUser · เพดาน 100) */
export async function inboxCount(userId: string): Promise<{ total: number; canApprove: number }> {
  const items = await inboxForUser(userId, { take: TAKE_MAX });
  return { total: items.length, canApprove: items.filter((i) => i.canApprove).length };
}
