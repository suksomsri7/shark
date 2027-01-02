// tasks.ts — แถวงานของ Lekha AI (ใบ W06 · ตาราง LekhaAiTask): 1 คำสั่ง = 1 แถว เป็นที่เก็บเดียวของประวัติ ผล และต้นทุน
//
//   การมองเห็น (คำตอบเจ้าของ 30 ธ.ค.): คนสั่งเห็นของตัวเองทั้งหมด · เจ้าของร้านเห็น "งาน" ของทุกคน (เสนออะไร ใครตัดสิน ผล)
//     🔴 แต่ไม่เห็นข้อความที่พิมพ์ คำตอบ ตัวเลือกถามกลับ และไม่เห็นแม้แต่ว่ามีคำถามเฉย ๆ · ผู้จัดการ/พนักงานเห็นเฉพาะของตัวเอง
//   ข้อความอยู่ 180 วัน แล้วล้าง เหลือแถวสรุป · คนสั่งลบข้อความของตัวเองได้ทุกเมื่อ · ลบตามคำขอลูกค้า = `maskLekhaTaskTextInTx`
//   แถวงานไม่ใช่ชุดฝึก และไฟล์นี้ไม่เรียกที่เก็บชุดฝึกเดิม (ดู consent.ts)
//   ผู้เรียก (เครื่องยนต์คำสั่ง W07) ตรวจแล้วว่าร้านเปิด Lekha AI และคนนี้เป็นสมาชิกร้าน (actor จากด่าน ไม่ใช่จาก body)
import { Prisma, type LekhaAiTask } from "@prisma/client";
import { prisma, tenantDb } from "@/lib/core/db";
import { isMissingTable } from "@/lib/platform/missing-table";
import type { AiMemberActor } from "../actor";
import { lekhaRoomOf, newLekhaRoomId } from "../conversation-owner";
import { hasBannedWord, trainingConsentOf } from "./consent";
import type { LekhaTaskRef } from "./run-context";
import { FOCUS_TYPES, screenPattern, systemCode } from "./screen";

export const TASK_SOURCES = ["TYPE", "SUGGEST", "DICTATION", "CAMERA", "JOB"] as const;
export const TASK_RESULTS = ["ANSWER", "REPORT", "ASK", "PROPOSAL", "REFUSED", "ERROR"] as const;
export const TASK_DECISIONS = ["CONFIRMED", "EDITED", "CANCELLED", "EXPIRED", "PARTIAL"] as const;
export const TEXT_KEEP_DAYS = 180;
export const COMMAND_MAX = 4_000;
const ANSWER_MAX = 20_000;
const FOCUS_MAX = 20;
const LIVE = ["QUEUED", "RUNNING", "WAITING"];
/** ข้อเสนอต่อหนึ่งคำสั่ง */
const PROPOSALS_MAX = 50;

const db = (a: { tenantId: string }) => tenantDb({ tenantId: a.tenantId });
const page = (n: number | undefined) => Math.min(Math.max(1, Math.floor(n ?? 30) || 30), 100);
/** รหัสที่เก็บได้ — ตัวเลขล้วนตั้งแต่ 9 หลัก (มีขีด/จุดคั่นได้) = อาจเป็นเบอร์/เลขบัตร ไม่รับ */
const code = (v: unknown, max = 80): string | null =>
  typeof v === "string" && new RegExp(`^[\\w.:-]{1,${max}}$`).test(v) && (/[A-Za-z]/.test(v) || v.replace(/\D/g, "").length < 9) ? v : null;
const codes = (v: readonly string[] | undefined, max = 50): string[] => [...new Set((v ?? []).filter((x) => code(x) !== null))].slice(0, max);

