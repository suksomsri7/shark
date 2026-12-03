// ─────────────────────────────────────────────────────────────
// agency/requests.ts — คิวคำขอ "ต้องขอก่อน" ของร้าน + ตัวช่วยร่วมของทางขายเอเจนซี่ (RUN TRIPS A1.4a2 · ใบสั่ง ledger/trips-briefs/A1.4.md §1.4 §1.5 §5.6 · มติ §15)
//   listAgentRequests · decideAgentRequest · extendAgentHold (ร้าน · facade agency) · ตัวโหลด AgentSellPolicy (แม่แบบ + ค่าตั้ง · Q-11) · ตัวแปลงผลพลาดของ trips (H5)
//
// 🔴 ตาราง tenant ผ่าน tenantDb เท่านั้น (ไม่ import prisma ดิบ · F5 คง 54) · ไม่แตะตาราง global ของตัวตนเอเจนซี่ (ชื่อแสดงผ่าน entry.identityPublicByIds · F17.1)
// 🔴 ตัวนับ/สถานะคำขอเป็นของ trips/quota.ts (Q-9 · §5.1) — ไฟล์นี้อ่าน AgentRequest/TripHold อย่างเดียว แล้วเรียก *InTx ของ facade trips ในธุรกรรมของตัวเอง
// 🔴 ลำดับล็อก (§4.1): ไม่ล็อกอะไรเองก่อนเรียก trips (0′ บัญชี → 1a เป็นของ trips) · ค่าตั้ง/นโยบายอ่านก่อนเปิด tx
// 🔴 บริการไม่ throw · zod strict · ร้านอื่น/ไม่พบ/มองไม่เห็น = NOT_FOUND ข้อความเดียว · รหัสใช้ AGENCY_ERROR_CODES เท่านั้น เหตุอยู่ที่ reason (H5 · มติ §15 คง reason ของ trips)
// ─────────────────────────────────────────────────────────────
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { tenantDb } from "@/lib/core/db";
import { logOps } from "@/lib/core/ops";
import { evaluate, type MembershipCtx } from "@/lib/core/rbac";
import { resolveSettings } from "@/lib/core/settings";
import { AGENCY_ERROR_CODES, AGENCY_ID_RE, agencyFail, isPgRetryable, pgErrorCode, type AgencyErrorCode, type AgencyFail } from "./accounts-core";
import { SELL_POLICY_KEY_LIST, blockCovers, sellPolicyOf, type AgentSellPolicy } from "./allotment-core";
import { identityPublicByIds } from "./entry";

// ═══════════════ ตัวช่วยร่วม (agent-sell.ts ใช้ด้วย · ไม่อยู่บน facade) ═══════════════
type Tx = Prisma.TransactionClient;
export type Db = ReturnType<typeof tenantDb>;
export type TripsMod = typeof import("@/lib/modules/trips");
export const trips = (): Promise<TripsMod> => import("@/lib/modules/trips");
export type RequestsCtx = { tenantId: string; actorUserId: string };
/** จุดต่อของข้อสอบเท่านั้น (นาฬิกา) */
export type RequestsOpts = { now?: Date };
const TX_OPTS = { maxWait: 10_000, timeout: 30_000 } as const;
const TID = z.string().trim().min(1).max(128);
const REQUEST_STATUSES = ["PENDING", "APPROVED", "REJECTED", "EXPIRED", "CANCELLED"] as const;

