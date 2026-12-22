// ─────────────────────────────────────────────────────────────
// trips/liveaboard/berth-map.ts — ตัวอ่านผังเตียงของรอบสำหรับจอร้าน (RUN TRIPS L1.4 รอบ a1c · ใบ ledger/trips-briefs/L1.4-current.md §3.11 · §6.1)
//
// loadBerthMapVM  — ผังเตียงของรอบ (หัวรอบ · KPI · ดาดฟ้า→เคบิน→เตียง · hold/ผู้ถือ/ยอดตอนถือ · การจองตามสิทธิ์ · ประเภทคน · เวลาถือ)
// berthAvailability — รูปสาธารณะ (ว่าง/ไม่ว่าง + ประเภท) · ยังไม่ต่อ route (L1.5)
// 🔴 อ่านอย่างเดียว · ไม่ล็อก · ไม่เขียน · tenantDb + "tenantId"/"unitId" ทุกคำสั่ง · งบ ≤ 10 คำสั่งต่อการเรียก ไม่วนต่อเคบิน/เตียง (a1b-m7)
// 🔴 ไม่มีข้อมูลบุคคลของลูกค้า (ชื่อ/เบอร์/อีเมล) — ผู้ถือ = ชื่อพนักงานจาก audit trips.hold.place · เลขจองเฉพาะ opts.canViewBookings (action คิดจาก trips.booking.view)
// 🔴 เวลาหมดของ hold = TripHold.expiresAt เท่านั้น (มติผู้คุมรอบ 3 · ไม่ใช่เวลาของตะกร้า)
// 🔴 L1.4a2 (§4.7 · OQ-A6): เพศต่อเตียง (berth.shareSex) เฉพาะ opts.canViewPassengers (trips.passenger.view) · ผู้ขายอื่นได้อนุพันธ์ระดับเคบิน cabin.share
//    berthAvailability (สาธารณะ) ไม่มีทั้งสองจน L1.5
// ─────────────────────────────────────────────────────────────
import { tenantDb } from "@/lib/core/db";
import { resolveSettings } from "@/lib/core/settings";

type Fail = { ok: false; code: "NOT_FOUND" | "FORBIDDEN" | "VALIDATION"; messageTh: string };
const NF: Fail = { ok: false, code: "NOT_FOUND", messageTh: "ไม่พบทริปนี้ในหน่วยที่เลือก" };
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, max = 200): string | null => (typeof v === "string" && v.length > 0 && v.length <= max ? v : null);
const K_HOLD = "trips.sell.holdMinutes";
const K_SHOP = "trips.sell.shopConfirmHours";
const K_T31 = "trips.pax.cabinSharing"; // TRIPS L1.4a2 ◂
const K_SBS = "trips.pax.cabinShareBySex";
const DEFAULT_TZ = "Asia/Bangkok";