export type StartTaskInput = {
  command: string;
  clientMessageId?: string;
  source?: (typeof TASK_SOURCES)[number];
  screen?: { route?: string | null; system?: string | null };
  /** ชิ้นที่ชี้ — เก็บชนิด+รหัสเท่านั้น (ช่องอื่น เช่น ชื่อ ถูกตัดทิ้ง) */
  focus?: readonly { type: string; id: string }[];
  app?: { version?: string; platform?: string };
  fileCount?: number;
  /** ห้องเดิมของคนนี้ (สั่งต่อ) — ไม่ส่ง = ออกห้องใหม่ · 🔴 `source: "JOB"` มาจากตัวรันงานอัตโนมัติเท่านั้น ห้ามรับจากแอป */
  roomId?: string;
  messageId?: string;
  jobId?: string;
};

const NO_ROOM = "ไม่พบห้องงานนี้ เริ่มห้องใหม่แล้วสั่งอีกครั้ง";
/** ห้องของงานนี้: ออกใหม่ตามที่มา หรือห้องเดิมที่เป็นของคนนี้ ชนิดตรง และเคยใช้ในร้านนี้จริง — ไม่ใช่ = ปฏิเสธด้วยข้อความเดียว (ไม่บอกว่าห้องมีอยู่) */
async function roomFor(actor: AiMemberActor, source: string, asked: unknown): Promise<string> {
  const kind = source === "JOB" ? "job" : "user";
  if (asked === undefined) return newLekhaRoomId(actor, kind);
  const room = lekhaRoomOf(asked as string);
  const used = room?.kind === kind && room.userId === actor.userId ? await db(actor).lekhaAiTask.findFirst({ where: { userId: actor.userId, roomId: asked as string }, select: { id: true } }) : null;
  if (!used) throw new Error(NO_ROOM);
  return asked as string;
}

/** เปิดแถวงาน — `clientMessageId` เดิมของคนเดิม = แถวและห้องเดิม (created=false) · `roomId` = รหัสห้องที่ใช้เป็น conversationId ของเครื่องมือ (null = แถวก่อนมีชนิดห้อง) */
export async function startTask(actor: AiMemberActor, input: StartTaskInput): Promise<{ id: string; created: boolean; roomId: string | null }> {
  const command = String(input.command ?? "").trim();
  if (!command) throw new Error("พิมพ์คำสั่งก่อนส่ง");
  if (command.length > COMMAND_MAX) throw new Error(`คำสั่งยาวเกิน ${COMMAND_MAX} ตัวอักษร`);
  if (input.clientMessageId !== undefined && code(input.clientMessageId) === null) throw new Error("รหัสกันส่งซ้ำไม่ถูกต้อง");
  const key = input.clientMessageId ?? null;
  const same = () => (key ? db(actor).lekhaAiTask.findFirst({ where: { userId: actor.userId, clientMessageId: key }, select: { id: true, roomId: true } }) : null);
  const had = await same();
  if (had) return { ...had, created: false };
  const source = TASK_SOURCES.includes(input.source as never) ? input.source! : "TYPE";
  const roomId = await roomFor(actor, source, input.roomId);
  const consent = await trainingConsentOf(actor.tenantId);
  const asked = (input.focus ?? []).slice(0, FOCUS_MAX);
  const focus = asked.flatMap((f) => (FOCUS_TYPES.has(f?.type) && code(f?.id) ? [{ type: f.type, id: f.id }] : []));
  const screen = input.screen ? { route: screenPattern(input.screen.route), system: systemCode(input.screen.system) } : undefined;
  // มีบริบทที่ถูกตัดทิ้งเพราะไม่รู้จัก = แถวที่เก็บเล่าไม่ครบว่าคำสั่งนี้แตะอะไร ⇒ ห้ามใช้ฝึก
  const contextKnown = focus.length === (input.focus ?? []).length && (!input.screen?.system || !!screen?.system) && !hasBannedWord(input.screen?.route);
  try {
    const t = await db(actor).lekhaAiTask.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        clientMessageId: key,
        source,
        commandText: command,
        screen,
        focus,
        appVersion: code(input.app?.version, 20),
        platform: code(input.app?.platform, 10),
        fileCount: Math.max(0, Math.floor(input.fileCount ?? 0) || 0),
        roomId,
        messageId: code(input.messageId),
        jobId: code(input.jobId),
        trainingConsent: consent.granted && contextKnown,
        consentVersion: consent.termsVersion,
      },
      select: { id: true },
    });
    return { id: t.id, created: true, roomId };
  } catch (e) {
    const raced = e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" ? await same() : null;
    if (raced) return { ...raced, created: false };
    throw e;
  }
}

