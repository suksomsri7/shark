import { prisma, tenantDb } from "@/lib/core/db";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { randomCode } from "@/lib/core/hash";
import type {
  Prisma,
  PrismaClient,
  TicketEventStatus,
  TicketOrderStatus,
} from "@prisma/client";
import { emitOutbox } from "@/lib/core/outbox"; // CRM C2.9 ▸ เหตุการณ์ "ออเดอร์บัตรชำระแล้ว" ใน tx เดียวกับสถานะ ◂
import * as pos from "@/lib/modules/pos/service";
import { normalizePartyPhone, safeFindOrCreate } from "@/lib/modules/party";
import { systemForUnit } from "@/lib/modules/system/service";
import { promptpayPayload } from "@/lib/payment/promptpay";
import { resolvePublicUnit } from "@/lib/core/storefront";
import { isGateFail, ticketUnitGate, type TicketScreenCtx } from "./gate"; // TRIPS K1.2 a2 ◂
// TRIPS K1.1 ▸ ตัวนับรอบ/โควตาเป็นตัวตัดสิน (ticket/quota.ts · ลำดับล็อก 1a → 1b → 1b′ → 2a → 2b) ◂
import {
  CapacityAbort,
  applySaleTx,
  cancelOrderInTx,
  ensureDefaultSessionTx,
  ensureStarRowsTx,
  eventClosed,
  eventStatusTx,
  isLockTimeoutError,
  lockStarRowsTx,
  legacyChannelOf,
  lockEventTx,
  lockForSaleTx,
  lockSessionsTx,
  lockTypesTx,
  quotaChannelOf,
  sessionsOfEventTx,
  starTotalsTx,
  type Tx as QuotaTx,
} from "./quota";

type Client = PrismaClient | Prisma.TransactionClient;
type Ctx = { tenantId: string; unitId: string };

// ── helper: รันใน transaction ถ้ายังไม่อยู่ ──
async function withTx<T>(client: Client, fn: (tx: Client) => Promise<T>): Promise<T> {
  if ("$transaction" in client && typeof client.$transaction === "function") {
    return (client as PrismaClient).$transaction((tx) => fn(tx));
  }
  return fn(client);
}

// วันที่ตามเวลาไทย (สำหรับเลขที่รันต่อวัน) → "250711"
function bkkDayCode(): string {
  const d = new Date(Date.now() + 7 * 3600000);
  return `${String(d.getUTCFullYear()).slice(2)}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`;
}

// รหัสตั๋วสุ่ม (opaque) — 10 ตัวจากชุดที่ตัดตัวสับสน
// ⚠️ ต้องเป็น crypto: รหัสนี้ = "บัตรผ่านเข้างาน" (checkIn ค้นด้วย code ตรง ๆ)
//    ถ้าใช้ Math.random คนที่มีตั๋วจริงไม่กี่ใบเดารหัสใบอื่นได้
function genCode(): string {
  return `TK-${randomCode(10, TICKET_ALPHABET)}`;
}
const TICKET_ALPHABET = "ACDEFGHJKLMNPQRSTUVWXY3456789";

// ─────────────────────────── Event ───────────────────────────

export async function listEvents(tenantId: string, unitId: string) {
  const db = tenantDb({ tenantId, unitId });
  return db.ticketEvent.findMany({
    where: { tenantId, unitId, archivedAt: null },
    orderBy: [{ startAt: "desc" }],
    include: {
      ticketTypes: { where: { active: true } },
      _count: { select: { admissions: true } },
    },
    take: 200,
  });
}

export async function getEvent(tenantId: string, unitId: string, eventId: string) {
  const db = tenantDb({ tenantId, unitId });
  return db.ticketEvent.findFirst({
    where: { id: eventId, tenantId, unitId },
    include: {
      ticketTypes: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
    },
  });
}

// สรุปยอดขาย/ยอดคงเหลือ ต่ออีเวนต์
export async function eventSummary(tenantId: string, unitId: string, eventId: string) {
  const db = tenantDb({ tenantId, unitId });
  const [types, paidAgg, checkedIn, admTotal] = await Promise.all([
    db.ticketType.findMany({ where: { tenantId, unitId, eventId, active: true } }),
    db.ticketOrder.aggregate({
      where: { tenantId, unitId, eventId, status: "PAID" },
      _sum: { totalSatang: true },
      _count: true,
    }),
    db.ticketAdmission.count({ where: { tenantId, unitId, eventId, status: "CHECKED_IN" } }),
    db.ticketAdmission.count({
      where: { tenantId, unitId, eventId, status: { in: ["VALID", "CHECKED_IN"] } },
    }),
  ]);
  // TRIPS K1.1 ▸ อ่านแถว (type,"*") ทุกรอบ (OC-5 · มติ 2.10): quota = Σ quota · sold ที่แสดง = Σ (sold + held) · remaining = max(0, quota − sold − held) ◂
  const totals = await starTotalsTx(prisma as unknown as QuotaTx, { tenantId, unitId }, types);
  const quota = types.reduce((s, t) => s + (totals.get(t.id)?.quota ?? 0), 0);
  const sold = types.reduce((s, t) => s + (totals.get(t.id)?.sold ?? 0) + (totals.get(t.id)?.held ?? 0), 0);
  return {
    quota,
    sold,
    remaining: Math.max(0, quota - sold),
    paidRevenueSatang: paidAgg._sum.totalSatang ?? 0,
    paidOrders: paidAgg._count,
    admissionsTotal: admTotal,
    checkedIn,
  };
}

export async function createEvent(
  ctx: Ctx,
  input: { name: string; venue?: string; startAt: Date; endAt?: Date | null; description?: string },
) {
  // TRIPS K1.1 ▸ อีเวนต์ใหม่ + รอบเริ่มต้น 1 รอบ ในธุรกรรมเดียว (มติ 2.2 · หนึ่งอีเวนต์ = หนึ่งรอบเริ่มต้น) ◂
  return prisma.$transaction(async (tx) => {
    const event = await tx.ticketEvent.create({
      data: {
        ...ctx,
        name: input.name,
        venue: input.venue || null,
        startAt: input.startAt,
        endAt: input.endAt ?? null,
        description: input.description || null,
      },
    });
    await ensureDefaultSessionTx(tx, ctx, event.id);
    return event;
  });
}

/** TRIPS K1.1 ▸ สถานะรอบตามสถานะอีเวนต์ (เหมือน backfill) ◂ */
function sessionStatusOf(status: TicketEventStatus): string {
  return status === "ENDED" ? "CLOSED" : status === "CANCELLED" ? "CANCELLED" : "OPEN";
}

/** TRIPS K1.2 a1 ▸ ธุรกรรมที่ถือชั้น E: lock_timeout 5 วิ (ผลตรวจ MINOR-11) · 55P03 ⇒ Error("BUSY") (b1 แปลงเป็นข้อความ) ◂ */
const E_TX_OPTS = { maxWait: 20_000, timeout: 60_000 } as const;
async function withEventLock<T>(ctx: Ctx, eventId: string, fn: (tx: QuotaTx) => Promise<T>): Promise<T> {
  try {
    return await prisma.$transaction(async (raw) => {
      const tx = raw as unknown as QuotaTx;
      await tx.$executeRaw`SET LOCAL lock_timeout = '5s'`;
      if (!(await lockEventTx(tx, ctx, eventId))) throw new Error("EVENT_NOT_FOUND"); // ชั้น E (FOR NO KEY UPDATE) ก่อน 1a เสมอ
      return fn(tx);
    }, E_TX_OPTS);
  } catch (e) {
    if (isLockTimeoutError(e)) throw new Error("BUSY");
    throw e;
  }
}

/** K1.2 a2 ▸ รอบที่ซิงก์ตามอีเวนต์ (นิยาม "หลายรอบ" เดียว = รอบไม่ CANCELLED): รอบทั้งหมด 1 ⇒ รอบนั้น (พฤติกรรม K1.1 รวมเปิดกลับ) ·
 *   ไม่ยกเลิก 1 รอบ ⇒ รอบนั้น (ไม่แตะรอบ CANCELLED) · ไม่ยกเลิก > 1 หรือ 0 (มีหลายรอบ) ⇒ ไม่ซิงก์ ◂ */
function syncTargetOf<T extends { status: string }>(ss: readonly T[]): T | null {
  if (ss.length === 1) return ss[0];
  const live = ss.filter((x) => x.status !== "CANCELLED");
  return live.length === 1 ? live[0] : null;
}

