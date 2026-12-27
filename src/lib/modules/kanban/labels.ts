// labels.ts — ป้ายกำกับของบอร์ด (K1.2 · พิมพ์เขียว §5.6)
//
// ป้ายเป็นของ "บอร์ด" ไม่ใช่ของร้าน — ชื่อซ้ำในบอร์ดเดียวกันไม่ได้ (unique(boardId,name))
//
// 🔴 เขียนคู่ช่วงเปลี่ยนผ่าน (§4.6 ข้อ 4): ทุกครั้งที่แถวเชื่อม `KanbanCardLabel` เปลี่ยน
//    ต้องเขียน `KanbanCard.labels` (Json = ชื่อป้าย) ให้ตรงกันในทรานแซกชันเดียวกัน
//    เพราะหน้าจอ/รายงาน/AI ที่ยัง deploy ค้างอยู่รอบก่อนยังอ่าน Json ตัวนี้อยู่
//    (เลิกเขียนได้เมื่อไม่มีโค้ดไหนอ่าน Json แล้ว — คนละ WO)

import type { Prisma } from "@prisma/client";
import { KanbanLabelColor } from "@prisma/client";
import { KanbanNotFoundError } from "./access";
import { logActivity } from "./activity-log";
import { prisma } from "./db";
import { publishBoardSignal, boardSignal } from "./realtime";
import { KANBAN_LIMITS } from "./limits";
import { applyListChange, type ListChange } from "./list-change";
// K3.7 — ป้ายที่ติดบนการ์ดเป็น "เนื้อหาการ์ด": ตั้งผ่าน cardId ที่ส่งมาต้อง resolve ไปต้นฉบับก่อนเสมอ
// (ด่านสิทธิ์ยังเป็นหน้าที่ผู้เรียก — `setCardLabels` ไม่เคย assertCardRole เองมาแต่ไหนแต่ไร เหมือน `cards.setCardAssignees`)
import { MIRROR_SOURCE_ARCHIVED_TH, resolveMirror } from "./mirror";
import type { KanbanCtx } from "./types";

/** 6 สีตามดีไซน์ (D9) — ลำดับนี้คือลำดับที่ backfill/สร้างอัตโนมัติใช้ไล่สี */
export const KANBAN_LABEL_COLORS: readonly KanbanLabelColor[] = [
  KanbanLabelColor.SLATE,
  KanbanLabelColor.BLUE,
  KanbanLabelColor.GREEN,
  KanbanLabelColor.AMBER,
  KanbanLabelColor.RED,
  KanbanLabelColor.PURPLE,
] as const;

export const LABEL_NAME_MAX = 40;
/** เปลี่ยนชื่อ/ลบป้ายไล่เขียนการ์ดทุกใบที่ติด — ป้ายที่ใช้หลายร้อยใบเกิน 5 วิของค่าปริยาย แล้วล้มทั้งคำสั่ง (K3i) */
const LABEL_TX = { maxWait: 15_000, timeout: 60_000 } as const;

export type LabelRow = {
  id: string;
  boardId: string;
  name: string;
  color: KanbanLabelColor;
  sortOrder: number;
};

export type LabelWithCount = LabelRow & { cardCount: number };

type Tx = Prisma.TransactionClient;

// ───────────────────────── ตัวช่วยภายใน ─────────────────────────

/** สีที่ผู้ใช้ส่งมาต้องอยู่ใน 6 สีเท่านั้น — ไม่งั้นโยนข้อความไทย (ไม่ปล่อยให้ไปตายที่ DB เป็น 500 ดิบ) */
function normalizeColor(color: string): KanbanLabelColor {
  const found = KANBAN_LABEL_COLORS.find((c) => c === color);
  if (!found) throw new Error(`สีป้าย "${color}" ใช้ไม่ได้ — เลือกได้เฉพาะ ${KANBAN_LABEL_COLORS.join(" / ")}`);
  return found;
}

function normalizeName(name: string): string {
  const n = name.trim();
  if (!n) throw new Error("ต้องตั้งชื่อป้ายกำกับก่อน");
  if (n.length > LABEL_NAME_MAX) throw new Error(`ชื่อป้ายยาวเกิน ${LABEL_NAME_MAX} ตัวอักษร — ตั้งให้สั้นลง`);
  return n;
}

