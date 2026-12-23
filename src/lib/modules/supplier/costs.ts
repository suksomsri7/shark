// ─────────────────────────────────────────────────────────────
// supplier/costs.ts — ต้นทุนของสินค้าผู้ให้บริการ: ดู (get) · ตั้งแบบแทนทั้งชุด (set) · RUN TRIPS S1.1 a2 · ระดับเต็ม (เงิน)
// ใบ ledger/trips-briefs/S1.1-current.md §2 · สัญญาข้อสอบ ledger/wo-notes/trips-S1.1a2-oracle.md §3–§5 · ⚖️ OQ283
// แบบแผน: (ctx, input: unknown, opts?) → { ok: true, … } | { ok: false, code, message, row? } ไม่ throw ผลธุรกิจ
// 🔴 ห้าม import โมดูล trips (CC :106 · F-1) — อ่าน TripProduct/TripOption/TripPaxType/TripPrice ตรงด้วย SQL ใส่ tenantId + unitId ทุกคำสั่ง
// 🔴 สิทธิ์แคบ supplierCostAccessOf (trips.* ไม่นับ) · ด่านสิทธิ์มาก่อนตรวจแถว · ผู้ไม่มีสิทธิ์ไม่เห็นตัวเลขใด ๆ · audit ไม่มีตัวเลขเงิน/bp
// 🔴 ธุรกรรมของตัวเอง (ไม่ใช้ runTx ของ a1 ที่แปลง 23505 ทุกตัวเป็น CODE_TAKEN): 23505 ⇒ COST_OVERLAP · 40P01/40001 ลองซ้ำ 1 ครั้ง ⇒ BUSY
// ล็อก (ลำดับเดียวกับ trips setProductSupplier): อ่าน supplierId → TripSupplier FOR SHARE → TripProduct FOR UPDATE → อ่าน supplierId ซ้ำ ไม่ตรง ⇒ STATE_CONFLICT
// ─────────────────────────────────────────────────────────────
import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import { canAccessUnit, type MembershipCtx } from "@/lib/core/rbac";
import {
  GET_SUPPLIER_COSTS,
  SET_SUPPLIER_COSTS,
  normalizeSupplierCostRows,
  supplierCostAccessOf,
  supplierCostAuditOf,
  supplierCostContentOf,
  supplierCostFail,
  supplierCostOverlapRow,
  supplierCostUnitOf,
  supplierCostYearMax,
  type NormalizedSupplierCostRow,
  type SupplierCostExample,
  type SupplierCostFail,
  type SupplierCostMode,
  type SupplierCostRowDTO,
  type SupplierCostsView,
  type SupplierSaleCosts,
} from "./costs-core";

type Tx = Prisma.TransactionClient;
type Ctx = { tenantId: string; actorUserId: string };
type Opts = { now?: Date };
type Res<T extends object> = Promise<({ ok: true } & T) | SupplierCostFail>;
const TX_OPTS = { maxWait: 20_000, timeout: 30_000 } as const;
const nowOf = (opts?: Opts): Date => (opts?.now instanceof Date && Number.isFinite(opts.now.getTime()) ? opts.now : new Date());
const isFail = (x: unknown): x is SupplierCostFail => typeof x === "object" && x !== null && (x as { ok?: unknown }).ok === false;
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

// ═══════════════ ด่าน (สมาชิกภาพสด → หน่วย TRIPS ที่เข้าได้ → สิทธิ์ต้นทุนแคบ) — แบบ suppliers.ts gate ═══════════════
const CTX = z.object({ tenantId: z.string().min(1).max(100), actorUserId: z.string().min(1).max(100) });
const UNIT_REF = z.object({ unitId: z.string().min(1).max(100) });
type Gate = { tenantId: string; unitId: string; actorUserId: string; canEdit: boolean; db: ReturnType<typeof tenantDb> };