/** K1.2 a2 ▸ audit ในธุรกรรมเดียว (ไม่มีชื่อ/เบอร์ · ผู้กระทำ USER/actorUserId หรือ SYSTEM null) ◂ */
async function auditTx(tx: QuotaTx, ctx: Ctx, actorUserId: string | null | undefined, action: string, targetType: string, targetId: string, after: Record<string, unknown>, before?: Record<string, unknown>) {
  await tx.auditLog.create({
    data: {
      tenantId: ctx.tenantId,
      unitId: ctx.unitId,
      actorType: actorUserId ? "USER" : "SYSTEM",
      actorId: actorUserId ?? null,
      action,
      targetType,
      targetId,
      ...(before ? { before: before as Prisma.InputJsonValue } : {}),
      after: after as Prisma.InputJsonValue,
    },
  });
}

/**
 * K1.2 a2 รอบแก้ (MINOR-5 · มติผู้คุม) ▸ การซิงก์สถานะอีเวนต์ → รอบ ต้องไม่เปิดรอบที่ร้านปิด/ยกเลิกเอง:
 *   รอบ CANCELLED ไม่กลับมาเปิดทุกกรณี (CANCELLED = ปลายทาง) ·
 *   รอบ CLOSED → OPEN เฉพาะเมื่อการเปลี่ยนสถานะครั้งล่าสุดของรอบมาจากการซิงก์ (audit ticket.session.status after.via = "event")
 *   หรือไม่มี audit เลย (ปิดก่อน a2 = ซิงก์/backfill ของ K1.1 · setSessionStatus เขียน audit ทุกครั้งตั้งแต่ a2) ·
 *   ทิศปิด (OPEN → CLOSED/CANCELLED) ทำได้เสมอ · ไม่มี migration (อ่าน AuditLog ใต้ 1a ที่ถืออยู่) ◂
 */
async function syncMayChangeStatusTx(tx: QuotaTx, ctx: Ctx, cur: { id: string; status: string }, next: string): Promise<boolean> {
  if (cur.status === next) return true;
  if (cur.status === "CANCELLED") return false;
  if (cur.status === "CLOSED" && next === "OPEN") {
    const [last] = await tx.$queryRaw<{ via: string | null }[]>`
      SELECT a."after"->>'via' AS "via" FROM "AuditLog" a
       WHERE a."tenantId" = ${ctx.tenantId} AND a."action" = 'ticket.session.status'
         AND a."createdAt" >= (SELECT s."createdAt" FROM "TicketSession" s WHERE s."id" = ${cur.id} AND s."tenantId" = ${ctx.tenantId})
         AND a."targetId" = ${cur.id}
       ORDER BY a."createdAt" DESC, a."id" DESC LIMIT 1`;
    return !last || last.via === "event";
  }
  return true;
}

/** TRIPS K1.1 ▸ อีเวนต์ที่มีรอบเดียว: ล็อกรอบ (1a) แล้วซิงก์เวลา/สถานะ ◂ · K1.2 a2 ▸ รอบเป้าหมายตาม syncTargetOf · เปลี่ยนสถานะ ⇒ audit ticket.session.status ◂ */
async function syncSingleSessionTx(tx: QuotaTx, ctx: Ctx, eventId: string, patch: { startAt?: Date; endAt?: Date | null; status?: TicketEventStatus }, actorUserId?: string) {
  const target = syncTargetOf(await sessionsOfEventTx(tx, ctx, eventId));
  if (!target) return;
  const [cur] = await lockSessionsTx(tx, ctx, [target.id]);
  if (!cur) return;
  const ss = [cur];
  if (patch.startAt !== undefined || patch.endAt !== undefined) {
    // K1.2 a2 รอบแก้ (MINOR-4): เวลาใหม่ชนรอบอื่นของอีเวนต์ (รวมรอบ CANCELLED · unique eventId+startsAt) ⇒ Error("SESSION_DUPLICATE") ก่อน UPDATE (ไม่ throw 23505 ดิบ)
    const dup = await tx.$queryRaw<{ id: string }[]>`
      SELECT s."id" FROM "TicketSession" s JOIN "TicketEvent" e ON e."id" = s."eventId" AND e."tenantId" = s."tenantId"
       WHERE e."id" = ${eventId} AND e."tenantId" = ${ctx.tenantId} AND e."unitId" = ${ctx.unitId} AND s."startsAt" = e."startAt" AND s."id" <> ${cur.id} LIMIT 1`;
    if (dup.length) throw new Error("SESSION_DUPLICATE");
    await tx.$executeRaw`UPDATE "TicketSession" s SET "startsAt" = e."startAt", "endsAt" = e."endAt",
        "localDate" = ((e."startAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Bangkok')::date, "version" = s."version" + 1, "updatedAt" = now()
      FROM "TicketEvent" e
      WHERE s."id" = ${ss[0].id} AND s."tenantId" = ${ctx.tenantId} AND s."unitId" = ${ctx.unitId} AND e."id" = s."eventId" AND e."tenantId" = s."tenantId"`;
  }
  if (patch.status !== undefined) {
    const next = sessionStatusOf(patch.status);
    if (!(await syncMayChangeStatusTx(tx, ctx, cur, next))) return;
    await tx.$executeRaw`UPDATE "TicketSession" SET "status" = ${next}, "version" = "version" + 1, "updatedAt" = now()
      WHERE "id" = ${ss[0].id} AND "tenantId" = ${ctx.tenantId} AND "unitId" = ${ctx.unitId}`;
    // via:"event" = การเปลี่ยนนี้มาจากการซิงก์สถานะอีเวนต์ (ใช้ตัดสินการเปิดกลับ · MINOR-5)
    if (cur.status !== next) await auditTx(tx, ctx, actorUserId, "ticket.session.status", "TicketSession", cur.id, { status: next, eventId, via: "event" }, { status: cur.status });
  }
}

export async function updateEvent(
  ctx: Ctx,
  eventId: string,
  data: { name?: string; venue?: string | null; startAt?: Date; endAt?: Date | null; description?: string | null },
  actorUserId?: string, // K1.2 a2 ▸ ผู้กระทำของ audit (ไม่ส่ง = SYSTEM) ◂
) {
  const db = tenantDb(ctx);
  if (data.startAt === undefined && data.endAt === undefined) {
    await db.ticketEvent.update({ where: { id: eventId }, data });
    return;
  }
  // TRIPS K1.1 ▸ เปลี่ยนเวลา ⇒ ซิงก์รอบเริ่มต้น (อีเวนต์รอบเดียว) ในธุรกรรมเดียว ◂ · K1.2 a1 ▸ E → อ่านรอบหลังได้ E → 1a → UPDATE → ซิงก์ ◂
  await withEventLock(ctx, eventId, async (tx) => {
    const ss = await sessionsOfEventTx(tx, ctx, eventId);
    const locked = await lockSessionsTx(tx, ctx, ss.map((x) => x.id));
    // K1.2 a2 (มติรอบ 5 · ปิด M-4): รอบที่จะซิงก์มีคนซื้อ/ถือแล้ว ⇒ ห้ามเลื่อนเวลา (ตรวจหลังได้ E + 1a)
    const target = syncTargetOf(locked);
    if (target && target.sold + target.held + target.reserved > 0) throw new Error("SESSION_HAS_ORDERS");
    const u = await tx.ticketEvent.updateMany({ where: { id: eventId, tenantId: ctx.tenantId, unitId: ctx.unitId }, data });
    if (u.count === 0) throw new Error("EVENT_NOT_FOUND");
    await syncSingleSessionTx(tx, ctx, eventId, { startAt: data.startAt, endAt: data.endAt }, actorUserId);
  });
}

export async function setEventStatus(ctx: Ctx, eventId: string, status: TicketEventStatus, actorUserId?: string /* K1.2 a2 ▸ audit ◂ */) {
  // TRIPS K1.1 ▸ สถานะรอบเริ่มต้นตามอีเวนต์ (อีเวนต์รอบเดียว · ล็อก 1a) ◂
  // K1.2 a1 ▸ E (FOR NO KEY UPDATE) → อ่านรายการรอบหลังได้ E (ทุกสถานะ) → 1a ทุกรอบเรียง id → UPDATE อีเวนต์ → ซิงก์ (B-1 · §5.1) ◂
  await withEventLock(ctx, eventId, async (tx) => {
    const ss = await sessionsOfEventTx(tx, ctx, eventId);
    await lockSessionsTx(tx, ctx, ss.map((x) => x.id));
    const u = await tx.ticketEvent.updateMany({
      where: { id: eventId, tenantId: ctx.tenantId, unitId: ctx.unitId },
      data: { status, publishedAt: status === "PUBLISHED" ? new Date() : undefined },
    });
    if (u.count === 0) throw new Error("EVENT_NOT_FOUND");
    await syncSingleSessionTx(tx, ctx, eventId, { status }, actorUserId);
  });
}

