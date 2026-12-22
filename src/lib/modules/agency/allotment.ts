// ─────────────────────────────────────────────────────────────
// agency/allotment.ts — บริการร้านของโควตาเอเจนซี่ (RUN TRIPS A1.4a1 · ใบสั่ง ledger/trips-briefs/A1.4.md §1.1 §1.3 §1.6 §5.4 · มติ §9–§11)
//   แม่แบบโควตา · ตั้ง/คืนโควตารายรอบ · สร้างจากแม่แบบ (บันทึก = ≤ 31 วัน · งาน = ถึงขอบ T8) · หยุดขาย · สรุปโควตา · ตัวโหลดนโยบาย
//
// 🔴 ตาราง tenant ผ่าน tenantDb เท่านั้น (F5 +0) · ไม่แตะตาราง global ของตัวตนเอเจนซี่ (ชื่อแสดงผ่าน entry.identityPublicByIds · F17.1)
// 🔴 คำสั่งเขียน AgentAllotment/AgentRequest (ตัวนับโควตา) = trips/quota.ts เท่านั้น (Q-9 · §5.1) — ไฟล์นี้เรียก *InTx ของ facade trips ในธุรกรรมของตัวเอง
//    แล้วลง audit ใน tx เดียวกัน · trips ผ่าน facade แบบ lazy `import("@/lib/modules/trips")` (มติ R2) · trips ไม่ import agency
// 🔴 ลำดับล็อก (§4.1): ไม่ล็อก AgentAccount ในไฟล์นี้ · แม่แบบ = advisory (ร้าน, บัญชี:สินค้า) → trips 1a/1b · หยุดขาย = trips 1a / สินค้า FOR UPDATE ก่อนเขียน
// 🔴 บริการไม่ throw · zod strict · ร้านอื่น/ไม่พบ/มองไม่เห็น = NOT_FOUND ข้อความเดียว · รหัสใช้ AGENCY_ERROR_CODES เท่านั้น เหตุอยู่ที่ reason (H5)
// ─────────────────────────────────────────────────────────────
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { tenantDb } from "@/lib/core/db";
import { logOps } from "@/lib/core/ops";
import { evaluate, type MembershipCtx } from "@/lib/core/rbac";
import { resolveSettings, resolveSettingsMany } from "@/lib/core/settings";
import { AGENCY_ID_RE, agencyFail, isPgRetryable, pgErrorCode, type AgencyErrorCode, type AgencyFail } from "./accounts-core";
import { isAgentRateInstant, isAgentRateYmd } from "./rates-core";
import {
  QUOTA_LIMITS,
  SELL_POLICY_KEYS,
  SELL_POLICY_KEY_LIST,
  agencyFailOfTrips,
  blockCovers,
  blockRangeOk,
  blockWindow,
  overlappingBlock,
  sameStopSellScope,
  sellPolicyOf,
  stopSellError,
  type SourcedPolicy,
} from "./allotment-core";
import { identityPublicByIds } from "./entry";
import type { DepartureAllotmentRow } from "@/lib/modules/trips";

// ═══════════════ ชนิด ═══════════════
type Tx = Prisma.TransactionClient;
type Db = ReturnType<typeof tenantDb>;
type TripsMod = typeof import("@/lib/modules/trips");
export type QuotaCtx = { tenantId: string; actorUserId: string };
/** จุดต่อของข้อสอบเท่านั้น (นาฬิกา) — ตัวห่อของจอ (b) ไม่รับ now จากผู้ใช้ */
export type QuotaOpts = { now?: Date };
type Actor = { kind: "STAFF"; userId: string } | { kind: "SYSTEM"; job: string };
export type QuotaApplied = { created: number; partial: { departureId: string; granted: number; wanted: number }[]; deferredAfter: string | null };
export type ShopAllotmentBlockDTO = {
  id: string;
  agentAccountId: string;
  productId: string;
  optionId: string | null;
  qtyPerSlot: number;
  releaseDaysBefore: number | null;
  requestFirst: boolean | null;
  freeSale: boolean | null;
  holdHours: number | null;
  validFrom: string | null;
  validTo: string | null;
  active: boolean;
  updatedAt: string;
  /** ค่าที่มีผลจริง + ป้ายที่มา (BLOCK | SETTING · Q-11) · ค่าตั้งผิดรูป ⇒ null */
  resolved: SourcedPolicy | null;
};
export type ShopStopSellDTO = { id: string; agentAccountId: string | null; productId: string | null; slotId: string | null; channel: string | null; from: string; to: string | null; reason: string; liftedAt: string | null; createdAt: string };

// ═══════════════ ตัวช่วยทั่วไป (แบบ rates.ts) ═══════════════
const TX_OPTS = { maxWait: 10_000, timeout: 30_000 } as const;
const RUN_TX_TRIES = 3;
const T8_KEY = "trips.sell.departureHorizonDays";
const ID = z.string().regex(AGENCY_ID_RE);
const TID = z.string().trim().min(1).max(128);
const YMD = z.string().refine((s) => isAgentRateYmd(s));
const INSTANT = z.string().max(40).refine((s) => isAgentRateInstant(s));
const CTX = z.object({ tenantId: ID, actorUserId: ID }).strict();
const AUDIT_TARGET = { block: "AgentAllotmentBlock", allot: "AgentAllotment", stop: "AgentStopSell" } as const;

