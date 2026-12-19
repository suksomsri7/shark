// ─────────────────────────────────────────────────────────────
// ticket/sessions.ts — คำสั่งฝั่งร้านของรอบ/โควตา (K1.2) · a1: setChannelQuota · a2: createSessions · updateSession · setSessionStatus ·
//   setSessionCapacity · setTypeQuota · setTypeDefaultQuota · setChannelQuotaAs
// ใบ ledger/trips-briefs/K1.2-current.md §4 (a1) · §8.1.1–§8.1.5 (a2) + มติผู้คุมรอบ 3–5 · CC §D.0 §D.1 (8) §D.5
//
// 🔴 ความหมายของแถวช่องทาง = เพดาน ไม่ใช่การกันที่ (มติรอบ 1 ข้อ 3) · ผลรวม % เกิน 100 ได้
// 🔴 คำสั่ง a2 รับ ctx {tenantId, actorUserId} + input.unitId → ticketUnitGate (ไม่ผ่าน ⇒ NOT_FOUND) → สิทธิ์ (ไม่ผ่าน ⇒ FORBIDDEN {action} · ไม่เขียน · ไม่ audit)
//    → ค่าตั้ง/แตกช่องเวลา "ก่อน" เปิดธุรกรรม → ธุรกรรม (SET LOCAL lock_timeout 5s · 55P03 ⇒ BUSY) → **E (FOR NO KEY UPDATE) ก่อนเสมอ** → 1a เรียง id → …
//    ผลปฏิเสธใดในธุรกรรม = throw Stop ⇒ ย้อนทั้งธุรกรรม (ทั้งหมดหรือไม่ทำเลย · audit หายตาม) · ไม่ throw ต่อผู้เรียก (ข้อผิดพลาดไม่คาดคิด throw ได้)
// 🔴 setChannelQuota (a1 · หน้าตาเดิม) และ setChannelQuotaAs ใช้แกนเดียว setChannelQuotaInTx · ไม่ขอ E (1a → 1b → 1b′)
// 🔴 แถวใหม่นับยอดด้วยฟังก์ชัน SQL ticket_v2_i1 / ticket_v2_i1c (ที่เดียวของสูตร) · audit ในธุรกรรมเดียว (ไม่มีชื่อ/เบอร์)
// 🔴 ไม่ import prisma ดิบ (tenantDb) · SQL ดิบทุกคำสั่งมี "tenantId" + "unitId"
// ─────────────────────────────────────────────────────────────
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import { resolveSettings } from "@/lib/core/settings";
import { isGateFail, ticketUnitGate, type TicketScreenCtx } from "./gate";
import {
  OPEN_DATED_KEY,
  QUOTA_GROUPS,
  SALE_MODE_OPEN_DATED,
  copyResyncTx,
  ensureStarRowsManyTx,
  ensureStarRowsTx,
  eventSaleStateTx,
  isLockTimeoutError,
  lockSessionsTx,
  lockStarRowsTx,
  lockTypesTx,
  newId,
  openDatedOf,
  readTypesTx,
  sessionsOfEventTx,
  type Gate,
  type SessionRow,
  type Tx,
} from "./quota";

export type ChannelQuotaRow = { id: string; sessionId: string; ticketTypeId: string | null; channel: string; quota: number; sold: number; held: number };
export type SetChannelQuotaResult =
  | { ok: true; row: ChannelQuotaRow | null }
  | { ok: false; code: "NOT_FOUND" | "VALIDATION" | "QUOTA_BELOW_SOLD" | "BUSY"; reason?: string; details?: Record<string, unknown> };
/** ผลล้มกลางของคำสั่ง a2 (§8.1.2) */
export type TicketCmdFail = { ok: false; code: string; reason: string; details?: Record<string, unknown> };

const ID = z.string().trim().min(1).max(128);
const INPUT = z
  .object({
    sessionId: ID,
    ticketTypeId: ID.nullable(),
    channel: z.enum(QUOTA_GROUPS),
    quota: z.number().int().min(0).max(1_000_000).nullable(),
  })
  .strict();
const CTX = z.object({ tenantId: ID, unitId: ID });

const REASON_TH: Record<string, string> = {
  SESSION_CANCELLED: "รอบนี้ถูกยกเลิกแล้ว ตั้งโควตาไม่ได้",
  TYPE_NOT_IN_EVENT: "ประเภทตั๋วไม่ใช่ของงานนี้",
  QUOTA_BELOW_SOLD: "โควตาต่ำกว่าที่ขายและถือไว้แล้ว",
  BUSY: "ระบบกำลังทำรายการของรอบนี้อยู่ กรุณาลองใหม่อีกครั้ง",
  NOT_FOUND: "ไม่พบรอบนี้",
  INVALID: "ข้อมูลไม่ถูกต้อง",
};
class Stop extends Error {
  constructor(readonly result: TicketCmdFail) {
    super("STOP");
  }
}
const stop = (code: string, reason: string, details?: Record<string, unknown>): never => {
  throw new Stop({ ok: false, code, reason, ...(details ? { details } : {}) });
};
const TX_OPTS = { maxWait: 20_000, timeout: 60_000 } as const;
const iso = (d: Date | string | null | undefined) => (d === null || d === undefined ? null : new Date(d).toISOString());

