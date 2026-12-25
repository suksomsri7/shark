// immediate.ts — ตัวลงมือ "ให้ AI ทำทันที" (native B2d + B2-R3 · CONTRACT 8.6 · ใบงาน B2 ข้อ 3.3 3.6)
//
// ผู้เรียกมีรายเดียว = ทาง OAuth ของ MCP (`mcp/server.ts` handleOAuthRpc) · คีย์ API / แชทของเรา / แผนหลายขั้น ไม่มีทางมาถึงที่นี่ (fitness F13.46)
// เปิดสี่ชั้น ขาดชั้นใด = ข้อเสนอตามเดิม: (1) env `LEKHA_MCP_IMMEDIATE=1` + โมดูลผ่านผู้ตรวจ (2) ร้านอยู่ในรายชื่อที่แพลตฟอร์มอนุญาต
//   (3) เจ้าของร้านเปิดสวิตช์ของระบบ (4) คนที่เชื่อมเปิดของการเชื่อมตัวเอง
// ทางเดิน: เครื่องมือสร้างข้อเสนอตามปกติ 1 ใบ → `act` ตรวจครบ → `executeProposal` เดิมทุกด่าน โดยจุดจองตรวจสวิตช์สดในธุรกรรมเดียวกัน
// 🔴 ข้อใดไม่ผ่าน ตรวจไม่ได้ หรือโยน error = ใบคง PENDING ให้คนยืนยันตามเดิม (คืน null) · ไม่มีการตัดสินจากข้อความใด ๆ ในข้อเสนอ
import { createHash, randomBytes } from "node:crypto";
import { Prisma as PrismaNs, type Prisma } from "@prisma/client";
import { prisma, tenantDb } from "@/lib/core/db";
import { allowedImmediateSystems } from "@/lib/core/immediate-shops";
import { logOps } from "@/lib/core/ops";
import { checkRateLimitDbMany } from "@/lib/core/rate-limit-db";
import { appOpsOf, meetsAppRequirements, type AppOp } from "@/lib/api/app-access";
import { loadAppModule } from "@/lib/api/app-modules";
import { AT_ONCE_REF, AT_ONCE_VIA } from "@/lib/api/actor";
import { canonical, inputHashOf, withImmediateTicket, type ImmediateTicket } from "@/lib/api/immediate-ticket";
import type { ApiOp } from "@/lib/api/op";
import { ApiError } from "@/lib/api/respond";
import { declaredAtOnce, immediateSinceOf, tierOf, type RiskTable } from "@/lib/api/risk";
import { validateOpInput } from "@/lib/api/run";
import { KANBAN_OPS } from "@/lib/modules/kanban/api/registry";
import { KANBAN_RISK } from "@/lib/modules/kanban/api/risk-tiers";
import { connectionName } from "@/lib/oauth/config";
import type { OAuthPrincipal } from "@/lib/oauth/grants";
import { lockLiveSwitches, type LiveSwitches } from "@/lib/oauth/immediate";
import type { UndoRow } from "./immediate-log";
import { closeLanded, landedOf } from "./immediate-outcome";
import { kanbanRiskCleared, touchedCards } from "./kanban-risk-state";
import { executeProposal } from "./proposals";
import { UNDO_REASON, type AgentUndo } from "./secretary/actions";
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
/**
 * คนตัดสินงานเนื้อนี้ไปแล้ว (ปฏิเสธ หรือกดยืนยันเอง) = ครั้งถัดไปต้องมีคนยืนยัน แม้ส่งกุญแจใหม่ เชื่อมใหม่ หรือเป็นการเชื่อมของคนอื่นในร้าน (B2-R6 B-1 · B2-R7 S-1 S-3)
 *   ปฏิเสธ: นับจากเวลาเสนอ (ฐานไม่เก็บเวลาปฏิเสธ) ข้อเสนออยู่ได้ 1 วัน ⇒ อย่างน้อย 1 วันหลังปฏิเสธ
 *   คนกดย้อนสิ่งที่ AI ทำ หรือแก้มือบนบอร์ด (เก็บการ์ดที่ AI สร้าง · ย้ายการ์ดกลับ) = คำปฏิเสธ (มติ B2-R8 B2-R9) · คำปฏิเสธการสร้างเทียบแค่ ระบบ + บอร์ด + ชื่อ (มติ B2-R8)
 *   🔴 ด่านนี้**กันพลาด** ไม่ได้กัน AI ที่ตั้งใจเปลี่ยนเนื้อ (เติมคำในชื่อ = งานใหม่)
 */