class Abort extends Error {
  constructor(readonly fail: AgencyFail) {
    super(fail.code);
  }
}
function stop(code: AgencyErrorCode, reason?: string): never {
  throw new Abort(agencyFail(code, reason ? { reason } : {}));
}
/** TRIPS S1.1c ▸ m3 (มติผู้คุม: กันจน S1.2): เพิ่มโควตา/เปิดแม่แบบของสินค้าผู้ให้บริการไม่ได้ — รหัสเดิม BAD_STATE + เหตุ + ข้อความ ◂ */
const SUPPLIER_QUOTA_MSG = "สินค้าของผู้ให้บริการยังขายไม่ได้ จึงยังให้โควตาเอเจนซี่ไม่ได้จนกว่าระบบส่งคำขอจองจะพร้อม";
const stopSupplier = (): never => {
  throw new Abort({ ...agencyFail("BAD_STATE", { reason: "SUPPLIER_NOT_WIRED" }), message: SUPPLIER_QUOTA_MSG });
};
/** แถวสินค้า FOR SHARE (ก่อนล็อกรอบ 1a — ลำดับเดียวกับทางขาย) ⇒ ชนกับ FOR UPDATE ของ trips setProductSupplier · true = ของผู้ให้บริการ */
async function supplierProductInTx(tx: Tx, tenantId: string, productId: string): Promise<boolean> {
  const p = await tx.$queryRaw<{ sourceKind: string }[]>`SELECT "sourceKind" FROM "TripProduct" WHERE "tenantId" = ${tenantId} AND "id" = ${productId} FOR SHARE`;
  return p[0]?.sourceKind === "SUPPLIER";
}
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isPlain = (v: unknown): v is Record<string, unknown> => isRec(v) && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);
function parseIn<T>(schema: z.ZodType<T>, raw: unknown): T {
  if (!isPlain(raw)) stop("VALIDATION", "BAD_INPUT");
  const p = schema.safeParse(raw);
  if (!p.success) stop("VALIDATION", "BAD_INPUT");
  return p.data;
}
const ymdOf = (d: Date | null): string | null => (d instanceof Date ? d.toISOString().slice(0, 10) : null);
const dayOf = (ymd: string | null): Date | null => (ymd === null ? null : new Date(`${ymd}T00:00:00.000Z`));
const nowOf = (opts?: QuotaOpts): Date => (opts?.now instanceof Date && Number.isFinite(opts.now.getTime()) ? opts.now : new Date());
const tenantOf = (ctx: unknown): string | undefined => (isRec(ctx) && typeof ctx.tenantId === "string" && AGENCY_ID_RE.test(ctx.tenantId) ? ctx.tenantId : undefined);
const trips = (): Promise<TripsMod> => import("@/lib/modules/trips");
/** ctx ชั้นความจุของ trips (STAFF/SYSTEM) ต่อหน่วยของรอบ/สินค้า */
const tctx = (tenantId: string, unitId: string, now: Date, actor: Actor) => ({ tenantId, unitId, channel: "COUNTER", actor, now, locale: "th" });
/** ผลปฏิเสธของ trips (CapacityAbort ที่โยน · หรือ SellResult ผิด) → AgencyFail (H5) */
function tripsFail(code: string, details?: unknown): AgencyFail {
  const m = agencyFailOfTrips(code, isRec(details) ? details.reason : undefined);
  return agencyFail(m.code, m.reason ? { reason: m.reason } : {});
}
function unwrap<T>(r: { ok: true; value: T } | { ok: false; code: string; details?: Record<string, unknown> }): T {
  if (!r.ok) throw new Abort(tripsFail(r.code, r.details));
  return r.value;
}

async function logUnexpected(where: string, e: unknown, tenantId: string | undefined): Promise<void> {
  const err = e instanceof Error ? e : null;
  const code = err ? (err as unknown as Record<string, unknown>).code : null;
  const frames = err?.stack ? err.stack.split("\n").filter((l) => /^\s+at\s/.test(l)).slice(0, 8).map((l) => l.trim().slice(0, 200)) : [];
  const detail = { where, name: err ? err.name || "Error" : typeof e, code: typeof code === "string" ? code.slice(0, 16) : null, frames };
  await logOps("ERROR", "agency.quota", `ข้อผิดพลาดที่ไม่คาดคิดใน ${where}`, { tenantId, detail: JSON.stringify(detail) }).catch(() => undefined);
}
/** เหตุผิดปกติของตัวนับจาก trips (incident · หรือ STATE_CONFLICT INTEGRITY) — null = ปฏิเสธปกติ (J1) */
function incidentOf(e: unknown): string | null {
  if (!(e instanceof Error) || e.name !== "CapacityAbort") return null;
  const x = e as Error & { code?: unknown; details?: unknown; incident?: unknown };
  if (typeof x.incident === "string" && x.incident) return x.incident;
  return isRec(x.details) && x.details.reason === "INTEGRITY" ? "INTEGRITY" : null;
}
/** J1: เหตุผิดปกติ ⇒ ops ERROR หนึ่งครั้ง (หลัง rollback · ไม่มีข้อมูลบุคคล) */
async function logIncident(where: string, e: unknown, inc: string, tenantId: string | undefined): Promise<void> {
  const x = e as Error & { code?: unknown; details?: unknown };
  const detail = JSON.stringify({ where, incident: inc, code: String(x.code), details: isRec(x.details) ? x.details : null });
  await logOps("ERROR", "agency.quota", `ตัวนับโควตาผิดปกติใน ${where} (${inc})`, { tenantId, detail }).catch(() => undefined);
}
/** ห่อบริการ: ไม่ throw · Abort ⇒ ผลมีชื่อ · CapacityAbort ของ trips ⇒ แปลงรหัส (H5 · เหตุผิดปกติ ⇒ ops ERROR) · deadlock/lock ⇒ BUSY · อื่น ⇒ ops + BUSY */
async function safely<T>(where: string, ctx: unknown, fn: () => Promise<T | AgencyFail>): Promise<T | AgencyFail> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof Abort) return e.fail;
    const inc = incidentOf(e);
    if (inc) await logIncident(where, e, inc, tenantOf(ctx));
    if (e instanceof Error && e.name === "CapacityAbort") return tripsFail(String((e as Error & { code?: unknown }).code), (e as Error & { details?: unknown }).details);
    const code = pgErrorCode(e);
    if (isPgRetryable(code) || code === "55P03" || code === "TX_TIMEOUT") return agencyFail("BUSY", { reason: "LOCK" });
    await logUnexpected(where, e, tenantOf(ctx));
    return agencyFail("BUSY", { reason: "UNEXPECTED" });
  }
}
async function runTx<T>(tenantId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await tenantDb({ tenantId }).$transaction((t) => fn(t as unknown as Tx), TX_OPTS);
    } catch (e) {
      if (!(e instanceof Abort) && !(e instanceof Error && e.name === "CapacityAbort") && isPgRetryable(pgErrorCode(e)) && attempt < RUN_TX_TRIES) continue;
      throw e;
    }
  }
}
const audit = (tx: Tx, a: { tenantId: string; unitId?: string | null; userId: string | null }, action: string, targetType: string, targetId: string, after: Record<string, unknown>) =>
  tx.auditLog.create({ data: { tenantId: a.tenantId, unitId: a.unitId ?? null, actorType: a.userId ? "USER" : "SYSTEM", actorId: a.userId, action, targetType, targetId, after: after as Prisma.InputJsonValue } });

