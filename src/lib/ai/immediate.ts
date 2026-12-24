// immediate.ts — ตัวลงมือ "ให้ AI ทำทันที" (native B2d + B2-R3 · CONTRACT 8.6 · ใบงาน B2 ข้อ 3.3 3.6)
//
// ผู้เรียกมีรายเดียว = ทาง OAuth ของ MCP (`mcp/server.ts` handleOAuthRpc) · คีย์ API / แชทของเรา / แผนหลายขั้น ไม่มีทางมาถึงที่นี่ (fitness F13.46)
// เปิดสี่ชั้น ขาดชั้นใด = ข้อเสนอตามเดิม: (1) env `LEKHA_MCP_IMMEDIATE=1` + โมดูลผ่านผู้ตรวจ (2) ร้านอยู่ในรายชื่อที่แพลตฟอร์มอนุญาต
//   (3) เจ้าของร้านเปิดสวิตช์ของระบบ (4) คนที่เชื่อมเปิดของการเชื่อมตัวเอง
// ทางเดิน: เครื่องมือสร้างข้อเสนอตามปกติ 1 ใบ → `act` ตรวจครบ → `executeProposal` เดิมทุกด่าน โดยจุดจองตรวจสวิตช์สดในธุรกรรมเดียวกัน
// 🔴 ข้อใดไม่ผ่าน ตรวจไม่ได้ หรือโยน error = ใบคง PENDING ให้คนยืนยันตามเดิม (คืน null) · ไม่มีการตัดสินจากข้อความใด ๆ ในข้อเสนอ
import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma, tenantDb } from "@/lib/core/db";
import { allowedImmediateSystems } from "@/lib/core/immediate-shops";
import { logOps } from "@/lib/core/ops";
import { checkRateLimitDbMany } from "@/lib/core/rate-limit-db";
import { appOpsOf, meetsAppRequirements, type AppOp } from "@/lib/api/app-access";
import { loadAppModule } from "@/lib/api/app-modules";
import { canonical, inputHashOf, withImmediateTicket, type ImmediateTicket } from "@/lib/api/immediate-ticket";
import type { ApiOp } from "@/lib/api/op";
import { ApiError } from "@/lib/api/respond";
import { declaredAtOnce, tierOf, type RiskTable } from "@/lib/api/risk";
import { validateOpInput } from "@/lib/api/run";
import { KANBAN_OPS } from "@/lib/modules/kanban/api/registry";
import { KANBAN_RISK } from "@/lib/modules/kanban/api/risk-tiers";
import { knownConnection } from "@/lib/oauth/config";
import type { OAuthPrincipal } from "@/lib/oauth/grants";
import { lockLiveSwitches, type LiveSwitches } from "@/lib/oauth/immediate";
import { closeLanded } from "./immediate-outcome";
import { kanbanRiskCleared } from "./kanban-risk-state";
import { executeProposal } from "./proposals";
import { requestKey, toolCallRowId } from "./tool-call-key";

type Obj = Record<string, unknown>;

/** 🔴 รุ่นแรกมีแค่สองคำสั่ง — คำสั่งที่ไม่มีในนี้ทำทันทีไม่ได้ แม้ตารางชั้นจะประกาศ `immediate` · เพิ่มคำสั่ง = เพิ่มตัวหาหลักฐานใน immediate-outcome.ts ด้วย */
const MODULE = "kanban";
const TABLE: RiskTable = KANBAN_RISK;
const RUNNERS: readonly string[] = ["cards.create", "cards.move"];

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** ยิงซ้ำด้วยคำขอเดิมภายในเวลานี้ = ใบเดิม (มี `idempotency_key` = ใบเดิมเสมอ) */
const REPEAT_WINDOW_MS = 2 * MINUTE;
const TICKET_MS = 30_000;
const KEY_MAX = 200;
const TWIN_NOTE = "ทำไปแล้วจากคำขอเดียวกัน";

