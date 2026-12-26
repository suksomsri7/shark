// rooms.ts — ห้องเลขา = งาน (ใบ S1.4 · สัญญา docs/modules/31-secretary.md §5.4 + §6 · RESOLUTIONS R-K1 R-K6)
//
// 1 ห้อง = 1 งาน: `startRoom` สร้างบทสนทนา (รหัสฝังผู้สร้าง `u~<userId>~…`) + แถว `AiRoom` + ข้อความสั่งงาน + นับงาน 1 ครั้ง
//   ทั้งหมดใน transaction เดียว · ตัวนับ = conditional `updateMany` คำสั่งเดียว (`jobs < limit`) — ห้ามอ่านแล้วค่อยเขียน (COMMON §C.5 · X3)
//   โควตาหมด = ไม่สร้างอะไรเลย (ทั้ง tx ย้อนกลับ) · ยังไม่เรียกโมเดล — คิวงานของห้องอยู่ที่ S1.5
// การมองเห็นห้อง (R-K1) = ผู้เปิดห้อง ∪ สมาชิกห้อง (`AiRoomMember`) — ห้องที่มองไม่เห็น = เหมือนไม่มี (null/false)
// Lekaa FAB (15 พ.ย. เจ้าของสั่ง "Lekaa = งานของใครของมัน") ▸ เจ้าของร้าน (OWNER) ไม่เห็น/ไม่ดูแลห้องของคนอื่นอีกต่อไป · ไม่มีขอบเขต "tenant" แล้ว
//   (ผู้อนุมัติยังเห็นและกดรายการรออนุมัติได้ทางกล่องรออนุมัติ — conversations.ts#canConfirmerSeeConversation) ·
//   `pageContext` = หน้าที่ผู้ใช้เปิดอยู่ตอนสั่ง (page-context.ts · ตรวจสิทธิ์แล้ว) · `hideRoom` = ผู้เปิดห้องปัดลบ (soft delete · hiddenAt) ◂
// สถานะห้องไม่เก็บเป็นคอลัมน์ — คำนวณจาก closedAt + งานที่ค้าง + ข้อเสนอ/แผนที่รออนุมัติ (ลำดับ DONE > RUNNING > WAITING > OPEN)
//
// 🔴 ห้าม import `../service` (วงกลม: service → conversations → …) · ข้อความถึงผู้ใช้เป็นไทย · จาก credit.ts ใช้แค่ `balancePeek` (S1.13 · อ่านอย่างเดียว)
// 🔴 `AiRoom.startedById` = `conversationCreatorOf(conversationId).id` เสมอ (denormalize — ข้อสอบ S1.4 ตรวจ)

// 14 พ.ย. ▸ `startRoom` รับ `attachments` (ตรวจแล้วที่ route) เขียนลงข้อความสั่งงานแรกใน tx เดียวกัน ◂
import type { SecAttachment } from "./attachments";
import type { AiRoom, Prisma } from "@prisma/client";
import { publicNameOf } from "@/lib/core/phone-auth";
import { prisma, tenantDb } from "@/lib/core/db";
import { ownAiEnabled, OWN_AI_OFF_TH } from "@/lib/core/own-ai"; // H1 ◂
import { actorProblem, type AiMemberActor } from "../actor";
import { conversationCreatorOf, newConversationId, type ConvCtx } from "../conversation-owner";
import { balancePeek, LOW_BALANCE_MICRO } from "../credit";
import { resolveProvider } from "../provider";
import { ROOM_JOB_GEN, ROOM_JOB_MAX_GENS } from "./job-gen";
import { failReasonOf, type RoomFailReason } from "./job-errors";
import { countsAsJob, FREE_PACK, monthKeyBangkok, nextResetBangkok, quotaMessage } from "./pack";
import { NOT_SYSTEM_MESSAGE, roomMemberRows, type RoomMemberRow } from "./members";
import { visibleCustomerConversation } from "./customer-context";
import { resolvePageContext, toJson, type PageContextInput } from "./page-context";

export type RoomStatus = "OPEN" | "RUNNING" | "WAITING" | "DONE";

export type RoomCard = {
  id: string;
  conversationId: string;
  title: string;
  status: RoomStatus;
  systems: string[];
  startedById: string;
  startedByName: string;
  memberIds: string[];
  updatedAt: Date;
  closedAt: Date | null;
  unread: boolean;
  /** 17 พ.ย. ▸ งานล่าสุดของห้อง FAILED และยังไม่มีคำตอบเลขาหลังข้อความนั้น (`roomFailedJobs`) */
  failed: boolean;
};

/** 17 พ.ย. ▸ ความล้มของงานล่าสุดในห้อง — ห้องแสดงประกาศ + ปุ่ม "ลองอีกครั้ง" (retryable = ยังขึ้นรุ่นถัดไปได้ · R-Z33) ◂ */
export type RoomFailed = { jobId: string; messageId: string; authorUserId: string | null; error: string; reason: RoomFailReason; at: Date; retryable: boolean };
/** job.error ว่าง (ไม่ควรเกิด) ⇒ ข้อความกลาง */
export const ROOM_FAILED_FALLBACK = "เลขาทำงานนี้ไม่สำเร็จ — ลองอีกครั้งได้เลย";