async function gate(ctx: unknown, input: unknown, level: "view" | "edit"): Promise<Gate | SupplierCostFail> {
  const c = CTX.safeParse(ctx);
  if (!c.success) return supplierCostFail("NOT_FOUND");
  const u = UNIT_REF.safeParse(input);
  if (!u.success) return supplierCostFail("INVALID_INPUT");
  const { tenantId, actorUserId } = c.data;
  const tdb = tenantDb({ tenantId });
  const mem = await tdb.membership.findFirst({ where: { tenantId, userId: actorUserId, acceptedAt: { not: null } }, select: { role: true, unitAccess: true, permissions: true } });
  if (!mem) return supplierCostFail("NOT_FOUND");
  const m: MembershipCtx = {
    role: mem.role,
    unitAccess: Array.isArray(mem.unitAccess) ? mem.unitAccess.filter((x): x is string => typeof x === "string") : [],
    permissions: isRec(mem.permissions) ? mem.permissions : {},
  };
  const unit = await tdb.businessUnit.findFirst({ where: { id: u.data.unitId, tenantId, status: "ACTIVE" }, select: { id: true, type: true } });
  if (!unit || !canAccessUnit(m, unit.id)) return supplierCostFail("NOT_FOUND");
  if (unit.type !== "TRIPS") return supplierCostFail("UNIT_NOT_TRIPS");
  const acc = supplierCostAccessOf({ role: m.role, unitAccess: m.unitAccess, permissions: m.permissions as Record<string, unknown> }, unit.id);
  if (level === "edit" ? !acc.edit : !acc.view) return supplierCostFail("FORBIDDEN");
  return { tenantId, unitId: unit.id, actorUserId, canEdit: acc.edit, db: tenantDb({ tenantId, unitId: unit.id }) };
}

// ═══════════════ อ่านแถว ═══════════════
type DbCost = { id: string; optionId: string | null; paxTypeId: string | null; mode: string; valueMinor: number | null; valueBp: number | null; currency: string; travelFrom: string | null; travelTo: string | null };
type Q = Pick<Tx, "$queryRaw">;
type Scope = Pick<Gate, "tenantId" | "unitId">;
async function costRowsOf(db: Q, g: Scope, productId: string, supplierId: string): Promise<DbCost[]> {
  const rows = await db.$queryRaw<DbCost[]>`
    SELECT id, "optionId", "paxTypeId", mode, "valueMinor", "valueBp", currency,
      to_char("travelFrom", 'YYYY-MM-DD') AS "travelFrom", to_char("travelTo", 'YYYY-MM-DD') AS "travelTo"
    FROM "TripSupplierCost"
    WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "productId" = ${productId} AND "supplierId" = ${supplierId}
    ORDER BY "paxTypeId" NULLS FIRST, "optionId" NULLS FIRST, "travelFrom" NULLS FIRST, id`;
  return rows.map((r) => ({ ...r, valueMinor: r.valueMinor === null ? null : Number(r.valueMinor), valueBp: r.valueBp === null ? null : Number(r.valueBp) }));
}
/** DTO: pctToShopBp = 10000 − bp ต้นทุน · ไม่มีคีย์ valueBp (ข้อพบ 9) */
const dtoOf = (r: DbCost): SupplierCostRowDTO => ({
  id: r.id,
  optionId: r.optionId,
  paxTypeId: r.paxTypeId,
  mode: r.mode as SupplierCostMode,
  valueMinor: r.mode === "NET" ? r.valueMinor : null,
  pctToShopBp: r.mode === "PCT_OF_RETAIL" && r.valueBp !== null ? 10_000 - r.valueBp : null,
  currency: r.currency,
  travelFrom: r.travelFrom,
  travelTo: r.travelTo,
});
const normOf = (r: DbCost): NormalizedSupplierCostRow => ({ optionId: r.optionId, paxTypeId: r.paxTypeId, mode: r.mode as SupplierCostMode, valueMinor: r.valueMinor, valueBp: r.valueBp, travelFrom: r.travelFrom, travelTo: r.travelTo, currency: r.currency });
/** กุญแจชุด = sha256 hex 32 ตัวแรกของ [supplierId, แถวเรียงตาม id] (ชุดเปลี่ยน ⇒ id ใหม่ ⇒ กุญแจใหม่ · ไม่มี ABA) */
function keyOf(supplierId: string, rows: readonly DbCost[]): string {
  const sorted = [...rows].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).map((r) => [r.id, r.optionId, r.paxTypeId, r.mode, r.valueMinor, r.valueBp, r.currency, r.travelFrom, r.travelTo]);
  return createHash("sha256").update(JSON.stringify([supplierId, sorted])).digest("hex").slice(0, 32);
}

