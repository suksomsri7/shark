"use server";

import { requireTenant } from "@/lib/core/context";
import { tenantDb } from "@/lib/core/db";
import { assertCan, type MembershipCtx } from "@/lib/core/rbac";
import { aiEnabled, latestConversation, listMessages, sendMessage, type Clarify } from "./service";
import { aiMemberActor } from "./actor";
import { executeProposal, executeProposalBatch, listPendingProposals, rejectProposal } from "./proposals";
import { fenceOf } from "./account-fence"; // ACC T7.6 ◂
import { executePlan, listPendingPlans, rejectPlan } from "./plans";
import { recordFeedback, type FeedbackRating } from "./feedback";
import { quotaMessage } from "./usage";
import { hrOpKindLabel } from "@/lib/modules/hr/api/tools"; // HRAPI-INT ◂
import { ensureWallet } from "./credit";
import { formatUsd } from "./pricing";
import { checkRateLimitDb } from "@/lib/core/rate-limit-db"; // SEC S3a.1-S1 R-Z9
import { ownAiEnabled, OWN_AI_OFF_TH } from "@/lib/core/own-ai"; // H1 ◂
import { isSecretaryRoomConversation } from "./secretary/rooms"; // SEC S3a.1-S1 R-Z9
import { NON_MEMBER_ROOM_NOTE } from "./key-room-pending"; // MCP มือถือ รอบ 2
// CRM C3.4 ▸ ประตูข้อเสนอของ CRM (ยกเลิกได้เฉพาะคนที่ยืนยันได้) ผ่าน facade ◂
import { aiBridges, wakeOutbox } from "@/lib/modules/crm";
import { keyRoomOriginLabel, keyRoomPendingProposals } from "./key-room-pending"; // รอบแก้ MCP (A1) ◂
import { grantRoomOrigins, isReadOnlyRoom } from "./grant-room-origins"; // Leka MCP phase 2 (B5) ◂

// convention action = "ai.<entity>.<verb>" — OWNER/MANAGER ผ่าน · STAFF ต้องมี ai.chat.send หรือ ai.*
function assertAiCan(auth: Awaited<ReturnType<typeof requireTenant>>, action: string) {
  assertCan(
    {
      role: auth.active.role,
      unitAccess: auth.active.unitAccess as string[],
      permissions: auth.active.permissions as Record<string, unknown>,
    },
    { module: "ai", action },
  );
}

/** ข้อเสนอที่รอ user ยืนยัน (การ์ดใต้แชท) · risk=DESTRUCTIVE → การ์ดยืนยัน 2 ชั้น */
export type PendingProposal = { id: string; summary: string; risk: "NORMAL" | "DESTRUCTIVE"; fence?: PendingFence; /** HRAPI-INT ▸ งานบุคคลสองชั้นที่ไม่ใช่การลบเสมอ: ชื่องานของ op (การ์ดใช้ถ้อยคำกลางแทน "ลบ/ยกเลิกถาวร") ◂ */ neutralConfirm?: string; /** รอบแก้ MCP (A1) ▸ ป้ายที่มาของข้อเสนอจากห้องคีย์ API ("จากผู้ช่วยภายนอก · <ชื่อคีย์>") — ข้อเสนอในห้องตัวเองไม่มีช่องนี้ ◂ */ origin?: string };

/** ACC T7.6 ▸ ส่วนของรั้วที่การ์ดแสดง (งานที่กลับไม่ได้ · คำเตือนที่ต้องรับทราบ · ชุดข้อเสนอ) — ไม่มี path/ป้ายภายใน ◂ */
export type PendingFence = {
  irreversible: { titleTh: string; whatTh: string; cannotUndoTh: string } | null;
  warnings: { code: string; messageTh: string; lawTh: string | null; needsAck: boolean }[];
  batch: { id: string; title: string; index: number; count: number } | null;
  amountSatang: number;
};