// ═══════════════ ด่านสิทธิ์ (§5.7) ═══════════════
type Gate = { tenantId: string; userId: string; member: MembershipCtx; unrestricted: boolean; canView: boolean; canEdit: boolean; canDepView: boolean; db: Db };
async function gateOf(ctx: unknown): Promise<Gate | null> {
  const c = CTX.safeParse(ctx);
  if (!c.success) return null;
  const { tenantId, actorUserId } = c.data;
  const db = tenantDb({ tenantId });
  const mem = await db.membership.findFirst({ where: { tenantId, userId: actorUserId, acceptedAt: { not: null } }, select: { role: true, unitAccess: true, permissions: true } });
  if (!mem) return null;
  const member: MembershipCtx = {
    role: mem.role,
    unitAccess: Array.isArray(mem.unitAccess) ? mem.unitAccess.filter((x): x is string => typeof x === "string") : [],
    permissions: isRec(mem.permissions) ? mem.permissions : {},
  };
  const canEdit = evaluate(member, { module: "agency", action: "agency.quota.edit" });
  return {
    tenantId,
    userId: actorUserId,
    member,
    unrestricted: member.role === "OWNER" || member.unitAccess.includes("*"),
    canView: canEdit || evaluate(member, { module: "agency", action: "agency.quota.view" }),
    canEdit,
    canDepView: evaluate(member, { module: "trips", action: "trips.departure.view" }),
    db,
  };
}
async function readGate(ctx: unknown, alsoDepView = false): Promise<Gate> {
  const g = await gateOf(ctx);
  if (!g || !(g.canView || (alsoDepView && g.canDepView))) stop("FORBIDDEN");
  return g;
}
/** เขียน = agency.quota.edit + ไม่จำกัดสาขา (แบบ rates.ts writeGate) */
async function writeGate(ctx: unknown): Promise<Gate> {
  const g = await gateOf(ctx);
  if (!g || !g.canEdit || !g.unrestricted) stop("FORBIDDEN");
  return g;
}
const visible = (g: Gate, unitIds: readonly string[]) => g.unrestricted || unitIds.length === 0 || unitIds.some((u) => g.member.unitAccess.includes(u));
const unitVisible = (g: Gate, unitId: string) => g.unrestricted || g.member.unitAccess.includes(unitId);

// ═══════════════ ตัวโหลด (ร้านเดียวกัน · มองไม่เห็น = NOT_FOUND) ═══════════════
async function accountOf(g: Gate, id: string) {
  const a = await g.db.agentAccount.findFirst({ where: { id, tenantId: g.tenantId }, select: { id: true, status: true, unitIds: true, tierId: true, code: true, legalName: true, identityId: true } });
  if (!a || !visible(g, a.unitIds)) return stop("NOT_FOUND");
  return a;
}
// ตาราง Trip* เป็น unit-scoped ใน tenantDb ⇒ หา "หน่วยของแถว" ด้วย SQL อ่านอย่างเดียวที่ผูก tenantId เอง (แบบ rates.ts loadFacts)
type ProductRow = { id: string; unitId: string; productType: string; status: string };
const productsOf = (db: Db, tenantId: string, ids: readonly string[]) =>
  db.$queryRaw<ProductRow[]>`SELECT "id", "unitId", "productType", "status" FROM "TripProduct" WHERE "tenantId" = ${tenantId} AND "id" = ANY(${[...ids]}::text[])`;
async function productOf(g: Gate, id: string): Promise<ProductRow> {
  const p = (await productsOf(g.db, g.tenantId, [id]))[0];
  if (!p || !unitVisible(g, p.unitId)) return stop("NOT_FOUND");
  return p;
}
type DepartureRow = { id: string; unitId: string; productId: string; optionId: string | null; localDate: Date; startsAt: Date };
async function departureOf(g: Gate, id: string): Promise<DepartureRow> {
  const d = (
    await g.db.$queryRaw<DepartureRow[]>`SELECT "id", "unitId", "productId", "optionId", "localDate", "startsAt" FROM "TripDeparture" WHERE "tenantId" = ${g.tenantId} AND "id" = ${id}`
  )[0];
  if (!d || !unitVisible(g, d.unitId)) return stop("NOT_FOUND");
  return d;
}
async function unitTz(t: TripsMod, db: Db, tenantId: string, unitId: string): Promise<string | null> {
  const u = await db.businessUnit.findFirst({ where: { id: unitId, tenantId, type: "TRIPS" }, select: { settings: true } });
  return u ? t.normalizeTimezone(isRec(u.settings) ? u.settings.timezone : null) : null;
}
const nonNegInt = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
/** N วันคืน = แม่แบบที่เปิดและครอบวันนั้น (releaseDaysBefore ไม่ null) ?? A18 ณ {หน่วย, สินค้า, เอเจนซี่} (§1.3) · ค่าตั้งผิดรูป ⇒ VALIDATION SETTINGS_INVALID */
async function releaseDaysFor(db: Db, tenantId: string, acc: string, dep: { unitId: string; productId: string; optionId: string | null; localDate: Date }, now: Date): Promise<number> {
  const ymd = ymdOf(dep.localDate) ?? "";
  const blocks = await db.agentAllotmentBlock.findMany({ where: { tenantId, agentAccountId: acc, productKind: "TRIP", productId: dep.productId, active: true }, select: { optionId: true, releaseDaysBefore: true, validFrom: true, validTo: true } });
  const b = blocks.find((x) => x.releaseDaysBefore !== null && (x.optionId === null || x.optionId === dep.optionId) && blockCovers({ validFrom: ymdOf(x.validFrom), validTo: ymdOf(x.validTo) }, ymd));
  if (b && b.releaseDaysBefore !== null) return b.releaseDaysBefore;
  const v = (await resolveSettings({ tenantId }, [SELL_POLICY_KEYS.releaseDays], { unitId: dep.unitId, productId: dep.productId, agentId: acc }, now))[SELL_POLICY_KEYS.releaseDays]?.value;
  return nonNegInt(v) ? v : stop("VALIDATION", "SETTINGS_INVALID");
}