export class SellAbort extends Error {
  constructor(readonly fail: AgencyFail) {
    super(fail.code);
  }
}
export function halt(code: AgencyErrorCode, reason?: string): never {
  throw new SellAbort(agencyFail(code, reason ? { reason } : {}));
}
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
export function parseIn<T>(schema: z.ZodType<T>, raw: unknown): T {
  const p = schema.safeParse(raw);
  if (!p.success) halt("VALIDATION", "BAD_INPUT");
  return p.data;
}
export const nowOf = (opts?: { now?: Date }): Date => (opts?.now instanceof Date && Number.isFinite(opts.now.getTime()) ? opts.now : new Date());
export const ymdOf = (d: Date): string => d.toISOString().slice(0, 10);
/** ผลพลาดของ trips → AgencyFail (H5): รหัสในรายการของ agency ⇒ code ตรง · อื่น ⇒ BAD_STATE reason = details.reason ?? รหัส (คง AGENT_STOP_SELL · AGENT_SEATS_CAP · มติ §15) */
export function tripsFailOf(code: string, details?: unknown): AgencyFail {
  const reason = isRec(details) && typeof details.reason === "string" ? details.reason : undefined;
  if (code === "NOT_FOUND" || code === "HOLD_NOT_FOUND") return agencyFail("NOT_FOUND");
  if (code === "STATE_CONFLICT" && reason === "STALE") return agencyFail("STALE", { reason });
  if ((AGENCY_ERROR_CODES as readonly string[]).includes(code)) return agencyFail(code as AgencyErrorCode, reason ? { reason } : {});
  return agencyFail("BAD_STATE", { reason: reason ?? code });
}
export function unwrapTrips<T>(r: { ok: true; value: T } | { ok: false; code: string; details?: Record<string, unknown> }): T {
  if (!r.ok) throw new SellAbort(tripsFailOf(r.code, r.details));
  return r.value;
}
/** ห่อบริการ: ไม่ throw · CapacityAbort ⇒ แปลงรหัส (incident ⇒ ops ERROR หนึ่งครั้ง · J1) · deadlock/lock ⇒ BUSY · อื่น ⇒ ops + BUSY */
export async function guarded<T>(where: string, tenantId: string | undefined, fn: () => Promise<T | AgencyFail>): Promise<T | AgencyFail> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof SellAbort) return e.fail;
    if (e instanceof Error && e.name === "CapacityAbort") {
      const x = e as Error & { code?: unknown; details?: unknown; incident?: unknown };
      if (typeof x.incident === "string" && x.incident)
        await logOps("ERROR", "agency.request", `ตัวนับผิดปกติใน ${where} (${x.incident})`, { tenantId, detail: JSON.stringify({ where, code: String(x.code) }) }).catch(() => undefined);
      return tripsFailOf(String(x.code), x.details);
    }
    const code = pgErrorCode(e);
    if (isPgRetryable(code) || code === "55P03" || code === "TX_TIMEOUT") return agencyFail("BUSY", { reason: "LOCK" });
    await logOps("ERROR", "agency.request", `ข้อผิดพลาดที่ไม่คาดคิดใน ${where}`, { tenantId, detail: JSON.stringify({ where, name: e instanceof Error ? e.name : typeof e }) }).catch(() => undefined);
    return agencyFail("BUSY", { reason: "UNEXPECTED" });
  }
}
export async function agencyTx<T>(tenantId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await tenantDb({ tenantId }).$transaction((t) => fn(t as unknown as Tx), TX_OPTS);
    } catch (e) {
      if (!(e instanceof SellAbort) && !(e instanceof Error && e.name === "CapacityAbort") && isPgRetryable(pgErrorCode(e)) && attempt < 3) continue;
      throw e;
    }
  }
}
/** ctx ชั้นความจุของ trips (STAFF/SYSTEM) ต่อหน่วย */
export const tripsCtx = (tenantId: string, unitId: string, now: Date, userId: string | null) =>
  ({ tenantId, unitId, channel: "COUNTER", actor: userId ? { kind: "STAFF", userId } : { kind: "SYSTEM", job: "agency.sell" }, now, locale: "th" }) as const;
/** ค่าตั้งของรอบ (loadCapacityPolicies · ก่อนเปิด tx) */
export async function capacityPolicies(t: TripsMod, tenantId: string, unitId: string, departureId: string, now: Date) {
  return unwrapTrips(await t.loadCapacityPolicies(tripsCtx(tenantId, unitId, now, null), { departureIds: [departureId] }));
}
export type SlotFacts = { id: string; unitId: string; productId: string; optionId: string | null; localDate: Date; productType: string };
/** รอบ + ชนิดสินค้า (อ่านอย่างเดียว · ผูก tenantId) */
export async function departureFacts(db: Db, tenantId: string, departureId: string): Promise<SlotFacts | null> {
  const rows = await db.$queryRaw<SlotFacts[]>`
    SELECT d."id", d."unitId", d."productId", d."optionId", d."localDate", p."productType"::text AS "productType"
    FROM "TripDeparture" d JOIN "TripProduct" p ON p."id" = d."productId" AND p."tenantId" = d."tenantId" WHERE d."tenantId" = ${tenantId} AND d."id" = ${departureId}`;
  return rows[0] ?? null;
}
/**
 * AgentSellPolicy ของ (เอเจนซี่ × สินค้า) — ค่าตั้ง A16–A20 · X24 ณ {หน่วย, สินค้า, ระดับ, เอเจนซี่} + แม่แบบที่เปิดและครอบวันของรอบ (ตัวเลือกตรงหรือ null) ชนะค่าตั้ง (Q-11) ·
 * คืนฟังก์ชันต่อ (วัน, ตัวเลือก) · ค่าตั้งผิดรูป ⇒ VALIDATION SETTINGS_INVALID
 */