// ═══════════════════════ setChannelQuota (a1) · แกน setChannelQuotaInTx (a2 · MINOR-9) ═══════════════════════
/** แกน: 1a รอบ → (สร้าง (type,"*")) → 1b แถว → 1b′ (เมื่อเพิ่งสร้างแถว) → เขียน · ผลปฏิเสธ = throw Stop */
async function setChannelQuotaInTx(tx: Tx, g: Gate, input: z.infer<typeof INPUT>, opts: { eventOpenGate?: boolean } = {}): Promise<{ row: ChannelQuotaRow | null; session: SessionRow }> {
  const { sessionId, ticketTypeId, channel, quota } = input;
  // ── 1a ──
  const [s] = await lockSessionsTx(tx, g, [sessionId]);
  if (!s) return stop("NOT_FOUND", "NOT_FOUND");
  if (s.status === "CANCELLED") return stop("VALIDATION", "SESSION_CANCELLED");
  if (opts.eventOpenGate) {
    // K1.2 a3-0 (MINOR-11 · setChannelQuotaAs เท่านั้น · a1 คงเดิม): อ่านสถานะอีเวนต์ด้วย SELECT ธรรมดาหลัง 1a (ไม่ขอ E)
    const st = await eventSaleStateTx(tx, g, s.eventId);
    if (!st || st.status === "ENDED" || st.status === "CANCELLED" || st.archivedAt !== null) {
      return stop("EVENT_CLOSED", "EVENT_CLOSED", { status: st?.archivedAt ? "ARCHIVED" : (st?.status ?? null) });
    }
  }
  let created = new Set<string>();
  if (ticketTypeId !== null) {
    const t = (await readTypesTx(tx, g, [ticketTypeId])).get(ticketTypeId);
    if (!t || t.eventId !== s.eventId) return stop("VALIDATION", "TYPE_NOT_IN_EVENT");
    created = await ensureStarRowsTx(tx, g, s.id, [ticketTypeId]);
  }
  // ── 1b ──
  const cur = await tx.$queryRaw<ChannelQuotaRow[]>`
    SELECT "id", "sessionId", "ticketTypeId", "channel", "quota", "sold", "held" FROM "TicketChannelQuota"
     WHERE "sessionId" = ${s.id} AND "ticketTypeId" IS NOT DISTINCT FROM ${ticketTypeId}::text AND "channel" = ${channel}
       AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}
     FOR UPDATE`;
  // ── 1b′ (เมื่อเพิ่งสร้างแถว (type,"*") · สำเนาต้องเท่าตัวนับ · ผลตรวจ B-2) ──
  if (created.size) {
    await lockTypesTx(tx, g, [...created]);
    await copyResyncTx(tx, g, [...created]);
  }
  const have = cur[0];
  if (quota === null) {
    if (have) await tx.$executeRaw`DELETE FROM "TicketChannelQuota" WHERE "id" = ${have.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`;
    return { row: null, session: s };
  }
  if (have) {
    const upd = await tx.$queryRaw<ChannelQuotaRow[]>`
      UPDATE "TicketChannelQuota" SET "quota" = ${quota}, "updatedAt" = now()
       WHERE "id" = ${have.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "sold" + "held" <= ${quota}
      RETURNING "id", "sessionId", "ticketTypeId", "channel", "quota", "sold", "held"`;
    if (!upd[0]) return stop("QUOTA_BELOW_SOLD", "QUOTA_BELOW_SOLD", { sold: Number(have.sold), held: Number(have.held) });
    return { row: normalize(upd[0]), session: s };
  }
  const c = (await tx.$queryRaw<{ sold: number; held: number }[]>`
    SELECT "sold", "held" FROM ticket_v2_i1c(${g.tenantId}, ${g.unitId}, ${s.id}, ${ticketTypeId}, ${channel})`)[0] ?? { sold: 0, held: 0 };
  const sold = Number(c.sold), held = Number(c.held);
  if (sold + held > quota) return stop("QUOTA_BELOW_SOLD", "QUOTA_BELOW_SOLD", { sold, held });
  const ins = await tx.$queryRaw<ChannelQuotaRow[]>`
    INSERT INTO "TicketChannelQuota" ("id", "tenantId", "unitId", "sessionId", "ticketTypeId", "channel", "quota", "sold", "held", "createdAt", "updatedAt")
    VALUES (${newId("tkq_")}, ${g.tenantId}, ${g.unitId}, ${s.id}, ${ticketTypeId}, ${channel}, ${quota}, ${sold}, ${held}, now(), now())
    RETURNING "id", "sessionId", "ticketTypeId", "channel", "quota", "sold", "held"`;
  if (!ins[0]) throw new Error("[ticket/sessions] สร้างแถวโควตาไม่สำเร็จ");
  return { row: normalize(ins[0]), session: s };
}

/**
 * ตั้งเพดานแถวช่องทาง (type|ทุกประเภท, กลุ่ม) ของรอบ — quota null ⇒ ลบแถว (row null) · มีแถว ⇒ UPDATE เมื่อ sold+held ≤ quota ·
 * ไม่มีแถว ⇒ INSERT ด้วยยอด I-1c (ตัวที่ต่ำกว่า sold+held ⇒ QUOTA_BELOW_SOLD {sold, held} ไม่เขียน) · หน้าตา/ผล a1 คงเดิม (ไม่ตรวจสิทธิ์ · ไม่ audit)
 */
export async function setChannelQuota(ctx: { tenantId: string; unitId: string }, input: unknown): Promise<SetChannelQuotaResult> {
  const pc = CTX.safeParse(ctx);
  const p = INPUT.safeParse(input);
  if (!pc.success || !p.success) {
    const fields = p.success ? ["ctx"] : [...new Set(p.error.issues.map((i) => i.path.join(".") || "(root)"))].slice(0, 10);
    return { ok: false, code: "VALIDATION", reason: "INVALID", details: { fields } };
  }
  const g: Gate = { tenantId: pc.data.tenantId, unitId: pc.data.unitId };
  try {
    const r = await tenantDb(g).$transaction(async (raw) => {
      const tx = raw as unknown as Tx;
      await tx.$executeRaw`SET LOCAL lock_timeout = '5s'`;
      return setChannelQuotaInTx(tx, g, p.data);
    }, TX_OPTS);
    return { ok: true, row: r.row };
  } catch (e) {
    if (e instanceof Stop) return e.result as SetChannelQuotaResult;
    if (isLockTimeoutError(e)) return { ok: false, code: "BUSY", reason: "BUSY" };
    throw e; // ข้อผิดพลาดไม่คาดคิด (ไม่ใช่ผลปฏิเสธ) — ชั้น action แปลงเป็น 500 แบบ CC §C ข้อ 5
  }
}

const normalize = (r: ChannelQuotaRow): ChannelQuotaRow => ({
  id: r.id,
  sessionId: r.sessionId,
  ticketTypeId: r.ticketTypeId,
  channel: r.channel,
  quota: Number(r.quota),
  sold: Number(r.sold),
  held: Number(r.held),
});

/** ป้ายไทยของเหตุ (ให้จอ b1 แสดง) */
export const setChannelQuotaReasonTh = (reason: string | undefined): string => REASON_TH[reason ?? ""] ?? REASON_TH.INVALID;