/** TRIPS L1.4a3 ▸ ป้ายขายแยกเตียงของเคบิน (§5.7 · จอ b): free = เตียงหลักขายได้ที่ FREE · state ตามลำดับ WHOLE_ONLY → NOT_READY → NEEDS_SHOP → OPEN (free 0 ไม่มีค่าพิเศษ · A3-m9) ◂ */
export type BerthSaleBerths = { free: number; state: "WHOLE_ONLY" | "NOT_READY" | "NEEDS_SHOP" | "OPEN" };
export type BerthSale = { canWhole: boolean; reason: null | "MAIN_BERTH_BLOCKED" | "TAKEN" | "PARTLY_HELD"; blockedBy?: "PLAN" | "PINNED"; berths: BerthSaleBerths };
export type BerthHoldVM = {
  holdId: string;
  basketId: string | null;
  bookingId: string | null;
  purpose: string;
  expiresAt: string;
  extendable: boolean;
  holdUnitIds: string[];
  heldBy: { userId: string; displayName: string } | null;
  quoted?: { pax: unknown; payableSatang: number };
  /** L1.4a3: เลขจองของ hold ที่ผูกการจอง (รอชำระ) — null เมื่อไม่มีการจองหรือไม่มี canViewBookings */
  bookingCode: string | null;
  /** L1.4a3: เวลาที่ถือ = AuditLog.createdAt ของ trips.hold.place แถวแรก (ทุก hold) · ไม่มีแถว ⇒ null */
  heldAt: string | null;
};
/** TRIPS L1.4a2 ▸ อนุพันธ์การแชร์ระดับเคบิน (OQ-A6 · ไม่มีเพศรายเตียง) — allowedSex = เพศเดียวที่รับได้ (SAME_GENDER + สวิตช์เปิด + ผู้อยู่ทุกคนรู้เพศเดียวกัน) ◂ */
export type CabinShareVM = { mode: string; allowedSex: "M" | "F" | null; needsShop: boolean; why?: "UNKNOWN_SEX" | "SHOP_CONFIRM" | "UNSPECIFIED"; unknownSexOccupants: number | null; switchOn: boolean }; // r1: allowedSex/why/unknownSexOccupants เฉพาะ canViewPassengers
export type BerthVM = {
  unitId: string;
  code: string;
  bedKind: string;
  status: string;
  blockedReason?: "PLAN" | "PINNED";
  hold?: BerthHoldVM;
  booking?: { bookingId: string; code: string; status: string };
  /** L1.4a2: เฉพาะ opts.canViewPassengers */
  shareSex?: string | null;
};
export type CabinVM = {
  cabinId: string;
  code: string;
  cabinTypeId: string;
  cabinTypeName: unknown;
  bedType: string;
  sellPerBerth: boolean;
  layout: unknown;
  nMain: number;
  nExtra: number;
  sale: BerthSale;
  share: CabinShareVM;
  berths: BerthVM[];
};
export type BerthMapVM = {
  header: { departureId: string; productId: string; productTitle: unknown; status: string; localDate: string; startsAt: string; endsAt: string; vesselId: string; vesselCode: string | null; vesselName: unknown; versionId: string; version: number | null; tz: string; homePort: string | null };
  /** L1.4a3 sharedOpen: เคบินขายแยกเตียงที่มีผู้อยู่ (HELD/SOLD) ≥ 1 และเตียงหลัก FREE ≥ 1 · needsShop/allowedSex จาก cabin.share (allowedSex null เมื่อไม่มี canViewPassengers · R7-T7) */
  summary: { total: number; sold: number; held: number; free: number; blocked: number; freeCabins: number; sharedOpen: { cabinId: string; cabinCode: string; freeBerths: number; needsShop: boolean; allowedSex: "M" | "F" | null }[] };
  decks: { deckId: string; name: unknown; sortOrder: number; cabins: CabinVM[] }[];
  paxTypes: { id: string; code: string; label: unknown; countsCapacity: boolean }[];
  holdDurations: { holdMinutes: number | null; shopConfirmHours: number | null };
  can?: { hold: boolean; release: boolean; extend: boolean; confirm: boolean; viewBookings: boolean; viewPassengers: boolean };
};

type ReaderCtx = { tenantId: string; unitId: string; actorKind: string };
function ctxOf(raw: unknown): ReaderCtx | null {
  if (!isRec(raw)) return null;
  const tenantId = str(raw.tenantId), unitId = str(raw.unitId);
  const actor = isRec(raw.actor) ? str(raw.actor.kind, 16) : null;
  return tenantId && unitId && actor ? { tenantId, unitId, actorKind: actor } : null;
}

type DepRow = {
  id: string; productId: string; status: string; localDate: Date; startsAt: Date; endsAt: Date; vesselId: string | null; deckPlanVersionId: string | null;
  productTitle: unknown; productStatus: string; vesselCode: string | null; vesselName: unknown; homePort: string | null; version: number | null; settings: unknown; paxTypes: unknown;
};
type CabinRow = { id: string; code: string; cabinTypeId: string; typeName: unknown; bedType: string; sellPerBerth: boolean; layout: unknown; sortOrder: number; deckId: string; deckName: unknown; deckSort: number };
type UnitRow = { id: string; cabinId: string; status: string; holdId: string | null; bookingItemId: string | null; code: string; bedKind: string; sellable: boolean; shareSex: string | null };

