// ─────────────────────────────────────────────────────────────
// trips/liveaboard/trips.ts — ทริป Liveaboard: ผูกสินค้ากับเรือ (setProductVessel) + ตัวช่วยของทางสร้างรอบโหมดเตียง · RUN TRIPS L1.3 รอบ a1
// ใบสั่ง ledger/trips-briefs/L1.3.md §2.1 §2.2 + มติผู้คุม รอบ 1 (M1 · m1) + รอบ 2 (ข้อ 3) · สัญญาชื่อ SN-1 SN-2 ของ scripts/qc-trips-l1.3a1.mts
//
// 🔴 tenantDb เท่านั้น · SQL ดิบใส่ "tenantId" + "unitId" ทุกคำสั่ง · ไม่ส่ง isolation · audit ในธุรกรรมเดียวกัน (ไม่มีชื่อ/เบอร์)
// 🔴 ลำดับล็อก (CC §D.5 ชั้น V): Vessel FOR SHARE (เรียง id) → TripProduct → … — ไม่ล็อก/เขียน Vessel* หลังมีแถวรอบในมือ
// 🔴 ตัดสินโหมดด้วย TripProduct.vesselId อย่างเดียว (null = โหมดนับที่นั่งเดิม · OQ2)
// ─────────────────────────────────────────────────────────────
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import { canAccessUnit, evaluate, type MembershipCtx } from "@/lib/core/rbac";
import { failOf, normalizeTimezone, type DepartureFail } from "../departures-core";
import { ID, auditTx, inTx, isFail, nowOf, unitDb, type Gate, type TripCtx, type TripOpts, type Tx } from "../resources";
import { unitsForVersion, type NewUnitRow } from "./deckplan-core";
import { publishedOf } from "./deckplan";
import { NOW_SQL, lockVessel, readPlanRows, type PlanRows, type VesselRow } from "./vessel";

// ═══════════════════════ ตัวช่วยของทางสร้างรอบ (departures.ts เรียก) ═══════════════════════
/** vesselId ของสินค้า (ไม่ล็อก) · ไม่พบสินค้า ⇒ undefined — เรียกก่อนล็อก (ตัดสินโหมด) และซ้ำหลังล็อกสินค้า (M1) */
export async function productVesselIdTx(tx: Pick<Tx, "$queryRaw">, g: Gate, productId: string): Promise<string | null | undefined> {
  const rows = await tx.$queryRaw<{ v: string | null }[]>`
    SELECT "vesselId" AS "v" FROM "TripProduct" WHERE "id" = ${productId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`;
  return rows[0] ? rows[0].v : undefined;
}

export type BerthVessel = { vessel: VesselRow & { resourceId: string }; pubs: { id: string; eff: string | null }[] };
/**
 * (V) ล็อกเรือ FOR SHARE แล้วอ่านเวอร์ชัน PUBLISHED (ไม่ล็อก — SHARE ของเรือกันเผยแพร่/เลิกใช้/เก็บเรือที่ต้อง FOR UPDATE)
 * ไม่พบในร้าน/หน่วยนี้ ⇒ NOT_FOUND · ไม่ ACTIVE ⇒ VESSEL_ARCHIVED · ไม่ผูกทรัพยากร ⇒ VESSEL_NO_RESOURCE (OQ4)
 */
export async function lockBerthVesselTx(tx: Tx, g: Gate, vesselId: string): Promise<BerthVessel | DepartureFail> {
  const vessel = await lockVessel(tx, g, vesselId, "SHARE");
  if (!vessel) return failOf("NOT_FOUND", "ไม่พบเรือที่ผูกกับสินค้านี้ในหน่วยนี้ — ตรวจการผูกเรือของสินค้า");
  if (vessel.status !== "ACTIVE") return failOf("VESSEL_ARCHIVED");
  if (!vessel.resourceId) return failOf("VESSEL_NO_RESOURCE");
  const pubs = await publishedOf(tx, g, vessel.id);
  return { vessel: { ...vessel, resourceId: vessel.resourceId }, pubs: pubs.map((p) => ({ id: p.id, eff: p.eff })) };
}

/** แถวเตียงชุดแรกของรอบ (ทุกเตียง · ขายไม่ได้ = BLOCKED) + ความจุ = จำนวน FREE */
export function berthUnitsOf(rows: PlanRows): { units: NewUnitRow[]; sellable: number } {
  const units = unitsForVersion(rows);
  return { units, sellable: units.filter((u) => u.status === "FREE").length };
}

