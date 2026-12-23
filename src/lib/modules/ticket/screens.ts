// ─────────────────────────────────────────────────────────────
// ticket/screens.ts — ตัวอ่านของจอร้าน (K1.2 a2v · ใบ K1.2-current §8.1.4 · ภาพ ledger/design-trips/26-ticket-shop.md B1–B5 B7)
//   loadTicketListVM · loadTicketEventVM (+ แผงรอบ vm.panel) · listSessionOrders · previewTypeDefaultQuota
//
// 🔴 ไม่เขียน · ไม่ล็อก · ผ่าน ticketUnitGate (ไม่ผ่าน ⇒ {ok:false, code:"NOT_FOUND"}) · ไม่มีสิทธิ์ ⇒ FORBIDDEN
//    ตัวอ่าน VM ต้องมีสิทธิ์ตั๋วอย่างน้อยหนึ่งข้อของโมดูล (ไม่มีสิทธิ์ "ดู" แยก · มติผู้คุม a2)
// 🔴 ที่ว่าง = sessionLeftTx (quota.ts) ตรงตัว แต่คำนวณในคิวรีรวมครั้งเดียว (leftCtes) — เปลี่ยนสูตรที่หนึ่งต้องเปลี่ยนคู่กัน:
//    ต่อประเภท active: v = max(0, min((type,"*") ว่าง [ไม่มีแถว ⇒ TicketType.quota − I-1], (type,กลุ่ม), (null,กลุ่ม), ความจุรอบ))
//    publicLeft = max(0, min(Σ v, (null,กลุ่ม), ความจุรอบ)) · กลุ่ม "*" ในคิวรี = group null ของ sessionLeftTx
// 🔴 งบคิวรี (นับเฉพาะ opts.db): list ≤ 8 · event + แผง + วันที่ยกเลิก ≤ 18 — ไม่ขึ้นกับจำนวนรอบ (ไม่มีวนคิวรีต่อรอบ)
//    ค่าตั้ง (K2 K3 K11) อ่านผ่าน resolveSettingsMany ครั้งเดียวต่อตัวอ่าน (≤ 3 คิวรีของโมดูลค่าตั้ง)
// 🔴 วันเวลาในผล = สตริง ISO (UTC) · localDate/วัน = "YYYY-MM-DD" วันไทย
// ─────────────────────────────────────────────────────────────
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import { resolveSettingsMany } from "@/lib/core/settings";
import { isGateFail, ticketUnitGate, type TicketScreenCtx, type TicketUnitGate } from "./gate";
import { OPEN_DATED_KEY, QUOTA_GROUPS, SALE_MODE_OPEN_DATED, effectiveCutoffOf, openDatedOf, windowLastDayOf } from "./quota";
import { maskPhone } from "./public-buy"; // K1.3 b2c ◂
import { PUBLIC_SELL_CHANNELS } from "./sellable-impl"; // K1.3 b2c ◂
import { validityOf } from "./validity"; // K1.2 a3-1 ▸ validityPreview (สูตรที่เดียว) ◂

/** ตัวอ่านรับ opts ให้ข้อสอบนับคำสั่ง (db) และตรึงเวลา (now) */
export type ScreenOpts = { now?: Date; db?: unknown };
type Db = { $queryRaw<T = unknown>(query: Prisma.Sql): Promise<T> };
type Fail = { ok: false; code: "NOT_FOUND" | "FORBIDDEN" | "VALIDATION"; reason: string; details?: Record<string, unknown> };
type G = { tenantId: string; unitId: string };

const K2 = "ticket.sell.cutoffMinutes";
const K3 = "ticket.types";
const K11 = "ticket.channel.quotaPct";
const MAX_RANGE_DAYS = 62;
const DEFAULT_RANGE_DAYS = 14;
const PREVIEW_MAX = 500;
const LIST_MAX = 200;
/** ทุกสิทธิ์ของโมดูลตั๋ว (core/permissions.ts) — ตัวอ่าน VM ต้องมีอย่างน้อยหนึ่ง */
const TICKET_ACTIONS = [
  "ticket.event.create", "ticket.event.setStatus", "ticket.event.archive", "ticket.type.create", "ticket.type.delete",
  "ticket.order.create", "ticket.order.markPaid", "ticket.order.cancel", "ticket.checkin.scan",
  "ticket.settings.edit", "ticket.settings.money", "ticket.session.edit", "ticket.quota.edit",
] as const;

const ID = z.string().trim().min(1).max(128);
const YMD = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

// ── วันไทย (UTC+7 คงที่) ──
const TH_MS = 7 * 3_600_000;
const DAY_MS = 86_400_000;
const thDayOf = (d: Date) => Math.floor((d.getTime() + TH_MS) / DAY_MS);
const ymdOf = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);
const dayOfYmd = (s: string) => Math.floor(Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10))) / DAY_MS);
const iso = (d: Date | string | null | undefined) => (d === null || d === undefined ? null : new Date(d).toISOString());
const num = (v: unknown) => Number(v ?? 0);
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

// ── โครงร่วม ──
async function open(ctx: unknown, input: unknown): Promise<TicketUnitGate | Fail> {
  const unitId = isRec(input) ? input.unitId : undefined;
  const gate = await ticketUnitGate(ctx, { unitId });
  if (isGateFail(gate)) return { ok: false, code: "NOT_FOUND", reason: "NOT_FOUND" };
  return gate;
}
const isFail = (x: unknown): x is Fail => isRec(x) && x.ok === false;
const forbidden = (action: string): Fail => ({ ok: false, code: "FORBIDDEN", reason: "FORBIDDEN", details: { action } });
const invalid = (e: z.ZodError): Fail => ({ ok: false, code: "VALIDATION", reason: "INVALID", details: { fields: [...new Set(e.issues.map((i) => i.path.join(".") || "(root)"))].slice(0, 10) } });
const dbOf = (g: G, opts?: ScreenOpts): Db => (opts?.db ?? tenantDb(g)) as unknown as Db;
const nowOf = (opts?: ScreenOpts) => (opts?.now instanceof Date ? opts.now : new Date());