function toPending(p: { id: string; kind: string; summary: string; risk: string; payload: unknown }): PendingProposal {
  const f = fenceOf(p.payload);
  const neutralConfirm = p.kind.startsWith("hr.") && p.risk === "DESTRUCTIVE" ? hrOpKindLabel(p.kind) : null; // HRAPI-INT ◂
  return {
    id: p.id,
    summary: p.summary,
    risk: toRisk(p.risk),
    ...(neutralConfirm ? { neutralConfirm } : {}),
    ...(f
      ? {
          fence: {
            irreversible: f.irreversible ? { titleTh: f.irreversible.titleTh, whatTh: f.irreversible.whatTh, cannotUndoTh: f.irreversible.cannotUndoTh } : null,
            warnings: (f.warnings ?? []).map((w) => ({ code: w.code, messageTh: w.messageTh, lawTh: w.lawTh ?? null, needsAck: w.needsAck === true })),
            batch: f.batch ?? null,
            amountSatang: typeof f.amountSatang === "number" ? f.amountSatang : 0,
          },
        }
      : {}),
  };
}

// map risk string จาก DB → union แคบ (ค่าอื่น = NORMAL)
function toRisk(v: unknown): "NORMAL" | "DESTRUCTIVE" {
  return v === "DESTRUCTIVE" ? "DESTRUCTIVE" : "NORMAL";
}

/** แผนหลายขั้นที่รอ user ยืนยัน (การ์ดแผนใต้แชท) · hasDestructive → ยืนยัน 2 จังหวะ */
export type PendingPlanStep = { summary: string; kind: string };
export type PendingPlan = { id: string; title: string; hasDestructive: boolean; steps: PendingPlanStep[] };

// map stepsJson (Json) → รายการขั้นแบบแคบสำหรับ UI (best-effort · โครงผิด = ข้าม)
function toPlanSteps(v: unknown): PendingPlanStep[] {
  if (!Array.isArray(v)) return [];
  return v.map((s) => {
    const o = (s ?? {}) as Record<string, unknown>;
    return { summary: String(o.summary ?? ""), kind: String(o.kind ?? "") };
  });
}

/**
 * สถานะเครดิตที่โชว์ผู้ใช้ — โมเดล prepaid: มีแค่ "เหลือเท่าไหร่" ไม่มีรอบรีเซ็ตให้รอ
 * (เดิมเป็นโควตา 2 ชั้นแบบ Claude — เปลี่ยนเป็นกระเป๋าเติมเงินตามมติเจ้าของ 8 ส.ค. 2026)
 */
export type AiQuotaView = {
  balanceUsd: string; // ยอดคงเหลือแบบอ่านง่าย เช่น "$8.42"
  balanceMicro: number;
  empty: boolean; // หมดแล้ว — ผู้ช่วยหยุดทำงานจนกว่าจะเติม
  low: boolean; // ใกล้หมด (< $1) — เตือน + สลับโหมดประหยัด
};

export type AiChatState = {
  enabled: boolean;
  conversationId: string | null;
  messages: { id: string; role: "USER" | "ASSISTANT"; content: string }[];
  pendingProposals: PendingProposal[];
  pendingPlans: PendingPlan[];
  quota: AiQuotaView | null;
  /** รอบแก้ MCP (A1) ▸ ข้อเสนอที่รอยืนยันจากผู้ช่วยภายนอก (ห้องของคีย์ API) ที่ผู้ใช้นี้ยืนยันได้ — ไม่มี = ไม่มีช่องนี้ (รูปคำตอบเดิม) ◂ */
  keyRoomProposals?: PendingProposal[];
};

// แถบสถานะเครดิต (prepaid) — แสดงยอดคงเหลือ ไม่ใช่ % ของโควตารอบแล้ว
async function creditView(tenantId: string): Promise<AiQuotaView> {
  const w = await ensureWallet(tenantId);
  return {
    balanceUsd: formatUsd(w.balanceMicro),
    balanceMicro: w.balanceMicro,
    empty: w.balanceMicro <= 0,
    low: w.balanceMicro > 0 && w.balanceMicro < 1_000_000, // < $1
  };
}

/** เครดิตผู้ช่วย AI ของกิจการปัจจุบัน — refresh หลังส่งข้อความทุกครั้ง */
export async function loadAiQuotaAction(): Promise<AiQuotaView | null> {
  const auth = await requireTenant();
  assertAiCan(auth, "ai.chat.send");
  try {
    return await creditView(auth.active.tenantId);
  } catch {
    // อ่านเครดิตไม่ได้ = ไม่โชว์แถบ (ห้ามให้แชทพังเพราะแถบสถานะ)
    return null;
  }
}

