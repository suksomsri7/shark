// ─────────────────────────────────────────────────────────────
// agency/agent-sell.ts — ทางเข้าของเอเจนซี่: ดูที่ว่าง · ถือ/ขอ · ปล่อย · ถอนคำขอ · hold ของฉัน (RUN TRIPS A1.4a2 · ใบสั่ง ledger/trips-briefs/A1.4.md §1.5 §1.8 §5.5 · มติ §15)
//
// 🔴 ส่งออกทาง agency/agent-side.ts เท่านั้น (ไม่อยู่บน facade index.ts) · ไม่ import agent-side (a1.2 S-12) · actor = { agentUserId } ที่มาจาก session (agent-auth = ใบ A2.x)
// 🔴 ผู้กระทำ → บัญชีของร้านเป้าหมาย: สมาชิก active (entry.listAgentAccountsOfUser) ของร้านที่พบรอบ/hold/คำขอ · ร้านอื่น/ไม่มี ⇒ NOT_FOUND ข้อความเดียว ·
//    บทบาท OWNER ADMIN SALES (ACCOUNTING ⇒ FORBIDDEN) · ประตูสถานะบัญชีตัดสินใน tx ของ trips (0′ agentAccountAdmits)
// 🔴 rate limit (ก่อนเปิด tx · §1.5): ถัง "agency:hold:<tenant>:<agent>" · AGENT_SELL_LIMITS.holdsPerHour (ป้องกันระบบ ไม่ใช่ค่าธุรกิจ)
// 🔴 ตาราง tenant ผ่าน tenantDb เท่านั้น (F5) · audit SYSTEM actorId = AgentAccountMember.id (แบบ entry.auditAgentInTx) · ไม่มีข้อมูลบุคคลในผล/audit (PDPA)
// 🔴 ช่องทางเป็น input ของผู้เรียก (AGENT_PORTAL | AGENT_LINK | AGENT_API · ไม่ส่ง = AGENT_PORTAL) — trips ตรวจซ้ำด้วย parseAgentCtx
// ─────────────────────────────────────────────────────────────
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { tenantDb } from "@/lib/core/db";
import { checkRateLimitDb } from "@/lib/core/rate-limit-db";
import { agencyFail, type AgencyFail } from "./accounts-core";
import { AGENT_CHANNELS, AGENT_SELL_LIMITS } from "./allotment-core";
import { listAgentAccountsOfUser } from "./entry";
import { accountsInScope, type PortalScope } from "./portal-core";
import {
  SellAbort,
  agencyTx,
  capacityPolicies,
  departureFacts,
  guarded,
  halt,
  nowOf,
  parseIn,
  sellPolicyLoader,
  trips,
  tripsCtx,
  tripsFailOf,
  unwrapTrips,
  ymdOf,
  type Db,
  type TripsMod,
} from "./requests";

type Tx = Prisma.TransactionClient;
export type AgentSellOpts = { now?: Date };
const SELL_ROLES: ReadonlySet<string> = new Set(["OWNER", "ADMIN", "SALES"]);
const PORTAL_READ_ROLES: ReadonlySet<string> = new Set(["OWNER", "ADMIN", "SALES", "ACCOUNTING"]);
const RATE_WINDOW_MS = 3_600_000;
const ACTOR = z.object({ agentUserId: z.string().min(1).max(64) }).strict();
const TID = z.string().trim().min(1).max(128);
const CHANNEL = z.enum(AGENT_CHANNELS).optional();
type Seat = { tenantId: string; agentAccountId: string; agentUserId: string; memberId: string; tierId: string | null; unitIds: string[] };