/** สิทธิ์ที่จอใช้ (D7) */
function permsOf(gate: TicketUnitGate) {
  return {
    canCreate: gate.can("ticket.event.create"),
    canSessions: gate.can("ticket.session.edit"),
    canQuota: gate.can("ticket.quota.edit"),
    canTypes: gate.can("ticket.type.create"),
    canSell: gate.can("ticket.order.create"),
    canMarkPaid: gate.can("ticket.order.markPaid"),
    canCheckin: gate.can("ticket.checkin.scan"),
    canSettings: gate.can("ticket.settings.edit"),
    canSettingsMoney: gate.can("ticket.settings.money"),
  };
}

const intOrNull = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
function pctOf(v: unknown): Record<string, number | null> {
  const r = isRec(v) ? v : {};
  return Object.fromEntries(QUOTA_GROUPS.map((g) => [g, intOrNull(r[g])])) as Record<string, number | null>;
}

// ── นิยามกลาง (§8.1.4) ──
// K1.2 a3-1 ▸ เวลาปิดขาย = ตัวช่วยกลาง q.effectiveCutoffOf (SESSION: cutoffAt ?? startsAt − K2 · OPEN_DATED: cutoffAt ?? endsAt) ◂
type SessionCore = { id: string; startsAt: Date; endsAt: Date | null; status: string; cutoffAt: Date | null };
function effectiveStatusOf(s: SessionCore, saleMode: string, k2: number, now: Date): "CANCELLED" | "CLOSED" | "CUTOFF" | "OPEN" {
  if (s.status === "CANCELLED") return "CANCELLED";
  if (s.status !== "OPEN") return "CLOSED";
  return now.getTime() >= effectiveCutoffOf(s, saleMode, k2).getTime() ? "CUTOFF" : "OPEN";
}
const eventOpen = (status: string) => status !== "ENDED" && status !== "CANCELLED";

/**
 * CTE ที่ว่าง (เท่ากับ sessionLeftTx ทุกค่า) ของรอบที่ผ่าน sessionWhere · groups = รายชื่อกลุ่ม ("*" = รวม)
 * ได้ CTE: ss (รอบ) · st (type,"*" ต่อรอบ × ประเภท active: quota sold held base) · pt (ต่อรอบ × กลุ่ม × ประเภท: v) · lf (ต่อรอบ × กลุ่ม: pl)
 */
function leftCtes(g: G, sessionWhere: Prisma.Sql, groups: readonly string[]): Prisma.Sql {
  const gv = Prisma.join(groups.map((x) => Prisma.sql`(${x}::text)`));
  return Prisma.sql`
    ss AS (
      SELECT s."id", s."eventId", s."startsAt", s."endsAt", to_char(s."localDate", 'YYYY-MM-DD') AS "localDate", s."status", s."capacity",
             s."sold", s."held", s."reserved", s."cutoffAt", s."createdAt", s."updatedAt",
             CASE WHEN s."capacity" IS NULL THEN NULL ELSE s."capacity" - s."sold" - s."held" - s."reserved" END AS "capRaw"
        FROM "TicketSession" s
       WHERE s."tenantId" = ${g.tenantId} AND s."unitId" = ${g.unitId} AND ${sessionWhere}
    ),
    ty AS (
      SELECT t."id", t."eventId", t."quota" FROM "TicketType" t
       WHERE t."tenantId" = ${g.tenantId} AND t."unitId" = ${g.unitId} AND t."active" = true AND t."eventId" IN (SELECT DISTINCT "eventId" FROM ss)
    ),
    gr AS (SELECT v."g" FROM (VALUES ${gv}) AS v("g")),
    st AS (
      SELECT ss."id" AS "sid", ty."id" AS "tid", (q."id" IS NOT NULL) AS "hasRow",
             COALESCE(q."quota", ty."quota") AS "quota", COALESCE(q."sold", i."sold", 0) AS "sold", COALESCE(q."held", i."held", 0) AS "held",
             COALESCE(q."quota", ty."quota") - COALESCE(q."sold", i."sold", 0) - COALESCE(q."held", i."held", 0) AS "base"
        FROM ss JOIN ty ON ty."eventId" = ss."eventId"
        LEFT JOIN "TicketChannelQuota" q ON q."sessionId" = ss."id" AND q."ticketTypeId" = ty."id" AND q."channel" = '*' AND q."tenantId" = ${g.tenantId} AND q."unitId" = ${g.unitId}
        LEFT JOIN LATERAL (SELECT x."sold", x."held" FROM ticket_v2_i1(${g.tenantId}, ${g.unitId}, ss."id", ty."id") x WHERE q."id" IS NULL) i ON true
    ),
    pt AS (
      SELECT st."sid", gr."g", st."tid",
             GREATEST(0, LEAST(GREATEST(0, st."base"), c."quota" - c."sold" - c."held", a."quota" - a."sold" - a."held", ss."capRaw"))::int AS "v"
        FROM st CROSS JOIN gr JOIN ss ON ss."id" = st."sid"
        LEFT JOIN "TicketChannelQuota" c ON gr."g" <> '*' AND c."sessionId" = st."sid" AND c."ticketTypeId" = st."tid" AND c."channel" = gr."g" AND c."tenantId" = ${g.tenantId} AND c."unitId" = ${g.unitId}
        LEFT JOIN "TicketChannelQuota" a ON gr."g" <> '*' AND a."sessionId" = st."sid" AND a."ticketTypeId" IS NULL AND a."channel" = gr."g" AND a."tenantId" = ${g.tenantId} AND a."unitId" = ${g.unitId}
    ),
    lf AS (
      SELECT ag."sid", ag."g", GREATEST(0, LEAST(ag."s", a."quota" - a."sold" - a."held", ss."capRaw"))::int AS "pl"
        FROM (SELECT ss."id" AS "sid", gr."g", COALESCE(sum(pt."v"), 0)::int AS "s"
                FROM ss CROSS JOIN gr LEFT JOIN pt ON pt."sid" = ss."id" AND pt."g" = gr."g" GROUP BY ss."id", gr."g") ag
        JOIN ss ON ss."id" = ag."sid"
        LEFT JOIN "TicketChannelQuota" a ON ag."g" <> '*' AND a."sessionId" = ag."sid" AND a."ticketTypeId" IS NULL AND a."channel" = ag."g" AND a."tenantId" = ${g.tenantId} AND a."unitId" = ${g.unitId}
    )`;
}