const DECIDED_MS = 2 * DAY;
/** ใบที่คนตัดสินแล้วของทั้งร้าน (ชนิดเดียวกัน) มากกว่านี้ = เทียบไม่ไหว ให้คนยืนยัน */
const VERDICTS_MAX = 5000;
const SAME_NAME_MAX = 50;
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

/** ข้อความเดียวกันที่พิมพ์ต่างรูป: รูปอักขระ · อักขระมองไม่เห็นหรือคุมทิศทาง · เว้นวรรค */
const tidy = (s: string): string => s.normalize("NFKC").replace(/[\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufe0f\ufeff\u00ad]/g, "").replace(/\s+/g, " ").trim();
/** ชื่อที่ใช้เทียบ (ไม่สนตัวพิมพ์เล็กใหญ่) */
const nameOf = (v: unknown): string => (typeof v === "string" ? tidy(v).toLowerCase() : "");
/** ค่าเดียวกันที่เขียนต่างรูป = ค่าเดียวกัน: เว้นวรรค · ช่องว่าง/null/รายการว่าง · ลำดับในรายการ · เวลาเดียวกันคนละเขต */
function plain(v: unknown): unknown {
  if (typeof v === "string") {
    const s = tidy(v);
    return /^\d{4}-\d{2}-\d{2}T/.test(s) && !Number.isNaN(Date.parse(s)) ? new Date(s).toISOString() : s || undefined;
  }
  if (Array.isArray(v)) return v.length ? v.map(plain).map(canonical).sort() : undefined;
  if (isObj(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]));
  return v ?? undefined;
}
/** เนื้องานของใบ (หลังตรวจสคีมา) — ใช้เทียบว่าคนเคยตัดสินงานนี้แล้วไหม · ย้าย = การ์ดไหนไปคอลัมน์ไหน (ตำแหน่งวางไม่เกี่ยว) */
function workOf(op: ApiOp, payload: unknown): string {
  const p = isObj(payload) ? payload : {};
  const parsed = validateOpInput(op, p.input);
  const input = isObj(parsed.ok ? parsed.input : p.input) ? ((parsed.ok ? parsed.input : p.input) as Obj) : {};
  return canonical([p.systemId, plain(p.params), op.id === "cards.move" ? plain(input.toColumnId) : plain(input)]);
}

/** คำสั่งของเครื่องมือนี้ที่ระบบพร้อมให้ทำทันที (ยังไม่ดูร้านและสวิตช์) */
function readyOp(tool: string): ApiOp | null {
  if (process.env.LEKHA_MCP_IMMEDIATE !== "1") return null;
  const op = KANBAN_OPS.find((o) => o.tool?.name === tool);
  return op && RUNNERS.includes(op.id) && declaredAtOnce(TABLE, op) ? op : null;
}

/** ความยินยอมของทั้งสองชั้นตั้งหลังคำสั่งนี้เริ่มทำทันทีได้ (B2-R6 B-3) — คำสั่งที่เพิ่มทีหลังไม่ติดความยินยอมเก่า */
const agreed = (op: ApiOp, now: LiveSwitches | null): now is LiveSwitches => now !== null && now.consentAt.getTime() > (immediateSinceOf(op) ?? Infinity);
/** สวิตช์สดสำหรับคำสั่งนี้ · ไม่ครบชั้น หรือยังไม่ได้ยินยอมคำสั่งนี้ = null */
const switches = async (tx: Prisma.TransactionClient, p: OAuthPrincipal, op: ApiOp, systemId?: string): Promise<LiveSwitches | null> => {
  const now = await lockLiveSwitches(tx, { tenantId: p.tenantId, grantId: p.grantId, userId: p.userId, module: MODULE, ...(systemId ? { systemId } : {}) });
  return agreed(op, now) ? now : null;
};
const live = (p: OAuthPrincipal, op: ApiOp, systemId?: string): Promise<LiveSwitches | null> => prisma.$transaction((tx) => switches(tx, p, op, systemId));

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
    const on = (await live(p, op)) !== null;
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
    // สวิตช์ปิด: ใบใหม่ทุกครั้งเหมือนเดิม แต่ประทับลายนิ้วมือไว้ — เปิดสวิตช์ทีหลังต้องรู้ว่าคนยืนยันหรือปฏิเสธคำขอนี้ไปแล้ว (B2-R6 B-1)
    if (!on) return { ...off, key: requestKey({ id: `tc_${randomBytes(12).toString("hex")}`, print, reuse: false }) };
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

