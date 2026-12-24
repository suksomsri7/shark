// immediate-log.ts — รายการ "AI ทำไปแล้ว" ย้อน และสรุปรายวัน (native B2e · CONTRACT 8.6 · ใบงาน B2 ข้อ 3.5)
//
// แหล่งข้อมูลเดียว = แถวข้อเสนอที่ `autoGrantId` ไม่ว่าง (เขียนก่อนลงมือเสมอ) · `AiActionLog` ใช้แค่ปุ่มย้อน — หายไปรายการยังอยู่
// ผู้เรียก: คำสั่งของจอแอป (โมดูล assistant) และเครื่องมือ MCP `leka_actions` / `leka_undo` (`mcp/at-once-tools.ts` — จำกัดที่การเชื่อมตัวเอง)
// 🔴 คนย้อนได้เสมอแม้ระบบ/ร้าน/แพลตฟอร์มปิดทำทันทีแล้ว (G5) · AI ย้อนเองได้เฉพาะงานที่การย้อนไม่มีผลออกนอกบอร์ด
import type { Prisma } from "@prisma/client";
import { prisma, tenantDb } from "@/lib/core/db";
import { logOps } from "@/lib/core/ops";
import { sendPushToUsers } from "@/lib/core/push";
import type { MembershipCtx } from "@/lib/core/rbac";
import { ApiError } from "@/lib/api/respond";
import { knownConnection } from "@/lib/oauth/config";
import { aiMemberActor } from "./actor";
import { UNKNOWN_RESULT_NOTE } from "./immediate-outcome";
import { kanbanRiskCleared } from "./kanban-risk-state";
import { undoAction } from "./secretary/actions";

export const UNDO_WARNING = "ย้อนได้เฉพาะตัวงาน — การแจ้งเตือนที่ส่งไปแล้ว เว็บฮุค และผลของกฎอัตโนมัติไม่ถอยตาม";
export const AT_ONCE_STATES = ["done", "undone", "unknown", "working"] as const;
export type AtOnceState = (typeof AT_ONCE_STATES)[number];
export const UNDO_MAX = 50;

export type AtOnceItem = {
  id: string;
  at: string | null;
  state: AtOnceState;
  kind: string;
  label: string;
  summary: string;
  app: { connectionId: string; name: string; host: string; known: boolean };
  by: { userId: string | null; name: string };
  entity: { type: string; id: string } | null;
  undoable: boolean;
  undoUntil: string | null;
  /** เหตุที่ย้อนไม่ได้ / ต้องทำอะไรต่อ */
  undoNote: string | null;
  undoneAt: string | null;
  undoneBy: string | null;
};

type Viewer = { tenantId: string; userId: string; /** จำกัดที่การเชื่อมเดียว (MCP) */ grantId?: string };
const LABELS: Readonly<Record<string, string>> = { "kanban.cards.create": "สร้างการ์ดงาน", "kanban.cards.move": "ย้ายการ์ดงาน" };
const NOT_FOUND = "ไม่พบรายการนี้";
const PERSON = "คนในร้าน";

/** สมาชิกภาพสด (ไม่เชื่อผู้เรียก) */
async function memberOf(v: Viewer): Promise<MembershipCtx | null> {
  const m = await prisma.membership.findUnique({ where: { userId_tenantId: { userId: v.userId, tenantId: v.tenantId } }, select: { role: true, unitAccess: true, permissions: true, acceptedAt: true } });
  return m?.acceptedAt ? ({ role: m.role, unitAccess: m.unitAccess, permissions: m.permissions } as MembershipCtx) : null;
}

/** เจ้าของร้าน = ทุกการเชื่อม · คนอื่น = การเชื่อมของตัวเอง (รวมที่ตัดไปแล้ว) · null = ไม่เห็นอะไร */
async function sight(v: Viewer, wanted?: string): Promise<Prisma.AiProposalWhereInput | null> {
  const m = await memberOf(v);
  if (!m) return null;
  if (v.grantId) return { autoGrantId: v.grantId };
  if (m.role === "OWNER") return { autoGrantId: wanted ?? { not: null } };
  const mine = (await prisma.mcpOAuthGrant.findMany({ where: { tenantId: v.tenantId, userId: v.userId, ...(wanted ? { id: wanted } : {}) }, select: { id: true } })).map((g) => g.id);
  return mine.length ? { autoGrantId: { in: mine } } : null;
}

const STATE_WHERE: Readonly<Record<AtOnceState, Prisma.AiProposalWhereInput>> = {
  done: { status: "EXECUTED", resultNote: { not: null } },
  undone: { status: "EXECUTED", resultNote: { not: null } },
  working: { status: "EXECUTED", resultNote: null },
  unknown: { status: "FAILED" },
};