/**
 * CRM C5.5-G2 ▸ ctx ของประตูแชท = ร้าน + คนที่ล็อกอิน (ผู้ดู) — บทสนทนา/ข้อเสนอ/แผนที่อ่านหรือแตะได้ = ของเขาเท่านั้น
 *   (เจ้าของร้าน + ห้องที่ไม่ได้สร้างโดยคนในร้าน · ดู ./conversation-owner.ts) ◂
 */
function convCtxOf(auth: Awaited<ReturnType<typeof requireTenant>>) {
  return { tenantId: auth.active.tenantId, actor: aiMemberActor(auth.active.tenantId, auth.user.id, auth.active) };
}

/** MembershipCtx ของคนกด — ใช้ตรวจสิทธิ์จริง ณ ตอน execute proposal */
function membershipOf(auth: Awaited<ReturnType<typeof requireTenant>>): MembershipCtx {
  return {
    role: auth.active.role,
    unitAccess: auth.active.unitAccess as string[],
    permissions: auth.active.permissions as Record<string, unknown>,
  };
}

/** โหลดสถานะแชท (บทสนทนาล่าสุด + ข้อเสนอที่รอยืนยัน) สำหรับเปิด sheet */
export async function loadAiChatAction(): Promise<AiChatState> {
  const auth = await requireTenant();
  assertAiCan(auth, "ai.chat.send");
  const ctx = convCtxOf(auth);
  // ห้องของแอปที่เชื่อม OAuth = ดูอย่างเดียว ⇒ แชทเปิดห้องล่าสุดที่คนคุยเอง (การ์ดของแอปอยู่ใน keyRoomProposals พร้อมป้ายที่มา)
  const grantRooms = await grantRoomOrigins(ctx.tenantId, auth.user.id).catch(() => new Map<string, { label: string }>());
  const conv = await latestConversation(ctx, [...grantRooms.keys()]);
  // โหลด messages + proposals + plans พร้อมกัน (ลด round-trip)
  const [messages, pending, plans] = conv
    ? await Promise.all([listMessages(ctx, conv.id), listPendingProposals(ctx, conv.id), listPendingPlans(ctx, conv.id)])
    : [[], [], []];
  const quota = await creditView(ctx.tenantId).catch(() => null);
  // รอบแก้ MCP (A1) ▸ ข้อเสนอจากห้องของคีย์ API — กติกาเดียวกับกล่องงานเข้าของแอป (canConfirmerSeeConversation) · อ่านล้ม = ไม่แสดง (แชทไม่พัง) ◂
  const keyRoom = await keyRoomPendingProposals(ctx.tenantId, auth.user.id, membershipOf(auth)).catch(() => []);
  // Leka MCP phase 2 ▸ ข้อเสนอจากแอปที่ "ผู้ใช้นี้" เชื่อมด้วย OAuth — อยู่ในห้องผู้ช่วยของเขาเอง (u~<userId>~…) ⇒ listPendingProposals ด่านเดิม · ป้าย "จากผู้ช่วยภายนอก · <ชื่อแอป>" ◂
  const oauthPending: PendingProposal[] = [];
  for (const [roomId, o] of grantRooms) {
    const rows = await listPendingProposals(ctx, roomId).catch(() => []);
    for (const p of rows) oauthPending.push({ ...toPending(p), origin: o.label });
  }
  const external = [...keyRoom.map((p) => ({ ...toPending(p), origin: keyRoomOriginLabel(p.keyName) })), ...oauthPending];
  return {
    enabled: aiEnabled(),
    quota,
    ...(external.length ? { keyRoomProposals: external } : {}),
    conversationId: conv?.id ?? null,
    messages: messages.map((m) => ({ id: m.id, role: m.role, content: m.content })),
    pendingProposals: pending.map(toPending),
    pendingPlans: plans.map((p) => ({ id: p.id, title: p.title, hasDestructive: p.hasDestructive, steps: toPlanSteps(p.stepsJson) })),
  };
}