export async function sellPolicyLoader(db: Db, tenantId: string, acc: { id: string; tierId: string | null }, p: { unitId: string; productId: string; productType: string }, now: Date) {
  const r = await resolveSettings({ tenantId }, SELL_POLICY_KEY_LIST, { unitId: p.unitId, productId: p.productId, agentId: acc.id, ...(acc.tierId ? { agentTierId: acc.tierId } : {}) }, now);
  const values = Object.fromEntries(SELL_POLICY_KEY_LIST.map((k) => [k, r[k]?.value]));
  const blocks = await db.agentAllotmentBlock.findMany({
    where: { tenantId, agentAccountId: acc.id, productKind: "TRIP", productId: p.productId, active: true },
    select: { optionId: true, requestFirst: true, freeSale: true, holdHours: true, releaseDaysBefore: true, validFrom: true, validTo: true },
  });
  return (ymd: string, optionId: string | null): AgentSellPolicy => {
    const b = blocks.find((x) => (x.optionId === null || x.optionId === optionId) && blockCovers({ validFrom: x.validFrom && ymdOf(x.validFrom), validTo: x.validTo && ymdOf(x.validTo) }, ymd)) ?? null;
    const pol = sellPolicyOf(acc, p.productType, b, values);
    return pol ? pol.policy : halt("VALIDATION", "SETTINGS_INVALID");
  };
}

// ═══════════════ ด่านสิทธิ์ของร้าน (§5.7) ═══════════════
type ShopGate = { tenantId: string; userId: string; member: MembershipCtx; unrestricted: boolean; db: Db };
const CTX = z.object({ tenantId: z.string().regex(AGENCY_ID_RE), actorUserId: z.string().regex(AGENCY_ID_RE) }).strict();
/** decide = agency.request.decide · view = decide หรือ agency.quota.view (§5.6) */
async function shopGate(ctx: unknown, need: "decide" | "view"): Promise<ShopGate> {
  const c = CTX.safeParse(ctx);
  if (!c.success) return halt("FORBIDDEN");
  const db = tenantDb({ tenantId: c.data.tenantId });
  const mem = await db.membership.findFirst({ where: { tenantId: c.data.tenantId, userId: c.data.actorUserId, acceptedAt: { not: null } }, select: { role: true, unitAccess: true, permissions: true } });
  if (!mem) return halt("FORBIDDEN");
  const member: MembershipCtx = {
    role: mem.role,
    unitAccess: Array.isArray(mem.unitAccess) ? mem.unitAccess.filter((x): x is string => typeof x === "string") : [],
    permissions: isRec(mem.permissions) ? mem.permissions : {},
  };
  const decide = evaluate(member, { module: "agency", action: "agency.request.decide" });
  if (!decide && !(need === "view" && evaluate(member, { module: "agency", action: "agency.quota.view" }))) halt("FORBIDDEN");
  return { tenantId: c.data.tenantId, userId: c.data.actorUserId, member, unrestricted: member.role === "OWNER" || member.unitAccess.includes("*"), db };
}
const unitVisible = (g: ShopGate, unitId: string) => g.unrestricted || g.member.unitAccess.includes(unitId);
const tenantOf = (ctx: unknown) => (isRec(ctx) && typeof ctx.tenantId === "string" ? ctx.tenantId : undefined);
type HoldFacts = SlotFacts & { holdId: string; departureId: string; agentAccountId: string | null };
async function holdFacts(db: Db, tenantId: string, holdId: string): Promise<HoldFacts | null> {
  const rows = await db.$queryRaw<HoldFacts[]>`
    SELECT h."id" AS "holdId", h."departureId", h."agentAccountId", d."id", d."unitId", d."productId", d."optionId", d."localDate", p."productType"::text AS "productType"
    FROM "TripHold" h JOIN "TripDeparture" d ON d."id" = h."departureId" AND d."tenantId" = h."tenantId" JOIN "TripProduct" p ON p."id" = d."productId" AND p."tenantId" = d."tenantId"
    WHERE h."tenantId" = ${tenantId} AND h."id" = ${holdId}`;
  return rows[0] ?? null;
}
async function holdMinutesOf(g: ShopGate, agentAccountId: string, h: HoldFacts, now: Date): Promise<number> {
  const acc = await g.db.agentAccount.findFirst({ where: { id: agentAccountId, tenantId: g.tenantId }, select: { id: true, tierId: true } });
  if (!acc) return halt("NOT_FOUND");
  return (await sellPolicyLoader(g.db, g.tenantId, acc, h, now))(ymdOf(h.localDate), h.optionId).holdMinutes;
}

