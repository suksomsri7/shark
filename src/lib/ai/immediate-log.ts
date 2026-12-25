// immediate-log.ts — รายการ "AI ทำไปแล้ว" ย้อน และสรุปรายวัน (native B2e · CONTRACT 8.6 · ใบงาน B2 ข้อ 3.5)
//
// แหล่งข้อมูลเดียว = แถวข้อเสนอที่ `autoGrantId` ไม่ว่าง (เขียนก่อนลงมือเสมอ) · `AiActionLog` ใช้แค่ปุ่มย้อน — หายไปรายการยังอยู่
// ผู้เรียก: คำสั่งของจอแอป (โมดูล assistant) และเครื่องมือ MCP `leka_actions` / `leka_undo` (`mcp/at-once-tools.ts` — จำกัดที่การเชื่อมตัวเอง)
// 🔴 คนย้อนได้เสมอแม้ระบบ/ร้าน/แพลตฟอร์มปิดทำทันทีแล้ว (G5) · AI ย้อนเอง = ต้องส่งด่าน `byAgent` จาก `immediate.ts` (ปิดไว้ก่อน — B2-R4)
import type { Prisma } from "@prisma/client";
import { prisma, tenantDb } from "@/lib/core/db";
import { logOps } from "@/lib/core/ops";
import { evaluate, type MembershipCtx } from "@/lib/core/rbac";
import { AT_ONCE_VIA } from "@/lib/api/actor";
import { ApiError } from "@/lib/api/respond";
import { connectionName } from "@/lib/oauth/config";
import { aiMemberActor } from "./actor";
import { UNKNOWN_RESULT_NOTE } from "./immediate-outcome";
import { touchedCards } from "./kanban-risk-state";
import { CHANGED_SINCE, UNDOABLE_KINDS, undoAction, type AgentUndo } from "./secretary/actions";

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
  app: { connectionId: string; name: string; vendor: string | null; host: string; known: boolean };
  by: { userId: string | null; name: string };
  entity: { type: string; id: string } | null;
  undoable: boolean;
  undoUntil: string | null;
  /** มีคนทำงานต่อในการ์ดที่ AI สร้าง — จอต้องเตือนก่อนกดย้อน */
  changedSince: boolean;
  /** เหตุที่ย้อนไม่ได้ / คำเตือนก่อนย้อน */
  undoNote: string | null;
  undoneAt: string | null;
  undoneBy: string | null;
  undoneByAi: boolean;
};

type Viewer = { tenantId: string; userId: string; /** จำกัดที่การเชื่อมเดียว (MCP) */ grantId?: string };
const LABELS: Readonly<Record<string, string>> = { "kanban.cards.create": "สร้างการ์ดงาน", "kanban.cards.move": "ย้ายการ์ดงาน" };
const NOT_FOUND = "ไม่พบรายการนี้";
const PERSON = "คนในร้าน";
const idsOf = (payload: unknown): Record<string, unknown> => ((payload as { ids?: Record<string, unknown> } | null)?.ids ?? {});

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
  // cursor = ตำแหน่ง (เวลาทำ · รหัส) ไม่ใช่รหัสแถว: แถวท้ายหน้าออกจากตัวกรองไปแล้ว (ถูกย้อน) หน้าถัดไปยังต่อถูกที่ (B2-R8 ข้อ 4)
  const at = opts.cursor ? /^(\d{1,15})\.([\w-]{1,40})$/.exec(opts.cursor) : null;
  if (opts.cursor && !at) return empty;
  const on = at ? new Date(Number(at[1])) : null;
  const past: Prisma.AiProposalWhereInput = on ? { OR: [{ executedAt: { lt: on } }, { executedAt: on, id: { lt: at![2]! } }] } : {};
  const rows = await db.aiProposal.findMany({ where: { AND: [where, { executedAt: { not: null } }, past] }, orderBy: [{ executedAt: "desc" }, { id: "desc" }], take: take + 1 });
  const page = rows.slice(0, take);
  return { items: await itemsOf(v, page, now), nextCursor: rows.length > take ? `${page[page.length - 1]!.executedAt!.getTime()}.${page[page.length - 1]!.id}` : null, undoWarning: UNDO_WARNING };
}

type Row = { id: string; status: string; kind: string; summary: string; resultNote: string | null; executedAt: Date | null; autoGrantId: string | null; autoClientName: string | null };

