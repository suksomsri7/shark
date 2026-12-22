import { prisma, tenantDb } from "@/lib/core/db";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { randomCode } from "@/lib/core/hash";
import type {
  Prisma,
  PrismaClient,
  TicketEventStatus,
  TicketOrderStatus,
} from "@prisma/client";
import { logOps } from "@/lib/core/ops"; // K1.2 a3-0 รอบแก้ ▸ บันทึกท้ายคำขอล้มไม่ทับผลเงิน ◂
import { emitOutbox } from "@/lib/core/outbox"; // CRM C2.9 ▸ เหตุการณ์ "ออเดอร์บัตรชำระแล้ว" ใน tx เดียวกับสถานะ ◂
import * as pos from "@/lib/modules/pos/service";
import { normalizePartyPhone, safeFindOrCreate } from "@/lib/modules/party";
import { systemForUnit } from "@/lib/modules/system/service";
import { promptpayPayload } from "@/lib/payment/promptpay";
import { resolvePublicUnit } from "@/lib/core/storefront";
import { isGateFail, ticketUnitGate, type TicketScreenCtx } from "./gate"; // TRIPS K1.2 a2 ◂
import { resolveSettings } from "@/lib/core/settings"; // K1.2 a3-0 ▸ K2 ของตัวห่อขาย (อ่านก่อนเปิดธุรกรรม) ◂
// TRIPS K1.1 ▸ ตัวนับรอบ/โควตาเป็นตัวตัดสิน (ticket/quota.ts · ลำดับล็อก 1a → 1b → 1b′ → 2a → 2b) ◂
import {
  CapacityAbort,
  OPEN_DATED_KEY,
  SALE_MODE_OPEN_DATED,
  applySaleTx,
  effectiveCutoffOf,
  openDatedEnabledOf,
  openDatedOf,
  cancelOrderInTx,
  ensureDefaultSessionTx,
  ensureStarRowsTx,
  eventClosed,
  eventStatusTx,
  isLockTimeoutError,
  lockStarRowsTx,
  legacyChannelOf,
  lockEventTx,
  lockEventModeTx,
  lockForSaleTx,
  lockSessionsTx,
  lockTypesForUpdateTx,
  lockTypesTx,
  lockQuotaRowsTx,
  applyHoldLinesTx,
  holdLinesOf,
  groupOfHoldChannel,
  quotaChannelOf,
  sessionsOfEventTx,
  starTotalsTx,
  type Tx as QuotaTx,
} from "./quota";
import { validityOf } from "./validity"; // K1.2 a3-1 ▸ สูตรวันที่เดียว ◂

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
    // K1.2 a3-2 (D15 · Q11) ▸ เช็กอินแล้ว = ตั๋วไม่ VOID ที่ CHECKED_IN หรือเข้าแล้ว ≥ 1 ครั้ง (เท่าเดิมทุกกรณี maxEntries 1) ◂
    db.ticketAdmission.count({ where: { tenantId, unitId, eventId, status: { not: "VOID" }, OR: [{ status: "CHECKED_IN" }, { entries: { gte: 1 } }] } }),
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
  // K1.2 a3-0 (MINOR-1) ▸ แกน createEventInTx ใช้ร่วมกับ createEventAs ◂
  return prisma.$transaction(async (tx) => createEventInTx(tx as unknown as QuotaTx, ctx, input));
}

/** K1.2 a3-0 ▸ แกนสร้างอีเวนต์ + รอบเริ่มต้น (ในธุรกรรมของผู้เรียก) ◂ */
async function createEventInTx(
  tx: QuotaTx,
  ctx: Ctx,
  input: { name: string; nameEn?: string | null; venue?: string | null; startAt: Date; endAt?: Date | null; description?: string | null; saleMode?: "SESSION" | "OPEN_DATED" },
) {
  const event = await tx.ticketEvent.create({
    data: {
      ...ctx,
      ...(input.saleMode === SALE_MODE_OPEN_DATED ? { saleMode: SALE_MODE_OPEN_DATED } : {}), // K1.2 a3-1 ▸ ไม่ส่ง = SESSION (ค่าเริ่มของคอลัมน์) ◂
      name: input.name,
      ...(input.nameEn ? { nameEn: input.nameEn } : {}),
      venue: input.venue || null,
      startAt: input.startAt,
      endAt: input.endAt ?? null,
      description: input.description || null,
    },
  });
  await ensureDefaultSessionTx(tx, ctx, event.id);
  return event;
}

/** TRIPS K1.1 ▸ สถานะรอบตามสถานะอีเวนต์ (เหมือน backfill) ◂ */
function sessionStatusOf(status: TicketEventStatus): string {
  return status === "ENDED" ? "CLOSED" : status === "CANCELLED" ? "CANCELLED" : "OPEN";
}