export async function publishEvent(ctx: Ctx, eventId: string) {
  return setEventStatus(ctx, eventId, "PUBLISHED");
}

export async function archiveEvent(ctx: Ctx, eventId: string) {
  const db = tenantDb(ctx);
  await db.ticketEvent.update({ where: { id: eventId }, data: { archivedAt: new Date() } });
}

// ─────────────────────────── TicketType ───────────────────────────

export async function addTicketType(
  ctx: Ctx,
  eventId: string,
  input: { name: string; priceSatang: number; quota: number; description?: string; sortOrder?: number },
) {
  const db = tenantDb(ctx);
  // ยืนยันว่า event อยู่ใน scope นี้
  const event = await db.ticketEvent.findFirst({ where: { id: eventId, ...ctx } });
  if (!event) throw new Error("EVENT_NOT_FOUND");
  // TRIPS K1.1 ▸ ประเภทใหม่ + แถว (type,"*") ของทุกรอบ (quota = quota ของประเภท) ในธุรกรรมเดียว · ล็อกรอบ (1a) ก่อนแตะ TicketType ◂
  // K1.2 a1 ▸ E → ensureDefaultSession → รอบ → 1a → INSERT ประเภท → แถว (type,"*") ยอด 0 (สำเนาไม่เปลี่ยน) ◂
  return withEventLock(ctx, eventId, async (tx) => {
    await ensureDefaultSessionTx(tx, ctx, eventId);
    const sessions = await sessionsOfEventTx(tx, ctx, eventId);
    await lockSessionsTx(tx, ctx, sessions.map((x) => x.id));
    const type = await tx.ticketType.create({
      data: {
        ...ctx,
        eventId,
        name: input.name,
        priceSatang: input.priceSatang,
        quota: input.quota,
        description: input.description || null,
        sortOrder: input.sortOrder ?? 0,
      },
    });
    for (const x of [...sessions].sort((a, b) => a.id.localeCompare(b.id))) await ensureStarRowsTx(tx, ctx, x.id, [type.id]);
    return type;
  });
}

export async function updateTicketType(
  ctx: Ctx,
  typeId: string,
  data: { name?: string; priceSatang?: number; quota?: number; description?: string | null; active?: boolean },
) {
  const db = tenantDb(ctx);
  if (data.quota === undefined) {
    await db.ticketType.update({ where: { id: typeId }, data });
    return;
  }
  // TRIPS K1.1 ▸ เปลี่ยนโควตา ⇒ แถว (type,"*") ทุกรอบตาม (ไม่มีเงื่อนไข · ลดต่ำกว่าที่ขาย = ยอม เหมือนเดิม) · ล็อก 1a (ทุกรอบ) → 1b → 1b′ (X3 · OC-16) ◂
  // K1.2 a2 (A2-M2) ▸ ขอ E ก่อน (withEventLock · 55P03 ⇒ BUSY) · 1b แถว (type,"*") ทุกรอบด้วยคำสั่งเดียว ◂
  const quota = data.quota;
  const head = await db.ticketType.findFirst({ where: { id: typeId, tenantId: ctx.tenantId, unitId: ctx.unitId }, select: { eventId: true } });
  if (!head) throw new Error("TYPE_NOT_FOUND");
  await withEventLock(ctx, head.eventId, async (tx) => {
    const sessions = await sessionsOfEventTx(tx, ctx, head.eventId);
    await lockSessionsTx(tx, ctx, sessions.map((x) => x.id));
    await lockStarRowsTx(tx, ctx, null, typeId);
    await lockTypesTx(tx, ctx, [typeId]);
    const r = await tx.ticketType.updateMany({ where: { id: typeId, tenantId: ctx.tenantId, unitId: ctx.unitId }, data });
    if (r.count === 0) throw new Error("TYPE_NOT_FOUND");
    await tx.$queryRaw`UPDATE "TicketChannelQuota" SET "quota" = ${quota}, "updatedAt" = now()
      WHERE "ticketTypeId" = ${typeId} AND "channel" = '*' AND "tenantId" = ${ctx.tenantId} AND "unitId" = ${ctx.unitId} RETURNING "id"`;
  });
}

/** TRIPS K1.2 a2 ▸ ผลของคำสั่งฝั่งร้าน (รูปเดียวกับ ticket/sessions.ts) ◂ */
type AsFail = { ok: false; code: string; reason: string; details?: Record<string, unknown> };
const TYPE_PATCH = z
  .object({
    unitId: z.string().min(1).max(128),
    ticketTypeId: z.string().min(1).max(128),
    name: z.string().trim().min(1).max(120).optional(),
    nameEn: z.string().trim().max(120).nullable().optional(),
    priceSatang: z.number().int().min(0).max(100_000_000).optional(),
    description: z.string().max(2000).nullable().optional(),
    sortOrder: z.number().int().min(-100_000).max(100_000).optional(),
    active: z.boolean().optional(),
  })
  .strict();
/**
 * TRIPS K1.2 a2 (A2-M2) ▸ แก้ชื่อ/ราคา/คำอธิบาย/ลำดับ/เปิดปิดประเภทจากจอร้าน — ด่าน + ticket.type.create · **ไม่รับ quota**
 *   (ส่งมา ⇒ VALIDATION USE_SET_TYPE_DEFAULT_QUOTA · จอใช้ setTypeDefaultQuota) · E → UPDATE ประเภท (แถวเดียว) → audit ticket.type.update ◂
 */
export async function updateTicketTypeAs(ctx: TicketScreenCtx, input: unknown): Promise<{ ok: true } | AsFail> {
  const unitId = input && typeof input === "object" ? (input as { unitId?: unknown }).unitId : undefined;
  const g = await ticketUnitGate(ctx, { unitId });
  if (isGateFail(g)) return { ok: false, code: "NOT_FOUND", reason: "NOT_FOUND" };
  if (!g.can("ticket.type.create")) return { ok: false, code: "FORBIDDEN", reason: "FORBIDDEN", details: { action: "ticket.type.create" } };
  if (input && typeof input === "object" && "quota" in input) return { ok: false, code: "VALIDATION", reason: "USE_SET_TYPE_DEFAULT_QUOTA" };
  const p = TYPE_PATCH.safeParse(input);
  if (!p.success) return { ok: false, code: "VALIDATION", reason: "INVALID", details: { fields: [...new Set(p.error.issues.map((i) => i.path.join(".") || "(root)"))].slice(0, 10) } };
  const c: Ctx = { tenantId: g.tenantId, unitId: g.unitId };
  const { unitId: _u, ticketTypeId, ...patch } = p.data;
  const head = await tenantDb(c).ticketType.findFirst({ where: { id: ticketTypeId, tenantId: c.tenantId, unitId: c.unitId }, select: { eventId: true } });
  if (!head) return { ok: false, code: "NOT_FOUND", reason: "NOT_FOUND" };
  try {
    await withEventLock(c, head.eventId, async (tx) => {
      const before = await tx.ticketType.findFirst({ where: { id: ticketTypeId, tenantId: c.tenantId, unitId: c.unitId }, select: { name: true, nameEn: true, priceSatang: true, description: true, sortOrder: true, active: true } });
      if (!before) throw new Error("TYPE_NOT_FOUND");
      await tx.ticketType.updateMany({ where: { id: ticketTypeId, tenantId: c.tenantId, unitId: c.unitId }, data: patch });
      const pick = (o: Record<string, unknown>) => Object.fromEntries(Object.keys(patch).map((k) => [k, o[k] ?? null]));
      await auditTx(tx, c, g.actorUserId, "ticket.type.update", "TicketType", ticketTypeId, pick(patch as Record<string, unknown>), pick(before as Record<string, unknown>));
    });
  } catch (e) {
    if (e instanceof Error && e.message === "BUSY") return { ok: false, code: "BUSY", reason: "BUSY" };
    if (e instanceof Error && (e.message === "EVENT_NOT_FOUND" || e.message === "TYPE_NOT_FOUND")) return { ok: false, code: "NOT_FOUND", reason: "NOT_FOUND" };
    throw e;
  }
  return { ok: true };
}

// ปิดใช้งาน (ไม่ลบจริง — เก็บประวัติออเดอร์)
export async function deactivateTicketType(ctx: Ctx, typeId: string) {
  const db = tenantDb(ctx);
  await db.ticketType.update({ where: { id: typeId }, data: { active: false } });
}

// ─────────────────────────── Order / Admission ───────────────────────────

export type CreateOrderLine = { ticketTypeId: string; qty: number };