type SessRow = {
  id: string; eventId: string; startsAt: Date; endsAt: Date | null; localDate: string; status: string; capacity: number | null;
  sold: number; held: number; reserved: number; cutoffAt: Date | null; createdAt: Date; updatedAt: Date; lefts: Record<string, number> | null;
};
/** รอบ + ที่ว่างทุกกลุ่ม (คำสั่งเดียว) */
async function sessionsWithLeft(db: Db, g: G, where: Prisma.Sql, groups: readonly string[]): Promise<SessRow[]> {
  return db.$queryRaw<SessRow[]>(Prisma.sql`
    WITH ${leftCtes(g, where, groups)}
    SELECT ss."id", ss."eventId", ss."startsAt", ss."endsAt", ss."localDate", ss."status", ss."capacity", ss."sold", ss."held", ss."reserved",
           ss."cutoffAt", ss."createdAt", ss."updatedAt", (SELECT jsonb_object_agg(lf."g", lf."pl") FROM lf WHERE lf."sid" = ss."id") AS "lefts"
      FROM ss ORDER BY ss."startsAt", ss."id"`);
}
const leftOf = (s: SessRow, grp = "*") => num(s.lefts?.[grp]);

// ═══════════════════════ loadTicketListVM (B1) ═══════════════════════
const LIST_IN = z.object({ unitId: ID }).strict();

/** การ์ดอีเวนต์ของหน่วย (ไม่ archived · ≤ 200 · ลำดับเดียวกับ listEvents) + ประเภทตั้งต้น K3 + สิทธิ์ */
export async function loadTicketListVM(ctx: TicketScreenCtx, input: unknown, opts?: ScreenOpts) {
  const gate = await open(ctx, input);
  if (isFail(gate)) return gate;
  if (!gate.canAny(TICKET_ACTIONS)) return forbidden("ticket.*");
  const p = LIST_IN.safeParse(input);
  if (!p.success) return invalid(p.error);
  const g: G = { tenantId: gate.tenantId, unitId: gate.unitId };
  const db = dbOf(g, opts);
  const now = nowOf(opts);
  const events = await db.$queryRaw<
    { id: string; name: string; nameEn: string | null; saleMode: string; status: string; venue: string | null; startAt: Date; endAt: Date | null; typeCount: number; minPriceSatang: number | null }[]
  >(Prisma.sql`
    SELECT e."id", e."name", e."nameEn", e."saleMode", e."status"::text AS "status", e."venue", e."startAt", e."endAt",
           (SELECT count(*)::int FROM "TicketType" t WHERE t."eventId" = e."id" AND t."active" = true AND t."tenantId" = ${g.tenantId} AND t."unitId" = ${g.unitId}) AS "typeCount",
           (SELECT min(t."priceSatang")::int FROM "TicketType" t WHERE t."eventId" = e."id" AND t."active" = true AND t."tenantId" = ${g.tenantId} AND t."unitId" = ${g.unitId}) AS "minPriceSatang"
      FROM "TicketEvent" e
     WHERE e."tenantId" = ${g.tenantId} AND e."unitId" = ${g.unitId} AND e."archivedAt" IS NULL
     ORDER BY e."startAt" DESC, e."id" DESC
     LIMIT ${LIST_MAX + 1}`);
  // เกินเพดาน ⇒ hasMore (ห้ามตัดเงียบ · รอบแก้ MINOR-10)
  const hasMore = events.length > LIST_MAX;
  if (hasMore) events.length = LIST_MAX;
  const ids = events.map((e) => e.id);
  const [settings, sessions] = await Promise.all([
    resolveSettingsMany({ tenantId: g.tenantId }, [K2, K3, OPEN_DATED_KEY], [{ unitId: g.unitId }, ...ids.map((id) => ({ unitId: g.unitId, productId: id }))], now), // a3-1: สวิตช์ในชุดเดิม
    ids.length ? sessionsWithLeft(db, g, Prisma.sql`s."eventId" = ANY(${ids}::text[]) AND s."status" <> 'CANCELLED'`, ["*"]) : Promise.resolve([] as SessRow[]),
  ]);
  const byEvent = new Map<string, SessRow[]>();
  for (const s of sessions) byEvent.set(s.eventId, [...(byEvent.get(s.eventId) ?? []), s]);
  const k3 = Array.isArray(settings[0]?.[K3]?.value) ? (settings[0][K3].value as unknown[]) : [];
  return {
    ok: true as const,
    events: events.map((e, i) => {
      const k2 = num(settings[i + 1]?.[K2]?.value);
      const ss = byEvent.get(e.id) ?? [];
      let openSessions = 0, sold = 0, held = 0, stillForSale = 0;
      let next: SessRow | null = null;
      for (const s of ss) {
        sold += num(s.sold);
        held += num(s.held);
        if (effectiveStatusOf(s, e.saleMode, k2, now) === "OPEN" && eventOpen(e.status)) {
          openSessions++;
          stillForSale += leftOf(s);
        }
        if (s.startsAt.getTime() > now.getTime() && (!next || s.startsAt.getTime() < next.startsAt.getTime())) next = s;
      }
      return {
        id: e.id, name: e.name, nameEn: e.nameEn, saleMode: e.saleMode, status: e.status, venue: e.venue, startAt: iso(e.startAt), endAt: iso(e.endAt),
        nextSession: next ? { id: next.id, startsAt: iso(next.startsAt), effectiveStatus: effectiveStatusOf(next, e.saleMode, k2, now) } : null,
        openSessions, sold, held, stillForSale, typeCount: num(e.typeCount), minPriceSatang: e.minPriceSatang === null ? null : num(e.minPriceSatang),
      };
    }),
    defaultTypesFromK3: k3.filter(isRec).map((r) => ({ code: String(r.code ?? ""), labelTh: String(r.labelTh ?? ""), ageFrom: intOrNull(r.ageFrom), ageTo: intOrNull(r.ageTo) })),
    hasMore,
    openDatedEnabled: openDatedOf(settings[0] ?? {}), // K1.2 a3-1 ▸ ค่าสวิตช์ OQ261 ของหน่วย ◂
    perms: permsOf(gate),
  };
}