/** เพดาน — เกินหรือนับไม่ได้ = ข้อเสนอ · ถังนับความพยายาม (หน้าต่างคงที่) + นับงานจริงย้อนหลังแบบเลื่อนตอนจอง */
export const immediateLimits = (w: { tenantId: string; grantId: string }) => [
  { key: `mcpauto:g:${w.grantId}:m`, limit: 20, windowMs: MINUTE },
  { key: `mcpauto:g:${w.grantId}:d`, limit: 200, windowMs: DAY },
  { key: `mcpauto:t:${w.tenantId}:d`, limit: 500, windowMs: DAY },
];

const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const sha = (s: string): string => createHash("sha256").update(s).digest("hex");
const kindOf = (opId: string): string => `${MODULE}.${opId}`;

/** คำสั่งของเครื่องมือนี้ที่ระบบพร้อมให้ทำทันที (ยังไม่ดูร้านและสวิตช์) */
function readyOp(tool: string): ApiOp | null {
  if (process.env.LEKHA_MCP_IMMEDIATE !== "1") return null;
  const op = KANBAN_OPS.find((o) => o.tool?.name === tool);
  return op && RUNNERS.includes(op.id) && declaredAtOnce(TABLE, op) ? op : null;
}

const switches = (tx: Prisma.TransactionClient, p: OAuthPrincipal, systemId?: string): Promise<LiveSwitches | null> =>
  lockLiveSwitches(tx, { tenantId: p.tenantId, grantId: p.grantId, userId: p.userId, module: MODULE, ...(systemId ? { systemId } : {}) });
const live = (p: OAuthPrincipal, systemId?: string): Promise<LiveSwitches | null> => prisma.$transaction((tx) => switches(tx, p, systemId));

export type ImmediateReply = { text: string; structured: Obj; isError: boolean };
export type ImmediatePlan = {
  /** ปฏิเสธก่อนรันเครื่องมือ (กุญแจผิดรูป · กุญแจเดิมเนื้อต่าง) */
  refuse?: { code: string; message: string };
  /** อาร์กิวเมนต์ที่ส่งให้เครื่องมือ (ตัด `idempotency_key` ของชั้นนี้ออกแล้ว) */
  args: Obj;
  /** กุญแจของแถวข้อเสนอ — คำขอเดิม = แถวเดิม */
  key: string | null;
  act: ((proposalId: string) => Promise<ImmediateReply | null>) | null;
};

/** เตรียมก่อนรันเครื่องมือ · null = เครื่องมือ/ร้านนี้ยังไม่มีฟีเจอร์ (ทางเดิมทุกไบต์) · ไม่โยน */
export async function planImmediate(p: OAuthPrincipal, tool: string, rawArgs: Obj, conversationId: string): Promise<ImmediatePlan | null> {
  const op = readyOp(tool);
  if (!op || !p.propose) return null;
  try {
    if ((await allowedImmediateSystems(prisma, p.tenantId, MODULE)).length === 0) return null;
    const { idempotency_key: given, ...args } = rawArgs;
    const off: ImmediatePlan = { args, key: null, act: null };
    if (given !== undefined && (typeof given !== "string" || !given.trim() || given.length > KEY_MAX)) {
      return { ...off, refuse: { code: "invalid_arguments", message: `idempotency_key ต้องเป็นข้อความ 1–${KEY_MAX} ตัวอักษร` } };
    }
    const print = sha(canonical([tool, args])).slice(0, 40);
    const rowId = (kind: string, key: string) => toolCallRowId("tc", [p.tenantId, conversationId, key, kind]);
    const on = (await live(p)) !== null;
    if (typeof given === "string") {
      const base = `k:${sha(`${p.grantId}\u0000${given}`)}`;
      const ids = RUNNERS.map((id) => rowId(kindOf(id), base));
      const used = await tenantDb({ tenantId: p.tenantId }).aiProposal.findFirst({ where: { id: { in: ids } }, select: { payload: true } });
      if (used && (isObj(used.payload) ? used.payload._request : null) !== print) {
        return { ...off, refuse: { code: "idempotency_conflict", message: "idempotency_key นี้ใช้กับคำขออื่นไปแล้ว — คำขอใหม่ต้องใช้กุญแจใหม่ (This idempotency_key was already used with different arguments.)" } };
      }
      const act = (id: string) => guarded(p, op, id, () => (on ? attempt(p, op, conversationId, id, null) : settled(p, id)));
      return { args, key: requestKey({ id: rowId(kindOf(op.id), base), print, reuse: false }), act };
    }
    if (!on) return off;
    const startedAt = new Date();
    const id = await sameRequest(p, op, conversationId, print, rowId);
    return { args, key: requestKey({ id, print, reuse: true }), act: (x) => guarded(p, op, x, () => attempt(p, op, conversationId, x, { print, since: startedAt })) };
  } catch (e) {
    await report(p, op, e);
    // ตรวจไม่ได้ = ทางเดิม · กุญแจที่ส่งมาตัดทิ้งไม่ได้เงียบ ๆ (จะกลายเป็นทำซ้ำได้) ⇒ บอกให้ลองใหม่
    return Object.hasOwn(rawArgs, "idempotency_key") ? { args: rawArgs, key: null, act: null, refuse: { code: "temporarily_unavailable", message: "ตรวจคำขอเดิมไม่ได้ชั่วคราว — ลองใหม่ด้วย idempotency_key เดิม" } } : null;
  }
}