/** คำสั่ง 1: รอบ + สินค้า + เรือ + ผัง + หน่วย (โซนเวลา) + ประเภทคน (json) */
async function depOf(c: ReaderCtx, departureId: string): Promise<DepRow | null> {
  const db = tenantDb({ tenantId: c.tenantId, unitId: c.unitId });
  const rows = await db.$queryRaw<DepRow[]>`
    SELECT d."id", d."productId", d."status", d."localDate", d."startsAt", d."endsAt", d."vesselId", d."deckPlanVersionId",
      p."title" AS "productTitle", p."status" AS "productStatus", v."code" AS "vesselCode", v."name" AS "vesselName", v."homePort" AS "homePort", pv."version" AS "version", bu."settings" AS "settings",
      (SELECT COALESCE(json_agg(json_build_object('id', x."id", 'code', x."code", 'label', x."label", 'countsCapacity', x."countsCapacity") ORDER BY x."sortOrder", x."id"), '[]'::json)
         FROM "TripPaxType" x WHERE x."tenantId" = d."tenantId" AND x."unitId" = d."unitId" AND x."productId" = d."productId" AND x."active") AS "paxTypes"
    FROM "TripDeparture" d
    JOIN "TripProduct" p ON p."id" = d."productId" AND p."tenantId" = d."tenantId" AND p."unitId" = d."unitId"
    JOIN "BusinessUnit" bu ON bu."id" = d."unitId" AND bu."tenantId" = d."tenantId"
    LEFT JOIN "Vessel" v ON v."id" = d."vesselId" AND v."tenantId" = d."tenantId" AND v."unitId" = d."unitId"
    LEFT JOIN "VesselDeckPlanVersion" pv ON pv."id" = d."deckPlanVersionId" AND pv."tenantId" = d."tenantId" AND pv."unitId" = d."unitId"
    WHERE d."id" = ${departureId} AND d."tenantId" = ${c.tenantId} AND d."unitId" = ${c.unitId}`;
  return rows[0] ?? null;
}
/** คำสั่ง 2: เคบินของผังที่รอบชี้ + ดาดฟ้า + ชื่อประเภท */
async function cabinsOf(c: ReaderCtx, versionId: string): Promise<CabinRow[]> {
  return tenantDb({ tenantId: c.tenantId, unitId: c.unitId }).$queryRaw<CabinRow[]>`
    SELECT cb."id", cb."code", cb."cabinTypeId", t."name" AS "typeName", cb."bedType", cb."sellPerBerth", cb."layout", cb."sortOrder",
      dk."id" AS "deckId", dk."name" AS "deckName", dk."sortOrder" AS "deckSort"
    FROM "VesselCabin" cb
    JOIN "VesselDeck" dk ON dk."id" = cb."deckId" AND dk."tenantId" = cb."tenantId" AND dk."unitId" = cb."unitId"
    LEFT JOIN "VesselCabinType" t ON t."id" = cb."cabinTypeId" AND t."tenantId" = cb."tenantId" AND t."unitId" = cb."unitId"
    WHERE cb."tenantId" = ${c.tenantId} AND cb."unitId" = ${c.unitId} AND cb."versionId" = ${versionId}
    ORDER BY dk."sortOrder", dk."id", cb."sortOrder", cb."id"`;
}
/** คำสั่ง 3: แถวเตียงของรอบ + ชนิดเตียง/ปิดขายจากผัง */
async function unitsOf(c: ReaderCtx, departureId: string, versionId: string): Promise<UnitRow[]> {
  return tenantDb({ tenantId: c.tenantId, unitId: c.unitId }).$queryRaw<UnitRow[]>`
    SELECT u."id", u."cabinId", u."status", u."holdId", u."bookingItemId", b."code", b."bedKind", b."sellable", u."shareSex"
    FROM "TripUnit" u
    JOIN "VesselBerth" b ON b."id" = u."berthId" AND b."tenantId" = u."tenantId" AND b."unitId" = u."unitId" AND b."versionId" = ${versionId}
    WHERE u."tenantId" = ${c.tenantId} AND u."unitId" = ${c.unitId} AND u."departureId" = ${departureId}
    ORDER BY u."sortKey", u."id"`;
}

