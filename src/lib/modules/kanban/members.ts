// members.ts — สมาชิกบอร์ด + ดาว + การมองเห็นบอร์ด (K1.3 · พิมพ์เขียว §6 · D2)
//
// ไฟล์นี้ = "ตัวโหลดข้อมูลให้ `access.ts` ตัดสิน" + จุดเดียวที่เขียนแถวสมาชิก/ดาว/visibility
// 🔴 ทุกฟังก์ชันเริ่มด้วย `assertBoardRole` เสมอ — มองไม่เห็น → `KanbanNotFoundError` (404)
//    เห็นแต่ยศไม่ถึง → `KanbanForbiddenError` (403) · ลำดับนี้ห้ามสลับ ไม่งั้นบอร์ดลับจะถูกยืนยันว่ามีจริง
// 🔴 ทุก mutation เขียน `AuditLog` กลาง (§6.5) ผ่าน `writeAudit` ของแพลตฟอร์ม (core/audit.ts)
//    — ไม่ใช่ log ของโมดูลเอง: เจ้าของร้านต้องเห็น "ใครเปิดบอร์ดลับให้ใคร" ในประวัติเดียวกับเรื่องเงิน

import type { KanbanBoardRole, KanbanBoardVisibility } from "@prisma/client";
import { writeAudit } from "@/lib/core/audit";
import { logActivity } from "./activity-log";
import { prisma } from "./db";
import { KANBAN_LIMITS } from "./limits";
import {
  boardRole,
  canReadKanban,
  hasBoardRole,
  KanbanBoardArchivedError,
  KanbanForbiddenError,
  KanbanNotFoundError,
  toActor,
  type BoardRole,
} from "./access";
import type { KanbanActor, KanbanCtx } from "./types";

export type MemberRow = {
  userId: string;
  name: string;
  email: string;
  role: KanbanBoardRole;
  /** บทบาทในร้าน (OWNER/MANAGER/STAFF) — หน้าจอใช้บอกว่าคนนี้เป็น ADMIN โดยนัยอยู่แล้ว */
  tenantRole: string;
};

type BoardRow = {
  id: string;
  name: string;
  unitId: string | null;
  visibility: KanbanBoardVisibility;
};

// ───────────────────────── ตัวช่วยภายใน ─────────────────────────

/**
 * actor จาก `ctx.actorUserId` — ไม่มี membership ในร้านนี้ = ไม่มีตัวตนสำหรับโมดูลนี้
 * 🔴 export ไว้ตั้งแต่ K1.7: `checklists.ts` ใช้คำนวณ "บอร์ดที่มองเห็น" ของ **เจ้าของงาน**
 *    (ไม่ใช่ของคนเรียก) ตอนอ่านรายการเช็คลิสต์ที่มอบหมายให้ userId อื่น — ประกอบ ctx ปลอมด้วย
 *    `{ ...ctx, actorUserId: userId }` แล้วเรียกตัวนี้
 */
export async function loadActor(ctx: KanbanCtx): Promise<KanbanActor | null> {
  // K1.15/D18: ผู้เรียกที่ไม่ใช่คน (คีย์ API) ประกอบ actor มาให้แล้ว — ห้ามไปอ่าน Membership ทับ
  if (ctx.actor) return ctx.actor;
  if (!ctx.actorUserId) return null;
  const m = await prisma.membership.findFirst({
    // K3l (L6): ถอนสิทธิ์/พ้นสภาพ = `acceptedAt` เป็น null โดยแถวและบทบาทยังอยู่ ⇒ ไม่มีตัวตนแล้ว
    where: { tenantId: ctx.tenantId, userId: ctx.actorUserId, acceptedAt: { not: null } },
    select: { role: true, unitAccess: true, permissions: true },
  });
  return m ? toActor(ctx.actorUserId, m) : null;
}

async function loadBoard(ctx: KanbanCtx, boardId: string): Promise<BoardRow | null> {
  return prisma.kanbanBoard.findFirst({
    where: { id: boardId, tenantId: ctx.tenantId, systemId: ctx.systemId },
    select: { id: true, name: true, unitId: true, visibility: true },
  });
}

/** แถวสมาชิกทั้งบอร์ด (จำนวนน้อยตามเพดาน `membersPerBoard`) — ใช้ทั้งคิดสิทธิ์และนับ ADMIN คนสุดท้าย */
async function loadMembers(boardId: string, tenantId: string) {
  return prisma.kanbanBoardMember.findMany({
    where: { boardId, tenantId },
    select: { userId: true, role: true },
    orderBy: { createdAt: "asc" },
  });
}