export type CreateOrderInput = {
  eventId: string;
  buyerName: string;
  buyerPhone?: string;
  lines: CreateOrderLine[];
  channel?: "STAFF" | "ONLINE";
  markPaid?: boolean; // ขายหน้างานจ่ายเลย
  note?: string;
  sessionId?: string; // TRIPS K1.1 ▸ รอบ (ไม่ส่ง + อีเวนต์มีรอบเดียว = รอบนั้น · หลายรอบ = "กรุณาเลือกรอบ" · มติ 2.2) ◂
};

export type CreateOrderResult =
  | { ok: true; orderId: string; orderNo: string; publicToken: string | null; admissionCount: number; totalSatang: number }
  | { ok: false; reason: string };

/** K1.2 a2 (A2-M1) ▸ ผลล้มรูปขยายของ createOrderAs (createOrder เดิมตัดเหลือ {ok, reason} ทุกไบต์) ◂ */
export type CreateOrderFailCode =
  | "SOLD_OUT"
  | "INSUFFICIENT_ALLOTMENT"
  | "EVENT_CLOSED"
  | "EVENT_NOT_FOUND"
  | "TYPE_NOT_FOUND"
  | "TYPE_INACTIVE"
  | "SESSION_REQUIRED"
  | "BUSY"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION";
export type CreateOrderAsResult =
  | Extract<CreateOrderResult, { ok: true }>
  | { ok: false; reason: string; code: CreateOrderFailCode; details?: { ticketTypeId?: string | null; group?: string | null; left?: number; action?: string; fields?: string[] } };
/** ล้มที่ตัวนับ — ตัวเลขของชั้นที่ล้มอ่านจากแถวตอนล็อก (ก่อนบรรทัดแรกเขียน) */
class SaleFail extends Error {
  constructor(
    readonly code: "SOLD_OUT" | "INSUFFICIENT_ALLOTMENT",
    readonly typeName: string,
    readonly details: { ticketTypeId: string | null; group: string | null; left: number },
  ) {
    super(`SOLD_OUT:${typeName}`);
  }
}

// สร้างออเดอร์ (จอง/ขาย) → ตัดโควตา atomic + ออกตั๋วรายใบ (1 ใบ/ที่)
export async function createOrder(
  ctx: Ctx,
  input: CreateOrderInput,
  client: Client = prisma,
): Promise<CreateOrderResult> {
  const r = await createOrderCore(ctx, input, client);
  return r.ok ? r : { ok: false, reason: r.reason }; // รูปเดิมทุกไบต์ (golden k1.1 L-1 · k1.2a1)
}

async function createOrderCore(ctx: Ctx, input: CreateOrderInput, client: Client): Promise<CreateOrderAsResult> {
  const lines = input.lines.filter((l) => l.qty > 0);
  if (lines.length === 0) return { ok: false, reason: "กรุณาเลือกจำนวนตั๋วอย่างน้อย 1 ใบ", code: "VALIDATION" };
  if (!input.buyerName.trim()) return { ok: false, reason: "กรุณากรอกชื่อผู้ซื้อ", code: "VALIDATION" };

  try {
    const result = await withTx(client, async (tx) => {
      const q = tx as unknown as QuotaTx;
      // ตรวจ event ในขอบเขต
      const event = await tx.ticketEvent.findFirst({
        where: { id: input.eventId, tenantId: ctx.tenantId, unitId: ctx.unitId },
      });
      if (!event) throw new Error("EVENT_NOT_FOUND");
      if (event.status === "CANCELLED" || event.status === "ENDED") {
        throw new Error("EVENT_CLOSED");
      }

      // TRIPS K1.1 ▸ รอบ (อ่านไม่ล็อก · มติ 2.2): ส่ง sessionId = ต้องเป็นรอบของอีเวนต์นี้ในร้าน/หน่วยนี้ · ไม่ส่ง = รอบเดียวของอีเวนต์
      //   (อีเวนต์ไม่มีรอบ = สร้างรอบเริ่มต้น · L1) · หลายรอบ = ต้องเลือก ◂
      let sessions = await sessionsOfEventTx(q, ctx, event.id);
      if (!sessions.length) {
        await ensureDefaultSessionTx(q, ctx, event.id);
        sessions = await sessionsOfEventTx(q, ctx, event.id);
      }
      let sessionId: string;
      if (input.sessionId !== undefined) {
        if (!sessions.some((x) => x.id === input.sessionId)) throw new Error("EVENT_NOT_FOUND");
        sessionId = input.sessionId;
      } else {
        // K1.2 a2 (A2-M3) ▸ ไม่ส่งรอบ ⇒ เลือกจากรอบที่ไม่ CANCELLED เท่านั้น (นิยาม "หลายรอบ" เดียว) · ไม่มีเลย ⇒ ปิดการขาย ◂
        const live = sessions.filter((x) => x.status !== "CANCELLED");
        if (live.length === 1) sessionId = live[0].id;
        else if (sessions.length === 0) throw new Error("EVENT_NOT_FOUND");
        else if (live.length === 0) throw new Error("EVENT_CLOSED");
        else throw new Error("SESSION_REQUIRED");
      }

      // ประเภทตั๋วต้องเป็นของอีเวนต์นี้ (อ่านไม่ล็อก)
      for (const line of lines) {
        const type = await tx.ticketType.findFirst({
          where: { id: line.ticketTypeId, tenantId: ctx.tenantId, unitId: ctx.unitId, eventId: input.eventId },
          select: { id: true },
        });
        if (!type) throw new Error("TYPE_NOT_FOUND");
      }

      // TRIPS K1.1 ▸ ล็อก 1a รอบ → 1b แถวโควตา (สร้าง (type,"*") ที่ขาดจาก TicketType.quota + I-1) → 1b′ ประเภท · ช่องทาง STAFF→COUNTER ONLINE→WEB (OQ-K3) ◂
      // K1.2 a1 ▸ แถวช่องทางหาด้วยกลุ่ม (legacyChannelOf ได้ค่ากลุ่มอยู่แล้ว) ◂
      const group = quotaChannelOf(legacyChannelOf(input.channel ?? "STAFF"));
      const locked = await lockForSaleTx(q, ctx, sessionId, lines.map((l) => l.ticketTypeId), group);
      if (!locked) throw new Error("EVENT_NOT_FOUND");
      if (locked.session.status !== "OPEN") throw new Error("EVENT_CLOSED");
      // K1.2 a1 ▸ อ่านสถานะอีเวนต์ซ้ำหลังได้ 1a (SELECT ธรรมดา · ไม่ขอ E · ใบ §5.2) — ยกเลิก/จบระหว่างรอล็อก ⇒ ปิดการขาย (ข้อความเดิม) ◂
      if (eventClosed(await eventStatusTx(q, ctx, event.id))) throw new Error("EVENT_CLOSED");

      let total = 0;
      const admissionData: {
        ticketTypeId: string;
        priceSatang: number;
      }[] = [];

      for (const line of lines) {
        const type = locked.types.get(line.ticketTypeId);
        if (!type) throw new Error("TYPE_NOT_FOUND");
        if (!type.active) throw new Error("TYPE_INACTIVE"); // ตรวจหลังได้ล็อก 1b′ (มติ 2.13)
        total += type.priceSatang * line.qty;
        for (let i = 0; i < line.qty; i++) {
          admissionData.push({ ticketTypeId: type.id, priceSatang: type.priceSatang });
        }
      }

      // TRIPS K1.1 ▸ ตัดที่ด้วยคำสั่งอะตอม: รอบ → (type,"*") → (type,ch) → (null,ch) · สำเนา TicketType.sold += qty (มติ 2.10) ◂
      try {
        await applySaleTx(q, ctx, locked, lines, group, "SELL");
      } catch (e) {
        if (e instanceof CapacityAbort && (e.code === "SOLD_OUT" || e.code === "INSUFFICIENT_ALLOTMENT")) {
          // K1.2 a2 (A2-M1) ▸ ตัวเลขของชั้นที่ล้มจาก locked.rows/locked.session (ค่าตอนล็อก · ก่อนบรรทัดแรกเขียน) ◂
          const tid = e.ticketTypeId ?? lines[0].ticketTypeId;
          const free = (r?: { quota: number; sold: number; held: number }) => (r ? r.quota - r.sold - r.held : 0);
          const ss = locked.session;
          const details =
            e.layer === "SESSION"
              ? { ticketTypeId: tid, group: null, left: ss.capacity === null ? 0 : ss.capacity - ss.sold - ss.held - ss.reserved }
              : e.layer === "ALL_CHANNEL"
                ? { ticketTypeId: tid, group, left: free(locked.rows.find((x) => x.ticketTypeId === null && x.channel === group)) }
                : e.layer === "TYPE_CHANNEL"
                  ? { ticketTypeId: tid, group, left: free(locked.rows.find((x) => x.ticketTypeId === tid && x.channel === group)) }
                  : { ticketTypeId: tid, group: "*", left: free(locked.rows.find((x) => x.ticketTypeId === tid && x.channel === "*")) };
          throw new SaleFail(e.code, locked.types.get(tid)?.name ?? "", details);
        }
        throw e;
      }

      // K1.2 a1 ▸ เลขออเดอร์รันต่อ unit ต่อวันด้วย SellCounter (ชั้น 2c หลัง 1b′ ก่อน INSERT ออเดอร์ · ใบ §5.3 · R2-9) — รูป TO-YYMMDD-NNNN เดิม ◂
      const orderNo = await legacyOrderNoTx(q, ctx);

      const paid = input.markPaid ?? false;
      const order = await tx.ticketOrder.create({
        data: {
          tenantId: ctx.tenantId,
          unitId: ctx.unitId,
          eventId: input.eventId,
          orderNo,
          buyerName: input.buyerName.trim(),
          buyerPhone: input.buyerPhone?.trim() || null,
          status: paid ? "PAID" : "PENDING",
          totalSatang: total,
          channel: input.channel ?? "STAFF",
          note: input.note?.trim() || null,
          paidAt: paid ? new Date() : null,
          sessionId,
        },
      });

      // ออกตั๋วรายใบ + gen code (กันชนด้วย unique[unitId,code] → retry ในลูป)
      for (const a of admissionData) {
        await createAdmissionWithUniqueCode(tx, {
          tenantId: ctx.tenantId,
          unitId: ctx.unitId,
          eventId: input.eventId,
          orderId: order.id,
          ticketTypeId: a.ticketTypeId,
          priceSatang: a.priceSatang,
          sessionId,
        });
      }

      return { orderId: order.id, orderNo, publicToken: order.publicToken, admissionCount: admissionData.length, totalSatang: total };
    });

    // ผู้เรียกส่ง transaction ของตัวเองมา (client ≠ prisma) → ผูกผ่าน client เดียวกัน (แถวยังไม่ commit ให้ connection อื่นเห็น)
    await linkPartyAfterCommit(ctx.tenantId, result.orderId, input.buyerName, input.buyerPhone, client); // CRM v2 C1.1 (C11)
    return { ok: true, ...result };
  } catch (e) {
    if (e instanceof SaleFail) return { ok: false, reason: `ตั๋ว "${e.typeName}" เต็มแล้ว`, code: e.code, details: e.details };
    if (e instanceof Error) {
      if (e.message === "EVENT_NOT_FOUND") return { ok: false, reason: "ไม่พบอีเวนต์", code: "EVENT_NOT_FOUND" };
      if (e.message === "EVENT_CLOSED") return { ok: false, reason: "อีเวนต์นี้ปิดการขายแล้ว", code: "EVENT_CLOSED" };
      if (e.message === "TYPE_NOT_FOUND") return { ok: false, reason: "ไม่พบประเภทตั๋ว", code: "TYPE_NOT_FOUND" };
      if (e.message === "TYPE_INACTIVE") return { ok: false, reason: "ประเภทตั๋วนี้ปิดขายแล้ว", code: "TYPE_INACTIVE" };
      if (e.message === "SESSION_REQUIRED") return { ok: false, reason: "กรุณาเลือกรอบ", code: "SESSION_REQUIRED" }; // TRIPS K1.1 (มติ 2.2) ◂
    }
    throw e;
  }
}