// ═══════════════════════ loadTicketEventVM (B2–B5 B7) ═══════════════════════
const EVENT_IN = z.object({ unitId: ID, eventId: ID, from: YMD.optional(), to: YMD.optional(), sessionId: ID.optional() }).strict();

const REASON = {
  noPermSession: "ไม่มีสิทธิ์แก้รอบ",
  cancelled: "รอบนี้ถูกยกเลิกแล้ว",
  hasOrders: "รอบนี้มีคนซื้อหรือถือตั๋วไว้แล้ว",
} as const;

/** หน้าอีเวนต์: สรุป · ช่วงวัน · รอบในช่วง (ที่ว่างรวม + 4 กลุ่ม) · ประเภท · ค่าตั้ง · สิทธิ์ · แผงรอบเมื่อส่ง sessionId */
export async function loadTicketEventVM(ctx: TicketScreenCtx, input: unknown, opts?: ScreenOpts) {
  const gate = await open(ctx, input);
  if (isFail(gate)) return gate;
  if (!gate.canAny(TICKET_ACTIONS)) return forbidden("ticket.*");
  const p = EVENT_IN.safeParse(input);
  if (!p.success) return invalid(p.error);
  const inp = p.data;
  const g: G = { tenantId: gate.tenantId, unitId: gate.unitId };
  const db = dbOf(g, opts);
  const now = nowOf(opts);
  // ── ช่วงวัน (ค่าเริ่ม 14 วันจากวันไทยของ now · สูงสุด 62) ──
  const fromDay = inp.from ? dayOfYmd(inp.from) : thDayOf(now);
  const toDay = inp.to ? dayOfYmd(inp.to) : fromDay + DEFAULT_RANGE_DAYS - 1;
  const span = toDay - fromDay + 1;
  if (!Number.isFinite(span) || span < 1 || span > MAX_RANGE_DAYS) return { ok: false as const, code: "VALIDATION" as const, reason: "RANGE", details: { fields: ["from", "to"], maxDays: MAX_RANGE_DAYS } };

  // 1) อีเวนต์
  const [ev] = await db.$queryRaw<
    { id: string; name: string; nameEn: string | null; description: string | null; venue: string | null; coverImageUrl: string | null; saleMode: string; status: string; startAt: Date; endAt: Date | null; publishedAt: Date | null; archivedAt: Date | null }[]
  >(Prisma.sql`
    SELECT "id", "name", "nameEn", "description", "venue", "coverImageUrl", "saleMode", "status"::text AS "status", "startAt", "endAt", "publishedAt", "archivedAt"
      FROM "TicketEvent" WHERE "id" = ${inp.eventId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`);
  if (!ev) return { ok: false as const, code: "NOT_FOUND" as const, reason: "NOT_FOUND" };

  const [settingsArr, types, sessions, orderCounts, summaryRows] = await Promise.all([
    resolveSettingsMany({ tenantId: g.tenantId }, [K2, K11, OPEN_DATED_KEY], [{ unitId: g.unitId, productId: ev.id }], now), // a3 r1 (MAJOR-1): สวิตช์ในชุดเดิม
    // 2) ประเภท (active + ปิด) + ขายรวมทุกรอบ (ตั๋วไม่ VOID ของออเดอร์ PENDING|PAID)
    db.$queryRaw<
      { id: string; name: string; nameEn: string | null; description: string | null; priceSatang: number; quota: number; active: boolean; sortOrder: number; validDays: number | null; maxEntries: number; soldAllSessions: number }[]
    >(Prisma.sql`
      SELECT t."id", t."name", t."nameEn", t."description", t."priceSatang", t."quota", t."active", t."sortOrder", t."validDays", t."maxEntries",
             (SELECT count(*)::int FROM "TicketAdmission" a JOIN "TicketOrder" o ON o."id" = a."orderId" AND o."tenantId" = a."tenantId"
               WHERE a."ticketTypeId" = t."id" AND a."tenantId" = ${g.tenantId} AND a."unitId" = ${g.unitId} AND a."status" <> 'VOID' AND o."status" IN ('PENDING', 'PAID')) AS "soldAllSessions"
        FROM "TicketType" t WHERE t."eventId" = ${ev.id} AND t."tenantId" = ${g.tenantId} AND t."unitId" = ${g.unitId}
       ORDER BY t."sortOrder", t."createdAt", t."id"`),
    // 3) รอบทั้งอีเวนต์ + ที่ว่างรวม/4 กลุ่ม (คำสั่งเดียว · สรุป "ยังขายได้" ต้องใช้ทุกรอบ)
    sessionsWithLeft(db, g, Prisma.sql`s."eventId" = ${ev.id}`, ["*", ...QUOTA_GROUPS]),
    // 4) ออเดอร์ต่อรอบ (ไม่นับยกเลิก)
    // K1.2 a3-0 (A3-M1) ▸ ค้างจ่าย = PENDING ที่ไม่มี hold ACTIVE · ต่อในคำสั่งเดียวกัน (งบคิวรีไม่เพิ่ม) ◂
    db.$queryRaw<{ sessionId: string; n: number; pending: number }[]>(Prisma.sql`
      SELECT o."sessionId", count(*)::int AS "n",
             (count(*) FILTER (WHERE o."status" = 'PENDING' AND (h."id" IS NULL OR h."status" <> 'ACTIVE')))::int AS "pending"
        FROM "TicketOrder" o LEFT JOIN "TicketHold" h ON h."id" = o."holdId" AND h."tenantId" = o."tenantId"
       WHERE o."eventId" = ${ev.id} AND o."tenantId" = ${g.tenantId} AND o."unitId" = ${g.unitId} AND o."sessionId" IS NOT NULL AND o."status" <> 'CANCELLED'
       GROUP BY o."sessionId"`),
    // 5) สรุปเงิน/เช็กอิน (คำสั่งเดียว · scalar subquery)
    db.$queryRaw<{ paidOrders: number; paidRevenueSatang: number; checkedIn: number; admissionsTotal: number }[]>(Prisma.sql`
      SELECT (SELECT count(*)::int FROM "TicketOrder" WHERE "eventId" = ${ev.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" = 'PAID') AS "paidOrders",
             (SELECT COALESCE(sum("totalSatang"), 0)::int FROM "TicketOrder" WHERE "eventId" = ${ev.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" = 'PAID') AS "paidRevenueSatang",
             (SELECT count(*)::int FROM "TicketAdmission" WHERE "eventId" = ${ev.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}
                 AND "status" <> 'VOID' AND ("status" = 'CHECKED_IN' OR "entries" >= 1)) AS "checkedIn",
             (SELECT count(*)::int FROM "TicketAdmission" WHERE "eventId" = ${ev.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}
                 AND "status" IN ('VALID', 'CHECKED_IN')) AS "admissionsTotal"`),
  ]);
  const settings = settingsArr[0] ?? {};
  const k2 = num(settings[K2]?.value);
  const k11 = pctOf(settings[K11]?.value);
  const ordersBy = new Map(orderCounts.map((r) => [r.sessionId, num(r.n)]));
  const pendingBy = new Map(orderCounts.map((r) => [r.sessionId, num(r.pending)]));
  const evOpen = eventOpen(ev.status);

  // ── สรุปทั้งอีเวนต์ (รอบไม่ยกเลิก) ──
  let sold = 0, held = 0, stillForSale = 0, openSessions = 0, totalSessions = 0;
  for (const s of sessions) {
    if (s.status === "CANCELLED") continue;
    totalSessions++;
    sold += num(s.sold);
    held += num(s.held);
    if (evOpen && effectiveStatusOf(s, ev.saleMode, k2, now) === "OPEN") {
      openSessions++;
      stillForSale += leftOf(s);
    }
  }
  const sm = summaryRows[0];

  // ── รอบในช่วง + วัน ──
  const fromYmd = ymdOf(fromDay), toYmd = ymdOf(toDay);
  // K1.2 a3-1 ▸ OPEN_DATED: ช่วงที่ [localDate, วันสุดท้าย] ทับ [from, to] · SESSION เดิม ◂
  const od = ev.saleMode === SALE_MODE_OPEN_DATED;
  const lastDayOf = (s: SessRow) => (od ? windowLastDayOf(s) : s.localDate);
  const inRange = sessions.filter((s) => (od ? s.localDate <= toYmd && lastDayOf(s) >= fromYmd : s.localDate >= fromYmd && s.localDate <= toYmd));
  const sessionsOut = inRange.map((s) => ({
    id: s.id,
    startsAt: iso(s.startsAt),
    endsAt: iso(s.endsAt),
    localDate: s.localDate,
    lastDay: lastDayOf(s), // K1.2 a3-1 (SN-7) ▸ วันสุดท้ายของช่วง (SESSION = localDate) ◂
    status: s.status,
    effectiveStatus: effectiveStatusOf(s, ev.saleMode, k2, now),
    cutoffAt: iso(s.cutoffAt),
    effectiveCutoff: iso(effectiveCutoffOf(s, ev.saleMode, k2)),
    cutoffFromSetting: s.cutoffAt === null,
    capacity: s.capacity === null ? null : num(s.capacity),
    sold: num(s.sold),
    held: num(s.held),
    reserved: num(s.reserved),
    left: leftOf(s),
    leftByGroup: Object.fromEntries(QUOTA_GROUPS.map((x) => [x, leftOf(s, x)])),
    orderCount: ordersBy.get(s.id) ?? 0,
    pendingOrders: pendingBy.get(s.id) ?? 0,
  }));
  const dayMap = new Map<string, { localDate: string; n: number; sold: number; held: number; cap: number; closedByShop: number; cancelled: number; pendingOrders: number }>();
  for (const s of inRange) {
    const d = dayMap.get(s.localDate) ?? { localDate: s.localDate, n: 0, sold: 0, held: 0, cap: 0, closedByShop: 0, cancelled: 0, pendingOrders: 0 };
    d.pendingOrders += pendingBy.get(s.id) ?? 0;
    if (s.status === "CANCELLED") d.cancelled++;
    else {
      d.n++;
      d.sold += num(s.sold);
      d.held += num(s.held);
      d.cap += num(s.sold) + num(s.held) + leftOf(s); // "ขาย·ถือ จาก {cap}" = ที่นั่งทั้งหมดของรอบไม่ยกเลิก (ขาย + ถือ + ยังว่าง)
      if (s.status === "CLOSED") d.closedByShop++;
    }
    dayMap.set(s.localDate, d);
  }

  // ── แผงรอบ ──
  let panel: Record<string, unknown> | null = null;
  if (inp.sessionId) {
    const s = sessions.find((x) => x.id === inp.sessionId);
    if (!s) return { ok: false as const, code: "NOT_FOUND" as const, reason: "NOT_FOUND" };
    panel = await loadPanel(db, g, gate, ev, s, types, k11);
  }

  // K1.2 a3-1 (SN-7) ▸ validityPreview ต่อประเภท = ตั๋วที่ขายตอน now ได้ช่วงไหน — ช่วงอ้างอิง = ช่วงไม่ยกเลิกที่ยังไม่จบ เริ่มก่อนสุด (OC-9: ทดสอบช่วงเดียว) · SESSION = null ◂
  const refWin = od ? sessions.filter((s) => s.status !== "CANCELLED" && s.endsAt !== null && s.endsAt.getTime() > now.getTime())[0] ?? null : null;
  const previewOf = (validDays: number | null) => {
    if (!refWin) return null;
    const v = validityOf({ now, startsAt: refWin.startsAt, endsAt: refWin.endsAt, validDays });
    return v ? { validFrom: iso(v.validFrom), validTo: iso(v.validTo), lastDay: v.lastDay } : null;
  };
  const perms = permsOf(gate);
  return {
    ok: true as const,
    event: {
      id: ev.id, name: ev.name, nameEn: ev.nameEn, description: ev.description, venue: ev.venue, coverImageUrl: ev.coverImageUrl, saleMode: ev.saleMode,
      status: ev.status, startAt: iso(ev.startAt), endAt: iso(ev.endAt), publishedAt: iso(ev.publishedAt), archivedAt: iso(ev.archivedAt),
    },
    canMarkPaid: perms.canMarkPaid && ev.status !== "CANCELLED",
    summary: {
      sold, held, stillForSale, openSessions, totalSessions,
      paidRevenueSatang: num(sm?.paidRevenueSatang), paidOrders: num(sm?.paidOrders), checkedIn: num(sm?.checkedIn), admissionsTotal: num(sm?.admissionsTotal),
    },
    range: { from: fromYmd, to: toYmd, prevFrom: ymdOf(fromDay - span), nextFrom: ymdOf(toDay + 1) },
    days: [...dayMap.values()].sort((a, b) => a.localDate.localeCompare(b.localDate)),
    sessions: sessionsOut,
    types: types.map((t) => ({
      id: t.id, name: t.name, nameEn: t.nameEn, description: t.description, priceSatang: num(t.priceSatang), quota: num(t.quota), active: t.active,
      sortOrder: num(t.sortOrder), validDays: t.validDays === null ? null : num(t.validDays), maxEntries: num(t.maxEntries), soldAllSessions: num(t.soldAllSessions),
      validityPreview: previewOf(t.validDays === null ? null : num(t.validDays)),
    })),
    k11,
    k2Minutes: k2,
    openDatedEnabled: openDatedOf(settings), // K1.2 a3 r1 (MAJOR-1) ▸ ค่าสวิตช์ OQ261 ของหน่วย (ชื่อเดียวกับ loadTicketListVM) ◂
    perms,
    panel,
  };
}

