// ─────────────────────────────────────────────────────────────
// trips/liveaboard/trip-prices.ts — ราคาเคบินของทริป Liveaboard: ปุ่ม "ใช้ราคาประเภท" (applyCabinBasePrices) · RUN TRIPS L1.3 รอบ a2
// ใบสั่ง ledger/trips-briefs/L1.3.md §3.1 + มติผู้คุม รอบ 1 (m7 · ข้อ 8: previewCabinPrices/priceGaps = รอบ b) · สัญญาชื่อ SN-3 ของ scripts/qc-trips-l1.3a2.mts
//
// 🔴 tenantDb เท่านั้น · SQL ดิบใส่ "tenantId" + "unitId" ทุกคำสั่ง · ไม่ส่ง isolation · audit + event ในธุรกรรมเดียวกัน (ไม่มีชื่อ/เบอร์)
// 🔴 ลำดับล็อก: TripProduct FOR NO KEY UPDATE → VesselCabinType FOR SHARE (เรียง id) → advisory `trips:price:<productId>` (เดียวกับ setPrice)
//    แถวสินค้าแบบเขียนกันสองคนกดพร้อมกัน และเรียงหลัง setPrice ที่ถือ FOR SHARE อยู่ (m7 ตรวจ "มีแถวแล้ว" ใต้ล็อก) · ไม่ล็อก Vessel
// 🔴 ไม่ทับแถวที่มี · ซ้ำได้ (รันซ้ำ = ข้ามทั้งหมดด้วย EXISTS) · ไม่มีสูตรเงิน: ยอด = basePriceMinor ของประเภทตรงตัว
// ─────────────────────────────────────────────────────────────
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import { emitOutbox } from "@/lib/core/outbox";
import { canAccessUnit, evaluate, type MembershipCtx } from "@/lib/core/rbac";
import { failOf, normalizeTimezone, type DepartureFail } from "../departures-core";
import { ID, auditTx, inTx, isFail, nowOf, type Gate, type TripCtx, type TripOpts, type Tx } from "../resources";

const PRICE_EDIT = "trips.price.edit";
const applyInput = z.strictObject({ unitId: ID, productId: ID, seasonId: ID.nullable().optional() });
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export type CabinBaseSkipReason = "NO_BASE_PRICE" | "CURRENCY_MISMATCH" | "EXISTS" | "NOT_ON_VESSEL";
export type ApplyCabinBasePricesResult =
  | { ok: true; created: { cabinTypeId: string; priceId: string }[]; skipped: { cabinTypeId: string; reason: CabinBaseSkipReason }[] }
  | DepartureFail;

/** ด่าน (ลำดับเดียวกับ gateUnit): สมาชิกสด → หน่วยของร้าน + canAccessUnit (ไม่ได้ ⇒ NOT_FOUND) → TRIPS → สิทธิ์ trips.price.edit */
async function priceEditGate(ctx: TripCtx, unitId: unknown): Promise<Gate | DepartureFail> {
  if (!isRec(ctx) || typeof ctx.tenantId !== "string" || !ctx.tenantId || typeof ctx.actorUserId !== "string" || !ctx.actorUserId) return failOf("NOT_FOUND");
  if (typeof unitId !== "string" || !unitId) return failOf("INVALID_INPUT", "ต้องระบุหน่วย");
  const db = tenantDb({ tenantId: ctx.tenantId });
  const mem = await db.membership.findFirst({
    where: { tenantId: ctx.tenantId, userId: ctx.actorUserId, acceptedAt: { not: null } },
    select: { role: true, unitAccess: true, permissions: true },
  });
  if (!mem) return failOf("NOT_FOUND");
  const m: MembershipCtx = {
    role: mem.role,
    unitAccess: Array.isArray(mem.unitAccess) ? mem.unitAccess.filter((x): x is string => typeof x === "string") : [],
    permissions: isRec(mem.permissions) ? mem.permissions : {},
  };
  const unit = await db.businessUnit.findFirst({ where: { id: unitId }, select: { id: true, type: true, settings: true } });
  if (!unit || !canAccessUnit(m, unit.id)) return failOf("NOT_FOUND");
  if (unit.type !== "TRIPS") return failOf("UNIT_NOT_TRIPS");
  if (!evaluate(m, { module: "trips", action: PRICE_EDIT, unitId: unit.id })) return failOf("FORBIDDEN");
  return { tenantId: ctx.tenantId, unitId: unit.id, tz: normalizeTimezone(isRec(unit.settings) ? unit.settings.timezone : null), actorId: ctx.actorUserId, actorType: "USER" };
}