/** ดึงแผนที่รอยืนยันของบทสนทนา (refresh หลังส่งข้อความทุกครั้ง — LLM อาจเสนอแผนใหม่) */
export async function loadPlansAction(conversationId: string): Promise<PendingPlan[]> {
  const auth = await requireTenant();
  assertAiCan(auth, "ai.chat.send");
  const plans = await listPendingPlans(convCtxOf(auth), conversationId);
  return plans.map((p) => ({ id: p.id, title: p.title, hasDestructive: p.hasDestructive, steps: toPlanSteps(p.stepsJson) }));
}

/** ดึงข้อเสนอที่รอยืนยันของบทสนทนา (refresh หลังส่งข้อความทุกครั้ง — LLM อาจสร้างใหม่) */
export async function listPendingProposalsAction(conversationId: string): Promise<PendingProposal[]> {
  const auth = await requireTenant();
  assertAiCan(auth, "ai.chat.send");
  const pending = await listPendingProposals(convCtxOf(auth), conversationId);
  return pending.map(toPending);
}

/** `closed` = ไม่สำเร็จและใบ/แผนไม่ได้รออยู่แล้ว (ทำไปแล้ว · หมดอายุ · ล้มเหลว) ⇒ หน้าจอเอาการ์ดออก · ไม่มีช่องนี้ = ยังรออยู่ */
export type ProposalResult = { ok: boolean; note: string; closed?: true; needsSecondConfirm?: boolean; needsAck?: boolean; warnings?: PendingFence["warnings"] };

/**
 * ยืนยันข้อเสนอ → ลงมือทำจริง (ตรวจสิทธิ์คนกด ภายใน executeProposal)
 * opts.confirm2x = การยืนยันชั้นที่สองของรายการลบ/ยกเลิกถาวร (DESTRUCTIVE)
 */
export async function confirmProposalAction(
  proposalId: string,
  opts?: { confirm2x?: boolean; ackCodes?: string[] },
): Promise<ProposalResult> {
  const auth = await requireTenant();
  const ctx = { tenantId: auth.active.tenantId };
  try {
    // K3.5 — id ของคนกด: ประวัติ/บันทึกของโมดูลปลายทางต้องชี้ไปที่คนจริง (บางคำสั่งต้องมีตัวตนถึงทำได้)
    const res = await executeProposal(membershipOf(auth), ctx, proposalId, { ...opts, userId: auth.user.id });
    if (res.ok) wakeOutbox(); // CRM C5.5-fix13 ▸ P-it5-2 sweep: งานของข้อเสนอ (CRM ฯลฯ) commit แล้ว ⇒ ปลุกคิว outbox ◂
    if (res.gone) return { ok: false, note: res.note, closed: true }; // แถวหายไป/มองไม่เห็น = ไม่มีอะไรให้กดแล้ว
    if (!res.ok && !res.needsSecondConfirm && !res.needsAck) {
      const row = await tenantDb(ctx).aiProposal.findFirst({ where: { id: proposalId }, select: { status: true } });
      if (!row || row.status !== "PENDING") return { ...res, closed: true };
    }
    return res;
  } catch {
    return { ok: false, note: "ทำรายการไม่สำเร็จชั่วคราว ลองใหม่อีกครั้ง" };
  }
}

/** ACC T7.6 ▸ ยืนยันทั้งชุดข้อเสนอ (ชุดปิดเดือน/แก้ข้อค้นพบ) — แต่ละใบผ่านด่านเดิมของ executeProposal · ผลรวม 1 ข้อความ ◂ */
export async function confirmProposalBatchAction(
  batchId: string,
  opts?: { confirm2x?: boolean; ackCodes?: Record<string, string[]> },
): Promise<{ ok: boolean; note: string; needsSecondConfirm?: boolean; items: { id: string; ok: boolean; note: string; skipped?: boolean; needsAck?: boolean; dependencySkipped?: boolean; blockedBy?: number[] }[] }> {
  const auth = await requireTenant();
  const ctx = { tenantId: auth.active.tenantId };
  try {
    const res = await executeProposalBatch(membershipOf(auth), ctx, String(batchId ?? ""), { ...opts, userId: auth.user.id });
    if (res.items.some((i) => i.ok && !i.skipped)) wakeOutbox();
    return res;
  } catch {
    return { ok: false, note: "ทำรายการไม่สำเร็จชั่วคราว ลองใหม่อีกครั้ง", items: [] };
  }
}