// ═══════════════ สร้างจากแม่แบบ (§1.1 · §1.3 · Q-4 · MAJOR-6) ═══════════════
const EMPTY_APPLIED = (): QuotaApplied => ({ created: 0, partial: [], deferredAfter: null });
export type MaterializeOpts = { aheadDays: number | null; actor: Actor; stop?: () => boolean };
/**
 * แม่แบบหนึ่งตัว: บัญชีต้องผ่าน agentAccountAdmits ณ หน่วยของสินค้า · ช่วง = [max(validFrom, วันนี้ของร้าน), min(validTo, วันนี้ + T8)] (บันทึก: ไม่เกิน aheadDays) ·
 * รอบ OPEN/GUARANTEED (+ตัวเลือกของแม่แบบ) ที่เอเจนซี่ยังไม่มีแถว ⇒ tx ละรอบ grantFromBlockInTx (releaseAt = เที่ยงคืนร้าน N วันก่อน · ≤ now ⇒ ข้าม) ·
 * S1.1c m3: สินค้าของผู้ให้บริการ ⇒ ไม่สร้าง (ตรวจในธุรกรรมของแต่ละรอบ ใต้ล็อกแถวสินค้า · S1.2 ถอด) ·
 * ได้ไม่ครบ ⇒ audit agency.quota.partial (SYSTEM) ใน tx เดียวกันครั้งเดียว · deferredAfter = วันของรอบสุดท้ายที่สร้างทันทีเมื่อยังมีรอบเกินช่วง (ไม่มีรอบค้าง ⇒ null · H6)
 */
export async function materializeBlockById(tenantId: string, blockId: string, now: Date, opts: MaterializeOpts): Promise<QuotaApplied & { failed: string[] }> {
  const out = { ...EMPTY_APPLIED(), failed: [] as string[] };
  const db = tenantDb({ tenantId });
  const b = await db.agentAllotmentBlock.findFirst({ where: { id: blockId, tenantId, productKind: "TRIP", active: true } });
  if (!b) return out;
  const t = await trips();
  const acc = await db.agentAccount.findFirst({ where: { id: b.agentAccountId, tenantId }, select: { id: true, status: true, unitIds: true } });
  const prod = (await productsOf(db, tenantId, [b.productId]))[0];
  if (!acc || !prod || prod.status === "ARCHIVED" || !t.agentAccountAdmits(acc, prod.unitId)) return out;
  const tz = await unitTz(t, db, tenantId, prod.unitId);
  if (tz === null) return out;
  const r = await resolveSettings({ tenantId }, [SELL_POLICY_KEYS.releaseDays, T8_KEY], { unitId: prod.unitId, productId: prod.id, agentId: acc.id }, now);
  const n = b.releaseDaysBefore ?? r[SELL_POLICY_KEYS.releaseDays]?.value;
  const h = r[T8_KEY]?.value;
  if (!nonNegInt(n)) return { ...out, failed: ["SETTINGS_INVALID"] };
  const today = t.utcToLocal(tz, now).ymd;
  const horizon = typeof h === "number" && Number.isSafeInteger(h) && h >= 1 ? Math.min(h, QUOTA_LIMITS.horizonFallbackDays) : QUOTA_LIMITS.horizonFallbackDays;
  const win = blockWindow({ validFrom: ymdOf(b.validFrom), validTo: ymdOf(b.validTo) }, today, t.addDaysYmd(today, horizon));
  if (!win) return out;
  const applyTo = opts.aheadDays === null ? win.to : [win.to, t.addDaysYmd(today, opts.aheadDays)].sort()[0];
  const ctx = tctx(tenantId, prod.unitId, now, opts.actor);
  const rows = await t.departuresForBlock(ctx, { unitId: prod.unitId, productId: prod.id, ...(b.optionId ? { optionId: b.optionId } : {}), from: win.from, to: win.to });
  if (!Array.isArray(rows)) return { ...out, failed: [rows.code] };
  // TRIPS L1.3a1 ▸ รอบแก้: รอบ Liveaboard โหมดเตียง (deckPlanVersionId ไม่ว่าง) ไม่ได้โควตาจากแม่แบบ (โควตาเคบิน = L1.12) — อ่านเฉพาะสินค้า LIVEABOARD (ทัวร์ไม่มีคำสั่งเพิ่ม) ◂
  const berth = prod.productType === "LIVEABOARD" && rows.length
    ? new Set((await db.$queryRaw<{ id: string }[]>`SELECT "id" FROM "TripDeparture" WHERE "tenantId" = ${tenantId} AND "unitId" = ${prod.unitId} AND "id" = ANY(${rows.map((d) => d.departureId)}::text[]) AND "deckPlanVersionId" IS NOT NULL`).map((x) => x.id))
    : null;
  const todo = rows.filter((d) => (d.status === "OPEN" || d.status === "GUARANTEED") && !d.hasAllotmentFor.includes(acc.id) && !berth?.has(d.departureId));
  let last: string | null = null;
  for (const d of todo) {
    if (d.localDate > applyTo || opts.stop?.()) break;
    const releaseAt = t.releaseAtOf(tz, d.localDate, n, new Date(d.startsAt));
    if (releaseAt.getTime() <= now.getTime()) continue;
    try {
      const x = await runTx(tenantId, async (tx) => {
        if (await supplierProductInTx(tx, tenantId, prod.id)) return null;
        const v = unwrap(await t.grantFromBlockInTx(tx, ctx, { departureId: d.departureId, agentAccountId: acc.id, qtyWanted: b.qtyPerSlot, releaseAt: releaseAt.toISOString(), blockId: b.id }));
        if (v.allotmentId && !v.existed && v.granted < v.wanted)
          await audit(tx, { tenantId, unitId: prod.unitId, userId: null }, "agency.quota.partial", AUDIT_TARGET.allot, v.allotmentId, { departureId: d.departureId, blockId: b.id, granted: v.granted, wanted: v.wanted });
        return v;
      });
      if (x === null) return out; // กลายเป็นสินค้าผู้ให้บริการ — หยุดทั้งแม่แบบ ไม่ใช่ข้อผิดของงาน
      if (!x.allotmentId || x.existed) continue;
      out.created++;
      last = d.localDate;
      if (x.granted < x.wanted) out.partial.push({ departureId: d.departureId, granted: x.granted, wanted: x.wanted });
    } catch (e) {
      const inc = incidentOf(e); // J1: เหตุผิดปกติ ⇒ รหัส "<code>:<เหตุ>" (งานรายงาน ERROR วันละครั้ง) · บันทึกของร้าน ⇒ ops ERROR ทันที
      if (inc && opts.actor.kind === "STAFF") await logIncident("saveAllotmentBlock", e, inc, tenantId);
      out.failed.push(e instanceof Abort ? e.fail.code : e instanceof Error && e.name === "CapacityAbort" ? `${String((e as Error & { code?: unknown }).code)}${inc ? `:${inc}` : ""}` : "ERROR");
    }
  }
  if (todo.some((d) => d.localDate > applyTo)) out.deferredAfter = last ?? applyTo;
  return out;
}