type ProductRow = { id: string; status: string; currency: string; vesselId: string | null };
type TypeRow = { id: string; basePriceMinor: number | null; currency: string | null };

/**
 * "ใช้ราคาประเภท" (ใบ §3.1 · SN-3 · รอบแก้ mn-3): ต่อประเภทเคบิน ACTIVE ที่เป็นของเรือของสินค้า หรือใช้ร่วมแต่เคบินในผังที่ไม่ RETIRED ของเรือนั้นใช้อยู่ (ใช้ร่วมที่เรือไม่ใช้ ⇒ NOT_ON_VESSEL) ที่ยังไม่มีแถวราคาของเคบินนั้นในระดับเดียวกัน
 * (ฐาน = seasonId null · หรือฤดูที่ส่งมา · departureId null · ประเภทคนใดก็ได้ — m7) ⇒ INSERT แถว {cabinTypeId, paxTypeId null, seasonId, departureId null, optionId null,
 * weekdayMask null, bookFrom null, travelFrom null} ยอด = basePriceMinor · ข้าม + เหตุ: EXISTS · NO_BASE_PRICE · CURRENCY_MISMATCH (สกุลประเภท ≠ สินค้า)
 * ข้อห้าม: สินค้าไม่ผูกเรือ/ถูกเก็บ ⇒ BAD_STATE · สินค้า/ฤดูของร้าน/หน่วยอื่น ⇒ NOT_FOUND · audit `trips.price.set` ต่อแถว + event `trips.price.changed`
 */