/** A1.4a2 P5: รอบ/สินค้าของหน่วยนอก unitIds ⇒ NOT_FOUND ข้อความเดียวกับไม่มีจริง (ไม่ยืนยันว่ามีอยู่ · กฎเดียว agentAccountAdmits · สถานะบัญชีตัดสินที่ 0′) */
const unitGate = (t: TripsMod, unitIds: string[], unitId: string): boolean => t.agentAccountAdmits({ status: "ACTIVE", unitIds }, unitId);
/**
 * ผู้กระทำ → บัญชีในร้านที่ `find` พบเป้าหมาย (ลองทุกร้านที่ผู้ใช้เป็นสมาชิก active) · ไม่พบ ⇒ NOT_FOUND · บทบาทขายไม่ได้ ⇒ FORBIDDEN
 * unitOf (Q1 · มติ §19): ด่านหน่วยก่อนด่านบทบาท — หน่วยนอก unitIds เดินทางเดียวกับไม่พบทุกไบต์ ไม่ว่าบทบาทใด
 */
async function seatOf<T>(actor: unknown, find: (db: Db, tenantId: string, agentAccountId: string) => Promise<T | null>, unitOf?: (f: T) => string, scope?: PortalScope, roles: ReadonlySet<string> = SELL_ROLES): Promise<{ seat: Seat; found: T }> {
  const a = ACTOR.safeParse(actor);
  if (!a.success) return halt("NOT_FOUND");
  for (const x of accountsInScope(await listAgentAccountsOfUser(a.data.agentUserId), scope)) {
    const db = tenantDb({ tenantId: x.tenantId });
    const found = await find(db, x.tenantId, x.agentAccountId);
    if (found === null) continue;
    const acc = await db.agentAccount.findFirst({ where: { id: x.agentAccountId, tenantId: x.tenantId }, select: { tierId: true, unitIds: true } });
    if (unitOf && !(acc && unitGate(await trips(), acc.unitIds, unitOf(found)))) continue;
    if (!roles.has(x.role)) return halt("FORBIDDEN");
    const m = await db.agentAccountMember.findFirst({ where: { tenantId: x.tenantId, agentAccountId: x.agentAccountId, agentUserId: a.data.agentUserId, active: true }, select: { id: true } });
    if (!m || !acc) return halt("NOT_FOUND");
    return { seat: { tenantId: x.tenantId, agentAccountId: x.agentAccountId, agentUserId: a.data.agentUserId, memberId: m.id, tierId: acc.tierId, unitIds: acc.unitIds }, found };
  }
  return halt("NOT_FOUND");
}
/** ctx ผู้กระทำ AGENT ของ trips (ทางเดียวที่ AGENT เข้า trips · parseAgentCtx) */
const agentCtx = (s: Seat, unitId: string, now: Date, channel: string) => ({ tenantId: s.tenantId, unitId, channel, actor: { kind: "AGENT", agentAccountId: s.agentAccountId, agentUserId: s.agentUserId }, now, locale: "th" });
const auditAgent = (tx: Tx, s: Seat, unitId: string, action: string, targetType: string, targetId: string, after: Record<string, string | number | boolean | null>) =>
  tx.auditLog.create({ data: { tenantId: s.tenantId, unitId, actorType: "SYSTEM", actorId: s.memberId, action, targetType, targetId, after: { ...after, actorKind: "AGENT" } } });
type HoldRef = { id: string; unitId: string; status: string };
const holdOfAgent = async (db: Db, tenantId: string, acc: string, holdId: string): Promise<HoldRef | null> =>
  (await db.$queryRaw<HoldRef[]>`SELECT "id", "unitId", "status" FROM "TripHold" WHERE "tenantId" = ${tenantId} AND "id" = ${holdId} AND "agentAccountId" = ${acc}`)[0] ?? null;