/**
 * TRIPS K1.2 a2 (A2-M1) ▸ ตัวห่อของจอร้าน: ด่าน (ticketUnitGate) + สิทธิ์ ticket.order.create → แกนเดียวกับ createOrder ·
 *   สำเร็จ = รูปเดิม · ล้ม = {ok:false, reason, code, details?} (details {ticketTypeId, group, left} ของชั้นที่ล้ม) · 55P03 ⇒ BUSY ◂
 * K1.2 a2 รอบแก้ ▸ MINOR-1: zod strict (ผิดรูป ⇒ VALIDATION {fields} ไม่ throw · ไม่รับ channel — ตัวห่อขายหน้าร้าน = STAFF เสมอ) ·
 *   MINOR-3: markPaid ⇒ ต้องมี ticket.order.markPaid ด้วย (สิทธิ์รับเงินเดียวกับ markPaidAction) ·
 *   MINOR-2: เปิดธุรกรรมเองด้วย lock_timeout 5 วิ แล้วส่ง tx เข้าแกน (createOrder เดิมไม่เปลี่ยน) · ผลล้มของแกน ⇒ throw เพื่อย้อนทั้งธุรกรรม ◂
 */
const ORDER_AS_IN = z
  .object({
    unitId: z.string().trim().min(1).max(128),
    eventId: z.string().trim().min(1).max(128),
    sessionId: z.string().trim().min(1).max(128).optional(),
    buyerName: z.string().trim().min(1).max(120),
    buyerPhone: z.string().trim().max(40).optional(),
    lines: z.array(z.object({ ticketTypeId: z.string().trim().min(1).max(128), qty: z.number().int().min(1).max(100) }).strict()).min(1).max(50),
    markPaid: z.boolean().optional(),
    note: z.string().max(500).optional(),
  })
  .strict();
class OrderAsRollback extends Error {
  constructor(readonly result: CreateOrderAsResult) {
    super("ROLLBACK");
  }
}
const BUSY_RESULT: CreateOrderAsResult = { ok: false, reason: "ระบบกำลังทำรายการของรอบนี้อยู่ กรุณาลองใหม่อีกครั้ง", code: "BUSY" };
/** P2028 = ธุรกรรม Prisma หมดเวลา/รอเปิดนานเกิน (ไม่มีการเขียน · ย้อนแล้ว) */
const isTxTimeout = (e: unknown) => !!e && typeof e === "object" && (e as { code?: unknown }).code === "P2028";