async function itemsOf(v: Viewer, rows: Row[], now: Date): Promise<AtOnceItem[]> {
  const { tenantId } = v;
  const db = tenantDb({ tenantId });
  const [me, all, grants] = await Promise.all([
    memberOf(v),
    db.aiActionLog.findMany({ where: { proposalId: { in: rows.map((r) => r.id) } }, select: { proposalId: true, kind: true, payload: true, entityType: true, entityId: true, undoableUntil: true, undoneAt: true, undoneById: true } }),
    prisma.mcpOAuthGrant.findMany({ where: { tenantId, id: { in: [...new Set(rows.map((r) => r.autoGrantId ?? ""))] } }, select: { id: true, userId: true, clientId: true, clientName: true, redirectHost: true } }),
  ]);
  const [logs, undos] = [all.filter((l) => !l.kind.startsWith("undo:")), all.filter((l) => l.kind.startsWith("undo:"))];
  const touched = await touchedCards(tenantId, logs.filter((l) => l.kind === "kanban.cards.create" && !l.undoneAt && l.entityId).map((l) => l.entityId!));
  // การ์ดไม่อยู่บนบอร์ดแล้ว (คนเก็บเอง) หรือไม่ได้อยู่คอลัมน์ที่ AI ย้ายไว้ = ย้อนไม่ได้แล้ว (B2-R7 S-6 · B2-R8 ข้อ 9ค)
  const onCard = logs.filter((l) => l.entityType === "kanban.card" && !l.undoneAt && l.entityId).map((l) => l.entityId!);
  const columnNow = new Map(onCard.length ? (await prisma.kanbanCard.findMany({ where: { tenantId, id: { in: onCard }, status: "ACTIVE" }, select: { id: true, columnId: true } })).map((c) => [c.id, c.columnId]) : []);
  const people = new Map((await prisma.user.findMany({ where: { id: { in: [...new Set([...grants.map((g) => g.userId), ...logs.map((l) => l.undoneById ?? "")])] } }, select: { id: true, name: true } })).map((u) => [u.id, u.name?.trim() || PERSON])); // ไม่ส่งอีเมล
  return rows.map((r) => {
    const log = logs.find((l) => l.proposalId === r.id);
    const g = grants.find((x) => x.id === r.autoGrantId);
    const state: AtOnceState = r.status === "FAILED" ? "unknown" : r.resultNote === null ? "working" : log?.undoneAt ? "undone" : "done";
    const open = !!log?.undoableUntil && log.undoableUntil.getTime() >= now.getTime();
    const spec = Object.hasOwn(UNDOABLE_KINDS, r.kind) ? UNDOABLE_KINDS[r.kind] : undefined;
    const may = !!me && !!spec && evaluate(me, spec.undoPermission);
    const onBoard = state === "done" && log?.entityType === "kanban.card" && log.entityId ? columnNow.get(log.entityId) : undefined;
    const gone = state === "done" && log?.entityType === "kanban.card" && onBoard === undefined;
    const moved = !gone && state === "done" && r.kind === "kanban.cards.move" && onBoard !== (log?.payload as { after?: { columnId?: unknown } } | null)?.after?.columnId;
    const undoable = state === "done" && open && may && !gone && !moved;
    const changedSince = state === "done" && !!log?.entityId && r.kind === "kanban.cards.create" && touched.has(log.entityId);
    const byAi = undos.some((u) => u.proposalId === r.id && idsOf(u.payload).via === AT_ONCE_VIA);
    const app = connectionName({ clientId: g?.clientId ?? "", redirectHost: g?.redirectHost ?? "", clientName: g?.clientName ?? r.autoClientName ?? "" });
    return {
      id: r.id,
      at: r.executedAt?.toISOString() ?? null,
      state,
      kind: r.kind,
      label: LABELS[r.kind] ?? r.kind,
      summary: r.summary,
      app: { connectionId: r.autoGrantId ?? "", name: app.name, vendor: app.vendor, host: g?.redirectHost ?? "", known: app.known },
      by: { userId: g?.userId ?? null, name: people.get(g?.userId ?? "") ?? PERSON },
      entity: log?.entityType && log.entityId ? { type: log.entityType, id: log.entityId } : null,
      undoable,
      undoUntil: undoable ? log!.undoableUntil!.toISOString() : null,
      changedSince,
      undoNote: undoable ? (changedSince ? `${CHANGED_SINCE} — ย้อน = เก็บการ์ดพร้อมงานของเขาเข้าคลัง` : null) : state === "unknown" ? UNKNOWN_RESULT_NOTE : state === "working" ? "กำลังทำอยู่" : state === "undone" ? "ย้อนไปแล้ว" : !log ? "ไม่มีข้อมูลสำหรับย้อน — แก้ที่รายการจริง" : gone ? "การ์ดนี้ถูกเก็บเข้าคลังไปแล้ว — ไม่ต้องย้อน" : moved ? "การ์ดไม่ได้อยู่คอลัมน์ที่ AI ย้ายไว้แล้ว — ถ้า AI เป็นคนย้ายต่อ ให้ย้อนรายการล่าสุดก่อน" : open ? "คุณยังไม่มีสิทธิ์ย้อนรายการนี้ — ให้เจ้าของร้านเป็นคนย้อน" : "เกิน 24 ชั่วโมง ย้อนไม่ได้แล้ว",
      undoneAt: log?.undoneAt?.toISOString() ?? null,
      undoneBy: log?.undoneAt ? ((name: string) => (byAi ? `AI ย้อน (ในนาม ${name})` : name))(people.get(log.undoneById ?? "") ?? PERSON) : null,
      undoneByAi: !!log?.undoneAt && byAi,
    };
  });
}