/** รหัสแถวของคำขอที่ไม่มีกุญแจ: คำขอเดิมที่ยังรอ หรือเพิ่งทำใน 2 นาที = แถวนั้น · เว้นแต่ผลของมันไม่อยู่แล้ว (ก→ข→ก→ข · สร้างแล้วถูกย้อน/เก็บ = คำขอใหม่จริง) */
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
  if (recent && !(recent.status === "EXECUTED" && (await resultGone(p.tenantId, recent)))) return recent.id;
  return rowId(kindOf(op.id), `w:${print}:${recent ? `after:${recent.id}` : Math.floor(now.getTime() / REPEAT_WINDOW_MS)}`);
}

/** ผลของใบนี้ไม่อยู่แล้วไหม: ย้าย = การ์ดอยู่คอลัมน์อื่น · สร้าง = ถูกย้อนหรือถูกเก็บเข้าคลัง (B2-R4 N5) */
async function resultGone(tenantId: string, row: { id: string; kind: string; payload: unknown }): Promise<boolean> {
  if (row.kind === kindOf("cards.create")) {
    // บันทึกการกระทำก่อน (มีทั้งใบที่ AI ทำและใบที่**คน**กดยืนยัน) แล้วค่อยรหัสที่ผูกกับการ์ด (มีเฉพาะที่ AI ทำ)
    const log = await tenantDb({ tenantId }).aiActionLog.findFirst({ where: { proposalId: row.id, kind: row.kind }, select: { entityId: true, undoneAt: true } });
    const cardId = log?.entityId ?? (await landedOf({ ...row, tenantId }))?.entity.id;
    // 🔴 ไม่รู้ว่าการ์ดใบไหน = ถือว่ายังอยู่ (ใช้ใบเดิม) เว้นแต่บันทึกว่าย้อนแล้ว — ตัดสินว่าหายแล้ว = สร้างใบที่สอง (B2-R5 R1)
    if (!cardId) return !!log?.undoneAt;
    // ย้อนแล้วแต่คนกู้การ์ดคืน = ยังอยู่ (B2-R6 A-2) — เชื่อสถานะการ์ดจริง ไม่ใช่เวลาที่ย้อน
    return (await prisma.kanbanCard.findFirst({ where: { id: cardId, tenantId }, select: { status: true } }))?.status !== "ACTIVE";
  }
  if (row.kind !== kindOf("cards.move")) return false;
  const payload = isObj(row.payload) ? row.payload : {};
  const [params, input] = [isObj(payload.params) ? payload.params : {}, isObj(payload.input) ? payload.input : {}];
  const card = typeof params.id === "string" ? await prisma.kanbanCard.findFirst({ where: { id: params.id, tenantId }, select: { columnId: true } }) : null;
  return card?.columnId !== input.toColumnId;
}

type Verdict = { id: string; why: "no" | "yes" };
/**
 * ใบชนิดนี้ในร้านที่**คน**ตัดสินไปแล้ว — รหัสอย่างเดียว ไม่แตะเนื้อใบ (รันในธุรกรรมที่ถือล็อกได้)
 *   `no` = ปฏิเสธ · กดย้อนสิ่งที่ AI ทำ (AI ย้อนเองไม่นับ) · แก้มือบนบอร์ด (มติ B2-R9): เก็บการ์ดที่ AI สร้างเข้าคลัง หรือย้ายการ์ดกลับคอลัมน์ที่ AI ย้ายออกมา
 *          — ที่กฎอัตโนมัติทำไม่นับ · ลากการ์ดเดินหน้าตามงานไม่นับ
 *   `yes` = กดยืนยันเอง (รวมที่ยืนยันแล้วล้ม — ไม่มีเวลาลงมือ ใช้เวลาเสนอ)
 *   ช่วง `createdAt` กว้างกว่า `since` หนึ่งวัน: ข้อเสนอและปุ่มย้อนมีอายุ 1 วัน ⇒ ไม่มีใบใดตก และไม่ไล่อ่านทั้งร้าน
 */
