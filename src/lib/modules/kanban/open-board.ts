// open-board.ts — "ของชิ้นนี้อยู่บนบอร์ดในคลังไหม" ของคำสั่ง REST/แอป/เครื่องมือ (K3l · เรียกจาก `api/op.ts` ที่เดียว)
//
// บอร์ดในคลัง = การ์ดและคอลัมน์ในนั้นอ่าน/เขียนไม่ได้จนกว่าจะกู้ (409 เดียวกับ `cards.create`) · ยังใช้ได้: เปิดหัวบอร์ด (`boards.get`) ·
// คลังของบอร์ด · เก็บ/กู้ · ตั้งค่าบอร์ด (ชื่อ สมาชิก ป้าย ช่องข้อมูล มุมมอง แม่แบบ กฎ)
// 🔴 409 ให้เฉพาะคนที่มองเห็นบอร์ดและบทบาทถึงอยู่แล้ว — นอกนั้นปล่อยให้คำสั่งตอบ 404/403 ของมันเอง (ห้ามยืนยันว่ามีบอร์ดลับ)
// ปุ่มเว็บเรียก service ตรง ไม่ผ่านที่นี่

import { hasBoardRole, KanbanBoardArchivedError, KanbanNotFoundError } from "./access";
import { prisma } from "./db";
import { boardRoleOf, boardRolesOf } from "./members";
import type { KanbanCtx } from "./types";

export type OpenBoardTarget = "board" | "card" | "column" | "checklist" | "checklistItem" | "comment" | "attachment" | "rule";
export type OpenBoardNeed = "VIEWER" | "EDITOR" | "ADMIN";

type Seat = { boardId: string; status: string; /** การ์ดต้นฉบับของเช็กลิสต์ — แก้ผ่านใบสะท้อนบนบอร์ดอื่นได้ */ sourceCardId?: string };
const CARD_AT = { id: true, boardId: true, board: { select: { status: true } } } as const;
const ofCard = (c: { id: string; boardId: string; board: { status: string } } | null | undefined, viaMirror = false): Seat | null =>
  c ? { boardId: c.boardId, status: c.board.status, ...(viaMirror ? { sourceCardId: c.id } : {}) } : null;

async function seatOf(ctx: KanbanCtx, target: OpenBoardTarget, id: string): Promise<Seat | null> {
  const { tenantId, systemId } = ctx;
  const card = { systemId };
  switch (target) {
    case "board": {
      const b = await prisma.kanbanBoard.findFirst({ where: { id, tenantId, systemId }, select: { id: true, status: true } });
      return b && { boardId: b.id, status: b.status };
    }
    case "card":
      return ofCard(await prisma.kanbanCard.findFirst({ where: { id, tenantId, systemId }, select: CARD_AT }));
    case "column": {
      const c = await prisma.kanbanColumn.findFirst({ where: { id, tenantId, systemId }, select: { boardId: true, board: { select: { status: true } } } });
      return c && { boardId: c.boardId, status: c.board.status };
    }
    case "checklist":
      return ofCard((await prisma.kanbanChecklist.findFirst({ where: { id, tenantId, card }, select: { card: { select: CARD_AT } } }))?.card, true);
    case "checklistItem":
      return ofCard((await prisma.kanbanChecklistItem.findFirst({ where: { id, tenantId, checklist: { card } }, select: { checklist: { select: { card: { select: CARD_AT } } } } }))?.checklist.card, true);
    case "comment":
      return ofCard((await prisma.kanbanComment.findFirst({ where: { id, tenantId, card }, select: { card: { select: CARD_AT } } }))?.card);
    case "attachment":
      return ofCard((await prisma.kanbanAttachment.findFirst({ where: { id, tenantId, card }, select: { card: { select: CARD_AT } } }))?.card);
    case "rule": {
      const r = await prisma.automationRule.findFirst({ where: { id, tenantId, boardId: { not: null } }, select: { boardId: true } });
      return r?.boardId ? seatOf(ctx, "board", r.boardId) : null;
    }
  }
}