// ═══════════════ แม่แบบ (§5.4) ═══════════════
const BOOL_N = z.boolean().nullable().optional();
const SAVE_INPUT = z
  .object({
    id: ID.optional(),
    agentAccountId: ID,
    productId: TID,
    optionId: TID.nullable().optional(),
    qtyPerSlot: z.number().int().min(0).max(QUOTA_LIMITS.qtyPerSlotMax),
    releaseDaysBefore: z.number().int().min(0).max(QUOTA_LIMITS.releaseDaysMax).nullable().optional(),
    requestFirst: BOOL_N,
    freeSale: BOOL_N,
    holdHours: z.number().int().min(QUOTA_LIMITS.holdHoursMin).max(QUOTA_LIMITS.holdHoursMax).nullable().optional(),
    validFrom: YMD.nullable().optional(),
    validTo: YMD.nullable().optional(),
    active: z.boolean(),
    expectedUpdatedAt: INSTANT.optional(),
  })
  .strict();
const BLOCK_FIELDS = ["optionId", "qtyPerSlot", "releaseDaysBefore", "requestFirst", "freeSale", "holdHours", "validFrom", "validTo", "active"] as const;
type BlockDb = { id: string; agentAccountId: string; productId: string; optionId: string | null; qtyPerSlot: number; releaseDaysBefore: number | null; requestFirst: boolean | null; freeSale: boolean | null; holdHours: number | null; validFrom: Date | null; validTo: Date | null; active: boolean; updatedAt: Date };
const blockShape = (b: BlockDb) => ({ ...b, validFrom: ymdOf(b.validFrom), validTo: ymdOf(b.validTo) });

/** บันทึกแม่แบบ (สร้าง/แก้ · expectedUpdatedAt บังคับเมื่อแก้) แล้วสร้างโควตาทันทีเฉพาะรอบภายใน 31 วัน (ที่เหลือให้งาน) */
export async function saveAllotmentBlock(
  ctx: QuotaCtx,
  input: unknown,
  opts?: QuotaOpts,
): Promise<{ ok: true; id: string; replayed: boolean; applied: QuotaApplied } | AgencyFail> {
  return safely("saveAllotmentBlock", ctx, async () => {
    const g = await writeGate(ctx);
    const i = parseIn(SAVE_INPUT, input);
    const now = nowOf(opts);
    const want = { optionId: i.optionId ?? null, qtyPerSlot: i.qtyPerSlot, releaseDaysBefore: i.releaseDaysBefore ?? null, requestFirst: i.requestFirst ?? null, freeSale: i.freeSale ?? null, holdHours: i.holdHours ?? null, validFrom: i.validFrom ?? null, validTo: i.validTo ?? null, active: i.active };
    if (!blockRangeOk(want)) stop("VALIDATION", "BAD_RANGE");
    const acc = await accountOf(g, i.agentAccountId);
    const prod = await productOf(g, i.productId);
    if (i.active && acc.status !== "ACTIVE") stop("BAD_STATE", "ACCOUNT_NOT_ACTIVE");
    if (want.optionId && !(await g.db.$queryRaw<{ id: string }[]>`SELECT "id" FROM "TripOption" WHERE "tenantId" = ${g.tenantId} AND "id" = ${want.optionId} AND "productId" = ${prod.id}`).length) stop("NOT_FOUND");
    const saved = await runTx(g.tenantId, async (tx) => {
      await tx.$queryRaw`SELECT 1 AS "locked" FROM pg_advisory_xact_lock(hashtext('agency.quota.block.v1'), hashtext(${`${g.tenantId}:${acc.id}:${prod.id}`}))`;
      if (i.active && (await supplierProductInTx(tx, g.tenantId, prod.id))) stopSupplier(); // S1.1c m3 · ปิดแม่แบบเดิมได้เสมอ
      const cur = i.id ? ((await tx.agentAllotmentBlock.findFirst({ where: { id: i.id, tenantId: g.tenantId, productKind: "TRIP" } })) as BlockDb | null) : null;
      if (i.id && (!cur || cur.agentAccountId !== acc.id || cur.productId !== prod.id)) return stop("NOT_FOUND");
      if (cur && i.expectedUpdatedAt !== cur.updatedAt.toISOString()) return stop("STALE", "STALE");
      const others = (await tx.agentAllotmentBlock.findMany({ where: { tenantId: g.tenantId, agentAccountId: acc.id, productKind: "TRIP", productId: prod.id, active: true } })) as BlockDb[];
      if (overlappingBlock({ ...want, id: cur?.id, agentAccountId: acc.id, productId: prod.id }, others.map(blockShape))) stop("BAD_STATE", "BLOCK_OVERLAP");
      const data = { ...want, validFrom: dayOf(want.validFrom), validTo: dayOf(want.validTo) };
      if (cur && BLOCK_FIELDS.every((k) => JSON.stringify(blockShape(cur)[k]) === JSON.stringify(want[k]))) return { id: cur.id, replayed: true };
      let id: string;
      if (cur) {
        const n = await tx.agentAllotmentBlock.updateMany({ where: { id: cur.id, tenantId: g.tenantId, updatedAt: cur.updatedAt }, data });
        if (n.count !== 1) return stop("STALE", "STALE");
        id = cur.id;
      } else {
        id = (await tx.agentAllotmentBlock.create({ data: { ...data, tenantId: g.tenantId, agentAccountId: acc.id, productKind: "TRIP", productId: prod.id, createdById: g.userId }, select: { id: true } })).id;
      }
      await audit(tx, { tenantId: g.tenantId, unitId: prod.unitId, userId: g.userId }, "agency.quota.block.save", AUDIT_TARGET.block, id, { agentAccountId: acc.id, productId: prod.id, ...want });
      return { id, replayed: false };
    });
    const m = i.active ? await materializeBlockById(g.tenantId, saved.id, now, { aheadDays: QUOTA_LIMITS.applyAheadDays, actor: { kind: "STAFF", userId: g.userId } }) : null;
    return { ok: true as const, id: saved.id, replayed: saved.replayed, applied: m ? { created: m.created, partial: m.partial, deferredAfter: m.deferredAfter } : EMPTY_APPLIED() };
  });
}