/** TRIPS K1.2 a1 ▸ ธุรกรรมที่ถือชั้น E: lock_timeout 5 วิ (ผลตรวจ MINOR-11) · 55P03 ⇒ Error("BUSY") (b1 แปลงเป็นข้อความ) ◂ */
const E_TX_OPTS = { maxWait: 20_000, timeout: 60_000 } as const;
async function withEventLock<T>(ctx: Ctx, eventId: string, fn: (tx: QuotaTx, ev: { saleMode: string }) => Promise<T>): Promise<T> {
  try {
    return await prisma.$transaction(async (raw) => {
      const tx = raw as unknown as QuotaTx;
      await tx.$executeRaw`SET LOCAL lock_timeout = '5s'`;
      const ev = await lockEventModeTx(tx, ctx, eventId); // ชั้น E (FOR NO KEY UPDATE) ก่อน 1a เสมอ · K1.2 a3 r1: saleMode ในคำสั่งเดิม
      if (!ev) throw new Error("EVENT_NOT_FOUND");
      return fn(tx, ev);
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
  try {
    await withEventLock(ctx, eventId, async (tx, ev) => updateEventTimeInTx(tx, ctx, eventId, data, actorUserId, ev.saleMode));
  } catch (e) {
    if (e instanceof AsStop) throw new Error(e.result.reason); // K1.2 a3 r1 ▸ กติกาช่วง OPEN_DATED (เส้น SESSION ไม่เกิด) ◂
    throw e;
  }
}

/** K1.2 a3-0 ▸ แกนแก้อีเวนต์ที่เปลี่ยนเวลา (ผู้เรียกถือ E): 1a ทุกรอบ → รอบที่ซิงก์มียอด ⇒ SESSION_HAS_ORDERS → UPDATE → ซิงก์รอบ ◂ */
async function updateEventTimeInTx(
  tx: QuotaTx,
  ctx: Ctx,
  eventId: string,
  data: { name?: string; nameEn?: string | null; venue?: string | null; startAt?: Date; endAt?: Date | null; description?: string | null },
  actorUserId?: string,
  saleMode?: string, // K1.2 a3 r1 (MINOR-1) ▸ จากชั้น E (คำสั่งเดิม) ◂
) {
  const ss = await sessionsOfEventTx(tx, ctx, eventId);
  const locked = await lockSessionsTx(tx, ctx, ss.map((x) => x.id));
  // K1.2 a2 (มติรอบ 5 · ปิด M-4): รอบที่จะซิงก์มีคนซื้อ/ถือแล้ว ⇒ ห้ามเลื่อนเวลา (ตรวจหลังได้ E + 1a)
  const target = syncTargetOf(locked);
  if (target && target.sold + target.held + target.reserved > 0) throw new Error("SESSION_HAS_ORDERS");
  if (saleMode === SALE_MODE_OPEN_DATED) {
    // K1.2 a3 r1 (MINOR-1) ▸ อีเวนต์ OPEN_DATED: ช่วงที่ซิงก์ต้องผ่านกติกาเดียวกับ updateSession (A3-M3) — endsAt บังคับ · ปลายหลังต้น · อดีต = endsAt ≤ now · startsAt < cutoffAt ≤ endsAt ◂
    if (data.endAt === null) asStop("VALIDATION", "END_REQUIRED", { fields: ["endAt"] });
    if (target) {
      const nextStart = data.startAt ?? target.startsAt;
      const nextEnd = data.endAt !== undefined ? data.endAt : target.endsAt;
      if (!nextEnd) return asStop("VALIDATION", "END_REQUIRED", { fields: ["endAt"] });
      if (nextEnd.getTime() <= nextStart.getTime()) asStop("VALIDATION", "END_BEFORE_START");
      if (nextEnd.getTime() <= Date.now()) asStop("VALIDATION", "PAST_SLOT", { startsAt: nextStart.toISOString(), endsAt: nextEnd.toISOString() });
      const cut = target.cutoffAt;
      if (cut && !(cut.getTime() > nextStart.getTime() && cut.getTime() <= nextEnd.getTime())) asStop("VALIDATION", "CUTOFF_OUTSIDE_WINDOW");
    }
  }
  const u = await tx.ticketEvent.updateMany({ where: { id: eventId, tenantId: ctx.tenantId, unitId: ctx.unitId }, data });
  if (u.count === 0) throw new Error("EVENT_NOT_FOUND");
  await syncSingleSessionTx(tx, ctx, eventId, { startAt: data.startAt, endAt: data.endAt }, actorUserId);
}

export async function setEventStatus(ctx: Ctx, eventId: string, status: TicketEventStatus, actorUserId?: string /* K1.2 a2 ▸ audit ◂ */) {
  // TRIPS K1.1 ▸ สถานะรอบเริ่มต้นตามอีเวนต์ (อีเวนต์รอบเดียว · ล็อก 1a) ◂
  // K1.2 a1 ▸ E (FOR NO KEY UPDATE) → อ่านรายการรอบหลังได้ E (ทุกสถานะ) → 1a ทุกรอบเรียง id → UPDATE อีเวนต์ → ซิงก์ (B-1 · §5.1) ◂
  await withEventLock(ctx, eventId, async (tx) => setEventStatusInTx(tx, ctx, eventId, status, actorUserId));
}

/** K1.2 a3-0 ▸ แกนเปลี่ยนสถานะอีเวนต์ (ผู้เรียกถือ E): รอบทั้งหมด 1a → UPDATE อีเวนต์ → ซิงก์รอบ · คืนสถานะเดิม ◂ */
async function setEventStatusInTx(tx: QuotaTx, ctx: Ctx, eventId: string, status: TicketEventStatus, actorUserId?: string): Promise<string> {
  const ss = await sessionsOfEventTx(tx, ctx, eventId);
  await lockSessionsTx(tx, ctx, ss.map((x) => x.id));
  const [cur] = await tx.$queryRaw<{ status: string }[]>`SELECT "status"::text AS "status" FROM "TicketEvent" WHERE "id" = ${eventId} AND "tenantId" = ${ctx.tenantId} AND "unitId" = ${ctx.unitId}`;
  const u = await tx.ticketEvent.updateMany({
    where: { id: eventId, tenantId: ctx.tenantId, unitId: ctx.unitId },
    data: { status, publishedAt: status === "PUBLISHED" ? new Date() : undefined },
  });
  if (u.count === 0) throw new Error("EVENT_NOT_FOUND");
  await syncSingleSessionTx(tx, ctx, eventId, { status }, actorUserId);
  return cur?.status ?? "";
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
  // K1.2 a1 ▸ E → ensureDefaultSession → รอบ → 1a → INSERT ประเภท → แถว (type,"*") ยอด 0 ◂
  return withEventLock(ctx, eventId, async (tx) => addTicketTypeInTx(tx, ctx, eventId, input));
}

/** K1.2 a3-0 (MINOR-1) ▸ แกนเพิ่มประเภท (ผู้เรียกถือ E แล้ว): ensureDefaultSession → 1a ทุกรอบ → INSERT ประเภท → แถว (type,"*") ยอด I-1 ◂ */
async function addTicketTypeInTx(
  tx: QuotaTx,
  ctx: Ctx,
  eventId: string,
  input: { name: string; nameEn?: string | null; priceSatang: number; quota: number; description?: string | null; sortOrder?: number; validDays?: number | null; maxEntries?: number },
) {
  await ensureDefaultSessionTx(tx, ctx, eventId);
  const sessions = await sessionsOfEventTx(tx, ctx, eventId);
  await lockSessionsTx(tx, ctx, sessions.map((x) => x.id));
  const type = await tx.ticketType.create({
    data: {
      ...ctx,
      eventId,
      name: input.name,
      ...(input.nameEn ? { nameEn: input.nameEn } : {}),
      priceSatang: input.priceSatang,
      quota: input.quota,
      description: input.description || null,
      sortOrder: input.sortOrder ?? 0,
      ...(input.validDays !== undefined ? { validDays: input.validDays } : {}), // K1.2 a3-1 ◂
      ...(input.maxEntries !== undefined ? { maxEntries: input.maxEntries } : {}),
    },
  });
  for (const x of [...sessions].sort((a, b) => a.id.localeCompare(b.id))) await ensureStarRowsTx(tx, ctx, x.id, [type.id]);
  return type;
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
    await lockTypesForUpdateTx(tx, ctx, [typeId]); // K1.2 a4 ▸ คง FOR UPDATE (เส้นขาย 1b′ เป็น FOR SHARE) ◂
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
    validDays: z.number().int().min(1).max(3650).nullable().optional(), // K1.2 a3-1 ▸ OPEN_DATED เท่านั้น (SESSION ค่าไม่ใช่ค่าเริ่ม ⇒ MODE_SESSION) ◂
    maxEntries: z.number().int().min(1).max(30).optional(),
  })
  .strict();
/** K1.2 a3-1 ▸ ส่ง validDays/maxEntries ที่ไม่ใช่ค่าเริ่ม (null · 1) = ต้องเป็นอีเวนต์ OPEN_DATED (OC-8: ค่าเริ่มบน SESSION = ไม่เปลี่ยนความหมาย ยอม) ◂ */
const needsOpenDated = (x: { validDays?: number | null; maxEntries?: number }) => (x.validDays !== undefined && x.validDays !== null) || (x.maxEntries !== undefined && x.maxEntries !== 1);
/** saleMode ใต้ E (อ่านเฉพาะเมื่อส่งฟิลด์ตั๋วไม่ระบุวัน · เส้นอื่นไม่เพิ่มคำสั่ง) */
async function saleModeTx(tx: QuotaTx, ctx: Ctx, eventId: string): Promise<string | null> {
  const [r] = await tx.$queryRaw<{ saleMode: string }[]>`SELECT "saleMode" FROM "TicketEvent" WHERE "id" = ${eventId} AND "tenantId" = ${ctx.tenantId} AND "unitId" = ${ctx.unitId}`;
  return r?.saleMode ?? null;
}
/**
 * TRIPS K1.2 a2 (A2-M2) ▸ แก้ชื่อ/ราคา/คำอธิบาย/ลำดับ/เปิดปิดประเภทจากจอร้าน — ด่าน + ticket.type.create · **ไม่รับ quota**
 *   (ส่งมา ⇒ VALIDATION USE_SET_TYPE_DEFAULT_QUOTA · จอใช้ setTypeDefaultQuota) · E → UPDATE ประเภท (แถวเดียว) → audit ticket.type.update ◂
 */
export async function updateTicketTypeAs(ctx: TicketScreenCtx, input: unknown): Promise<{ ok: true } | AsFail> {
  const unitId = input && typeof input === "object" ? (input as { unitId?: unknown }).unitId : undefined;
  const g = await ticketUnitGate(ctx, { unitId });
  if (isGateFail(g)) return { ok: false, code: "NOT_FOUND", reason: "NOT_FOUND" };
  // K1.2 a3-0 (MINOR-2): สิทธิ์ตามช่อง — active:false ⇒ ticket.type.delete (สิทธิ์เดิมของ removeTypeAction) · active:true / ช่องข้อมูลอื่น ⇒ ticket.type.create
  const raw = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const dataKeys = Object.keys(raw).filter((k) => k !== "unitId" && k !== "ticketTypeId" && k !== "active");
  const need: string[] = [];
  if (dataKeys.length || raw.active === true || (!dataKeys.length && raw.active !== false)) need.push("ticket.type.create");
  if (raw.active === false) need.push("ticket.type.delete");
  for (const a of need) if (!g.can(a)) return { ok: false, code: "FORBIDDEN", reason: "FORBIDDEN", details: { action: a } };
  if (input && typeof input === "object" && "quota" in input) return { ok: false, code: "VALIDATION", reason: "USE_SET_TYPE_DEFAULT_QUOTA" };
  const p = TYPE_PATCH.safeParse(input);
  if (!p.success) return { ok: false, code: "VALIDATION", reason: "INVALID", details: { fields: [...new Set(p.error.issues.map((i) => i.path.join(".") || "(root)"))].slice(0, 10) } };
  const c: Ctx = { tenantId: g.tenantId, unitId: g.unitId };
  const { unitId: _u, ticketTypeId, ...patch } = p.data;
  const head = await tenantDb(c).ticketType.findFirst({ where: { id: ticketTypeId, tenantId: c.tenantId, unitId: c.unitId }, select: { eventId: true } });
  if (!head) return { ok: false, code: "NOT_FOUND", reason: "NOT_FOUND" };
  try {
    await withEventLock(c, head.eventId, async (tx) => {
      const before = await tx.ticketType.findFirst({ where: { id: ticketTypeId, tenantId: c.tenantId, unitId: c.unitId }, select: { name: true, nameEn: true, priceSatang: true, description: true, sortOrder: true, active: true, validDays: true, maxEntries: true } }); // a3 r1 (MINOR-3) ▸ before ของ audit ครบ ◂
      if (!before) throw new Error("TYPE_NOT_FOUND");
      if (needsOpenDated(patch) && (await saleModeTx(tx, c, head.eventId)) !== SALE_MODE_OPEN_DATED) throw new Error("MODE_SESSION"); // K1.2 a3-1
      await tx.ticketType.updateMany({ where: { id: ticketTypeId, tenantId: c.tenantId, unitId: c.unitId }, data: patch });
      const pick = (o: Record<string, unknown>) => Object.fromEntries(Object.keys(patch).map((k) => [k, o[k] ?? null]));
      await auditTx(tx, c, g.actorUserId, "ticket.type.update", "TicketType", ticketTypeId, pick(patch as Record<string, unknown>), pick(before as Record<string, unknown>));
    });
  } catch (e) {
    if (e instanceof Error && e.message === "BUSY") return { ok: false, code: "BUSY", reason: "BUSY" };
    if (e instanceof Error && (e.message === "EVENT_NOT_FOUND" || e.message === "TYPE_NOT_FOUND")) return { ok: false, code: "NOT_FOUND", reason: "NOT_FOUND" };
    if (e instanceof Error && e.message === "MODE_SESSION") return { ok: false, code: "VALIDATION", reason: "MODE_SESSION" };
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
  | "VALIDATION"
  | "CUTOFF_PASSED"; // K1.2 a3-0 ▸ ตัวห่อขายตรวจเวลาปิดขาย (QA3-4) ◂
export type CreateOrderAsResult =
  | Extract<CreateOrderResult, { ok: true }>
  | { ok: false; reason: string; code: CreateOrderFailCode; details?: { ticketTypeId?: string | null; group?: string | null; left?: number; action?: string; fields?: string[]; reason?: string } };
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

/** K1.2 a3-0 ▸ ตัวเลือกของแกนขาย: cutoffMinutes (K2 อ่านก่อนเปิดธุรกรรม) ⇒ หลัง 1a ตรวจ now ≥ effectiveCutoff ⇒ CUTOFF_PASSED · createOrder เดิมไม่ส่ง (ไม่ตรวจ) ◂ */
type CoreOpts = { cutoffMinutes?: number; now?: Date; openDated?: boolean };
const OD_OFF_TH = "ร้านยังไม่เปิดขายตั๋วไม่ระบุวัน";
async function createOrderCore(ctx: Ctx, input: CreateOrderInput, client: Client, opts: CoreOpts = {}): Promise<CreateOrderAsResult> {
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
      // K1.2 a3-1 ⚖️ OQ261 ▸ อีเวนต์ OPEN_DATED: สวิตช์ชั้น UNIT อ่านหลังรู้ saleMode ก่อนขอ 1a (ตัวห่ออ่านมาก่อนเปิดธุรกรรมแล้วส่งใน opts) · SESSION ไม่อ่าน ◂
      const openDatedMode = event.saleMode === SALE_MODE_OPEN_DATED;
      if (openDatedMode && !(opts.openDated ?? (await openDatedEnabledOf(ctx)))) throw new Error("OPEN_DATED_NOT_ENABLED");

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
      const nowAt = opts.now ?? new Date();
      if (openDatedMode) {
        // K1.2 a3-1 (M-5 · A3-M3) ▸ OPEN_DATED ทุกเส้นรวม createOrder เดิม: now ≥ cutoffAt ?? endsAt ⇒ ปิดขาย (ไม่ใช้ K2) ◂
        if (nowAt.getTime() >= effectiveCutoffOf(locked.session, SALE_MODE_OPEN_DATED, 0).getTime()) throw new Error("CUTOFF_PASSED");
      } else if (opts.cutoffMinutes !== undefined) {
        const eff = effectiveCutoffOf(locked.session, "SESSION", opts.cutoffMinutes);
        if (nowAt.getTime() >= eff.getTime()) throw new Error("CUTOFF_PASSED");
      }

      let total = 0;
      const admissionData: {
        ticketTypeId: string;
        priceSatang: number;
        validFrom?: Date;
        validTo?: Date;
        maxEntries?: number;
      }[] = [];

      for (const line of lines) {
        const type = locked.types.get(line.ticketTypeId);
        if (!type) throw new Error("TYPE_NOT_FOUND");
        if (!type.active) throw new Error("TYPE_INACTIVE"); // ตรวจหลังได้ล็อก 1b′ (มติ 2.13)
        total += type.priceSatang * line.qty;
        // K1.2 a3-1 ▸ OPEN_DATED: ช่วงใช้ได้จาก validityOf (ที่เดียว) · null ⇒ ปิดขาย · maxEntries ของประเภท · SESSION ไม่เปลี่ยน ◂
        let extra: { validFrom: Date; validTo: Date; maxEntries: number } | null = null;
        if (openDatedMode) {
          const v = validityOf({ now: nowAt, startsAt: locked.session.startsAt, endsAt: locked.session.endsAt, validDays: type.validDays });
          if (!v) throw new Error("CUTOFF_PASSED");
          extra = { validFrom: v.validFrom, validTo: v.validTo, maxEntries: type.maxEntries };
        }
        for (let i = 0; i < line.qty; i++) {
          admissionData.push({ ticketTypeId: type.id, priceSatang: type.priceSatang, ...(extra ?? {}) });
        }
      }

      // TRIPS K1.1 ▸ ตัดที่ด้วยคำสั่งอะตอม: รอบ → (type,"*") → (type,ch) → (null,ch) (K1.2 a4: ไม่เขียนสำเนา TicketType.sold แล้ว) ◂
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
          ...(a.validFrom ? { validFrom: a.validFrom, validTo: a.validTo, maxEntries: a.maxEntries } : {}),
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
      if (e.message === "CUTOFF_PASSED") return { ok: false, reason: "รอบนี้ปิดขายแล้ว", code: "CUTOFF_PASSED" }; // K1.2 a3-0 (ตัวห่อ) · a3-1 (OPEN_DATED ทุกเส้น) ◂
      if (e.message === "OPEN_DATED_NOT_ENABLED") return { ok: false, reason: OD_OFF_TH, code: "FORBIDDEN", details: { reason: "OPEN_DATED_NOT_ENABLED" } }; // K1.2 a3-1 ◂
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
  if (p.data.markPaid === true) return { ok: false, reason: "USE_SELL_AT_COUNTER", code: "VALIDATION" }; // K1.2 a3-0 (มติรอบ 6 QA3-1 · สิทธิ์ตรวจก่อนแล้ว · มติเพิ่ม 3) ◂
  const { unitId: _u, ...rest } = p.data;
  const core: CreateOrderInput = { ...rest, channel: "STAFF" };
  const c: Ctx = { tenantId: g.tenantId, unitId: g.unitId };
  const { cutoffMinutes, openDated } = await sellSettingsOf(c, p.data.eventId); // K1.2 a3-0 (QA3-4) · a3-1 (สวิตช์ OQ261 ชุดเดียวกัน) ▸ อ่านก่อนเปิดธุรกรรม ◂
  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL lock_timeout = '5s'`;
      const r = await createOrderCore(c, core, tx, { cutoffMinutes, openDated });
      if (r.ok) return r;
      // ตาราง §8.1.2: อีเวนต์ไม่ใช่ของร้าน+หน่วยนี้ ⇒ NOT_FOUND (ข้ามหน่วย = ข้อความเดียวกับ id ที่ไม่มีจริง · ข้อสอบ G-3) — createOrder เดิมยังคืน EVENT_NOT_FOUND
      throw new OrderAsRollback(coreFailForAs(r)); // ย้อนการเขียนบางส่วน (เช่นบรรทัดก่อนหน้าที่ตัดที่แล้ว)
    }, E_TX_OPTS);
  } catch (e) {
    if (e instanceof OrderAsRollback) return e.result;
    if (isLockTimeoutError(e) || isTxTimeout(e)) return BUSY_RESULT;
    throw e;
  }
}

// ═══════════════════════ K1.2 a3-0 — ตัวห่อ As ของเส้นเดิม + ทางเงินหน้าร้าน (ใบ §8.2.1–§8.2.3 · มติผู้คุมรอบ 6–7) ═══════════════════════
// กติการ่วม: ticketUnitGate (ไม่ผ่าน ⇒ NOT_FOUND) → สิทธิ์ (FORBIDDEN {action} · ไม่เขียน ไม่ audit) → zod strict (VALIDATION {fields}) →
//   ธุรกรรม lock_timeout 5 วิ (55P03/P2028 ⇒ BUSY) · ผลปฏิเสธ = throw AsStop ในธุรกรรม ⇒ ย้อนทั้งหมด แล้วคืน {ok:false, code, reason, details?} ·
//   audit ในธุรกรรมเดียว (ไม่มีชื่อ/เบอร์ผู้ซื้อ) · ฟังก์ชันเดิมคงหน้าตาและรูปผลทุกไบต์ · วันเวลาใน input = สตริง ISO

const K2_KEY = "ticket.sell.cutoffMinutes";
/** K2 ชั้นอีเวนต์ + สวิตช์ OQ261 ชั้น UNIT (K1.2 a3-1 · คำขอชุดเดียว ไม่เพิ่ม SQL) — อ่านก่อนเปิดธุรกรรม · ห้ามอ่านขณะถือล็อก */
async function sellSettingsOf(c: Ctx, eventId: string): Promise<{ cutoffMinutes: number; openDated: boolean }> {
  const r = await resolveSettings({ tenantId: c.tenantId }, [K2_KEY, OPEN_DATED_KEY], { unitId: c.unitId, productId: eventId });
  const v = r[K2_KEY]?.value;
  return { cutoffMinutes: typeof v === "number" && Number.isFinite(v) ? v : 0, openDated: openDatedOf(r) };
}
/** ผลล้มของแกนขาย → รูปของตัวห่อ: EVENT_NOT_FOUND ⇒ NOT_FOUND (§8.1.2) · สวิตช์ปิด ⇒ FORBIDDEN reason OPEN_DATED_NOT_ENABLED (SN-2) */
function coreFailForAs(r: Extract<CreateOrderAsResult, { ok: false }>): Extract<CreateOrderAsResult, { ok: false }> {
  if (r.code === "EVENT_NOT_FOUND") return { ...r, code: "NOT_FOUND" };
  if (r.code === "FORBIDDEN" && r.details?.reason === "OPEN_DATED_NOT_ENABLED") return { ...r, reason: "OPEN_DATED_NOT_ENABLED" };
  return r;
}

class AsStop extends Error {
  constructor(readonly result: AsFail) {
    super("AS_STOP");
  }
}
const asStop = (code: string, reason: string, details?: Record<string, unknown>): never => {
  throw new AsStop({ ok: false, code, reason, ...(details ? { details } : {}) });
};
const AS_ID = z.string().trim().min(1).max(128);
const ISO = z.string().min(10).max(40).refine((v) => Number.isFinite(Date.parse(v)), { message: "วันเวลาไม่ถูกต้อง" });
const fieldsOf = (e: z.ZodError) => [...new Set(e.issues.map((i) => i.path.join(".") || "(root)"))].slice(0, 10);
const invalidOf = (e: z.ZodError): AsFail => ({ ok: false, code: "VALIDATION", reason: "INVALID", details: { fields: fieldsOf(e) } });
const forbiddenOf = (action: string): AsFail => ({ ok: false, code: "FORBIDDEN", reason: "FORBIDDEN", details: { action } });
const NOT_FOUND_FAIL: AsFail = { ok: false, code: "NOT_FOUND", reason: "NOT_FOUND" };
const unitIdOf = (input: unknown) => (input && typeof input === "object" ? (input as { unitId?: unknown }).unitId : undefined);
type AsGate = { c: Ctx; actorUserId: string; can: (a: string) => boolean };
/** ด่าน + สิทธิ์ (ทุกตัวใน actions ต้องผ่าน · ตัวแรกที่ขาดเป็น details.action) */
async function asGate(ctx: TicketScreenCtx, input: unknown, actions: readonly string[]): Promise<AsGate | AsFail> {
  const g = await ticketUnitGate(ctx, { unitId: unitIdOf(input) });
  if (isGateFail(g)) return NOT_FOUND_FAIL;
  for (const a of actions) if (!g.can(a)) return forbiddenOf(a);
  return { c: { tenantId: g.tenantId, unitId: g.unitId }, actorUserId: g.actorUserId, can: g.can };
}
const isAsFail = (x: unknown): x is AsFail => !!x && typeof x === "object" && (x as { ok?: unknown }).ok === false;
/** แปลงข้อผิดพลาดของเส้นเดิมเป็นรหัส (ข้อความ Error เดิมของ svc) */
function asErrorResult(e: unknown): AsFail | null {
  if (e instanceof AsStop) return e.result;
  if (isLockTimeoutError(e) || isTxTimeout(e)) return { ok: false, code: "BUSY", reason: "BUSY" };
  if (e instanceof Error) {
    if (e.message === "BUSY") return { ok: false, code: "BUSY", reason: "BUSY" };
    if (e.message === "EVENT_NOT_FOUND" || e.message === "TYPE_NOT_FOUND" || e.message === "ORDER_NOT_FOUND") return NOT_FOUND_FAIL;
    if (e.message === "SESSION_HAS_ORDERS" || e.message === "SESSION_DUPLICATE") return { ok: false, code: e.message, reason: e.message };
  }
  if (e instanceof CapacityAbort && e.code === "STATE_CONFLICT") return { ok: false, code: "STATE_CONFLICT", reason: "STATE_CONFLICT", ...(e.details ? { details: e.details as Record<string, unknown> } : {}) };
  return null;
}
async function asRun<T>(fn: () => Promise<T>): Promise<T | AsFail> {
  try {
    return await fn();
  } catch (e) {
    const r = asErrorResult(e);
    if (r) return r;
    throw e; // ข้อผิดพลาดไม่คาดคิด — ชั้น action แปลงเป็น 500
  }
}
/** ธุรกรรมของตัวห่อที่ไม่ผ่าน withEventLock (lock_timeout 5 วิ · 60 วิ) */
async function asTx<T>(fn: (tx: QuotaTx) => Promise<T>): Promise<T> {
  return prisma.$transaction(async (raw) => {
    const tx = raw as unknown as QuotaTx;
    await tx.$executeRaw`SET LOCAL lock_timeout = '5s'`;
    return fn(tx);
  }, E_TX_OPTS);
}

// ── createEventAs ──
const AS_TYPE_IN = z
  .object({
    name: z.string().trim().min(1).max(120),
    nameEn: z.string().trim().max(120).optional(),
    description: z.string().max(2000).optional(),
    priceSatang: z.number().int().min(0).max(100_000_000),
    quota: z.number().int().min(0).max(1_000_000),
    sortOrder: z.number().int().min(-100_000).max(100_000).optional(),
    validDays: z.number().int().min(1).max(3650).nullable().optional(), // K1.2 a3-1 (SN-5) ◂
    maxEntries: z.number().int().min(1).max(30).optional(),
  })
  .strict();
const CREATE_EVENT_IN = z
  .object({
    unitId: AS_ID,
    name: z.string().trim().min(1).max(200),
    nameEn: z.string().trim().max(200).optional(),
    venue: z.string().trim().max(200).optional(),
    description: z.string().max(5000).optional(),
    saleMode: z.enum(["SESSION", "OPEN_DATED"]).optional(),
    startAt: ISO,
    endAt: ISO.nullable().optional(),
    types: z.array(AS_TYPE_IN).max(20).optional(),
  })
  .strict();
/**
 * อีเวนต์ + รอบเริ่มต้น + ประเภท (ทั้งหมดหรือไม่ทำ) · ticket.event.create (+ ticket.type.create เมื่อมี types)
 * K1.2 a3-1 ▸ OPEN_DATED: สวิตช์ OQ261 ปิด ⇒ FORBIDDEN OPEN_DATED_NOT_ENABLED (อ่านก่อนเปิดธุรกรรม · SESSION ไม่อ่าน) · endAt บังคับ · รอบเริ่มต้น = ช่วงแรก [startAt, endAt) ◂
 */
export async function createEventAs(ctx: TicketScreenCtx, input: unknown): Promise<{ ok: true; eventId: string; typeIds: string[] } | AsFail> {
  const rawTypes = input && typeof input === "object" ? (input as { types?: unknown }).types : undefined;
  const g = await asGate(ctx, input, Array.isArray(rawTypes) && rawTypes.length ? ["ticket.event.create", "ticket.type.create"] : ["ticket.event.create"]);
  if (isAsFail(g)) return g;
  const p = CREATE_EVENT_IN.safeParse(input);
  if (!p.success) return invalidOf(p.error);
  const d = p.data;
  const od = d.saleMode === SALE_MODE_OPEN_DATED;
  if (od && !(await openDatedEnabledOf(g.c))) return { ok: false, code: "FORBIDDEN", reason: "OPEN_DATED_NOT_ENABLED", details: { reason: "OPEN_DATED_NOT_ENABLED" } };
  const startAt = new Date(d.startAt);
  const endAt = d.endAt ? new Date(d.endAt) : null;
  if (od && !endAt) return { ok: false, code: "VALIDATION", reason: "END_REQUIRED", details: { fields: ["endAt"] } };
  if (endAt && endAt.getTime() <= startAt.getTime()) return { ok: false, code: "VALIDATION", reason: "END_BEFORE_START" };
  if (od && endAt && endAt.getTime() <= Date.now()) return { ok: false, code: "VALIDATION", reason: "PAST_SLOT", details: { endsAt: endAt.toISOString() } }; // ช่วงแรกจบแล้ว (ปลอดภัยกว่า · ตัดสินเอง)
  if (!od && startAt.getTime() <= Date.now()) return { ok: false, code: "VALIDATION", reason: "PAST_SLOT", details: { startsAt: startAt.toISOString() } }; // K1.2h (ข้อพบนักล่า 5) ▸ รอบแรกอดีต = กติกาเดียวกับ createSessions ◂
  if (!od && (d.types ?? []).some(needsOpenDated)) return { ok: false, code: "VALIDATION", reason: "MODE_SESSION" };
  return asRun(() =>
    asTx(async (tx) => {
      const ev = await createEventInTx(tx, g.c, { name: d.name, nameEn: d.nameEn ?? null, venue: d.venue ?? null, startAt, endAt, description: d.description ?? null, saleMode: od ? "OPEN_DATED" : "SESSION" });
      if (!(await lockEventTx(tx, g.c, ev.id))) throw new Error("EVENT_NOT_FOUND"); // E บนแถวใหม่ก่อนแตะรอบ/ประเภท
      const typeIds: string[] = [];
      for (const t of d.types ?? []) typeIds.push((await addTicketTypeInTx(tx, g.c, ev.id, t)).id);
      await auditTx(tx, g.c, g.actorUserId, "ticket.event.create", "TicketEvent", ev.id, { eventId: ev.id, saleMode: od ? SALE_MODE_OPEN_DATED : "SESSION", startAt: startAt.toISOString(), types: typeIds.length });
      return { ok: true as const, eventId: ev.id, typeIds };
    }),
  );
}

// ── updateEventAs ──
const UPDATE_EVENT_IN = z
  .object({
    unitId: AS_ID,
    eventId: AS_ID,
    name: z.string().trim().min(1).max(200).optional(),
    nameEn: z.string().trim().max(200).nullable().optional(),
    venue: z.string().trim().max(200).nullable().optional(),
    description: z.string().max(5000).nullable().optional(),
    startAt: ISO.optional(),
    endAt: ISO.nullable().optional(),
  })
  .strict();
/** แก้อีเวนต์ (ticket.event.create) = updateEvent (E → 1a → ซิงก์รอบ) + audit ticket.event.update ในธุรกรรมเดียว */
export async function updateEventAs(ctx: TicketScreenCtx, input: unknown): Promise<{ ok: true } | AsFail> {
  const g = await asGate(ctx, input, ["ticket.event.create"]);
  if (isAsFail(g)) return g;
  const p = UPDATE_EVENT_IN.safeParse(input);
  if (!p.success) return invalidOf(p.error);
  const { unitId: _u, eventId, startAt, endAt, ...rest } = p.data;
  const data: { name?: string; nameEn?: string | null; venue?: string | null; description?: string | null; startAt?: Date; endAt?: Date | null } = { ...rest };
  if (startAt !== undefined) data.startAt = new Date(startAt);
  if (endAt !== undefined) data.endAt = endAt === null ? null : new Date(endAt);
  if (data.startAt && data.endAt && data.endAt.getTime() <= data.startAt.getTime()) return { ok: false, code: "VALIDATION", reason: "END_BEFORE_START" };
  return asRun(() =>
    withEventLock(g.c, eventId, async (tx, evLock) => {
      const keys = Object.keys(data) as (keyof typeof data)[];
      const before = await tx.ticketEvent.findFirst({ where: { id: eventId, tenantId: g.c.tenantId, unitId: g.c.unitId }, select: { name: true, nameEn: true, venue: true, description: true, startAt: true, endAt: true } });
      const saleMode = evLock.saleMode;
      if (!before) throw new Error("EVENT_NOT_FOUND");
      // W-11: ส่ง endAt มา ⇒ ต้องหลัง startAt (ค่าใหม่หรือค่าเดิมใต้ E) ไม่งั้น VALIDATION ไม่เขียน · ส่ง startAt อย่างเดียวไม่เทียบ endAt เดิม (พฤติกรรม updateEvent เดิม)
      const effStart = data.startAt ?? before.startAt;
      if (data.endAt && data.endAt.getTime() <= effStart.getTime()) asStop("VALIDATION", "END_BEFORE_START");
      if (data.startAt !== undefined || data.endAt !== undefined) await updateEventTimeInTx(tx, g.c, eventId, data, g.actorUserId, saleMode);
      else if (keys.length) await tx.ticketEvent.updateMany({ where: { id: eventId, tenantId: g.c.tenantId, unitId: g.c.unitId }, data });
      const val = (v: unknown) => (v instanceof Date ? v.toISOString() : (v ?? null));
      const b = before as Record<string, unknown>;
      await auditTx(tx, g.c, g.actorUserId, "ticket.event.update", "TicketEvent", eventId, Object.fromEntries(keys.map((k) => [k, val(data[k])])), Object.fromEntries(keys.map((k) => [k, val(b[k])])));
      return { ok: true as const };
    }),
  );
}

// ── setEventStatusAs ──
const EVENT_STATUS_IN = z.object({ unitId: AS_ID, eventId: AS_ID, status: z.enum(["DRAFT", "PUBLISHED", "ENDED", "CANCELLED"]) }).strict();
/** เปลี่ยนสถานะอีเวนต์ (ticket.event.setStatus) = setEventStatus (audit ซิงก์รอบเป็น USER · MINOR-11) + audit ticket.event.status */
export async function setEventStatusAs(ctx: TicketScreenCtx, input: unknown): Promise<{ ok: true } | AsFail> {
  const g = await asGate(ctx, input, ["ticket.event.setStatus"]);
  if (isAsFail(g)) return g;
  const p = EVENT_STATUS_IN.safeParse(input);
  if (!p.success) return invalidOf(p.error);
  const { eventId, status } = p.data;
  return asRun(() =>
    withEventLock(g.c, eventId, async (tx) => {
      const prev = await setEventStatusInTx(tx, g.c, eventId, status, g.actorUserId);
      if (prev !== status) await auditTx(tx, g.c, g.actorUserId, "ticket.event.status", "TicketEvent", eventId, { status }, { status: prev });
      return { ok: true as const };
    }),
  );
}

// ── archiveEventAs ──
const EVENT_REF_IN = z.object({ unitId: AS_ID, eventId: AS_ID }).strict();
/** เก็บถาวร (ticket.event.archive) = archiveEvent (UPDATE แถวเดียว) + audit ticket.event.archive */
export async function archiveEventAs(ctx: TicketScreenCtx, input: unknown): Promise<{ ok: true } | AsFail> {
  const g = await asGate(ctx, input, ["ticket.event.archive"]);
  if (isAsFail(g)) return g;
  const p = EVENT_REF_IN.safeParse(input);
  if (!p.success) return invalidOf(p.error);
  const { eventId } = p.data;
  return asRun(() =>
    asTx(async (tx) => {
      const u = await tx.ticketEvent.updateMany({ where: { id: eventId, tenantId: g.c.tenantId, unitId: g.c.unitId }, data: { archivedAt: new Date() } });
      if (u.count === 0) throw new Error("EVENT_NOT_FOUND");
      await auditTx(tx, g.c, g.actorUserId, "ticket.event.archive", "TicketEvent", eventId, { archived: true });
      return { ok: true as const };
    }),
  );
}

// ── addTicketTypeAs ──
const ADD_TYPE_IN = AS_TYPE_IN.extend({ unitId: AS_ID, eventId: AS_ID }).strict();
/** เพิ่มประเภท (ticket.type.create) = addTicketType (E → 1a → ประเภท + แถว (type,"*") ทุกรอบ) + audit ticket.type.create */
export async function addTicketTypeAs(ctx: TicketScreenCtx, input: unknown): Promise<{ ok: true; ticketTypeId: string } | AsFail> {
  const g = await asGate(ctx, input, ["ticket.type.create"]);
  if (isAsFail(g)) return g;
  const p = ADD_TYPE_IN.safeParse(input);
  if (!p.success) return invalidOf(p.error);
  const { unitId: _u, eventId, ...t } = p.data;
  return asRun(() =>
    withEventLock(g.c, eventId, async (tx) => {
      // K1.2 a3-1 (SN-5) ▸ validDays/maxEntries ที่ไม่ใช่ค่าเริ่ม ⇒ อีเวนต์ต้องเป็น OPEN_DATED (อ่านใต้ E เฉพาะเมื่อส่งมา) ◂
      if (needsOpenDated(t) && (await saleModeTx(tx, g.c, eventId)) !== SALE_MODE_OPEN_DATED) asStop("VALIDATION", "MODE_SESSION");
      const type = await addTicketTypeInTx(tx, g.c, eventId, t);
      await auditTx(tx, g.c, g.actorUserId, "ticket.type.create", "TicketType", type.id, { eventId, name: t.name, priceSatang: t.priceSatang, quota: t.quota });
      return { ok: true as const, ticketTypeId: type.id };
    }),
  );
}

// ── ทางเงิน: resolvePaymentOutcome (ตัวตัดสินเดียวของ sellAtCounterAs + markPaidAs · A3-B1) ──
type OrderView = { id: string; status: string; orderNo: string; totalSatang: number; admissionCount: number };
async function orderViewOf(c: Ctx, orderId: string): Promise<OrderView | null> {
  const [o] = await prisma.$queryRaw<OrderView[]>`
    SELECT o."id", o."status"::text AS "status", o."orderNo", o."totalSatang",
           (SELECT count(*)::int FROM "TicketAdmission" a WHERE a."orderId" = o."id" AND a."tenantId" = o."tenantId") AS "admissionCount"
      FROM "TicketOrder" o WHERE o."id" = ${orderId} AND o."tenantId" = ${c.tenantId} AND o."unitId" = ${c.unitId}`;
  return o ? { ...o, totalSatang: Number(o.totalSatang), admissionCount: Number(o.admissionCount) } : null;
}
type PayOutcome =
  | { kind: "PAID"; view: OrderView; saleStatus: string | null }
  | { kind: "UNCERTAIN"; view: OrderView; saleStatus: string | null }
  | { kind: "PENDING"; view: OrderView; saleStatus: string | null }
  | { kind: "CANCELLED"; view: OrderView; saleStatus: string | null };
/**
 * อ่านสถานะออเดอร์ซ้ำคู่กับบิล POS (คีย์ ticket-sale-<orderId>) — ห้ามถือ "markPaid ไม่ throw = จ่ายแล้ว":
 *   PAID + (ไม่ผูก POS หรือยอด 0 หรือบิล PAID) ⇒ PAID · PAID + ผูก POS + ไม่มีบิล/บิลไม่ PAID ⇒ UNCERTAIN (ไม่ยกเลิก) · PENDING ⇒ รับเงินไม่สำเร็จ · CANCELLED ⇒ ยกเลิกแทรก
 */
async function resolvePaymentOutcome(c: Ctx, orderId: string, posBound: boolean): Promise<PayOutcome> {
  const view = await orderViewOf(c, orderId);
  if (!view) throw new Error("ORDER_NOT_FOUND");
  const saleStatus = await pos.saleStatusByKey(c.tenantId, `ticket-sale-${orderId}`);
  if (view.status === "PAID") return { kind: !posBound || view.totalSatang <= 0 || saleStatus === "PAID" ? "PAID" : "UNCERTAIN", view, saleStatus };
  if (view.status === "CANCELLED") return { kind: "CANCELLED", view, saleStatus };
  return { kind: "PENDING", view, saleStatus };
}
/** เรียก markPaid เดิม · จับรหัสของ POS (PosSaleError.code · อื่น ⇒ "ERROR") — ไม่ใช้ผลการ throw ตัดสิน · K1.2h ▸ claimed = คำขอนี้เป็นผู้เปลี่ยนสถานะ ◂ */
async function payViaMarkPaid(c: Ctx, orderId: string, opts?: MarkPaidOpts): Promise<{ code: string | null; claimed: boolean }> {
  const out = { claimed: false };
  try {
    await (opts ? markPaid(c, orderId, out, opts) : markPaid(c, orderId, out)); // K1.3 a1 ▸ ไม่มี opts ⇒ เรียกแบบเดิมทุกไบต์ ◂
    return { code: null, claimed: out.claimed };
  } catch (e) {
    // K1.2h ▸ ล้มหลัง claim (เช่น void บิลล้มหลังยกเลิกแทรก · บิลค้าง) ⇒ บันทึกร่องรอยให้ตามเก็บ · ผลที่คืนเท่าเดิม ◂
    if (out.claimed) await logOps("ERROR", "ticket.markPaid", "รับเงินล้มหลังเปลี่ยนสถานะ — ตรวจบิล POS ของออเดอร์", { tenantId: c.tenantId, detail: `${orderId} ticket-sale-${orderId} ${e instanceof Error ? e.message : String(e)}` });
    return { code: e instanceof pos.PosSaleError ? String(e.code) : "ERROR", claimed: out.claimed };
  }
}
const paidResult = (o: PayOutcome) => ({
  ok: true as const,
  orderId: o.view.id,
  orderNo: o.view.orderNo,
  admissionCount: o.view.admissionCount,
  totalSatang: o.view.totalSatang,
  paid: true as const,
  outcome: "PAID" as const,
  saleStatus: o.saleStatus,
});
const uncertainResult = (o: PayOutcome): AsFail => ({
  ok: false,
  code: "PAYMENT_UNCERTAIN",
  reason: "PAYMENT_UNCERTAIN",
  details: { orderId: o.view.id, orderNo: o.view.orderNo, saleStatus: o.saleStatus },
});
const conflictResult = (o: PayOutcome): AsFail => ({
  ok: false,
  code: "STATE_CONFLICT",
  reason: "STATE_CONFLICT",
  details: { orderId: o.view.id, status: o.view.status, saleStatus: o.saleStatus },
});
const payFailedResult = (reason: string, orderId: string, orderNo: string, orderCancelled: boolean): AsFail => ({
  ok: false,
  code: "PAYMENT_FAILED",
  reason: "PAYMENT_FAILED",
  details: { reason, orderId, orderNo, orderCancelled },
});

// ── sellAtCounterAs (§8.2.2) ──
const SELL_IN = z
  .object({
    unitId: AS_ID,
    eventId: AS_ID,
    sessionId: AS_ID.optional(),
    requestId: z.string().uuid(),
    buyerName: z.string().trim().min(1).max(120),
    buyerPhone: z.string().trim().max(40).optional(),
    lines: z.array(z.object({ ticketTypeId: AS_ID, qty: z.number().int().min(1).max(100) }).strict()).min(1).max(50),
    note: z.string().max(500).optional(),
    paid: z.boolean(),
    keepOnPayFail: z.boolean().optional(),
  })
  .strict();
type SellResult =
  | { ok: true; orderId: string; orderNo: string; admissionCount: number; totalSatang: number; paid: boolean; outcome: "PAID" | "RESERVED"; saleStatus?: string | null }
  | AsFail
  | CreateOrderAsResult;
const reservedResult = (v: OrderView) => ({ ok: true as const, orderId: v.id, orderNo: v.orderNo, admissionCount: v.admissionCount, totalSatang: v.totalSatang, paid: false as const, outcome: "RESERVED" as const });
/** มติผู้คุม MAJOR-1 (ค′): คำขอซ้ำที่มาระหว่างคำขอแรกยังไม่จบ (แถว create อายุ ≤ 90 วิ · ผลยังไม่สิ้นสุด) ⇒ BUSY · เกิน ⇒ ทางกู้ตามสถานะจริง */
const SELL_INFLIGHT_SECONDS = 90;

/**
 * ขายหน้าร้าน + รับเงินทางเดิม (ticket.order.create · paid:true ⇒ + ticket.order.markPaid) — ใบ §8.2.2 + มติผู้คุมรอบแก้ a3-0 (MAJOR-1 ค′ · MAJOR-2 · MAJOR-3):
 *   ธุรกรรม A/R สั้น: ชั้น 0 advisory ของ requestId → อ่านแถว audit create (หน่วยนี้ · 24 ชม.) → [ไม่พบ ⇒ แกนขาย + audit {requestId, orderId, paidRequested, payloadHash}] → commit
 *   ระหว่างรับเงิน/ยกเลิกชดเชย คำขอนี้ไม่ถือการเชื่อมต่อหรือธุรกรรมค้าง · คำขอซ้ำระหว่างนั้น ⇒ BUSY (ลองใหม่ได้ · ไม่รับเงิน ไม่ยกเลิก ไม่สร้าง)
 *   รับเงิน = markPaid เดิม → resolvePaymentOutcome · ล้ม ⇒ ยกเลิกชดเชย onlyPending (เว้น keepOnPayFail) · บันทึกท้ายคำขอล้ม ⇒ logOps แล้วคืนผลจริง
 */
export async function sellAtCounterAs(ctx: TicketScreenCtx, input: unknown): Promise<SellResult> {
  const paidRaw = input && typeof input === "object" ? (input as { paid?: unknown }).paid === true : false;
  const g = await asGate(ctx, input, paidRaw ? ["ticket.order.create", "ticket.order.markPaid"] : ["ticket.order.create"]);
  if (isAsFail(g)) return g;
  const p = SELL_IN.safeParse(input);
  if (!p.success) return invalidOf(p.error);
  const d = p.data;
  const c = g.c;
  // ข้อ 1: ค่าตั้ง/ตัวอ่านก่อนเปิดธุรกรรม
  const { cutoffMinutes, openDated } = await sellSettingsOf(c, d.eventId); // K1.2 a3-1 ▸ สวิตช์ OQ261 ชุดเดียวกับ K2 ก่อนชั้น 0 ◂
  const posBound = (await systemForUnit(c.tenantId, c.unitId, "POS")) !== null;
  const payloadHash = payloadHashOf(d);
  // ข้อ 2: ธุรกรรม A/R สั้น (ชั้น 0 ก่อน 1a)
  let step: { kind: "new"; created: Extract<CreateOrderAsResult, { ok: true }> } | { kind: "replay"; prior: CreateAudit };
  try {
    step = await prisma.$transaction(async (raw) => {
      const tx = raw as unknown as QuotaTx;
      await tx.$executeRaw`SET LOCAL lock_timeout = '5s'`;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('ticket-sell:' || ${c.tenantId} || ':' || ${d.requestId}))`;
      const prior = await findCreateAudit(tx, c, d.requestId);
      if (prior) return { kind: "replay" as const, prior };
      const r = await createOrderCore(
        c,
        { eventId: d.eventId, sessionId: d.sessionId, buyerName: d.buyerName, buyerPhone: d.buyerPhone, lines: d.lines, note: d.note, channel: "STAFF", markPaid: false },
        raw,
        { cutoffMinutes, openDated },
      );
      if (!r.ok) throw new OrderAsRollback(coreFailForAs(r));
      await auditTx(tx, c, g.actorUserId, "ticket.order.create", "TicketOrder", r.orderId, { requestId: d.requestId, orderId: r.orderId, paidRequested: d.paid, payloadHash });
      return { kind: "new" as const, created: r };
    }, E_TX_OPTS);
  } catch (e) {
    if (e instanceof OrderAsRollback) return e.result;
    if (isLockTimeoutError(e) || isTxTimeout(e)) return BUSY_RESULT;
    throw e;
  }
  if (step.kind === "replay") return replaySell(c, g.actorUserId, d, step.prior, posBound, payloadHash);
  const created = step.created;
  // ข้อ 3
  if (!d.paid) return { ok: true, orderId: created.orderId, orderNo: created.orderNo, admissionCount: created.admissionCount, totalSatang: created.totalSatang, paid: false, outcome: "RESERVED" };
  // ข้อ 4–8 (ไม่ถือธุรกรรม/การเชื่อมต่อ)
  return payAndSettle(c, g.actorUserId, d, created.orderId, posBound);
}
/** hash ของ payload คำขอ (ไม่เก็บข้อมูลบุคคลตรง ๆ) — requestId เดิม payload ต่าง ⇒ REQUEST_MISMATCH */
function payloadHashOf(d: z.infer<typeof SELL_IN>): string {
  const canon = JSON.stringify([d.unitId, d.eventId, d.sessionId ?? null, d.buyerName, d.buyerPhone ?? null, d.note ?? null, d.paid, d.keepOnPayFail ?? false, d.lines.map((l) => [l.ticketTypeId, l.qty])]);
  return createHash("sha256").update(canon).digest("hex");
}

type CreateAudit = { orderId: string; paidRequested: boolean; payloadHash: string | null; ageSeconds: number };
type AuditReader = { $queryRaw: QuotaTx["$queryRaw"] };
/** แถว audit create ของ requestId (ร้าน + หน่วย + targetType + 24 ชม. · ดัชนี (tenantId, createdAt)) */
async function findCreateAudit(db: AuditReader, c: Ctx, requestId: string): Promise<CreateAudit | null> {
  const [a] = await db.$queryRaw<{ orderId: string | null; paidRequested: boolean | null; payloadHash: string | null; age: number }[]>`
    SELECT "after"->>'orderId' AS "orderId", ("after"->>'paidRequested')::boolean AS "paidRequested", "after"->>'payloadHash' AS "payloadHash",
           EXTRACT(EPOCH FROM (now() - "createdAt"))::float8 AS "age"
      FROM "AuditLog"
     WHERE "tenantId" = ${c.tenantId} AND "createdAt" > now() - interval '24 hours' AND "action" = 'ticket.order.create'
       AND "unitId" = ${c.unitId} AND "targetType" = 'TicketOrder' AND "after"->>'requestId' = ${requestId}
     ORDER BY "createdAt" DESC LIMIT 1`;
  return a?.orderId ? { orderId: a.orderId, paidRequested: a.paidRequested === true, payloadHash: a.payloadHash, ageSeconds: Number(a.age) } : null;
}
/** แถวผลล้มของ requestId: payFailed (ท้ายคำขอ) หรือ compensated (เขียนในธุรกรรมเดียวกับการยกเลิกชดเชย) */
async function findFailAudit(c: Ctx, requestId: string): Promise<{ orderId: string; reason: string; orderCancelled: boolean } | null> {
  const rows = await prisma.$queryRaw<{ action: string; orderId: string | null; reason: string | null; orderCancelled: boolean | null }[]>`
    SELECT "action", "after"->>'orderId' AS "orderId", "after"->>'reason' AS "reason", ("after"->>'orderCancelled')::boolean AS "orderCancelled" FROM "AuditLog"
     WHERE "tenantId" = ${c.tenantId} AND "createdAt" > now() - interval '24 hours' AND "action" IN ('ticket.order.payFailed', 'ticket.order.compensated')
       AND "unitId" = ${c.unitId} AND "targetType" = 'TicketOrder' AND "after"->>'requestId' = ${requestId}
     ORDER BY CASE WHEN "action" = 'ticket.order.payFailed' THEN 0 ELSE 1 END, "createdAt" DESC LIMIT 1`;
  const a = rows[0];
  if (!a?.orderId) return null;
  return { orderId: a.orderId, reason: a.reason ?? "ERROR", orderCancelled: a.action === "ticket.order.compensated" ? true : a.orderCancelled === true };
}

/** ข้อ 7: เล่นซ้ำ requestId เดิม — ผลสิ้นสุด ⇒ ผลเดิม (ไม่เขียนฐาน) · ยังไม่สิ้นสุดและอายุ ≤ 90 วิ ⇒ BUSY · เกิน ⇒ กู้ตามสถานะจริง */
async function replaySell(c: Ctx, actor: string, d: z.infer<typeof SELL_IN>, prior: CreateAudit, posBound: boolean, payloadHash: string): Promise<SellResult> {
  if (prior.payloadHash !== null && prior.payloadHash !== payloadHash) return { ok: false, code: "REQUEST_MISMATCH", reason: "REQUEST_MISMATCH" };
  const view = await orderViewOf(c, prior.orderId);
  if (!view) return NOT_FOUND_FAIL;
  if (!prior.paidRequested) return reservedResult(view); // มติเพิ่ม 1: ผล RESERVED เดิม ไม่ยกเลิกชดเชย
  const failed = await findFailAudit(c, d.requestId);
  if (failed && failed.orderId === prior.orderId) return payFailedResult(failed.reason, view.id, view.orderNo, failed.orderCancelled);
  const o = await resolvePaymentOutcome(c, prior.orderId, posBound);
  if (o.kind === "PAID") return paidResult(o);
  if (o.kind === "CANCELLED") return conflictResult(o);
  if (prior.ageSeconds <= SELL_INFLIGHT_SECONDS) return BUSY_RESULT; // คำขอแรกอาจยังรับเงิน/ลงบิลอยู่ — ห้ามรับเงินซ้อน/ยกเลิก
  if (o.kind === "UNCERTAIN") return uncertainResult(o);
  return payAndSettle(c, actor, d, prior.orderId, posBound); // PENDING ค้างเกิน 90 วิ ⇒ กู้: รับเงินต่อบนออเดอร์เดิม
}

/** ข้อ 4–8: รับเงิน → อ่านซ้ำ → ตัดสิน · ล้ม ⇒ ยกเลิกชดเชย (onlyPending · ค่าเริ่ม) / keepOnPayFail คง PENDING · ผลที่ตัดสินแล้วไม่ถูกทับด้วยการบันทึกที่ล้ม */
async function payAndSettle(c: Ctx, actor: string, d: z.infer<typeof SELL_IN>, orderId: string, posBound: boolean): Promise<SellResult> {
  const posCode = (await payViaMarkPaid(c, orderId)).code;
  let o = await resolvePaymentOutcome(c, orderId, posBound);
  if (o.kind === "PAID") return paidResult(o);
  if (o.kind === "UNCERTAIN") return uncertainResult(o);
  if (o.kind === "CANCELLED") return conflictResult(o);
  const reason = posCode ?? "ERROR";
  let orderCancelled = false;
  if (!d.keepOnPayFail) {
    try {
      // MAJOR-3: onlyPending — ออเดอร์ที่ถูกรับเงินแทรกแล้วห้ามยกเลิก/void · แถว compensated อยู่ในธุรกรรมเดียวกับการยกเลิก
      orderCancelled = (
        await cancelOrderCore(c, orderId, prisma, {
          onlyPending: true,
          inTx: async (tx) => auditTx(tx, c, actor, "ticket.order.compensated", "TicketOrder", orderId, { requestId: d.requestId, orderId, reason }),
        })
      ).cancelled;
    } catch (e) {
      await logOps("ERROR", "ticket.sell", "ยกเลิกชดเชยหลังรับเงินไม่สำเร็จล้ม — ตัดสินจากสถานะจริง", { tenantId: c.tenantId, detail: `${orderId} ${e instanceof Error ? e.message : String(e)}` });
    }
    if (!orderCancelled) {
      // ไม่ได้ยกเลิก (รับเงินแทรก/ยกเลิกแทรก/ล้ม) ⇒ ตัดสินใหม่จากสถานะจริง
      o = await resolvePaymentOutcome(c, orderId, posBound);
      if (o.kind === "PAID") return paidResult(o);
      if (o.kind === "UNCERTAIN") return uncertainResult(o);
      if (o.kind === "CANCELLED") return conflictResult(o);
    }
  }
  const result = payFailedResult(reason, orderId, o.view.orderNo, orderCancelled);
  try {
    await asTx(async (tx) => {
      await auditTx(tx, c, actor, "ticket.order.payFailed", "TicketOrder", orderId, { requestId: d.requestId, orderId, reason, orderCancelled });
    });
  } catch (e) {
    // MAJOR-2: บันทึกท้ายคำขอล้ม ⇒ ไม่ทับผลที่ตัดสินแล้ว
    await logOps("ERROR", "ticket.sell", "บันทึกผลรับเงินไม่สำเร็จ (payFailed) — คืนผลจริง", { tenantId: c.tenantId, detail: `${orderId} ${e instanceof Error ? e.message : String(e)}` });
  }
  return result;
}

// ── markPaidAs ──
const ORDER_REF_IN = z.object({ unitId: AS_ID, orderId: AS_ID }).strict();
/** รับเงินออเดอร์ค้างจ่าย (ticket.order.markPaid) · อีเวนต์ CANCELLED ⇒ EVENT_CLOSED · ไม่ใช่ PENDING ⇒ STATE_CONFLICT · ตัดสินด้วย resolvePaymentOutcome · POS ล้ม ⇒ PAYMENT_FAILED คง PENDING (มติเพิ่ม 2) */
export async function markPaidAs(ctx: TicketScreenCtx, input: unknown) {
  const g = await asGate(ctx, input, ["ticket.order.markPaid"]);
  if (isAsFail(g)) return g;
  const p = ORDER_REF_IN.safeParse(input);
  if (!p.success) return invalidOf(p.error);
  const c = g.c;
  const { orderId } = p.data;
  const [head] = await prisma.$queryRaw<{ status: string; evStatus: string }[]>`
    SELECT o."status"::text AS "status", e."status"::text AS "evStatus" FROM "TicketOrder" o JOIN "TicketEvent" e ON e."id" = o."eventId" AND e."tenantId" = o."tenantId"
     WHERE o."id" = ${orderId} AND o."tenantId" = ${c.tenantId} AND o."unitId" = ${c.unitId}`;
  if (!head) return NOT_FOUND_FAIL;
  if (head.evStatus === "CANCELLED") return { ok: false as const, code: "EVENT_CLOSED", reason: "EVENT_CLOSED", details: { status: head.evStatus } };
  if (head.status !== "PENDING") return { ok: false as const, code: "STATE_CONFLICT", reason: "STATE_CONFLICT", details: { orderId, status: head.status } };
  const posBound = (await systemForUnit(c.tenantId, c.unitId, "POS")) !== null;
  // K1.3 a1 (B2) ▸ ออเดอร์ต้นทาง PUBLIC (hold WEB/LIFF/EMBED + คีย์ pu:) ⇒ PROMPTPAY นอกกะ · อื่น ⇒ ไม่ส่ง (CASH เดิม) — ตัดสินที่เซิร์ฟเวอร์ ไม่รับจากจอ ◂
  const pay = (await publicOriginOf(c, orderId)) ? await payViaMarkPaid(c, orderId, { tender: "PROMPTPAY" }) : await payViaMarkPaid(c, orderId);
  const posCode = pay.code;
  const o = await resolvePaymentOutcome(c, orderId, posBound);
  // K1.2h (ข้อพบนักล่า 1) ▸ ตัดสินจาก "ฉันเป็นผู้เปลี่ยน PENDING→PAID" ไม่ใช่สถานะที่อ่านซ้ำ — ผู้แพ้แข่ง (คนอื่นรับเงิน/ยกเลิกไปก่อน) ⇒ STATE_CONFLICT ไม่เขียน audit ◂
  if (!pay.claimed && o.kind !== "PENDING" && !(pay.code !== null && o.kind === "UNCERTAIN")) return conflictResult(o); // ล้มก่อนรู้ผล + ไม่แน่ใจ ⇒ UNCERTAIN เหมือนเดิม
  if (o.kind === "UNCERTAIN") return uncertainResult(o);
  if (o.kind === "CANCELLED") return conflictResult(o);
  if (o.kind === "PENDING") return payFailedResult(posCode ?? "ERROR", orderId, o.view.orderNo, false);
  try {
    const still = await asTx(async (tx) => {
      // K1.2h ▸ ล็อกแถวออเดอร์ก่อนเขียน audit (ยกเลิกถือแถวเดียวกันที่ 2b) — ยกเลิกชนะไปก่อน ⇒ ไม่เขียน audit รับเงินหลัง audit ยกเลิก ◂
      const [row] = await tx.$queryRaw<{ status: string }[]>`
        SELECT "status"::text AS "status" FROM "TicketOrder" WHERE "id" = ${orderId} AND "tenantId" = ${c.tenantId} AND "unitId" = ${c.unitId} FOR UPDATE`;
      if (row?.status !== "PAID") return false;
      await auditTx(tx, c, g.actorUserId, "ticket.order.markPaid", "TicketOrder", orderId, { orderId, saleStatus: o.saleStatus });
      return true;
    });
    if (!still) return conflictResult(await resolvePaymentOutcome(c, orderId, posBound));
  } catch (e) {
    // MAJOR-2: เงินเข้าแล้ว — บันทึกล้มไม่ทับผล
    await logOps("ERROR", "ticket.markPaid", "บันทึก audit รับเงินไม่สำเร็จ — คืนผลจริง", { tenantId: c.tenantId, detail: `${orderId} ${e instanceof Error ? e.message : String(e)}` });
    // K1.2h ▸ ล้ม/รอล็อกเกิน ⇒ อ่านผลจริงก่อนตอบ (ยกเลิกแทรกแล้ว ⇒ STATE_CONFLICT) ◂
    const now = await resolvePaymentOutcome(c, orderId, posBound);
    if (now.kind !== "PAID") return conflictResult(now);
  }
  return paidResult(o);
}

// ── cancelOrderAs ──
/** ยกเลิกออเดอร์ (ticket.order.cancel) = cancelOrder เดิม (ตัวนับ/ตั๋ว/บิลคืนครบ) + audit ticket.order.cancel ในธุรกรรมของการยกเลิก · ผล {wasPaid, saleVoided}
 *   K1.3 b2a ▸ opts.onlyPending (ผู้เรียกฝั่งเซิร์ฟเวอร์เท่านั้น — ห้ามอยู่ใน input) = ยกเลิกเฉพาะออเดอร์ค้างจ่าย · เงินเข้าแทรกหลังตรวจสถานะ ⇒ แกนโยน CapacityAbort (ย้อนทั้งธุรกรรม) ผู้เรียกต้องรับ ◂ */
export async function cancelOrderAs(ctx: TicketScreenCtx, input: unknown, opts: { onlyPending?: boolean } = {}) {
  const g = await asGate(ctx, input, ["ticket.order.cancel"]);
  if (isAsFail(g)) return g;
  const p = ORDER_REF_IN.safeParse(input);
  if (!p.success) return invalidOf(p.error);
  const c = g.c;
  const { orderId } = p.data;
  const head = await orderViewOf(c, orderId);
  if (!head) return NOT_FOUND_FAIL;
  if (head.status === "CANCELLED" || (opts.onlyPending === true && head.status !== "PENDING")) return { ok: false as const, code: "STATE_CONFLICT", reason: "STATE_CONFLICT", details: { orderId, status: head.status } };
  return asRun(async () => {
    const r = await cancelOrderCore(c, orderId, prisma, {
      lockTimeout: true,
      onlyPending: opts.onlyPending === true,
      inTx: async (tx, x) => auditTx(tx, c, g.actorUserId, "ticket.order.cancel", "TicketOrder", orderId, { orderId, wasPaid: x.wasPaid }),
    });
    if (!r.cancelled) {
      const now = await orderViewOf(c, orderId);
      return { ok: false as const, code: "STATE_CONFLICT", reason: "STATE_CONFLICT", details: { orderId, status: now?.status ?? "CANCELLED" } };
    }
    const saleVoided = (await pos.saleStatusByKey(c.tenantId, `ticket-sale-${orderId}`)) === "VOIDED";
    return { ok: true as const, wasPaid: r.wasPaid, saleVoided };
  });
}

// ── checkInAs ──
const CHECKIN_IN = z.object({ unitId: AS_ID, code: z.string().trim().min(1).max(64), eventId: AS_ID.optional() }).strict();
const isoOrNull = (d: Date | null | undefined) => (d ? d.toISOString() : null);
/** K1.2 a3-2 (D10) ▸ ผลขยายของ checkInAs */
export type CheckInAsResult =
  | { ok: true; admission: { code: string; typeName: string; buyerName: string; eventName: string; entries: number; maxEntries: number; validTo: string | null } }
  | (Exclude<CheckInResult, { ok: true }> & { admission?: { validFrom: string | null; validTo: string | null; entries: number; maxEntries: number; firstCheckedInAt: string | null } });
/** เช็กอิน (ticket.checkin.scan) = แกนเดียวกับ checkIn + userId ผู้สแกน · K1.2 a3-2: ผลขยาย D10 (สำเร็จ: entries/maxEntries/validTo · ล้มที่มีตั๋ว: ช่วงใช้ได้/entries/ครั้งแรก) · ไม่ audit (OC-7) */
export async function checkInAs(ctx: TicketScreenCtx, input: unknown): Promise<CheckInAsResult | AsFail> {
  const g = await asGate(ctx, input, ["ticket.checkin.scan"]);
  if (isAsFail(g)) return g;
  const p = CHECKIN_IN.safeParse(input);
  if (!p.success) return invalidOf(p.error);
  const out = await checkInCore(g.c, p.data.code, { eventId: p.data.eventId, userId: g.actorUserId }, prisma);
  if (out.result.ok) {
    const d = out.done ?? { entries: 0, maxEntries: 1, validTo: null };
    return { ok: true, admission: { ...out.result.admission, entries: d.entries, maxEntries: d.maxEntries, validTo: isoOrNull(d.validTo) } };
  }
  if (!out.info) return out.result;
  const i = out.info;
  return { ...out.result, admission: { validFrom: isoOrNull(i.validFrom), validTo: isoOrNull(i.validTo), entries: i.entries, maxEntries: i.maxEntries, firstCheckedInAt: isoOrNull(i.firstCheckedInAt) } };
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
  data: { tenantId: string; unitId: string; eventId: string; orderId: string; ticketTypeId: string; priceSatang: number; sessionId?: string | null; validFrom?: Date; validTo?: Date; maxEntries?: number },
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

// ───────── K1.3 a1 ▸ รับเงินตั๋วออนไลน์: tender จากผู้เรียก + แปลง hold หลังจบบล็อก POS (B1 · B2 · m3) ─────────
export type MarkPaidOpts = { tender?: "PROMPTPAY"; slip?: MarkPaidSlip };
/** K1.3 c1 ▸ สลิปที่เป็นผู้จ่าย (ผู้ส่ง: ticket/slip.onTicketSlipApproved เท่านั้น) ⇒ หลักฐาน audit ในธุรกรรม claim · ถอย claim ⇒ audit ถอยในธุรกรรมถอย · ไม่ส่ง ⇒ พฤติกรรมเดิม ◂ */
export type MarkPaidSlip = { slipId: string; amountSatang: number };
export const PAID_BY_SLIP_AUDIT = "ticket.order.paidBySlip";
export const PAID_BY_SLIP_REVERTED_AUDIT = "ticket.order.paidBySlip.reverted";
const PUBLIC_HOLD_CHANNELS = ["WEB", "LIFF", "EMBED"];
/** ออเดอร์ต้นทาง PUBLIC = hold ที่ผูกมีช่องทาง WEB/LIFF/EMBED และคีย์ที่เก็บขึ้นต้น pu: (si.storedKey ของ PUBLIC) · อ่านไม่ล็อก */
async function publicOriginOf(c: Ctx, orderId: string): Promise<boolean> {
  const rows = await prisma.$queryRaw<{ x: number }[]>`
    SELECT 1 AS "x" FROM "TicketOrder" o JOIN "TicketHold" h ON h."id" = o."holdId" AND h."tenantId" = o."tenantId" AND h."unitId" = o."unitId"
     WHERE o."id" = ${orderId} AND o."tenantId" = ${c.tenantId} AND o."unitId" = ${c.unitId}
       AND h."channel" = ANY(${PUBLIC_HOLD_CHANNELS}::text[]) AND h."idempotencyKey" LIKE 'pu:%'`;
  return rows.length > 0;
}
/**
 * แปลง hold ของออเดอร์ที่จ่ายแล้ว (ธุรกรรมแยก · เรียกหลังจบบล็อก POS เท่านั้น): 1a → ensureStarRowsTx → 1b (กลุ่มของ hold) → 1b′ (FOR SHARE) →
 *   2a CAS hold ACTIVE→CONVERTED เฉพาะเมื่อออเดอร์ยัง PAID (EXISTS ในคำสั่งเดียว) → held→sold ตามบรรทัดที่ RETURNING · 0 แถว = no-op (ตัวกวาด/ยกเลิกทำไปแล้ว หรือออเดอร์ไม่ PAID)
 *   ไม่ล็อกแถวออเดอร์ · ล้ม ⇒ logOps ไม่ throw (ตัวกวาดแปลงภายหลังเมื่อหมดเวลา · q.expireSessionHoldsTx)
 */
async function convertPaidHoldTx(c: Ctx, orderId: string): Promise<void> {
  try {
    const [h] = await prisma.$queryRaw<{ id: string; sessionId: string; lines: unknown; channel: string }[]>`
      SELECT h."id", h."sessionId", h."lines", h."channel" FROM "TicketOrder" o
        JOIN "TicketHold" h ON h."id" = o."holdId" AND h."tenantId" = o."tenantId" AND h."unitId" = o."unitId"
       WHERE o."id" = ${orderId} AND o."tenantId" = ${c.tenantId} AND o."unitId" = ${c.unitId} AND h."status" = 'ACTIVE'`;
    if (!h) return;
    const group = groupOfHoldChannel(h.channel);
    const typeIds = [...new Set(holdLinesOf(h.lines).map((l) => l.ticketTypeId))];
    await prisma.$transaction(async (raw) => {
      const tx = raw as unknown as QuotaTx;
      await tx.$executeRaw`SET LOCAL lock_timeout = '5s'`;
      const [s] = await lockSessionsTx(tx, c, [h.sessionId]);
      if (!s) return;
      await ensureStarRowsTx(tx, c, h.sessionId, typeIds);
      const rows = await lockQuotaRowsTx(tx, c, h.sessionId, typeIds, [group]);
      await lockTypesTx(tx, c, typeIds);
      const done = await tx.$queryRaw<{ lines: unknown }[]>`
        UPDATE "TicketHold" SET "status" = 'CONVERTED', "releasedReason" = NULL, "updatedAt" = now()
         WHERE "id" = ${h.id} AND "tenantId" = ${c.tenantId} AND "unitId" = ${c.unitId} AND "status" = 'ACTIVE'
           AND EXISTS (SELECT 1 FROM "TicketOrder" o WHERE o."id" = ${orderId} AND o."tenantId" = ${c.tenantId} AND o."unitId" = ${c.unitId} AND o."status" = 'PAID')
        RETURNING "lines"`;
      if (!done.length) return;
      await applyHoldLinesTx(tx, c, h.sessionId, rows, holdLinesOf(done[0].lines), "CONVERT", group);
    }, E_TX_OPTS);
  } catch (e) {
    await logOps("ERROR", "ticket.markPaid", "แปลงที่ถือหลังรับเงินไม่สำเร็จ — ตัวกวาดจะแปลงเมื่อหมดเวลา", { tenantId: c.tenantId, detail: `${orderId} ${e instanceof Error ? e.message : String(e)}` }).catch(() => undefined);
  }
}

/** K1.3 a1 r1 (M-1 · m-3) ▸ ผูก Party ของออเดอร์ต้นทาง PUBLIC หลัง claim (เงื่อนไข status PAID ∧ partyId ว่าง) · คืน partyId ที่ผูกเอง · ล้มทุกชนิด ⇒ logOps WARN (id ล้วน) คืน null */
async function linkPublicPartyAfterClaim(c: Ctx, orderId: string, o: { holdId: string | null; buyerName: string | null; buyerPhone: string | null }): Promise<string | null> {
  try {
    if (!o.holdId || normalizePartyPhone(o.buyerPhone).length < 9 || !(await publicOriginOf(c, orderId))) return null;
    const partyId = await safeFindOrCreate(c.tenantId, { name: o.buyerName?.trim() || "ลูกค้าไม่ระบุชื่อ", phone: o.buyerPhone });
    if (!partyId) return null;
    const r = await prisma.ticketOrder.updateMany({ where: { id: orderId, tenantId: c.tenantId, unitId: c.unitId, partyId: null, status: "PAID" }, data: { partyId } });
    return r.count > 0 ? partyId : null;
  } catch (e) {
    await logOps("WARN", "ticket.markPaid", "ผูก Party ของออเดอร์ตั๋วออนไลน์ไม่สำเร็จ — ปล่อยว่าง", { tenantId: c.tenantId, detail: `${orderId} ${e instanceof Error ? e.name : "error"}` }).catch(() => undefined);
    return null;
  }
}
/** K1.3 a1 r1 (m-2) ▸ ล้าง partyId ที่คำเรียกนี้ผูกเอง เมื่อออเดอร์ไม่ใช่ PAID แล้ว (ถอย/ยกเลิกแทรก) · ไม่ throw */
async function unlinkPartyIfNotPaid(c: Ctx, orderId: string, partyId: string): Promise<void> {
  try {
    await prisma.ticketOrder.updateMany({ where: { id: orderId, tenantId: c.tenantId, unitId: c.unitId, partyId, status: { not: "PAID" } }, data: { partyId: null } });
  } catch (e) {
    await logOps("WARN", "ticket.markPaid", "ล้าง Party ของออเดอร์ที่ไม่จบ PAID ไม่สำเร็จ", { tenantId: c.tenantId, detail: `${orderId} ${e instanceof Error ? e.name : "error"}` }).catch(() => undefined);
  }
}
/** K1.3 a1 r1 (m-4) ▸ ถอย PAID → PENDING เฉพาะเมื่อไม่มี hold หรือ hold ยัง ACTIVE · ล็อกแถว hold (2a) ก่อนเขียนออเดอร์ (2b) · คืนจำนวนแถวที่ถอย */
async function revertClaimIfHoldActive(c: Ctx, orderId: string, slip?: MarkPaidSlip): Promise<number> {
  return prisma.$transaction(async (raw) => {
    const tx = raw as unknown as QuotaTx;
    await tx.$queryRaw`
      SELECT h."id" FROM "TicketOrder" o JOIN "TicketHold" h ON h."id" = o."holdId" AND h."tenantId" = o."tenantId" AND h."unitId" = o."unitId"
       WHERE o."id" = ${orderId} AND o."tenantId" = ${c.tenantId} AND o."unitId" = ${c.unitId} FOR UPDATE OF h`;
    const back = await tx.$executeRaw`
      UPDATE "TicketOrder" o SET "status" = 'PENDING', "paidAt" = NULL, "updatedAt" = now()
       WHERE o."id" = ${orderId} AND o."tenantId" = ${c.tenantId} AND o."unitId" = ${c.unitId} AND o."status" = 'PAID'
         AND (o."holdId" IS NULL OR EXISTS (SELECT 1 FROM "TicketHold" h WHERE h."id" = o."holdId" AND h."tenantId" = o."tenantId" AND h."status" = 'ACTIVE'))`;
    if (back > 0 && slip) await auditTx(tx, c, null, PAID_BY_SLIP_REVERTED_AUDIT, "TicketOrder", orderId, { orderId, slipId: slip.slipId }); // K1.3 c1 ◂
    return back;
  }, E_TX_OPTS);
}

// ยืนยันชำระเงิน (P1 = mark paid ด้วยมือ)
// K1.3 a1 ▸ opts.tender "PROMPTPAY" (เฉพาะผู้ส่ง: markPaidAs ต้นทาง PUBLIC · สลิป c) ⇒ บิล PROMPTPAY + shiftId null (ทางนอกกะเดิมของ POS) · ไม่ส่ง ⇒ CASH ไม่ส่ง shiftId (เดิมทุกไบต์) ◂
export async function markPaid(ctx: Ctx, orderId: string, out?: { claimed: boolean }, opts?: MarkPaidOpts) { // K1.2h ▸ out.claimed = คำขอนี้เป็นผู้เปลี่ยน PENDING→PAID (ผู้ชนะ) ◂
  const promptpay = opts?.tender === "PROMPTPAY";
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
    // K1.3 c1 r1 (M8) ▸ ทางสลิปเท่านั้น: งาน/รอบถูกยกเลิกระหว่างรอแถวออเดอร์ ⇒ ย้อน claim (ผู้เรียกอ่านซ้ำได้ EVENT_CANCELLED) ·
    //   อ่านธรรมดาไม่ล็อก — ล็อกรอบหลังแถวออเดอร์สวนลำดับ 1a → 2b ของทางยกเลิก ◂
    if (opts?.slip) {
      const [off] = await tx.$queryRaw<{ x: number }[]>`
        SELECT 1 AS "x" FROM "TicketOrder" o JOIN "TicketEvent" e ON e."id" = o."eventId" AND e."tenantId" = o."tenantId"
          LEFT JOIN "TicketSession" s ON s."id" = o."sessionId" AND s."tenantId" = o."tenantId"
         WHERE o."id" = ${orderId} AND o."tenantId" = ${ctx.tenantId} AND (e."status"::text = 'CANCELLED' OR s."status" = 'CANCELLED')`;
      if (off) throw new Error("TICKET_EVENT_CANCELLED");
    }
    await emitOutbox(tx, {
      tenantId: ctx.tenantId,
      unitId: ctx.unitId,
      type: "ticket.order.paid",
      idempotencyKey: `ticket.order.paid#${orderId}`,
      payload: { orderId, unitId: ctx.unitId, partyId: order.partyId, eventId: order.eventId, totalSatang: order.totalSatang },
    });
    // K1.3 c1 (B-2) ▸ หลักฐาน "สลิปใบนี้เป็นผู้จ่าย" ต้องเกิดพร้อม claim — event สลิปถูกส่งซ้ำได้เสมอ ถ้าไม่มีหลักฐานจะฟ้องจ่ายซ้ำผิด ๆ ◂
    if (opts?.slip) {
      const { slipId, amountSatang } = opts.slip;
      await auditTx(tx as unknown as QuotaTx, ctx, null, PAID_BY_SLIP_AUDIT, "TicketOrder", orderId, { orderId, slipId, amountSatang, totalSatang: order.totalSatang, overSatang: Math.max(0, amountSatang - order.totalSatang) });
    }
    return true;
  });
  if (!paidNow) return; // แพ้แข่ง (อีกคนเพิ่งยืนยันไปแล้ว) — งานเส้นเงินเป็นของผู้ชนะ
  if (out) out.claimed = true;
  // ◂ CRM C2.9
  // K1.3 a1 r1 (M-1 · m-3) ▸ ออเดอร์ต้นทาง PUBLIC: ผูก Party ทันทีหลัง claim ก่อน createSale (POS ระบายคิว outbox เองหลัง commit ⇒ ตัวรับ CRM ต้องเห็น partyId) · ไม่ throw ◂
  const linkedParty = await linkPublicPartyAfterClaim(ctx, orderId, order);
  // K1.3 a1 r1 (m-2) ▸ ออเดอร์ไม่จบ PAID (ถอยเป็น PENDING / ยกเลิกแทรก) ⇒ ล้าง partyId ที่คำเรียกนี้ผูกเอง ◂
  const unlinkIfNotPaid = async () => { if (linkedParty) await unlinkPartyIfNotPaid(ctx, orderId, linkedParty); };
  // K1.3 a1 ▸ หลังจบบล็อก POS (ไม่ผูก POS / สำเร็จ / โยนแต่มีบิลแล้ว): แปลง hold (ไม่ throw) ◂
  const afterPaid = async () => {
    await convertPaidHoldTx(ctx, orderId);
    await unlinkIfNotPaid();
  };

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
        payMethods: [{ type: promptpay ? "PROMPTPAY" : "CASH", amountSatang: order.totalSatang }],
        ...(promptpay ? { shiftId: null } : {}), // K1.3 a1 (M9) ▸ PROMPTPAY = นอกกะ (pos/order.ts:704 :1080) · CASH ไม่ส่ง shiftId (เดิม) ◂
      });
    } catch (e) {
      // POS P5.1 ▸ MA5 (F5): createSale ล้ม (เช่น SHIFT_REQUIRED) และไม่มีบิลของคีย์นี้จริง ⇒ คืน claim PAID → PENDING (แบบคลินิก) ให้ลองซ้ำได้ ·
      //   event ของ claim ที่ยิงไปแล้วคงอยู่ (คีย์เดิม · ลองซ้ำไม่ยิงซ้ำ) ◂
      if ((await pos.saleStatusByKey(ctx.tenantId, saleKey)) === null) {
        // K1.3 a1 r1 (m-4) ▸ ถอยเฉพาะเมื่อ hold ของออเดอร์ยัง ACTIVE (หรือไม่มี hold · H-7 เดิม) — ล็อก hold ก่อนออเดอร์ (2a → 2b แบบตัวกวาด) ·
        //   ตัวกวาดแปลง hold ไปแล้ว ⇒ คง PAID (ผู้เรียกได้ UNCERTAIN) ไม่ให้เกิด PENDING + CONVERTED ◂
        const back = await revertClaimIfHoldActive(ctx, orderId, opts?.slip);
        if (out && back > 0) out.claimed = false; // K1.2h ▸ คืน claim แล้ว — ผู้กดรายถัดไปเป็นผู้ชนะใหม่ได้ ◂
        if (back === 0 && (await prisma.ticketOrder.findFirst({ where: { id: orderId, tenantId: ctx.tenantId, unitId: ctx.unitId }, select: { status: true } }))?.status === "PAID") {
          await logOps("ERROR", "ticket.markPaid", "POS ล้มไม่มีบิล แต่ที่ถือแปลงไปแล้ว — คงสถานะ PAID (ไม่แน่ใจ) ตรวจรับเงิน/ออกบิลด้วยมือ", { tenantId: ctx.tenantId, detail: `${orderId} ${saleKey}` }).catch(() => undefined);
        }
        await unlinkIfNotPaid();
        // K1.3 a1 (B1) ▸ ไม่มีบิล ⇒ ไม่แปลง (hold ACTIVE · ตัวกวาดยกเลิกได้) ◂
      } else {
        await afterPaid(); // K1.3 a1 (B1) ▸ POS โยนแต่มีบิลแล้ว ⇒ แปลงก่อน rethrow (CAS ตัดสินด้วย EXISTS order PAID) ◂
      }
      throw e;
    }
    // POS P5.1 ▸ MA7 (F7): ยกเลิก/คืนเงินแทรกระหว่าง claim กับ createSale (cancelOrder ยังไม่เห็นบิล) ⇒ อ่านสถานะออเดอร์ซ้ำ ไม่ใช่ PAID แล้ว = void บิลนี้ ◂
    const after = await prisma.ticketOrder.findFirst({ where: { id: orderId, tenantId: ctx.tenantId, unitId: ctx.unitId }, select: { status: true } });
    if (after?.status !== "PAID" && sale.status !== "VOIDED") {
      try {
        await pos.voidSale(ctx.tenantId, ctx.unitId, sale.saleId);
      } catch (e) {
        if ((await pos.saleStatusByKey(ctx.tenantId, saleKey)) !== "VOIDED") { await unlinkIfNotPaid(); throw e; } // cancelOrder void ไปพร้อมกันแล้ว = จบ
      }
    }
  }
  await afterPaid(); // K1.3 a1 (B1) ▸ ไม่ผูก POS ⇒ หลัง claim · POS สำเร็จ ⇒ หลังตรวจ void แทรก ◂
}