// ═══════════════════════ โครงคำสั่ง a2 ═══════════════════════
type Cmd = { g: Gate; actorUserId: string };
/** ด่าน + สิทธิ์ + รูปข้อมูล — ผ่าน ⇒ {cmd, input} */
async function prelude<S extends z.ZodTypeAny>(ctx: unknown, input: unknown, action: string, schema: S): Promise<{ cmd: Cmd; input: z.infer<S> } | TicketCmdFail> {
  const unitId = input && typeof input === "object" ? (input as { unitId?: unknown }).unitId : undefined;
  const gate = await ticketUnitGate(ctx, { unitId });
  if (isGateFail(gate)) return { ok: false, code: "NOT_FOUND", reason: "NOT_FOUND" };
  if (!gate.can(action)) return { ok: false, code: "FORBIDDEN", reason: "FORBIDDEN", details: { action } };
  const p = schema.safeParse(input);
  if (!p.success) return { ok: false, code: "VALIDATION", reason: "INVALID", details: { fields: [...new Set(p.error.issues.map((i) => i.path.join(".") || "(root)"))].slice(0, 10) } };
  return { cmd: { g: { tenantId: gate.tenantId, unitId: gate.unitId }, actorUserId: gate.actorUserId }, input: p.data };
}
const isFail = (x: unknown): x is TicketCmdFail => !!x && typeof x === "object" && (x as { ok?: unknown }).ok === false;
/** ธุรกรรมของคำสั่ง a2: lock_timeout 5 วิ · Stop ⇒ ผลปฏิเสธ (ย้อนทั้งหมด) · 55P03 ⇒ BUSY */
async function run<T extends Record<string, unknown>>(g: Gate, fn: (tx: Tx) => Promise<T>): Promise<({ ok: true } & T) | TicketCmdFail> {
  try {
    const r = await tenantDb(g).$transaction(async (raw) => {
      const tx = raw as unknown as Tx;
      await tx.$executeRaw`SET LOCAL lock_timeout = '5s'`;
      return fn(tx);
    }, TX_OPTS);
    return { ok: true, ...r };
  } catch (e) {
    if (e instanceof Stop) return e.result;
    if (isLockTimeoutError(e)) return { ok: false, code: "BUSY", reason: "BUSY" };
    throw e;
  }
}
async function audit(tx: Tx, cmd: Cmd, action: string, targetType: string, targetId: string, after: Record<string, unknown>, before?: Record<string, unknown>) {
  await tx.auditLog.create({
    data: {
      tenantId: cmd.g.tenantId,
      unitId: cmd.g.unitId,
      actorType: "USER",
      actorId: cmd.actorUserId,
      action,
      targetType,
      targetId,
      ...(before ? { before: before as Prisma.InputJsonValue } : {}),
      after: after as Prisma.InputJsonValue,
    },
  });
}
type EventRow = { id: string; status: string; archivedAt: Date | null; saleMode: string; startAt: Date; endAt: Date | null };
/** ชั้น E: ล็อกแถวอีเวนต์ FOR NO KEY UPDATE แล้วอ่านสถานะใต้ E · ไม่พบ ⇒ NOT_FOUND */
async function lockEvent(tx: Tx, g: Gate, eventId: string): Promise<EventRow> {
  const rows = await tx.$queryRaw<EventRow[]>`
    SELECT "id", "status"::text AS "status", "archivedAt", "saleMode", "startAt", "endAt" FROM "TicketEvent"
     WHERE "id" = ${eventId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} FOR NO KEY UPDATE`;
  return rows[0] ?? stop("NOT_FOUND", "NOT_FOUND");
}
const eventIsClosed = (e: EventRow) => e.status === "ENDED" || e.status === "CANCELLED" || e.archivedAt !== null;
/** รอบ (อ่านไม่ล็อก) ของร้าน+หน่วยนี้ — ใช้หา eventId ก่อนขอ E */
async function sessionHead(tx: Tx, g: Gate, sessionId: string): Promise<{ id: string; eventId: string } | null> {
  const rows = await tx.$queryRaw<{ id: string; eventId: string }[]>`
    SELECT "id", "eventId" FROM "TicketSession" WHERE "id" = ${sessionId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`;
  return rows[0] ?? null;
}
async function typeHead(tx: Tx, g: Gate, typeId: string): Promise<{ id: string; eventId: string; quota: number } | null> {
  const rows = await tx.$queryRaw<{ id: string; eventId: string; quota: number }[]>`
    SELECT "id", "eventId", "quota" FROM "TicketType" WHERE "id" = ${typeId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`;
  return rows[0] ?? null;
}
const used = (s: { sold: number; held: number; reserved: number }) => Number(s.sold) + Number(s.held) + Number(s.reserved);
const counts = (s: { sold: number; held: number; reserved: number }) => ({ sold: Number(s.sold), held: Number(s.held), reserved: Number(s.reserved) });

const MAX_SLOTS = 500;
const DT = z.string().min(10).max(40).refine((v) => Number.isFinite(Date.parse(v)), { message: "วันเวลาไม่ถูกต้อง" });
const YMD = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const HHMM = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const CAP = z.number().int().min(1).max(1_000_000).nullable(); // K1.2h (ข้อพบนักล่า 6) ▸ ต่ำสุด 1 · null = ไม่จำกัด ◂

// ═══════════════════════ ช่วงใช้ได้ OPEN_DATED (K1.2 a3-1 · ใบ §8.2.4 · A3-M3) ═══════════════════════
type Win = { startsAt: Date; endsAt: Date | null };
/** [a, b) ทับกันไหม (ชนขอบไม่ทับ) · endsAt null (ข้อมูลเก่า) = จุดเดียว */
const winOverlap = (x: Win, y: Win) => {
  const xe = (x.endsAt ?? new Date(x.startsAt.getTime() + 1)).getTime(), ye = (y.endsAt ?? new Date(y.startsAt.getTime() + 1)).getTime();
  return x.startsAt.getTime() < ye && y.startsAt.getTime() < xe;
};
/** ใต้ E: ช่วงไม่ CANCELLED ของอีเวนต์ (อ่านไม่ล็อก · ผู้สร้าง/แก้ช่วงถือ E · ensureDefaultSessionTx สร้างได้เฉพาะเมื่อไม่มีรอบ) ที่ทับช่วงใดใน wins ⇒ SESSION_OVERLAP */
async function assertNoOverlapTx(tx: Tx, g: Gate, eventId: string, wins: readonly Win[], exceptId: string | null): Promise<void> {
  for (let i = 0; i < wins.length; i++) for (let j = i + 1; j < wins.length; j++) {
    if (winOverlap(wins[i], wins[j])) stop("SESSION_OVERLAP", "SESSION_OVERLAP", { sessionId: null, startsAt: iso(wins[j].startsAt), endsAt: iso(wins[j].endsAt) });
  }
  const live = await tx.$queryRaw<{ id: string; startsAt: Date; endsAt: Date | null }[]>`
    SELECT "id", "startsAt", "endsAt" FROM "TicketSession"
     WHERE "eventId" = ${eventId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" <> 'CANCELLED' ORDER BY "startsAt", "id"`;
  for (const s of live) {
    if (s.id === exceptId) continue;
    if (wins.some((w) => winOverlap(w, s))) stop("SESSION_OVERLAP", "SESSION_OVERLAP", { sessionId: s.id, startsAt: iso(s.startsAt), endsAt: iso(s.endsAt) });
  }
}