/** ขั้นที่กำลังทำ — false = งานจบ/ถูกหยุดแล้ว ผู้เรียกต้องเลิกทำ */
export async function markStep(actor: AiMemberActor, id: string, step: string | null, tool?: string): Promise<boolean> {
  const r = await db(actor).lekhaAiTask.updateMany({
    where: { id, userId: actor.userId, status: { in: LIVE } },
    // ชื่อเครื่องมือที่เก็บไม่ได้ = แถวเล่าไม่ครบว่าทำอะไร ⇒ ห้ามใช้ฝึก
    data: { status: "RUNNING", step: step?.slice(0, 80) ?? null, ...(code(tool) ? { tools: { push: tool! } } : tool ? { trainingConsent: false } : {}) },
  });
  if (r.count) await db(actor).lekhaAiTask.updateMany({ where: { id, startedAt: null }, data: { startedAt: new Date() } });
  return r.count > 0;
}

/**
 * ล็อกแถวงานที่กำลังทำ — ร้าน/คน/ห้องต้องตรง · คืนข้อเสนอที่ผูกไว้แล้ว · null = ไม่ใช่งานนี้ หรือจบ/ถูกหยุด/รอคำตอบอยู่
 *   ถือล็อกจนจบธุรกรรม ⇒ การหยุดและการจบงานแทรกระหว่างสร้างใบกับผูกใบไม่ได้
 */
export async function lockRunningTaskInTx(tx: Pick<Prisma.TransactionClient, "$queryRaw">, task: LekhaTaskRef, roomId: string): Promise<string[] | null> {
  const [t] = await tx.$queryRaw<{ proposalIds: string[] }[]>`SELECT "proposalIds" FROM "LekhaAiTask" WHERE "id" = ${task.taskId} AND "tenantId" = ${task.tenantId} AND "userId" = ${task.userId} AND "roomId" = ${roomId} AND "status" IN ('QUEUED', 'RUNNING') AND "wipedAt" IS NULL FOR UPDATE`;
  return t ? t.proposalIds : null;
}

/** ผูกข้อเสนอกับงานในธุรกรรมของผู้สร้างใบ — ผูกซ้ำ = เท่าเดิม · false = ผูกไม่ได้ (งานไม่ตรง · ใบเป็นของห้องอื่น · เต็มเพดาน) ผู้เรียกต้องยกเลิกทั้งธุรกรรม */
export async function linkProposalInTx(tx: Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">, task: LekhaTaskRef, roomId: string, proposalId: string): Promise<boolean> {
  const ids = await lockRunningTaskInTx(tx, task, roomId);
  if (!ids) return false;
  if (ids.includes(proposalId)) return true;
  if (ids.length >= PROPOSALS_MAX) return false;
  return (await tx.$executeRaw`
    UPDATE "LekhaAiTask" SET "proposalIds" = array_append("proposalIds", ${proposalId}), "updatedAt" = now()
     WHERE "id" = ${task.taskId} AND "tenantId" = ${task.tenantId}
       AND EXISTS (SELECT 1 FROM "AiProposal" p WHERE p."id" = ${proposalId} AND p."tenantId" = ${task.tenantId} AND p."conversationId" = ${roomId})`) === 1;
}