/** แผงรอบ (≤ 3 คำสั่ง): typeRows + leftForCounter · groupRows (ไม่มีแถว ⇒ i1c 4 กลุ่มคำสั่งเดียว) · cancelledAt (เฉพาะรอบยกเลิก) */
async function loadPanel(
  db: Db, g: G, gate: TicketUnitGate,
  _ev: { saleMode: string }, // a3 r1: ไม่ใช้แล้ว (editTimeReason ไม่แยกโหมด) · คงลายเซ็น
  s: SessRow,
  types: readonly { id: string; active: boolean; quota: number }[],
  k11: Record<string, number | null>,
) {
  const [typeRows, groupRows] = await Promise.all([
    db.$queryRaw<{ tid: string; quota: number; sold: number; held: number; counter: number | null }[]>(Prisma.sql`
      WITH ${leftCtes(g, Prisma.sql`s."id" = ${s.id}`, ["COUNTER"])}
      SELECT st."tid", st."quota", st."sold", st."held", pt."v" AS "counter"
        FROM st LEFT JOIN pt ON pt."sid" = st."sid" AND pt."tid" = st."tid" AND pt."g" = 'COUNTER'
       ORDER BY st."tid"`),
    db.$queryRaw<{ g: string; hasRow: boolean; quota: number | null; sold: number; held: number }[]>(Prisma.sql`
      SELECT v."g", (q."id" IS NOT NULL) AS "hasRow", q."quota", COALESCE(q."sold", i."sold", 0) AS "sold", COALESCE(q."held", i."held", 0) AS "held"
        FROM (VALUES ('WEB'::text), ('COUNTER'), ('AGENT_PORTAL'), ('OTA')) AS v("g")
        LEFT JOIN "TicketChannelQuota" q ON q."sessionId" = ${s.id} AND q."ticketTypeId" IS NULL AND q."channel" = v."g" AND q."tenantId" = ${g.tenantId} AND q."unitId" = ${g.unitId}
        LEFT JOIN LATERAL (SELECT x."sold", x."held" FROM ticket_v2_i1c(${g.tenantId}, ${g.unitId}, ${s.id}, NULL::text, v."g") x WHERE q."id" IS NULL) i ON true`),
  ]);
  // ฐานของคำแนะนำ K11 = ความจุรอบ ไม่งั้น Σ โควตา (type,"*") ของประเภท active (แบบเดียวกับ createSessions)
  const base = s.capacity !== null ? num(s.capacity) : typeRows.reduce((a, r) => a + num(r.quota), 0);
  const byGroup = new Map(groupRows.map((r) => [r.g, r]));
  const active = new Set(types.filter((t) => t.active).map((t) => t.id));
  const used = num(s.sold) + num(s.held) + num(s.reserved);
  const canSessions = gate.can("ticket.session.edit");
  // K1.2 a3 r1 (MAJOR-1 · ผู้คุมอนุญาตบรรทัดนี้) ▸ ช่วง OPEN_DATED ใช้กติกาเดียวกับรอบเวลา (= updateSession: ยอด > 0 แก้ได้เฉพาะ cutoffAt) ◂
  const editTimeReason = !canSessions ? REASON.noPermSession : s.status === "CANCELLED" ? REASON.cancelled : used > 0 ? REASON.hasOrders : null;
  const cancelReason = !canSessions ? REASON.noPermSession : s.status === "CANCELLED" ? REASON.cancelled : used > 0 ? REASON.hasOrders : null;
  let cancelledAt: string | null = null;
  if (s.status === "CANCELLED") {
    // D4: แถว audit ล่าสุดที่ยกเลิกรอบนี้ (ไม่มีดัชนี targetId ⇒ ผูก tenantId + action + createdAt ≥ รอบ.createdAt) · ไม่พบ ⇒ updatedAt (ค่าโดยประมาณ)
    const [a] = await db.$queryRaw<{ at: Date }[]>(Prisma.sql`
      SELECT "createdAt" AS "at" FROM "AuditLog"
       WHERE "tenantId" = ${g.tenantId} AND "action" = 'ticket.session.status' AND "createdAt" >= ${s.createdAt}
         AND "targetId" = ${s.id} AND "after"->>'status' = 'CANCELLED'
       ORDER BY "createdAt" DESC LIMIT 1`);
    cancelledAt = iso(a?.at ?? s.updatedAt);
  }
  return {
    typeRows: typeRows
      .filter((r) => active.has(r.tid))
      .map((r) => ({ ticketTypeId: r.tid, quota: num(r.quota), sold: num(r.sold), held: num(r.held), left: Math.max(0, num(r.quota) - num(r.sold) - num(r.held)) })),
    groupRows: QUOTA_GROUPS.map((grp) => {
      const r = byGroup.get(grp);
      const has = r?.hasRow === true;
      const pct = k11[grp];
      return {
        group: grp,
        quota: has ? num(r?.quota) : null,
        sold: num(r?.sold),
        held: num(r?.held),
        left: has ? Math.max(0, num(r?.quota) - num(r?.sold) - num(r?.held)) : null,
        hasRow: has,
        k11Suggest: pct === null || pct === undefined ? null : Math.floor((pct * base) / 100),
      };
    }),
    leftForCounter: Object.fromEntries(typeRows.filter((r) => active.has(r.tid)).map((r) => [r.tid, num(r.counter)])),
    canEditTime: editTimeReason === null,
    editTimeReason,
    canCancel: cancelReason === null,
    cancelReason,
    cancelledAt,
  };
}