const report = (p: OAuthPrincipal, op: ApiOp, e: unknown) =>
  logOps("WARN", "ai.immediate", `ทำทันทีไม่ได้ — คงเป็นข้อเสนอ (${op.id})`, { tenantId: p.tenantId, detail: e instanceof Error ? `${e.name}: ${e.message}`.slice(0, 300) : typeof e }).catch(() => undefined);

async function guarded(p: OAuthPrincipal, op: ApiOp, id: string, fn: () => Promise<ImmediateReply | null>): Promise<ImmediateReply | null> {
  try {
    return await fn();
  } catch (e) {
    await report(p, op, e);
    return settled(p, id).catch(() => null);
  }
}

/** รหัสแถวของคำขอที่ไม่มีกุญแจ: คำขอเดิมที่ยังรอ หรือเพิ่งทำใน 2 นาที = แถวนั้น · เว้นแต่ผลของมันถูกย้ายไปที่อื่นแล้ว (ก→ข→ก→ข = คำขอใหม่จริง) */
async function sameRequest(p: OAuthPrincipal, op: ApiOp, conversationId: string, print: string, rowId: (kind: string, key: string) => string): Promise<string> {
  const now = new Date();
  const since = new Date(now.getTime() - REPEAT_WINDOW_MS);
  const recent = await tenantDb({ tenantId: p.tenantId }).aiProposal.findFirst({
    where: {
      conversationId, kind: kindOf(op.id), payload: { path: ["_request"], equals: print },
      OR: [{ status: "PENDING", expiresAt: { gt: now } }, { executedAt: { gt: since } }, { createdAt: { gt: since } }],
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true, status: true, kind: true, payload: true },
  });
  if (recent && !(recent.status === "EXECUTED" && (await movedElsewhere(p.tenantId, recent)))) return recent.id;
  return rowId(kindOf(op.id), `w:${print}:${recent ? `after:${recent.id}` : Math.floor(now.getTime() / REPEAT_WINDOW_MS)}`);
}

/** การ์ดที่ใบนี้ย้ายไว้ ตอนนี้อยู่คอลัมน์อื่นแล้วไหม */
async function movedElsewhere(tenantId: string, row: { kind: string; payload: unknown }): Promise<boolean> {
  if (row.kind !== kindOf("cards.move")) return false;
  const payload = isObj(row.payload) ? row.payload : {};
  const [params, input] = [isObj(payload.params) ? payload.params : {}, isObj(payload.input) ? payload.input : {}];
  const card = typeof params.id === "string" ? await prisma.kanbanCard.findFirst({ where: { id: params.id, tenantId }, select: { columnId: true } }) : null;
  return card?.columnId !== input.toColumnId;
}