/** อ่าน `KanbanCard.labels` (Json) เป็น string[] แบบไม่เชื่อรูปข้อมูล (แถวเก่าอาจเพี้ยน) */
function readLabelNames(value: Prisma.JsonValue | null): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((v): v is string => typeof v === "string");
}

/** บอร์ดต้องอยู่ในร้าน+ระบบของ ctx — ไม่ใช่ = "ไม่พบ" (404 ไม่ใช่ 403 · §6.3) */
async function requireBoard(ctx: KanbanCtx, boardId: string): Promise<{ id: string }> {
  const board = await prisma.kanbanBoard.findFirst({
    where: { id: boardId, tenantId: ctx.tenantId, systemId: ctx.systemId },
    select: { id: true },
  });
  if (!board) throw new Error("ไม่พบบอร์ดนี้");
  return board;
}

async function requireLabel(ctx: KanbanCtx, labelId: string): Promise<LabelRow> {
  const label = await prisma.kanbanLabel.findFirst({
    where: { id: labelId, tenantId: ctx.tenantId, systemId: ctx.systemId },
    select: { id: true, boardId: true, name: true, color: true, sortOrder: true },
  });
  if (!label) throw new Error("ไม่พบป้ายกำกับนี้");
  return label;
}

/**
 * เขียน `labels` Json ของการ์ดให้ตรงกับแถวเชื่อมที่มีอยู่จริงในทรานแซกชันนี้
 * (เรียกหลังจากแก้ `KanbanCardLabel` เสร็จเสมอ — คือหัวใจของ dual-write)
 */
async function syncCardLabelJson(tx: Tx, cardId: string): Promise<string[]> {
  const links = await tx.kanbanCardLabel.findMany({
    where: { cardId },
    select: { label: { select: { name: true, sortOrder: true } } },
  });
  const names = links
    .map((l) => l.label)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "th"))
    .map((l) => l.name);
  await tx.kanbanCard.update({ where: { id: cardId }, data: { labels: names } });
  return names;
}

// ───────────────────────── API ─────────────────────────

/** ป้ายทั้งหมดของบอร์ด + จำนวนการ์ดที่ติดป้ายนั้น (ใช้ในแผงตัวกรอง/ตั้งค่าบอร์ด) */
export async function listLabels(ctx: KanbanCtx, boardId: string): Promise<LabelWithCount[]> {
  await requireBoard(ctx, boardId);
  const rows = await prisma.kanbanLabel.findMany({
    where: { boardId, tenantId: ctx.tenantId, systemId: ctx.systemId },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: {
      id: true,
      boardId: true,
      name: true,
      color: true,
      sortOrder: true,
      _count: { select: { cards: true } },
    },
  });
  return rows.map(({ _count, ...r }) => ({ ...r, cardCount: _count.cards }));
}

export async function createLabel(
  ctx: KanbanCtx,
  boardId: string,
  input: { name: string; color: string; sortOrder?: number },
): Promise<LabelRow> {
  await requireBoard(ctx, boardId);
  const name = normalizeName(input.name);
  const color = normalizeColor(input.color);
  const count = await prisma.kanbanLabel.count({ where: { boardId } });
  if (count >= KANBAN_LIMITS.labelsPerBoard) {
    throw new Error(`ป้ายกำกับได้สูงสุด ${KANBAN_LIMITS.labelsPerBoard} ป้ายต่อบอร์ด — ลบป้ายที่ไม่ได้ใช้ก่อน`);
  }
  const dup = await prisma.kanbanLabel.findFirst({ where: { boardId, name }, select: { id: true } });
  if (dup) throw new Error(`มีป้ายชื่อ "${name}" ในบอร์ดนี้แล้ว`);
  try {
    return await prisma.kanbanLabel.create({
      data: {
        tenantId: ctx.tenantId,
        systemId: ctx.systemId,
        boardId,
        name,
        color,
        sortOrder: input.sortOrder ?? count,
      },
      select: { id: true, boardId: true, name: true, color: true, sortOrder: true },
    });
  } catch {
    // ชนกันตอนสร้างพร้อมกัน (unique boardId+name) — ข้อความเดียวกับด่านข้างบน ไม่ปล่อย error ดิบออกไป
    throw new Error(`มีป้ายชื่อ "${name}" ในบอร์ดนี้แล้ว`);
  }
}