/** สถานะขายทั้งห้องของเคบิน (m-4): เตียงหลักที่ผังเปิดขายต้อง FREE ทั้งหมด · เตียงเสริมไม่นับ · L1.4a3: + berths (ป้ายแยกเตียง §5.7) */
function saleOf(units: readonly UnitRow[], berths: BerthSaleBerths): BerthSale {
  const mains = units.filter((u) => u.bedKind !== "EXTRA" && u.sellable);
  if (!mains.length) return { canWhole: false, reason: "MAIN_BERTH_BLOCKED", blockedBy: "PLAN", berths };
  if (mains.some((u) => u.status === "BLOCKED")) return { canWhole: false, reason: "MAIN_BERTH_BLOCKED", blockedBy: "PINNED", berths };
  const busy = mains.filter((u) => u.status !== "FREE");
  if (!busy.length) return { canWhole: true, reason: null, berths };
  return { canWhole: false, reason: busy.length === mains.length || busy.some((u) => u.status === "SOLD") ? "TAKEN" : "PARTLY_HELD", berths };
}
/** TRIPS L1.4a3 ▸ ป้ายขายแยกเตียง (§5.7): ลำดับ WHOLE_ONLY (sellPerBerth=false) → NOT_READY (SAME_GENDER + สวิตช์ปิด + ไม่มีผู้อยู่ = เหตุ SHARE_NOT_READY) → NEEDS_SHOP → OPEN ◂ */
function berthSaleOf(units: readonly UnitRow[], sellPerBerth: boolean, mode: string, switchOn: boolean, needsShop: boolean): BerthSaleBerths {
  const free = units.filter((u) => u.bedKind !== "EXTRA" && u.sellable && u.status === "FREE").length;
  if (!sellPerBerth) return { free, state: "WHOLE_ONLY" };
  if (mode === "SAME_GENDER" && !switchOn && !units.some((u) => u.status === "HELD" || u.status === "SOLD")) return { free, state: "NOT_READY" };
  return { free, state: needsShop ? "NEEDS_SHOP" : "OPEN" };
}
/** TRIPS L1.4a2 ▸ อนุพันธ์การแชร์ของเคบิน (ตาราง §4.4 ระดับผู้ขาย · ไม่ใช่ผลตัดสินตอนถือ — ตัดสินจริงใต้ 1c) ◂ */
function shareOfCabin(units: readonly UnitRow[], mode: string, switchOn: boolean, canPax: boolean): CabinShareVM {
  const full = shareFullOf(units, mode, switchOn);
  // r1 MINOR 2 (มติผู้คุม 18 ธ.ค.): ผู้ไม่มี trips.passenger.view ได้เฉพาะ mode · switchOn · needsShop (allowedSex/why/จำนวนผู้ไม่ทราบเพศ = อนุพันธ์ของเพศรายคน)
  return canPax ? full : { mode: full.mode, allowedSex: null, needsShop: full.needsShop, unknownSexOccupants: null, switchOn: full.switchOn };
}
function shareFullOf(units: readonly UnitRow[], mode: string, switchOn: boolean): CabinShareVM {
  const occ = units.filter((u) => u.status === "HELD" || u.status === "SOLD");
  const unknown = occ.filter((u) => u.shareSex === null).length;
  if (!occ.length) return { mode, allowedSex: null, needsShop: false, unknownSexOccupants: 0, switchOn };
  if (mode === "SHOP_CONFIRM") return { mode, allowedSex: null, needsShop: true, why: "SHOP_CONFIRM", unknownSexOccupants: unknown, switchOn };
  if (mode !== "SAME_GENDER") return { mode, allowedSex: null, needsShop: false, unknownSexOccupants: unknown, switchOn };
  if (!switchOn) return { mode, allowedSex: null, needsShop: true, why: "UNKNOWN_SEX", unknownSexOccupants: unknown, switchOn };
  const known = new Set(occ.map((u) => u.shareSex).filter((x): x is string => x !== null));
  const allowedSex = unknown === 0 && known.size === 1 && (known.has("M") || known.has("F")) ? (known.has("M") ? "M" : "F") : null;
  const why = unknown > 0 ? ("UNKNOWN_SEX" as const) : known.has("X") ? ("UNSPECIFIED" as const) : undefined;
  return { mode, allowedSex, needsShop: why !== undefined, ...(why ? { why } : {}), unknownSexOccupants: unknown, switchOn };
}