async function attempt(p: OAuthPrincipal, op: ApiOp, conversationId: string, proposalId: string, repeat: { print: string; since: Date } | null): Promise<ImmediateReply | null> {
  const row = await tenantDb({ tenantId: p.tenantId }).aiProposal.findFirst({ where: { id: proposalId } });
  if (!row) return null;
  if (row.status !== "PENDING") return settled(p, proposalId);
  const payload = isObj(row.payload) ? row.payload : {};
  const systemId = typeof payload.systemId === "string" ? payload.systemId : "";
  if (row.conversationId !== conversationId || row.risk !== "NORMAL" || row.kind !== kindOf(op.id) || payload.opId !== op.id || !systemId) return null;

  const parsed = validateOpInput(op, payload.input);
  if (!parsed.ok) return null;
  const input = isObj(parsed.input) ? parsed.input : {};
  const params = Object.fromEntries(Object.entries(isObj(payload.params) ? payload.params : {}).filter((e): e is [string, string] => typeof e[1] === "string"));
  const app = await loadAppModule(MODULE);
  const appOp: AppOp | undefined = app ? appOpsOf(app).find((o) => o.id === op.id) : undefined;
  if (!appOp) return null;
  const at = { tenantId: p.tenantId, systemId, userId: p.userId };
  const allowed = async (i: unknown, db?: Prisma.TransactionClient) => readyOp(op.tool!.name) === op && tierOf(op, { input: i, cleared: await kanbanRiskCleared(at, op.id, params, isObj(i) ? i : {}, db) }) === 2;
  if (!(await allowed(input))) return null;

  const before = await live(p, systemId);
  if (!before) return null;
  // นับก่อนลงมือ · `count` ไม่มีค่า = ตัวนับล่ม (ตัวจำกัดนี้ปล่อยผ่านเมื่อฐานล้ม) ⇒ ไม่ทำ
  const limits = immediateLimits(p);
  const counts = await checkRateLimitDbMany(limits, { chain: true });
  if (!counts.every((c) => c.ok && typeof c.count === "number")) return null;

  const same = (now: LiveSwitches | null): boolean => now !== null && canonical(now.membership) === canonical(before.membership);
  const mine = { id: row.id, tenantId: p.tenantId };
  const known = knownConnection({ clientId: p.clientId, redirectHost: before.redirectHost });
  const ticket: ImmediateTicket = {
    module: MODULE, opId: op.id, tenantId: p.tenantId, systemId, userId: p.userId, proposalId: row.id,
    grantId: p.grantId, clientName: p.clientName, clientHost: before.redirectHost, clientKnown: known,
    inputHash: inputHashOf(params, input), expiresAt: Date.now() + TICKET_MS, op: appOp,
    check: async (ctx) => {
      if (!meetsAppRequirements(ctx.actor, appOp)) throw new ApiError(403, "scope_missing", "ไม่มีสิทธิ์ทำรายการนี้", "The person does not have the permission required for this operation.");
      await appOp.beforeRun?.(ctx);
      if (!(await allowed(ctx.input))) throw new ApiError(409, "state_conflict", "รายการนี้ต้องให้คนยืนยันก่อน", "A person must confirm this operation.");
    },
    // ในธุรกรรมของการลงมือ: สวิตช์ปิดหลังจอง · กฎ/เว็บฮุคเพิ่งเปิด · การ์ดหรือคอลัมน์เพิ่งเปลี่ยน = ไม่เขียน
    recheckInTx: async (tx) => same(await switches(tx, p, systemId)) && (await allowed(input, tx)),
  };
  const done = await executeProposal(before.membership, { tenantId: p.tenantId }, row.id, {
    userId: p.userId,
    auto: {
      /** จอง + ตรวจสวิตช์ สมาชิกภาพ การเชื่อม และร้าน สดในธุรกรรมเดียวกัน — สิทธิ์ต่างจากที่ด่านข้างบนใช้ตรวจ = ไม่จอง */
      claim: () =>
        prisma.$transaction(async (tx) => {
          if (!same(await switches(tx, p, systemId))) return false;
          for (const l of limits) {
            const by = l.key.startsWith("mcpauto:g:") ? { autoGrantId: p.grantId } : { autoGrantId: { not: null } };
            if ((await tx.aiProposal.count({ where: { tenantId: p.tenantId, ...by, executedAt: { gt: new Date(Date.now() - l.windowMs) } } })) >= l.limit) return false;
          }
          // คำขอเดิมที่ไม่มีกุญแจ ซึ่งแถวอื่นเพิ่งลงมือไประหว่างที่คำขอนี้กำลังเตรียม
          if (repeat && (await tx.aiProposal.count({ where: { tenantId: p.tenantId, id: { not: row.id }, autoGrantId: p.grantId, status: "EXECUTED", payload: { path: ["_request"], equals: repeat.print }, executedAt: { gte: repeat.since } } })) > 0) return false;
          const won = await tx.aiProposal.updateMany({ where: { ...mine, status: "PENDING" }, data: { status: "EXECUTED", executedAt: new Date(), autoGrantId: p.grantId, autoClientName: `${p.clientName} · ${before.redirectHost}`.slice(0, 200) } });
          if (won.count !== 1) return false;
          // ใบคู่แฝดของการเชื่อมนี้ที่ยังรอคน (เนื้อเดียวกัน) ปิดไปพร้อมกัน — ไม่งั้นคนกดทีหลังได้ผลสองครั้ง
          await tx.$executeRaw`
            UPDATE "AiProposal" t SET "status" = 'EXPIRED', "resultNote" = ${TWIN_NOTE}
              FROM "AiProposal" m
             WHERE m."id" = ${row.id} AND t."tenantId" = m."tenantId" AND t."conversationId" = m."conversationId" AND t."kind" = m."kind"
               AND t."id" <> m."id" AND t."status" = 'PENDING' AND (t."payload" - '_request') = (m."payload" - '_request')`;
          return true;
        }),
      run: (fn) => withImmediateTicket(ticket, fn),
      /** ปฏิเสธก่อนเขียนอะไร = คืนใบให้คนยืนยัน · เขียนไปแล้ว (ดูจากหลักฐานในฐาน) = สำเร็จ · นอกนั้น = ไม่ทราบผล */
      recover: async () => {
        if (!ticket.used || ticket.refused === true) {
          const back = await prisma.aiProposal.updateMany({ where: { ...mine, status: "EXECUTED", autoGrantId: p.grantId }, data: { status: "PENDING", executedAt: null, autoGrantId: null, autoClientName: null } });
          if (back.count === 1) return "released";
        }
        return (await closeLanded({ ...row, executedAt: new Date() }, p.userId)) ? "landed" : null;
      },
    },
  });
  if (!done.ok) return settled(p, row.id);
  return doneReply(row.id, false, await entityOf(p.tenantId, row.id));
}