const LIST_BLOCKS = z.object({ agentAccountId: ID.optional(), productId: TID.optional() }).strict();
/** แม่แบบ + ค่าที่มีผล + ป้ายที่มา (BLOCK | SETTING · Q-11) */
export async function listAllotmentBlocks(ctx: QuotaCtx, input: unknown = {}, opts?: QuotaOpts): Promise<{ ok: true; items: ShopAllotmentBlockDTO[] } | AgencyFail> {
  return safely("listAllotmentBlocks", ctx, async () => {
    const g = await readGate(ctx);
    const i = parseIn(LIST_BLOCKS, input ?? {});
    if (i.agentAccountId) await accountOf(g, i.agentAccountId);
    const rows = (await g.db.agentAllotmentBlock.findMany({
      where: { tenantId: g.tenantId, productKind: "TRIP", ...(i.agentAccountId ? { agentAccountId: i.agentAccountId } : {}), ...(i.productId ? { productId: i.productId } : {}) },
      orderBy: [{ productId: "asc" }, { validFrom: "asc" }, { id: "asc" }],
      take: 500,
    })) as BlockDb[];
    const accs = await g.db.agentAccount.findMany({ where: { tenantId: g.tenantId, id: { in: [...new Set(rows.map((r) => r.agentAccountId))] } }, select: { id: true, tierId: true, unitIds: true } });
    const prods = await productsOf(g.db, g.tenantId, [...new Set(rows.map((r) => r.productId))]);
    const accOf = new Map(accs.map((a) => [a.id, a]));
    const prodOf = new Map(prods.map((p) => [p.id, p]));
    const seen = rows.filter((r) => accOf.has(r.agentAccountId) && prodOf.has(r.productId) && visible(g, accOf.get(r.agentAccountId)?.unitIds ?? []));
    const refs = seen.map((r) => ({ unitId: (prodOf.get(r.productId) as ProductRow).unitId, productId: r.productId, agentId: r.agentAccountId, agentTierId: accOf.get(r.agentAccountId)?.tierId ?? undefined }));
    const vals = await resolveSettingsMany({ tenantId: g.tenantId }, SELL_POLICY_KEY_LIST, refs, nowOf(opts));
    const items = seen.map((r, ix): ShopAllotmentBlockDTO => {
      const values = Object.fromEntries(SELL_POLICY_KEY_LIST.map((k) => [k, vals[ix]?.[k]?.value]));
      const pol = sellPolicyOf({ id: r.agentAccountId, tierId: accOf.get(r.agentAccountId)?.tierId ?? null }, prodOf.get(r.productId)?.productType ?? "TOUR", r, values);
      const s = blockShape(r);
      return { id: r.id, agentAccountId: r.agentAccountId, productId: r.productId, optionId: r.optionId, qtyPerSlot: r.qtyPerSlot, releaseDaysBefore: r.releaseDaysBefore, requestFirst: r.requestFirst, freeSale: r.freeSale, holdHours: r.holdHours, validFrom: s.validFrom, validTo: s.validTo, active: r.active, updatedAt: r.updatedAt.toISOString(), resolved: pol ? pol.sources : null };
    });
    return { ok: true as const, items };
  });
}

// ═══════════════ โควตารายรอบ (§5.4 · ตาม setAllotmentInTx) ═══════════════
const SET_INPUT = z.object({ departureId: TID, agentAccountId: ID, qty: z.number().int().min(0).max(100_000), expectedQty: z.number().int().min(0).max(100_000).nullable() }).strict();
/** ตั้งค่าเป้าหมาย · releaseAt ของแถวใหม่ = เที่ยงคืนร้าน N วันก่อน (แม่แบบที่ครอบ ?? A18) · เพิ่มให้บัญชีที่ไม่ผ่าน agentAccountAdmits ไม่ได้ · audit agency.quota.set (from→to) */
export async function setDepartureAllotment(
  ctx: QuotaCtx,
  input: unknown,
  opts?: QuotaOpts,
): Promise<{ ok: true; allotmentId: string; qty: number; reserved: number; publicLeft: number; replayed: boolean } | AgencyFail> {
  return safely("setDepartureAllotment", ctx, async () => {
    const g = await writeGate(ctx);
    const i = parseIn(SET_INPUT, input);
    const now = nowOf(opts);
    const dep = await departureOf(g, i.departureId);
    const acc = await accountOf(g, i.agentAccountId);
    const t = await trips();
    if (i.qty > (i.expectedQty ?? 0) && !t.agentAccountAdmits(acc, dep.unitId)) stop("BAD_STATE", acc.status !== "ACTIVE" ? "ACCOUNT_NOT_ACTIVE" : "AGENT_NOT_IN_UNIT");
    const tz = (await unitTz(t, g.db, g.tenantId, dep.unitId)) ?? stop("NOT_FOUND");
    const releaseAt = t.releaseAtOf(tz, ymdOf(dep.localDate) ?? "", await releaseDaysFor(g.db, g.tenantId, acc.id, dep, now), dep.startsAt);
    const v = await runTx(g.tenantId, async (tx) => {
      if (i.qty > (i.expectedQty ?? 0) && (await supplierProductInTx(tx, g.tenantId, dep.productId))) stopSupplier(); // S1.1c m3 · ลด/คืนได้เสมอ
      const r = unwrap(await t.setAllotmentInTx(tx, tctx(g.tenantId, dep.unitId, now, { kind: "STAFF", userId: g.userId }), { departureId: dep.id, agentAccountId: acc.id, qty: i.qty, expectedQty: i.expectedQty, releaseAt: releaseAt.toISOString() }));
      if (!r.replayed) await audit(tx, { tenantId: g.tenantId, unitId: dep.unitId, userId: g.userId }, "agency.quota.set", AUDIT_TARGET.allot, r.allotmentId, { departureId: dep.id, agentAccountId: acc.id, from: i.expectedQty, to: i.qty });
      return r;
    });
    return { ok: true as const, ...v };
  });
}