export async function applyCabinBasePrices(ctx: TripCtx, input: unknown, opts?: TripOpts): Promise<ApplyCabinBasePricesResult> {
  const g = await priceEditGate(ctx, isRec(input) ? input.unitId : undefined);
  if (isFail(g)) return g;
  const p = applyInput.safeParse(input);
  if (!p.success) {
    const first = p.error.issues[0];
    return failOf("INVALID_INPUT", first ? `ข้อมูลไม่ถูกต้อง: ${first.path.join(".") || "input"} ${first.message}` : undefined);
  }
  const v = p.data;
  const seasonId = v.seasonId ?? null;
  const now = nowOf(opts);
  if (!now) return failOf("INVALID_INPUT", "เวลาไม่ถูกต้อง");
  return inTx<ApplyCabinBasePricesResult>(g, async (tx) => {
    const prods = await tx.$queryRaw<ProductRow[]>`
      SELECT "id", "status", "currency", "vesselId" FROM "TripProduct"
      WHERE "id" = ${v.productId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}
      FOR NO KEY UPDATE`;
    const prod = prods[0];
    if (!prod) return failOf("NOT_FOUND", "ไม่พบสินค้าในหน่วยนี้");
    if (prod.vesselId === null) return failOf("BAD_STATE", "ใช้ราคาประเภทเคบินได้เฉพาะทริป Liveaboard ที่ผูกเรือแล้ว — ผูกเรือกับสินค้านี้ก่อน");
    if (prod.status === "ARCHIVED") return failOf("BAD_STATE", "สินค้านี้ถูกเก็บแล้ว — กู้คืนสินค้าก่อนตั้งราคา");
    if (seasonId !== null) {
      const s = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "TripSeason" WHERE "id" = ${seasonId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`;
      if (!s[0]) return failOf("NOT_FOUND", "ไม่พบฤดูกาลในหน่วยนี้");
    }
    // รอบแก้ mn-3: ประเภทเฉพาะเรือของเรือนี้ + ประเภทใช้ร่วมที่เคบินในผังเวอร์ชันไม่ RETIRED (DRAFT/PUBLISHED) ของเรือนี้ใช้อยู่ — ล็อก FOR SHARE เฉพาะชุดนี้
    const types = await tx.$queryRaw<TypeRow[]>`
      SELECT t."id", t."basePriceMinor", t."currency" FROM "VesselCabinType" t
      WHERE t."tenantId" = ${g.tenantId} AND t."unitId" = ${g.unitId} AND t."status" = 'ACTIVE'
        AND (t."vesselId" = ${prod.vesselId} OR (t."vesselId" IS NULL AND EXISTS (
          SELECT 1 FROM "VesselCabin" c
          JOIN "VesselDeckPlanVersion" pv ON pv."id" = c."versionId" AND pv."tenantId" = c."tenantId" AND pv."unitId" = c."unitId"
          WHERE c."tenantId" = ${g.tenantId} AND c."unitId" = ${g.unitId} AND c."vesselId" = ${prod.vesselId} AND c."cabinTypeId" = t."id" AND pv."status" <> 'RETIRED')))
      ORDER BY t."id"
      FOR SHARE OF t`;
    // ประเภทใช้ร่วมที่เรือนี้ไม่ได้ใช้ ⇒ ข้าม NOT_ON_VESSEL (อ่านไม่ล็อก · ไม่สร้างแถวที่ผูกประเภทของเรือลำอื่นไว้กับสินค้านี้)
    const notOnVessel = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "VesselCabinType"
      WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" = 'ACTIVE' AND "vesselId" IS NULL
        AND NOT ("id" = ANY(${types.map((t) => t.id)}::text[]))
      ORDER BY "id"`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`trips:price:${prod.id}`}, 0))`;
    const ids = types.map((t) => t.id);
    const existing = ids.length
      ? await tx.$queryRaw<{ c: string }[]>`
          SELECT DISTINCT "cabinTypeId" AS "c" FROM "TripPrice"
          WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "productId" = ${prod.id}
            AND "cabinTypeId" = ANY(${ids}::text[]) AND "seasonId" IS NOT DISTINCT FROM ${seasonId}::text AND "departureId" IS NULL`
      : [];
    const has = new Set(existing.map((r) => r.c));
    const created: { cabinTypeId: string; priceId: string }[] = [];
    const skipped: { cabinTypeId: string; reason: CabinBaseSkipReason }[] = [];
    for (const t of notOnVessel) skipped.push({ cabinTypeId: t.id, reason: "NOT_ON_VESSEL" });
    for (const t of types) {
      if (has.has(t.id)) skipped.push({ cabinTypeId: t.id, reason: "EXISTS" });
      else if (t.basePriceMinor === null) skipped.push({ cabinTypeId: t.id, reason: "NO_BASE_PRICE" });
      else if (t.currency !== prod.currency) skipped.push({ cabinTypeId: t.id, reason: "CURRENCY_MISMATCH" });
      else {
        const row = await tx.tripPrice.create({
          data: {
            tenantId: g.tenantId,
            unitId: g.unitId,
            productId: prod.id,
            optionId: null,
            paxTypeId: null,
            cabinTypeId: t.id,
            seasonId,
            departureId: null,
            currency: prod.currency,
            amountMinor: t.basePriceMinor,
            weekdayMask: null,
            bookFrom: null,
            bookTo: null,
            travelFrom: null,
            travelTo: null,
            priority: 0,
          },
        });
        await auditTx(tx, g, "trips.price.set", "TripPrice", row.id, {
          id: row.id,
          productId: row.productId,
          optionId: null,
          paxTypeId: null,
          cabinTypeId: row.cabinTypeId,
          seasonId: row.seasonId,
          departureId: null,
          currency: row.currency,
          amountMinor: row.amountMinor,
          source: "CABIN_TYPE_BASE",
        });
        await emitOutbox(tx, {
          tenantId: g.tenantId,
          unitId: g.unitId,
          type: "trips.price.changed",
          idempotencyKey: `trips.price.changed:${row.id}:${row.updatedAt.getTime()}`,
          payload: { unitId: g.unitId, productId: row.productId, seasonId: row.seasonId, departureId: null, scope: "PRICE", count: 1 },
        });
        created.push({ cabinTypeId: t.id, priceId: row.id });
      }
    }
    return { ok: true as const, created, skipped };
  });
}