export async function listAtOnce(v: Viewer, opts: { take?: number; cursor?: string; connectionId?: string; state?: AtOnceState } = {}, now = new Date()): Promise<{ items: AtOnceItem[]; nextCursor: string | null; undoWarning: string }> {
  const empty = { items: [], nextCursor: null, undoWarning: UNDO_WARNING };
  const seen = await sight(v, opts.connectionId);
  if (!seen) return empty;
  const take = Math.min(Math.max(opts.take ?? 30, 1), 100);
  const db = tenantDb({ tenantId: v.tenantId });
  // "ย้อนแล้ว" อยู่ที่บันทึกการย้อน ⇒ กรองด้วยรายชื่อใบก่อนแบ่งหน้า
  const undoneIds = opts.state === "done" || opts.state === "undone" ? (await db.aiActionLog.findMany({ where: { undoneAt: { not: null }, proposalId: { not: null } }, select: { proposalId: true }, orderBy: { createdAt: "desc" }, take: 5000 })).map((a) => a.proposalId!) : [];
  const where: Prisma.AiProposalWhereInput = {
    AND: [seen, opts.state ? STATE_WHERE[opts.state] : { status: { in: ["EXECUTED", "FAILED"] } }, ...(opts.state === "undone" ? [{ id: { in: undoneIds } }] : opts.state === "done" && undoneIds.length ? [{ id: { notIn: undoneIds } }] : [])],
  };
  if (opts.cursor && !(await db.aiProposal.findFirst({ where: { AND: [where, { id: opts.cursor }] }, select: { id: true } }))) return empty;
  const rows = await db.aiProposal.findMany({ where, orderBy: [{ executedAt: "desc" }, { id: "desc" }], take: take + 1, ...(opts.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}) });
  const page = rows.slice(0, take);
  return { items: await itemsOf(v.tenantId, page, now), nextCursor: rows.length > take ? page[page.length - 1]!.id : null, undoWarning: UNDO_WARNING };
}

type Row = { id: string; status: string; kind: string; summary: string; resultNote: string | null; executedAt: Date | null; autoGrantId: string | null; autoClientName: string | null };

async function itemsOf(tenantId: string, rows: Row[], now: Date): Promise<AtOnceItem[]> {
  const db = tenantDb({ tenantId });
  const [logs, grants] = await Promise.all([
    db.aiActionLog.findMany({ where: { proposalId: { in: rows.map((r) => r.id) }, NOT: { kind: { startsWith: "undo:" } } }, select: { proposalId: true, entityType: true, entityId: true, undoableUntil: true, undoneAt: true, undoneById: true } }),
    prisma.mcpOAuthGrant.findMany({ where: { tenantId, id: { in: [...new Set(rows.map((r) => r.autoGrantId ?? ""))] } }, select: { id: true, userId: true, clientId: true, clientName: true, redirectHost: true } }),
  ]);
  const people = new Map((await prisma.user.findMany({ where: { id: { in: [...new Set([...grants.map((g) => g.userId), ...logs.map((l) => l.undoneById ?? "")])] } }, select: { id: true, name: true } })).map((u) => [u.id, u.name?.trim() || PERSON])); // ไม่ส่งอีเมล
  return rows.map((r) => {
    const log = logs.find((l) => l.proposalId === r.id);
    const g = grants.find((x) => x.id === r.autoGrantId);
    const state: AtOnceState = r.status === "FAILED" ? "unknown" : r.resultNote === null ? "working" : log?.undoneAt ? "undone" : "done";
    const open = !!log?.undoableUntil && log.undoableUntil.getTime() >= now.getTime();
    const undoable = state === "done" && open;
    return {
      id: r.id,
      at: r.executedAt?.toISOString() ?? null,
      state,
      kind: r.kind,
      label: LABELS[r.kind] ?? r.kind,
      summary: r.summary,
      app: { connectionId: r.autoGrantId ?? "", name: g?.clientName ?? r.autoClientName ?? "", host: g?.redirectHost ?? "", known: !!g && knownConnection(g) },
      by: { userId: g?.userId ?? null, name: people.get(g?.userId ?? "") ?? PERSON },
      entity: log?.entityType && log.entityId ? { type: log.entityType, id: log.entityId } : null,
      undoable,
      undoUntil: undoable ? log!.undoableUntil!.toISOString() : null,
      undoNote: undoable ? null : state === "unknown" ? UNKNOWN_RESULT_NOTE : state === "working" ? "กำลังทำอยู่" : state === "undone" ? "ย้อนไปแล้ว" : !log ? "ไม่มีข้อมูลสำหรับย้อน — แก้ที่รายการจริง" : "เกิน 24 ชั่วโมง ย้อนไม่ได้แล้ว",
      undoneAt: log?.undoneAt?.toISOString() ?? null,
      undoneBy: log?.undoneAt ? (people.get(log.undoneById ?? "") ?? PERSON) : null,
    };
  });
}