export type StartRoomInput = {
  instruction: string;
  title?: string;
  systems?: string[];
  context?: { chatConversationId?: string; contactId?: string };
  /** 14 พ.ย. ▸ ไฟล์แนบของคำสั่งแรก (ตรวจแล้วด้วย `resolveAttachmentRefs`) — เขียนลง `AiMessage.attachments` ใน tx เดียวกัน ◂ */
  attachments?: SecAttachment[];
  /** Lekaa FAB ▸ หน้าที่ผู้ใช้เปิดอยู่ (ดิบจากแอป) — ตรวจสิทธิ์/อ่านป้ายใหม่ที่ `resolvePageContext` ก่อนเก็บ · ใช้ไม่ได้ = ไม่เก็บ (ไม่ล้มคำสั่ง) ◂ */
  pageContext?: PageContextInput;
};

export type StartRoomResult =
  | { ok: true; roomId: string; conversationId: string; messageId: string; jobId: string; jobsUsed: number; jobsLimit: number }
  | { ok: false; error: "empty" | "actor" | "quota" | "ai_disabled"; message: string; resetAt?: Date; jobsUsed?: number; jobsLimit?: number };

const TITLE_MAX = 60;
const NEW_ROOM_TITLE = "งานใหม่";
const LIST_TAKE_DEFAULT = 50;
const LIST_TAKE_MAX = 100;
const SYSTEMS_MAX = 20;
const ACTIVE_JOB_STATUSES = ["QUEUED", "RUNNING"];
const MSG_EMPTY = "พิมพ์งานที่อยากให้เลขาช่วยก่อนนะ";
const MSG_BAD_CUSTOMER = "ไม่พบห้องลูกค้าหรือไม่มีสิทธิ์";
const MSG_ACTOR = "เปิดห้องงานได้เฉพาะคนในกิจการที่เข้าสู่ระบบอยู่ — ลองเข้าสู่ระบบใหม่อีกครั้ง";
const MSG_AI_DISABLED = "ผู้ช่วย AI ยังไม่เปิดใช้งานในตอนนี้ — ยังเปิดห้องงานใหม่ไม่ได้ ลองใหม่ภายหลัง";

/** มีผู้ให้บริการโมเดลไหม (เหมือน `service.aiEnabled` — ไฟล์นี้ห้าม import service: วงกลม) */
function aiEnabled(): boolean {
  return resolveProvider() !== null;
}

/**
 * SEC S3a.1-S1 ▸ R-Z9: บทสนทนานี้เป็นห้องเลขาของร้านนี้ไหม — ประตูแชท AI เดิม (`/api/mobile/chat/send` · action เว็บ) ปฏิเสธห้องเลขา
 *   (ห้องเลขาใช้ได้เฉพาะเส้นห้อง: ตัวนับงาน · คิว · ด่านอนุมัติ) · ไม่ดูการมองเห็น (รหัสห้องเดาไม่ได้ · ตอบเหมือนกันทุกคน) ◂
 */
export async function isSecretaryRoomConversation(tenantId: string, conversationId: string | undefined | null): Promise<boolean> {
  const id = typeof conversationId === "string" ? conversationId.trim() : "";
  if (!id || !tenantId) return false;
  return (await tenantDb({ tenantId }).aiRoom.count({ where: { conversationId: id } })) > 0;
}

/** ชื่อห้องจากคำสั่ง — บรรทัดแรกที่มีตัวอักษร (trim) · ยาวเกิน 60 ตัว = ตัดแล้วเติม "…" · ว่าง = "งานใหม่" (pure) */
export function roomTitleFrom(instruction: string): string {
  const raw = typeof instruction === "string" ? instruction : "";
  const first = raw.split(/\r?\n/).map((l) => l.trim()).find((l) => l.length > 0) ?? "";
  if (!first) return NEW_ROOM_TITLE;
  const chars = Array.from(first); // นับเป็นตัวอักษร (ไม่ตัดกลาง surrogate pair)
  return chars.length > TITLE_MAX ? `${chars.slice(0, TITLE_MAX).join("").trimEnd()}…` : first;
}

/** สถานะห้อง (pure) — ปิดแล้ว = DONE > มีงานค้างในคิว = RUNNING > มีข้อเสนอ/แผนรออนุมัติ = WAITING > อื่น ๆ = OPEN */
export function roomStatusOf(x: { closedAt: Date | null; queuedJobs: number; pendingProposals: number; pendingPlans: number }): RoomStatus {
  if (x.closedAt) return "DONE";
  if (x.queuedJobs > 0) return "RUNNING";
  if (x.pendingProposals > 0 || x.pendingPlans > 0) return "WAITING";
  return "OPEN";
}

