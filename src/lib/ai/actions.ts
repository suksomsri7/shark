"use server";

import { requireTenant } from "@/lib/core/context";
import { tenantDb } from "@/lib/core/db";
import { assertCan, type MembershipCtx } from "@/lib/core/rbac";
import { aiEnabled, latestConversation, listMessages, sendMessage, type Clarify } from "./service";
import { aiMemberActor } from "./actor";
import { endedProposalNote, executeProposal, executeProposalBatch, listPendingProposals, rejectProposal } from "./proposals";
import { toPending, toPendingPlan } from "./pending-view"; // H2 ◂
import { planConfirmAgainTh, type ConfirmKind } from "./confirm-text";
import type * as View from "./pending-view"; // H2 ◂
import { endedPlanNote, executePlan, listPendingPlans, rejectPlan } from "./plans";
import { EXPIRED_NOTE } from "./immediate-outcome";
import { recordFeedback, type FeedbackRating } from "./feedback";
import { quotaMessage } from "./usage";
import { ensureWallet } from "./credit";
import { formatUsd } from "./pricing";
import { checkRateLimitDb } from "@/lib/core/rate-limit-db"; // SEC S3a.1-S1 R-Z9
import { ownAiEnabled, OWN_AI_OFF_TH } from "@/lib/core/own-ai"; // H1 ◂
import { endedStatusFor } from "./secretary/inbox"; // H2-R1 ◂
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

// H2 ▸ รูปการ์ดข้อเสนอ/แผนย้ายไป pending-view.ts (ใช้ร่วมกับหน้า "รออนุมัติ") ◂
export type PendingFence = View.PendingFence;
export type PendingPlan = View.PendingPlan;
export type PendingPlanStep = View.PendingPlanStep;
export type PendingProposal = View.PendingProposal;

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
  if (!ownAiEnabled()) return null; // H2-R1 (L4) ▸ ปิด = ไม่เปิดกระเป๋าเครดิตให้ร้าน ◂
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
  const quota = ownAiEnabled() ? await creditView(ctx.tenantId).catch(() => null) : null; // H2-R1 (L4) ◂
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
    pendingPlans: await Promise.all(plans.map((p) => toPendingPlan(ctx.tenantId, p))),
  };
}

/** ดึงแผนที่รอยืนยันของบทสนทนา (refresh หลังส่งข้อความทุกครั้ง — LLM อาจเสนอแผนใหม่) */
export async function loadPlansAction(conversationId: string): Promise<PendingPlan[]> {
  const auth = await requireTenant();
  assertAiCan(auth, "ai.chat.send");
  const ctx = convCtxOf(auth);
  const plans = await listPendingPlans(ctx, conversationId);
  return await Promise.all(plans.map((p) => toPendingPlan(ctx.tenantId, p)));
}

/** ดึงข้อเสนอที่รอยืนยันของบทสนทนา (refresh หลังส่งข้อความทุกครั้ง — LLM อาจสร้างใหม่) */
export async function listPendingProposalsAction(conversationId: string): Promise<PendingProposal[]> {
  const auth = await requireTenant();
  assertAiCan(auth, "ai.chat.send");
  const pending = await listPendingProposals(convCtxOf(auth), conversationId);
  return pending.map(toPending);
}

/** `closed` = ไม่สำเร็จและใบ/แผนไม่ได้รออยู่แล้ว (ทำไปแล้ว · หมดอายุ · ล้มเหลว) ⇒ หน้าจอเอาการ์ดออก · ไม่มีช่องนี้ = ยังรออยู่ */
export type ProposalResult = { ok: boolean; note: string; closed?: true; /** H2-R1 (L3) ▸ เปิดร้านอื่นอยู่ — หน้าจอห้ามโหลดใหม่ (จะกลายเป็นรายการของอีกร้าน) */ wrongShop?: true; needsSecondConfirm?: boolean; confirmKind?: ConfirmKind; needsAck?: boolean; warnings?: PendingFence["warnings"] };