/**
 * K1.3 a1 ▸ ลูกค้ายกเลิกออเดอร์ค้างจ่ายของตัวเอง (public-buy.cancelPublicOrder) = แกนยกเลิกเดิม onlyPending · lock_timeout 5s ·
 *   hold.releasedReason = "public.cancel" (ตัวอ่าน cancelReason SELF) · คืน {cancelled} — PAID/ยกเลิกไปแล้ว ⇒ cancelled false (ไม่เขียน) ◂
 */
export async function cancelPendingOrderByBuyer(ctx: Ctx, orderId: string): Promise<{ cancelled: boolean }> {
  const r = await cancelOrderCore(ctx, orderId, prisma, { onlyPending: true, lockTimeout: true, holdReason: PUBLIC_CANCEL_REASON });
  return { cancelled: r.cancelled };
}
export const PUBLIC_CANCEL_REASON = "public.cancel";

// ยกเลิกออเดอร์ → คืนโควตา + void ตั๋วทุกใบ + กลับเส้นเงินถ้าเคยจ่ายแล้ว
// mirror ของ shop.refundOrder / restaurant.voidCheckout: claim อะตอมมิก + คืนโควตา/void ตั๋ว "ใน tx",
//   แล้วค่อยกลับเส้นเงิน (pos.voidSale เปิด tx ของตัวเอง) "นอก tx" → ไม่ nested tx
// idempotent: cancel ซ้ำ → claim.count=0 → ไม่ทำซ้ำ ไม่กลับบัญชีเบิ้ล
export async function cancelOrder(ctx: Ctx, orderId: string, client: Client = prisma) {
  await cancelOrderCore(ctx, orderId, client); // K1.2 a3-0 ▸ แกนเดียวกับ cancelOrderAs · คืน void เหมือนเดิม ◂
}