export type UndoResult = { items: { id: string; ok: boolean; note: string }[]; undone: number; warning: string };

/** ย้อนหลายใบของการเชื่อมเดียว (≤ 50) ใหม่→เก่า ทีละใบด้วยด่านเดิมของปุ่มย้อน — ใบหนึ่งล้มไม่หยุดใบอื่น · `agent` = AI เป็นคนสั่ง (ต้องมี `v.grantId`) */
export async function undoAtOnce(v: Viewer, ids: readonly string[], opts: { agent?: boolean } = {}): Promise<UndoResult> {
  const wanted = [...new Set(ids)].slice(0, UNDO_MAX);
  const [m, seen] = await Promise.all([memberOf(v), sight(v)]);
  const db = tenantDb({ tenantId: v.tenantId });
  const rows = m && seen ? await db.aiProposal.findMany({ where: { AND: [seen, { id: { in: wanted } }] }, orderBy: [{ executedAt: "desc" }, { id: "desc" }], select: { id: true, status: true, resultNote: true, autoGrantId: true, payload: true, kind: true } }) : [];
  if (new Set(rows.map((r) => r.autoGrantId)).size > 1) throw new ApiError(422, "validation", "ย้อนได้ทีละการเชื่อมเดียว — เลือกรายการของแอปเดียวกัน", "Undo works for one connection at a time.");
  const out: UndoResult = { items: wanted.filter((id) => !rows.some((r) => r.id === id)).map((id) => ({ id, ok: false, note: NOT_FOUND })), undone: 0, warning: UNDO_WARNING };
  const ctx = { tenantId: v.tenantId, actor: aiMemberActor(v.tenantId, v.userId, m ?? { role: "STAFF", unitAccess: [], permissions: {} }) };
  for (const r of rows) {
    out.items.push({ id: r.id, ...(await undoOne(ctx, r, opts.agent === true)) });
  }
  out.undone = out.items.filter((x) => x.ok).length;
  return out;
}

async function undoOne(ctx: Parameters<typeof undoAction>[0], r: { id: string; status: string; resultNote: string | null }, agent: boolean): Promise<{ ok: boolean; note: string }> {
  if (r.status === "FAILED") return { ok: false, note: UNKNOWN_RESULT_NOTE };
  if (r.resultNote === null) return { ok: false, note: "รายการนี้กำลังทำอยู่ — รอสักครู่แล้วลองใหม่" };
  const log = await tenantDb({ tenantId: ctx.tenantId }).aiActionLog.findFirst({ where: { proposalId: r.id, NOT: { kind: { startsWith: "undo:" } } }, select: { id: true, kind: true, entityId: true, payload: true } });
  if (!log) return { ok: false, note: "ไม่มีข้อมูลสำหรับย้อน — แก้ที่รายการจริง" };
  try {
    if (agent && !(await staysOnBoard(ctx.tenantId, log))) return { ok: false, note: "การย้อนนี้มีผลออกนอกบอร์ด (ลูกค้า ระบบอื่น หรือเว็บฮุค) — ให้คนกดย้อนในแอปเลขา (A person must undo this in the Leka app.)" };
    const u = await undoAction(ctx, log.id, new Date(), { agent });
    return { ok: u.ok, note: u.note };
  } catch (e) {
    await logOps("WARN", "ai.immediate", "ย้อนงานที่ AI ทำไม่สำเร็จ", { tenantId: ctx.tenantId, detail: `${r.id} ${e instanceof Error ? e.name : typeof e}` }).catch(() => undefined);
    return { ok: false, note: "ย้อนรายการไม่สำเร็จ ลองใหม่อีกครั้ง" };
  }
}

/** การย้อนนี้จบในบอร์ดไหม — ด่านเดียวกับการทำทันที (การ์ดไม่ผูกระบบอื่น ไม่เข้า/ออกคอลัมน์เสร็จ ไม่มีเว็บฮุค/กฎที่ออกนอกมือ) */
async function staysOnBoard(tenantId: string, log: { kind: string; entityId: string | null; payload: Prisma.JsonValue }): Promise<boolean> {
  const card = log.entityId ? await prisma.kanbanCard.findFirst({ where: { id: log.entityId, tenantId }, select: { id: true, systemId: true, columnId: true } }) : null;
  if (!card) return true; // ไม่มีการ์ดแล้ว = ตัวย้อนตอบเหตุผลเอง
  const before = (log.payload as { before?: { columnId?: unknown } } | null)?.before?.columnId;
  const toColumnId = log.kind === "kanban.cards.move" && typeof before === "string" ? before : card.columnId;
  const cleared = await kanbanRiskCleared({ tenantId, systemId: card.systemId }, "cards.move", { id: card.id }, { toColumnId });
  return ["linkedCard", "dormRepairCard", "doneColumn", "outboundEffect"].every((c) => cleared.has(c));
}

