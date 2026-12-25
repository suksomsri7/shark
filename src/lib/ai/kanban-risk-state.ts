// kanban-risk-state.ts — ตัวตรวจ `byState` ของตารางชั้นบอร์ดงาน (native B2-R1 · `lib/modules/kanban/api/risk-tiers.ts`)
//
// คืนชื่อเงื่อนไขที่ตรวจฐานแล้วว่า **ไม่** เข้า ⇒ ส่งต่อให้ `tierOf(op, { input, cleared })` · หาไม่เจอ/ไม่แน่ใจ = ไม่คืน = ถือว่าเข้า (ชั้นสูง)
// อยู่ชั้น AI ไม่ใช่ในโมดูลบอร์ดงาน: ต้องอ่านกิจกรรม CRM ที่ชี้มาหาการ์ด (โมดูลบอร์ดงานไม่รู้จัก CRM)
// 🔴 ผู้เรียกคือ `ai/immediate.ts` (ทำทันที): ก่อนลงมือ และซ้ำในธุรกรรมของ `moveCard` (ส่ง `db`)

import type { Prisma } from "@prisma/client";
import { AT_ONCE_REF, AT_ONCE_UNDO_REF } from "@/lib/api/actor";
import { prisma } from "@/lib/core/db";

/** `sourceKey` ของการ์ดแจ้งซ่อมหอ (= `REPAIR_CARD_PREFIX` ของ platform/kanban-bridges.ts) */
const REPAIR_SOURCE_PREFIX = "dorm.repair#";

type Input = Record<string, unknown>;

/** คำสั่งที่ทำกับการ์ดที่มีอยู่แล้วและตารางชั้นมี `byState` → การ์ดใบไหน (ข้อในเช็คลิสต์ = การ์ดของข้อนั้น) */
const ON_CARD = new Set(["cards.move", "cards.complete", "cards.mirror", "cards.assignees.set", "comments.create"]);
async function cardIdsOf(db: Prisma.TransactionClient, tenantId: string, opId: string, params: Record<string, string>, input: Input): Promise<string[]> {
  if (opId === "cards.bulk") return Array.isArray(input.cardIds) ? [...new Set(input.cardIds.map(String))] : [];
  if (!params.id) return [];
  if (ON_CARD.has(opId)) return [params.id];
  if (opId !== "checklist-items.update") return [];
  const item = await db.kanbanChecklistItem.findFirst({ where: { id: params.id, tenantId }, select: { checklist: { select: { cardId: true } } } });
  return item ? [item.checklist.cardId] : [];
}

/** การกระทำของกฎบอร์ดที่จบในการ์ดใบนั้นและย้อนตามได้ — นอกรายการนี้ (webhook · open_approval · create_card · archive · ชนิดใหม่) = ผลออกนอกมือ */
const CALM_ACTIONS = new Set(["add_label", "remove_label", "assign", "unassign_all", "set_due", "add_checklist", "comment", "notify", "move_column"]);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/**
 * H1 (B2-R3) ▸ สร้าง/ย้ายการ์ดในบอร์ดนี้มีผลต่อเนื่องที่ย้อนไม่ตามไหม: กฎของบอร์ดที่เปิดอยู่ (ทุก event — กฎหนึ่งจุดกฎถัดไปได้ · เว้นปุ่มที่คนต้องกด) ·
 *   เว็บฮุคของร้านที่รับ event ของบอร์ดงาน · กฎระดับร้านที่ยิงเว็บฮุคหรือเป็นของระบบอื่น ◂
 */
async function outbound(db: Prisma.TransactionClient, tenantId: string, boardIds: string[]): Promise<boolean> {
  const [hooks, rules] = await Promise.all([
    db.webhookEndpoint.findMany({ where: { tenantId, active: true }, select: { eventsJson: true } }),
    db.automationRule.findMany({ where: { tenantId, enabled: true, OR: [{ boardId: { in: boardIds } }, { boardId: null, event: { startsWith: "kanban." } }] }, select: { boardId: true, kind: true, scope: true, actionType: true, actions: true } }),
  ]);
  if (hooks.some((h) => { const ev = list(h.eventsJson); return ev.length === 0 || ev.some((e) => typeof e !== "string" || e.startsWith("kanban.")); })) return true;
  if (rules.some((r) => r.boardId === null && (r.actionType !== "NOTIFY" || r.scope !== "KANBAN"))) return true;
  const actions = rules.filter((r) => r.boardId !== null && !r.kind.endsWith("_BUTTON")).flatMap((r) => (Array.isArray(r.actions) ? r.actions : [null])) as ({ type?: unknown; params?: { columnId?: unknown } } | null)[];
  if (actions.some((a) => typeof a?.type !== "string" || !CALM_ACTIONS.has(a.type))) return true;
  const columns = [...new Set(actions.filter((a) => a?.type === "move_column").map((a) => String(a?.params?.columnId ?? "")))];
  return columns.length > 0 && (await db.kanbanColumn.count({ where: { tenantId, id: { in: columns }, isDoneColumn: false } })) !== columns.length;
}

/**
 * การ์ดที่**คน**ทำงานต่อหลังถูกสร้าง — B2-R4 N3 · B2-R5 R2 · B2-R6 A-1
 *   ดูทั้งประวัติ ความเห็น ไฟล์แนบ และเช็กลิสต์ (สองอย่างหลังมีทางเพิ่มที่ไม่เขียนประวัติ) · การ์ดที่ AI สร้างไม่มีเช็กลิสต์ตั้งต้น
 *   ไม่นับ: การสร้างและการมอบหมายที่เกิดตอนสร้าง (`onCreate`) · ที่ AI ทำทันที/ย้อนเอง · ที่กฎทำ (`data.automation` / `automationRuleId` · ปุ่มกฎที่คนกดมีผู้กระทำ จึงนับ)
 *   🔴 เช็กลิสต์ที่กฎเพิ่มแยกจากของคนไม่ได้ (ไม่มีช่องบอกที่มา) = นับว่ามีคนทำต่อ
 * @param opts.strict ทาง AI ย้อน: ประวัติไร้ผู้กระทำที่ไม่รู้ว่ากฎใดทำ = นับด้วย
 */