/**
 * K1.2 a3-0 ▸ แกนของ cancelOrder (พฤติกรรมเดิมทุกขั้น) · คืน {cancelled, wasPaid} ·
 *   opts.inTx = งานเพิ่มในธุรกรรมเดียวกับการยกเลิก (audit ของตัวห่อ · เฉพาะเมื่อยกเลิกสำเร็จ) · opts.lockTimeout = SET LOCAL lock_timeout 5s ◂
 */
async function cancelOrderCore(
  ctx: Ctx,
  orderId: string,
  client: Client = prisma,
  opts: { inTx?: (tx: QuotaTx, r: { wasPaid: boolean }) => Promise<void>; lockTimeout?: boolean; onlyPending?: boolean; holdReason?: string } = {},
): Promise<{ cancelled: boolean; wasPaid: boolean }> {
  const ownsTx = "$transaction" in client && typeof (client as PrismaClient).$transaction === "function";

  // 1) คืนโควตา + void ตั๋ว + set CANCELLED (อะตอมมิกใน tx) → จับว่า "เคย PAID" ไว้กลับเส้นเงินต่อ
  // TRIPS K1.1 ▸ ตัวนับใหม่ (ticket/quota.ts cancelOrderInTx · มติ 2.8): อ่านไม่ล็อก → 1a → 1b → 1b′ → อ่านสถานะซ้ำ →
  //   2a hold ACTIVE ⇒ RELEASED + คืน held · ไม่งั้นคืน sold ตามตั๋วไม่ VOID ต่อประเภท → 2b claim (CAS) → void ตั๋ว ◂
  const outcome = await withTx(client, async (tx): Promise<{ cancelled: boolean; wasPaid: boolean }> => {
    if (opts.lockTimeout) await (tx as unknown as QuotaTx).$executeRaw`SET LOCAL lock_timeout = '5s'`;
    const r = await cancelOrderInTx(tx as unknown as QuotaTx, ctx, orderId, { now: new Date(), onlyPending: opts.onlyPending === true, reason: opts.holdReason ?? "CANCELLED" });
    if (r.cancelled && opts.inTx) await opts.inTx(tx as unknown as QuotaTx, { wasPaid: r.wasPaid });
    return { cancelled: r.cancelled, wasPaid: r.wasPaid };
  });

  if (!outcome.cancelled) return outcome; // ยกเลิกไปแล้ว/แพ้แข่ง → จบ (idempotent)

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
  return outcome;
}