/** INSERT TripUnit ของหลายรอบในคำสั่งเดียว (unnest · แบบ deckplan.ts) */
export async function insertTripUnitsTx(tx: Tx, g: Gate, batches: readonly { departureId: string; units: readonly NewUnitRow[] }[]): Promise<number> {
  const rows = batches.flatMap((b) => b.units.map((u) => ({ ...u, dep: b.departureId })));
  if (!rows.length) return 0;
  return tx.$executeRaw`INSERT INTO "TripUnit" ("id", "tenantId", "unitId", "departureId", "berthId", "cabinId", "sortKey", "status", "version", "createdAt", "updatedAt")
    SELECT x."id", ${g.tenantId}, ${g.unitId}, x."d", x."b", x."c", x."s", x."st", 0, ${NOW_SQL}, ${NOW_SQL}
    FROM unnest(${rows.map((r) => r.id)}::text[], ${rows.map((r) => r.dep)}::text[], ${rows.map((r) => r.berthId)}::text[], ${rows.map((r) => r.cabinId)}::text[], ${rows.map((r) => r.sortKey)}::text[], ${rows.map((r) => r.status)}::text[]) AS x("id", "d", "b", "c", "s", "st")`;
}

/** ผังของหลายเวอร์ชัน (แคชต่อเวอร์ชัน · อ่านให้ครบก่อน INSERT แรก) */
export async function planRowsMany(tx: Tx, g: Gate, versionIds: readonly string[]): Promise<Map<string, PlanRows>> {
  const out = new Map<string, PlanRows>();
  for (const id of [...new Set(versionIds)].sort()) out.set(id, await readPlanRows(tx, g, id));
  return out;
}

// ═══════════════════════ setProductVessel (§2.1) ═══════════════════════
export type ProductVesselWarning = { code: "CABIN_PRICES_OTHER_VESSEL" | "NO_PUBLISHED_PLAN" | "VESSEL_NO_RESOURCE"; n?: number; message: string };
export type ProductVesselFail = DepartureFail & { details?: Record<string, unknown> };
export type ProductVesselResult = { ok: true; productId: string; vesselId: string | null; warnings: ProductVesselWarning[] } | ProductVesselFail;

const PRODUCT_EDIT = "trips.product.edit";
const setProductVesselInput = z.strictObject({ unitId: ID, productId: ID, vesselId: ID.nullable() });
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** ด่าน (ลำดับเดียวกับ gateUnit): สมาชิกสด → หน่วยของร้าน + canAccessUnit (ไม่ได้ ⇒ NOT_FOUND) → TRIPS → สิทธิ์ trips.product.edit */
async function productEditGate(ctx: TripCtx, unitId: unknown): Promise<Gate | DepartureFail> {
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
  if (!evaluate(m, { module: "trips", action: PRODUCT_EDIT, unitId: unit.id })) return failOf("FORBIDDEN");
  return { tenantId: ctx.tenantId, unitId: unit.id, tz: normalizeTimezone(isRec(unit.settings) ? unit.settings.timezone : null), actorId: ctx.actorUserId, actorType: "USER" };
}

type ProductRow = { id: string; productType: string; sourceKind: string; status: string; vesselId: string | null };

async function warningsOf(tx: Tx, g: Gate, productId: string, vessel: VesselRow): Promise<ProductVesselWarning[]> {
  const out: ProductVesselWarning[] = [];
  const other = await tx.$queryRaw<{ n: number }[]>`
    SELECT count(*)::int AS "n" FROM "TripPrice" p
    JOIN "VesselCabinType" t ON t."id" = p."cabinTypeId" AND t."tenantId" = p."tenantId" AND t."unitId" = p."unitId"
    WHERE p."tenantId" = ${g.tenantId} AND p."unitId" = ${g.unitId} AND p."productId" = ${productId}
      AND t."vesselId" IS NOT NULL AND t."vesselId" <> ${vessel.id}`;
  const n = other[0]?.n ?? 0;
  if (n > 0) out.push({ code: "CABIN_PRICES_OTHER_VESSEL", n, message: `มีราคาเคบิน ${n} แถวที่เป็นประเภทเคบินของเรือลำอื่น — ราคาเหล่านี้จะใช้กับเรือลำนี้ไม่ได้` });
  const pub = await tx.$queryRaw<{ n: number }[]>`
    SELECT count(*)::int AS "n" FROM "VesselDeckPlanVersion"
    WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "vesselId" = ${vessel.id} AND "status" = 'PUBLISHED'`;
  if ((pub[0]?.n ?? 0) === 0) out.push({ code: "NO_PUBLISHED_PLAN", message: "เรือลำนี้ยังไม่มีผังเรือที่เผยแพร่ — สร้างทริปไม่ได้จนกว่าจะเผยแพร่ผัง" });
  if (!vessel.resourceId) out.push({ code: "VESSEL_NO_RESOURCE", message: "เรือลำนี้ยังไม่ได้ผูกกับทรัพยากรเรือ — สร้างทริปไม่ได้จนกว่าจะผูก" });
  return out;
}