export async function createOrderAs(ctx: TicketScreenCtx, input: unknown): Promise<CreateOrderAsResult> {
  const g = await ticketUnitGate(ctx, { unitId: input && typeof input === "object" ? (input as { unitId?: unknown }).unitId : undefined });
  if (isGateFail(g)) return { ok: false, reason: "ไม่พบหน่วยนี้", code: "NOT_FOUND" }; // ด่านไม่ผ่าน (ข้ามร้าน · ไม่ใช่ TICKET · ไม่มีสิทธิ์เข้าหน่วย)
  if (!g.can("ticket.order.create")) return { ok: false, reason: "ไม่มีสิทธิ์ขายตั๋ว", code: "FORBIDDEN", details: { action: "ticket.order.create" } };
  const p = ORDER_AS_IN.safeParse(input);
  if (!p.success) return { ok: false, reason: "ข้อมูลไม่ถูกต้อง", code: "VALIDATION", details: { fields: [...new Set(p.error.issues.map((i) => i.path.join(".") || "(root)"))].slice(0, 10) } };
  if (p.data.markPaid === true && !g.can("ticket.order.markPaid")) {
    return { ok: false, reason: "ไม่มีสิทธิ์บันทึกรับชำระ", code: "FORBIDDEN", details: { action: "ticket.order.markPaid" } };
  }
  const { unitId: _u, ...rest } = p.data;
  const core: CreateOrderInput = { ...rest, channel: "STAFF" };
  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL lock_timeout = '5s'`;
      const r = await createOrderCore({ tenantId: g.tenantId, unitId: g.unitId }, core, tx);
      if (r.ok) return r;
      // ตาราง §8.1.2: อีเวนต์ไม่ใช่ของร้าน+หน่วยนี้ ⇒ NOT_FOUND (ข้ามหน่วย = ข้อความเดียวกับ id ที่ไม่มีจริง · ข้อสอบ G-3) — createOrder เดิมยังคืน EVENT_NOT_FOUND
      throw new OrderAsRollback(r.code === "EVENT_NOT_FOUND" ? { ...r, code: "NOT_FOUND" } : r); // ย้อนการเขียนบางส่วน (เช่นบรรทัดก่อนหน้าที่ตัดที่แล้ว)
    }, E_TX_OPTS);
  } catch (e) {
    if (e instanceof OrderAsRollback) return e.result;
    if (isLockTimeoutError(e) || isTxTimeout(e)) return BUSY_RESULT;
    throw e;
  }
}

/**
 * TRIPS K1.2 a1 ▸ เลขออเดอร์เส้นเดิม: SellCounter series "TO:"+unitId · period = YYMMDD ไทย · ไม่สแกนออเดอร์ทุกการขาย (ผลตรวจ MINOR-2 ค)
 *   (1) UPDATE seq+1 RETURNING · (2) 0 แถว ⇒ INSERT seed = max(เลขของวันนั้นในหน่วย)+1 · ตัวที่แข่ง INSERT แรกรอดัชนี unique แล้วเข้า DO UPDATE ◂
 */
async function legacyOrderNoTx(tx: QuotaTx, ctx: Ctx): Promise<string> {
  const period = bkkDayCode();
  const series = `TO:${ctx.unitId}`;
  const prefix = `TO-${period}-`;
  let rows = await tx.$queryRaw<{ seq: number }[]>`
    UPDATE "SellCounter" SET "seq" = "seq" + 1, "updatedAt" = now()
     WHERE "tenantId" = ${ctx.tenantId} AND "series" = ${series} AND "period" = ${period} RETURNING "seq"`;
  if (!rows.length) {
    const id = `sc_${randomUUID().replace(/-/g, "")}`;
    rows = await tx.$queryRaw<{ seq: number }[]>`
      INSERT INTO "SellCounter" ("id", "tenantId", "series", "period", "seq", "updatedAt")
      SELECT ${id}, ${ctx.tenantId}, ${series}, ${period},
             (COALESCE(max(substr("orderNo", length(${prefix}) + 1)::bigint), 0) + 1)::int, now()
        FROM "TicketOrder"
       WHERE "tenantId" = ${ctx.tenantId} AND "unitId" = ${ctx.unitId} AND "orderNo" LIKE ${prefix} || '%' AND substr("orderNo", length(${prefix}) + 1) ~ '^[0-9]{1,9}$'
      ON CONFLICT ("tenantId", "series", "period") DO UPDATE SET "seq" = "SellCounter"."seq" + 1, "updatedAt" = now()
      RETURNING "seq"`;
  }
  let seq = rows[0]?.seq;
  if (typeof seq !== "number") throw new Error("[ticket] จองเลขออเดอร์ไม่สำเร็จ");
  // รอบแก้ MAJOR-2 (ทางเลือก ก): เลขที่ได้มีอยู่แล้ว (โค้ดเก่า max+1 ออกแทรกช่วง deploy · นำเข้า/แทรก SQL) ⇒ ตั้งตัวนับ = max ของวัน + 1 ในธุรกรรมเดียวกัน
  //   ทางปกติเพิ่มการค้นจุดเดียวบนดัชนี unique (unitId, orderNo) — ไม่สแกนออเดอร์ · ไม่ล้ม P2002 ซ้ำทั้งวัน
  const taken = await tx.$queryRaw<{ x: number }[]>`
    SELECT 1 AS "x" FROM "TicketOrder" WHERE "unitId" = ${ctx.unitId} AND "orderNo" = ${`${prefix}${String(seq).padStart(4, "0")}`} AND "tenantId" = ${ctx.tenantId} LIMIT 1`;
  if (taken.length) {
    const fixed = await tx.$queryRaw<{ seq: number }[]>`
      UPDATE "SellCounter" SET "seq" = (
          SELECT (COALESCE(max(substr("orderNo", length(${prefix}) + 1)::bigint), 0) + 1)::int FROM "TicketOrder"
           WHERE "tenantId" = ${ctx.tenantId} AND "unitId" = ${ctx.unitId} AND "orderNo" LIKE ${prefix} || '%'
             AND substr("orderNo", length(${prefix}) + 1) ~ '^[0-9]{1,9}$'),
        "updatedAt" = now()
       WHERE "tenantId" = ${ctx.tenantId} AND "series" = ${series} AND "period" = ${period} RETURNING "seq"`;
    seq = fixed[0]?.seq;
    if (typeof seq !== "number") throw new Error("[ticket] จองเลขออเดอร์ไม่สำเร็จ");
  }
  return `${prefix}${String(seq).padStart(4, "0")}`;
}

async function createAdmissionWithUniqueCode(
  tx: Client,
  data: { tenantId: string; unitId: string; eventId: string; orderId: string; ticketTypeId: string; priceSatang: number; sessionId?: string | null },
) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = genCode();
    const existing = await tx.ticketAdmission.findFirst({
      where: { unitId: data.unitId, code },
      select: { id: true },
    });
    if (existing) continue;
    return tx.ticketAdmission.create({ data: { ...data, code } });
  }
  throw new Error("CODE_GEN_FAILED");
}

// ยืนยันชำระเงิน (P1 = mark paid ด้วยมือ)
export async function markPaid(ctx: Ctx, orderId: string) {
  const db = tenantDb(ctx);
  const order = await db.ticketOrder.findFirst({
    where: { id: orderId, ...ctx },
    include: { event: true },
  });
  if (!order) throw new Error("ORDER_NOT_FOUND");
  if (order.status !== "PENDING") return; // idempotent — PAID/CANCELLED แล้วไม่ post ซ้ำ
  // CRM C2.9 ▸ (มติ C11 · ใบ C2.9) เหตุการณ์ "ออเดอร์บัตรชำระแล้ว" ต้องเกิดพร้อมการเปลี่ยนสถานะเสมอ:
  //   ห่อ **เฉพาะ** การ claim อะตอมมิก (PENDING → PAID) + `emitOutbox(tx, …)` ไว้ใน transaction เดียวกัน —
  //   `pos.createSale` (ซึ่งเปิด tx + ระบายคิวของตัวเอง) ยังอยู่ "นอก tx" เหมือนเดิมทุกประการ ⇒ ไม่มี nested tx
  //   🔴 ทำไมต้องอยู่ใน tx: เขียนสถานะแล้วโปรเซสถูกตัดก่อนยิง = เก็บเงินค่าบัตรแล้วแต่ไม่มีใครรู้ (ไทม์ไลน์ลูกค้าหาย
  //      และไม่มีแถวค้างในคิวให้ตามเก็บ) · payload = id ล้วน + ยอดสตางค์ (X8: ไม่มีชื่อ/เบอร์ผู้ซื้อ)
  //   claim แบบมีเงื่อนไขทำให้การกดซ้ำ/ยิงพร้อมกันเหลือผู้ชนะรายเดียว (คนที่แพ้ = ไม่ post บัญชีซ้ำ ไม่ยิง event ซ้ำ)
  const paidNow = await prisma.$transaction(async (tx) => {
    const claim = await tx.ticketOrder.updateMany({
      where: { id: orderId, tenantId: ctx.tenantId, unitId: ctx.unitId, status: "PENDING" },
      data: { status: "PAID", paidAt: new Date() },
    });
    if (claim.count === 0) return false;
    await emitOutbox(tx, {
      tenantId: ctx.tenantId,
      unitId: ctx.unitId,
      type: "ticket.order.paid",
      idempotencyKey: `ticket.order.paid#${orderId}`,
      payload: { orderId, unitId: ctx.unitId, partyId: order.partyId, eventId: order.eventId, totalSatang: order.totalSatang },
    });
    return true;
  });
  if (!paidNow) return; // แพ้แข่ง (อีกคนเพิ่งยืนยันไปแล้ว) — งานเส้นเงินเป็นของผู้ชนะ
  // ◂ CRM C2.9

  // ต่อสายเข้าบัญชี: ถ้า unit ผูกระบบ POS ไว้ → บันทึกการขาย (POS จะ post บัญชีตาม contract)
  // ถ้าไม่ผูก POS = ข้าม (ตั๋วขายได้แม้ standalone) · createSale idempotent + มี drainAll ในตัว (M1)
  // resolve ระบบที่ผูก unit ผ่าน helper กลาง (เหมือน restaurant/booking) — fitness อนุมัติ ticket→system
  const posSystemId = await systemForUnit(ctx.tenantId, ctx.unitId, "POS");
  const pointSystemId = await systemForUnit(ctx.tenantId, ctx.unitId, "POINT");
  if (posSystemId && order.totalSatang > 0) {
    const saleKey = `ticket-sale-${orderId}`;
    let sale: Awaited<ReturnType<typeof pos.createSale>>;
    try {
      sale = await pos.createSale({
        tenantId: ctx.tenantId,
        unitId: ctx.unitId,
        systemId: posSystemId,
        pointSystemId: pointSystemId ?? undefined,
        memberId: order.customerId ?? undefined,
        sourceModule: "TICKET",
        sourceId: orderId,
        idempotencyKey: saleKey,
        lines: [{ name: `ตั๋ว ${order.event.name}`, qty: 1, unitPriceSatang: order.totalSatang }],
        payMethods: [{ type: "CASH", amountSatang: order.totalSatang }],
      });
    } catch (e) {
      // POS P5.1 ▸ MA5 (F5): createSale ล้ม (เช่น SHIFT_REQUIRED) และไม่มีบิลของคีย์นี้จริง ⇒ คืน claim PAID → PENDING (แบบคลินิก) ให้ลองซ้ำได้ ·
      //   event ของ claim ที่ยิงไปแล้วคงอยู่ (คีย์เดิม · ลองซ้ำไม่ยิงซ้ำ) ◂
      if ((await pos.saleStatusByKey(ctx.tenantId, saleKey)) === null) {
        await prisma.ticketOrder.updateMany({ where: { id: orderId, tenantId: ctx.tenantId, unitId: ctx.unitId, status: "PAID" }, data: { status: "PENDING", paidAt: null } });
      }
      throw e;
    }
    // POS P5.1 ▸ MA7 (F7): ยกเลิก/คืนเงินแทรกระหว่าง claim กับ createSale (cancelOrder ยังไม่เห็นบิล) ⇒ อ่านสถานะออเดอร์ซ้ำ ไม่ใช่ PAID แล้ว = void บิลนี้ ◂
    const after = await prisma.ticketOrder.findFirst({ where: { id: orderId, tenantId: ctx.tenantId, unitId: ctx.unitId }, select: { status: true } });
    if (after?.status !== "PAID" && sale.status !== "VOIDED") {
      try {
        await pos.voidSale(ctx.tenantId, ctx.unitId, sale.saleId);
      } catch (e) {
        if ((await pos.saleStatusByKey(ctx.tenantId, saleKey)) !== "VOIDED") throw e; // cancelOrder void ไปพร้อมกันแล้ว = จบ
      }
    }
  }
}