/**
 * ผังเตียงของรอบสำหรับจอร้าน (SN-1/SN-2 ของ qc-trips-l1.4a1c) — ctx = SellCtx ของพนักงาน (action ตรวจสิทธิ์ดูแล้ว) · input { unitId, departureId } ·
 * opts.canViewBookings = ผูกเลขจอง (trips.booking.view) · opts.can = ธงปุ่มที่ action คิด · รอบไม่ใช่เตียง/ไม่พบ/ไม่ใช่หน่วยของ ctx ⇒ NOT_FOUND
 */
export async function loadBerthMapVM(ctx: unknown, input: unknown, opts?: { canViewBookings?: boolean; canViewPassengers?: boolean; can?: BerthMapVM["can"] }): Promise<{ ok: true; value: BerthMapVM } | Fail> {
  const c = ctxOf(ctx);
  if (!c) return NF;
  if (c.actorKind !== "STAFF") return { ok: false, code: "FORBIDDEN", messageTh: "ดูผังเตียงได้เฉพาะพนักงานของร้าน" };
  const unitId = isRec(input) ? str(input.unitId) : null;
  const departureId = isRec(input) ? str(input.departureId) : null;
  if (!unitId || !departureId || unitId !== c.unitId) return NF;
  const d = await depOf(c, departureId);
  if (!d || !d.deckPlanVersionId || !d.vesselId) return NF;
  const versionId = d.deckPlanVersionId;
  const canView = opts?.canViewBookings === true;
  const canPax = opts?.canViewPassengers === true; // L1.4a2: เพศต่อเตียง
  const db = tenantDb({ tenantId: c.tenantId, unitId: c.unitId });
  const now = new Date();
  const [cabins, units, holds, settings] = await Promise.all([
    cabinsOf(c, versionId),
    unitsOf(c, departureId, versionId),
    // คำสั่ง 4: hold ACTIVE ของรอบ + audit ตอนถือ (ผู้ถือ · ยอดตอนถือ) + ชื่อพนักงาน (คำสั่งเดียว)
    // L1.4a3: + เลขจอง (JOIN การจองของ hold · ตั้ง null ในโค้ดเมื่อไม่มี canViewBookings) + เวลาที่ถือ (createdAt ของ audit แถวเดิม) — คำสั่งเดิม
    db.$queryRaw<{ id: string; basketId: string | null; bookingId: string | null; purpose: string; expiresAt: Date; unitIds: string[]; actorId: string | null; after: unknown; heldAt: Date | null; actorName: string | null; bookingCode: string | null }[]>`
      SELECT h."id", h."basketId", h."bookingId", h."purpose", h."expiresAt", h."unitIds", a."actorId", a."after", a."createdAt" AS "heldAt", usr."name" AS "actorName", bk."code" AS "bookingCode"
      FROM "TripHold" h
      LEFT JOIN LATERAL (
        SELECT l."actorId", l."after", l."createdAt" FROM "AuditLog" l
        WHERE l."tenantId" = h."tenantId" AND l."action" = 'trips.hold.place' AND l."targetId" = h."id" ORDER BY l."createdAt" LIMIT 1
      ) a ON true
      LEFT JOIN "User" usr ON usr."id" = a."actorId"
      LEFT JOIN "TripBooking" bk ON bk."id" = h."bookingId" AND bk."tenantId" = h."tenantId" AND bk."unitId" = h."unitId"
      WHERE h."tenantId" = ${c.tenantId} AND h."unitId" = ${c.unitId} AND h."departureId" = ${departureId} AND h."status" = 'ACTIVE'`,
    // คำสั่ง 5–7: เวลาถือ T5 / X2 (ชั้นรอบ → สินค้า → หน่วย) + L1.4a2 T31/สวิตช์ (ชั้นรอบ → เรือ → หน่วย · คำสั่งเดิม)
    resolveSettings({ tenantId: c.tenantId }, [K_HOLD, K_SHOP, K_T31, K_SBS], { unitId: c.unitId, productId: d.productId, departureId, ...(d.vesselId ? { vesselId: d.vesselId } : {}) }, now),
  ]);
  // คำสั่ง 8: การจองของเตียงที่ขาย (เฉพาะผู้มีสิทธิ์ดูการจอง · รันทุกครั้งที่มีสิทธิ์ ⇒ จำนวนคำสั่งไม่ขึ้นกับข้อมูล)
  const itemIds = [...new Set(units.map((u) => u.bookingItemId).filter((x): x is string => !!x))];
  const bookings = canView
    ? await db.$queryRaw<{ itemId: string; bookingId: string; code: string; status: string }[]>`
        SELECT i."id" AS "itemId", b."id" AS "bookingId", b."code", b."status" FROM "TripBookingItem" i
        JOIN "TripBooking" b ON b."id" = i."bookingId" AND b."tenantId" = i."tenantId" AND b."unitId" = i."unitId"
        WHERE i."tenantId" = ${c.tenantId} AND i."unitId" = ${c.unitId} AND i."id" = ANY(${itemIds}::text[])`
    : [];
  const bookingOf = new Map(bookings.map((b) => [b.itemId, b]));
  const holdOf = new Map(
    holds.map((h) => {
      const after = isRec(h.after) ? h.after : {};
      const quoted = after.pax !== undefined && typeof after.payableSatang === "number" ? { pax: after.pax, payableSatang: after.payableSatang } : undefined;
      const vm: BerthHoldVM = {
        holdId: h.id,
        basketId: h.basketId,
        bookingId: canView ? h.bookingId : null,
        purpose: h.purpose,
        expiresAt: new Date(h.expiresAt).toISOString(),
        extendable: h.purpose === "SHOP_CONFIRM" && h.bookingId === null,
        holdUnitIds: [...(h.unitIds ?? [])],
        heldBy: h.actorId ? { userId: h.actorId, displayName: h.actorName ?? "" } : null,
        ...(quoted ? { quoted } : {}),
        bookingCode: canView ? h.bookingCode : null,
        heldAt: h.heldAt ? new Date(h.heldAt).toISOString() : null,
      };
      return [h.id, vm] as [string, BerthHoldVM];
    }),
  );
  const unitsByCabin = new Map<string, UnitRow[]>();
  for (const u of units) unitsByCabin.set(u.cabinId, [...(unitsByCabin.get(u.cabinId) ?? []), u]);
  const decks = new Map<string, BerthMapVM["decks"][number]>();
  let freeCabins = 0;
  const sharedOpen: BerthMapVM["summary"]["sharedOpen"] = [];
  const shareMode = typeof settings[K_T31]?.value === "string" ? String(settings[K_T31]?.value) : "SAME_GENDER";
  const switchOn = settings[K_SBS]?.value === true;
  for (const cb of cabins) {
    const us = unitsByCabin.get(cb.id) ?? [];
    const share = shareOfCabin(us, shareMode, switchOn, canPax);
    const sale = saleOf(us, berthSaleOf(us, cb.sellPerBerth, shareMode, switchOn, share.needsShop));
    if (sale.canWhole) freeCabins++;
    if (cb.sellPerBerth && sale.berths.free > 0 && us.some((u) => u.status === "HELD" || u.status === "SOLD")) {
      sharedOpen.push({ cabinId: cb.id, cabinCode: cb.code, freeBerths: sale.berths.free, needsShop: share.needsShop, allowedSex: share.allowedSex });
    }
    const berths: BerthVM[] = us.map((u) => {
      const h = u.holdId && u.status === "HELD" ? holdOf.get(u.holdId) : undefined;
      const bk = canView && u.status === "SOLD" && u.bookingItemId ? bookingOf.get(u.bookingItemId) : undefined;
      return {
        unitId: u.id,
        code: u.code,
        bedKind: u.bedKind,
        status: u.status,
        ...(u.status === "BLOCKED" ? { blockedReason: u.sellable ? ("PINNED" as const) : ("PLAN" as const) } : {}),
        ...(h ? { hold: h } : {}),
        ...(bk ? { booking: { bookingId: bk.bookingId, code: bk.code, status: bk.status } } : {}),
        ...(canPax ? { shareSex: u.shareSex } : {}),
      };
    });
    const deck = decks.get(cb.deckId) ?? { deckId: cb.deckId, name: cb.deckName, sortOrder: cb.deckSort, cabins: [] };
    deck.cabins.push({
      cabinId: cb.id,
      code: cb.code,
      cabinTypeId: cb.cabinTypeId,
      cabinTypeName: cb.typeName,
      bedType: cb.bedType,
      sellPerBerth: cb.sellPerBerth,
      layout: cb.layout,
      nMain: us.filter((u) => u.bedKind !== "EXTRA").length,
      nExtra: us.filter((u) => u.bedKind === "EXTRA").length,
      sale,
      share,
      berths,
    });
    decks.set(cb.deckId, deck);
  }
  const n = (s: string) => units.filter((u) => u.status === s).length;
  const tzRaw = isRec(d.settings) ? d.settings.timezone : undefined;
  const numOf = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const pax = Array.isArray(d.paxTypes) ? d.paxTypes.filter(isRec) : [];
  const value: BerthMapVM = {
    header: {
      departureId: d.id,
      productId: d.productId,
      productTitle: d.productTitle,
      status: d.status,
      localDate: new Date(d.localDate).toISOString().slice(0, 10),
      startsAt: new Date(d.startsAt).toISOString(),
      endsAt: new Date(d.endsAt).toISOString(),
      vesselId: d.vesselId,
      vesselCode: d.vesselCode,
      vesselName: d.vesselName,
      versionId,
      version: d.version,
      tz: typeof tzRaw === "string" && tzRaw.trim() ? tzRaw.trim() : DEFAULT_TZ,
      homePort: d.homePort ?? null,
    },
    summary: { total: units.length, sold: n("SOLD"), held: n("HELD"), free: n("FREE"), blocked: n("BLOCKED"), freeCabins, sharedOpen },
    decks: [...decks.values()],
    paxTypes: pax.map((p) => ({ id: String(p.id), code: String(p.code), label: p.label, countsCapacity: p.countsCapacity === true })),
    holdDurations: { holdMinutes: numOf(settings[K_HOLD]?.value), shopConfirmHours: numOf(settings[K_SHOP]?.value) },
    ...(opts?.can ? { can: opts.can } : {}),
  };
  return { ok: true, value };
}