/**
 * ผูก/เปลี่ยน/ปลดเรือของสินค้า Liveaboard (OWN · DRAFT) — สิทธิ์ trips.product.edit
 * ลำดับ: อ่านสินค้าไม่ล็อก → Vessel ใหม่+เดิม FOR SHARE เรียง id (ชั้น V) → TripProduct FOR UPDATE → อ่านซ้ำ (เรือเดิมเปลี่ยน ⇒ BUSY)
 * ข้อห้าม: ไม่ใช่ LIVEABOARD/OWN/DRAFT ⇒ BAD_STATE · เรือร้าน/หน่วยอื่น ⇒ NOT_FOUND · ARCHIVED ⇒ VESSEL_ARCHIVED · มีรอบอนาคต ⇒ PRODUCT_HAS_DEPARTURES · ค่าเดิม ⇒ ok ไม่เขียน
 */
export async function setProductVessel(ctx: TripCtx, input: unknown, opts?: TripOpts): Promise<ProductVesselResult> {
  const g = await productEditGate(ctx, isRec(input) ? input.unitId : undefined);
  if (isFail(g)) return g;
  const p = setProductVesselInput.safeParse(input);
  if (!p.success) {
    const first = p.error.issues[0];
    return failOf("INVALID_INPUT", first ? `ข้อมูลไม่ถูกต้อง: ${first.path.join(".") || "input"} ${first.message}` : undefined);
  }
  const v = p.data;
  const now = nowOf(opts);
  if (!now) return failOf("INVALID_INPUT", "เวลาไม่ถูกต้อง");
  const head = await unitDb(g).tripProduct.findFirst({ where: { id: v.productId }, select: { vesselId: true } });
  if (!head) return failOf("NOT_FOUND", "ไม่พบสินค้าในหน่วยนี้");
  const lockIds = [...new Set([head.vesselId, v.vesselId].filter((x): x is string => typeof x === "string" && x.length > 0))].sort();
  return inTx<ProductVesselResult>(g, async (tx) => {
    const vessels = new Map<string, VesselRow>();
    for (const id of lockIds) {
      const row = await lockVessel(tx, g, id, "SHARE");
      if (row) vessels.set(id, row);
    }
    const target = v.vesselId ? vessels.get(v.vesselId) : null;
    if (v.vesselId && !target) return failOf("NOT_FOUND", "ไม่พบเรือในหน่วยนี้");
    if (target && target.status !== "ACTIVE") return failOf("VESSEL_ARCHIVED");
    const rows = await tx.$queryRaw<ProductRow[]>`
      SELECT "id", "productType", "sourceKind", "status", "vesselId" FROM "TripProduct"
      WHERE "id" = ${v.productId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}
      FOR UPDATE`;
    const prod = rows[0];
    if (!prod) return failOf("NOT_FOUND", "ไม่พบสินค้าในหน่วยนี้");
    if (prod.vesselId !== head.vesselId) return failOf("BUSY");
    if (prod.productType !== "LIVEABOARD") return failOf("BAD_STATE", "ผูกเรือได้เฉพาะสินค้าประเภท Liveaboard");
    if (prod.sourceKind !== "OWN") return failOf("BAD_STATE", "สินค้าที่ขายต่อจากผู้ให้บริการผูกเรือของร้านไม่ได้");
    if (prod.status !== "DRAFT") return failOf("BAD_STATE", "ผูกหรือเปลี่ยนเรือได้เฉพาะสินค้าที่ยังเป็นฉบับร่าง");
    const warnings = target ? await warningsOf(tx, g, prod.id, target) : [];
    if (prod.vesselId === v.vesselId) return { ok: true as const, productId: prod.id, vesselId: prod.vesselId, warnings };
    const deps = await tx.$queryRaw<{ id: string; total: number }[]>`
      SELECT "id", (count(*) OVER ())::int AS "total" FROM "TripDeparture"
      WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "productId" = ${prod.id}
        AND "status" <> 'CANCELLED' AND "startsAt" > ${now.toISOString()}::timestamp
      ORDER BY "startsAt", "id" LIMIT 50`;
    if (deps.length) {
      const total = deps[0]?.total ?? deps.length;
      return { ...failOf("PRODUCT_HAS_DEPARTURES", `สินค้านี้มีทริปที่ยังไม่ถึง ${total} รอบ — ยกเลิกทริปเหล่านั้นก่อนเปลี่ยนหรือปลดเรือ`), details: { departureIds: deps.map((d) => d.id), total } };
    }
    const n = await tx.tripProduct.updateMany({ where: { id: prod.id, vesselId: prod.vesselId }, data: { vesselId: v.vesselId } });
    if (n.count !== 1) return failOf("BUSY");
    await auditTx(tx, g, "trips.product.vessel", "TripProduct", prod.id, { vesselId: v.vesselId }, { vesselId: prod.vesselId });
    return { ok: true as const, productId: prod.id, vesselId: v.vesselId, warnings };
  });
}