/** H2-R1 (L3) ▸ หน้าส่งร้านของการ์ดมาด้วย (`tenantId`): สลับร้านในอีกแท็บแล้ว = บอกให้สลับกลับ การ์ดไม่หาย (ไม่ส่ง closed) · ไม่ส่ง = เดิม · ใช้เทียบเท่านั้น ไม่ใช้เป็นขอบเขต ◂ */
const wrongShop = (auth: Awaited<ReturnType<typeof requireTenant>>, tenantId: string | undefined): { ok: false; note: string; wrongShop: true } | null =>
  tenantId !== undefined && tenantId !== auth.active.tenantId
    ? { ok: false, wrongShop: true, note: "ตอนนี้เปิดร้านอื่นอยู่ รายการนี้เป็นของอีกร้านหนึ่ง — สลับกลับไปร้านเดิมแล้วโหลดหน้านี้ใหม่ ยังไม่มีอะไรถูกทำ" }
    : null;

/** H2-R1 (L8) ▸ ใบ/แผนนี้จบไปแล้วแบบไหน — เฉพาะคนที่มองเห็นใบ · ยังรออยู่/มองไม่เห็น/ไม่พบ = null · ข้อความ = ตัวเดียวกับที่แอปได้ (`endedProposalNote` `endedPlanNote`) ◂ */
async function endedNote(auth: Awaited<ReturnType<typeof requireTenant>>, type: "proposal" | "plan", id: string): Promise<string | null> {
  const tenantId = auth.active.tenantId;
  const status = await endedStatusFor(tenantId, membershipOf(auth), auth.user.id, type, id);
  if (!status) return null;
  // สถานะกับเหตุอ่านพร้อมกัน: ใบที่เพิ่งเปลี่ยนเป็น "ไม่ทราบผล" ระหว่างสองคิวรีต้องไม่ถูกอ่านว่าทำแล้ว
  const db = tenantDb({ tenantId });
  const m = membershipOf(auth);
  if (type === "plan") {
    const p = await db.aiPlan.findFirst({ where: { id }, select: { id: true, conversationId: true, status: true, stepsJson: true } });
    return p && ((await endedPlanNote(tenantId, m, auth.user.id, p)) ?? (status === "EXPIRED" ? EXPIRED_NOTE : null)); // ยัง PENDING แต่เลยเวลา
  }
  const p = await db.aiProposal.findFirst({ where: { id }, select: { id: true, kind: true, conversationId: true, payload: true, status: true, resultNote: true } });
  return p && ((await endedProposalNote(tenantId, m, auth.user.id, p)) ?? (status === "EXPIRED" ? EXPIRED_NOTE : null));
}

/**
 * ยืนยันข้อเสนอ → ลงมือทำจริง (ตรวจสิทธิ์คนกด ภายใน executeProposal)
 * opts.confirm2x = การยืนยันชั้นที่สองของรายการลบ/ยกเลิกถาวร (DESTRUCTIVE)
 */
export async function confirmProposalAction(
  proposalId: string,
  opts?: { confirm2x?: boolean; ackCodes?: string[]; tenantId?: string },
): Promise<ProposalResult> {
  const auth = await requireTenant();
  const other = wrongShop(auth, opts?.tenantId);
  if (other) return other;
  const ctx = { tenantId: auth.active.tenantId };
  try {
    const ended = await endedNote(auth, "proposal", proposalId);
    if (ended && ended !== EXPIRED_NOTE) return { ok: false, note: ended, closed: true }; // เลยเวลา = ให้ executeProposal ปิดใบเป็น EXPIRED เอง
    // K3.5 — id ของคนกด: ประวัติ/บันทึกของโมดูลปลายทางต้องชี้ไปที่คนจริง (บางคำสั่งต้องมีตัวตนถึงทำได้)
    const res = await executeProposal(membershipOf(auth), ctx, proposalId, { confirm2x: opts?.confirm2x, ackCodes: opts?.ackCodes, userId: auth.user.id });
    if (res.ok) wakeOutbox(); // CRM C5.5-fix13 ▸ P-it5-2 sweep: งานของข้อเสนอ (CRM ฯลฯ) commit แล้ว ⇒ ปลุกคิว outbox ◂
    if (res.gone) return { ok: false, note: res.note, closed: true }; // แถวหายไป/มองไม่เห็น = ไม่มีอะไรให้กดแล้ว
    if (!res.ok && !res.needsSecondConfirm && !res.needsAck) {
      const row = await tenantDb(ctx).aiProposal.findFirst({ where: { id: proposalId }, select: { status: true } }).catch(() => undefined); // อ่านไม่ได้ = ยังคืนคำตอบจริง (อาจเป็น "ไม่ทราบผล อย่าสั่งใหม่") ไม่ใช่ "ลองใหม่"
      if (row === null || (row && row.status !== "PENDING")) return { ...res, closed: true };
    }
    return res;
  } catch {
    return { ok: false, note: "ทำรายการไม่สำเร็จชั่วคราว ลองใหม่อีกครั้ง" };
  }
}