// ═══════════════════════ listSessionOrders (D3) ═══════════════════════
const ORDERS_IN = z.object({ unitId: ID, sessionId: ID, page: z.number().int().min(1).max(100_000).default(1), pageSize: z.number().int().min(1).max(50).default(20) }).strict();

/** ออเดอร์ของรอบ แบ่งหน้า · ORDER BY createdAt DESC, id DESC · สิทธิ์ ticket.order.create|markPaid|cancel อย่างใดอย่างหนึ่ง */
export async function listSessionOrders(ctx: TicketScreenCtx, input: unknown, opts?: ScreenOpts) {
  const gate = await open(ctx, input);
  if (isFail(gate)) return gate;
  if (!gate.canAny(["ticket.order.create", "ticket.order.markPaid", "ticket.order.cancel"])) return forbidden("ticket.order.create");
  const p = ORDERS_IN.safeParse(input);
  if (!p.success) return invalid(p.error);
  const { sessionId, page, pageSize } = p.data;
  const g: G = { tenantId: gate.tenantId, unitId: gate.unitId };
  const db = dbOf(g, opts);
  const [head] = await db.$queryRaw<{ id: string; evStatus: string }[]>(Prisma.sql`
    SELECT s."id", e."status"::text AS "evStatus" FROM "TicketSession" s JOIN "TicketEvent" e ON e."id" = s."eventId" AND e."tenantId" = s."tenantId"
     WHERE s."id" = ${sessionId} AND s."tenantId" = ${g.tenantId} AND s."unitId" = ${g.unitId}`);
  if (!head) return { ok: false as const, code: "NOT_FOUND" as const, reason: "NOT_FOUND" };
  const [rows, totalRows] = await Promise.all([
    db.$queryRaw<
      { id: string; orderNo: string; code: string | null; buyerName: string; buyerPhone: string | null; qty: number; totalSatang: number; status: string; paidAt: Date | null; createdAt: Date; group: string; online: boolean }[]
    >(Prisma.sql`
      SELECT o."id", o."orderNo", o."code", o."buyerName", o."buyerPhone",
             (SELECT count(*)::int FROM "TicketAdmission" a WHERE a."orderId" = o."id" AND a."tenantId" = o."tenantId") AS "qty",
             o."totalSatang", o."status"::text AS "status", o."paidAt", o."createdAt",
             CASE WHEN h."channel" IS NOT NULL THEN ticket_v2_qgroup(h."channel") WHEN o."channel" = 'ONLINE' THEN 'WEB' ELSE 'COUNTER' END AS "group",
             COALESCE(h."channel" = ANY(${[...PUBLIC_SELL_CHANNELS]}::text[]) AND h."idempotencyKey" LIKE 'pu:%', false) AS "online"
        FROM "TicketOrder" o
        LEFT JOIN "TicketHold" h ON h."id" = o."holdId" AND h."tenantId" = o."tenantId"
       WHERE o."sessionId" = ${sessionId} AND o."tenantId" = ${g.tenantId} AND o."unitId" = ${g.unitId}
       ORDER BY o."createdAt" DESC, o."id" DESC
       LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`),
    db.$queryRaw<{ n: number }[]>(Prisma.sql`
      SELECT count(*)::int AS "n" FROM "TicketOrder" WHERE "sessionId" = ${sessionId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`),
  ]);
  const canPay = gate.can("ticket.order.markPaid") && head.evStatus !== "CANCELLED";
  const canCancel = gate.can("ticket.order.cancel");
  return {
    ok: true as const,
    rows: rows.map((r) => ({
      id: r.id, orderNo: r.orderNo, code: r.code, buyerName: r.buyerName, buyerPhone: r.buyerPhone, qty: num(r.qty), totalSatang: num(r.totalSatang),
      status: r.status, paidAt: iso(r.paidAt), createdAt: iso(r.createdAt), group: r.group,
      online: r.online, phoneMasked: maskPhone(r.buyerPhone), // K1.3 b2c ▸ ลูกค้าซื้อเองบนเว็บ (กติกาเดียวกับ publicOriginOf ที่ตัดสินวิธีจ่าย) · เบอร์ปิดบังไว้จับคู่เงินโอน ◂
      canMarkPaid: r.status === "PENDING" && canPay,
      canCancel: (r.status === "PENDING" || r.status === "PAID") && canCancel,
    })),
    total: num(totalRows[0]?.n),
    page,
  };
}