type ProductRow = { id: string; status: string; sourceKind: string; supplierId: string | null; currency: string };
async function productOf(db: Q, g: Gate, productId: string, lock: boolean): Promise<ProductRow | null> {
  const rows = lock
    ? await db.$queryRaw<ProductRow[]>`
        SELECT id, status, "sourceKind", "supplierId", currency FROM "TripProduct"
        WHERE id = ${productId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} FOR UPDATE`
    : await db.$queryRaw<ProductRow[]>`
        SELECT id, status, "sourceKind", "supplierId", currency FROM "TripProduct"
        WHERE id = ${productId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`;
  return rows[0] ?? null;
}

// ═══════════════ ดู ═══════════════
/** ต้นทุนของสินค้า + รายการตัวเลือก/ประเภทคน + ตัวอย่าง "ขาย ฿X · ทุน ฿Y · ร้านได้ ฿Z" ต่อแถว (จอ b2) — ต้องมีสิทธิ์ดูต้นทุน */
export async function getSupplierCosts(ctx: Ctx, input: unknown, opts?: Opts): Res<SupplierCostsView> {
  const g = await gate(ctx, input, "view");
  if (isFail(g)) return g;
  const p = GET_SUPPLIER_COSTS.safeParse(input);
  if (!p.success) return supplierCostFail("INVALID_INPUT");
  const db = g.db as unknown as Q;
  const prod = await productOf(db, g, p.data.productId, false);
  if (!prod) return supplierCostFail("NOT_FOUND");
  if (prod.sourceKind !== "SUPPLIER" || prod.supplierId === null) return supplierCostFail("BAD_STATE");
  const supplierId = prod.supplierId;
  const sup = await db.$queryRaw<{ status: string }[]>`SELECT status FROM "TripSupplier" WHERE id = ${supplierId} AND "tenantId" = ${g.tenantId}`;
  const rows = await costRowsOf(db, g, prod.id, supplierId);
  const options = await db.$queryRaw<{ id: string; name: unknown; active: boolean }[]>`
    SELECT id, name, active FROM "TripOption" WHERE "productId" = ${prod.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} ORDER BY "sortOrder", id`;
  const paxTypes = await db.$queryRaw<{ id: string; code: string; label: unknown }[]>`
    SELECT id, code, label FROM "TripPaxType" WHERE "productId" = ${prod.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} ORDER BY "sortOrder", id`;
  // ราคาปลีกพื้นฐาน: แถวที่ไม่มีฤดู/รอบ/เคบิน/วันในสัปดาห์/ช่วงจอง/ช่วงเดินทาง · สกุลสินค้า
  const prices = await db.$queryRaw<{ id: string; optionId: string | null; paxTypeId: string | null; amountMinor: number; priority: number }[]>`
    SELECT id, "optionId", "paxTypeId", "amountMinor", priority FROM "TripPrice"
    WHERE "productId" = ${prod.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND currency = ${prod.currency}
      AND "seasonId" IS NULL AND "departureId" IS NULL AND "cabinTypeId" IS NULL AND "weekdayMask" IS NULL
      AND "bookFrom" IS NULL AND "bookTo" IS NULL AND "travelFrom" IS NULL AND "travelTo" IS NULL
    ORDER BY priority DESC, id`;
  const adultId = paxTypes.find((x) => x.code === "ADULT")?.id ?? null;
  const retailOf = (optionId: string | null, paxTypeId: string | null): number | null => {
    const pax = paxTypeId ?? adultId;
    if (pax === null) return null;
    const hit = (optionId !== null ? prices.find((x) => x.paxTypeId === pax && x.optionId === optionId) : undefined) ?? prices.find((x) => x.paxTypeId === pax && x.optionId === null);
    return hit ? Number(hit.amountMinor) : null;
  };
  const dtos = rows.map(dtoOf);
  const examples: SupplierCostExample[] = dtos.map((r) => {
    const retail = retailOf(r.optionId, r.paxTypeId);
    // r1 M1: แถวสกุลไม่ตรงสินค้า (สินค้าเปลี่ยนสกุลหลังตั้งต้นทุน) ⇒ ไม่คิดตัวอย่าง (ห้ามเอาสตางค์ไปคิดเป็นเซนต์)
    const cost = r.currency === prod.currency ? supplierCostUnitOf(r, retail) : null;
    return { rowId: r.id, retailUnitMinor: retail, costUnitMinor: cost, shopGetsUnitMinor: retail !== null && cost !== null ? retail - cost : null };
  });
  return {
    ok: true,
    productId: prod.id,
    supplierId,
    supplierStatus: sup[0]?.status ?? "ARCHIVED",
    currency: prod.currency,
    key: keyOf(supplierId, rows),
    travelYearMax: supplierCostYearMax(nowOf(opts)),
    canEdit: g.canEdit,
    rows: dtos,
    options: options.map((o) => ({ id: o.id, name: o.name, active: o.active })),
    paxTypes: paxTypes.map((x) => ({ id: x.id, code: x.code, label: x.label })),
    examples,
  };
}