/** ACC T7.6 ▸ ยืนยันทั้งชุดข้อเสนอ (ชุดปิดเดือน/แก้ข้อค้นพบ) — แต่ละใบผ่านด่านเดิมของ executeProposal · ผลรวม 1 ข้อความ ◂ */
export async function confirmProposalBatchAction(
  batchId: string,
  opts?: { confirm2x?: boolean; ackCodes?: Record<string, string[]>; tenantId?: string },
): Promise<{ ok: boolean; note: string; wrongShop?: true; needsSecondConfirm?: boolean; items: { id: string; ok: boolean; note: string; skipped?: boolean; needsAck?: boolean; dependencySkipped?: boolean; blockedBy?: number[] }[] }> {
  const auth = await requireTenant();
  const other = wrongShop(auth, opts?.tenantId);
  if (other) return { ...other, items: [] };
  const ctx = { tenantId: auth.active.tenantId };
  try {
    const res = await executeProposalBatch(membershipOf(auth), ctx, String(batchId ?? ""), { confirm2x: opts?.confirm2x, ackCodes: opts?.ackCodes, userId: auth.user.id });
    if (res.items.some((i) => i.ok && !i.skipped)) wakeOutbox();
    return res;
  } catch {
    return { ok: false, note: "ทำรายการไม่สำเร็จชั่วคราว ลองใหม่อีกครั้ง", items: [] };
  }
}

/** ยกเลิกข้อเสนอ (PENDING → REJECTED) */
export async function rejectProposalAction(proposalId: string, opts?: { tenantId?: string }): Promise<ProposalResult> {
  const auth = await requireTenant();
  const other = wrongShop(auth, opts?.tenantId);
  if (other) return other;
  const ended = await endedNote(auth, "proposal", proposalId);
  // เลยเวลาแต่ใบยังรออยู่ = ต้องปิดใบให้ได้จริงก่อนบอกว่าเสนอใหม่ได้ (คนที่ผ่านด่านเวลาไปแล้วอาจกำลังจองใบนี้)
  if (ended && ended !== EXPIRED_NOTE) return { ok: false, note: ended, closed: true };
  const ctx = { tenantId: auth.active.tenantId };
  // CRM C3.4 ▸ ข้อเสนอของ CRM ยกเลิกได้เฉพาะคนที่ยืนยันได้ (addendum ข้อ 9) — ส่งไปประตู CRM พร้อมตัวคนกด (สิทธิ์จาก session) ◂
  const crm = await aiBridges.cancelProposalById(
    ctx.tenantId,
    { userId: auth.user.id, role: auth.active.role, unitAccess: Array.isArray(auth.active.unitAccess) ? (auth.active.unitAccess as string[]) : [], permissions: (auth.active.permissions ?? {}) as Record<string, unknown> },
    proposalId,
  );
  if (crm.handled && !crm.ok && ended) {
    const now = await endedNote(auth, "proposal", proposalId);
    return { ok: false, note: now && now !== EXPIRED_NOTE ? now : crm.note, closed: true };
  }
  if (crm.handled) return { ok: crm.ok, note: crm.ok ? "ยกเลิกข้อเสนอแล้ว" : crm.note };
  const ok = await rejectProposal(convCtxOf(auth), proposalId);
  if (ok) return { ok, note: ended ? "ตีกลับแล้ว รายการนี้หมดอายุไปก่อน ไม่มีอะไรเปลี่ยนในร้าน — ถ้ายังต้องการ ให้เสนอใหม่อีกครั้ง" : "ยกเลิกข้อเสนอแล้ว" };
  const late = await endedNote(auth, "proposal", proposalId); // แพ้ให้อีกคนระหว่างกด
  return late ? { ok, note: late, closed: true } : { ok, note: "ไม่พบรายการนี้ หรือบัญชีของคุณจัดการรายการนี้ไม่ได้" };
}