export type UndoItem = {
  id: string;
  ok: boolean;
  note: string;
  /** มีคนทำต่อในการ์ดนี้ — ส่งรหัสนี้มาใน `confirmChanged` จึงจะย้อน (B2-R6 B-4) */
  needsConfirm?: true;
  /** ล้มชั่วคราว ยังไม่ได้ย้อน — ลองใหม่ได้ */
  retry?: true;
};
export type UndoResult = { items: UndoItem[]; undone: number; warning: string };

/** ย้อนหลายใบของการเชื่อมเดียว (≤ 50) ใหม่→เก่า ทีละใบด้วยด่านเดิมของปุ่มย้อน — ใบหนึ่งล้มไม่หยุดใบอื่น · `byAgent` = AI เป็นคนสั่ง: ด่านรายใบ (ข้อความ = ไม่ให้ย้อน) */
export async function undoAtOnce(v: Viewer, ids: readonly string[], opts: { confirmChanged?: readonly string[]; byAgent?: (r: UndoRow, log: UndoLog) => Promise<AgentUndo | string> } = {}): Promise<UndoResult> {
  const wanted = [...new Set(ids)].slice(0, UNDO_MAX);
  const [m, seen] = await Promise.all([memberOf(v), sight(v)]);
  const db = tenantDb({ tenantId: v.tenantId });
  const rows = m && seen ? await db.aiProposal.findMany({ where: { AND: [seen, { id: { in: wanted } }] }, orderBy: [{ executedAt: "desc" }, { id: "desc" }], select: { id: true, status: true, resultNote: true, autoGrantId: true, payload: true, kind: true } }) : [];
  if (new Set(rows.map((r) => r.autoGrantId)).size > 1) throw new ApiError(422, "validation", "ย้อนได้ทีละการเชื่อมเดียว — เลือกรายการของแอปเดียวกัน", "Undo works for one connection at a time.");
  const out: UndoResult = { items: wanted.filter((id) => !rows.some((r) => r.id === id)).map((id) => ({ id, ok: false, note: NOT_FOUND })), undone: 0, warning: UNDO_WARNING };
  const ctx = { tenantId: v.tenantId, actor: aiMemberActor(v.tenantId, v.userId, m ?? { role: "STAFF", unitAccess: [], permissions: {} }) };
  for (const r of rows) {
    out.items.push({ id: r.id, ...(await undoOne(ctx, r, opts)) });
  }
  out.undone = out.items.filter((x) => x.ok).length;
  return out;
}

export type UndoRow = { id: string; status: string; resultNote: string | null; kind: string };
export type UndoLog = { id: string; kind: string; entityId: string | null; payload: unknown };

async function undoOne(ctx: Parameters<typeof undoAction>[0], r: UndoRow, { confirmChanged = [], byAgent }: NonNullable<Parameters<typeof undoAtOnce>[2]>): Promise<Omit<UndoItem, "id">> {
  if (r.status === "FAILED") return { ok: false, note: UNKNOWN_RESULT_NOTE };
  if (r.resultNote === null) return { ok: false, note: "รายการนี้กำลังทำอยู่ — รอสักครู่แล้วลองใหม่", retry: true };
  const log = await tenantDb({ tenantId: ctx.tenantId }).aiActionLog.findFirst({ where: { proposalId: r.id, NOT: { kind: { startsWith: "undo:" } } }, select: { id: true, kind: true, entityId: true, payload: true } });
  if (!log) return { ok: false, note: "ไม่มีข้อมูลสำหรับย้อน — แก้ที่รายการจริง" };
  try {
    const agent = byAgent ? await byAgent(r, log) : undefined;
    if (typeof agent === "string") return { ok: false, note: agent };
    const u = await undoAction(ctx, log.id, new Date(), agent ? { agent } : { confirmChanged: confirmChanged.includes(r.id) });
    if (!u.ok) return { ...u, ...(!u.needsConfirm && /ลองใหม่/.test(u.note) ? { retry: true as const } : {}) };
    return u;
  } catch (e) {
    await logOps("WARN", "ai.immediate", "ย้อนงานที่ AI ทำไม่สำเร็จ", { tenantId: ctx.tenantId, detail: `${r.id} ${e instanceof Error ? e.name : typeof e}` }).catch(() => undefined);
    return { ok: false, note: "ย้อนรายการไม่สำเร็จ ลองใหม่อีกครั้ง", retry: true };
  }
}