/** ผู้กระทำที่เปิด/ดูห้องได้ = คนในร้าน (member) ที่ actor ถูกต้องเท่านั้น */
function memberActorOf(ctx: { tenantId: string; actor?: unknown }): AiMemberActor | null {
  if (actorProblem(ctx)) return null;
  const a = ctx.actor as AiMemberActor;
  return a.kind === "member" ? a : null;
}

function cleanSystems(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const x of v) {
    const s = typeof x === "string" ? x.trim().slice(0, 40) : "";
    if (s && !out.includes(s)) out.push(s);
    if (out.length >= SYSTEMS_MAX) break;
  }
  return out;
}

function cleanContext(v: StartRoomInput["context"]): Prisma.InputJsonObject | undefined {
  if (!v || typeof v !== "object") return undefined;
  const out: Record<string, string> = {};
  for (const k of ["chatConversationId", "contactId"] as const) {
    const s = typeof v[k] === "string" ? v[k].trim() : "";
    if (s) out[k] = s.slice(0, 200);
  }
  // S1.22 R-S1.22e ▸ ผู้ติดต่อที่ไม่มีห้องลูกค้ากำกับ = ตรวจสิทธิ์ไม่ได้ ⇒ ทิ้งทั้งก้อน (ไม่เก็บ contactId ลอย ๆ) ◂
  if (!out.chatConversationId) return undefined;
  return out;
}

class QuotaExceeded extends Error {
  constructor() {
    super("job quota exhausted");
  }
}

/**
 * เปิดห้องงานใหม่ + นับงาน 1 ครั้ง (R-K6: ตัวนับงานอยู่ที่นี่ ไม่ใช่ sendMessage · สั่งเพิ่มในห้องเดิมไม่นับ)
 *   ใน `prisma.$transaction` เดียว: (1) แถวตัวนับของเดือน (INSERT … ON CONFLICT DO NOTHING) (2) conditional `updateMany` `jobs < limit`
 *   → count 0 = โควตาหมด ⇒ throw ⇒ ย้อนทั้ง tx (3) AiConversation (4) AiRoom (5) ข้อความ USER (`authorUserId` · รหัสคืนใน `messageId`)
 *   (6) SEC S3a.1-S1 R-Z3: AiRoomJob QUEUED ของข้อความนั้น (`jobId`) · ไม่มีผู้ให้บริการ ⇒ `ai_disabled` (R-Z10) ไม่สร้างอะไร
 *   `now` ฉีดได้ (เดือนไทยของตัวนับ + วันรีเซ็ต)
 */