export type PlanResult = { ok: boolean; note: string; closed?: true; wrongShop?: true; needsSecondConfirm?: boolean; doneCount?: number };

/**
 * ยืนยันแผน → ลงมือทำทุกขั้นต่อเนื่อง (ตรวจสิทธิ์คนกดต่อ step ภายใน executePlan)
 * opts.confirm2x = ยืนยันชั้นที่สองของแผนที่มีรายการลบ/ยกเลิกถาวร (hasDestructive)
 */
export async function confirmPlanAction(
  planId: string,
  opts?: { confirm2x?: boolean; tenantId?: string },
): Promise<PlanResult> {
  const auth = await requireTenant();
  const other = wrongShop(auth, opts?.tenantId);
  if (other) return other;
  const ctx = { tenantId: auth.active.tenantId };
  try {
    const ended = await endedNote(auth, "plan", planId);
    if (ended && ended !== EXPIRED_NOTE) return { ok: false, note: ended, closed: true, doneCount: 0 };
    const res = await executePlan(membershipOf(auth), ctx, planId, { confirm2x: opts?.confirm2x, userId: auth.user.id });
    if (res.doneCount && res.doneCount > 0) wakeOutbox(); // CRM C5.5-fix13 ▸ P-it5-2 sweep ◂
    if (res.gone) return { ok: false, doneCount: 0, note: res.note!, closed: true }; // ไม่พบ/มองไม่เห็น = คำตอบเดียวกันทุกช่อง (ไม่บอกใบ้ว่าแผนมีอยู่)
    if (res.needsSecondConfirm) {
      return { ok: false, needsSecondConfirm: true, note: planConfirmAgainTh(res) };
    }
    if (res.ok) {
      return { ok: true, doneCount: res.doneCount, note: `ทำครบทั้ง ${res.doneCount} ขั้นเรียบร้อยแล้ว` };
    }
    const planRow = await tenantDb(ctx).aiPlan.findFirst({ where: { id: planId }, select: { status: true } }).catch(() => null); // อ่านไม่ได้ = ยังคืนผลจริงของแต่ละขั้น
    const closed = planRow && planRow.status !== "PENDING" ? { closed: true as const } : {};
    // SEC S1.7 ▸ R-S1.7a: ด่านผู้อนุมัติห้องเลขาไม่ยอม (แผนคง PENDING) — แสดงเหตุจริง ไม่ใช่ "ปิดไปแล้ว" ◂
    if (res.note) return { ok: false, doneCount: 0, note: res.note, ...closed };
    // ล้ม/ปิดไปแล้ว — สร้างข้อความไทยจากผลลัพธ์ที่มี
    if (res.results.length === 0) {
      return { ok: false, doneCount: 0, note: (await endedNote(auth, "plan", planId).catch(() => null)) ?? "แผนนี้ถูกดำเนินการหรือปิดไปแล้ว", ...closed };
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
export async function rejectPlanAction(planId: string, opts?: { tenantId?: string }): Promise<PlanResult> {
  const auth = await requireTenant();
  const other = wrongShop(auth, opts?.tenantId);
  if (other) return other;
  const ok = await rejectPlan(convCtxOf(auth), planId);
  if (ok) return { ok, note: "ยกเลิกแผนแล้ว" };
  const ended = await endedNote(auth, "plan", planId);
  return ended ? { ok, note: ended, closed: true } : { ok, note: "ไม่พบแผนนี้ หรือบัญชีของคุณจัดการแผนนี้ไม่ได้" };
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