// ยกเลิกออเดอร์ → คืนโควตา + void ตั๋วทุกใบ + กลับเส้นเงินถ้าเคยจ่ายแล้ว
// mirror ของ shop.refundOrder / restaurant.voidCheckout: claim อะตอมมิก + คืนโควตา/void ตั๋ว "ใน tx",
//   แล้วค่อยกลับเส้นเงิน (pos.voidSale เปิด tx ของตัวเอง) "นอก tx" → ไม่ nested tx
// idempotent: cancel ซ้ำ → claim.count=0 → ไม่ทำซ้ำ ไม่กลับบัญชีเบิ้ล
export async function cancelOrder(ctx: Ctx, orderId: string, client: Client = prisma) {
  const ownsTx = "$transaction" in client && typeof (client as PrismaClient).$transaction === "function";

  // 1) คืนโควตา + void ตั๋ว + set CANCELLED (อะตอมมิกใน tx) → จับว่า "เคย PAID" ไว้กลับเส้นเงินต่อ
  // TRIPS K1.1 ▸ ตัวนับใหม่ (ticket/quota.ts cancelOrderInTx · มติ 2.8): อ่านไม่ล็อก → 1a → 1b → 1b′ → อ่านสถานะซ้ำ →
  //   2a hold ACTIVE ⇒ RELEASED + คืน held · ไม่งั้นคืน sold ตามตั๋วไม่ VOID ต่อประเภท → 2b claim (CAS) → void ตั๋ว · สำเนา −n ◂
  const outcome = await withTx(client, async (tx): Promise<{ cancelled: boolean; wasPaid: boolean }> => {
    const r = await cancelOrderInTx(tx as unknown as QuotaTx, ctx, orderId, { now: new Date(), onlyPending: false, reason: "CANCELLED" });
    return { cancelled: r.cancelled, wasPaid: r.wasPaid };
  });

  if (!outcome.cancelled) return; // ยกเลิกไปแล้ว/แพ้แข่ง → จบ (idempotent)

  // 2) กลับเส้นเงิน — เฉพาะ order ที่เคย PAID (markPaid สร้าง posSale key `ticket-sale-<orderId>`)
  //    void นอก tx: pos.voidSale เปิด tx ของตัวเอง (top-level prisma) → ไม่ nested · idempotent (เช็ค status PAID เอง)
  //    PENDING → ไม่มี posSale ให้ void (คงพฤติกรรมเดิม)
  if (outcome.wasPaid) {
    // conservative: voidSale ใช้ prisma top-level เท่านั้น → ถ้าถูกเรียกใน tx ผู้อื่น (ownsTx=false)
    //   ข้อมูล order ยังไม่ commit → void จะเห็นไม่ครบ/พลาด → โยนให้เห็นชัด (ปัจจุบันไม่มี caller แบบนี้)
    if (!ownsTx) {
      throw new Error("CANCEL_PAID_IN_FOREIGN_TX_UNSUPPORTED: cancelOrder ของ order ที่ PAID ต้องเรียกด้วย prisma top-level");
    }
    const sale = await prisma.posSale.findUnique({
      where: { tenantId_idempotencyKey: { tenantId: ctx.tenantId, idempotencyKey: `ticket-sale-${orderId}` } },
    });
    if (sale && sale.status === "PAID") {
      await pos.voidSale(ctx.tenantId, ctx.unitId, sale.id);
    }
  }
}

// ─────────────────────────── Check-in ───────────────────────────

export type CheckInResult =
  | { ok: true; admission: { code: string; typeName: string; buyerName: string; eventName: string } }
  | { ok: false; reason: string; code: "NOT_FOUND" | "ALREADY" | "VOID" | "UNPAID" | "WRONG_EVENT" };

// เช็คอินด้วย code (VALID → CHECKED_IN, กันซ้ำแบบ atomic)
export async function checkIn(
  ctx: Ctx,
  code: string,
  opts: { eventId?: string; userId?: string } = {},
  client: Client = prisma,
): Promise<CheckInResult> {
  const clean = code.trim().toUpperCase();
  if (!clean) return { ok: false, reason: "กรุณากรอกรหัสตั๋ว", code: "NOT_FOUND" };

  return withTx(client, async (tx) => {
    const adm = await tx.ticketAdmission.findFirst({
      where: { unitId: ctx.unitId, tenantId: ctx.tenantId, code: clean },
      include: { ticketType: true, event: true, order: true },
    });
    if (!adm) return { ok: false, reason: "ไม่พบตั๋วรหัสนี้", code: "NOT_FOUND" as const };
    if (opts.eventId && adm.eventId !== opts.eventId) {
      return { ok: false, reason: `ตั๋วนี้เป็นของงาน "${adm.event.name}"`, code: "WRONG_EVENT" as const };
    }
    if (adm.status === "VOID") return { ok: false, reason: "ตั๋วนี้ถูกยกเลิกแล้ว", code: "VOID" as const };
    if (adm.status === "CHECKED_IN") {
      const t = adm.checkedInAt
        ? adm.checkedInAt.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" })
        : "";
      return { ok: false, reason: `ตั๋วนี้เช็คอินไปแล้ว ${t}`.trim(), code: "ALREADY" as const };
    }
    if (adm.order.status !== "PAID") {
      return { ok: false, reason: "ออเดอร์นี้ยังไม่ชำระเงิน", code: "UNPAID" as const };
    }

    // กันซ้ำ atomic: อัปเดตเฉพาะเมื่อยัง VALID
    const upd = await tx.ticketAdmission.updateMany({
      where: { id: adm.id, tenantId: ctx.tenantId, unitId: ctx.unitId, status: "VALID" },
      data: { status: "CHECKED_IN", checkedInAt: new Date(), checkedInBy: opts.userId ?? null },
    });
    if (upd.count === 0) return { ok: false, reason: "ตั๋วนี้เพิ่งถูกเช็คอินไปแล้ว", code: "ALREADY" as const };

    return {
      ok: true,
      admission: {
        code: adm.code,
        typeName: adm.ticketType.name,
        buyerName: adm.order.buyerName,
        eventName: adm.event.name,
      },
    };
  });
}

// รายการตั๋วของอีเวนต์ (สำหรับหน้าเช็คอิน/รายงาน)
export async function listAdmissions(
  tenantId: string,
  unitId: string,
  eventId: string,
  opts: { status?: "VALID" | "CHECKED_IN" | "VOID" } = {},
) {
  const db = tenantDb({ tenantId, unitId });
  return db.ticketAdmission.findMany({
    where: { tenantId, unitId, eventId, ...(opts.status ? { status: opts.status } : {}) },
    orderBy: { createdAt: "desc" },
    include: { ticketType: true, order: { select: { buyerName: true, orderNo: true } } },
    take: 500,
  });
}

// รายการออเดอร์ของอีเวนต์
export async function listOrders(tenantId: string, unitId: string, eventId: string) {
  const db = tenantDb({ tenantId, unitId });
  return db.ticketOrder.findMany({
    where: { tenantId, unitId, eventId },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { admissions: true } } },
    take: 200,
  });
}