export async function startRoom(ctx: { tenantId: string; actor: AiMemberActor }, input: StartRoomInput, now: Date = new Date()): Promise<StartRoomResult> {
  const actor = memberActorOf(ctx);
  if (!actor) return { ok: false, error: "actor", message: MSG_ACTOR };
  const instruction = typeof input?.instruction === "string" ? input.instruction.trim() : "";
  if (!instruction) return { ok: false, error: "empty", message: MSG_EMPTY };
  // SEC S3a.1-S1 ▸ R-Z10: ไม่มีผู้ให้บริการ = งานไม่มีใครทำ ⇒ ไม่เปิดห้อง/ไม่นับงาน ◂
  if (!aiEnabled()) return { ok: false, error: "ai_disabled", message: ownAiEnabled() ? MSG_AI_DISABLED : OWN_AI_OFF_TH };

  let conversationId: string;
  try {
    conversationId = newConversationId({ tenantId: ctx.tenantId, actor });
  } catch {
    return { ok: false, error: "actor", message: MSG_ACTOR };
  }
  // denormalize ต้องตรงกับรหัสห้องเสมอ (รหัสคือแหล่งความจริงของ "ผู้สร้าง")
  if (conversationCreatorOf(conversationId)?.id !== actor.userId) return { ok: false, error: "actor", message: MSG_ACTOR };

  const tenantId = ctx.tenantId;
  const month = monthKeyBangkok(now);
  const limit = FREE_PACK.jobsPerMonth;
  const inc = countsAsJob({ kind: "room_new" });
  const title = roomTitleFrom(typeof input.title === "string" && input.title.trim() ? input.title : instruction);
  const systems = cleanSystems(input.systems);
  let contextJson = cleanContext(input.context);
  // S1.22 ▸ ห้องลูกค้าที่แนบมาต้องเป็นของร้านนี้และผู้เปิดห้องมองเห็น (สิทธิ์อ่านแชท + สาขา) — ไม่งั้น throw ไทย · contactId ยึดตามห้องจริง ◂
  if (typeof contextJson?.chatConversationId === "string") {
    const seen = await visibleCustomerConversation(tenantId, { chatConversationId: contextJson.chatConversationId, ...(typeof contextJson.contactId === "string" ? { contactId: contextJson.contactId } : {}) }, actor);
    if (!seen) throw new Error(MSG_BAD_CUSTOMER);
    contextJson = { ...contextJson, ...seen };
  }
  // SEC S1.13 (Q4 · R-K7) ▸ กระเป๋ามีเงิน ⇒ โควตาหมดแล้วนับต่อได้ (ตัวนับเกิน limit ได้ = งานที่จ่ายจากกระเป๋า) ·
  //   อ่านอย่างเดียว (ไม่เปิดกระเป๋า) · ยังเป็น conditional update คำสั่งเดียวใน tx (X3) — แค่เงื่อนไขไม่มี `lt` ◂
  //   R-S1.13h: เกณฑ์ = ยอด ≥ LOW_BALANCE_MICRO ($0.50) ไม่ใช่แค่ > 0 · ยอดอ่านก่อน tx ⇒ คำขอพร้อมกันอาจเกินเป็นชุด (burst) ไม่ใช่แค่ 1 งาน ◂
  const paid = ((await balancePeek(tenantId)) ?? 0) >= LOW_BALANCE_MICRO;
  // Lekaa FAB ▸ อ่านหน้าที่เปิดอยู่ใหม่ด้วยสิทธิ์ของผู้สั่ง (นอก tx · ล้ม = ไม่มีบริบทหน้า ไม่ล้มคำสั่ง) ◂
  const page = input.pageContext ? await resolvePageContext(tenantId, actor, input.pageContext).catch(() => null) : null;

  try {
    const res = await prisma.$transaction(async (tx) => {
      // (1) แถวของเดือน — ON CONFLICT DO NOTHING (เปิดห้องแรกของเดือนพร้อมกันหลายทางไม่ชน unique)
      await tx.aiJobCounter.createMany({ data: [{ tenantId, month, jobs: 0 }], skipDuplicates: true });
      // (2) X3: เงื่อนไข + บวก ในคำสั่งเดียว (แถวถูกล็อกจนจบ tx — ทางที่มาทีหลังเห็นค่าใหม่)
      const got = await tx.aiJobCounter.updateMany({
        where: paid ? { tenantId, month } : { tenantId, month, jobs: { lt: limit } },
        data: { jobs: { increment: inc } },
      });
      if (got.count === 0) throw new QuotaExceeded();
      await tx.aiConversation.create({ data: { id: conversationId, tenantId, title } });
      const room = await tx.aiRoom.create({
        data: { conversationId, tenantId, startedById: actor.userId, title, systems, ...(contextJson ? { contextJson } : {}), ...(page ? { pageContext: toJson(page) } : {}), jobsCounted: inc },
        select: { id: true },
      });
      // S1.9 ▸ คืนรหัสข้อความสั่งงานแรก — งานประจำต่อคิว (`enqueueRoomJob`) ด้วยรหัสนี้ ◂
      const msg = await tx.aiMessage.create({
        data: { tenantId, conversationId, role: "USER", content: instruction, authorUserId: actor.userId, ...(input.attachments?.length ? { attachments: input.attachments } : {}) },
        select: { id: true },
      });
      // SEC S3a.1-S1 ▸ R-Z3: job ของข้อความสั่งงานแรกใน tx เดียวกัน (เหมือน sendRoomMessage) — ไม่มีห้องที่ไม่มีงาน · ผู้เรียกไม่ต้อง enqueue แยก ◂
      const job = await tx.aiRoomJob.create({ data: { tenantId, roomId: room.id, messageId: msg.id, authorUserId: actor.userId }, select: { id: true } });
      const counter = await tx.aiJobCounter.findUnique({ where: { tenantId_month: { tenantId, month } }, select: { jobs: true } });
      return { roomId: room.id, messageId: msg.id, jobId: job.id, jobsUsed: counter?.jobs ?? inc };
    });
    return { ok: true, roomId: res.roomId, conversationId, messageId: res.messageId, jobId: res.jobId, jobsUsed: res.jobsUsed, jobsLimit: limit };
  } catch (e) {
    if (!(e instanceof QuotaExceeded)) throw e;
    const resetAt = nextResetBangkok(now);
    const counter = await prisma.aiJobCounter.findUnique({ where: { tenantId_month: { tenantId, month } }, select: { jobs: true } });
    const used = Math.max(counter?.jobs ?? limit, limit);
    const message = quotaMessage(used, limit, resetAt, now).text ?? "โควตางานเดือนนี้หมดแล้ว";
    return { ok: false, error: "quota", message, resetAt, jobsUsed: counter?.jobs ?? limit, jobsLimit: limit };
  }
}

type StatusCounts = { jobs: Map<string, number>; proposals: Map<string, number>; plans: Map<string, number> };