// ─────────────────────────── Check-in ───────────────────────────

export type CheckInResult =
  | { ok: true; admission: { code: string; typeName: string; buyerName: string; eventName: string } }
  | { ok: false; reason: string; code: "NOT_FOUND" | "ALREADY" | "VOID" | "UNPAID" | "WRONG_EVENT" | "NOT_YET" | "EXPIRED" | "EVENT_CANCELLED" }; // K1.2 a3-2 ▸ NOT_YET EXPIRED เกิดได้เฉพาะตั๋วที่มี validFrom/validTo ◂ · K1.2h ▸ EVENT_CANCELLED = งาน/รอบถูกยกเลิก ◂

/** K1.2 a3-2 ▸ ข้อมูลตั๋วสำหรับผลขยายของ checkInAs (D10 · ไม่มี "เข้าครั้งล่าสุด" QA3-3) ◂ */
type AdmInfo = { validFrom: Date | null; validTo: Date | null; entries: number; maxEntries: number; firstCheckedInAt: Date | null };
type CheckInCore = { result: CheckInResult; info: AdmInfo | null; done: { entries: number; maxEntries: number; validTo: Date | null } | null };

// เช็คอินด้วย code — K1.2 a3-2 ▸ เข้าซ้ำได้ถึง maxEntries · แก่นคำสั่งเดียวอะตอม (ใบ §8.2.5) · รูปผลเดิมทุกไบต์ ◂
export async function checkIn(
  ctx: Ctx,
  code: string,
  opts: { eventId?: string; userId?: string; now?: Date } = {}, // K1.2 a3-2 (OC-5) ▸ now ตัวเสริม (ค่าเริ่ม new Date() · ผู้เรียกจริงไม่ส่ง) ◂
  client: Client = prisma,
): Promise<CheckInResult> {
  return (await checkInCore(ctx, code, opts, client)).result;
}