async function entityOf(tenantId: string, proposalId: string): Promise<{ type: string; id: string } | null> {
  const a = await tenantDb({ tenantId }).aiActionLog.findFirst({ where: { proposalId }, select: { entityType: true, entityId: true } }).catch(() => null);
  return a?.entityType && a.entityId ? { type: a.entityType, id: a.entityId } : null;
}

/** 🔴 ไม่ส่งข้อความผลหรือชื่อเดิมกลับ — ชื่อการ์ดอาจมีข้อมูลที่แอปนี้ไม่ได้รับอนุญาตให้เห็น */
function doneReply(actionId: string, repeated: boolean, entity: { type: string; id: string } | null): ImmediateReply {
  return {
    text: repeated
      ? "คำขอเดิมนี้ทำไปแล้ว ไม่ได้ทำซ้ำ (This exact request was already done; nothing was done again. To do it again on purpose, send a new idempotency_key.)"
      : "ทำแล้ว — คนที่เชื่อมแอปนี้และเจ้าของร้านเปิดให้ทำทันทีไว้ (Done at once; no confirmation is needed.)",
    structured: { done: true, actionId, ...(repeated ? { alreadyDone: true } : {}), ...(entity ? { entity } : {}) },
    isError: false,
  };
}

/** ใบที่ไม่ได้รออยู่แล้ว → คำตอบตามจริง · ยังรอ = null (ตอบแบบข้อเสนอเดิม) */
async function settled(p: OAuthPrincipal, proposalId: string): Promise<ImmediateReply | null> {
  const row = await tenantDb({ tenantId: p.tenantId }).aiProposal.findFirst({ where: { id: proposalId }, select: { status: true, resultNote: true, kind: true, payload: true } });
  if (!row || row.status === "PENDING") return null;
  if (row.status === "EXECUTED") {
    if (row.resultNote === null) return { text: "คำขอเดิมนี้กำลังทำอยู่ — ตรวจที่รายการจริงก่อนสั่งใหม่ (The same request is still being processed. Check the record before trying again.)", structured: { done: false, inProgress: true, actionId: proposalId }, isError: false };
    if (!(await movedElsewhere(p.tenantId, row))) return doneReply(proposalId, true, await entityOf(p.tenantId, proposalId));
    return { text: "คำขอเดิมนี้ทำไปแล้ว แต่ตอนนี้การ์ดอยู่คอลัมน์อื่น — ไม่ได้ย้ายซ้ำ สั่งใหม่ให้ส่ง idempotency_key ใหม่ (It was done before, but the card has been moved since. Nothing was done now.)", structured: { done: false, alreadyDone: true, changedSince: true, actionId: proposalId }, isError: false };
  }
  // ใบนี้ถูกปิดเพราะใบเนื้อเดียวกันของการเชื่อมนี้เพิ่งทำไป (แข่งกันด้วยกุญแจต่างกัน) — ไม่ใช่การปฏิเสธ แอปต้องไม่ลองใหม่เอง
  if (row.status === "EXPIRED" && row.resultNote === TWIN_NOTE) {
    return { text: "คำขอเนื้อเดียวกันเพิ่งทำไปแล้ว ครั้งนี้จึงไม่ได้ทำซ้ำ — ถ้าตั้งใจทำอีกครั้งให้ส่ง idempotency_key ใหม่ (An identical request was just done; this one was not done again. Only if you mean to repeat it, send a new idempotency_key.)", structured: { done: false, duplicate: true, actionId: proposalId }, isError: false };
  }
  const why = row.status === "FAILED" ? "ลงมือแล้วไม่สำเร็จหรือไม่ทราบผล — ตรวจที่รายการจริงก่อนสั่งใหม่ (It failed or the result is unknown. Check the record before trying again.)" : "คำขอเดิมนี้ถูกปฏิเสธหรือหมดอายุแล้ว (The same request was declined or has expired.)";
  return { text: `${why} · สั่งใหม่ให้ส่ง idempotency_key ใหม่`, structured: { done: false, status: row.status, actionId: proposalId }, isError: true };
}