export type BerthAvailability = {
  departureId: string;
  cabins: { cabinId: string; code: string; cabinTypeId: string; cabinTypeName: unknown; sellPerBerth: boolean; berths: { unitId: string; code: string; bedKind: string; available: boolean; sellable: boolean /* TRIPS L1.5a2 ▸ M8: ผังเปิดขายเตียงนี้ (VesselBerth.sellable) ◂ */ }[] }[];
};
/**
 * รูปสาธารณะของที่ว่างระดับเตียง (§3.11) — ว่าง/ไม่ว่าง + ประเภท + sellPerBerth · ไม่มี hold/การจอง/ผู้ถือ · ผู้กระทำ PUBLIC/AGENT เห็นเฉพาะสินค้า ACTIVE
 * ยังไม่ต่อ route (L1.5) · ≤ 3 คำสั่ง
 */
export async function berthAvailability(ctx: unknown, input: unknown): Promise<{ ok: true; value: BerthAvailability } | Fail> {
  const c = ctxOf(ctx);
  if (!c) return NF;
  const departureId = isRec(input) ? str(input.departureId) : null;
  if (!departureId) return NF;
  const d = await depOf(c, departureId);
  if (!d || !d.deckPlanVersionId) return NF;
  if (c.actorKind !== "STAFF" && c.actorKind !== "SYSTEM" && d.productStatus !== "ACTIVE") return NF;
  const [cabins, units] = await Promise.all([cabinsOf(c, d.deckPlanVersionId), unitsOf(c, departureId, d.deckPlanVersionId)]);
  const byCabin = new Map<string, UnitRow[]>();
  for (const u of units) byCabin.set(u.cabinId, [...(byCabin.get(u.cabinId) ?? []), u]);
  return {
    ok: true,
    value: {
      departureId: d.id,
      cabins: cabins.map((cb) => ({
        cabinId: cb.id,
        code: cb.code,
        cabinTypeId: cb.cabinTypeId,
        cabinTypeName: cb.typeName,
        sellPerBerth: cb.sellPerBerth,
        berths: (byCabin.get(cb.id) ?? []).map((u) => ({ unitId: u.id, code: u.code, bedKind: u.bedKind, available: u.status === "FREE", sellable: u.sellable === true })),
      })),
    },
  };
}