/** ตัวนับสถานะของหลายห้อง — 3 query รวม (groupBy · ไม่ N+1) */
async function statusCounts(tenantId: string, rooms: { id: string; conversationId: string }[], now: Date): Promise<StatusCounts> {
  const out: StatusCounts = { jobs: new Map(), proposals: new Map(), plans: new Map() };
  if (rooms.length === 0) return out;
  const db = tenantDb({ tenantId });
  const roomIds = rooms.map((r) => r.id);
  const convIds = rooms.map((r) => r.conversationId);
  const [jobs, props, plans] = await Promise.all([
    db.aiRoomJob.groupBy({ by: ["roomId"], where: { roomId: { in: roomIds }, status: { in: ACTIVE_JOB_STATUSES } }, _count: { _all: true } }),
    db.aiProposal.groupBy({ by: ["conversationId"], where: { conversationId: { in: convIds }, status: "PENDING", expiresAt: { gt: now } }, _count: { _all: true } }),
    db.aiPlan.groupBy({ by: ["conversationId"], where: { conversationId: { in: convIds }, status: "PENDING", expiresAt: { gt: now } }, _count: { _all: true } }),
  ]);
  for (const j of jobs) out.jobs.set(j.roomId, j._count._all);
  for (const p of props) out.proposals.set(p.conversationId, p._count._all);
  for (const p of plans) out.plans.set(p.conversationId, p._count._all);
  return out;
}

function statusFrom(c: StatusCounts, r: { id: string; conversationId: string; closedAt: Date | null }): RoomStatus {
  return roomStatusOf({
    closedAt: r.closedAt,
    queuedJobs: c.jobs.get(r.id) ?? 0,
    pendingProposals: c.proposals.get(r.conversationId) ?? 0,
    pendingPlans: c.plans.get(r.conversationId) ?? 0,
  });
}

/**
 * 17 พ.ย. ▸ ห้องที่ "งานล่าสุด" (createdAt ใหม่สุด) จบ FAILED และยังไม่มีคำตอบเลขา (ASSISTANT ไม่ใช่ข้อความระบบ) หลังข้อความสั่งงานของงานนั้น ·
 *   ห้องปิดแล้ว = ไม่นับ (สั่งต่อไม่ได้) · 3 query รวมต่อชุด (ไม่ N+1) · ร้านเดียว (tenantDb) ◂
 */
export async function roomFailedJobs(tenantId: string, rooms: { id: string; conversationId: string; closedAt: Date | null }[]): Promise<Map<string, RoomFailed>> {
  const out = new Map<string, RoomFailed>();
  const open = rooms.filter((r) => !r.closedAt);
  if (open.length === 0) return out;
  const db = tenantDb({ tenantId });
  const latest = await db.aiRoomJob.findMany({
    where: { roomId: { in: open.map((r) => r.id) } },
    orderBy: [{ roomId: "asc" }, { createdAt: "desc" }, { id: "desc" }],
    distinct: ["roomId"],
    select: { id: true, roomId: true, status: true, error: true, messageId: true, authorUserId: true, attempts: true, finishedAt: true, updatedAt: true },
  });
  const failed = latest.filter((j) => j.status === "FAILED");
  if (failed.length === 0) return out;
  const convOf = new Map(open.map((r) => [r.id, r.conversationId]));
  const [msgs, replies] = await Promise.all([
    db.aiMessage.findMany({ where: { id: { in: failed.map((j) => j.messageId) } }, select: { id: true, createdAt: true } }),
    db.aiMessage.groupBy({
      by: ["conversationId"],
      where: { conversationId: { in: [...new Set(failed.map((j) => convOf.get(j.roomId) ?? ""))] }, role: "ASSISTANT", ...NOT_SYSTEM_MESSAGE },
      _max: { createdAt: true },
    }),
  ]);
  const msgAt = new Map(msgs.map((m) => [m.id, m.createdAt]));
  const lastReply = new Map(replies.map((r) => [r.conversationId, r._max.createdAt]));
  for (const j of failed) {
    const at = msgAt.get(j.messageId);
    const reply = lastReply.get(convOf.get(j.roomId) ?? "") ?? null;
    if (at && reply && reply > at) continue; // เลขาตอบหลังข้อความนี้แล้ว (เช่น ทางอื่นตอบ) = ไม่ใช่สถานะล้ม
    out.set(j.roomId, {
      jobId: j.id,
      messageId: j.messageId,
      authorUserId: j.authorUserId ?? null,
      error: (j.error ?? "").trim() || ROOM_FAILED_FALLBACK,
      reason: failReasonOf(j.error),
      at: j.finishedAt ?? j.updatedAt,
      retryable: Math.floor(j.attempts / ROOM_JOB_GEN) + 1 < ROOM_JOB_MAX_GENS,
    });
  }
  return out;
}

/** สถานะของห้อง (ตามรหัสบทสนทนา) จาก DB — ไม่มีห้อง = OPEN */
export async function roomStatus(tenantId: string, conversationId: string, now: Date = new Date()): Promise<RoomStatus> {
  const room = await tenantDb({ tenantId }).aiRoom.findFirst({ where: { conversationId }, select: { id: true, conversationId: true, closedAt: true } });
  if (!room) return "OPEN";
  return statusFrom(await statusCounts(tenantId, [room], now), room);
}