// ═══════════════ ที่ว่างของเอเจนซี่ (§1.8) ═══════════════
const AVAIL_INPUT = z.object({ productId: TID, from: z.string().max(10), to: z.string().max(10), channel: CHANNEL }).strict();
export type AgentSlotDTO = { slotId: string; localDate: string; agentLeft: number; allotLeft: number; releaseAt: string | null; requestFirst: boolean; saleBlock: string | null };
/** agentLeft = 0 เมื่อขายไม่ได้ (หยุดขาย · บัญชีไม่ผ่าน · ปิดรับช่องทาง) ไม่งั้น allotLeft + (freeSale ? publicLeft : 0) · ไม่ส่ง publicLeft แยก · requestFirst = ป้าย */
export async function agentAvailability(actor: unknown, input: unknown, opts?: AgentSellOpts): Promise<{ ok: true; items: AgentSlotDTO[] } | AgencyFail> {
  return availabilityImpl(actor, input, opts);
}
async function availabilityImpl(actor: unknown, input: unknown, opts?: AgentSellOpts, scope?: PortalScope): Promise<{ ok: true; items: AgentSlotDTO[] } | AgencyFail> {
  return guarded("agentAvailability", undefined, async () => {
    const i = parseIn(AVAIL_INPUT, input);
    const now = nowOf(opts);
    const { seat: s, found: p } = await seatOf(actor, async (db, tenantId) =>
      (await db.$queryRaw<{ id: string; unitId: string; productType: string }[]>`SELECT "id", "unitId", "productType"::text AS "productType" FROM "TripProduct" WHERE "tenantId" = ${tenantId} AND "id" = ${i.productId} AND "status" = 'ACTIVE' AND "productType" <> 'LIVEABOARD'`)[0] ?? null, // Q1: ไม่เปิดขาย = ไม่มีจริง · TRIPS L1.5a1b ▸ M6: สินค้าเรือ = ไม่มีจริงทางเอเจนซี่ (จน L1.12) ◂
      (x) => x.unitId,
      scope,
      scope ? PORTAL_READ_ROLES : SELL_ROLES, // A2.1a ตาราง §3: พอร์ทัล ACCOUNTING ดูที่ว่างได้ (ทางเดิมคง OWNER ADMIN SALES)
    );
    const t = await trips();
    const db = tenantDb({ tenantId: s.tenantId });
    const polOf = await sellPolicyLoader(db, s.tenantId, { id: s.agentAccountId, tierId: s.tierId }, { unitId: p.unitId, productId: p.id, productType: p.productType }, now);
    const rows = await t.agentSlotsOf(tripsCtx(s.tenantId, p.unitId, now, null), { productId: p.id, from: i.from, to: i.to, agentAccountId: s.agentAccountId, channel: i.channel ?? "AGENT_PORTAL" });
    if (!Array.isArray(rows)) return tripsFailOf(rows.code, rows.details);
    const opt = new Map(
      (await db.$queryRaw<{ id: string; optionId: string | null }[]>`SELECT "id", "optionId" FROM "TripDeparture" WHERE "tenantId" = ${s.tenantId} AND "id" = ANY(${rows.map((r) => r.slotId)}::text[])`).map((d) => [d.id, d.optionId]),
    );
    const items = rows.map((r): AgentSlotDTO => {
      const pol = polOf(r.localDate, opt.get(r.slotId) ?? null);
      const agentLeft = r.saleBlock ? 0 : Math.max(0, r.allotLeft) + (pol.freeSale ? Math.max(0, r.publicLeft) : 0);
      return { slotId: r.slotId, localDate: r.localDate, agentLeft, allotLeft: r.allotLeft, releaseAt: r.releaseAt, requestFirst: pol.requestFirst, saleBlock: r.saleBlock };
    });
    return { ok: true as const, items };
  });
}