// ═══════════════ คิวคำขอ (§5.6) ═══════════════
const LIST_INPUT = z.object({ status: z.enum(REQUEST_STATUSES).optional(), agentAccountId: TID.optional(), productId: TID.optional() }).strict();
export type ShopAgentRequestDTO = {
  id: string;
  agent: { code: string; displayName: string };
  product: { id: string | null; title: unknown };
  localDate: string;
  qty: number;
  status: string;
  holdExpiresAt: string;
  createdAt: string;
};
type ListRow = { id: string; agentAccountId: string; productId: string | null; qty: number; status: string; createdAt: Date; localDate: string; holdExpiresAt: Date; unitId: string; title: unknown };
/** คำขอของร้าน (agency.request.decide หรือ agency.quota.view) · กรองสถานะ/เอเจนซี่/สินค้า · เฉพาะหน่วยที่มองเห็น · ล่าสุดก่อน (≤ 500) */
export async function listAgentRequests(ctx: RequestsCtx, input: unknown = {}, opts?: RequestsOpts): Promise<{ ok: true; items: ShopAgentRequestDTO[] } | AgencyFail> {
  void opts;
  return guarded("listAgentRequests", tenantOf(ctx), async () => {
    const g = await shopGate(ctx, "view");
    const i = parseIn(LIST_INPUT, input ?? {});
    const seen = await g.db.$queryRaw<ListRow[]>`
      SELECT r."id", r."agentAccountId", r."productId", r."qty", r."status", r."createdAt", to_char(d."localDate", 'YYYY-MM-DD') AS "localDate", h."expiresAt" AS "holdExpiresAt", h."unitId", p."title"
      FROM "AgentRequest" r JOIN "TripHold" h ON h."id" = r."holdId" AND h."tenantId" = r."tenantId"
        JOIN "TripDeparture" d ON d."id" = h."departureId" AND d."tenantId" = h."tenantId" LEFT JOIN "TripProduct" p ON p."id" = d."productId" AND p."tenantId" = d."tenantId"
      WHERE r."tenantId" = ${g.tenantId} AND r."kind" = 'BOOKING' AND (${i.status ?? null}::text IS NULL OR r."status" = ${i.status ?? null})
        AND (${i.agentAccountId ?? null}::text IS NULL OR r."agentAccountId" = ${i.agentAccountId ?? null}) AND (${i.productId ?? null}::text IS NULL OR r."productId" = ${i.productId ?? null})
        AND (${g.unrestricted}::boolean OR h."unitId" = ANY(${g.member.unitAccess}::text[])) -- A1.4a2 P7: กรองหน่วยก่อน LIMIT (unitVisible)
      ORDER BY r."createdAt" DESC, r."id" DESC LIMIT 500`;
    const accs = await g.db.agentAccount.findMany({ where: { tenantId: g.tenantId, id: { in: [...new Set(seen.map((r) => r.agentAccountId))] } }, select: { id: true, code: true, legalName: true, identityId: true } });
    const names = await identityPublicByIds(accs.map((a) => a.identityId ?? ""));
    const accOf = new Map(accs.map((a) => [a.id, { code: a.code, displayName: (a.identityId ? names.get(a.identityId)?.displayName : undefined) ?? a.legalName ?? a.code }]));
    const items = seen.map((r): ShopAgentRequestDTO => ({
      id: r.id,
      agent: accOf.get(r.agentAccountId) ?? { code: "", displayName: "" },
      product: { id: r.productId, title: r.title ?? null },
      localDate: r.localDate,
      qty: r.qty,
      status: r.status,
      holdExpiresAt: r.holdExpiresAt.toISOString(),
      createdAt: r.createdAt.toISOString(),
    }));
    return { ok: true as const, items };
  });
}