/** ตัวกรองห้องที่ผู้ใช้นี้เห็นในขอบเขต "mine" = เปิดเอง ∪ เป็นสมาชิก */
function mineWhere(userId: string): Prisma.AiRoomWhereInput {
  return { OR: [{ startedById: userId }, { members: { some: { userId } } }] };
}

/** ผู้ใช้นี้เห็นห้องนี้ไหม (R-K1) — ผู้เปิด · สมาชิก (Lekaa FAB: OWNER ไม่เห็นห้องคนอื่นแล้ว) · ห้องที่ปัดลบแล้ว = ไม่เห็น */
function canSeeRoom(actor: AiMemberActor, room: { startedById: string; hiddenAt?: Date | null; members: { userId: string }[] }): boolean {
  if (room.hiddenAt) return false;
  return room.startedById === actor.userId || room.members.some((m) => m.userId === actor.userId);
}

/**
 * รายการห้องงาน — "mine" เสมอ = เปิดเอง ∪ เป็นสมาชิก (Lekaa FAB: `scope:"tenant"` ถูกถอด — ส่งมาก็ได้ "mine" เงียบ ๆ ทุกบทบาท) · ไม่รวมห้องที่ปัดลบ
 *   เรียง updatedAt ใหม่→เก่า · take ≤ 100 (ปริยาย 50) · before = หน้าถัดไป (updatedAt < before) · q = ค้นในชื่อ (ไม่สนตัวพิมพ์)
 *   status กรองด้วยเงื่อนไขใน query (DONE/RUNNING) หรือชุดรหัสห้องที่มีข้อเสนอ/แผนรออนุมัติ (WAITING/OPEN) · สถานะของการ์ด = 3 query รวม
 *   unread = มีคำตอบเลขาใหม่กว่า `AiConversation.lastReadAt` (ค่าเดียวต่อห้อง — ต่อคนรอใบอ่านแล้ว)
 */
export async function listRooms(
  ctx: ConvCtx,
  opts?: { scope?: "mine" | "tenant"; status?: RoomStatus; q?: string; take?: number; before?: Date | { at: Date; id: string } },
): Promise<RoomCard[]> {
  const actor = memberActorOf(ctx);
  if (!actor) return [];
  const db = tenantDb({ tenantId: ctx.tenantId });
  const now = new Date();
  void opts?.scope; // Lekaa FAB: งานของใครของมัน — ไม่มีขอบเขตทั้งร้าน
  const take = Math.min(Math.max(Math.floor(Number(opts?.take) || LIST_TAKE_DEFAULT), 1), LIST_TAKE_MAX);
  const and: Prisma.AiRoomWhereInput[] = [mineWhere(actor.userId), { hiddenAt: null }];
  const q = typeof opts?.q === "string" ? opts.q.trim().slice(0, 100) : "";
  if (q) and.push({ title: { contains: q, mode: "insensitive" } });
  if (opts?.before instanceof Date && !Number.isNaN(opts.before.getTime())) and.push({ updatedAt: { lt: opts.before } });
  // S1.14 R-S1.14g ▸ cursor คู่ (updatedAt, id) ตามลำดับเรียงจริง — ห้องที่ updatedAt เท่ากันไม่หายข้ามหน้า ◂
  else if (opts?.before && !(opts.before instanceof Date) && opts.before.at instanceof Date && !Number.isNaN(opts.before.at.getTime()) && typeof opts.before.id === "string") {
    const { at, id } = opts.before;
    and.push({ OR: [{ updatedAt: { lt: at } }, { updatedAt: at, id: { lt: id } }] });
  }

  const status = opts?.status;
  if (status === "DONE") and.push({ closedAt: { not: null } });
  else if (status) {
    and.push({ closedAt: null });
    const active: Prisma.AiRoomWhereInput = { jobs: { some: { status: { in: ACTIVE_JOB_STATUSES } } } };
    if (status === "RUNNING") and.push(active);
    else {
      // ห้องที่มีข้อเสนอ/แผนรออนุมัติ (ชุดเล็ก: ข้อเสนอหมดอายุใน 24 ชม.)
      const [props, plans] = await Promise.all([
        db.aiProposal.groupBy({ by: ["conversationId"], where: { status: "PENDING", expiresAt: { gt: now } } }),
        db.aiPlan.groupBy({ by: ["conversationId"], where: { status: "PENDING", expiresAt: { gt: now } } }),
      ]);
      const waiting = [...new Set([...props, ...plans].map((r) => r.conversationId))];
      and.push({ NOT: active });
      and.push(status === "WAITING" ? { conversationId: { in: waiting } } : { conversationId: { notIn: waiting } });
    }
  }

  const rows = await db.aiRoom.findMany({
    where: and.length > 0 ? { AND: and } : {},
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take,
    include: { members: { select: { userId: true }, orderBy: { addedAt: "asc" } }, conversation: { select: { lastReadAt: true } } },
  });
  if (rows.length === 0) return [];

  const convIds = rows.map((r) => r.conversationId);
  const starterIds = [...new Set(rows.map((r) => r.startedById))];
  const [counts, users, lastReplies, failedOf] = await Promise.all([
    statusCounts(ctx.tenantId, rows, now),
    prisma.user.findMany({ where: { id: { in: starterIds } }, select: { id: true, name: true, email: true } }),
    db.aiMessage.groupBy({ by: ["conversationId"], where: { conversationId: { in: convIds }, role: "ASSISTANT", ...NOT_SYSTEM_MESSAGE }, _max: { createdAt: true } }), // R-S1.6b: ข้อความระบบไม่นับ unread
    roomFailedJobs(ctx.tenantId, rows), // 17 พ.ย. ▸ การ์ด "ไม่สำเร็จ" ◂
  ]);
  const nameOf = new Map(users.map((u) => [u.id, publicNameOf(u)])); // SEC S3a.1-S2 R-Z34: placeholder ⇒ "สมาชิก" ◂
  const lastReplyOf = new Map(lastReplies.map((m) => [m.conversationId, m._max.createdAt]));

  return rows.map((r) => {
    const last = lastReplyOf.get(r.conversationId) ?? null;
    const readAt = r.conversation?.lastReadAt ?? null;
    return {
      id: r.id,
      conversationId: r.conversationId,
      title: r.title,
      status: statusFrom(counts, r),
      systems: r.systems,
      startedById: r.startedById,
      startedByName: nameOf.get(r.startedById) ?? "สมาชิก",
      memberIds: r.members.map((m) => m.userId),
      updatedAt: r.updatedAt,
      closedAt: r.closedAt,
      unread: last !== null && (readAt === null || last > readAt),
      failed: failedOf.has(r.id),
    };
  });
}