// TRIPS S1.2a1 ▸ ตัวอ่านทุนตอนขาย (ใบ ledger/trips-briefs/S1.2-current.md §2.4) ◂
/**
 * 🔴 ภายในเท่านั้น — ไม่มีด่านสิทธิ์ (ผู้ขาย/ลูกค้าที่กดจองไม่มีสิทธิ์ต้นทุน แต่ระบบต้องจดทุน) · ห้ามเรียกจาก src/app · src/components · src/lib/actions · ห้ามส่งผลถึงจอ/audit/log
 * รับ client หรือ tx ของผู้เรียก (อ่านอย่างเดียว ไม่ล็อก) · null = ไม่ใช่สินค้าผู้ให้บริการ/ร้านอื่น/หน่วยอื่น/ไม่พบผู้ให้บริการ — ผู้เรียกที่รู้ว่าเป็น SUPPLIER ต้องถือว่าขายไม่ได้
 * ไม่คืนชื่อ/ช่องติดต่อ/valueBp · status ให้ผู้เรียกปฏิเสธผู้ให้บริการที่เก็บแล้ว
 */
export async function supplierCostRowsForSale(db: Q, ref: { tenantId: string; unitId: string; productId: string }): Promise<SupplierSaleCosts | null> {
  const head = await db.$queryRaw<Omit<SupplierSaleCosts, "costsKey" | "rows">[]>`
    SELECT s.id AS "supplierId", s."payeeType", s."sellerRole", s."vatRegistered", s.status
    FROM "TripProduct" p JOIN "TripSupplier" s ON s.id = p."supplierId" AND s."tenantId" = p."tenantId"
    WHERE p.id = ${ref.productId} AND p."tenantId" = ${ref.tenantId} AND p."unitId" = ${ref.unitId} AND p."sourceKind" = 'SUPPLIER'`;
  const h = head[0];
  if (!h) return null;
  const rows = await costRowsOf(db, ref, ref.productId, h.supplierId);
  return { supplierId: h.supplierId, payeeType: h.payeeType, sellerRole: h.sellerRole, vatRegistered: h.vatRegistered, status: h.status, costsKey: keyOf(h.supplierId, rows), rows: rows.map(dtoOf) };
}
// ◂ TRIPS S1.2a1