// ═══════════════════════ createSessions ═══════════════════════
const CREATE = z.discriminatedUnion("mode", [
  z.object({ unitId: ID, eventId: ID, mode: z.literal("SLOTS"), slots: z.array(z.object({ startsAt: DT, endsAt: DT.nullable().optional() }).strict()).min(1).max(100_000), capacity: CAP }).strict(), // เกิน 500 ⇒ TOO_MANY {n} (รอบแก้ MINOR-11) · เพดานรูปข้อมูลกันอินพุตยักษ์เท่านั้น
  z
    .object({
      unitId: ID,
      eventId: ID,
      mode: z.literal("RULE"),
      from: YMD,
      to: YMD,
      weekdays: z.array(z.number().int().min(1).max(7)).min(1).max(7),
      times: z.array(HHMM).min(1).max(24),
      durationMin: z.number().int().min(1).max(1440),
      capacity: CAP,
    })
    .strict(),
]);
type Slot = { startsAt: Date; endsAt: Date | null };
/** แตกช่องเวลา (RULE: วันไทย from–to รวมปลาย · จันทร์=1 · เวลาไทย) — คืน null เมื่อเกินเพดานระหว่างแตก (รายงานจำนวนจริงภายหลัง) */
function expandSlots(input: z.infer<typeof CREATE>): Slot[] {
  if (input.mode === "SLOTS") return input.slots.map((x) => ({ startsAt: new Date(x.startsAt), endsAt: x.endsAt ? new Date(x.endsAt) : null }));
  const out: Slot[] = [];
  const [fy, fm, fd] = input.from.split("-").map(Number), [ty, tm, td] = input.to.split("-").map(Number);
  const end = Date.UTC(ty, tm - 1, td);
  for (let d = Date.UTC(fy, fm - 1, fd), n = 0; d <= end && n < 3700; d += 86_400_000, n++) {
    const day = new Date(d);
    const wd = day.getUTCDay() === 0 ? 7 : day.getUTCDay();
    if (!input.weekdays.includes(wd)) continue;
    for (const t of input.times) {
      const [hh, mm] = t.split(":").map(Number);
      const st = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), hh, mm) - 7 * 3_600_000); // เวลาไทย → UTC
      out.push({ startsAt: st, endsAt: new Date(st.getTime() + input.durationMin * 60_000) });
    }
  }
  return out;
}
const K11 = "ticket.channel.quotaPct";

/**
 * สร้างรอบเป็นชุด (≤ 500 ช่อง · ticket.session.edit) — ก่อนธุรกรรม: แตกช่อง · เกิน ⇒ TOO_MANY · ช่องอดีต ⇒ PAST_SLOT ทั้งคำขอ · อ่าน K11
 * ธุรกรรม: E (อ่านสถานะใต้ E) → ไม่ล็อก 1a รอบเดิม → INSERT … ON CONFLICT (eventId, startsAt) DO NOTHING → แถว (type,"*") ของรอบใหม่ × ประเภท active ยอด I-1
 *   (+ ยอดรอบ = Σ) → [มียอด ≠ 0 ⇒ 1b′ + สำเนา] → K11 (null,กลุ่ม) floor(pct × ฐาน/100) ฐาน = capacity ไม่งั้น Σ quota (type,"*") ของรอบนั้น → audit 1 แถว
 */