// ═══════════════ ถือ/ขอ (§1.5 · §4.1 แถวแรก) ═══════════════
const PLACE_INPUT = z.object({ departureId: TID, qty: z.number().int().min(1).max(50), idempotencyKey: z.string().regex(/^[A-Za-z0-9_-]{8,100}$/), channel: CHANNEL }).strict();
/** status: HELD | REQUESTED · คีย์ซ้ำที่ hold เดิมไม่ ACTIVE แล้ว ⇒ สถานะจริงของ hold (EXPIRED | RELEASED | CONVERTED · A1.4a2 P2) */
export type PlaceAgentHoldResult = { ok: true; holdId: string; status: "HELD" | "REQUESTED" | "EXPIRED" | "RELEASED" | "CONVERTED"; requestId?: string; expiresAt: string; qtyAllot: number; qtyPublic: number };
/** rate limit (นอก tx) → AgentSellPolicy + ค่าตั้งของรอบ (ก่อน tx) → tx: agentHoldInTx (0 → 0′ → … → 2a′) + audit · คีย์ซ้ำ ⇒ holdId เดิม */
export async function placeAgentHold(actor: unknown, input: unknown, opts?: AgentSellOpts): Promise<PlaceAgentHoldResult | AgencyFail> {
  return placeImpl(actor, input, opts);
}
async function placeImpl(actor: unknown, input: unknown, opts?: AgentSellOpts, scope?: PortalScope): Promise<PlaceAgentHoldResult | AgencyFail> {
  return guarded("placeAgentHold", undefined, async () => {
    const i = parseIn(PLACE_INPUT, input);
    const now = nowOf(opts);
    const { seat: s, found: d } = await seatOf(actor, async (db, tenantId) => {
      const f = await departureFacts(db, tenantId, i.departureId);
      return f?.productType === "LIVEABOARD" ? null : f; // TRIPS L1.5a1c r1 ▸ m-4: สินค้าเรือทุกแบบ = ไม่มีจริงทางเอเจนซี่ (จน L1.12) ◂
    }, (x) => x.unitId, scope);
    const t = await trips();
    const verdict = await checkRateLimitDb(`agency:hold:${s.tenantId}:${s.agentAccountId}`, { limit: AGENT_SELL_LIMITS.holdsPerHour, windowMs: RATE_WINDOW_MS }, now.getTime());
    if (!verdict.ok) return agencyFail("RATE_LIMITED", verdict.retryAfterSec !== undefined ? { retryAfterSec: verdict.retryAfterSec } : {});
    const policy = (await sellPolicyLoader(tenantDb({ tenantId: s.tenantId }), s.tenantId, { id: s.agentAccountId, tierId: s.tierId }, d, now))(ymdOf(d.localDate), d.optionId);
    const caps = await capacityPolicies(t, s.tenantId, d.unitId, d.id, now);
    const v = await agencyTx(s.tenantId, async (tx) => {
      const r = unwrapTrips(await t.agentHoldInTx(tx, agentCtx(s, d.unitId, now, i.channel ?? "AGENT_PORTAL"), { departureId: d.id, qty: i.qty, idempotencyKey: i.idempotencyKey, policy }, caps));
      if (!r.duplicated) await auditAgent(tx, s, d.unitId, "agency.hold.place", "TripHold", r.holdId, { departureId: d.id, qty: i.qty, purpose: r.purpose, requestId: r.requestId });
      return r;
    });
    const live = v.holdStatus === undefined || v.holdStatus === "ACTIVE";
    const status: PlaceAgentHoldResult["status"] = !live ? (v.holdStatus as "EXPIRED" | "RELEASED" | "CONVERTED") : v.purpose === "AGENT_REQUEST" ? "REQUESTED" : "HELD";
    return { ok: true as const, holdId: v.holdId, status, ...(v.requestId ? { requestId: v.requestId } : {}), expiresAt: v.expiresAt, qtyAllot: v.qtyAllot, qtyPublic: v.qtyPublic };
  });
}