// ═══════════════ ธุรกรรม ═══════════════
const errCodes = (e: unknown): string => {
  const out: string[] = [];
  const seen = new Set<unknown>();
  const stack: unknown[] = [e];
  while (stack.length && out.length < 50) {
    const cur = stack.pop();
    if (!cur || typeof cur !== "object" || seen.has(cur)) continue;
    seen.add(cur);
    for (const [k, v] of Object.entries(cur as Record<string, unknown>)) {
      if (typeof v === "string" && (k === "code" || k === "originalCode" || k === "message")) out.push(v);
      else if (v && typeof v === "object") stack.push(v);
    }
  }
  if (e instanceof Error) out.push(e.message);
  return out.join(" ");
};
const isRetryable = (e: unknown): boolean => {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2034") return true;
  return /40P01|40001|deadlock|could not serialize/i.test(errCodes(e));
};
const isUnique = (e: unknown): boolean => {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return true;
  return /\b23505\b|P2002|Unique constraint/i.test(errCodes(e));
};
/** ผลธุรกิจที่ต้อง rollback (ไม่มีในรอบนี้ — ทุกการตรวจเกิดก่อนเขียน) ใช้ return · ข้อผิดฐาน: 23505 ⇒ COST_OVERLAP (ยิงพร้อมกัน) · 40P01/40001 ⇒ ซ้ำ 1 ครั้ง ⇒ BUSY */
async function costTx<T>(g: Gate, fn: (tx: Tx) => Promise<T>): Promise<T | SupplierCostFail> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await g.db.$transaction(async (t) => fn(t as unknown as Tx), TX_OPTS);
    } catch (e) {
      if (isUnique(e)) return supplierCostFail("COST_OVERLAP");
      if (!isRetryable(e)) throw e;
      if (attempt >= 1) return supplierCostFail("BUSY");
    }
  }
}

const dayOf = (ymd: string | null): Date | null => (ymd === null ? null : new Date(`${ymd}T00:00:00.000Z`));

// ═══════════════ ตั้ง (แทนทั้งชุด) ═══════════════
/**
 * แทนชุดต้นทุนทั้งหมดของ (สินค้า, ผู้ให้บริการปัจจุบัน) ในธุรกรรมเดียว — ต้องมีสิทธิ์แก้ต้นทุน
 * ลำดับตรวจ: ctx/หน่วย → สิทธิ์ → รูปอินพุต → สินค้า → ผู้ให้บริการ (ARCHIVED + ชุดไม่ว่าง ⇒ SUPPLIER_ARCHIVED · ชุดว่างทำได้) → สกุลที่ผู้ส่งเห็น (CURRENCY_MISMATCH) → แถว → เนื้อหาเท่าเดิม (ok applied:false) → กุญแจ
 */