export async function touchedCards(tenantId: string, cardIds: string[], opts: { strict?: boolean; db?: Prisma.TransactionClient } = {}): Promise<ReadonlySet<string>> {
  if (cardIds.length === 0) return new Set();
  const db = opts.db ?? (prisma as unknown as Prisma.TransactionClient);
  const on = { tenantId, cardId: { in: cardIds } };
  const [rows, comments, files, lists] = await Promise.all([
    db.kanbanActivity.findMany({ where: { ...on, type: { not: "CARD_CREATED" } }, select: { cardId: true, actorUserId: true, data: true } }),
    db.kanbanComment.findMany({ where: { ...on, automationRuleId: null, deletedAt: null }, select: { cardId: true }, distinct: ["cardId"] }),
    db.kanbanAttachment.findMany({ where: { ...on, deletedAt: null }, select: { cardId: true }, distinct: ["cardId"] }),
    db.kanbanChecklist.findMany({ where: on, select: { cardId: true }, distinct: ["cardId"] }),
  ]);
  const counts = (r: { actorUserId: string | null; data: unknown }): boolean => {
    const { ref, onCreate, automation } = (r.data ?? {}) as { ref?: unknown; onCreate?: unknown; automation?: unknown };
    if (onCreate === true || (typeof ref === "string" && (ref.startsWith(AT_ONCE_REF) || ref.startsWith(AT_ONCE_UNDO_REF)))) return false;
    return r.actorUserId !== null || (opts.strict === true && !automation);
  };
  return new Set([...rows.filter(counts), ...comments, ...files, ...lists].map((r) => r.cardId!));
}

export async function kanbanRiskCleared(ctx: { tenantId: string; systemId: string; userId?: string }, opId: string, params: Record<string, string>, input: Input, db: Prisma.TransactionClient = prisma as unknown as Prisma.TransactionClient): Promise<ReadonlySet<string>> {
  const cleared = new Set<string>();
  const at = { tenantId: ctx.tenantId, systemId: ctx.systemId };
  if (opId === "cards.create") {
    // มอบหมายคนอื่น = แจ้งเตือนถึงเขา (push/อีเมล) ถอนคืนไม่ได้
    const toSelf = input.assigneeUserId == null || input.assigneeUserId === ctx.userId;
    if (toSelf && params.id && !(await outbound(db, ctx.tenantId, [params.id]))) cleared.add("outboundEffect");
    return cleared;
  }
  const ids = await cardIdsOf(db, ctx.tenantId, opId, params, input);
  if (ids.length === 0) return cleared;
  const cards = await db.kanbanCard.findMany({ where: { id: { in: ids }, ...at }, select: { id: true, mirrorOfId: true, boardId: true, completedAt: true, column: { select: { isDoneColumn: true } }, board: { select: { visibility: true } } } });
  if (cards.length !== ids.length) return cleared;

  if (opId === "cards.mirror" && cards.every((c) => c.board.visibility === "TENANT")) cleared.add("sourceBoardPrivate");

  // ต้นฉบับ + การ์ดสะท้อนทุกใบ: ปิดใบใดใบหนึ่งมีผลถึงกัน
  const sources = cards.map((c) => c.mirrorOfId ?? c.id);
  const family = await db.kanbanCard.findMany({ where: { tenantId: ctx.tenantId, OR: [{ id: { in: [...ids, ...sources] } }, { mirrorOfId: { in: sources } }] }, select: { id: true, sourceKey: true, boardId: true } });
  if (!family.some((c) => c.sourceKey?.startsWith(REPAIR_SOURCE_PREFIX))) cleared.add("dormRepairCard");

  const all = family.map((c) => c.id);
  const [links, activities, column] = await Promise.all([
    db.kanbanCardLink.count({ where: { tenantId: ctx.tenantId, cardId: { in: all }, removedAt: null, linkType: { not: "URL" } } }),
    db.crmActivity.count({ where: { tenantId: ctx.tenantId, kanbanCardId: { in: all } } }),
    opId === "cards.move" && typeof input.toColumnId === "string" ? db.kanbanColumn.findFirst({ where: { id: input.toColumnId, ...at, status: "ACTIVE" }, select: { isDoneColumn: true } }) : null,
  ]);
  // การ์ดที่ระบบอื่นเปิด (รีวิว บิล งานบุคคล มิเตอร์ อีเมล journey) มีแค่รหัสต้นทาง ไม่มีลิงก์ · รหัสของการ์ดที่ AI สร้างเองไม่นับ
  const foreign = family.some((c) => c.sourceKey !== null && !c.sourceKey.startsWith(AT_ONCE_REF));
  if (links === 0 && activities === 0 && !foreign) cleared.add("linkedCard");
  // เข้า **หรือออก** จากคอลัมน์เสร็จ: ออก = เวลาเสร็จเดิมหาย และย้อนกลับ = แจ้งว่าเสร็จซ้ำ
  if (column?.isDoneColumn === false && cards.every((c) => c.completedAt === null && !c.column.isDoneColumn)) cleared.add("doneColumn");
  if (opId === "cards.move" && !(await outbound(db, ctx.tenantId, [...new Set(family.map((c) => c.boardId))]))) cleared.add("outboundEffect");
  return cleared;
}