/** เปลี่ยนชื่อ/สีป้าย — เปลี่ยนชื่อแล้วต้องไล่แก้ `labels` Json ของทุกการ์ดที่ติดป้ายนี้ด้วย */
export async function updateLabel(
  ctx: KanbanCtx,
  labelId: string,
  patch: { name?: string; color?: string; sortOrder?: number },
): Promise<LabelRow> {
  const label = await requireLabel(ctx, labelId);
  const data: Prisma.KanbanLabelUpdateInput = {};
  if (patch.name !== undefined) {
    const name = normalizeName(patch.name);
    if (name !== label.name) {
      const dup = await prisma.kanbanLabel.findFirst({
        where: { boardId: label.boardId, name, id: { not: label.id } },
        select: { id: true },
      });
      if (dup) throw new Error(`มีป้ายชื่อ "${name}" ในบอร์ดนี้แล้ว`);
    }
    data.name = name;
  }
  if (patch.color !== undefined) data.color = normalizeColor(patch.color);
  if (patch.sortOrder !== undefined) data.sortOrder = patch.sortOrder;
  if (Object.keys(data).length === 0) return label;

  return prisma.$transaction(async (tx) => {
    // K3i: คนอื่นตั้งชื่อเดียวกัน/ลบป้ายนี้ไปพร้อมกัน = ข้อความไทยเดียวกับด่านข้างบน ไม่ใช่ error ดิบของฐาน
    await tx.$queryRaw`SELECT "id" FROM "KanbanBoard" WHERE "id" = ${label.boardId} FOR NO KEY UPDATE`;
    if ((await tx.kanbanLabel.count({ where: { id: label.id } })) === 0) throw new KanbanNotFoundError("ไม่พบป้ายกำกับนี้");
    if (typeof data.name === "string" && (await tx.kanbanLabel.count({ where: { boardId: label.boardId, name: data.name, id: { not: label.id } } })) > 0) throw new Error(`มีป้ายชื่อ "${data.name}" ในบอร์ดนี้แล้ว`);
    const updated = await tx.kanbanLabel.update({
      where: { id: label.id },
      data,
      select: { id: true, boardId: true, name: true, color: true, sortOrder: true },
    });
    if (updated.name !== label.name || patch.sortOrder !== undefined) {
      const links = await tx.kanbanCardLabel.findMany({ where: { labelId: label.id }, select: { cardId: true } });
      for (const { cardId } of links) await syncCardLabelJson(tx, cardId);
    }
    return updated;
  }, LABEL_TX);
}