/** ห้องเดียว (มองไม่เห็น / ไม่มี / ร้านอื่น = null) + สถานะ + สมาชิก (S1.6 · ไม่รวมผู้เปิดห้อง · เรียง addedAt) */
export async function getRoom(ctx: ConvCtx, roomId: string): Promise<(AiRoom & { status: RoomStatus; members: RoomMemberRow[] }) | null> {
  const actor = memberActorOf(ctx);
  const id = typeof roomId === "string" ? roomId.trim() : "";
  if (!actor || !id) return null;
  const row = await tenantDb({ tenantId: ctx.tenantId }).aiRoom.findFirst({ where: { id }, include: { members: { select: { userId: true } } } });
  if (!row || !canSeeRoom(actor, row)) return null;
  const { members: _members, ...room } = row;
  void _members;
  const [counts, members] = await Promise.all([statusCounts(ctx.tenantId, [room], new Date()), roomMemberRows(ctx.tenantId, room.id)]);
  return { ...room, status: statusFrom(counts, room), members };
}

/** ห้องที่ผู้ใช้นี้ "ดูแล" ได้ (ปิด/เปลี่ยนชื่อ/ปัดลบ) = ผู้เปิดห้องเท่านั้น (Lekaa FAB: ถอด OWNER) · ไม่เห็น/ไม่ใช่/ปัดลบแล้ว = null */
async function managedRoom(ctx: ConvCtx, roomId: string) {
  const actor = memberActorOf(ctx);
  const id = typeof roomId === "string" ? roomId.trim() : "";
  if (!actor || !id) return null;
  const row = await tenantDb({ tenantId: ctx.tenantId }).aiRoom.findFirst({ where: { id, hiddenAt: null }, select: { id: true, conversationId: true, startedById: true, closedAt: true } });
  if (!row) return null;
  return row.startedById === actor.userId ? row : null;
}

/**
 * Lekaa FAB ▸ ปัดลบห้อง (soft delete) — ผู้เปิดห้องเท่านั้น · ใน tx เดียว: hiddenAt + ปิดห้อง (ถ้ายังเปิด) +
 *   ข้อเสนอ/แผนที่ยังรออนุมัติของห้องนี้ → REJECTED (ผู้อนุมัติไม่เห็นรายการของงานที่ผู้สั่งลบไปแล้ว) · ข้อความ/บันทึก/ตัวนับงานไม่แตะ
 *   ไม่เห็น/ไม่ใช่ผู้เปิด/ลบไปแล้ว = false
 */