export async function setSupplierCosts(ctx: Ctx, input: unknown, opts?: Opts): Res<{ applied: boolean; key: string; rows: SupplierCostRowDTO[] }> {
  const g = await gate(ctx, input, "edit");
  if (isFail(g)) return g;
  const parsed = SET_SUPPLIER_COSTS.safeParse(input);
  if (!parsed.success) return supplierCostFail("INVALID_INPUT");
  const p = parsed.data;
  return costTx(g, async (tx) => {
    // 1) อ่าน supplierId (ไม่ล็อก) — ต้องรู้ก่อนล็อกผู้ให้บริการ
    const first = await productOf(tx, g, p.productId, false);
    if (!first) return supplierCostFail("NOT_FOUND");
    if (first.sourceKind !== "SUPPLIER" || first.supplierId === null || first.status === "ARCHIVED") return supplierCostFail("BAD_STATE");
    // 2) ผู้ให้บริการ FOR SHARE (ชนกับ archiveSupplier FOR UPDATE) → 3) สินค้า FOR UPDATE → อ่านซ้ำ
    const sup = await tx.$queryRaw<{ id: string; status: string }[]>`
      SELECT id, status FROM "TripSupplier" WHERE id = ${first.supplierId} AND "tenantId" = ${g.tenantId} FOR SHARE`;
    if (!sup[0]) return supplierCostFail("NOT_FOUND");
    const prod = await productOf(tx, g, p.productId, true);
    if (!prod) return supplierCostFail("NOT_FOUND");
    if (prod.sourceKind !== "SUPPLIER" || prod.supplierId === null || prod.status === "ARCHIVED") return supplierCostFail("BAD_STATE");
    if (prod.supplierId !== first.supplierId) return supplierCostFail("STATE_CONFLICT");
    const supplierId = prod.supplierId;
    if (sup[0].status !== "ACTIVE" && p.rows.length > 0) return supplierCostFail("SUPPLIER_ARCHIVED");
    // 4) แถว
    // S1.1c M1: ผู้ส่งเห็นสกุลอื่น (สินค้าเปลี่ยนสกุลหลังเปิดจอ · รวมชุดว่าง) ⇒ ไม่เขียน — "800 USD" ห้ามกลายเป็น "800 THB"
    if (p.currency !== undefined && p.currency !== prod.currency) return supplierCostFail("CURRENCY_MISMATCH");
    const n = normalizeSupplierCostRows(p.rows, prod.currency, supplierCostYearMax(nowOf(opts)));
    if (isFail(n)) return n;
    const want = n.rows;
    const optIds = [...new Set(want.map((r) => r.optionId).filter((x): x is string => x !== null))];
    const paxIds = [...new Set(want.map((r) => r.paxTypeId).filter((x): x is string => x !== null))];
    const okOpt = new Set(
      optIds.length
        ? (await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "TripOption" WHERE id = ANY(${optIds}::text[]) AND "productId" = ${prod.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`).map((r) => r.id)
        : [],
    );
    const okPax = new Set(
      paxIds.length
        ? (await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "TripPaxType" WHERE id = ANY(${paxIds}::text[]) AND "productId" = ${prod.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`).map((r) => r.id)
        : [],
    );
    const badRef = want.findIndex((r) => (r.optionId !== null && !okOpt.has(r.optionId)) || (r.paxTypeId !== null && !okPax.has(r.paxTypeId)));
    if (badRef >= 0) return supplierCostFail("NOT_FOUND", badRef);
    const overlap = supplierCostOverlapRow(want);
    if (overlap !== null) return supplierCostFail("COST_OVERLAP", overlap);
    // 5) เนื้อหาเท่าเดิม ⇒ ok ไม่เขียน ไม่ audit (ไม่สนลำดับ · ไม่สนกุญแจ) · 6) กุญแจ
    const cur = await costRowsOf(tx, g, prod.id, supplierId);
    const curKey = keyOf(supplierId, cur);
    if (supplierCostContentOf(cur.map(normOf)) === supplierCostContentOf(want)) return { ok: true as const, applied: false, key: curKey, rows: cur.map(dtoOf) };
    if (p.expectedKey !== curKey) return supplierCostFail("STATE_CONFLICT");
    // 7) แทนทั้งชุด (ลบ → ใส่) ในธุรกรรมนี้ · 23505 จากผู้อื่นที่ใส่พร้อมกัน ⇒ ทั้งธุรกรรม rollback ⇒ COST_OVERLAP
    await tx.$executeRaw`DELETE FROM "TripSupplierCost" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "productId" = ${prod.id} AND "supplierId" = ${supplierId}`;
    if (want.length) {
      await tx.tripSupplierCost.createMany({
        data: want.map((r) => ({
          tenantId: g.tenantId,
          unitId: g.unitId,
          supplierId,
          productId: prod.id,
          optionId: r.optionId,
          paxTypeId: r.paxTypeId,
          mode: r.mode,
          valueMinor: r.valueMinor,
          valueBp: r.valueBp,
          currency: prod.currency,
          travelFrom: dayOf(r.travelFrom),
          travelTo: dayOf(r.travelTo),
        })),
      });
    }
    const after = await costRowsOf(tx, g, prod.id, supplierId);
    await tx.auditLog.create({
      data: {
        tenantId: g.tenantId,
        unitId: g.unitId,
        actorType: "USER",
        actorId: g.actorUserId,
        action: "trips.supplier.costs.set",
        targetType: "TripProduct",
        targetId: prod.id,
        before: supplierCostAuditOf(cur) as Prisma.InputJsonValue,
        after: supplierCostAuditOf(after) as Prisma.InputJsonValue,
      },
    });
    return { ok: true as const, applied: true, key: keyOf(supplierId, after), rows: after.map(dtoOf) };
  });
}
