// immediate.ts — ตัวลงมือ "ให้ AI ทำทันที" (native B2d · CONTRACT 8.6 · ใบงาน B2 ข้อ 3.3 3.6)
//
// ผู้เรียกมีรายเดียว = ทาง OAuth ของ MCP (`mcp/server.ts` handleOAuthRpc) · คีย์ API / แชทของเรา / แผนหลายขั้น ไม่มีทางมาถึงที่นี่ (fitness F13.46)
// ทางเดิน: เครื่องมือสร้างข้อเสนอตามปกติ 1 ใบ → `act` ตรวจครบ → `executeProposal` เดิมทุกด่าน โดยจุดจองตรวจสวิตช์สดในธุรกรรมเดียวกัน
// 🔴 ข้อใดไม่ผ่าน ตรวจไม่ได้ หรือโยน error = ใบคง PENDING ให้คนยืนยันตามเดิม (คืน null) · ไม่มีการตัดสินจากข้อความใด ๆ ในข้อเสนอ
import { createHash } from "node:crypto";
import { prisma, tenantDb } from "@/lib/core/db";
import { logOps } from "@/lib/core/ops";
import { checkRateLimitDbMany } from "@/lib/core/rate-limit-db";
import { appOpsOf, meetsAppRequirements, type AppOp } from "@/lib/api/app-access";
import { loadAppModule } from "@/lib/api/app-modules";
import { withImmediateTicket, type ImmediateTicket } from "@/lib/api/immediate-ticket";
import type { ApiOp } from "@/lib/api/op";
import { ApiError } from "@/lib/api/respond";
import { declaredAtOnce, tierOf, type RiskTable } from "@/lib/api/risk";
import { validateOpInput } from "@/lib/api/run";
import { KANBAN_OPS } from "@/lib/modules/kanban/api/registry";
import { KANBAN_RISK } from "@/lib/modules/kanban/api/risk-tiers";
import type { OAuthPrincipal } from "@/lib/oauth/grants";
import { lockLiveSwitches, type LiveSwitches } from "@/lib/oauth/immediate";
import { kanbanRiskCleared } from "./kanban-risk-state";
import { executeProposal } from "./proposals";
import { toolCallRowId } from "./tool-call-key";

type Obj = Record<string, unknown>;
type Runner = {
  cleared: (ctx: { tenantId: string; systemId: string }, params: Record<string, string>, input: Obj) => Promise<ReadonlySet<string>>;
  recheckInTx?: (ctx: { tenantId: string; systemId: string }) => NonNullable<ImmediateTicket["recheckInTx"]>;
};

/** 🔴 รุ่นแรกมีแค่สองคำสั่ง — คำสั่งที่ไม่มีตัวรันที่นี่ทำทันทีไม่ได้ แม้ตารางชั้นจะประกาศ `immediate` */
const MODULE = "kanban";
const TABLE: RiskTable = KANBAN_RISK;
const RUNNERS: Readonly<Record<string, Runner>> = {
  "cards.create": { cleared: async () => new Set() }, // การ์ดใหม่ยังไม่ผูกกับอะไร · ส่งป้าย = ชั้น 3 จาก byInput
  "cards.move": {
    cleared: (ctx, params, input) => kanbanRiskCleared(ctx, "cards.move", params, input),
    recheckInTx: (ctx) => async (tx, s) => tierOf(opById("cards.move")!, { input: { toColumnId: s.toColumnId }, cleared: await kanbanRiskCleared(ctx, "cards.move", { id: s.cardId }, { toColumnId: s.toColumnId }, tx) }) === 2,
  },
};

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** ยิงซ้ำด้วยคำขอเดิมภายในเวลานี้ = ใบเดิม (มี `idempotency_key` = ใบเดิมเสมอ) */
const REPEAT_WINDOW_MS = 2 * MINUTE;

/** เพดาน — เกินหรือนับไม่ได้ = ข้อเสนอ */
export const immediateLimits = (w: { tenantId: string; grantId: string }) => [
  { key: `mcpauto:g:${w.grantId}:m`, limit: 20, windowMs: MINUTE },
  { key: `mcpauto:g:${w.grantId}:d`, limit: 200, windowMs: DAY },
  { key: `mcpauto:t:${w.tenantId}:d`, limit: 500, windowMs: DAY },
];