const AT_ONCE_NOTE =
  " [This connection may do this at once when the change is small, can be undone and reaches nobody outside the board; otherwise it only creates a proposal a person confirms in the Leka mobile app (Approvals). `done: true` in the answer means it happened. When you retry the same request, send the same idempotency_key.]";
export const AT_ONCE_INSTRUCTION =
  "This connection may do a few small, reversible changes at once; those tools say so. Trust only `done: true` in the answer: anything else is a proposal that still waits for a person.";
const KEY_PROPERTY = { type: "string", minLength: 1, maxLength: KEY_MAX, description: "Any unique text for this request. Sending the same value again returns the first result instead of doing it twice; use a new value for a new request." } as const;

/** รายการเครื่องมือของการเชื่อมที่เปิดทำทันที: บอกว่าตัวไหนทำเลย · สวิตช์ปิด/ยังไม่พร้อม = รายการเดิมทุกไบต์ */
export async function immediateSurface<T extends { name: string; description: string; inputSchema: Obj }>(p: OAuthPrincipal, tools: T[], proposalNote: string): Promise<T[]> {
  if (!(await atOnceOn(p))) return tools;
  return tools.map((t) =>
    readyOp(t.name)
      ? { ...t, description: t.description.replace(proposalNote, "") + AT_ONCE_NOTE, inputSchema: { ...t.inputSchema, properties: { ...(isObj(t.inputSchema.properties) ? t.inputSchema.properties : {}), idempotency_key: { ...KEY_PROPERTY } } } }
      : t,
  );
}

/** การเชื่อมนี้ทำทันทีได้อย่างน้อยหนึ่งเครื่องมือไหม (ตรวจไม่ได้ = ไม่) */
export async function atOnceOn(p: OAuthPrincipal): Promise<boolean> {
  if (!p.propose || !KANBAN_OPS.some((o) => o.tool && readyOp(o.tool.name))) return false;
  return (await live(p).catch(() => null)) !== null;
}