async function verdicts(db: Pick<Prisma.TransactionClient, "$queryRaw">, tenantId: string, op: ApiOp, target: string, since: Date): Promise<Verdict[]> {
  const kind = kindOf(op.id);
  const from = new Date(since.getTime() - DAY);
  const byAiUndo = (id: Prisma.Sql) => PrismaNs.sql`EXISTS (SELECT 1 FROM "AiActionLog" u WHERE u."proposalId" = ${id} AND u."tenantId" = ${tenantId} AND u."kind" = ${`undo:${kind}`} AND u."payload" #>> '{ids,via}' = ${AT_ONCE_VIA})`;
  const cut = AT_ONCE_REF.length + 1;
  const byHand = op.id === "cards.create"
    ? PrismaNs.sql`
      SELECT substring(c."sourceKey" from ${cut}::int), 'no' FROM "KanbanCard" c
       WHERE c."tenantId" = ${tenantId} AND c."boardId" = ${target} AND c."status" = 'ARCHIVED' AND c."archivedAt" > ${since} AND starts_with(c."sourceKey", ${AT_ONCE_REF})
         AND (c."archivedById" IS NOT NULL OR EXISTS (SELECT 1 FROM "KanbanActivity" a WHERE a."cardId" = c."id" AND a."type" = 'CARD_ARCHIVED' AND a."actorUserId" IS NOT NULL AND a."createdAt" > ${since}))
         AND NOT ${byAiUndo(PrismaNs.sql`substring(c."sourceKey" from ${cut}::int)`)}`
    : PrismaNs.sql`
      SELECT substring(a."data" ->> 'ref' from ${cut}::int), 'no' FROM "KanbanActivity" a
       WHERE a."cardId" = ${target} AND a."tenantId" = ${tenantId} AND a."type" = 'CARD_MOVED' AND a."createdAt" > ${since} AND starts_with(a."data" ->> 'ref', ${AT_ONCE_REF})
         AND EXISTS (SELECT 1 FROM "KanbanActivity" b WHERE b."cardId" = a."cardId" AND b."type" = 'CARD_MOVED' AND b."createdAt" > a."createdAt" AND b."actorUserId" IS NOT NULL
                       AND b."data" ->> 'ref' IS NULL AND b."data" ->> 'toColumnId' = a."data" ->> 'fromColumnId')`;
  return db.$queryRaw<Verdict[]>`
    SELECT "id", 'no' AS "why" FROM "AiProposal" WHERE "tenantId" = ${tenantId} AND "kind" = ${kind} AND "status" = 'REJECTED' AND "createdAt" > ${since}
    UNION ALL
    SELECT "id", 'yes' FROM "AiProposal" WHERE "tenantId" = ${tenantId} AND "kind" = ${kind} AND "autoGrantId" IS NULL AND "createdAt" > ${from}
       AND (("status" = 'EXECUTED' AND "executedAt" > ${since}) OR ("status" = 'FAILED' AND "createdAt" > ${since}))
    UNION ALL
    SELECT l."proposalId", 'no' FROM "AiActionLog" l
     WHERE l."tenantId" = ${tenantId} AND l."createdAt" > ${from} AND l."kind" = ${kind} AND l."undoneAt" > ${since} AND l."proposalId" IS NOT NULL AND NOT ${byAiUndo(PrismaNs.sql`l."proposalId"`)}
    UNION ALL ${byHand}
    LIMIT ${VERDICTS_MAX + 1}`;
}
const verdictKey = (v: Verdict): string => `${v.why}:${v.id}`;

/** ในใบเหล่านี้มีงานเดียวกับใบ `row` ไหม: คำปฏิเสธการสร้าง = ระบบ + บอร์ด + ชื่อ (มติ B2-R8) · คำยืนยันการสร้าง = เนื้อเต็ม · ย้าย = การ์ด + คอลัมน์ปลายทาง */
async function sameWork(db: Prisma.TransactionClient, tenantId: string, op: ApiOp, row: { id: string; payload: unknown }, among: readonly Verdict[]): Promise<boolean> {
  const mine = isObj(row.payload) ? row.payload : {};
  const [params, input] = [isObj(mine.params) ? mine.params : {}, isObj(mine.input) ? mine.input : {}];
  const field = op.id === "cards.move" ? "toColumnId" : "title";
  const ids = among.filter((v) => v.id !== row.id).map((v) => v.id);
  if (ids.length === 0) return false;
  // ดึงแค่ช่องที่ใช้เทียบ (คำอธิบายยาวได้สองหมื่นตัวอักษรต่อใบ)
  const near = (await db.$queryRaw<{ id: string; value: string | null }[]>`
    SELECT "id", "payload" #>> ARRAY['input', ${field}] AS "value" FROM "AiProposal"
     WHERE "tenantId" = ${tenantId} AND "id" = ANY(${ids}::text[]) AND "payload" ->> 'systemId' = ${String(mine.systemId ?? "")} AND "payload" #>> '{params,id}' = ${String(params.id ?? "")}`)
    .filter((r) => nameOf(r.value) === nameOf(input[field]))
    .map((r) => r.id);
  if (near.length === 0) return false;
  if (op.id === "cards.move" || among.some((v) => v.why === "no" && near.includes(v.id))) return true;
  // ชื่อเดียวกันที่คนยืนยันไว้มากผิดปกติ = ไม่ดึงเนื้อเต็มมาไล่เทียบ ให้คนยืนยัน
  if (near.length > SAME_NAME_MAX) return true;
  const work = workOf(op, mine);
  return (await db.aiProposal.findMany({ where: { tenantId, id: { in: near } }, select: { payload: true } })).some((r) => workOf(op, r.payload) === work);
}