/**
 * K1.2 a3-2 ▸ แกนเช็กอิน: ทางอ่านก่อนเดิม (NOT_FOUND · WRONG_EVENT · VOID · CHECKED_IN ⇒ ALREADY · ไม่ PAID ⇒ UNPAID · ข้อความเดิม) — ใช้ออกเร็วเท่านั้น ·
 *   ตัวตัดสิน = UPDATE คำสั่งเดียว เงื่อนไขทั้งหมดใน WHERE (VALID · entries < maxEntries · ช่วงใช้ได้ปลายเปิด · ออเดอร์ PAID) + RETURNING ·
 *   0 แถว ⇒ อ่านซ้ำแล้วจัด: VOID ⇒ VOID · ไม่ PAID ⇒ UNPAID · validFrom > now ⇒ NOT_YET · now ≥ validTo ⇒ EXPIRED · อื่น (ผู้แพ้แข่ง) ⇒ ALREADY
 *   (maxEntries 1 = ข้อความเดิม "ตั๋วนี้เพิ่งถูกเช็คอินไปแล้ว" · > 1 = "ใช้ครบ n ครั้งแล้ว") · checkedInAt/checkedInBy = ครั้งแรก · ไม่เขียน audit/outbox (OC-7)
 *   ล็อก: แถว TicketAdmission แถวเดียว · ออเดอร์อ่านใน EXISTS ไม่ล็อก ⇒ ∥ cancelOrder/markPaid ไม่มีวง ◂
 */