// resolve unit จาก slug (public/no-auth) — storefront ขายตั๋วสาธารณะ
// unit ต้อง ACTIVE + type=TICKET (กันสวมร้าน/ประเภทผิด) · tenant ต้อง ACTIVE
export async function resolveUnit(tenantSlug: string, unitSlug: string) {
  // คิวรีเดียว (เดิมยิง tenant แล้ว unit เรียงกัน = 2 round-trip ไปสิงคโปร์)
  return resolvePublicUnit(tenantSlug, unitSlug, "TICKET");
}

// ───────────────────────── Public storefront (ซื้อตั๋วออนไลน์ · no-auth) ─────────────────────────

export type PublicTicketType = {
  id: string;
  name: string;
  description: string | null;
  priceSatang: number;
  remaining: number; // ที่ขายได้เหลือ (quota - sold, ไม่ติดลบ)
};
export type PublicTicketEvent = {
  id: string;
  name: string;
  description: string | null;
  venue: string | null;
  startAt: Date;
  endAt: Date | null;
  types: PublicTicketType[];
};

// รายการงานที่ "เปิดขาย" (PUBLISHED) + ประเภทตั๋ว active + ราคา + คงเหลือ (สำหรับหน้าลูกค้า)
/**
 * TRIPS K1.2 a2 (A2-M3 · MINOR-10) ▸ อีเวนต์ที่หน้าสาธารณะเดิมแสดงได้: PUBLISHED · ไม่เก็บถาวร · ไม่ใช่ OPEN_DATED · รอบไม่ยกเลิก ≤ 1
 *   (หน้าซื้อเดิมรองรับรอบเดียว · หลายรอบ/ไม่ระบุวัน = K1.3) — คิวรีรหัสด้วย SQL ก่อน (ไม่มีความสัมพันธ์ Prisma ไปรอบ) แล้วค่อย take ◂
 */
async function publicEventIds(tenantId: string, unitId: string, eventId?: string): Promise<string[]> {
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT e."id" FROM "TicketEvent" e
     WHERE e."tenantId" = ${tenantId} AND e."unitId" = ${unitId} AND e."status"::text = 'PUBLISHED' AND e."archivedAt" IS NULL AND e."saleMode" <> 'OPEN_DATED'
       AND (${eventId ?? null}::text IS NULL OR e."id" = ${eventId ?? null}::text)
       -- รอบไม่ยกเลิก = 1 หรือยังไม่มีรอบเลย (ข้อมูลเก่า) · รอบเดียวถูกยกเลิก ⇒ ไม่แสดง (K1.2 a2 รอบแก้ MINOR-7)
       AND ((SELECT count(*) FROM "TicketSession" s WHERE s."eventId" = e."id" AND s."tenantId" = e."tenantId" AND s."status" <> 'CANCELLED') = 1
            OR NOT EXISTS (SELECT 1 FROM "TicketSession" s WHERE s."eventId" = e."id" AND s."tenantId" = e."tenantId"))`;
  return rows.map((r) => r.id);
}

export async function listPublicEvents(tenantId: string, unitId: string): Promise<PublicTicketEvent[]> {
  const db = tenantDb({ tenantId, unitId });
  const ids = await publicEventIds(tenantId, unitId);
  const events = await db.ticketEvent.findMany({
    where: { tenantId, unitId, status: "PUBLISHED", archivedAt: null, id: { in: ids } },
    orderBy: [{ startAt: "asc" }],
    include: {
      ticketTypes: { where: { active: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
    },
    take: 100,
  });
  // TRIPS K1.1 ▸ คงเหลือจากแถว (type,"*") ทุกรอบ (OC-5): max(0, Σquota − Σsold − Σheld) ◂
  const totals = await starTotalsTx(prisma as unknown as QuotaTx, { tenantId, unitId }, events.flatMap((e) => e.ticketTypes));
  return events.map((e) => ({
    id: e.id,
    name: e.name,
    description: e.description,
    venue: e.venue,
    startAt: e.startAt,
    endAt: e.endAt,
    types: e.ticketTypes.map((t) => {
      const c = totals.get(t.id) ?? { quota: t.quota, sold: t.sold, held: 0 };
      return {
        id: t.id,
        name: t.name,
        description: t.description,
        priceSatang: t.priceSatang,
        remaining: Math.max(0, c.quota - c.sold - c.held),
      };
    }),
  }));
}

// งานเดียว — เฉพาะที่ยังเปิดขาย (PUBLISHED) · ใช้ตรวจก่อนรับออเดอร์ public (กันขาย DRAFT/ENDED/CANCELLED)
export async function getPublicEvent(tenantId: string, unitId: string, eventId: string) {
  const db = tenantDb({ tenantId, unitId });
  if (!(await publicEventIds(tenantId, unitId, eventId)).length) return null; // K1.2 a2 ▸ หลายรอบ/ไม่ระบุวัน ⇒ ซ่อน ◂
  return db.ticketEvent.findFirst({
    where: { id: eventId, tenantId, unitId, status: "PUBLISHED", archivedAt: null },
  });
}

// สถานะออเดอร์ + ตั๋วรายใบ (public จาก publicToken) — กัน cross-tenant: token ต้องเป็นของ unit นี้ (กัน leak PII/ตั๋วร้านอื่น)
export async function getPublicOrder(unitId: string, publicToken: string) {
  const token = (publicToken ?? "").trim();
  if (!token) return null;
  const order = await prisma.ticketOrder.findUnique({
    where: { publicToken: token },
    include: {
      event: { select: { name: true, venue: true, startAt: true, endAt: true } },
      admissions: {
        orderBy: { createdAt: "asc" },
        include: { ticketType: { select: { name: true } } },
      },
    },
  });
  if (!order || order.unitId !== unitId) return null;
  return order;
}

// PromptPay payload สำหรับจ่ายค่าตั๋วออเดอร์นี้ (ยอด = totalSatang) — ร้านยังไม่ตั้งเลข/ยอด 0 → null
export async function promptpayForOrder(
  tenantId: string,
  unitId: string,
  orderId: string,
): Promise<{ payload: string; displayName: string } | null> {
  const db = tenantDb({ tenantId, unitId });
  const order = await db.ticketOrder.findFirst({ where: { id: orderId } });
  if (!order || order.totalSatang <= 0) return null;
  const profile = await db.paymentProfile.findFirst({ where: {} });
  if (!profile?.promptpayId) return null;
  const payload = promptpayPayload({ id: profile.promptpayId, amountSatang: order.totalSatang });
  return { payload, displayName: profile.displayName ?? "" };
}

export type OrderStatusFilter = TicketOrderStatus;

// ───────── CRM v2 ใบ C1.1 (C11) — ผูก Party กลางให้ TicketOrder ─────────
// 🔴 เรียก "หลัง commit" เท่านั้น: รายการที่ล้ม (เต็ม/ชน/ไม่พบ) ต้องไม่ทิ้ง Party ของคนที่ไม่ได้เป็นลูกค้า (PDPA · เก็บเท่าที่จำเป็น)
//    และไม่ถือ connection ที่สองขณะ transaction ธุรกิจถือ lock อยู่
// 🔴 กุญแจต้องเชื่อถือได้: เบอร์ normalize ≥ 9 หลัก — ไม่งั้นไม่ผูก (party.findOrCreate สร้างใหม่ทุกครั้งเมื่อเบอร์ < 8 หลัก ⇒ Party ขยะ)
// 🔴 ไม่มีวัน throw เข้าหาผู้เรียก · ล้ม = ปล่อย partyId ว่างให้ backfill party-links เก็บตก
// AUDIT-CLASS X8: log แค่ชื่อตาราง + tenant ไม่มีเบอร์/อีเมล/ชื่อ
async function linkPartyAfterCommit(tenantId: string, id: string, name: string | null | undefined, phone: string | null | undefined, db: Client = prisma): Promise<void> {
  try {
    const phoneOk = normalizePartyPhone(phone).length >= 9;
    if (!phoneOk) return;
    const partyId = await safeFindOrCreate(tenantId, { name: name?.trim() || "ลูกค้าไม่ระบุชื่อ", phone: phoneOk ? phone : null });
    if (partyId) await db.ticketOrder.updateMany({ where: { id, tenantId, partyId: null }, data: { partyId } });
    else console.warn(`[party-link] TicketOrder tenant=${tenantId}: ไม่ได้ partyId — ปล่อยว่าง`);
  } catch {
    console.warn(`[party-link] TicketOrder tenant=${tenantId}: ผูก Party ไม่สำเร็จ — ปล่อยว่าง`);
  }
}