const DECIDE_INPUT = z.object({ requestId: TID, decision: z.enum(["APPROVE", "REJECT"]), note: z.string().trim().max(200).optional() }).strict();
/**
 * อนุมัติ/ปฏิเสธคำขอ (agency.request.decide) — trips ตัดสินในธุรกรรมแล้วคืน fail หลัง commit (มติ §15) ⇒ BAD_STATE reason = fail
 * (HOLD_GONE: คำขอ EXPIRED/CANCELLED ถูก commit แล้ว · AGENT_SUSPENDED/DEPARTURE_CLOSED: คง PENDING) · อนุมัติ ⇒ hold ถือต่อ holdMinutes ของ AgentSellPolicy
 */
export async function decideAgentRequest(ctx: RequestsCtx, input: unknown, opts?: RequestsOpts): Promise<{ ok: true; requestId: string; status: string; replayed: boolean } | AgencyFail> {
  return guarded("decideAgentRequest", tenantOf(ctx), async () => {
    const g = await shopGate(ctx, "decide");
    const i = parseIn(DECIDE_INPUT, input);
    const now = nowOf(opts);
    const r = await g.db.agentRequest.findFirst({ where: { id: i.requestId, tenantId: g.tenantId, kind: "BOOKING" }, select: { id: true, holdId: true, agentAccountId: true } });
    const h = r?.holdId ? await holdFacts(g.db, g.tenantId, r.holdId) : null;
    if (!r || !h || !unitVisible(g, h.unitId)) return halt("NOT_FOUND");
    const holdMinutes = i.decision === "APPROVE" ? await holdMinutesOf(g, r.agentAccountId, h, now) : 1;
    const t = await trips();
    const caps = await capacityPolicies(t, g.tenantId, h.unitId, h.departureId, now);
    const input2 = { requestId: r.id, decision: i.decision, holdMinutes, ...(i.note ? { note: i.note } : {}) };
    const v = await agencyTx(g.tenantId, (tx) => t.decideAgentRequestInTx(tx, tripsCtx(g.tenantId, h.unitId, now, g.userId), input2, caps));
    if (v.fail) return agencyFail("BAD_STATE", { reason: v.fail });
    return { ok: true as const, requestId: r.id, status: v.settled, replayed: v.replayed };
  });
}

/** ร้านต่ออายุ hold ของเอเจนซี่ (agency.request.decide · OQ104): ระยะ = holdMinutes ของ AgentSellPolicy (แม่แบบชนะค่าตั้ง) */
export async function extendAgentHold(ctx: RequestsCtx, input: unknown, opts?: RequestsOpts): Promise<{ ok: true; holdId: string; expiresAt: string } | AgencyFail> {
  return guarded("extendAgentHold", tenantOf(ctx), async () => {
    const g = await shopGate(ctx, "decide");
    const i = parseIn(z.object({ holdId: TID }).strict(), input);
    const now = nowOf(opts);
    const h = await holdFacts(g.db, g.tenantId, i.holdId);
    if (!h || !h.agentAccountId || !unitVisible(g, h.unitId)) return halt("NOT_FOUND");
    const holdMinutes = await holdMinutesOf(g, h.agentAccountId, h, now);
    const t = await trips();
    const v = await agencyTx(g.tenantId, async (tx) => unwrapTrips(await t.extendAgentHoldInTx(tx, tripsCtx(g.tenantId, h.unitId, now, g.userId), { holdId: h.holdId, holdMinutes })));
    return { ok: true as const, holdId: v.holdId, expiresAt: v.expiresAt };
  });
}