// ═══════════════ ปล่อย · ถอน ═══════════════
/** ปล่อย hold ของบัญชีตัวเอง (ของคนอื่น/ไม่มี ⇒ NOT_FOUND) · คำขอที่ยัง PENDING ⇒ CANCELLED ในธุรกรรมเดียว (trips) */
export async function releaseAgentHold(actor: unknown, input: unknown, opts?: AgentSellOpts): Promise<{ ok: true; holdId: string; requestId?: string; replayed: boolean } | AgencyFail> {
  return releaseImpl(actor, input, opts);
}
async function releaseImpl(actor: unknown, input: unknown, opts?: AgentSellOpts, scope?: PortalScope): Promise<{ ok: true; holdId: string; requestId?: string; replayed: boolean } | AgencyFail> {
  return guarded("releaseAgentHold", undefined, async () => {
    const i = parseIn(z.object({ holdId: TID, channel: CHANNEL }).strict(), input);
    const now = nowOf(opts);
    const { seat: s, found: h } = await seatOf(actor, (db, tenantId, acc) => holdOfAgent(db, tenantId, acc, i.holdId), undefined, scope);
    const t = await trips();
    const v = await agencyTx(s.tenantId, async (tx) => {
      const r = unwrapTrips(await t.agentReleaseInTx(tx, agentCtx(s, h.unitId, now, i.channel ?? "AGENT_PORTAL"), { holdId: h.id }));
      if (!r.duplicated) await auditAgent(tx, s, h.unitId, "agency.hold.release", "TripHold", h.id, { withRequest: r.requestId !== undefined, requestId: r.requestId ?? null });
      return r;
    });
    return { ok: true as const, holdId: v.holdId, ...(v.requestId ? { requestId: v.requestId } : {}), replayed: v.duplicated };
  });
}
type ReqRef = { id: string; status: string; holdId: string; unitId: string };
/** ถอนคำขอของตัวเอง (PENDING ⇒ ปล่อย hold + CANCELLED · ซ้ำ ⇒ replayed) · อนุมัติแล้ว/จบแล้ว ⇒ BAD_STATE REQUEST_NOT_PENDING (ไม่ปล่อย hold ที่อนุมัติแล้ว) */
export async function cancelAgentRequest(actor: unknown, input: unknown, opts?: AgentSellOpts): Promise<{ ok: true; requestId: string; replayed: boolean } | AgencyFail> {
  return cancelImpl(actor, input, opts);
}
async function cancelImpl(actor: unknown, input: unknown, opts?: AgentSellOpts, scope?: PortalScope): Promise<{ ok: true; requestId: string; replayed: boolean } | AgencyFail> {
  return guarded("cancelAgentRequest", undefined, async () => {
    const i = parseIn(z.object({ requestId: TID, channel: CHANNEL }).strict(), input);
    const now = nowOf(opts);
    const { seat: s, found: r } = await seatOf(actor, async (db, tenantId, acc) =>
      (await db.$queryRaw<ReqRef[]>`
        SELECT r."id", r."status", r."holdId", h."unitId" FROM "AgentRequest" r JOIN "TripHold" h ON h."id" = r."holdId" AND h."tenantId" = r."tenantId"
        WHERE r."tenantId" = ${tenantId} AND r."id" = ${i.requestId} AND r."agentAccountId" = ${acc} AND r."kind" = 'BOOKING'`)[0] ?? null,
      undefined,
      scope,
    );
    if (r.status === "CANCELLED") return { ok: true as const, requestId: r.id, replayed: true };
    if (r.status !== "PENDING") return halt("BAD_STATE", "REQUEST_NOT_PENDING");
    const t = await trips();
    await agencyTx(s.tenantId, async (tx) => {
      unwrapTrips(await t.agentReleaseInTx(tx, agentCtx(s, r.unitId, now, i.channel ?? "AGENT_PORTAL"), { holdId: r.holdId }));
      const cur = await tx.agentRequest.findFirst({ where: { id: r.id, tenantId: s.tenantId }, select: { status: true } });
      if (cur?.status !== "CANCELLED") throw new SellAbort(agencyFail("BAD_STATE", { reason: "REQUEST_NOT_PENDING" })); // อนุมัติแทรกก่อน ⇒ rollback การปล่อย
      await auditAgent(tx, s, r.unitId, "agency.request.cancel", "AgentRequest", r.id, { status: "CANCELLED", holdId: r.holdId });
    });
    return { ok: true as const, requestId: r.id, replayed: false };
  });
}