// ─────────────────────────────── สรุปรายวัน ───────────────────────────────

const DAY_MS = 86_400_000;
const bkkDay = (d: Date): string => new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
const rangeOf = (day: string): { gte: Date; lt: Date } => { const s = new Date(`${day}T00:00:00+07:00`); return { gte: s, lt: new Date(s.getTime() + DAY_MS) }; };

/** ตัวเลขของวันหนึ่ง (วันไทย) — นับอย่างเดียว ไม่เรียกโมเดล · เจ้าของ = ทั้งร้าน คนอื่น = การเชื่อมของตัวเอง */
export async function atOnceSummary(v: Viewer, day?: string): Promise<{ day: string; done: number; undone: number; unknown: number }> {
  const d = day ?? bkkDay(new Date());
  const at = new Date(`${d}T00:00:00+07:00`);
  if (Number.isNaN(at.getTime()) || bkkDay(at) !== d) throw new ApiError(422, "validation", "วันที่ไม่ถูกต้อง — ใช้รูปแบบ ปี-เดือน-วัน เช่น 2026-12-24", "day must be a real calendar date (YYYY-MM-DD).");
  const seen = await sight(v);
  return { day: d, ...(seen ? await countDay(v.tenantId, seen, d) : { done: 0, undone: 0, unknown: 0 }) };
}

async function countDay(tenantId: string, seen: Prisma.AiProposalWhereInput, day: string): Promise<{ done: number; undone: number; unknown: number }> {
  const rows = await tenantDb({ tenantId }).aiProposal.findMany({ where: { AND: [seen, { executedAt: rangeOf(day), status: { in: ["EXECUTED", "FAILED"] } }] }, select: { id: true, status: true } });
  const done = rows.filter((r) => r.status === "EXECUTED").map((r) => r.id);
  const undone = done.length ? new Set((await tenantDb({ tenantId }).aiActionLog.findMany({ where: { proposalId: { in: done }, undoneAt: { not: null } }, select: { proposalId: true } })).map((l) => l.proposalId)).size : 0;
  return { done: done.length, undone, unknown: rows.length - done.length };
}

/** งานรายวัน: เมื่อวาน (วันไทย) AI ทำอะไรไปบ้าง → ใบแจ้งในแอปถึงเจ้าของร้านทุกคน เฉพาะร้านที่มีรายการ · รันซ้ำ = ไม่ส่งซ้ำ · คืนจำนวนใบ · 🔴 ไม่ส่ง push (งานนี้รันตี 3) จนเจ้าของตัดสิน — B2-R4 N7 */
export async function sweepAtOnceDaily(now: Date, deps: { tenantIds?: string[] } = {}): Promise<number> {
  const day = bkkDay(new Date(now.getTime() - DAY_MS));
  const title = `AI ทำแทนไปเมื่อ ${new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" }).format(rangeOf(day).gte)}`;
  const shops = await prisma.aiProposal.findMany({ where: { autoGrantId: { not: null }, executedAt: rangeOf(day), ...(deps.tenantIds ? { tenantId: { in: deps.tenantIds } } : {}) }, distinct: ["tenantId"], select: { tenantId: true } });
  let sent = 0;
  for (const { tenantId } of shops) {
    try {
      const c = await countDay(tenantId, { autoGrantId: { not: null } }, day);
      if (c.done + c.unknown === 0) continue;
      const body = [`ทำทันที ${c.done} รายการ`, ...(c.undone ? [`ย้อนแล้ว ${c.undone}`] : []), ...(c.unknown ? [`ไม่ทราบผล ${c.unknown} (ตรวจที่รายการจริง)`] : [])].join(" · ");
      const owners = (await prisma.membership.findMany({ where: { tenantId, role: "OWNER", acceptedAt: { not: null } }, select: { userId: true } })).map((m) => m.userId);
      const had = new Set((await prisma.appNotification.findMany({ where: { tenantId, title, recipientUserId: { in: owners } }, select: { recipientUserId: true } })).map((n) => n.recipientUserId));
      const todo = owners.filter((u) => !had.has(u));
      if (!todo.length) continue;
      await prisma.appNotification.createMany({ data: todo.map((recipientUserId) => ({ tenantId, recipientUserId, title, body })) });
      sent += todo.length;
    } catch (e) {
      await logOps("WARN", "cron", "sweepAtOnceDaily (สรุปงานที่ AI ทำ) ล้มในร้านหนึ่ง", { tenantId, detail: e instanceof Error ? e.message.slice(0, 300) : typeof e }).catch(() => undefined);
    }
  }
  return sent;
}