/** ลบป้าย → ปลดจากทุกการ์ด + ลบชื่อออกจาก `labels` Json ของการ์ดเหล่านั้น */
export async function deleteLabel(ctx: KanbanCtx, labelId: string): Promise<{ cardsTouched: number }> {
  const label = await requireLabel(ctx, labelId);
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "KanbanBoard" WHERE "id" = ${label.boardId} FOR NO KEY UPDATE`;
    const links = await tx.kanbanCardLabel.findMany({ where: { labelId: label.id }, select: { cardId: true } });
    await tx.kanbanCardLabel.deleteMany({ where: { labelId: label.id } });
    if ((await tx.kanbanLabel.deleteMany({ where: { id: label.id } })).count === 0) throw new KanbanNotFoundError("ไม่พบป้ายกำกับนี้");
    for (const { cardId } of links) await syncCardLabelJson(tx, cardId);
    return { cardsTouched: links.length };
  }, LABEL_TX);
}

/** สิ่งที่ `KanbanUndoToken` ของการสร้างป้ายจำไว้ (K3l) */
export type LabelCreateUndo = { labelId: string; boardId: string; name: string; color: string };

/**
 * ย้อนป้ายที่เพิ่งสร้าง (K3l L1) — ผู้แก้ไขของบอร์ดพอ เพราะยังไม่มีงานใบไหนเสียอะไร · ลบป้ายที่ใช้แล้ว = `deleteLabel` (ผู้ดูแลบอร์ด)
 * ไม่ย้อนเมื่อ: มีการ์ดติดป้ายนี้แล้ว (นับการ์ดในคลังด้วย) หรือชื่อ/สีถูกแก้ต่อ · คืนข้อความเหตุ, `null` = ย้อนแล้ว
 * 🔴 ล็อกแถวป้ายก่อนนับ: การติดป้ายถือล็อกอ้างอิงของแถวนี้อยู่ ⇒ ไม่มีช่องที่การ์ดเพิ่งติดแล้วป้ายหาย
 */
export async function undoCreateLabel(ctx: KanbanCtx, undo: LabelCreateUndo): Promise<string | null> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "KanbanLabel" WHERE "id" = ${undo.labelId} AND "tenantId" = ${ctx.tenantId} FOR UPDATE`;
    const label = await tx.kanbanLabel.findFirst({ where: { id: undo.labelId, boardId: undo.boardId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { name: true, color: true, _count: { select: { cards: true } } } });
    if (!label) return "ป้ายนี้ถูกลบไปแล้ว";
    if (label._count.cards > 0) return "มีการ์ดใช้ป้ายนี้แล้ว ต้องให้ผู้ดูแลบอร์ดเป็นคนลบ";
    if (label.name !== undo.name || label.color !== undo.color) return "ป้ายนี้ถูกแก้ชื่อหรือสีหลังจากนั้นแล้ว";
    await tx.kanbanLabel.delete({ where: { id: undo.labelId } });
    return null;
  }, LABEL_TX);
}

/**
 * ตัวจริงของการเปลี่ยนป้ายทุกแบบ (K3b): ตั้งทั้งชุด · ติด 1 ใบ · เอาออก 1 ใบ — `next` คิดชุดใหม่จากชุดล่าสุดหลังได้ล็อก
 * - `mustBelong` = ป้ายที่ต้องเป็นของ "บอร์ดเดียวกับการ์ด (ต้นฉบับ)" ไม่งั้นโยน และไม่เขียนอะไรเลย
 * - เขียน `labels` Json คู่กันในทรานแซกชันเดียว · `next` คืนชุดเดิม (อ้างอิงเดียวกัน) = ไม่เขียนอะไร
 */