export async function hideRoom(ctx: ConvCtx, roomId: string, now: Date = new Date()): Promise<boolean> {
  const row = await managedRoom(ctx, roomId);
  if (!row) return false;
  const tenantId = ctx.tenantId;
  const [r] = await prisma.$transaction([
    prisma.aiRoom.updateMany({ where: { id: row.id, tenantId, hiddenAt: null }, data: { hiddenAt: now, ...(row.closedAt ? {} : { closedAt: now }) } }),
    prisma.aiProposal.updateMany({ where: { tenantId, conversationId: row.conversationId, status: "PENDING" }, data: { status: "REJECTED" } }),
    prisma.aiPlan.updateMany({ where: { tenantId, conversationId: row.conversationId, status: "PENDING" }, data: { status: "REJECTED" } }),
  ]);
  return r.count > 0;
}

/** ปิดห้อง (→ DONE) — ผู้เปิดห้องเท่านั้น (Lekaa FAB) · ปิดอยู่แล้ว = false */
export async function closeRoom(ctx: ConvCtx, roomId: string, now: Date = new Date()): Promise<boolean> {
  const row = await managedRoom(ctx, roomId);
  if (!row) return false;
  const res = await tenantDb({ tenantId: ctx.tenantId }).aiRoom.updateMany({ where: { id: row.id, closedAt: null }, data: { closedAt: now } });
  return res.count > 0;
}

/** เปลี่ยนชื่อห้อง (AiRoom + AiConversation) — ผู้เปิดห้องเท่านั้น (Lekaa FAB) · ชื่อว่าง = false · ≤ 60 ตัว */
export async function renameRoom(ctx: ConvCtx, roomId: string, title: string): Promise<boolean> {
  const clean = typeof title === "string" && title.trim() ? roomTitleFrom(title) : "";
  if (!clean) return false;
  const row = await managedRoom(ctx, roomId);
  if (!row) return false;
  const tenantId = ctx.tenantId;
  const [r] = await prisma.$transaction([
    prisma.aiRoom.updateMany({ where: { id: row.id, tenantId }, data: { title: clean } }),
    prisma.aiConversation.updateMany({ where: { id: row.conversationId, tenantId }, data: { title: clean } }),
  ]);
  return r.count > 0;
}

// ─── SEC S3a.1-S2 ▸ R-Z32 (RC2 MINOR-1 · Q3): ตาข่ายกันห้อง/ข้อความซ้ำเมื่อกุญแจ cmid ถูกคืนหลังสร้างแล้ว (rememberFailed) ───
export const DUPLICATE_WINDOW_MS = 10 * 60_000;

/**
 * ห้องที่ผู้ใช้นี้เพิ่งเปิด (≤ 10 นาที) ที่ข้อความ USER แรกเท่ากับคำสั่งนี้ (trim) — มี = ห้องเดิม (ไม่เปิดห้องที่ 2 · ไม่นับงานซ้ำ) · ไม่มี = null
 *   ใช้เฉพาะเมื่อมี clientMessageId และ claim ได้ `first:true` (ผู้เรียกตัดสิน)
 */
export async function recentDuplicateRoom(tenantId: string, userId: string, instruction: string, now: Date = new Date()): Promise<{ roomId: string; conversationId: string } | null> {
  const text = typeof instruction === "string" ? instruction.trim() : "";
  if (!tenantId || !userId || !text) return null;
  const rooms = await tenantDb({ tenantId }).aiRoom.findMany({
    where: { startedById: userId, hiddenAt: null, createdAt: { gte: new Date(now.getTime() - DUPLICATE_WINDOW_MS) } },
    orderBy: { createdAt: "desc" },
    take: 10,
    select: { id: true, conversationId: true },
  });
  for (const r of rooms) {
    const first = await tenantDb({ tenantId }).aiMessage.findFirst({
      where: { conversationId: r.conversationId, role: "USER" },
      orderBy: { createdAt: "asc" },
      select: { content: true },
    });
    if (first?.content === text) return { roomId: r.id, conversationId: r.conversationId };
  }
  return null;
}

/** ข้อความ USER เดียวกันของผู้ใช้นี้ในห้องเดียวกัน ≤ 10 นาที (ส่งซ้ำหลังกุญแจถูกคืน) — มี = {messageId, jobId} ของครั้งแรก · ไม่มี = null */
export async function recentDuplicateMessage(tenantId: string, roomId: string, userId: string, text: string, now: Date = new Date()): Promise<{ messageId: string; jobId: string | null } | null> {
  const body = typeof text === "string" ? text.trim() : "";
  if (!tenantId || !roomId || !userId || !body) return null;
  const room = await tenantDb({ tenantId }).aiRoom.findFirst({ where: { id: roomId }, select: { conversationId: true } });
  if (!room) return null;
  const msg = await tenantDb({ tenantId }).aiMessage.findFirst({
    where: { conversationId: room.conversationId, role: "USER", authorUserId: userId, content: body, createdAt: { gte: new Date(now.getTime() - DUPLICATE_WINDOW_MS) } },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  if (!msg) return null;
  const job = await tenantDb({ tenantId }).aiRoomJob.findFirst({ where: { messageId: msg.id, roomId }, select: { id: true } });
  return { messageId: msg.id, jobId: job?.id ?? null };
}