/** บทบาทในบอร์ดของคนที่กำลังทำงาน (โหลดทุกอย่างจาก DB) — `null` = มองไม่เห็นบอร์ดนี้ */
export async function boardRoleOf(ctx: KanbanCtx, boardId: string): Promise<BoardRole> {
  const [actor, board] = await Promise.all([loadActor(ctx), loadBoard(ctx, boardId)]);
  if (!actor || !board) return null;
  const members = await loadMembers(board.id, ctx.tenantId);
  return boardRole(actor, board, members);
}

/** บทบาทในบอร์ดของ **คนอื่น** ในร้าน (K3c) — อ่านจากสมาชิกภาพของเขา ไม่ใช่ `ctx.actor` ของผู้เรียก (คีย์/คนในแอปพก actor ของตัวเองมา) */
export function boardRoleOfUser(ctx: KanbanCtx, boardId: string, userId: string): Promise<BoardRole> {
  return boardRoleOf({ tenantId: ctx.tenantId, systemId: ctx.systemId, actorUserId: userId }, boardId);
}

/**
 * คนออกคีย์ API เปิดบอร์ดนี้ได้ไหม**ตอนนี้** (K4b) — คิดจากสมาชิกภาพจริงของเขาด้วยกติกาเดียวกับหน้าเว็บ ไม่ใช่บทบาทของคีย์ (D18)
 * คีย์ที่ไม่รู้ว่าใครออก = เฉพาะบอร์ดที่ทั้งร้านเห็น
 */
export async function keyIssuerSeesBoard(ctx: KanbanCtx, boardId: string): Promise<boolean> {
  if (ctx.actorUserId) return (await boardRoleOfUser(ctx, boardId, ctx.actorUserId)) !== null;
  return (await loadBoard(ctx, boardId))?.visibility === "TENANT";
}

/** บทบาทของผู้เรียกในหลายบอร์ดพร้อมกัน (K3b · รายการที่ต้องบอกสิทธิ์ต่อแถว) — บอร์ดที่มองไม่เห็นไม่อยู่ในผล · คิวรีเดียวไม่ใช่ต่อบอร์ด */
export async function boardRolesOf(ctx: KanbanCtx, boardIds: readonly string[]): Promise<Map<string, Exclude<BoardRole, null>>> {
  const out = new Map<string, Exclude<BoardRole, null>>();
  const ids = [...new Set(boardIds)];
  const actor = ids.length ? await loadActor(ctx) : null;
  if (!actor) return out;
  const boards = await prisma.kanbanBoard.findMany({
    where: { id: { in: ids }, tenantId: ctx.tenantId, systemId: ctx.systemId },
    select: { id: true, unitId: true, visibility: true, members: { where: { userId: actor.userId }, select: { userId: true, role: true } } },
  });
  for (const b of boards) {
    const role = boardRole(actor, b, b.members);
    if (role) out.set(b.id, role);
  }
  return out;
}

/**
 * ชื่อการ์ดจากรหัส เฉพาะใบที่อยู่บนบอร์ดที่ผู้เรียกมองเห็น**ตอนนี้** (K3e C1) — การ์ดย้ายข้ามบอร์ดได้ ⇒ รหัสที่จดไว้ที่บอร์ดหนึ่ง
 * อาจเป็นการ์ดของบอร์ดลับไปแล้ว · ทุกที่ที่แปลงรหัสการ์ดเป็นชื่อให้คนอ่านต้องผ่านที่นี่ (หรือ `activity.toDtos`)
 */