/** ยกเลิกข้อเสนอ (PENDING → REJECTED) */
export async function rejectProposalAction(proposalId: string): Promise<ProposalResult> {
  const auth = await requireTenant();
  const ctx = { tenantId: auth.active.tenantId };
  // CRM C3.4 ▸ ข้อเสนอของ CRM ยกเลิกได้เฉพาะคนที่ยืนยันได้ (addendum ข้อ 9) — ส่งไปประตู CRM พร้อมตัวคนกด (สิทธิ์จาก session) ◂
  const crm = await aiBridges.cancelProposalById(
    ctx.tenantId,
    { userId: auth.user.id, role: auth.active.role, unitAccess: Array.isArray(auth.active.unitAccess) ? (auth.active.unitAccess as string[]) : [], permissions: (auth.active.permissions ?? {}) as Record<string, unknown> },
    proposalId,
  );
  if (crm.handled) return { ok: crm.ok, note: crm.ok ? "ยกเลิกข้อเสนอแล้ว" : crm.note };
  const ok = await rejectProposal(convCtxOf(auth), proposalId);
  return { ok, note: ok ? "ยกเลิกข้อเสนอแล้ว" : "ข้อเสนอนี้ถูกดำเนินการไปแล้ว" };
}

export type PlanResult = { ok: boolean; note: string; closed?: true; needsSecondConfirm?: boolean; doneCount?: number };

/**
 * ยืนยันแผน → ลงมือทำทุกขั้นต่อเนื่อง (ตรวจสิทธิ์คนกดต่อ step ภายใน executePlan)
 * opts.confirm2x = ยืนยันชั้นที่สองของแผนที่มีรายการลบ/ยกเลิกถาวร (hasDestructive)
 */
export async function confirmPlanAction(
  planId: string,
  opts?: { confirm2x?: boolean },
): Promise<PlanResult> {
  const auth = await requireTenant();
  const ctx = { tenantId: auth.active.tenantId };
  try {
    const res = await executePlan(membershipOf(auth), ctx, planId, { ...opts, userId: auth.user.id });
    if (res.doneCount && res.doneCount > 0) wakeOutbox(); // CRM C5.5-fix13 ▸ P-it5-2 sweep ◂
    if (res.needsSecondConfirm) {
      return { ok: false, needsSecondConfirm: true, note: "แผนนี้มีรายการลบ/ยกเลิกถาวร ต้องยืนยันอีกครั้งก่อนทำจริง" };
    }
    if (res.ok) {
      return { ok: true, doneCount: res.doneCount, note: `ทำครบทั้ง ${res.doneCount} ขั้นเรียบร้อยแล้ว` };
    }
    const planRow = await tenantDb(ctx).aiPlan.findFirst({ where: { id: planId }, select: { status: true } });
    const closed = planRow && planRow.status !== "PENDING" ? { closed: true as const } : {};
    // SEC S1.7 ▸ R-S1.7a: ด่านผู้อนุมัติห้องเลขาไม่ยอม (แผนคง PENDING) — แสดงเหตุจริง ไม่ใช่ "ปิดไปแล้ว" ◂
    if (res.note) return { ok: false, doneCount: 0, note: res.note, ...closed };
    // ล้ม/ปิดไปแล้ว — สร้างข้อความไทยจากผลลัพธ์ที่มี
    if (res.results.length === 0) {
      return { ok: false, doneCount: 0, note: "แผนนี้ถูกดำเนินการหรือปิดไปแล้ว", ...closed };
    }
    const failedStep = res.results.find((r) => !r.ok);
    const note = failedStep
      ? `ทำได้ ${res.doneCount} ขั้น แล้วติดที่ "${failedStep.summary}": ${failedStep.note}`
      : "ทำแผนไม่สำเร็จ";
    return { ok: false, doneCount: res.doneCount, note, ...closed };
  } catch {
    return { ok: false, note: "ทำแผนไม่สำเร็จชั่วคราว ลองใหม่อีกครั้ง" };
  }
}