async function checkInCore(ctx: Ctx, code: string, opts: { eventId?: string; userId?: string; now?: Date }, client: Client): Promise<CheckInCore> {
  const clean = code.trim().toUpperCase();
  if (!clean) return { result: { ok: false, reason: "กรุณากรอกรหัสตั๋ว", code: "NOT_FOUND" }, info: null, done: null };

  return withTx(client, async (tx): Promise<CheckInCore> => {
    const adm = await tx.ticketAdmission.findFirst({
      where: { unitId: ctx.unitId, tenantId: ctx.tenantId, code: clean },
      include: { ticketType: true, event: true, order: true },
    });
    if (!adm) return { result: { ok: false, reason: "ไม่พบตั๋วรหัสนี้", code: "NOT_FOUND" }, info: null, done: null };
    const info: AdmInfo = { validFrom: adm.validFrom, validTo: adm.validTo, entries: adm.entries, maxEntries: adm.maxEntries, firstCheckedInAt: adm.checkedInAt };
    const failWith = (reason: string, c: Exclude<CheckInResult, { ok: true }>["code"], i: AdmInfo = info): CheckInCore => ({ result: { ok: false, reason, code: c }, info: i, done: null });
    if (opts.eventId && adm.eventId !== opts.eventId) return failWith(`ตั๋วนี้เป็นของงาน "${adm.event.name}"`, "WRONG_EVENT");
    if (adm.status === "VOID") return failWith("ตั๋วนี้ถูกยกเลิกแล้ว", "VOID");
    // K1.2h (ข้อพบนักล่า 2) ▸ งานหรือรอบถูกยกเลิก ⇒ ไม่ให้เข้า (ไม่เพิ่ม entries) ◂
    const sessCancelled = adm.sessionId
      ? (await (tx as unknown as QuotaTx).$queryRaw<{ x: number }[]>`SELECT 1 AS "x" FROM "TicketSession" WHERE "id" = ${adm.sessionId} AND "tenantId" = ${ctx.tenantId} AND "status" = 'CANCELLED'`).length > 0
      : false;
    if (adm.event.status === "CANCELLED" || sessCancelled) return failWith("งานนี้ยกเลิกแล้ว ไม่ให้เข้า — ติดต่อลูกค้าเรื่องคืนเงิน", "EVENT_CANCELLED");
    if (adm.status === "CHECKED_IN") {
      const t = adm.checkedInAt
        ? adm.checkedInAt.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" })
        : "";
      return failWith(`ตั๋วนี้เช็คอินไปแล้ว ${t}`.trim(), "ALREADY");
    }
    if (adm.order.status !== "PAID") return failWith("ออเดอร์นี้ยังไม่ชำระเงิน", "UNPAID");

    // แก่นอะตอม (คำสั่งเดียว · เวลา ${iso}::timestamp แบบตัวกวาด · MINOR-4 · PAID ใน WHERE MINOR-5)
    const now = opts.now instanceof Date && Number.isFinite(opts.now.getTime()) ? opts.now : new Date();
    const iso = now.toISOString();
    const q = tx as unknown as QuotaTx;
    const upd = await q.$queryRaw<{ entries: number; maxEntries: number; validTo: Date | null }[]>`
      UPDATE "TicketAdmission" a
         SET "entries" = a."entries" + 1,
             "status" = (CASE WHEN a."entries" + 1 >= a."maxEntries" THEN 'CHECKED_IN' ELSE 'VALID' END)::"TicketAdmissionStatus",
             "checkedInAt" = COALESCE(a."checkedInAt", ${iso}::timestamp),
             "checkedInBy" = COALESCE(a."checkedInBy", ${opts.userId ?? null}::text),
             "updatedAt" = ${iso}::timestamp
       WHERE a."id" = ${adm.id} AND a."tenantId" = ${ctx.tenantId} AND a."unitId" = ${ctx.unitId}
         AND a."status" = 'VALID' AND a."entries" < a."maxEntries"
         AND (a."validFrom" IS NULL OR a."validFrom" <= ${iso}::timestamp)
         AND (a."validTo" IS NULL OR ${iso}::timestamp < a."validTo")
         AND EXISTS (SELECT 1 FROM "TicketOrder" o WHERE o."id" = a."orderId" AND o."tenantId" = a."tenantId" AND o."status" = 'PAID')
      RETURNING a."entries", a."maxEntries", a."validTo"`;
    const done = upd[0];
    if (done) {
      return {
        result: { ok: true, admission: { code: adm.code, typeName: adm.ticketType.name, buyerName: adm.order.buyerName, eventName: adm.event.name } },
        info,
        done: { entries: Number(done.entries), maxEntries: Number(done.maxEntries), validTo: done.validTo },
      };
    }
    // 0 แถว ⇒ อ่านซ้ำ (หลังผู้ถือแถวก่อนหน้า commit) แล้วจัดเหตุ
    const [r] = await q.$queryRaw<{ status: string; entries: number; maxEntries: number; validFrom: Date | null; validTo: Date | null; checkedInAt: Date | null; orderStatus: string | null }[]>`
      SELECT a."status"::text AS "status", a."entries", a."maxEntries", a."validFrom", a."validTo", a."checkedInAt",
             (SELECT o."status"::text FROM "TicketOrder" o WHERE o."id" = a."orderId" AND o."tenantId" = a."tenantId") AS "orderStatus"
        FROM "TicketAdmission" a WHERE a."id" = ${adm.id} AND a."tenantId" = ${ctx.tenantId} AND a."unitId" = ${ctx.unitId}`;
    if (!r) return { result: { ok: false, reason: "ไม่พบตั๋วรหัสนี้", code: "NOT_FOUND" }, info: null, done: null };
    const now2: AdmInfo = { validFrom: r.validFrom, validTo: r.validTo, entries: Number(r.entries), maxEntries: Number(r.maxEntries), firstCheckedInAt: r.checkedInAt };
    if (r.status === "VOID") return failWith("ตั๋วนี้ถูกยกเลิกแล้ว", "VOID", now2);
    if (r.orderStatus !== "PAID") return failWith("ออเดอร์นี้ยังไม่ชำระเงิน", "UNPAID", now2);
    if (r.validFrom && r.validFrom.getTime() > now.getTime()) return failWith("ตั๋วนี้ยังไม่ถึงวันใช้งาน", "NOT_YET", now2);
    if (r.validTo && now.getTime() >= r.validTo.getTime()) return failWith("ตั๋วนี้หมดอายุแล้ว", "EXPIRED", now2);
    return failWith(now2.maxEntries > 1 ? `ใช้ครบ ${now2.maxEntries} ครั้งแล้ว` : "ตั๋วนี้เพิ่งถูกเช็คอินไปแล้ว", "ALREADY", now2);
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
      const c = totals.get(t.id) ?? { quota: t.quota, sold: 0, held: 0 }; // K1.2 a4 ▸ ไม่อ่านสำเนา (starTotalsTx คืนทุกประเภทอยู่แล้ว) ◂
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