export async function visibleCardTitles(ctx: KanbanCtx, cardIds: readonly string[]): Promise<Map<string, string>> {
  if (cardIds.length === 0) return new Map();
  const cards = await prisma.kanbanCard.findMany({ where: { id: { in: [...new Set(cardIds)] }, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { id: true, title: true, boardId: true } });
  const seen = await boardRolesOf(ctx, cards.map((c) => c.boardId));
  return new Map(cards.filter((c) => seen.has(c.boardId)).map((c) => [c.id, c.title]));
}

/**
 * ด่านของทุก mutation: คืนบอร์ด + บทบาท เมื่อผ่าน
 * มองไม่เห็น → 404 · เห็นแต่ยศไม่ถึง → 403 (§6.3)
 */
export async function assertBoardRole(
  ctx: KanbanCtx,
  boardId: string,
  need: "VIEWER" | "EDITOR" | "ADMIN",
): Promise<{ board: BoardRow; role: Exclude<BoardRole, null>; actor: KanbanActor }> {
  const [actor, board] = await Promise.all([loadActor(ctx), loadBoard(ctx, boardId)]);
  if (!actor || !board) throw new KanbanNotFoundError();
  const members = await loadMembers(board.id, ctx.tenantId);
  const role = boardRole(actor, board, members);
  if (role === null) throw new KanbanNotFoundError();
  if (!hasBoardRole(role, need)) {
    throw new KanbanForbiddenError(
      need === "ADMIN"
        ? "ต้องเป็นผู้ดูแลบอร์ดนี้ถึงจะทำรายการนี้ได้"
        : "คุณดูบอร์ดนี้ได้อย่างเดียว",
    );
  }
  return { board, role, actor };
}

/**
 * ด่านของ mutation ที่ผู้ใช้ส่ง "คอลัมน์"/"การ์ด" มา — หาบอร์ดจริงจากตัวมันเอง ไม่เชื่อ boardId ในฟอร์ม
 * 🔴 ถ้าเชื่อ boardId ที่ client ส่งมา คนที่เป็น ADMIN บอร์ดตัวเองจะยิง columnId ของบอร์ดลับแล้วผ่านด่านได้
 */
export async function assertColumnRole(
  ctx: KanbanCtx,
  columnId: string,
  need: "VIEWER" | "EDITOR" | "ADMIN",
): Promise<{ boardId: string }> {
  const col = await prisma.kanbanColumn.findFirst({
    where: { id: columnId, tenantId: ctx.tenantId, systemId: ctx.systemId },
    select: { boardId: true },
  });
  if (!col) throw new KanbanNotFoundError("ไม่พบคอลัมน์นี้");
  await assertBoardRole(ctx, col.boardId, need);
  return { boardId: col.boardId };
}

/** เหมือน `assertColumnRole` แต่คอลัมน์ที่เก็บเข้าคลังแล้ว = ไม่พบ (K2a-fix · ปลายทางของการ์ดใหม่จาก REST/แอป) */
export async function assertActiveColumnRole(ctx: KanbanCtx, columnId: string, need: "VIEWER" | "EDITOR" | "ADMIN"): Promise<{ boardId: string }> {
  const res = await assertColumnRole(ctx, columnId, need);
  const active = await prisma.kanbanColumn.count({ where: { id: columnId, tenantId: ctx.tenantId, systemId: ctx.systemId, status: "ACTIVE" } });
  if (active !== 1) throw new KanbanNotFoundError("ไม่พบคอลัมน์นี้");
  return res;
}

/** บอร์ดที่กำลังจะรับการ์ดใหม่ต้องยังไม่ถูกเก็บเข้าคลัง (K3c) — เรียกหลังตรวจบทบาทแล้วเสมอ (คนที่มองไม่เห็นบอร์ดต้องได้ 404 ไม่ใช่คำตอบนี้) */
export async function assertBoardOpen(ctx: KanbanCtx, boardId: string): Promise<void> {
  const open = await prisma.kanbanBoard.count({ where: { id: boardId, tenantId: ctx.tenantId, systemId: ctx.systemId, status: "ACTIVE" } });
  if (open !== 1) throw new KanbanBoardArchivedError("เพิ่มการ์ด", boardId);
}

/** บอร์ดของคอลัมน์ที่ยังใช้งานอยู่ในระบบนี้ (K2c ก3) — ไม่ตรวจสิทธิ์ · ไม่มี/ร้านอื่น/เก็บเข้าคลังแล้ว = null */
export async function boardOfActiveColumn(ctx: KanbanCtx, columnId: string): Promise<string | null> {
  const col = await prisma.kanbanColumn.findFirst({ where: { id: columnId, tenantId: ctx.tenantId, systemId: ctx.systemId, status: "ACTIVE" }, select: { boardId: true } });
  return col?.boardId ?? null;
}

/**
 * ด่านของ mutation ที่ผู้ใช้ส่ง "ป้ายกำกับ" มา (K1.15 — REST มี `/labels/{id}` ที่ไม่มี boardId ใน path)
 * หาบอร์ดจากตัวป้ายเอง ไม่เชื่อค่าที่ผู้เรียกส่งมา — เหตุผลเดียวกับ `assertColumnRole`/`assertCardRole`
 */
export async function assertLabelRole(
  ctx: KanbanCtx,
  labelId: string,
  need: "VIEWER" | "EDITOR" | "ADMIN",
): Promise<{ boardId: string }> {
  const label = await prisma.kanbanLabel.findFirst({
    where: { id: labelId, tenantId: ctx.tenantId, systemId: ctx.systemId },
    select: { boardId: true },
  });
  if (!label) throw new KanbanNotFoundError("ไม่พบป้ายกำกับนี้");
  await assertBoardRole(ctx, label.boardId, need);
  return { boardId: label.boardId };
}

export async function assertCardRole(
  ctx: KanbanCtx,
  cardId: string,
  need: "VIEWER" | "EDITOR" | "ADMIN",
): Promise<{ boardId: string }> {
  const card = await prisma.kanbanCard.findFirst({
    where: { id: cardId, tenantId: ctx.tenantId, systemId: ctx.systemId },
    select: { boardId: true },
  });
  if (!card) throw new KanbanNotFoundError("ไม่พบการ์ดนี้");
  await assertBoardRole(ctx, card.boardId, need);
  return { boardId: card.boardId };
}

/** ปลายทางของคำเชิญต้องเป็นพนักงานของร้านนี้จริง (Membership ที่ accepted แล้ว) */
async function assertTenantMember(tenantId: string, userId: string): Promise<void> {
  const m = await prisma.membership.findFirst({
    where: { tenantId, userId, acceptedAt: { not: null } },
    select: { userId: true },
  });
  if (!m) throw new Error("เชิญได้เฉพาะพนักงานในร้านนี้ — คนนี้ยังไม่ใช่สมาชิกของร้าน");
}

const LAST_ADMIN_TH = "ต้องตั้งผู้ดูแลบอร์ดคนใหม่ก่อน — บอร์ดนี้เหลือผู้ดูแลคนสุดท้ายแล้ว";

/**
 * ทางเดียวที่แก้แถวสมาชิกโดยคน (K3i) — เชิญ/เปลี่ยนบทบาท/เอาออก/ออกเอง · `to: null` = ลบแถว
 * 🔴 นับผู้ดูแลหลังล็อกแถวบอร์ด: ผู้ดูแลสองคนลด (หรือเอาออก) กันพร้อมกันต้องสำเร็จคนเดียว — เดิมนับก่อนเข้าธุรกรรม บอร์ดเหลือ 0 ได้
 * 🔴 บทบาทของผู้สั่งก็คิดใหม่หลังได้ล็อก: คนที่เพิ่งถูกลดไปหมาด ๆ ต้องสั่งต่อไม่ได้
 * ห้ามเหลือ 0 คนที่ประกาศเป็น ADMIN (§6.4 †): OWNER เป็น ADMIN โดยนัยก็จริง แต่ "โดยนัย" เปลี่ยนตามบทบาทในร้านได้ ⇒ นับแถวที่ประกาศไว้
 *   และเฉพาะคนที่ยังเป็นพนักงานของร้าน (แถวของคนที่ลาออกไปแล้วดูแลอะไรไม่ได้)
 */
async function writeMember(
  ctx: KanbanCtx,
  boardId: string,
  userId: string,
  to: KanbanBoardRole | null,
  opts: { need: "VIEWER" | "ADMIN"; mustExist?: boolean; self?: boolean },
): Promise<{ board: BoardRow; before: KanbanBoardRole | null; changed: boolean }> {
  const { board, actor } = await assertBoardRole(ctx, boardId, opts.need);
  if (to !== null && !opts.mustExist) await assertTenantMember(ctx.tenantId, userId);
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "KanbanBoard" WHERE "id" = ${board.id} AND "tenantId" = ${ctx.tenantId} FOR NO KEY UPDATE`;
    const members = await tx.kanbanBoardMember.findMany({ where: { boardId: board.id, tenantId: ctx.tenantId }, select: { userId: true, role: true } });
    const mine = boardRole(actor, board, members);
    if (mine === null) throw new KanbanNotFoundError();
    if (!hasBoardRole(mine, opts.need)) throw new KanbanForbiddenError("ต้องเป็นผู้ดูแลบอร์ดนี้ถึงจะทำรายการนี้ได้");

    const before = members.find((m) => m.userId === userId)?.role ?? null;
    if (before === null && opts.mustExist) throw new Error("ไม่พบคนนี้ในรายชื่อสมาชิกบอร์ด");
    if (before === to) return { board, before, changed: false };
    if (before === null && members.length >= KANBAN_LIMITS.membersPerBoard) {
      throw new Error(`บอร์ดนี้มีสมาชิกครบ ${KANBAN_LIMITS.membersPerBoard} คนแล้ว — ถอดคนที่ไม่ได้ใช้ก่อน`);
    }
    if (before === "ADMIN") {
      const others = members.filter((m) => m.role === "ADMIN" && m.userId !== userId).map((m) => m.userId);
      const staying = others.length ? await tx.membership.count({ where: { tenantId: ctx.tenantId, userId: { in: others }, acceptedAt: { not: null } } }) : 0;
      if (staying === 0) throw new Error(LAST_ADMIN_TH);
    }

    const where = { boardId_userId: { boardId: board.id, userId } };
    if (to === null) await tx.kanbanBoardMember.delete({ where });
    else if (before === null) await tx.kanbanBoardMember.create({ data: { tenantId: ctx.tenantId, boardId: board.id, userId, role: to, invitedById: ctx.actorUserId ?? null } });
    else await tx.kanbanBoardMember.update({ where, data: { role: to } });
    // K1.10: แถวสมาชิก + ประวัติกิจกรรมใน tx เดียวกัน · เชิญคนที่อยู่แล้ว = "เปลี่ยนบทบาท" ไม่ใช่ "เพิ่มคน"
    await logActivity(tx, {
      tenantId: ctx.tenantId,
      boardId: board.id,
      actorUserId: ctx.actorUserId ?? null,
      ...(to === null
        ? { type: "MEMBER_REMOVED" as const, data: { userId, role: before, ...(opts.self ? { self: true } : {}) } }
        : before === null
          ? { type: "MEMBER_ADDED" as const, data: { userId, role: to } }
          : { type: "MEMBER_ROLE_CHANGED" as const, data: { userId, from: before, to } }),
    });
    return { board, before, changed: true };
  }, { maxWait: 15_000, timeout: 15_000 });
}

// ───────────────────────── สมาชิก ─────────────────────────

/** รายชื่อสมาชิกที่ถูกเชิญไว้ชัด ๆ (สิทธิ์โดยนัยของ OWNER/MANAGER/บอร์ด TENANT ไม่อยู่ในลิสต์นี้) */
export async function listMembers(ctx: KanbanCtx, boardId: string): Promise<MemberRow[]> {
  await assertBoardRole(ctx, boardId, "VIEWER");
  const rows = await prisma.kanbanBoardMember.findMany({
    where: { boardId, tenantId: ctx.tenantId },
    select: { userId: true, role: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });
  if (rows.length === 0) return [];
  const userIds = rows.map((r) => r.userId);
  const [users, memberships] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true, email: true } }),
    prisma.membership.findMany({
      where: { tenantId: ctx.tenantId, userId: { in: userIds } },
      select: { userId: true, role: true },
    }),
  ]);
  const byUser = new Map(users.map((u) => [u.id, u]));
  const roleOf = new Map(memberships.map((m) => [m.userId, m.role as string]));
  return rows.map((r) => {
    const u = byUser.get(r.userId);
    return {
      userId: r.userId,
      name: u?.name ?? u?.email ?? r.userId,
      email: u?.email ?? "",
      role: r.role,
      tenantRole: roleOf.get(r.userId) ?? "STAFF",
    };
  });
}

/** เชิญคนเข้าบอร์ด (ต้องเป็น ADMIN ของบอร์ด) — เชิญซ้ำ = เปลี่ยนบทบาทให้ตามที่ระบุ ภายใต้กติกาผู้ดูแลคนสุดท้ายเดียวกัน (K3i) */
export async function addMember(
  ctx: KanbanCtx,
  boardId: string,
  userId: string,
  role: KanbanBoardRole = "EDITOR",
): Promise<{ userId: string; role: KanbanBoardRole }> {
  const { board, before, changed } = await writeMember(ctx, boardId, userId, role, { need: "ADMIN" });
  if (changed) {
    await writeAudit({
      tenantId: ctx.tenantId,
      actorType: "USER",
      actorId: ctx.actorUserId ?? null,
      action: "kanban.board.member.add",
      targetType: "KanbanBoard",
      targetId: board.id,
      before: before ? { userId, role: before } : undefined,
      after: { userId, role, boardName: board.name },
    });
  }
  return { userId, role };
}

/**
 * K1.8 — คนที่ถูก `@mention` แต่ยัง "มองไม่เห็น" บอร์ดใบนั้น ⇒ เพิ่มเป็น VIEWER ให้อัตโนมัติ
 *
 * 🔴 ทำไมไม่เรียก `addMember`: คนที่พิมพ์ความเห็นเป็นแค่ EDITOR ก็ mention ได้ (ตามสัญญา §K1.8)
 *    แต่ `addMember` บังคับว่าผู้เรียกต้องเป็น ADMIN ของบอร์ด ⇒ ต้องมีทางของ "ระบบเป็นคนทำ" แยกออกมา
 *    ยังคงเขียนแถวสมาชิกที่ไฟล์นี้ไฟล์เดียวเหมือนเดิม (จุดเดียวที่แตะ `KanbanBoardMember`)
 * 🔴 ให้แค่ VIEWER เสมอ (สิทธิ์ต่ำสุด) และไม่แตะบทบาทของคนที่เป็นสมาชิกอยู่แล้ว — mention
 *    ต้องไม่กลายเป็นช่องลดขั้น/เพิ่มขั้นคนอื่น
 * 🔴 เขียน AuditLog ทุกครั้ง: เจ้าของร้านต้องเห็นว่า "บอร์ดลับถูกเปิดให้ใครเพราะการ mention ครั้งไหน"
 *
 * 🔴 K3c: `boardId` ต้องเป็นบอร์ดที่ผู้เขียน**เปิดอยู่และเป็นผู้แก้ไข** — ห้ามส่งบอร์ดต้นฉบับของการ์ดสะท้อนมา (S1)
 *    ตัวนี้ไม่ตรวจผู้เขียนเอง · ผู้เรียกที่พก actor มา (ประตูแอป · ข้อเสนอของผู้ช่วย · คีย์ API) ไม่ได้สิทธิ์แถม:
 *    ของเดิมเป็นแบบนี้อยู่แล้วโดยบังเอิญ (`loadActor` คืน actor ของผู้เรียก ซึ่งเห็นบอร์ดเสมอ) — เปลี่ยน = ขยายการมองเห็น ต้องสั่งก่อน
 *
 * @returns true = เพิ่งได้สิทธิ์ดูจากการ mention ครั้งนี้ (ผู้เรียกเอาไปเขียนในข้อความแจ้งเตือน)
 */
export async function grantViewerForMention(
  ctx: KanbanCtx,
  boardId: string,
  userId: string,
): Promise<boolean> {
  if (ctx.actor) return false;
  const board = await loadBoard(ctx, boardId);
  if (!board) return false;
  const actor = await loadActor({ ...ctx, actorUserId: userId });
  if (!actor) return false; // ไม่ใช่พนักงานของร้านนี้ — ไม่ให้สิทธิ์อะไรทั้งนั้น
  if (!canReadKanban(actor)) return false; // ไม่มีสิทธิ์โมดูล → เชิญเข้าบอร์ดไปก็เปิดไม่ได้
  const members = await loadMembers(board.id, ctx.tenantId);
  if (boardRole(actor, board, members) !== null) return false; // มองเห็นอยู่แล้ว → ไม่ต้องทำอะไร

  const count = await prisma.kanbanBoardMember.count({ where: { boardId: board.id } });
  if (count >= KANBAN_LIMITS.membersPerBoard) return false; // บอร์ดเต็ม → แจ้งเตือนอย่างเดียว ไม่ให้สิทธิ์
  await prisma.$transaction(async (tx) => {
    await tx.kanbanBoardMember.create({
      data: {
        tenantId: ctx.tenantId,
        boardId: board.id,
        userId,
        role: "VIEWER",
        invitedById: ctx.actorUserId ?? null,
      },
    });
    await logActivity(tx, {
      tenantId: ctx.tenantId,
      boardId: board.id,
      actorUserId: ctx.actorUserId ?? null,
      type: "MEMBER_ADDED",
      data: { userId, role: "VIEWER", reason: "mention" },
    });
  });
  await writeAudit({
    tenantId: ctx.tenantId,
    actorType: "USER",
    actorId: ctx.actorUserId ?? null,
    action: "kanban.board.member.add",
    targetType: "KanbanBoard",
    targetId: board.id,
    after: { userId, role: "VIEWER", boardName: board.name, reason: "mention" },
  });
  return true;
}

/** เปลี่ยนบทบาทของสมาชิก (ADMIN เท่านั้น · ลดขั้น ADMIN คนสุดท้ายไม่ได้) */
export async function setMemberRole(
  ctx: KanbanCtx,
  boardId: string,
  userId: string,
  role: KanbanBoardRole,
): Promise<void> {
  const { board, before, changed } = await writeMember(ctx, boardId, userId, role, { need: "ADMIN", mustExist: true });
  if (!changed) return;
  await writeAudit({
    tenantId: ctx.tenantId,
    actorType: "USER",
    actorId: ctx.actorUserId ?? null,
    action: "kanban.board.member.role",
    targetType: "KanbanBoard",
    targetId: board.id,
    before: { userId, role: before },
    after: { userId, role, boardName: board.name },
  });
}

/** ถอดสมาชิก (ADMIN เท่านั้น · ถอด ADMIN คนสุดท้ายไม่ได้) */
export async function removeMember(ctx: KanbanCtx, boardId: string, userId: string): Promise<void> {
  const { board, before, changed } = await writeMember(ctx, boardId, userId, null, { need: "ADMIN" });
  if (!changed) return; // ถอดคนที่ไม่ได้อยู่ในบอร์ด = ไม่มีอะไรให้ทำ (idempotent)
  await writeAudit({
    tenantId: ctx.tenantId,
    actorType: "USER",
    actorId: ctx.actorUserId ?? null,
    action: "kanban.board.member.remove",
    targetType: "KanbanBoard",
    targetId: board.id,
    before: { userId, role: before },
    after: { userId, removed: true, boardName: board.name },
  });
}

/** ออกจากบอร์ดเอง (ไม่ต้องเป็น ADMIN — แต่ ADMIN คนสุดท้ายออกไม่ได้) */
export async function leaveBoard(ctx: KanbanCtx, boardId: string): Promise<void> {
  const userId = ctx.actorUserId;
  if (!userId) throw new KanbanForbiddenError("ต้องเข้าสู่ระบบก่อน");
  const { board, before, changed } = await writeMember(ctx, boardId, userId, null, { need: "VIEWER", self: true });
  if (!changed) return;
  await writeAudit({
    tenantId: ctx.tenantId,
    actorType: "USER",
    actorId: userId,
    action: "kanban.board.member.remove",
    targetType: "KanbanBoard",
    targetId: board.id,
    before: { userId, role: before },
    after: { userId, removed: true, self: true, boardName: board.name },
  });
}

// ───────────────────────── ดาว (ของส่วนตัว) ─────────────────────────

/** ติดดาว — idempotent · บอร์ดที่มองไม่เห็น → 404 (ห้ามใช้ดาวเป็นเครื่องมือเดาว่ามีบอร์ดอะไรอยู่) */
export async function starBoard(ctx: KanbanCtx, boardId: string): Promise<void> {
  const userId = ctx.actorUserId;
  if (!userId) throw new KanbanForbiddenError("ต้องเข้าสู่ระบบก่อน");
  const { board } = await assertBoardRole(ctx, boardId, "VIEWER");
  await prisma.kanbanBoardStar.upsert({
    where: { boardId_userId: { boardId: board.id, userId } },
    create: { boardId: board.id, userId, tenantId: ctx.tenantId },
    update: {},
  });
}

/** เอาดาวออก — idempotent (ไม่มีดาวอยู่แล้วก็ไม่ error) */
export async function unstarBoard(ctx: KanbanCtx, boardId: string): Promise<void> {
  const userId = ctx.actorUserId;
  if (!userId) throw new KanbanForbiddenError("ต้องเข้าสู่ระบบก่อน");
  await prisma.kanbanBoardStar.deleteMany({ where: { boardId, userId, tenantId: ctx.tenantId } });
}

/** บอร์ดที่ฉันติดดาวไว้ (ใช้จัดลำดับหน้ารวมบอร์ด) */
export async function listStarredBoardIds(ctx: KanbanCtx): Promise<string[]> {
  const userId = ctx.actorUserId;
  if (!userId) return [];
  const rows = await prisma.kanbanBoardStar.findMany({
    where: { tenantId: ctx.tenantId, userId },
    select: { boardId: true },
  });
  return rows.map((r) => r.boardId);
}

/** ฉันติดดาวบอร์ดนี้ไหม (K3d) — ไม่ตรวจสิทธิ์: ผู้เรียกเปิดบอร์ดผ่านแล้ว */
export async function isBoardStarred(ctx: KanbanCtx, boardId: string): Promise<boolean> {
  return ctx.actorUserId ? (await prisma.kanbanBoardStar.count({ where: { boardId, tenantId: ctx.tenantId, userId: ctx.actorUserId } })) > 0 : false;
}

// ───────────────────────── การมองเห็นของบอร์ด ─────────────────────────

/** เปลี่ยน PRIVATE ↔ TENANT (ADMIN ของบอร์ดเท่านั้น) — มีผลทันทีกับทุกคนที่เคยเห็น/ไม่เคยเห็น */
export async function setBoardVisibility(
  ctx: KanbanCtx,
  boardId: string,
  visibility: KanbanBoardVisibility,
): Promise<void> {
  const { board } = await assertBoardRole(ctx, boardId, "ADMIN");
  if (board.visibility === visibility) return;
  await prisma.$transaction(async (tx) => {
    await tx.kanbanBoard.updateMany({
      where: { id: board.id, tenantId: ctx.tenantId, systemId: ctx.systemId },
      data: { visibility },
    });
    await logActivity(tx, {
      tenantId: ctx.tenantId,
      boardId: board.id,
      actorUserId: ctx.actorUserId ?? null,
      type: "BOARD_UPDATED",
      data: { fields: ["visibility"], from: board.visibility, visibility },
    });
  });
  await writeAudit({
    tenantId: ctx.tenantId,
    actorType: "USER",
    actorId: ctx.actorUserId ?? null,
    action: "kanban.board.visibility",
    targetType: "KanbanBoard",
    targetId: board.id,
    before: { visibility: board.visibility },
    after: { visibility, boardName: board.name },
  });
}

export type BoardAccessPreview = {
  /** พนักงานที่เปิดบอร์ดนี้ได้วันนี้ แต่จะเปิดไม่ได้ */
  losing: number;
  /** พนักงานที่จะเริ่มเปิดได้ */
  gaining: number;
  /** ในกลุ่ม `losing`: ยังรับผิดชอบงานค้างอยู่บนบอร์ดนี้ (ชื่อไม่ถูกเอาออก) */
  losingAssignees: number;
  /** ใบสะท้อนของงานในบอร์ดนี้ที่อยู่บอร์ดอื่น — คนของบอร์ดนั้นยังเห็นเนื้อหาต่อ */
  mirrorsElsewhere: number;
};

/** ก่อนเปลี่ยนการมองเห็น/สาขา (K3i): ใครจะเสียหรือได้การมองเห็น — คิดด้วย `boardRole` ตัวเดียวกับด่านจริง · ผู้ดูแลบอร์ดเท่านั้น · ไม่เขียนอะไร */
export async function previewBoardAccess(ctx: KanbanCtx, boardId: string, next: { visibility?: KanbanBoardVisibility; unitId?: string | null }): Promise<BoardAccessPreview> {
  const { board } = await assertBoardRole(ctx, boardId, "ADMIN");
  const scope = { tenantId: ctx.tenantId, systemId: ctx.systemId, status: "ACTIVE" as const };
  const [members, staff, open, mirrorsElsewhere] = await Promise.all([
    loadMembers(board.id, ctx.tenantId),
    prisma.membership.findMany({ where: { tenantId: ctx.tenantId, acceptedAt: { not: null } }, select: { userId: true, role: true, unitAccess: true, permissions: true } }),
    prisma.kanbanCard.findMany({ where: { ...scope, boardId: board.id, completedAt: null }, select: { assigneeUserId: true, assignees: { select: { userId: true } } } }),
    prisma.kanbanCard.count({ where: { ...scope, boardId: { not: board.id }, mirrorOfId: { in: (await prisma.kanbanCard.findMany({ where: { ...scope, boardId: board.id }, select: { id: true } })).map((c) => c.id) } } }),
  ]);
  const after = { visibility: next.visibility ?? board.visibility, unitId: next.unitId === undefined ? board.unitId : next.unitId };
  const busy = new Set(open.flatMap((c) => [...(c.assigneeUserId ? [c.assigneeUserId] : []), ...c.assignees.map((a) => a.userId)]));
  const out: BoardAccessPreview = { losing: 0, gaining: 0, losingAssignees: 0, mirrorsElsewhere };
  for (const m of staff) {
    const who = toActor(m.userId, m);
    const [sees, will] = [boardRole(who, board, members) !== null, boardRole(who, after, members) !== null];
    if (sees && !will) {
      out.losing++;
      if (busy.has(m.userId)) out.losingAssignees++;
    } else if (!sees && will) out.gaining++;
  }
  return out;
}