/** ยกเลิกแผน (PENDING → REJECTED) */
export async function rejectPlanAction(planId: string): Promise<PlanResult> {
  const auth = await requireTenant();
  const ok = await rejectPlan(convCtxOf(auth), planId);
  return { ok, note: ok ? "ยกเลิกแผนแล้ว" : "แผนนี้ถูกดำเนินการไปแล้ว" };
}

export type SendAiResult =
  | { ok: true; conversationId: string; reply: string; clarify?: Clarify }
  | { ok: false; message: string };

/** ส่งข้อความหา AI — error ทุกแบบคืนข้อความไทยสุภาพ (UI แสดงตรง ๆ ได้) */
export async function sendAiMessageAction(input: {
  conversationId?: string;
  text: string;
  imageUrls?: string[];
}): Promise<SendAiResult> {
  const auth = await requireTenant();
  assertAiCan(auth, "ai.chat.send");
  if (!ownAiEnabled()) return { ok: false, message: OWN_AI_OFF_TH }; // H1 ◂
  try {
    // SEC S3a.1-S1 ▸ R-Z9: เพดาน 20/นาที (ถังเดียวกับ /api/mobile/chat/send) · ห้องเลขาใช้ได้เฉพาะเส้นห้อง ◂
    const rl = await checkRateLimitDb(`ai-chat:${auth.active.tenantId}:${auth.user.id}`, { limit: 20, windowMs: 60_000 });
    if (!rl.ok) return { ok: false, message: "ส่งข้อความถี่เกินไป รอสักครู่แล้วลองใหม่" };
    if (await isSecretaryRoomConversation(auth.active.tenantId, input.conversationId)) {
      return { ok: false, message: "ห้องนี้เป็นห้องงานของเลขา — ส่งข้อความจากหน้าห้องงานแทน" };
    }
    if (await isReadOnlyRoom(auth.active.tenantId, auth.user.id, input.conversationId)) return { ok: false, message: NON_MEMBER_ROOM_NOTE }; // MCP มือถือ รอบ 2: ห้องคีย์/งานภายใน = ดูอย่างเดียว
    // CRM C5.5-G1 ▸ ผู้กระทำ = คนที่ล็อกอิน (Membership จาก session ของคำขอนี้) — เครื่องมือทุกตัวรันด้วยสิทธิ์ของเขา ◂
    const res = await sendMessage(convCtxOf(auth), input);
    if (res.ok) return res;
    const msg: Record<typeof res.error, string> = {
      ai_disabled: "ผู้ช่วย AI ยังไม่เปิดใช้งานในระบบ — เร็ว ๆ นี้",
      // โควตาหมด: บอกด้วยว่ากลับมาใช้ได้เมื่อไหร่ (ชั้นหน้าต่าง 5 ชม./สัปดาห์/รายวัน)
      over_budget: quotaMessage(res.scope, res.resetAt),
      empty: "พิมพ์ข้อความก่อนส่งนะครับ",
    };
    return { ok: false, message: msg[res.error] };
  } catch {
    return { ok: false, message: "ผู้ช่วย AI ตอบไม่ได้ชั่วคราว ลองใหม่อีกครั้ง" };
  }
}

export type SendAiFeedbackResult = { ok: boolean; message: string };

/**
 * ส่ง feedback 👍/👎 ของคำตอบ AI (self-improving item 3)
 * - UP = ส่งทันที · DOWN = แนบ note เหตุผล (optional)
 * - error ทุกแบบคืนข้อความไทยสุภาพ (UI แสดงตรง ๆ ได้)
 */
export async function sendAiFeedbackAction(input: {
  conversationId?: string;
  userText: string;
  replyText: string;
  rating: FeedbackRating;
  note?: string;
}): Promise<SendAiFeedbackResult> {
  const auth = await requireTenant();
  assertAiCan(auth, "ai.chat.send");
  try {
    await recordFeedback({ tenantId: auth.active.tenantId }, input);
    return { ok: true, message: "ขอบคุณครับ" };
  } catch {
    return { ok: false, message: "บันทึกความเห็นไม่สำเร็จชั่วคราว ลองใหม่อีกครั้ง" };
  }
}