/**
 * ตัวตรวจ "คนตัดสินงานนี้ไปแล้วไหม" สองจังหวะ (B2-R8 ข้อ 8): เทียบกองใหญ่ก่อนเข้าล็อก แล้วในธุรกรรมที่จองเทียบเฉพาะใบที่เพิ่งถูกตัดสิน
 *   คืน null = ตัดสินไปแล้ว หรือมีมากจนเทียบไม่ครบ
 */
async function decidedByPerson(tenantId: string, op: ApiOp, row: { id: string; kind: string; payload: unknown }): Promise<((tx: Prisma.TransactionClient) => Promise<boolean>) | null> {
  const since = new Date(Date.now() - DECIDED_MS);
  const db = prisma as unknown as Prisma.TransactionClient;
  const target = isObj(row.payload) && isObj(row.payload.params) ? row.payload.params.id : null;
  if (typeof target !== "string") return null;
  const first = await verdicts(db, tenantId, op, target, since);
  if (first.length > VERDICTS_MAX || (await sameWork(db, tenantId, op, row, first))) return null;
  const seen = new Set(first.map(verdictKey));
  return async (tx) => {
    const now = await verdicts(tx, tenantId, op, target, since);
    return now.length > VERDICTS_MAX || (await sameWork(tx, tenantId, op, row, now.filter((v) => !seen.has(verdictKey(v)))));
  };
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

  const before = await live(p, op, systemId);
  if (!before) return null;
  // นับก่อนลงมือ · `count` ไม่มีค่า = ตัวนับล่ม (ตัวจำกัดนี้ปล่อยผ่านเมื่อฐานล้ม) ⇒ ไม่ทำ
  const limits = immediateLimits(p);
  const counts = await checkRateLimitDbMany(limits, { chain: true });
  if (!counts.every((c) => c.ok && typeof c.count === "number")) return null;
  // นอกล็อก และ**หลัง**นับเพดาน (B2-R9 ข้อ 1 — คำขอที่ชนคำตัดสินของคนต้องเปลืองเพดานเหมือนกัน): กองใหญ่เทียบที่นี่ ในธุรกรรมที่จองเทียบเฉพาะที่เพิ่งเพิ่ม
  const decidedSince = await decidedByPerson(p.tenantId, op, row);
  if (!decidedSince) return null;

  const same = (now: LiveSwitches | null): boolean => now !== null && canonical(now.membership) === canonical(before.membership);
  const mine = { id: row.id, tenantId: p.tenantId };
  const shown = connectionName({ clientId: p.clientId, redirectHost: before.redirectHost, clientName: p.clientName });
  const ticket: ImmediateTicket = {
    module: MODULE, opId: op.id, tenantId: p.tenantId, systemId, userId: p.userId, proposalId: row.id,
    grantId: p.grantId, clientName: p.clientName, clientHost: before.redirectHost, clientKnown: shown.known,
    inputHash: inputHashOf(params, input), expiresAt: Date.now() + TICKET_MS, op: appOp,
    check: async (ctx) => {
      if (!meetsAppRequirements(ctx.actor, appOp)) throw new ApiError(403, "scope_missing", "ไม่มีสิทธิ์ทำรายการนี้", "The person does not have the permission required for this operation.");
      await appOp.beforeRun?.(ctx);
      if (!(await allowed(ctx.input))) throw new ApiError(409, "state_conflict", "รายการนี้ต้องให้คนยืนยันก่อน", "A person must confirm this operation.");
    },
    // ในธุรกรรมของการลงมือ: สวิตช์ปิดหลังจอง · กฎ/เว็บฮุคเพิ่งเปิด · การ์ดหรือคอลัมน์เพิ่งเปลี่ยน = ไม่เขียน
    recheckInTx: async (tx) => same(await switches(tx, p, op, systemId)) && (await allowed(input, tx)),
  };
  const done = await executeProposal(before.membership, { tenantId: p.tenantId }, row.id, {
    userId: p.userId,
    auto: {
      /** จอง + ตรวจสวิตช์ สมาชิกภาพ การเชื่อม และร้าน สดในธุรกรรมเดียวกัน — สิทธิ์ต่างจากที่ด่านข้างบนใช้ตรวจ = ไม่จอง */
      claim: () =>
        prisma.$transaction(async (tx) => {
          if (!same(await switches(tx, p, op, systemId))) return false;
          if (await decidedSince(tx)) return false;
          for (const l of limits) {
            const by = l.key.startsWith("mcpauto:g:") ? { autoGrantId: p.grantId } : { autoGrantId: { not: null } };
            if ((await tx.aiProposal.count({ where: { tenantId: p.tenantId, ...by, executedAt: { gt: new Date(Date.now() - l.windowMs) } } })) >= l.limit) return false;
          }
          // คำขอเดิมที่ไม่มีกุญแจ ซึ่งแถวอื่นเพิ่งลงมือไประหว่างที่คำขอนี้กำลังเตรียม
          if (repeat && (await tx.aiProposal.count({ where: { tenantId: p.tenantId, id: { not: row.id }, autoGrantId: p.grantId, status: "EXECUTED", payload: { path: ["_request"], equals: repeat.print }, executedAt: { gte: repeat.since } } })) > 0) return false;
          const won = await tx.aiProposal.updateMany({ where: { ...mine, status: "PENDING" }, data: { status: "EXECUTED", executedAt: new Date(), autoGrantId: p.grantId, autoClientName: `${shown.name} · ${before.redirectHost}`.slice(0, 200) } });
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
      /** เขียนไปแล้ว (ดูจากหลักฐานในฐานก่อนเสมอ — คำสั่งตอบ 4xx หลังเขียนก็ได้) = สำเร็จ · ปฏิเสธก่อนเขียนอะไร = คืนใบให้คนยืนยัน · นอกนั้น = ไม่ทราบผล */
      recover: async () => {
        if (await closeLanded({ ...row, executedAt: new Date() }, p.userId)) return "landed";
        if (!ticket.used || ticket.refused === true) {
          const back = await prisma.aiProposal.updateMany({ where: { ...mine, status: "EXECUTED", autoGrantId: p.grantId }, data: { status: "PENDING", executedAt: null, autoGrantId: null, autoClientName: null } });
          if (back.count === 1) return "released";
        }
        return null;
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
  const row = await tenantDb({ tenantId: p.tenantId }).aiProposal.findFirst({ where: { id: proposalId }, select: { id: true, status: true, resultNote: true, kind: true, payload: true } });
  if (!row || row.status === "PENDING") return null;
  if (row.status === "EXECUTED") {
    if (row.resultNote === null) return { text: "คำขอเดิมนี้กำลังทำอยู่ — ตรวจที่รายการจริงก่อนสั่งใหม่ (The same request is still being processed. Check the record before trying again.)", structured: { done: false, inProgress: true, actionId: proposalId }, isError: false };
    if (!(await resultGone(p.tenantId, row))) return doneReply(proposalId, true, await entityOf(p.tenantId, proposalId));
    return { text: row.kind === kindOf("cards.create")
      ? "คำขอเดิมนี้ทำไปแล้ว แต่การ์ดถูกย้อนหรือถูกเก็บเข้าคลังไปแล้ว — ไม่ได้สร้างซ้ำ ถามคนในร้านก่อนสั่งใหม่ (It was created before, but the card has been undone or archived since. Nothing was done now. Ask a person in the shop before trying again.)"
      : "คำขอเดิมนี้ทำไปแล้ว แต่ตอนนี้การ์ดอยู่คอลัมน์อื่น — ไม่ได้ย้ายซ้ำ ถามคนในร้านก่อนสั่งใหม่ (It was done before, but the card has been moved since. Nothing was done now. Ask a person in the shop before trying again.)", structured: { done: false, alreadyDone: true, changedSince: true, actionId: proposalId }, isError: false };
  }
  // ใบนี้ถูกปิดเพราะใบเนื้อเดียวกันของการเชื่อมนี้เพิ่งทำไป (แข่งกันด้วยกุญแจต่างกัน) — ไม่ใช่การปฏิเสธ แอปต้องไม่ลองใหม่เอง
  if (row.status === "EXPIRED" && row.resultNote === TWIN_NOTE) {
    return { text: "คำขอเนื้อเดียวกันเพิ่งทำไปแล้ว ครั้งนี้จึงไม่ได้ทำซ้ำ — ถ้าตั้งใจทำอีกครั้งให้ส่ง idempotency_key ใหม่ (An identical request was just done; this one was not done again. Only if you mean to repeat it, send a new idempotency_key.)", structured: { done: false, duplicate: true, actionId: proposalId }, isError: false };
  }
  if (row.status === "REJECTED") {
    return { text: "คนในร้านปฏิเสธคำขอนี้แล้ว — ถามคนในร้านก่อน อย่าสั่งซ้ำ (A person in the shop declined this. Ask them before trying again; do not resend it.)", structured: { done: false, status: row.status, actionId: proposalId }, isError: true };
  }
  const why = row.status === "FAILED" ? "ลงมือแล้วไม่สำเร็จหรือไม่ทราบผล — ตรวจที่รายการจริงก่อนสั่งใหม่ (It failed or the result is unknown. Check the record before trying again.)" : "คำขอเดิมนี้หมดอายุแล้ว (The same request has expired.)";
  return { text: `${why} · สั่งใหม่ให้ส่ง idempotency_key ใหม่`, structured: { done: false, status: row.status, actionId: proposalId }, isError: true };
}

const AT_ONCE_NOTE =
  " [This connection may do this at once when the change is small, can be undone and reaches nobody outside the board; otherwise it only creates a proposal a person confirms in the Leka mobile app (Approvals). `done: true` in the answer means it happened. When you retry the same request, send the same idempotency_key.]";
export const AT_ONCE_INSTRUCTION =
  "This connection may do a few small, reversible changes at once; those tools say so. Trust only `done: true` in the answer: anything else is a proposal that still waits for a person.";
const KEY_PROPERTY = { type: "string", minLength: 1, maxLength: KEY_MAX, description: "Any unique text for this request. Sending the same value again returns the first result instead of doing it twice; use a new value for a new request." } as const;

/** สวิตช์สดโดยยังไม่ดูว่ายินยอมคำสั่งใด · อ่านไม่ได้ = null */
const liveAny = (p: OAuthPrincipal): Promise<LiveSwitches | null> =>
  prisma.$transaction((tx) => lockLiveSwitches(tx, { tenantId: p.tenantId, grantId: p.grantId, userId: p.userId, module: MODULE })).catch(() => null);

/** รายการเครื่องมือของการเชื่อมที่เปิดทำทันที: บอกว่าตัวไหนทำเลย · สวิตช์ปิด/ยังไม่พร้อม = รายการเดิมทุกไบต์ */
export async function immediateSurface<T extends { name: string; description: string; inputSchema: Obj }>(p: OAuthPrincipal, tools: T[], proposalNote: string): Promise<T[]> {
  const now = p.propose && tools.some((t) => readyOp(t.name)) ? await liveAny(p) : null;
  const can = (name: string): boolean => { const op = readyOp(name); return !!op && agreed(op, now); };
  if (!tools.some((t) => can(t.name))) return tools;
  return tools.map((t) =>
    can(t.name)
      ? { ...t, description: t.description.replace(proposalNote, "") + AT_ONCE_NOTE, inputSchema: { ...t.inputSchema, properties: { ...(isObj(t.inputSchema.properties) ? t.inputSchema.properties : {}), idempotency_key: { ...KEY_PROPERTY } } } }
      : t,
  );
}

/** การเชื่อมนี้ทำทันทีได้อย่างน้อยหนึ่งเครื่องมือไหม (ตรวจไม่ได้ = ไม่) */
export async function atOnceOn(p: OAuthPrincipal): Promise<boolean> {
  const ops = KANBAN_OPS.filter((o) => o.tool && readyOp(o.tool.name));
  if (!p.propose || ops.length === 0) return false;
  const now = await liveAny(p);
  return ops.some((o) => agreed(o, now));
}

// ─────────────────────────────── AI ย้อนงานของตัวเอง (B2-R4) ───────────────────────────────

/** 🔴 ปิดไว้จนเจ้าของตัดสิน (เกินมติเดิม) — env เท่านั้น คำขอและฐานเปิดไม่ได้ */
export const agentUndoOn = (): boolean => process.env.LEKHA_MCP_AGENT_UNDO === "1";

const UNDO_OFF = "ตอนนี้แอปนี้ย้อนเองไม่ได้ (ทำทันทีถูกปิดอยู่ หรือทำถี่เกินไป) — ให้คนในร้านเป็นคนย้อน (This connection cannot undo now; a person in the shop must do it.)";
const UNDO_NEEDS_PERSON = "มีคนทำงานต่อในการ์ดนี้แล้ว หรือการย้อนมีผลออกนอกบอร์ด (ลูกค้า ระบบอื่น หรือเว็บฮุค) — ให้คนในร้านเป็นคนย้อน (A person must undo this one.)";

/**
 * ด่านของการย้อนที่ AI สั่ง: เปิดครบสี่ชั้นเหมือนตอนทำ · อยู่ในเพดานถังเดียวกัน · การ์ดยังเป็นอย่างที่ AI ทิ้งไว้ ไม่มีคนทำต่อ ไม่มีผลออกนอกบอร์ด
 * ผ่าน = ตั๋วใช้ครั้งเดียวที่ตรวจทุกข้อซ้ำในธุรกรรมที่ย้อน · ไม่ผ่าน = ข้อความ
 */
export const agentUndoGate = (p: OAuthPrincipal) => async (row: UndoRow, log: { id: string; entityId: string | null; payload: unknown }): Promise<AgentUndo | string> => {
  const did = KANBAN_OPS.find((o) => kindOf(o.id) === row.kind);
  const cardId = log.entityId;
  if (!agentUndoOn() || !did?.tool || !readyOp(did.tool.name)) return UNDO_OFF;
  const card = cardId ? await prisma.kanbanCard.findFirst({ where: { id: cardId, tenantId: p.tenantId }, select: { systemId: true } }) : null;
  if (!cardId || !card) return "ไม่พบการ์ดนี้แล้ว";
  const systemId = card.systemId;
  const before = await live(p, did, systemId);
  if (!before) return UNDO_OFF;

  const made = did.id === "cards.create";
  const saved = isObj(log.payload) ? log.payload : {};
  const [was, left] = [isObj(saved.before) ? saved.before.columnId : null, isObj(saved.after) ? saved.after.columnId : null];
  if (!made && (typeof was !== "string" || typeof left !== "string")) return "ไม่พบตำแหน่งเดิมของการ์ด ย้อนไม่ได้";
  const op = KANBAN_OPS.find((o) => o.id === (made ? "cards.archive" : "cards.move"))!;
  const app = await loadAppModule(MODULE);
  const appOp: AppOp | undefined = app ? appOpsOf(app).find((o) => o.id === op.id) : undefined;
  const parsed = validateOpInput(op, made ? { reason: UNDO_REASON } : { toColumnId: was });
  if (!appOp || !parsed.ok) return UNDO_OFF;

  const safe = async (db: Prisma.TransactionClient = prisma as unknown as Prisma.TransactionClient): Promise<boolean> => {
    const now = await db.kanbanCard.findFirst({ where: { id: cardId, tenantId: p.tenantId, status: "ACTIVE" }, select: { columnId: true } });
    if (!now || (made ? (await touchedCards(p.tenantId, [cardId], { strict: true, db })).size > 0 : now.columnId !== left)) return false;
    const cleared = await kanbanRiskCleared({ tenantId: p.tenantId, systemId, userId: p.userId }, "cards.move", { id: cardId }, { toColumnId: made ? now.columnId : was }, db);
    return ["linkedCard", "dormRepairCard", "doneColumn", "outboundEffect"].every((c) => cleared.has(c));
  };
  if (!(await safe())) return UNDO_NEEDS_PERSON;
  const counts = await checkRateLimitDbMany(immediateLimits(p), { chain: true });
  if (!counts.every((c) => c.ok && typeof c.count === "number")) return UNDO_OFF;

  const params = { id: cardId };
  const ticket: ImmediateTicket = {
    undo: true, module: MODULE, opId: op.id, tenantId: p.tenantId, systemId, userId: p.userId, proposalId: `undo-${log.id}`,
    grantId: p.grantId, clientName: p.clientName, clientHost: before.redirectHost, clientKnown: connectionName({ clientId: p.clientId, redirectHost: before.redirectHost, clientName: p.clientName }).known,
    inputHash: inputHashOf(params, parsed.input), expiresAt: Date.now() + TICKET_MS, op: appOp,
    check: async (ctx) => {
      if (!meetsAppRequirements(ctx.actor, appOp)) throw new ApiError(403, "scope_missing", "ไม่มีสิทธิ์ทำรายการนี้", "The person does not have the permission required for this operation.");
      await appOp.beforeRun?.(ctx);
    },
    recheckInTx: async (tx) => {
      const now = agentUndoOn() && readyOp(did.tool!.name) ? await switches(tx, p, did, systemId) : null;
      return now !== null && canonical(now.membership) === canonical(before.membership) && (await safe(tx));
    },
  };
  return { by: { grantId: p.grantId, host: before.redirectHost }, run: (fn) => withImmediateTicket(ticket, fn) };
};