/** บอร์ดของใบสะท้อนที่ผู้เรียกแก้เช็กลิสต์ผ่านได้ (เท่า `checklists.assertContentEditor`): `open` = มีบอร์ดที่ใช้งานอยู่ · `shelved` = บอร์ดในคลังใบแรก */
async function mirrorSeats(ctx: KanbanCtx, sourceCardId: string): Promise<{ open: boolean; shelved: string | null }> {
  const seats = await prisma.kanbanCard.findMany({ where: { mirrorOfId: sourceCardId, tenantId: ctx.tenantId, systemId: ctx.systemId, status: "ACTIVE" }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { boardId: true, board: { select: { status: true } } } });
  const roles = await boardRolesOf(ctx, seats.map((s) => s.boardId));
  const mine = seats.filter((s) => hasBoardRole(roles.get(s.boardId) ?? null, "EDITOR"));
  return { open: mine.some((s) => s.board.status === "ACTIVE"), shelved: mine.find((s) => s.board.status !== "ACTIVE")?.boardId ?? null };
}

/**
 * โยน `KanbanBoardArchivedError` (409) เมื่อของชิ้นนี้อยู่บนบอร์ดในคลังที่ผู้เรียกมีบทบาทถึง `need` · ไม่พบ/มองไม่เห็น/บทบาทไม่ถึง = เงียบ
 * เช็กลิสต์แก้ผ่านใบสะท้อนได้ (มติเจ้าของ) ⇒ ดูบอร์ดที่ผู้เรียก **เข้าถึงผ่าน** (K3m M1): มีทางไหนเป็นบอร์ดที่ใช้งานอยู่ = ผ่าน ·
 *   บทบาทที่ต้นฉบับไม่ถึงและใบสะท้อนอยู่ในคลังทั้งหมด = 409 รหัสบอร์ดของใบสะท้อน 🔴 ห้ามมีรหัสต้นฉบับ (เขาอาจมองไม่เห็นบอร์ดนั้น)
 */
export async function assertNotShelved(ctx: KanbanCtx, target: OpenBoardTarget, id: string, need: OpenBoardNeed): Promise<void> {
  const seat = await seatOf(ctx, target, id);
  if (!seat || (seat.status === "ACTIVE" && !seat.sourceCardId)) return;
  const direct = hasBoardRole(await boardRoleOf(ctx, seat.boardId), need);
  if (direct && seat.status === "ACTIVE") return;
  const mirrors = seat.sourceCardId ? await mirrorSeats(ctx, seat.sourceCardId) : { open: false, shelved: null };
  const shelvedAt = direct ? seat.boardId : mirrors.shelved;
  if (mirrors.open || !shelvedAt) return;
  throw new KanbanBoardArchivedError(need === "VIEWER" ? "เปิดดู" : "แก้ไข", shelvedAt);
}

const NOT_FOUND_TH: Readonly<Record<OpenBoardTarget, string>> = {
  board: "ไม่พบบอร์ดนี้",
  card: "ไม่พบการ์ดนี้",
  column: "ไม่พบคอลัมน์นี้",
  checklist: "ไม่พบเช็คลิสต์นี้",
  checklistItem: "ไม่พบรายการเช็คลิสต์นี้",
  comment: "ไม่พบความเห็นนี้",
  attachment: "ไม่พบไฟล์แนบนี้",
  rule: "ไม่พบกฎอัตโนมัตินี้",
};

/** "ไม่พบ" ที่เกิดเพราะผู้เรียกมองไม่เห็นบอร์ดของของชิ้นนี้ = ข้อความเดียวกับของที่ไม่มีจริง (K3m) · เหตุอื่นหลังมองเห็นแล้ว (เช่น คอลัมน์ปลายทาง) คงข้อความเดิม */
export async function sameNotFound(ctx: KanbanCtx, target: OpenBoardTarget, id: string, e: unknown): Promise<unknown> {
  if (!(e instanceof KanbanNotFoundError)) return e;
  const seat = await seatOf(ctx, target, id);
  return seat && (await boardRoleOf(ctx, seat.boardId)) !== null ? e : new KanbanNotFoundError(NOT_FOUND_TH[target]);
}