async function changeCardLabels(
  ctx: KanbanCtx,
  cardId: string,
  mustBelong: string[],
  next: (current: string[]) => string[],
): Promise<{ names: string[]; labelIds: string[]; before: string[]; added: string[]; removed: string[]; changed: boolean }> {
  const asGiven = await prisma.kanbanCard.findFirst({
    where: { id: cardId, tenantId: ctx.tenantId, systemId: ctx.systemId },
    select: { id: true, boardId: true },
  });
  if (!asGiven) throw new Error("ไม่พบการ์ดนี้");
  const mirror = await resolveMirror(ctx, cardId);
  if (mirror.isMirror && mirror.sourceArchived) throw new Error(MIRROR_SOURCE_ARCHIVED_TH);
  const card = { id: mirror.effectiveCardId, boardId: mirror.effectiveBoardId };

  if (mustBelong.length > 0) {
    const labels = await prisma.kanbanLabel.findMany({
      where: { id: { in: mustBelong }, tenantId: ctx.tenantId, systemId: ctx.systemId },
      select: { id: true, boardId: true },
    });
    // ตรวจให้ครบ **ก่อน** เขียนสักแถว — ป้ายของบอร์ดอื่น/ร้านอื่น = ปฏิเสธทั้งชุด
    const missing = mustBelong.filter((id) => !labels.some((l) => l.id === id));
    if (missing.length > 0) throw new Error("ไม่พบป้ายกำกับที่เลือกบางใบในบอร์ดนี้");
    const foreign = labels.filter((l) => l.boardId !== card.boardId);
    if (foreign.length > 0) throw new Error("ป้ายกำกับที่เลือกไม่ได้อยู่ในบอร์ดเดียวกับการ์ด");
  }

  const res = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "KanbanCard" WHERE "id" = ${card.id} FOR UPDATE`;
    // K1.10: อ่าน "ป้ายเดิม" ในทรานแซกชันเดียวกันก่อนเขียน แล้วบันทึกส่วนต่างเป็นกิจกรรม
    const had = (await tx.kanbanCardLabel.findMany({ where: { cardId: card.id }, select: { labelId: true } })).map(
      (r) => r.labelId,
    );
    const ids = next(had);
    if (ids === had) return { names: [], labelIds: ids, before: had, added: [], removed: [], changed: false };
    await tx.kanbanCardLabel.deleteMany({ where: { cardId: card.id, labelId: { notIn: ids.length ? ids : ["__none__"] } } });
    if (ids.length > 0) {
      await tx.kanbanCardLabel.createMany({
        data: ids.map((labelId) => ({ cardId: card.id, labelId, tenantId: ctx.tenantId })),
        skipDuplicates: true,
      });
    }
    await logLabelChange(tx, ctx, card, had, ids);
    return { names: await syncCardLabelJson(tx, card.id), labelIds: ids, before: had, added: ids.filter((id) => !had.includes(id)), removed: had.filter((id) => !ids.includes(id)), changed: true };
  });
  if (!res.changed) return res;

  // K1.14 — หลัง commit เท่านั้น (ดูหัวไฟล์ realtime.ts) · ส่งแค่ id ไม่ส่งชื่อป้าย
  await publishBoardSignal(ctx, card.boardId, boardSignal({ type: "card.labels", boardId: card.boardId, cardId: card.id }));
  if (mirror.isMirror) {
    await publishBoardSignal(ctx, asGiven.boardId, boardSignal({ type: "card.labels", boardId: asGiven.boardId, cardId: asGiven.id }));
  }
  return res;
}

/** ตั้งชุดป้ายของการ์ด (แทนที่ทั้งชุด) — คืนชื่อป้ายที่ติดอยู่ */
export async function setCardLabels(ctx: KanbanCtx, cardId: string, labelIds: string[]): Promise<string[]> {
  return (await replaceCardLabels(ctx, cardId, labelIds)).names;
}

/** เหมือน `setCardLabels` แต่บอกชุดเดิมด้วย (อ่านหลังได้ล็อก · K3f ใช้ย้อนกลับ) */
export function replaceCardLabels(ctx: KanbanCtx, cardId: string, labelIds: string[]) {
  const ids = [...new Set(labelIds)];
  return changeCardLabels(ctx, cardId, ids, () => ids);
}

/** ติด/เอาออกป้ายโดยไม่แตะป้ายอื่น (K3b) — ทั้งคำสั่งอยู่ในธุรกรรมเดียว · ผู้เรียกตรวจบทบาทบอร์ดเอง (เท่า `setCardLabels`) */
export function changeCardLabelSet(ctx: KanbanCtx, cardId: string, change: ListChange) {
  return changeCardLabels(ctx, cardId, [...new Set(change.add ?? [])], (now) => {
    const next = applyListChange(now, change);
    if (next.length > now.length && next.length > KANBAN_LIMITS.labelsPerCard) throw new Error(`การ์ด 1 ใบมีป้ายได้ไม่เกิน ${KANBAN_LIMITS.labelsPerCard} ใบ — เอาป้ายอื่นออกก่อน`);
    return next;
  });
}

/**
 * K1.10 — CARD_LABELED / CARD_UNLABELED ของการเปลี่ยนป้าย 1 ครั้ง (เขียนใน tx ที่ส่งเข้ามา)
 * เก็บ **labelIds** ไม่ใช่ชื่อ: ป้ายถูกเปลี่ยนชื่อทีหลัง ประวัติต้องขึ้นชื่อใหม่ ไม่ใช่ค้างชื่อเก่า
 */
async function logLabelChange(
  tx: Tx,
  ctx: KanbanCtx,
  card: { id: string; boardId: string },
  before: string[],
  after: string[],
): Promise<void> {
  const added = after.filter((id) => !before.includes(id));
  const removed = before.filter((id) => !after.includes(id));
  const base = { tenantId: ctx.tenantId, boardId: card.boardId, cardId: card.id, actorUserId: ctx.actorUserId ?? null, automation: ctx.automation };
  if (added.length > 0) await logActivity(tx, { ...base, type: "CARD_LABELED", data: { labelIds: added } });
  if (removed.length > 0) await logActivity(tx, { ...base, type: "CARD_UNLABELED", data: { labelIds: removed } });
}

/**
 * ป้ายของการ์ดที่กำลังย้ายไปบอร์ดอื่น (K3d) — ป้ายเป็นของบอร์ด ⇒ เทียบด้วยชื่อกับป้ายของบอร์ดปลายทาง (กติกาชื่อเดียวกับ `applyCardLabelNames`)
 * ไม่มีชื่อนั้น: `mayCreate` และยังไม่เต็มเพดาน = สร้างให้สีเดิม · นอกนั้น = เอาออกจากการ์ด (คืนใน `dropped`)
 * `restoreIds` = ป้ายของบอร์ดปลายทางที่ต้องติดกลับ (ย้อนกลับ) · เรียกใน tx ที่ล็อกบอร์ดปลายทางไว้แล้ว
 */
export async function carryCardLabels(
  tx: Tx,
  ctx: KanbanCtx,
  cardId: string,
  toBoardId: string,
  opts: { mayCreate: boolean; restoreIds?: readonly string[] },
): Promise<{ created: { id: string; name: string }[]; dropped: { id: string; name: string }[] }> {
  const had = (await tx.kanbanCardLabel.findMany({ where: { cardId }, select: { label: { select: { id: true, name: true, color: true, sortOrder: true } } } }))
    .map((r) => r.label)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const restore = [...(opts.restoreIds ?? [])];
  if (had.length === 0 && restore.length === 0) return { created: [], dropped: [] };
  const find = () => tx.kanbanLabel.findMany({ where: { boardId: toBoardId, OR: [{ name: { in: had.map((l) => l.name) } }, { id: { in: restore } }] }, select: { id: true, name: true } });
  let there = await find();
  const missing = had.filter((l) => !there.some((t) => t.name === l.name));
  let created: { id: string; name: string }[] = [];
  if (missing.length > 0 && opts.mayCreate) {
    const count = await tx.kanbanLabel.count({ where: { boardId: toBoardId } });
    const fit = missing.slice(0, Math.max(0, KANBAN_LIMITS.labelsPerBoard - count));
    // skipDuplicates: คนอื่นสร้างชื่อเดียวกันพอดี = ใช้ของเขา ไม่ทำให้การย้ายล้ม
    await tx.kanbanLabel.createMany({ data: fit.map((l, i) => ({ tenantId: ctx.tenantId, systemId: ctx.systemId, boardId: toBoardId, name: l.name, color: l.color, sortOrder: count + i })), skipDuplicates: true });
    there = await find();
    created = there.filter((t) => fit.some((l) => l.name === t.name));
  }
  await tx.kanbanCardLabel.deleteMany({ where: { cardId } });
  await tx.kanbanCardLabel.createMany({ data: there.map((l) => ({ cardId, labelId: l.id, tenantId: ctx.tenantId })), skipDuplicates: true });
  await syncCardLabelJson(tx, cardId);
  return { created, dropped: had.filter((l) => !there.some((t) => t.name === l.name)).map((l) => ({ id: l.id, name: l.name })) };
}

/** ชื่อที่ `applyCardLabelNames` จะต้องสร้างเป็นป้ายใหม่บนบอร์ดนี้ — ให้ผู้เรียกตรวจสิทธิ์ **ก่อน** สร้างการ์ด (เทียบชื่อแบบเดียวกัน) */
export async function missingLabelNames(boardId: string, names: readonly string[]): Promise<string[]> {
  const wanted = [...new Set(names.map((n) => n.trim()).filter(Boolean))];
  if (wanted.length === 0) return [];
  const have = new Set((await prisma.kanbanLabel.findMany({ where: { boardId, name: { in: wanted } }, select: { name: true } })).map((l) => l.name));
  return wanted.filter((n) => !have.has(n));
}

/**
 * ตั้งป้ายของการ์ดด้วย "ชื่อ" (ความเข้ากันได้ย้อนหลัง: createCard/updateCard เดิมรับ `labels: string[]`
 * และ seed/AI/โค้ดเก่ายังส่งชื่อมา) — ชื่อที่ยังไม่มีในบอร์ดจะถูกสร้างเป็น `KanbanLabel` ให้อัตโนมัติ
 * ไล่สีวนจาก 6 สี · ชนเพดาน 30 ป้าย/บอร์ด → ไม่สร้างเพิ่ม (แต่ยังเก็บชื่อไว้ใน Json ไม่ทำให้การสร้างการ์ดล้ม)
 */
export async function applyCardLabelNames(
  ctx: KanbanCtx,
  card: { id: string; boardId: string },
  names: string[],
): Promise<void> {
  const wanted = [...new Set(names.map((n) => n.trim()).filter(Boolean))];
  if (wanted.length === 0) {
    await prisma.$transaction(async (tx) => {
      const had = (await tx.kanbanCardLabel.findMany({ where: { cardId: card.id }, select: { labelId: true } })).map(
        (r) => r.labelId,
      );
      await tx.kanbanCardLabel.deleteMany({ where: { cardId: card.id } });
      await tx.kanbanCard.update({ where: { id: card.id }, data: { labels: [] } });
      await logLabelChange(tx, ctx, card, had, []);
    });
    return;
  }
  const existing = await prisma.kanbanLabel.findMany({
    where: { boardId: card.boardId, name: { in: wanted } },
    select: { id: true, name: true },
  });
  const byName = new Map(existing.map((l) => [l.name, l.id]));
  const toCreate = wanted.filter((n) => !byName.has(n));
  if (toCreate.length > 0) {
    let count = await prisma.kanbanLabel.count({ where: { boardId: card.boardId } });
    for (const name of toCreate) {
      if (count >= KANBAN_LIMITS.labelsPerBoard) break; // เต็มเพดาน — คงชื่อไว้ใน Json อย่างเดียว
      const created = await prisma.kanbanLabel
        .create({
          data: {
            tenantId: ctx.tenantId,
            systemId: ctx.systemId,
            boardId: card.boardId,
            name: name.slice(0, LABEL_NAME_MAX),
            color: KANBAN_LABEL_COLORS[count % KANBAN_LABEL_COLORS.length]!,
            sortOrder: count,
          },
          select: { id: true, name: true },
        })
        .catch(async () => prisma.kanbanLabel.findFirst({ where: { boardId: card.boardId, name }, select: { id: true, name: true } }));
      if (created) byName.set(created.name, created.id);
      count += 1;
    }
  }
  const ids = wanted.map((n) => byName.get(n)).filter((v): v is string => typeof v === "string");
  await prisma.$transaction(async (tx) => {
    const had = (await tx.kanbanCardLabel.findMany({ where: { cardId: card.id }, select: { labelId: true } })).map(
      (r) => r.labelId,
    );
    await tx.kanbanCardLabel.deleteMany({ where: { cardId: card.id, labelId: { notIn: ids.length ? ids : ["__none__"] } } });
    if (ids.length > 0) {
      await tx.kanbanCardLabel.createMany({
        data: ids.map((labelId) => ({ cardId: card.id, labelId, tenantId: ctx.tenantId })),
        skipDuplicates: true,
      });
    }
    await logLabelChange(tx, ctx, card, had, ids);
    // 🔴 Json = ชื่อที่ผู้เรียกส่งมา (ไม่ใช่ชื่อจากแถวเชื่อม) — ชื่อที่สร้างไม่ได้เพราะชนเพดานต้องไม่หายไปเงียบ ๆ
    await tx.kanbanCard.update({ where: { id: card.id }, data: { labels: wanted } });
  });
}

/** อ่านชื่อป้ายของการ์ดจาก Json (ตัวช่วยให้ไฟล์อื่นไม่ต้องรู้รูปข้อมูล) */
export function cardLabelNames(labels: Prisma.JsonValue | null): string[] {
  return readLabelNames(labels);
}