/** คืนโควตาแถวเดียวทันที (ร้าน · บัญชีระงับ = ปุ่มคืน · Q-5) · ซ้ำ ⇒ replayed releasedQty เดิม · audit agency.quota.release */
export async function releaseAllotmentNow(ctx: QuotaCtx, input: unknown, opts?: QuotaOpts): Promise<{ ok: true; releasedQty: number; replayed: boolean } | AgencyFail> {
  return safely("releaseAllotmentNow", ctx, async () => {
    const g = await writeGate(ctx);
    const i = parseIn(z.object({ allotmentId: TID }).strict(), input);
    const now = nowOf(opts);
    const a = await g.db.agentAllotment.findFirst({ where: { id: i.allotmentId, tenantId: g.tenantId, productKind: "TRIP" }, select: { id: true, slotId: true, unitId: true, agentAccountId: true } });
    if (!a || !unitVisible(g, a.unitId)) return stop("NOT_FOUND");
    await accountOf(g, a.agentAccountId);
    const t = await trips();
    const out = await runTx(g.tenantId, async (tx) => {
      const r = unwrap(await t.releaseAllotmentsInTx(tx, tctx(g.tenantId, a.unitId, now, { kind: "STAFF", userId: g.userId }), { departureId: a.slotId, allotmentIds: [a.id], mode: "NOW" }));
      const mine = r.released.find((x) => x.allotmentId === a.id);
      if (mine) {
        await audit(tx, { tenantId: g.tenantId, unitId: a.unitId, userId: g.userId }, "agency.quota.release", AUDIT_TARGET.allot, a.id, { departureId: a.slotId, releasedQty: mine.qty });
        return { releasedQty: mine.qty, replayed: false };
      }
      const cur = await tx.agentAllotment.findFirst({ where: { id: a.id, tenantId: g.tenantId }, select: { releasedQty: true } });
      return cur?.releasedQty !== null && cur?.releasedQty !== undefined ? { releasedQty: cur.releasedQty, replayed: true } : stop("NOT_FOUND");
    });
    return { ok: true as const, ...out };
  });
}

/** โควตาของรอบ + รหัส/ชื่อแสดงของเอเจนซี่ (agency.quota.view หรือ trips.departure.view) — รอบร้านอื่น/หน่วยที่มองไม่เห็นไม่อยู่ในผล */
export async function listDepartureAllotments(
  ctx: QuotaCtx,
  input: unknown,
  opts?: QuotaOpts,
): Promise<{ ok: true; items: (DepartureAllotmentRow & { code: string; displayName: string })[] } | AgencyFail> {
  return safely("listDepartureAllotments", ctx, async () => {
    const g = await readGate(ctx, true);
    const i = parseIn(z.object({ departureIds: z.array(TID).max(QUOTA_LIMITS.readDeparturesMax) }).strict(), input);
    const now = nowOf(opts);
    const deps = await g.db.$queryRaw<{ id: string; unitId: string }[]>`SELECT "id", "unitId" FROM "TripDeparture" WHERE "tenantId" = ${g.tenantId} AND "id" = ANY(${[...new Set(i.departureIds)]}::text[])`;
    const byUnit = new Map<string, string[]>();
    for (const d of deps) if (unitVisible(g, d.unitId)) byUnit.set(d.unitId, [...(byUnit.get(d.unitId) ?? []), d.id]);
    const t = await trips();
    const rows: DepartureAllotmentRow[] = [];
    for (const [unitId, ids] of byUnit) {
      const r = await t.departureAllotmentsOf(tctx(g.tenantId, unitId, now, { kind: "STAFF", userId: g.userId }), { departureIds: ids });
      if (!Array.isArray(r)) return tripsFail(r.code, r.details);
      rows.push(...r);
    }
    const accs = await g.db.agentAccount.findMany({ where: { tenantId: g.tenantId, id: { in: [...new Set(rows.map((r) => r.agentAccountId))] } }, select: { id: true, code: true, legalName: true, identityId: true } });
    const names = await identityPublicByIds(accs.map((a) => a.identityId ?? ""));
    const accOf = new Map(accs.map((a) => [a.id, { code: a.code, displayName: (a.identityId ? names.get(a.identityId)?.displayName : undefined) ?? a.legalName ?? a.code }]));
    return { ok: true as const, items: rows.map((r) => ({ ...r, code: accOf.get(r.agentAccountId)?.code ?? "", displayName: accOf.get(r.agentAccountId)?.displayName ?? "" })) };
  });
}

/** สรุปโควตาค้างของบัญชี (ข้อความตอนระงับ · MINOR-17): แถวที่ยังไม่คืน · ที่นั่งที่ยังกันไว้ · จำนวนรอบ */
export async function agentQuotaSummary(ctx: QuotaCtx, input: unknown): Promise<{ ok: true; openAllotments: number; seats: number; departures: number } | AgencyFail> {
  return safely("agentQuotaSummary", ctx, async () => {
    const g = await readGate(ctx);
    const i = parseIn(z.object({ agentAccountId: ID }).strict(), input);
    const acc = await accountOf(g, i.agentAccountId);
    const all = await g.db.agentAllotment.findMany({ where: { tenantId: g.tenantId, agentAccountId: acc.id, productKind: "TRIP", releasedAt: null }, select: { slotId: true, unitId: true, qty: true, used: true, held: true, returnedToPublic: true } });
    const rows = all.filter((r) => unitVisible(g, r.unitId)); // J5: เฉพาะหน่วยที่ผู้ใช้มองเห็น
    return { ok: true as const, openAllotments: rows.length, seats: rows.reduce((s, r) => s + r.qty - r.used - r.held - r.returnedToPublic, 0), departures: new Set(rows.map((r) => r.slotId)).size };
  });
}