// ═══════════════════════ previewTypeDefaultQuota (D8) ═══════════════════════
const PREVIEW_IN = z.object({ unitId: ID, ticketTypeId: ID, quota: z.number().int().min(0).max(1_000_000) }).strict();

/** ผลที่ setTypeDefaultQuota(FUTURE_OPEN) จะได้ (คำสั่งเดียว · ไม่ล็อก · ชุดรอบนิยามเดียวกัน · แถว (type,"*") ที่ไม่มี ⇒ I-1) */
export async function previewTypeDefaultQuota(ctx: TicketScreenCtx, input: unknown, opts?: ScreenOpts) {
  const gate = await open(ctx, input);
  if (isFail(gate)) return gate;
  if (!gate.can("ticket.quota.edit")) return forbidden("ticket.quota.edit");
  const p = PREVIEW_IN.safeParse(input);
  if (!p.success) return invalid(p.error);
  const { ticketTypeId, quota } = p.data;
  const g: G = { tenantId: gate.tenantId, unitId: gate.unitId };
  const db = dbOf(g, opts);
  const now = nowOf(opts);
  const [r] = await db.$queryRaw<{ found: number; n: number; failTotal: number; fail: { sessionId: string; startsAt: string; sold: number; held: number }[] | null }[]>(Prisma.sql`
    WITH ty AS (SELECT "id", "eventId" FROM "TicketType" WHERE "id" = ${ticketTypeId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}),
    fs AS (
      SELECT s."id", s."startsAt" FROM "TicketSession" s JOIN ty ON ty."eventId" = s."eventId"
       WHERE s."tenantId" = ${g.tenantId} AND s."unitId" = ${g.unitId} AND s."status" <> 'CANCELLED' AND s."startsAt" > ${now.toISOString()}::timestamp
    ),
    rs AS (
      SELECT fs."id", fs."startsAt", COALESCE(q."sold", i."sold", 0) AS "sold", COALESCE(q."held", i."held", 0) AS "held"
        FROM fs
        LEFT JOIN "TicketChannelQuota" q ON q."sessionId" = fs."id" AND q."ticketTypeId" = ${ticketTypeId} AND q."channel" = '*' AND q."tenantId" = ${g.tenantId} AND q."unitId" = ${g.unitId}
        LEFT JOIN LATERAL (SELECT x."sold", x."held" FROM ticket_v2_i1(${g.tenantId}, ${g.unitId}, fs."id", ${ticketTypeId}) x WHERE q."id" IS NULL) i ON true
    ),
    bad AS (SELECT * FROM rs WHERE "sold" + "held" > ${quota})
    SELECT (SELECT count(*)::int FROM ty) AS "found", (SELECT count(*)::int FROM fs) AS "n", (SELECT count(*)::int FROM bad) AS "failTotal",
           (SELECT json_agg(json_build_object('sessionId', b."id", 'startsAt', to_char(b."startsAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'sold', b."sold", 'held', b."held"))
              FROM (SELECT * FROM bad ORDER BY "startsAt", "id" LIMIT 50) b) AS "fail"`);
  if (!r || num(r.found) === 0) return { ok: false as const, code: "NOT_FOUND" as const, reason: "NOT_FOUND" };
  const n = num(r.n);
  return {
    ok: true as const,
    futureOpen: n,
    fail: (r.fail ?? []).map((x) => ({ sessionId: x.sessionId, startsAt: x.startsAt, sold: num(x.sold), held: num(x.held) })),
    failTotal: num(r.failTotal),
    tooMany: n > PREVIEW_MAX,
  };
}