export async function createSessions(ctx: TicketScreenCtx, input: unknown) {
  const pre = await prelude(ctx, input, "ticket.session.edit", CREATE);
  if (isFail(pre)) return pre;
  const { cmd, input: inp } = pre;
  const raw = expandSlots(inp);
  const byTime = new Map<number, Slot>();
  for (const x of raw) byTime.set(x.startsAt.getTime(), x);
  const slots = [...byTime.values()].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  if (raw.length > MAX_SLOTS || slots.length > MAX_SLOTS) return { ok: false as const, code: "VALIDATION", reason: "TOO_MANY", details: { n: Math.max(raw.length, slots.length), max: MAX_SLOTS } };
  const now = Date.now();
  const past = slots.find((x) => x.startsAt.getTime() <= now);
  // K1.2 a3-1 (A3-M3) ▸ ช่องที่เริ่มแล้วแต่ยังไม่จบ = ช่วง OPEN_DATED ที่สร้างได้ — ยังไม่รู้โหมด ⇒ เลื่อนด่านอดีต/ปลายก่อนต้นไปตัดสินใต้ E (SESSION ได้ผลเดิมทุกไบต์) ·
  //   ไม่มีช่องแบบนั้น ⇒ ด่านเดิมก่อนเปิดธุรกรรม (ช่องอดีตทั้งช่อง = PAST_SLOT ทั้งสองโหมด) ◂
  const deferPast = slots.some((x) => x.startsAt.getTime() <= now && x.endsAt !== null && x.endsAt.getTime() > now);
  const preCheck = () => {
    if (past) return { ok: false as const, code: "VALIDATION", reason: "PAST_SLOT", details: { startsAt: past.startsAt.toISOString() } };
    if (slots.some((x) => x.endsAt && x.endsAt.getTime() <= x.startsAt.getTime())) return { ok: false as const, code: "VALIDATION", reason: "END_BEFORE_START" };
    return null;
  };
  if (!deferPast) {
    const f = preCheck();
    if (f) return f;
  }
  // ค่าตั้งอ่านก่อนเปิดธุรกรรม (ห้ามเรียก resolveSettings ขณะถือล็อก) · K1.2 a3-1: สวิตช์ OQ261 ขอในชุดเดียวกับ K11 (ไม่เพิ่ม SQL)
  const sets = await resolveSettings({ tenantId: cmd.g.tenantId }, [K11, OPEN_DATED_KEY], { unitId: cmd.g.unitId, productId: inp.eventId });
  const k11 = sets[K11]?.value;
  const openDatedOn = openDatedOf(sets);
  const pcts = Object.entries(k11 && typeof k11 === "object" ? (k11 as Record<string, unknown>) : {}).filter(
    (e): e is [string, number] => (QUOTA_GROUPS as readonly string[]).includes(e[0]) && typeof e[1] === "number",
  );
  const g = cmd.g;
  return run(g, async (tx) => {
    const ev = await lockEvent(tx, g, inp.eventId);
    if (ev.saleMode === SALE_MODE_OPEN_DATED) {
      // K1.2 a3-1 ▸ ช่วงใช้ได้ (CC L-39): สวิตช์ปิด ⇒ FORBIDDEN · RULE ⇒ MODE_OPEN_DATED · endsAt บังคับ · อดีต = endsAt ≤ now · ห้ามทับ (ใต้ E) ◂
      if (!openDatedOn) stop("FORBIDDEN", "OPEN_DATED_NOT_ENABLED", { reason: "OPEN_DATED_NOT_ENABLED" });
      if (eventIsClosed(ev)) stop("EVENT_CLOSED", "EVENT_CLOSED", { status: ev.archivedAt ? "ARCHIVED" : ev.status });
      if (inp.mode === "RULE") stop("VALIDATION", "MODE_OPEN_DATED");
      if (slots.some((x) => x.endsAt === null)) stop("VALIDATION", "END_REQUIRED", { fields: ["slots.endsAt"] });
      if (slots.some((x) => x.endsAt && x.endsAt.getTime() <= x.startsAt.getTime())) stop("VALIDATION", "END_BEFORE_START");
      const ended = slots.find((x) => x.endsAt && x.endsAt.getTime() <= now);
      if (ended) stop("VALIDATION", "PAST_SLOT", { startsAt: ended.startsAt.toISOString(), endsAt: iso(ended.endsAt) });
      await assertNoOverlapTx(tx, g, ev.id, slots, null);
    } else {
      if (deferPast) {
        const f = preCheck();
        if (f) stop(f.code, f.reason, "details" in f ? f.details : undefined);
      }
      if (eventIsClosed(ev)) stop("EVENT_CLOSED", "EVENT_CLOSED", { status: ev.archivedAt ? "ARCHIVED" : ev.status });
    }
    const ids = slots.map(() => newId("tks_"));
    const ats = slots.map((x) => x.startsAt.toISOString());
    const ens = slots.map((x) => (x.endsAt ? x.endsAt.toISOString() : null));
    const made = await tx.$queryRaw<{ id: string; startsAt: Date }[]>`
      INSERT INTO "TicketSession" ("id", "tenantId", "unitId", "eventId", "startsAt", "endsAt", "localDate", "status", "capacity", "sold", "held", "reserved", "version", "createdAt", "updatedAt")
      SELECT x."id", ${g.tenantId}, ${g.unitId}, ${ev.id}, x."at"::timestamp, x."en"::timestamp,
             ((x."at"::timestamp AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Bangkok')::date, 'OPEN', ${inp.capacity}::int, 0, 0, 0, 0, now(), now()
        FROM unnest(${ids}::text[], ${ats}::text[], ${ens}::text[]) AS x("id", "at", "en")
      ON CONFLICT ("eventId", "startsAt") DO NOTHING
      RETURNING "id", "startsAt"`;
    const createdIds = made.map((m) => m.id);
    const others = await tx.$queryRaw<{ id: string; startsAt: Date; status: string }[]>`
      SELECT "id", "startsAt", "status" FROM "TicketSession"
       WHERE "eventId" = ${ev.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "startsAt" = ANY(${ats}::timestamp[]) AND NOT ("id" = ANY(${createdIds}::text[]))`;
    // แถว (type,"*") ของรอบใหม่ × ประเภท active (ยอด I-1 · รอบใหม่ที่ startsAt = TicketEvent.startAt กลายเป็นรอบเริ่มต้น · MINOR-7)
    const types = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "TicketType" WHERE "eventId" = ${ev.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "active" = true ORDER BY "id"`;
    const nonZero: string[] = [];
    if (createdIds.length) for (const t of types) if ((await ensureStarRowsManyTx(tx, g, createdIds, t.id)).nonZero) nonZero.push(t.id);
    if (nonZero.length) {
      await lockTypesTx(tx, g, nonZero); // 1b′ ใต้ E (แถวเดียวต่อประเภท) · สำเนา = Σ
      await copyResyncTx(tx, g, nonZero);
    }
    // K11: เพดานกลุ่มของรอบใหม่ (คิดต่อรอบ)
    for (const [grp, pct] of pcts) {
      if (!createdIds.length) break;
      await tx.$executeRaw`
        INSERT INTO "TicketChannelQuota" ("id", "tenantId", "unitId", "sessionId", "ticketTypeId", "channel", "quota", "sold", "held", "createdAt", "updatedAt")
        SELECT 'tkq_' || md5(s."id" || '|' || ${grp}), s."tenantId", s."unitId", s."id", NULL, ${grp},
               floor(${pct}::numeric * COALESCE(s."capacity", (SELECT COALESCE(sum(q."quota"), 0) FROM "TicketChannelQuota" q
                 WHERE q."sessionId" = s."id" AND q."tenantId" = s."tenantId" AND q."channel" = '*' AND q."ticketTypeId" IS NOT NULL)) / 100)::int,
               i."sold", i."held", now(), now()
          FROM "TicketSession" s CROSS JOIN LATERAL ticket_v2_i1c(s."tenantId", s."unitId", s."id", NULL::text, ${grp}) i
         WHERE s."id" = ANY(${createdIds}::text[]) AND s."tenantId" = ${g.tenantId} AND s."unitId" = ${g.unitId}
           -- ฐาน 0 (ความจุ null + ยังไม่มีโควตาประเภท) ⇒ ไม่สร้างแถวเพดาน = ไม่ตั้งเพดาน แทนเพดาน 0 ถาวร (รอบแก้ MINOR-8)
           AND COALESCE(s."capacity", (SELECT COALESCE(sum(q."quota"), 0) FROM "TicketChannelQuota" q
                 WHERE q."sessionId" = s."id" AND q."tenantId" = s."tenantId" AND q."channel" = '*' AND q."ticketTypeId" IS NOT NULL)) > 0
        ON CONFLICT DO NOTHING`;
    }
    const createdOut = made.map((m) => ({ sessionId: m.id, startsAt: iso(m.startsAt) as string })).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    const skippedExisting = others.filter((o) => o.status !== "CANCELLED").map((o) => ({ sessionId: o.id, startsAt: iso(o.startsAt) as string }));
    const skippedCancelled = others.filter((o) => o.status === "CANCELLED").map((o) => ({ sessionId: o.id, startsAt: iso(o.startsAt) as string }));
    await audit(tx, cmd, "ticket.session.create", "TicketEvent", ev.id, {
      eventId: ev.id,
      created: createdOut.length,
      skippedExisting: skippedExisting.length,
      skippedCancelled: skippedCancelled.length,
      first: createdOut[0]?.startsAt ?? null,
      last: createdOut[createdOut.length - 1]?.startsAt ?? null,
    });
    return { created: createdOut, skippedExisting, skippedCancelled };
  });
}

// ═══════════════════════ updateSession ═══════════════════════
const UPDATE = z.object({ unitId: ID, sessionId: ID, startsAt: DT.optional(), endsAt: DT.nullable().optional(), cutoffAt: DT.nullable().optional() }).strict();

/**
 * แก้เวลา/เวลาปิดขายของรอบ (ticket.session.edit) — E → 1a · CANCELLED ⇒ SESSION_CANCELLED · OPEN_DATED (K1.2 a3-1) ⇒ กติกาช่วงใช้ได้ (endsAt · CUTOFF_OUTSIDE_WINDOW · SESSION_OVERLAP) ·
 * เปลี่ยนเวลาเริ่ม/จบขณะยอด > 0 ⇒ SESSION_HAS_ORDERS (แก้ได้เฉพาะ cutoffAt) · ชนรอบเดิม ⇒ SESSION_DUPLICATE ·
 * รอบเริ่มต้นของอีเวนต์รอบเดียว ⇒ TicketEvent.startAt/endAt ตามในธุรกรรมเดียว (QA2-5)
 */
export async function updateSession(ctx: TicketScreenCtx, input: unknown) {
  const pre = await prelude(ctx, input, "ticket.session.edit", UPDATE);
  if (isFail(pre)) return pre;
  const { cmd, input: inp } = pre;
  const g = cmd.g;
  const r = await run(g, async (tx) => {
    const head = (await sessionHead(tx, g, inp.sessionId)) ?? stop("NOT_FOUND", "NOT_FOUND");
    const ev = await lockEvent(tx, g, head.eventId);
    if (eventIsClosed(ev)) stop("EVENT_CLOSED", "EVENT_CLOSED", { status: ev.archivedAt ? "ARCHIVED" : ev.status }); // K1.2 a3-0 (MINOR-11) ด่านอีเวนต์ปิด ใต้ E
    const od = ev.saleMode === SALE_MODE_OPEN_DATED; // K1.2 a3-1 ▸ ไม่อ่านสวิตช์ (QA3-5) · กติกาช่วงใช้ได้ (A3-M3) ◂
    const [s] = await lockSessionsTx(tx, g, [head.id]);
    if (!s) return stop("NOT_FOUND", "NOT_FOUND");
    if (s.status === "CANCELLED") stop("VALIDATION", "SESSION_CANCELLED");
    const nextStart = inp.startsAt !== undefined ? new Date(inp.startsAt) : s.startsAt;
    const nextEnd = inp.endsAt !== undefined ? (inp.endsAt === null ? null : new Date(inp.endsAt)) : s.endsAt;
    const nextCut = inp.cutoffAt !== undefined ? (inp.cutoffAt === null ? null : new Date(inp.cutoffAt)) : s.cutoffAt;
    const startChanged = nextStart.getTime() !== s.startsAt.getTime();
    const endChanged = (nextEnd?.getTime() ?? null) !== (s.endsAt?.getTime() ?? null);
    if ((startChanged || endChanged) && used(s) > 0) stop("SESSION_HAS_ORDERS", "SESSION_HAS_ORDERS", counts(s)); // M-4 (เลื่อนรอบที่มีคนซื้อ = K1.4)
    if (od) {
      // OPEN_DATED: endsAt ห้าม null · อดีต = endsAt ≤ now (เริ่มแล้วได้) · startsAt < cutoffAt ≤ endsAt · ห้ามทับช่วงอื่น (ใต้ E)
      if (nextEnd === null) stop("VALIDATION", "END_REQUIRED", { fields: ["endsAt"] });
      const end = nextEnd as Date;
      if ((startChanged || endChanged) && end.getTime() <= Date.now()) stop("VALIDATION", "PAST_SLOT", { startsAt: nextStart.toISOString(), endsAt: end.toISOString() });
      if (end.getTime() <= nextStart.getTime()) stop("VALIDATION", "END_BEFORE_START");
      if (nextCut && !(nextCut.getTime() > nextStart.getTime() && nextCut.getTime() <= end.getTime())) stop("VALIDATION", "CUTOFF_OUTSIDE_WINDOW");
      if (startChanged || endChanged) await assertNoOverlapTx(tx, g, ev.id, [{ startsAt: nextStart, endsAt: end }], s.id);
    } else {
      if (startChanged && nextStart.getTime() <= Date.now()) stop("VALIDATION", "PAST_SLOT", { startsAt: nextStart.toISOString() });
      if (nextEnd && nextEnd.getTime() <= nextStart.getTime()) stop("VALIDATION", "END_BEFORE_START");
      if (nextCut && nextCut.getTime() > nextStart.getTime()) stop("VALIDATION", "CUTOFF_AFTER_START");
    }
    if (startChanged) {
      const dup = await tx.$queryRaw<{ id: string; startsAt: Date; status: string }[]>`
        SELECT "id", "startsAt", "status" FROM "TicketSession"
         WHERE "eventId" = ${ev.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "startsAt" = ${nextStart.toISOString()}::timestamp AND "id" <> ${s.id}`;
      if (dup[0]) stop("SESSION_DUPLICATE", "SESSION_DUPLICATE", { sessionId: dup[0].id, startsAt: iso(dup[0].startsAt), status: dup[0].status });
    }
    // รอบเริ่มต้นของอีเวนต์รอบเดียว (รอบไม่ยกเลิก = 1) ⇒ อีเวนต์ตาม
    const live = (await sessionsOfEventTx(tx, g, ev.id)).filter((x) => x.status !== "CANCELLED");
    const syncEvent = (startChanged || endChanged) && live.length === 1 && live[0].id === s.id && s.startsAt.getTime() === ev.startAt.getTime();
    await tx.$executeRaw`
      UPDATE "TicketSession" SET "startsAt" = ${nextStart.toISOString()}::timestamp, "endsAt" = ${nextEnd ? nextEnd.toISOString() : null}::timestamp,
             "cutoffAt" = ${nextCut ? nextCut.toISOString() : null}::timestamp,
             "localDate" = ((${nextStart.toISOString()}::timestamp AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Bangkok')::date,
             "version" = "version" + 1, "updatedAt" = now()
       WHERE "id" = ${s.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`;
    if (syncEvent) {
      await tx.$executeRaw`
        UPDATE "TicketEvent" SET "startAt" = ${nextStart.toISOString()}::timestamp, "endAt" = ${nextEnd ? nextEnd.toISOString() : null}::timestamp, "updatedAt" = now()
         WHERE "id" = ${ev.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`;
    }
    await audit(
      tx, cmd, "ticket.session.update", "TicketSession", s.id,
      { startsAt: nextStart.toISOString(), endsAt: iso(nextEnd), cutoffAt: iso(nextCut), eventSynced: syncEvent },
      { startsAt: s.startsAt.toISOString(), endsAt: iso(s.endsAt), cutoffAt: iso(s.cutoffAt) },
    );
    return { sessionId: s.id };
  }).catch(async (e) => {
    // แข่งกันชน unique (eventId, startsAt) หลังตรวจ ⇒ รหัสเดียวกัน
    if (e && typeof e === "object" && /23505|Unique constraint/i.test(`${String((e as { code?: unknown }).code ?? "")} ${String((e as { message?: unknown }).message ?? "")} ${JSON.stringify((e as { meta?: unknown }).meta ?? "")}`)) {
      return { ok: false as const, code: "SESSION_DUPLICATE", reason: "SESSION_DUPLICATE" };
    }
    throw e;
  });
  return r;
}

// ═══════════════════════ setSessionStatus · setSessionCapacity ═══════════════════════
const STATUS = z.object({ unitId: ID, sessionId: ID, status: z.enum(["OPEN", "CLOSED", "CANCELLED"]) }).strict();
/** เปิด/ปิดขาย/ยกเลิกรอบ (ticket.session.edit) — E → 1a · CANCELLED = ปลายทาง (กลับ ⇒ STATE_CONFLICT) · ยกเลิกเมื่อยอด > 0 ⇒ SESSION_HAS_ORDERS · OPEN บนอีเวนต์ปิด ⇒ EVENT_CLOSED */
export async function setSessionStatus(ctx: TicketScreenCtx, input: unknown) {
  const pre = await prelude(ctx, input, "ticket.session.edit", STATUS);
  if (isFail(pre)) return pre;
  const { cmd, input: inp } = pre;
  const g = cmd.g;
  return run(g, async (tx) => {
    const head = (await sessionHead(tx, g, inp.sessionId)) ?? stop("NOT_FOUND", "NOT_FOUND");
    const ev = await lockEvent(tx, g, head.eventId);
    const [s] = await lockSessionsTx(tx, g, [head.id]);
    if (!s) return stop("NOT_FOUND", "NOT_FOUND");
    if (s.status === inp.status) return { sessionId: s.id, status: s.status };
    if (s.status === "CANCELLED") stop("STATE_CONFLICT", "SESSION_CANCELLED", { status: s.status });
    if (inp.status === "CANCELLED" && used(s) > 0) stop("SESSION_HAS_ORDERS", "SESSION_HAS_ORDERS", counts(s));
    if (inp.status === "OPEN" && eventIsClosed(ev)) stop("EVENT_CLOSED", "EVENT_CLOSED", { status: ev.archivedAt ? "ARCHIVED" : ev.status });
    await tx.$executeRaw`UPDATE "TicketSession" SET "status" = ${inp.status}, "version" = "version" + 1, "updatedAt" = now()
      WHERE "id" = ${s.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`;
    await audit(tx, cmd, "ticket.session.status", "TicketSession", s.id, { status: inp.status, eventId: ev.id }, { status: s.status });
    return { sessionId: s.id, status: inp.status };
  });
}

const CAPACITY = z.object({ unitId: ID, sessionId: ID, capacity: CAP }).strict();
/** ความจุรอบ (ticket.quota.edit) — E → 1a → UPDATE … WHERE (null หรือ sold+held+reserved ≤ ความจุ) RETURNING · 0 แถว ⇒ CAPACITY_BELOW_SOLD (CC D.1 (8)) */
export async function setSessionCapacity(ctx: TicketScreenCtx, input: unknown) {
  const pre = await prelude(ctx, input, "ticket.quota.edit", CAPACITY);
  if (isFail(pre)) return pre;
  const { cmd, input: inp } = pre;
  const g = cmd.g;
  return run(g, async (tx) => {
    const head = (await sessionHead(tx, g, inp.sessionId)) ?? stop("NOT_FOUND", "NOT_FOUND");
    const ev = await lockEvent(tx, g, head.eventId);
    if (eventIsClosed(ev)) stop("EVENT_CLOSED", "EVENT_CLOSED", { status: ev.archivedAt ? "ARCHIVED" : ev.status }); // K1.2 a3-0 (MINOR-11) ด่านอีเวนต์ปิด ใต้ E
    const [s] = await lockSessionsTx(tx, g, [head.id]);
    if (!s) return stop("NOT_FOUND", "NOT_FOUND");
    const upd = await tx.$queryRaw<{ id: string }[]>`
      UPDATE "TicketSession" SET "capacity" = ${inp.capacity}::int, "version" = "version" + 1, "updatedAt" = now()
       WHERE "id" = ${s.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}
         AND (${inp.capacity}::int IS NULL OR "sold" + "held" + "reserved" <= ${inp.capacity}::int)
      RETURNING "id"`;
    if (!upd.length) stop("CAPACITY_BELOW_SOLD", "CAPACITY_BELOW_SOLD", counts(s));
    await audit(tx, cmd, "ticket.session.capacity", "TicketSession", s.id, { capacity: inp.capacity }, { capacity: s.capacity });
    return { sessionId: s.id, capacity: inp.capacity };
  });
}

// ═══════════════════════ setTypeQuota · setTypeDefaultQuota ═══════════════════════
type StarCheckRow = { id: string; sessionId: string; quota: number; sold: number; held: number };
/** ตรวจทุกแถว (type,"*") ที่ล็อกแล้ว: sold+held ≤ quota ใหม่ · ไม่ผ่าน ⇒ QUOTA_BELOW_SOLD {rows ≤ 50, total} (ทั้งหมดหรือไม่ทำเลย · Q2) */
function checkStarRows(rows: readonly StarCheckRow[], sessions: readonly SessionRow[], typeId: string, quota: number): void {
  const bad = rows.filter((r) => Number(r.sold) + Number(r.held) > quota);
  if (!bad.length) return;
  const at = new Map(sessions.map((s) => [s.id, s.startsAt]));
  stop("QUOTA_BELOW_SOLD", "QUOTA_BELOW_SOLD", {
    rows: bad.slice(0, 50).map((r) => ({ sessionId: r.sessionId, startsAt: iso(at.get(r.sessionId) ?? null), ticketTypeId: typeId, group: null, sold: Number(r.sold), held: Number(r.held) })),
    total: bad.length,
  });
}

const TYPE_QUOTA = z.object({ unitId: ID, ticketTypeId: ID, sessionIds: z.array(ID).min(1).max(MAX_SLOTS), quota: z.number().int().min(0).max(1_000_000) }).strict();
/**
 * โควตาประเภทบนรอบที่เลือก (ticket.quota.edit) — E → 1a (เรียง id · ต้องเป็นอีเวนต์ของประเภท · CANCELLED ⇒ SESSION_CANCELLED) →
 * สร้าง (type,"*") ที่ขาดคำสั่งเดียว → 1b คำสั่งเดียว → 1b′ + สำเนา (ถ้าเพิ่งสร้างมียอด) → ตรวจทุกแถว ⇒ ไม่ผ่านไม่เขียนเลย → UPDATE → audit
 */
export async function setTypeQuota(ctx: TicketScreenCtx, input: unknown) {
  const pre = await prelude(ctx, input, "ticket.quota.edit", TYPE_QUOTA);
  if (isFail(pre)) return pre;
  const { cmd, input: inp } = pre;
  const g = cmd.g;
  return run(g, async (tx) => {
    const t = (await typeHead(tx, g, inp.ticketTypeId)) ?? stop("NOT_FOUND", "NOT_FOUND");
    const ev = await lockEvent(tx, g, t.eventId);
    if (eventIsClosed(ev)) stop("EVENT_CLOSED", "EVENT_CLOSED", { status: ev.archivedAt ? "ARCHIVED" : ev.status }); // K1.2 a3-0 (MINOR-11) ด่านอีเวนต์ปิด ใต้ E
    const ids = [...new Set(inp.sessionIds)].sort();
    const ss = await lockSessionsTx(tx, g, ids);
    if (ss.length !== ids.length || ss.some((s) => s.eventId !== t.eventId)) stop("NOT_FOUND", "NOT_FOUND");
    if (ss.some((s) => s.status === "CANCELLED")) stop("VALIDATION", "SESSION_CANCELLED");
    const made = await ensureStarRowsManyTx(tx, g, ids, t.id);
    const rows = await lockStarRowsTx(tx, g, ids, t.id);
    // 1b′ ทุกครั้ง (คงล็อกสำเนาจน a4 · ผู้รอ 13 X-5) · สำเนา = Σ เมื่อเพิ่งสร้างแถวที่มียอด
    await lockTypesTx(tx, g, [t.id]);
    if (made.nonZero) await copyResyncTx(tx, g, [t.id]);
    checkStarRows(rows, ss, t.id, inp.quota);
    await tx.$executeRaw`UPDATE "TicketChannelQuota" SET "quota" = ${inp.quota}, "updatedAt" = now()
      WHERE "id" = ANY(${rows.map((r) => r.id)}::text[]) AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`;
    await audit(tx, cmd, "ticket.quota.type", "TicketType", t.id, { ticketTypeId: t.id, sessions: ids.length, quota: inp.quota });
    return { applied: rows.length };
  });
}

const TYPE_DEFAULT = z.object({ unitId: ID, ticketTypeId: ID, quota: z.number().int().min(0).max(1_000_000), applyTo: z.enum(["NONE", "FUTURE_OPEN"]) }).strict();
/**
 * โควตาตั้งต้นของประเภท (ticket.quota.edit · M-3 · Q2) — E → [FUTURE_OPEN: รอบไม่ยกเลิกที่ยังไม่เริ่ม (รวม CLOSED) ≤ 500 (เกิน ⇒ TOO_MANY_SESSIONS) →
 * 1a เรียง id → สร้างแถวที่ขาด → 1b → ตรวจทุกแถว ⇒ ไม่ผ่านไม่เขียนเลย] → 1b′ UPDATE TicketType.quota (+ สำเนา) → [UPDATE แถว] → audit · ผล {applied}
 */
export async function setTypeDefaultQuota(ctx: TicketScreenCtx, input: unknown) {
  const pre = await prelude(ctx, input, "ticket.quota.edit", TYPE_DEFAULT);
  if (isFail(pre)) return pre;
  const { cmd, input: inp } = pre;
  const g = cmd.g;
  return run(g, async (tx) => {
    const t = (await typeHead(tx, g, inp.ticketTypeId)) ?? stop("NOT_FOUND", "NOT_FOUND");
    await lockEvent(tx, g, t.eventId);
    let rows: StarCheckRow[] = [];
    let n = 0;
    let nonZero = false;
    if (inp.applyTo === "FUTURE_OPEN") {
      const nowIso = new Date().toISOString();
      const future = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "TicketSession" WHERE "eventId" = ${t.eventId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}
           AND "status" <> 'CANCELLED' AND "startsAt" > ${nowIso}::timestamp ORDER BY "id"`;
      n = future.length;
      if (n > MAX_SLOTS) stop("VALIDATION", "TOO_MANY_SESSIONS", { n, max: MAX_SLOTS });
      const ids = future.map((x) => x.id);
      const ss = await lockSessionsTx(tx, g, ids);
      nonZero = (await ensureStarRowsManyTx(tx, g, ids, t.id)).nonZero;
      rows = await lockStarRowsTx(tx, g, ids, t.id);
      checkStarRows(rows, ss, t.id, inp.quota);
    }
    // ── 1b′ ──
    await lockTypesTx(tx, g, [t.id]);
    await tx.$executeRaw`UPDATE "TicketType" SET "quota" = ${inp.quota}, "updatedAt" = now() WHERE "id" = ${t.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`;
    if (nonZero) await copyResyncTx(tx, g, [t.id]);
    if (rows.length) {
      await tx.$executeRaw`UPDATE "TicketChannelQuota" SET "quota" = ${inp.quota}, "updatedAt" = now()
        WHERE "id" = ANY(${rows.map((r) => r.id)}::text[]) AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`;
    }
    await audit(tx, cmd, "ticket.quota.typeDefault", "TicketType", t.id, { applyTo: inp.applyTo, sessions: n, quota: inp.quota }, { quota: Number(t.quota) });
    return { applied: n };
  });
}

// ═══════════════════════ setChannelQuotaAs ═══════════════════════
const CHANNEL_AS = INPUT.extend({ unitId: ID }).strict();
/** ตัวห่อของจอร้าน (MINOR-9): ด่าน + ticket.quota.edit → แกน setChannelQuotaInTx + audit ในธุรกรรมเดียว · QUOTA_BELOW_SOLD เป็นรูปกลาง §8.1.2 (ไม่ขอ E) */
export async function setChannelQuotaAs(ctx: TicketScreenCtx, input: unknown) {
  const pre = await prelude(ctx, input, "ticket.quota.edit", CHANNEL_AS);
  if (isFail(pre)) return pre;
  const { cmd, input: inp } = pre;
  const { unitId: _u, ...core } = inp;
  const r = await run(cmd.g, async (tx) => {
    try {
      const out = await setChannelQuotaInTx(tx, cmd.g, core, { eventOpenGate: true });
      await audit(tx, cmd, "ticket.quota.channel", "TicketSession", out.session.id, { ticketTypeId: core.ticketTypeId, group: core.channel, quota: core.quota });
      return { row: out.row };
    } catch (e) {
      if (e instanceof Stop && e.result.code === "QUOTA_BELOW_SOLD") {
        const d = e.result.details ?? {};
        const [s] = await tx.$queryRaw<{ startsAt: Date }[]>`
          SELECT "startsAt" FROM "TicketSession" WHERE "id" = ${core.sessionId} AND "tenantId" = ${cmd.g.tenantId} AND "unitId" = ${cmd.g.unitId}`;
        stop("QUOTA_BELOW_SOLD", "QUOTA_BELOW_SOLD", {
          rows: [{ sessionId: core.sessionId, startsAt: iso(s?.startsAt ?? null), ticketTypeId: core.ticketTypeId, group: core.channel, sold: d.sold, held: d.held }],
          total: 1,
        });
      }
      throw e;
    }
  });
  return r;
}