// ═══════════════ hold ของฉัน ═══════════════
export type AgentHoldDTO = { holdId: string; departureId: string; purpose: string; qtyPublic: number; qtyAllot: number; expiresAt: string; requestId: string | null; requestStatus: string | null };
/** hold ACTIVE ของบัญชีที่ผู้ใช้ขายได้ (ทุกร้าน) · ไม่มีของเอเจนซี่อื่น/ลูกค้า · ไม่มีข้อมูลบุคคล */
export async function listMyHolds(actor: unknown, opts?: AgentSellOpts): Promise<{ ok: true; items: AgentHoldDTO[] } | AgencyFail> {
  return listHoldsImpl(actor, opts);
}
async function listHoldsImpl(actor: unknown, opts?: AgentSellOpts, scope?: PortalScope): Promise<{ ok: true; items: AgentHoldDTO[] } | AgencyFail> {
  void opts;
  return guarded("listMyHolds", undefined, async () => {
    const a = ACTOR.safeParse(actor);
    if (!a.success) return halt("NOT_FOUND");
    const accs = accountsInScope(await listAgentAccountsOfUser(a.data.agentUserId), scope);
    const mine = accs.filter((x) => SELL_ROLES.has(x.role));
    if (accs.length && !mine.length) return halt("FORBIDDEN");
    const items: AgentHoldDTO[] = [];
    for (const x of mine) {
      const rows = await tenantDb({ tenantId: x.tenantId }).$queryRaw<(Omit<AgentHoldDTO, "expiresAt"> & { expiresAt: Date })[]>`
        SELECT h."id" AS "holdId", h."departureId", h."purpose", h."qtyPublic", h."qtyAllot", h."expiresAt", r."id" AS "requestId", r."status" AS "requestStatus"
        FROM "TripHold" h LEFT JOIN "AgentRequest" r ON r."holdId" = h."id" AND r."tenantId" = h."tenantId"
        WHERE h."tenantId" = ${x.tenantId} AND h."agentAccountId" = ${x.agentAccountId} AND h."status" = 'ACTIVE' ORDER BY h."expiresAt", h."id" LIMIT 500`;
      items.push(...rows.map((r) => ({ ...r, expiresAt: r.expiresAt.toISOString() })));
    }
    return { ok: true as const, items };
  });
}

// ═══════════════ TRIPS A2.1a ▸ ชุด …InScope ของพอร์ทัล (ใบ A2.1 §3 · มติ D2) ═══════════════
// 🔴 scope บังคับในชนิด · แกนวนเฉพาะแถวของ listAgentAccountsOfUser ที่ตรงขอบเขต (ตัดกัน · ไม่ใช้ค่าขอบเขตแทนรายการ) ⇒ id ของร้าน/บัญชีอื่น = NOT_FOUND ข้อความเดียว
// 🔴 ช่องทาง = AGENT_PORTAL เสมอ (ไม่รับ channel จากอินพุต) · ทางเดิมข้างบนไม่เปลี่ยน (ไม่ส่ง scope)
const hasChannel = (input: unknown): boolean => typeof input === "object" && input !== null && Object.prototype.hasOwnProperty.call(input, "channel");
const badInput = (): AgencyFail => agencyFail("VALIDATION", { reason: "BAD_INPUT" });
export async function agentAvailabilityInScope(scope: PortalScope, input: unknown, opts?: AgentSellOpts): Promise<{ ok: true; items: AgentSlotDTO[] } | AgencyFail> {
  return hasChannel(input) ? badInput() : availabilityImpl({ agentUserId: scope.agentUserId }, input, opts, scope);
}
export async function placeAgentHoldInScope(scope: PortalScope, input: unknown, opts?: AgentSellOpts): Promise<PlaceAgentHoldResult | AgencyFail> {
  return hasChannel(input) ? badInput() : placeImpl({ agentUserId: scope.agentUserId }, input, opts, scope);
}
export async function releaseAgentHoldInScope(scope: PortalScope, input: unknown, opts?: AgentSellOpts): Promise<{ ok: true; holdId: string; requestId?: string; replayed: boolean } | AgencyFail> {
  return hasChannel(input) ? badInput() : releaseImpl({ agentUserId: scope.agentUserId }, input, opts, scope);
}
export async function cancelAgentRequestInScope(scope: PortalScope, input: unknown, opts?: AgentSellOpts): Promise<{ ok: true; requestId: string; replayed: boolean } | AgencyFail> {
  return hasChannel(input) ? badInput() : cancelImpl({ agentUserId: scope.agentUserId }, input, opts, scope);
}
export async function listMyHoldsInScope(scope: PortalScope, opts?: AgentSellOpts): Promise<{ ok: true; items: AgentHoldDTO[] } | AgencyFail> {
  return listHoldsImpl({ agentUserId: scope.agentUserId }, opts, scope);
}