const opById = (id: string): ApiOp | undefined => KANBAN_OPS.find((o) => o.id === id);
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const sha = (s: string): string => createHash("sha256").update(s).digest("hex");
const canonical = (v: unknown): string =>
  Array.isArray(v) ? `[${v.map(canonical).join(",")}]` : isObj(v) ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(",")}}` : (JSON.stringify(v) ?? "null");

/** คำสั่งของเครื่องมือนี้ที่ระบบพร้อมให้ทำทันที (ยังไม่ดูสวิตช์ของร้าน/การเชื่อม) · สวิตช์ฉุกเฉินทั้งแพลตฟอร์ม = env `LEKHA_MCP_IMMEDIATE` ต้องเป็น "1" */
function readyOp(tool: string): ApiOp | null {
  if (process.env.LEKHA_MCP_IMMEDIATE !== "1") return null;
  const op = KANBAN_OPS.find((o) => o.tool?.name === tool);
  return op && Object.hasOwn(RUNNERS, op.id) && declaredAtOnce(TABLE, op) ? op : null;
}

const live = (p: OAuthPrincipal): Promise<LiveSwitches | null> => prisma.$transaction((tx) => lockLiveSwitches(tx, { tenantId: p.tenantId, grantId: p.grantId, userId: p.userId, module: MODULE }));

export type ImmediateReply = { text: string; structured: Obj; isError: boolean };
export type ImmediatePlan = {
  /** อาร์กิวเมนต์ที่ส่งให้เครื่องมือ (ตัด `idempotency_key` ของชั้นนี้ออกแล้ว) */
  args: Obj;
  /** กุญแจของแถวข้อเสนอ — คำขอเดิม = แถวเดิม */
  key: string | null;
  act: ((proposalId: string) => Promise<ImmediateReply | null>) | null;
};

/** เตรียมก่อนรันเครื่องมือ · null = เครื่องมือนี้ทำทันทีไม่ได้ (ทางเดิมทุกไบต์) · ไม่โยน */
export async function planImmediate(p: OAuthPrincipal, tool: string, rawArgs: Obj, conversationId: string): Promise<ImmediatePlan | null> {
  const op = readyOp(tool);
  if (!op) return null;
  const { idempotency_key: given, ...args } = rawArgs;
  const off: ImmediatePlan = { args: typeof given === "string" ? args : rawArgs, key: null, act: null };
  try {
    if (!p.propose || (given !== undefined && (typeof given !== "string" || !given.trim() || given.length > 200)) || !(await live(p))) return off;
    const print = sha([p.grantId, tool, canonical(args), given ?? ""].join("\u0000")).slice(0, 40);
    const idOf = (key: string) => toolCallRowId("tc", [p.tenantId, conversationId, key, `${MODULE}.${op.id}`]);
    const slot = Math.floor(Date.now() / REPEAT_WINDOW_MS);
    const [now, before, after] = given ? [`mi:${print}`, null, null] : [`mi:${print}:${slot}`, `mi:${print}:${slot - 1}`, `mi:${print}:${slot + 1}`];
    let key = now!;
    // รอยต่อช่วงเวลา: คำขอเดิมที่เพิ่งยิงในช่วงก่อนหน้า = ใบเดิม
    if (before && (await tenantDb({ tenantId: p.tenantId }).aiProposal.findFirst({ where: { id: idOf(before), createdAt: { gt: new Date(Date.now() - REPEAT_WINDOW_MS) } }, select: { id: true } }))) key = before;
    const siblings = [now, before, after].filter((k): k is string => k !== null && k !== key).map(idOf);
    return {
      args,
      key,
      act: async (proposalId) => {
        try {
          return await attempt(p, op, conversationId, proposalId, siblings);
        } catch (e) {
          await report(p, op, e);
          return settled(p, proposalId).catch(() => null);
        }
      },
    };
  } catch (e) {
    await report(p, op, e);
    return off;
  }
}

const report = (p: OAuthPrincipal, op: ApiOp, e: unknown) =>
  logOps("WARN", "ai.immediate", `ทำทันทีไม่ได้ — คงเป็นข้อเสนอ (${op.id})`, { tenantId: p.tenantId, detail: e instanceof Error ? `${e.name}: ${e.message}`.slice(0, 300) : typeof e }).catch(() => undefined);

async function attempt(p: OAuthPrincipal, op: ApiOp, conversationId: string, proposalId: string, siblings: string[]): Promise<ImmediateReply | null> {
  const row = await tenantDb({ tenantId: p.tenantId }).aiProposal.findFirst({ where: { id: proposalId } });
  if (!row) return null;
  if (row.status !== "PENDING") return settled(p, proposalId);
  const payload = isObj(row.payload) ? row.payload : {};
  const systemId = typeof payload.systemId === "string" ? payload.systemId : "";
  if (row.conversationId !== conversationId || row.risk !== "NORMAL" || row.kind !== `${MODULE}.${op.id}` || payload.opId !== op.id || !systemId) return null;

  const parsed = validateOpInput(op, payload.input);
  if (!parsed.ok) return null;
  const input = isObj(parsed.input) ? parsed.input : {};
  const params = Object.fromEntries(Object.entries(isObj(payload.params) ? payload.params : {}).filter((e): e is [string, string] => typeof e[1] === "string"));
  const app = await loadAppModule(MODULE);
  const appOp: AppOp | undefined = app ? appOpsOf(app).find((o) => o.id === op.id) : undefined;
  if (!appOp) return null;
  const runner = RUNNERS[op.id]!;
  const at = { tenantId: p.tenantId, systemId };
  const allowed = async (i: unknown) => readyOp(op.tool!.name) === op && tierOf(op, { input: i, cleared: await runner.cleared(at, params, isObj(i) ? i : {}) }) === 2;
  if (!(await allowed(input))) return null;

  const before = await live(p);
  if (!before) return null;
  // นับก่อนลงมือ · `count` ไม่มีค่า = ตัวนับล่ม (ตัวจำกัดนี้ปล่อยผ่านเมื่อฐานล้ม) ⇒ ไม่ทำ
  const counts = await checkRateLimitDbMany(immediateLimits(p), { chain: true });
  if (!counts.every((c) => c.ok && typeof c.count === "number")) return null;

  const mine = { id: row.id, tenantId: p.tenantId };
  const ticket: ImmediateTicket = {
    module: MODULE, opId: op.id, ...at, userId: p.userId, proposalId: row.id, grantId: p.grantId, clientName: p.clientName, op: appOp,
    check: async (ctx) => {
      if (!meetsAppRequirements(ctx.actor, appOp)) throw new ApiError(403, "scope_missing", "ไม่มีสิทธิ์ทำรายการนี้", "The person does not have the permission required for this operation.");
      await appOp.beforeRun?.(ctx);
      if (!(await allowed(ctx.input))) throw new ApiError(409, "state_conflict", "รายการนี้ต้องให้คนยืนยันก่อน", "A person must confirm this operation.");
    },
    ...(runner.recheckInTx ? { recheckInTx: runner.recheckInTx(at) } : {}),
  };
  const done = await executeProposal(before.membership, { tenantId: p.tenantId }, row.id, {
    userId: p.userId,
    auto: {
      /** จอง + ตรวจสวิตช์สองชั้น สมาชิกภาพ การเชื่อม และร้าน สดในธุรกรรมเดียวกัน — สิทธิ์ต่างจากที่ด่านข้างบนใช้ตรวจ = ไม่จอง */
      claim: () =>
        prisma.$transaction(async (tx) => {
          const now = await lockLiveSwitches(tx, { tenantId: p.tenantId, grantId: p.grantId, userId: p.userId, module: MODULE });
          if (!now || canonical(now.membership) !== canonical(before.membership)) return false;
          if (siblings.length && (await tx.aiProposal.count({ where: { tenantId: p.tenantId, id: { in: siblings }, status: "EXECUTED", createdAt: { gt: new Date(Date.now() - REPEAT_WINDOW_MS) } } }))) return false;
          return (await tx.aiProposal.updateMany({ where: { ...mine, status: "PENDING" }, data: { status: "EXECUTED", executedAt: new Date(), autoGrantId: p.grantId, autoClientName: p.clientName } })).count === 1;
        }),
      run: (fn) => withImmediateTicket(ticket, fn),
      /** ปฏิเสธก่อนเขียนอะไร = คืนใบให้คนยืนยัน (true) · เขียนไปแล้วหรือไม่รู้ผล = false ให้เดินทาง "ล้ม" เดิม */
      release: async () => (!ticket.used || ticket.refused === true) && (await prisma.aiProposal.updateMany({ where: { ...mine, status: "EXECUTED", autoGrantId: p.grantId }, data: { status: "PENDING", executedAt: null, autoGrantId: null, autoClientName: null } })).count === 1,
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
  const row = await tenantDb({ tenantId: p.tenantId }).aiProposal.findFirst({ where: { id: proposalId }, select: { status: true, resultNote: true } });
  if (!row || row.status === "PENDING") return null;
  if (row.status === "EXECUTED") {
    if (row.resultNote !== null) return doneReply(proposalId, true, await entityOf(p.tenantId, proposalId));
    return { text: "คำขอเดิมนี้กำลังทำอยู่ — ตรวจที่รายการจริงก่อนสั่งใหม่ (The same request is still being processed. Check the record before trying again.)", structured: { done: false, inProgress: true, actionId: proposalId }, isError: false };
  }
  const why = row.status === "FAILED" ? "ลงมือแล้วไม่สำเร็จหรือไม่ทราบผล — ตรวจที่รายการจริงก่อนสั่งใหม่ (It failed or the result is unknown. Check the record before trying again.)" : "คำขอเดิมนี้ถูกปฏิเสธหรือหมดอายุแล้ว (The same request was declined or has expired.)";
  return { text: `${why} · สั่งใหม่ให้ส่ง idempotency_key ใหม่`, structured: { done: false, status: row.status, actionId: proposalId }, isError: true };
}

const AT_ONCE_NOTE =
  " [This connection may do this at once when the change is small and can be undone; otherwise it only creates a proposal a person confirms in the Leka mobile app (Approvals). `done: true` in the answer means it happened. When you retry the same request, send the same idempotency_key.]";
export const AT_ONCE_INSTRUCTION =
  "This connection may do a few small, reversible changes at once; those tools say so. Trust only `done: true` in the answer: anything else is a proposal that still waits for a person.";
const KEY_PROPERTY = { type: "string", maxLength: 200, description: "Any unique text for this request. Sending the same value again returns the first result instead of doing it twice." } as const;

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