// ═══════════════ หยุดขาย (§1.6 · Q-7 · MINOR-11) ═══════════════
const stopDTO = (s: { id: string; agentAccountId: string | null; productId: string | null; slotId: string | null; channel: string | null; from: Date; to: Date | null; reason: string; liftedAt: Date | null; createdAt: Date }): ShopStopSellDTO => ({
  id: s.id,
  agentAccountId: s.agentAccountId,
  productId: s.productId,
  slotId: s.slotId,
  channel: s.channel,
  from: s.from.toISOString(),
  to: s.to ? s.to.toISOString() : null,
  reason: s.reason,
  liftedAt: s.liftedAt ? s.liftedAt.toISOString() : null,
  createdAt: s.createdAt.toISOString(),
});
export async function listAgentStopSells(ctx: QuotaCtx, input: unknown = {}): Promise<{ ok: true; items: ShopStopSellDTO[] } | AgencyFail> {
  return safely("listAgentStopSells", ctx, async () => {
    const g = await readGate(ctx);
    const i = parseIn(z.object({ agentAccountId: ID.optional(), productId: TID.optional(), includeLifted: z.boolean().optional() }).strict(), input ?? {});
    if (i.agentAccountId) await accountOf(g, i.agentAccountId);
    const rows = await g.db.agentStopSell.findMany({
      where: { tenantId: g.tenantId, productKind: "TRIP", ...(i.agentAccountId ? { agentAccountId: i.agentAccountId } : {}), ...(i.productId ? { productId: i.productId } : {}), ...(i.includeLifted ? {} : { liftedAt: null }) },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 500,
    });
    return { ok: true as const, items: rows.map(stopDTO) };
  });
}
/** ล็อกตามขอบเขตก่อนเขียนแถวหยุดขาย: ระบุรอบ ⇒ 1a (trips) · ทั้งสินค้า ⇒ TripProduct FOR UPDATE (trips) */
async function lockScope(t: TripsMod, tx: Tx, c: ReturnType<typeof tctx>, s: { slotId: string | null; productId: string | null }) {
  if (s.slotId) unwrap(await t.lockDeparturesInTx(tx, c, { departureIds: [s.slotId] }));
  else unwrap(await t.lockProductForStopSellInTx(tx, c, { productId: s.productId ?? "" }));
}
const STOP_INPUT = z
  .object({ agentAccountId: ID.nullable(), productId: TID.optional(), slotId: TID.optional(), channel: z.string().max(20).optional(), from: INSTANT.optional(), to: INSTANT.nullable().optional(), reason: z.string().trim().min(1).max(QUOTA_LIMITS.reasonMax) })
  .strict();
/** สร้างหยุดขาย: SCOPE_REQUIRED · CHANNEL_NOT_AGENT · BAD_RANGE (VALIDATION + reason) · แถวเปิดที่มิติเหมือนกันทุกช่อง ⇒ replayed แถวนั้น · audit agency.stopsell.create */
export async function createAgentStopSell(ctx: QuotaCtx, input: unknown, opts?: QuotaOpts): Promise<{ ok: true; id: string; replayed: boolean } | AgencyFail> {
  return safely("createAgentStopSell", ctx, async () => {
    const g = await writeGate(ctx);
    const i = parseIn(STOP_INPUT, isPlain(input) && !("agentAccountId" in input) ? { ...input, agentAccountId: null } : input);
    const now = nowOf(opts);
    const s = { agentAccountId: i.agentAccountId, productId: i.productId ?? null, slotId: i.slotId ?? null, channel: i.channel ?? null, from: i.from ? new Date(i.from) : now, to: i.to ? new Date(i.to) : null };
    const err = stopSellError(s);
    if (err) stop("VALIDATION", err);
    if (s.agentAccountId) await accountOf(g, s.agentAccountId);
    const dep = s.slotId ? await departureOf(g, s.slotId) : null;
    if (dep && s.productId && dep.productId !== s.productId) stop("VALIDATION", "SCOPE_MISMATCH");
    const unitId = dep ? dep.unitId : (await productOf(g, s.productId ?? "")).unitId;
    const t = await trips();
    const out = await runTx(g.tenantId, async (tx) => {
      await lockScope(t, tx, tctx(g.tenantId, unitId, now, { kind: "STAFF", userId: g.userId }), s);
      const open = await tx.agentStopSell.findMany({ where: { tenantId: g.tenantId, productKind: "TRIP", liftedAt: null, agentAccountId: s.agentAccountId, slotId: s.slotId, productId: s.productId, channel: s.channel }, select: { id: true, agentAccountId: true, productId: true, slotId: true, channel: true }, orderBy: { createdAt: "asc" } });
      const same = open.find((x) => sameStopSellScope(x, s));
      if (same) return { id: same.id, replayed: true };
      const row = await tx.agentStopSell.create({ data: { tenantId: g.tenantId, agentAccountId: s.agentAccountId, productKind: "TRIP", slotId: s.slotId, productId: s.productId, channel: s.channel, from: s.from, to: s.to, reason: i.reason, createdById: g.userId }, select: { id: true } });
      await audit(tx, { tenantId: g.tenantId, unitId, userId: g.userId }, "agency.stopsell.create", AUDIT_TARGET.stop, row.id, { agentAccountId: s.agentAccountId, productId: s.productId, slotId: s.slotId, channel: s.channel });
      return { id: row.id, replayed: false };
    });
    return { ok: true as const, ...out };
  });
}
/** ยกหยุดขาย: CAS liftedAt IS NULL ใต้ล็อกขอบเขตเดียวกับตอนสร้าง · ซ้ำ ⇒ replayed · audit agency.stopsell.lift */
export async function liftAgentStopSell(ctx: QuotaCtx, input: unknown, opts?: QuotaOpts): Promise<{ ok: true; id: string; replayed: boolean } | AgencyFail> {
  return safely("liftAgentStopSell", ctx, async () => {
    const g = await writeGate(ctx);
    const i = parseIn(z.object({ id: TID }).strict(), input);
    const now = nowOf(opts);
    const row = await g.db.agentStopSell.findFirst({ where: { id: i.id, tenantId: g.tenantId, productKind: "TRIP" }, select: { id: true, agentAccountId: true, productId: true, slotId: true } });
    if (!row) return stop("NOT_FOUND");
    if (row.agentAccountId) await accountOf(g, row.agentAccountId);
    const unitId = row.slotId ? (await departureOf(g, row.slotId)).unitId : (await productOf(g, row.productId ?? "")).unitId;
    const t = await trips();
    const out = await runTx(g.tenantId, async (tx) => {
      await lockScope(t, tx, tctx(g.tenantId, unitId, now, { kind: "STAFF", userId: g.userId }), row);
      const n = await tx.agentStopSell.updateMany({ where: { id: row.id, tenantId: g.tenantId, liftedAt: null }, data: { liftedAt: now } });
      if (n.count === 1) await audit(tx, { tenantId: g.tenantId, unitId, userId: g.userId }, "agency.stopsell.lift", AUDIT_TARGET.stop, row.id, { liftedAt: now.toISOString() });
      return { id: row.id, replayed: n.count !== 1 };
    });
    return { ok: true as const, ...out };
  });
}