export type TaskUsage = { tier?: string; model?: string; escalateReason?: string; rounds?: number; tokensIn?: number; tokensOut?: number; cacheRead?: number; cacheWrite?: number; costMicroUsd?: number };
export type TaskResult = {
  kind: (typeof TASK_RESULTS)[number];
  answer?: string;
  askOptions?: readonly string[];
  reason?: string;
  proposalIds?: readonly string[];
  caseId?: string;
  systems?: readonly string[];
  money?: boolean;
  usage?: TaskUsage;
};
const n = (v: number | undefined) => Math.min(Math.max(0, Math.floor(v ?? 0) || 0), 2_000_000_000);
type UsageNow = { tier: string | null; model: string | null; escalateReason: string | null; rounds: number; tokensIn: number; tokensOut: number; cacheRead: number; cacheWrite: number; costMicroUsd: number };
/** ประตูโมเดลจดยอดจริงลงแถวเองแล้ว (cost.ts) ⇒ ยอดที่ผู้เรียกส่งมาทำให้ยอดนั้นลดไม่ได้ ไม่งั้นเพดานของร้านคลาย · ช่องที่ไม่ส่ง = คงเดิม */
const usageData = (u: TaskUsage | undefined, now: UsageNow | undefined) => {
  if (!u) return {};
  const up = (k: "rounds" | "tokensIn" | "tokensOut" | "cacheRead" | "cacheWrite" | "costMicroUsd") => Math.max(now?.[k] ?? 0, n(u[k]));
  return {
    tier: code(u.tier, 10) ?? now?.tier ?? null,
    model: code(u.model?.replace(/\//g, ":")) ?? now?.model ?? null,
    escalateReason: code(u.escalateReason) ?? now?.escalateReason ?? null,
    rounds: up("rounds"), tokensIn: up("tokensIn"), tokensOut: up("tokensOut"), cacheRead: up("cacheRead"), cacheWrite: up("cacheWrite"), costMicroUsd: up("costMicroUsd"),
  };
};

/** บันทึกผล — false = งานถูกหยุด/จบไปแล้ว: ไม่เขียนผลทับ (ต้นทุนยังบันทึก เพราะจ่ายไปแล้ว) */
export async function finishTask(actor: AiMemberActor, id: string, r: TaskResult): Promise<boolean> {
  if (!TASK_RESULTS.includes(r.kind)) throw new Error("แบบผลลัพธ์ไม่ถูกต้อง");
  // ข้อเสนอที่อ้างต้องเป็นของร้านนี้
  const ids = codes(r.proposalIds);
  const proposalIds = ids.length ? (await db(actor).aiProposal.findMany({ where: { id: { in: ids } }, select: { id: true } })).map((p) => p.id) : [];
  // ระบบที่แตะ: ที่ผู้เรียกบอก + อนุมานจากเครื่องมือที่จดไว้ · สะสมข้ามรอบ (ถามกลับแล้วตอบ = จบหลายครั้ง) · รหัสที่เก็บไม่ได้หรือเกินเพดาน = แถวเล่าไม่ครบว่าแตะอะไร ⇒ ห้ามใช้ฝึก
  const touched = [...new Set((r.systems ?? []).map((s) => String(s).toUpperCase()))];
  // โหลดตอนใช้: ทะเบียนเครื่องมือลากทุกโมดูล และไฟล์นี้ถูกโหลดในทางลบบัญชี · cron · กลางธุรกรรมลบผู้ติดต่อ (LAI-6.7j)
  const { toolModuleOf, UNMAPPED_TOOL_MODULE } = await import("../tool-access");
  const wrote = await prisma.$transaction(async (tx) => {
    const [cur] = await tx.$queryRaw<({ systems: string[]; tools: string[]; money: boolean; proposalIds: string[] } & UsageNow)[]>`SELECT "systems", "tools", "money", "proposalIds", "tier", "model", "escalateReason", "rounds", "tokensIn", "tokensOut", "cacheRead", "cacheWrite", "costMicroUsd" FROM "LekhaAiTask" WHERE "id" = ${id} AND "tenantId" = ${actor.tenantId} AND "userId" = ${actor.userId} FOR UPDATE`;
    const usage = usageData(r.usage, cur);
    const modules = (cur?.tools ?? []).map(toolModuleOf).filter((m) => m !== null); // null = เครื่องมือกลาง ไม่แตะระบบใด
    const unknown = modules.includes(UNMAPPED_TOOL_MODULE);
    const all = [...new Set([...(cur?.systems ?? []), ...touched, ...modules.filter((m) => m !== UNMAPPED_TOOL_MODULE).map((m) => m.toUpperCase())])];
    const systems = codes(all);
    const done = await tx.lekhaAiTask.updateMany({
      where: { id, tenantId: actor.tenantId, userId: actor.userId, status: { in: LIVE }, wipedAt: null },
      data: {
        ...usage,
        ...(unknown || systems.length < all.length ? { trainingConsent: false } : {}),
        status: r.kind === "ASK" ? "WAITING" : r.kind === "ERROR" ? "FAILED" : "DONE",
        step: null,
        resultKind: r.kind,
        reason: code(r.reason),
        answerText: r.answer?.slice(0, ANSWER_MAX) ?? null,
        askOptions: r.askOptions?.length ? r.askOptions.slice(0, 20).map((x) => String(x).slice(0, 200)) : Prisma.DbNull,
        // จบหลายรอบ: ข้อเสนอรวมกัน และเคยแตะเงินแล้วถือว่าแตะเงินตลอด — รอบหลังที่ไม่บอกต้องไม่ทำให้หาย
        //   ใบที่ผูกไว้ตอนสร้างคงครบเสมอ (ไม่ผ่านตัวกรองรหัส) · ตัดเฉพาะส่วนที่เพิ่มใหม่
        proposalIds: [...new Set([...(cur?.proposalIds ?? []), ...proposalIds])].slice(0, Math.max(PROPOSALS_MAX, cur?.proposalIds.length ?? 0)),
        caseId: code(r.caseId),
        systems,
        money: cur?.money === true || r.money === true,
        finishedAt: r.kind === "ASK" ? null : new Date(),
      },
    });
    if (!done.count && r.usage) await tx.lekhaAiTask.updateMany({ where: { id, tenantId: actor.tenantId, userId: actor.userId }, data: usage });
    return done;
  });
  return wrote.count > 0;
}

/** คนสั่งกดหยุด — true = หยุดได้ (งานยังไม่จบ) */
export async function cancelTask(actor: AiMemberActor, id: string): Promise<boolean> {
  const r = await db(actor).lekhaAiTask.updateMany({ where: { id, userId: actor.userId, status: { in: LIVE } }, data: { status: "CANCELLED", resultKind: "CANCELLED", step: null, finishedAt: new Date() } });
  return r.count > 0;
}

/** ผลการตัดสินข้อเสนอของงานนี้ (ผู้เรียกผ่านด่านอนุมัติแล้ว) — ครั้งแรกเท่านั้น · ไม่ใช่งานที่มีข้อเสนอ = false */
export async function recordDecision(actor: AiMemberActor, id: string, decision: (typeof TASK_DECISIONS)[number]): Promise<boolean> {
  if (!TASK_DECISIONS.includes(decision)) throw new Error("ผลการตัดสินไม่ถูกต้อง");
  const r = await db(actor).lekhaAiTask.updateMany({ where: { id, resultKind: "PROPOSAL", decision: null }, data: { decision, decidedById: actor.userId, decidedAt: new Date() } });
  return r.count > 0;
}

const MINE = { id: true, source: true, screen: true, focus: true, commandText: true, answerText: true, askOptions: true, wipedAt: true, status: true, step: true, resultKind: true, reason: true, money: true, systems: true, proposalIds: true, caseId: true, decision: true, decidedAt: true, undoneAt: true, createdAt: true, finishedAt: true } satisfies Prisma.LekhaAiTaskSelect;
export type MyTask = Pick<LekhaAiTask, keyof typeof MINE>;

/** ประวัติของตัวเอง ใหม่→เก่า · `before` = รหัสงานตัวท้ายของหน้าก่อน */
export async function myTasks(actor: AiMemberActor, opts: { take?: number; before?: string } = {}): Promise<MyTask[]> {
  const cur = opts.before ? await db(actor).lekhaAiTask.findFirst({ where: { id: opts.before, userId: actor.userId }, select: { id: true, createdAt: true } }) : null;
  if (opts.before && !cur) return [];
  return db(actor).lekhaAiTask.findMany({
    where: { userId: actor.userId, ...(cur ? { OR: [{ createdAt: { lt: cur.createdAt } }, { createdAt: cur.createdAt, id: { lt: cur.id } }] } : {}) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: page(opts.take),
    select: MINE,
  });
}
/** งานหนึ่งของตัวเอง — ของคนอื่น/ร้านอื่น = null (รวมเจ้าของร้าน) */
export async function myTask(actor: AiMemberActor, id: string): Promise<MyTask | null> {
  return db(actor).lekhaAiTask.findFirst({ where: { id, userId: actor.userId }, select: MINE });
}

export type ShopWork = { id: string; userId: string; createdAt: Date; systems: string[]; money: boolean; status: string; decision: string | null; decidedById: string | null; decidedAt: Date | null; undoneAt: Date | null; proposals: { id: string; summary: string; status: string }[] };
/** งานของทั้งร้านสำหรับเจ้าของ — เฉพาะคำสั่งที่เกิดข้อเสนอ · ไม่มีข้อความคำสั่ง/คำตอบ/จอ · ไม่ใช่เจ้าของ = null */
export async function shopWork(actor: AiMemberActor, opts: { take?: number; before?: Date } = {}): Promise<ShopWork[] | null> {
  if (actor.membership.role !== "OWNER") return null;
  const rows = await db(actor).lekhaAiTask.findMany({
    where: { resultKind: "PROPOSAL", proposalIds: { isEmpty: false }, ...(opts.before ? { createdAt: { lt: opts.before } } : {}) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: page(opts.take),
    select: { id: true, userId: true, createdAt: true, systems: true, money: true, status: true, decision: true, decidedById: true, decidedAt: true, undoneAt: true, proposalIds: true },
  });
  const ps = await db(actor).aiProposal.findMany({ where: { id: { in: rows.flatMap((r) => r.proposalIds) } }, select: { id: true, summary: true, status: true } });
  const by = new Map(ps.map((p) => [p.id, p]));
  return rows.map(({ proposalIds, ...r }) => ({ ...r, proposals: proposalIds.flatMap((id) => by.get(id) ?? []) }));
}

/** ข้อความทุกช่องของแถว = ว่าง (แถวสรุปและต้นทุนคงอยู่) · 🔴 ทุกทางที่แตะข้อความ/ชิ้นเพราะการลบต้องตั้ง trainingConsent=false ด้วย (รวม SQL ใน maskLekhaTaskTextInTx) — ชิ้นที่ถูกล้างทำให้ตัวกรองมองไม่เห็นว่าเดิมชี้อะไร */
const wiped = () => ({ commandText: null, answerText: null, askOptions: Prisma.DbNull, focus: [], step: null, wipedAt: new Date(), trainingConsent: false });

/** ล้างข้อความของแถวที่ตรงเงื่อนไข — งานที่ยังไม่จบ (เช่นรอคำตอบ) ปิดเป็น CANCELLED ด้วย เพราะไม่มีคำสั่งให้ทำต่อแล้ว */
async function wipeWhere(where: Prisma.LekhaAiTaskWhereInput): Promise<number> {
  const now = new Date();
  const [live, rest] = await prisma.$transaction([
    prisma.lekhaAiTask.updateMany({ where: { AND: [where, { wipedAt: null, status: { in: LIVE } }] }, data: { ...wiped(), status: "CANCELLED", resultKind: "CANCELLED", finishedAt: now } }),
    prisma.lekhaAiTask.updateMany({ where: { AND: [where, { wipedAt: null }] }, data: wiped() }),
  ]);
  return live.count + rest.count;
}

/** คนสั่งลบข้อความของตัวเอง — ระบุรหัส หรือทั้งหมด · งานที่กำลังทำต้องหยุดก่อน (ไม่ลบ) */
export async function wipeMyTasks(actor: AiMemberActor, which: readonly string[] | "all"): Promise<number> {
  return wipeWhere({ tenantId: actor.tenantId, userId: actor.userId, status: { notIn: ["QUEUED", "RUNNING"] }, ...(which === "all" ? {} : { id: { in: [...which] } }) });
}

/** ลบบัญชีผู้ใช้ — ล้างข้อความของคนนี้ทุกร้าน (ผู้เรียก: platform/account-deletion.ts) · ตารางยังไม่มี = 0 · เหตุอื่น = โยน */
export async function wipeTasksOfUser(userId: string): Promise<number> {
  if (!userId) return 0;
  try {
    return await wipeWhere({ userId });
  } catch (e) {
    if (isMissingTable(e, "LekhaAiTask")) return 0;
    throw e;
  }
}

/** งานเบื้องหลัง: ล้างข้อความที่เก็บเกิน 180 วัน ทุกร้าน — ทีละชุดจนหมดหรือครบเพดานรอบ (`capped` = ยังเหลือ) */
export async function sweepTaskTexts(now: Date, opts: { batch?: number; maxBatches?: number; tenantId?: string } = {}): Promise<{ wiped: number; capped: boolean }> {
  const cut = new Date(now.getTime() - TEXT_KEEP_DAYS * 86_400_000);
  const batch = Math.max(1, opts.batch ?? 500);
  let total = 0;
  for (let i = 0; i < (opts.maxBatches ?? 20); i++) {
    const ids = (await prisma.lekhaAiTask.findMany({ where: { wipedAt: null, createdAt: { lt: cut }, ...(opts.tenantId ? { tenantId: opts.tenantId } : {}) }, orderBy: { createdAt: "asc" }, take: batch, select: { id: true } })).map((r) => r.id);
    if (!ids.length) return { wiped: total, capped: false };
    total += await wipeWhere({ id: { in: ids } });
    if (ids.length < batch) return { wiped: total, capped: false };
  }
  return { wiped: total, capped: true };
}

/** ปิดงานที่ยังไม่จบไปพร้อมกับการลบ — ไม่งั้นผลที่มาทีหลัง (`finishTask`) เขียนข้อมูลของเขากลับ */
const CANCEL_LIVE = Prisma.sql`
  "reason" = CASE WHEN "status" = ANY(${LIVE}::text[]) THEN 'privacy_erased' ELSE "reason" END,
  "resultKind" = CASE WHEN "status" = ANY(${LIVE}::text[]) THEN 'CANCELLED' ELSE "resultKind" END,
  "finishedAt" = CASE WHEN "status" = ANY(${LIVE}::text[]) THEN now() ELSE "finishedAt" END,
  "status" = CASE WHEN "status" = ANY(${LIVE}::text[]) THEN 'CANCELLED' ELSE "status" END`;
const focusHas = (ids: readonly string[]) =>
  Prisma.sql`EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof("focus") = 'array' THEN "focus" ELSE '[]'::jsonb END) f WHERE f->>'id' = ANY(${[...ids]}::text[]))`;

/**
 * ลบข้อมูลลูกค้าตามคำขอ (PDPA) ภายในธุรกรรมของผู้เรียก (crm/privacy.ts) — คืนจำนวนแถวที่ข้อความถูกแตะ
 *   • `refs.wipe` (ของเขาคนเดียว: ผู้ติดต่อทั้งสาย · ดีลที่เป็นผู้ติดต่อหลัก): งานที่ชี้ไว้ = เรื่องของเขาแม้ไม่เอ่ยชื่อ ⇒ ล้างข้อความทั้งแถว
 *   • `refs.unflag` (อาจถือร่วมกับคนอื่นที่ยังอยู่: สมาชิก · ตัวตนกลาง Party) + ห้องแชทและการ์ดบอร์ดงานที่ผูกเขา ⇒ **ปลดออกจากชุดฝึกอย่างเดียว** ไม่ล้าง ไม่ยกเลิก
 *   • `tokens` (ชื่อ เบอร์ อีเมล): แถวที่เอ่ยถึง ⇒ แทนคำในคำสั่ง/คำตอบด้วย `mask` · ล้างตัวเลือกถามกลับที่เอ่ยถึง ชิ้นที่ชี้ และขั้นที่ทำ
 *   ทางที่แตะข้อความปิดงานที่ค้างเป็น CANCELLED ด้วย · ตารางยังไม่มี (โค้ดขึ้นก่อน migration) = 0 — ต้องถามก่อน เพราะคำสั่งที่ล้มจะยกเลิกธุรกรรมการลบทั้งก้อน จับทีหลังไม่ช่วย
 */
export async function maskLekhaTaskTextInTx(
  tx: Pick<Prisma.TransactionClient, "$executeRaw" | "$queryRaw">,
  tenantId: string,
  tokens: readonly string[],
  mask: string,
  refs: { wipe?: readonly string[]; unflag?: readonly string[] } = {},
): Promise<number> {
  const wipe = [...(refs.wipe ?? [])], shared = [...(refs.unflag ?? [])];
  let c = 0;
  if (!tenantId || !(tokens.length || wipe.length || shared.length)) return 0;
  const [t] = await tx.$queryRaw<{ ok: boolean }[]>`SELECT to_regclass(${'"LekhaAiTask"'}) IS NOT NULL AS ok`;
  if (!t?.ok) return 0;
  if (wipe.length || shared.length) {
    const linked = await tx.$queryRaw<{ id: string }[]>`
      WITH room AS (
        SELECT v."id" FROM "ChatConversation" v JOIN "ChatContact" k ON k."id" = v."contactId"
         WHERE v."tenantId" = ${tenantId} AND k."tenantId" = ${tenantId} AND (k."partyId" = ANY(${shared}::text[]) OR k."customerId" = ANY(${shared}::text[])))
      SELECT "id" FROM room
      UNION
      SELECT l."cardId" FROM "KanbanCardLink" l WHERE l."tenantId" = ${tenantId} AND (l."linkId" = ANY(${[...wipe, ...shared]}::text[]) OR l."linkId" IN (SELECT "id" FROM room))`;
    await tx.$executeRaw`UPDATE "LekhaAiTask" SET "trainingConsent" = false WHERE "tenantId" = ${tenantId} AND "trainingConsent" AND ${focusHas([...shared, ...linked.map((r) => r.id)])}`;
  }
  if (wipe.length)
    c += Number(await tx.$executeRaw`
      UPDATE "LekhaAiTask" SET "commandText" = NULL, "answerText" = NULL, "askOptions" = NULL, "focus" = '[]'::jsonb, "step" = NULL, "wipedAt" = COALESCE("wipedAt", now()), "trainingConsent" = false, ${CANCEL_LIVE}
       WHERE "tenantId" = ${tenantId} AND ${focusHas(wipe)}`);
  for (const tk of tokens) {
    if (!tk || tk.length < 4) continue;
    const tj = JSON.stringify(tk).slice(1, -1);
    c += Number(await tx.$executeRaw`
      UPDATE "LekhaAiTask" SET "commandText" = replace("commandText", ${tk}, ${mask}), "answerText" = replace("answerText", ${tk}, ${mask}),
             "askOptions" = CASE WHEN strpos("askOptions"::text, ${tj}) > 0 THEN NULL ELSE "askOptions" END, "focus" = '[]'::jsonb, "step" = NULL, "trainingConsent" = false, ${CANCEL_LIVE}
       WHERE "tenantId" = ${tenantId} AND (strpos("commandText", ${tk}) > 0 OR strpos("answerText", ${tk}) > 0 OR strpos("askOptions"::text, ${tj}) > 0 OR strpos("focus"::text, ${tj}) > 0 OR strpos("step", ${tk}) > 0)`);
  }
  return c;
}