// ─────────────────────────────── สรุปรายวัน ───────────────────────────────

const DAY_MS = 86_400_000;
const bkkDay = (d: Date): string => new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
const rangeOf = (day: string): { gte: Date; lt: Date } => { const s = new Date(`${day}T00:00:00+07:00`); return { gte: s, lt: new Date(s.getTime() + DAY_MS) }; };

/** ตัวเลขของวันหนึ่ง (วันไทย) — นับอย่างเดียว ไม่เรียกโมเดล · เจ้าของ = ทั้งร้าน คนอื่น = การเชื่อมของตัวเอง */
export async function atOnceSummary(v: Viewer, day?: string): Promise<{ day: string; done: number; undone: number; unknown: number }> {
  const d = day ?? bkkDay(new Date());
  const seen = await sight(v);
  return { day: d, ...(seen ? await countDay(v.tenantId, seen, d) : { done: 0, undone: 0, unknown: 0 }) };
}

async function countDay(tenantId: string, seen: Prisma.AiProposalWhereInput, day: string): Promise<{ done: number; undone: number; unknown: number }> {
  const rows = await tenantDb({ tenantId }).aiProposal.findMany({ where: { AND: [seen, { executedAt: rangeOf(day), status: { in: ["EXECUTED", "FAILED"] } }] }, select: { id: true, status: true } });
  const done = rows.filter((r) => r.status === "EXECUTED").map((r) => r.id);
  const undone = done.length ? new Set((await tenantDb({ tenantId }).aiActionLog.findMany({ where: { proposalId: { in: done }, undoneAt: { not: null } }, select: { proposalId: true } })).map((l) => l.proposalId)).size : 0;
  return { done: done.length, undone, unknown: rows.length - done.length };
}

type DailyDeps = { tenantIds?: string[]; push?: (tenantId: string, userIds: string[], msg: { title: string; body: string; data?: Record<string, unknown> }) => Promise<unknown> };

/** งานรายวัน: เมื่อวาน (วันไทย) AI ทำอะไรไปบ้าง → ใบแจ้งในแอป + push ถึงเจ้าของร้านทุกคน เฉพาะร้านที่มีรายการ · รันซ้ำ = ไม่ส่งซ้ำ · คืนจำนวนใบ */
export async function sweepAtOnceDaily(now: Date, deps: DailyDeps = {}): Promise<number> {
  const day = bkkDay(new Date(now.getTime() - DAY_MS));
  const title = `AI ทำแทนไปเมื่อ ${new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" }).format(rangeOf(day).gte)}`;
  const shops = await prisma.aiProposal.findMany({ where: { autoGrantId: { not: null }, executedAt: rangeOf(day), ...(deps.tenantIds ? { tenantId: { in: deps.tenantIds } } : {}) }, distinct: ["tenantId"], select: { tenantId: true } });
  let sent = 0;
  for (const { tenantId } of shops) {
    try {
      const c = await countDay(tenantId, { autoGrantId: { not: null } }, day);
      if (c.done + c.unknown === 0) continue;
      const body = [`ทำทันที ${c.done} รายการ`, ...(c.undone ? [`ย้อนแล้ว ${c.undone}`] : []), ...(c.unknown ? [`ไม่ทราบผล ${c.unknown} (ตรวจที่รายการจริง)`] : [])].join(" · ") + " — ดูและย้อนได้ในแอปเลขา";
      const owners = (await prisma.membership.findMany({ where: { tenantId, role: "OWNER", acceptedAt: { not: null } }, select: { userId: true } })).map((m) => m.userId);
      const had = new Set((await prisma.appNotification.findMany({ where: { tenantId, title, recipientUserId: { in: owners } }, select: { recipientUserId: true } })).map((n) => n.recipientUserId));
      const todo = owners.filter((u) => !had.has(u));
      if (!todo.length) continue;
      await prisma.appNotification.createMany({ data: todo.map((recipientUserId) => ({ tenantId, recipientUserId, title, body })) });
      sent += todo.length;
      await (deps.push ?? sendPushToUsers)(tenantId, todo, { title, body, data: { type: "ai.at_once.daily", day } });
    } catch (e) {
      await logOps("WARN", "cron", "sweepAtOnceDaily (สรุปงานที่ AI ทำ) ล้มในร้านหนึ่ง", { tenantId, detail: e instanceof Error ? e.message.slice(0, 300) : typeof e }).catch(() => undefined);
    }
  }
  return sent;
}
