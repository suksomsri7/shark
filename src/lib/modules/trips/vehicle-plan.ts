// ─────────────────────────────────────────────────────────────
// trips/vehicle-plan.ts — แผนรถของรอบ (RUN TRIPS T1.4b รอบ a · ใบ §2 §2.1 §4 §5 + มติผู้คุมรอบ 1–3 · ไม่มีจอในรอบนี้)
//   loadVehiclePlanVM (ตัวแก้ · อ่านอย่างเดียว) · saveVehiclePlan (บันทึกทั้งแผนครั้งเดียว · CAS · คีย์กันซ้ำ) · loadDriverSheetVM (ใบคนขับต่อคัน)
//   scrubPickupStopsOfBookingInTx (ลบตาม PDPA · MJ-8 — pdpa.ts เรียกในธุรกรรมของการลบ)
// ด่าน: zod strict (INVALID_INPUT + path) → หน่วย (NOT_FOUND/UNIT_NOT_TRIPS) → สิทธิ์ (FORBIDDEN) → รอบของหน่วยนี้ (NOT_FOUND)
//   ดู = trips.departure.view ∧ trips.passenger.view · บันทึก = + trips.departure.edit (ตรวจในบริการ · B-m10) · ไม่มีคีย์สิทธิ์ใหม่ (OQ-B2)
// 🔴 ลำดับล็อกของการบันทึก (ใบ §2.1 + MJ-3): advisory 'trips.runs'(รอบ) → แถวรอบ FOR UPDATE (ทุกครั้ง · ตรวจสถานะหลังล็อก) → TripResource FOR SHARE เรียง id → TripResourceUse
//    ไม่มีเส้นใดถือแถวรอบแล้วขอ advisory นี้ · ไม่ล็อก TripBooking (อ่านเฉย ๆ) · T1.5 ที่ต้องรู้สถานะแผนต้องขอ advisory นี้ก่อนแถวรอบ (B-m11)
// 🔴 id รถคงเดิมตลอดอายุแผน (UPDATE ไม่ใช่ลบ-สร้าง · MJ-1) · ทุก UPDATE/DELETE มี departureId ใน WHERE + ตรวจจำนวนแถว
// 🔴 audit ไม่มีชื่อโรงแรม/หมายเหตุ/ชื่อคนขับ/ปลายทาง/ชื่อผู้จอง (จำนวน/id เท่านั้น) · ตัวแก้/ใบคนขับไม่มีเบอร์ · เลขเอกสาร · สุขภาพ · เงิน
// SQL ดิบ: ข้อความคำสั่งมาจากค่าคงที่ในไฟล์นี้ · ค่าทุกตัวผูกเป็นพารามิเตอร์
// ─────────────────────────────────────────────────────────────
import { randomBytes, createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import { listBriefsByIds } from "@/lib/modules/party";
import { typedBookerOf } from "./booking-view-core";
import { hhmm, normalizeTimezone, utcToLocal } from "./departures-core";
import { MANIFEST_BOOKING_STATUSES, TRIPS_MANIFEST_BOOKING_CAP, parseRunStops, type RunStop } from "./manifest-core";
import { reminderWindow } from "./notify-core";
import { pickupZoneFromRow, type PickupZoneDTO } from "./pickup-core";
import { tripsFail, tripsUnitGate, type TripsScreenCtx, type TripsUnitGate } from "./pickup";
import { assignUseTx, auditTx, findClash, lockDeparture, pgCodeOf, unitDb, type Gate, type Tx } from "./resources";
import {
  VEHICLE_KINDS,
  VEHICLE_RUNS_MAX,
  changedFacts,
  factsOfRuns,
  pathText,
  planRequestCanon,
  proposeStops,
  saveVehiclePlanSchema,
  selfDefaultOf,
  stopOut,
  type Proposal,
  type VehiclePlanErrorCode,
  type VehiclePlanParsed,
  type VehiclePlanReason,
} from "./vehicle-plan-core";

type Opts = { now?: Date };
export type VehiclePlanFail = {
  ok: false;
  code: VehiclePlanErrorCode;
  message: string;
  reason?: VehiclePlanReason;
  path?: string;
  /** RESOURCE_CLASH: รถที่ชน + รอบที่ชน (12c §5 ข้อ 6) */
  resourceId?: string;
  clash?: { localDate: string; productTitle: string; timeText: string };
};
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isFail = (x: unknown): x is VehiclePlanFail => isRec(x) && x.ok === false;
const CTL_RE = /[\u0000-\u001f\u007f]/;
const ID = z.string().min(1).max(128).refine((s) => !CTL_RE.test(s));
const nowOf = (opts?: Opts): Date | null => {
  const n = opts?.now;
  if (n === undefined) return new Date();
  return n instanceof Date && Number.isFinite(n.getTime()) ? n : null;
};

const DEP_VIEW = "trips.departure.view";
const PAX_VIEW = "trips.passenger.view";
const DEP_EDIT = "trips.departure.edit";
const A_SAVED = "trips.runs.saved";
const A_ASSIGN = "trips.resource.assign";
const M_STATUSES: string[] = [...MANIFEST_BOOKING_STATUSES];
const VAN_KINDS: string[] = [...VEHICLE_KINDS];
/** ทรัพยากรรถของหน่วยที่อ่านสูงสุด (รายการเลือกรถของตัวแก้) */
const VAN_CAP = 200;
/** โซนรับส่งของหน่วยที่อ่านสูงสุด (รวมที่ปิด — ใช้แสดงชื่อโซนของการจองเก่า) */
const ZONE_CAP = 200;

const MSG: Record<string, string> = {
  INVALID_INPUT: "ข้อมูลแผนรถยังไม่ถูกต้อง — ตรวจช่องที่แจ้งแล้วลองอีกครั้ง",
  STALE: "มีคนบันทึกแผนรถของรอบนี้ไปก่อนแล้ว — โหลดใหม่แล้วแก้อีกครั้ง",
  BAD_STATE: "รอบนี้ยกเลิกหรือปิดทริปแล้ว แก้แผนรถไม่ได้",
  RESOURCE_KIND: "เลือกได้เฉพาะรถของหน่วยนี้ (รถตู้หรือรถอื่น)",
  RESOURCE_INACTIVE: "รถคันนี้ถูกปิดใช้ — เอาออกจากแผนก่อนบันทึก",
  DUPLICATE_RUN: "รถคันเดียวกันอยู่ในแผนมากกว่าหนึ่งครั้ง",
  RESOURCE_CLASH: "รถคันนี้ถูกใช้กับรอบอื่นในเวลาเดียวกันแล้ว — เลือกรถคันอื่น",
  FORBIDDEN: "บัญชีนี้ยังไม่ได้รับสิทธิ์ทำรายการนี้ — ติดต่อเจ้าของร้านหรือผู้จัดการเพื่อขอสิทธิ์",
  NOT_FOUND: "ไม่พบรายการนี้ในหน่วยที่เลือก",
  BUSY: "ระบบไม่ว่างชั่วคราว — ลองอีกครั้ง",
};
const REASON_MSG: Record<VehiclePlanReason, string> = {
  UNKNOWN_RUN: "รถในแผนไม่ใช่รถของรอบนี้ — โหลดใหม่แล้วแก้อีกครั้ง",
  RUN_RESOURCE_CHANGED: "เปลี่ยนรถของคันเดิมไม่ได้ — เอาคันเดิมออกแล้วเพิ่มรถคันใหม่",
  UNKNOWN_BOOKING: "มีการจองที่ไม่ใช่ของหน่วยนี้อยู่ในแผน",
  DUPLICATE_STOP: "การจองเดียวกันอยู่ในแผนมากกว่าหนึ่งที่",
  PICKUP_AFTER_DEPART: "เวลารับต้องไม่หลังเวลาออกของรอบ (รับวันก่อนให้ใส่เวลาเช้าของวันเดินทาง)",
  IDEMPOTENCY_MISMATCH: "คำขอนี้ถูกส่งไปแล้วด้วยเนื้อหาอื่น — โหลดใหม่แล้วบันทึกอีกครั้ง",
};
function fail(code: VehiclePlanErrorCode, extra?: Omit<VehiclePlanFail, "ok" | "code" | "message">, message?: string): VehiclePlanFail {
  const m = message ?? (extra?.reason ? REASON_MSG[extra.reason] : undefined) ?? MSG[code] ?? tripsFail(code).message;
  return { ok: false, code, message: m, ...(extra ?? {}) };
}
const invalid = (reason: VehiclePlanReason, path?: string) => fail("INVALID_INPUT", { reason, ...(path ? { path } : {}) });

// ═══════════════ ธุรกรรม ═══════════════
class Abort extends Error {
  constructor(readonly fail: VehiclePlanFail) {
    super(fail.code);
  }
}
const abort = (f: VehiclePlanFail): never => {
  throw new Abort(f);
};
const TX_OPTS = { maxWait: 15_000, timeout: 60_000 } as const;
/** ธุรกรรมของหน่วย · ผลพลาดทางธุรกิจ = abort (ย้อนทั้ง tx) · deadlock/serialization ลองใหม่ 1 ครั้ง แล้ว BUSY */
async function runTx<T>(g: Gate, fn: (tx: Tx) => Promise<T>): Promise<T | VehiclePlanFail> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await unitDb(g).$transaction((t) => fn(t as unknown as Tx), TX_OPTS);
    } catch (e) {
      if (e instanceof Abort) return e.fail;
      const code = pgCodeOf(e);
      if ((code === "40P01" || code === "40001") && attempt === 0) continue;
      if (code === "40P01" || code === "40001" || code === "TX_TIMEOUT") return fail("BUSY");
      throw e;
    }
  }
}
/** คลาส advisory ของแผนรถต่อรอบ (คีย์ใหม่ของใบนี้) */
async function lockRunsTx(tx: Tx, departureId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('trips.runs'), hashtext(${departureId}))`;
}

// ═══════════════ ด่าน + รอบ ═══════════════
type Entered = { ug: TripsUnitGate; g: Gate; dep: { id: string; productId: string; localDate: string; startsAt: Date; endsAt: Date; status: string }; departTime: string; tz: string };
async function enter(ctx: TripsScreenCtx, unitId: string, departureId: string, need: readonly string[]): Promise<Entered | VehiclePlanFail> {
  const ug = await tripsUnitGate(ctx, { unitId });
  if ("ok" in ug) return fail(ug.code as VehiclePlanErrorCode);
  if (!need.every((a) => ug.can(a))) return fail("FORBIDDEN");
  const [unit, dep] = await Promise.all([
    tenantDb({ tenantId: ug.tenantId }).businessUnit.findFirst({ where: { id: ug.unitId, tenantId: ug.tenantId }, select: { settings: true } }),
    ug.db.tripDeparture.findFirst({ where: { tenantId: ug.tenantId, unitId: ug.unitId, id: departureId }, select: { id: true, productId: true, localDate: true, startsAt: true, endsAt: true, status: true } }),
  ]);
  if (!dep) return fail("NOT_FOUND");
  const tz = normalizeTimezone(isRec(unit?.settings) ? unit.settings.timezone : null);
  const g: Gate = { tenantId: ug.tenantId, unitId: ug.unitId, tz, actorId: ug.actorUserId, actorType: "USER" };
  return {
    ug,
    g,
    dep: { ...dep, localDate: new Date(dep.localDate).toISOString().slice(0, 10) },
    departTime: hhmm(utcToLocal(tz, new Date(dep.startsAt)).minutes),
    tz,
  };
}
function timeTextOf(tz: string, startsAt: Date, endsAt: Date): string {
  const s = utcToLocal(tz, new Date(startsAt));
  const e = utcToLocal(tz, new Date(endsAt));
  const days = Math.round((Date.parse(`${e.ymd}T00:00:00.000Z`) - Date.parse(`${s.ymd}T00:00:00.000Z`)) / 86_400_000);
  return `${hhmm(s.minutes)}–${hhmm(e.minutes)}${days > 0 ? ` (+${days})` : ""}`;
}
const meetingTextOf = (mp: unknown): string | null => {
  const t = isRec(mp) && isRec(mp.text) ? mp.text.th : null;
  return typeof t === "string" && t.trim() ? t.trim() : null;
};
function reminderOf(e: Entered, now: Date): { windowFrom: string; started: boolean } {
  const from = reminderWindow(e.dep.localDate, e.tz).from;
  return { windowFrom: from.toISOString(), started: now.getTime() >= from.getTime() };
}

// ═══════════════ การจองของรอบ (ชุด M) ═══════════════
type MBooking = { id: string; code: string; createdAt: Date; bookerName: string | null; seats: number; pax: { label: string; qty: number }[]; zoneId: string | null; hint: string | null };
type MRow = { id: string; code: string; createdAt: Date; piiPurgedAt: Date | null; bookerPartyId: string | null; typedBooker: unknown; pickupZoneId: string | null; pickupRef: string | null };
/** การจองของรอบที่ขึ้นใบรายชื่อ (เพดาน TRIPS_MANIFEST_BOOKING_CAP · ไม่มีเบอร์/เอกสาร/สุขภาพ/เงิน) */
async function bookingsOfM(ug: TripsUnitGate, departureId: string, productId: string): Promise<MBooking[]> {
  const rows = await ug.db.$queryRawUnsafe<MRow[]>(
    `SELECT b."id", b."code", b."createdAt", b."piiPurgedAt", b."bookerPartyId", b."policySnapshot"->'booker' AS "typedBooker", b."pickupZoneId",
       (SELECT l->>'itemRef' FROM jsonb_array_elements(CASE WHEN jsonb_typeof(b."policySnapshot"->'lines') = 'array' THEN b."policySnapshot"->'lines' ELSE '[]'::jsonb END) l
         WHERE l->>'itemRef' LIKE 'pickup:%' LIMIT 1) AS "pickupRef"
     FROM "TripBooking" b WHERE b."tenantId" = $1 AND b."unitId" = $2 AND b."departureId" = $3 AND b."status" = ANY($4::text[])
     ORDER BY b."code" ASC, b."id" ASC LIMIT $5::int`,
    ug.tenantId,
    ug.unitId,
    departureId,
    M_STATUSES,
    TRIPS_MANIFEST_BOOKING_CAP,
  );
  const ids = rows.map((r) => r.id);
  const partyIds = [...new Set(rows.filter((r) => r.piiPurgedAt === null && r.bookerPartyId).map((r) => String(r.bookerPartyId)))];
  const [items, paxTypes, hints, briefs] = await Promise.all([
    ids.length
      ? ug.db.$queryRawUnsafe<{ bookingId: string; paxTypeId: string | null; qty: number }[]>(
          `SELECT i."bookingId", i."paxTypeId", sum(i."qty")::int AS "qty" FROM "TripBookingItem" i
           WHERE i."tenantId" = $1 AND i."unitId" = $2 AND i."bookingId" = ANY($3::text[]) AND i."active" = true AND i."kind" = 'SEAT'
           GROUP BY i."bookingId", i."paxTypeId"`,
          ug.tenantId,
          ug.unitId,
          ids,
        )
      : Promise.resolve([]),
    ug.db.tripPaxType.findMany({ where: { tenantId: ug.tenantId, unitId: ug.unitId, productId }, orderBy: [{ sortOrder: "asc" }, { code: "asc" }], take: 100, select: { id: true, label: true, sortOrder: true, code: true } }),
    ids.length
      ? ug.db.$queryRawUnsafe<{ bookingId: string; hint: string }[]>(
          `SELECT DISTINCT ON (p."bookingId") p."bookingId", btrim(p."answers"->'fields'->>'pickupHotel') AS "hint" FROM "TripPassenger" p
           WHERE p."tenantId" = $1 AND p."unitId" = $2 AND p."bookingId" = ANY($3::text[]) AND jsonb_typeof(p."answers"->'fields'->'pickupHotel') = 'string'
             AND btrim(p."answers"->'fields'->>'pickupHotel') <> ''
           ORDER BY p."bookingId", p."createdAt" ASC, p."id" ASC`,
          ug.tenantId,
          ug.unitId,
          ids,
        )
      : Promise.resolve([]),
    listBriefsByIds(ug.tenantId, partyIds),
  ]);
  const ptOf = new Map(paxTypes.map((p) => [p.id, p]));
  const nameOf = new Map(briefs.map((p) => [p.id, p.name]));
  const hintOf = new Map(hints.map((h) => [h.bookingId, h.hint.slice(0, 200)]));
  const itemsOf = new Map<string, { paxTypeId: string | null; qty: number }[]>();
  for (const it of items) itemsOf.set(it.bookingId, [...(itemsOf.get(it.bookingId) ?? []), it]);
  return rows.map((r) => {
    const its = (itemsOf.get(r.id) ?? []).sort((x, y) => (ptOf.get(x.paxTypeId ?? "")?.sortOrder ?? 0) - (ptOf.get(y.paxTypeId ?? "")?.sortOrder ?? 0) || String(x.paxTypeId).localeCompare(String(y.paxTypeId)));
    const label = (id: string | null) => {
      const l = ptOf.get(id ?? "")?.label;
      return isRec(l) && typeof l.th === "string" ? l.th : (ptOf.get(id ?? "")?.code ?? "");
    };
    const purged = r.piiPurgedAt !== null;
    return {
      id: r.id,
      code: r.code,
      createdAt: r.createdAt,
      bookerName: purged ? null : (typedBookerOf(r.typedBooker)?.name ?? (r.bookerPartyId ? (nameOf.get(r.bookerPartyId) ?? null) : null)),
      seats: its.reduce((n, x) => n + x.qty, 0),
      pax: its.map((x) => ({ label: label(x.paxTypeId), qty: x.qty })),
      zoneId: r.pickupZoneId ?? (r.pickupRef ? r.pickupRef.slice("pickup:".length) || null : null),
      hint: purged ? null : (hintOf.get(r.id) ?? null),
    };
  });
}
async function zonesOf(ug: TripsUnitGate): Promise<PickupZoneDTO[]> {
  const rows = await ug.db.tripPickupZone.findMany({
    where: { tenantId: ug.tenantId, unitId: ug.unitId },
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    take: ZONE_CAP,
    select: { id: true, unitId: true, name: true, pickupOffsetMin: true, surchargeSatang: true, polygon: true, sortOrder: true },
  });
  return rows.map(pickupZoneFromRow);
}

// ═══════════════ แผนปัจจุบัน (คำสั่งเดียว = สแนปช็อตเดียว · MJ-4) ═══════════════
type PlanSnap = {
  plan: { version: number; selfStops: unknown; updatedAt: string; updatedById: string } | null;
  runs: { id: string; resourceId: string; stops: unknown; driverName: string | null; endPlace: string | null; endTime: string | null; createdAt: string }[];
};
/** แถวแผน + รถทุกคันของรอบ ในคำสั่ง SQL เดียว (read committed = สแนปช็อตเดียวต่อคำสั่ง ⇒ version กับรถมาจากจังหวะเดียวกันเสมอ) */
async function planSnapOf(db: TripsUnitGate["db"], tenantId: string, unitId: string, departureId: string): Promise<PlanSnap> {
  const rows = await db.$queryRawUnsafe<{ plan: PlanSnap["plan"]; runs: PlanSnap["runs"] | null }[]>(
    `SELECT
       (SELECT json_build_object('version', p."version", 'selfStops', p."selfStops", 'updatedAt', to_char(p."updatedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'updatedById', p."updatedById")
          FROM "TripPickupPlan" p WHERE p."tenantId" = $1 AND p."unitId" = $2 AND p."departureId" = $3 LIMIT 1) AS "plan",
       (SELECT json_agg(json_build_object('id', r."id", 'resourceId', r."resourceId", 'stops', r."stops", 'driverName', r."driverName", 'endPlace', r."endPlace", 'endTime', r."endTime",
                 'createdAt', to_char(r."createdAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) ORDER BY r."createdAt", r."id")
          FROM (SELECT * FROM "TripVehicleRun" WHERE "tenantId" = $1 AND "unitId" = $2 AND "departureId" = $3 ORDER BY "createdAt", "id" LIMIT $4::int) r) AS "runs"`,
    tenantId,
    unitId,
    departureId,
    VEHICLE_RUNS_MAX,
  );
  return { plan: rows[0]?.plan ?? null, runs: rows[0]?.runs ?? [] };
}

// ═══════════════ ตัวโหลดตัวแก้ (N-4 · 12c §5) ═══════════════
export type VehiclePlanVM = {
  version: number;
  plan: { version: number; savedAt: string | null; savedByName: string | null };
  departure: { localDate: string; departTime: string; status: string };
  vans: { id: string; name: string; seats: number | null; assigned: boolean }[];
  runs: { id: string; resourceId: string; vehicleName: string | null; seats: number | null; driverName: string | null; endPlace: string | null; endTime: string | null; stops: RunStop[]; people: number; over: boolean; assigned: boolean; active: boolean }[];
  self: RunStop[];
  unassigned: { bookingId: string; code: string; bookerName: string | null; seats: number; hint: string | null; zoneId: string | null; createdAt: string }[];
  stale: { runId: string | null; bookingId: string }[];
  defaults: { stops: Proposal[]; self: { time: string; place: string } };
  reminder: { windowFrom: string; started: boolean };
  bookings: Record<string, { code: string; bookerName: string | null; seats: number; pax: { label: string; qty: number }[]; zoneId: string | null; zoneLabel: string | null; hint: string | null }>;
};
const LOAD_IN = z.strictObject({ unitId: ID, departureId: ID });
export async function loadVehiclePlanVM(ctx: TripsScreenCtx, input: unknown, opts?: Opts): Promise<{ ok: true; vm: VehiclePlanVM } | VehiclePlanFail> {
  const p = LOAD_IN.safeParse(input);
  if (!p.success) return fail("INVALID_INPUT", { path: pathText(p.error.issues[0]?.path ?? []) });
  const now = nowOf(opts);
  if (!now) return fail("INVALID_INPUT");
  const e = await enter(ctx, p.data.unitId, p.data.departureId, [DEP_VIEW, PAX_VIEW]);
  if (isFail(e)) return e;
  const { ug, dep } = e;
  const scope = { tenantId: ug.tenantId, unitId: ug.unitId };
  const [snap, bookings, zones, product, vansRaw, uses] = await Promise.all([
    planSnapOf(ug.db, ug.tenantId, ug.unitId, dep.id),
    bookingsOfM(ug, dep.id, dep.productId),
    zonesOf(ug),
    ug.db.tripProduct.findFirst({ where: { ...scope, id: dep.productId }, select: { meetingPoint: true } }),
    ug.db.tripResource.findMany({ where: { ...scope, kind: { in: VAN_KINDS }, active: true }, orderBy: [{ name: "asc" }, { id: "asc" }], take: VAN_CAP, select: { id: true, name: true, seats: true } }),
    ug.db.tripResourceUse.findMany({ where: { ...scope, departureId: dep.id, active: true }, take: 500, select: { resourceId: true } }),
  ]);
  const runResIds = [...new Set(snap.runs.map((r) => r.resourceId))];
  const [runRes, saver] = await Promise.all([
    runResIds.length ? ug.db.tripResource.findMany({ where: { ...scope, id: { in: runResIds } }, take: VEHICLE_RUNS_MAX, select: { id: true, name: true, seats: true, active: true } }) : Promise.resolve([]),
    snap.plan?.updatedById ? ug.db.membership.findFirst({ where: { tenantId: ug.tenantId, userId: snap.plan.updatedById }, select: { user: { select: { name: true } } } }) : Promise.resolve(null),
  ]);
  const used = new Set(uses.map((u) => u.resourceId));
  const resOf = new Map(runRes.map((r) => [r.id, r]));
  const bOf = new Map(bookings.map((b) => [b.id, b]));
  const zoneOf = new Map(zones.map((z1) => [z1.id, z1]));
  // จุดใช้ได้ = การจองใน M ที่ยังไม่อยู่ในรถก่อนหน้า (RUN ชนะ SELF · B-m3) · ที่เหลือ = จุดค้าง (ส่งใน stale เท่านั้น · MJ-2)
  const placed = new Set<string>();
  const stale: VehiclePlanVM["stale"] = [];
  const runs = snap.runs.map((r) => {
    const stops: RunStop[] = [];
    for (const s of parseRunStops(r.stops)) {
      if (bOf.has(s.bookingId) && !placed.has(s.bookingId)) {
        placed.add(s.bookingId);
        stops.push(s);
      } else stale.push({ runId: r.id, bookingId: s.bookingId });
    }
    const res = resOf.get(r.resourceId);
    const people = stops.reduce((n, s) => n + (bOf.get(s.bookingId)?.seats ?? 0), 0);
    const seats = res?.seats ?? null;
    return { id: r.id, resourceId: r.resourceId, vehicleName: res?.name ?? null, seats, driverName: r.driverName, endPlace: r.endPlace, endTime: r.endTime, stops, people, over: seats !== null && people > seats, assigned: used.has(r.resourceId), active: res?.active === true };
  });
  const self: RunStop[] = [];
  for (const s of parseRunStops(snap.plan?.selfStops)) {
    if (bOf.has(s.bookingId) && !placed.has(s.bookingId)) {
      placed.add(s.bookingId);
      self.push(s);
    } else stale.push({ runId: null, bookingId: s.bookingId });
  }
  const meetingPoint = meetingTextOf(product?.meetingPoint);
  const vm: VehiclePlanVM = {
    version: snap.plan?.version ?? 0,
    plan: { version: snap.plan?.version ?? 0, savedAt: snap.plan?.updatedAt ?? null, savedByName: saver?.user?.name ?? null },
    departure: { localDate: dep.localDate, departTime: e.departTime, status: dep.status },
    vans: vansRaw.map((v) => ({ id: v.id, name: v.name, seats: v.seats, assigned: used.has(v.id) })),
    runs,
    self,
    unassigned: bookings.filter((b) => !placed.has(b.id)).map((b) => ({ bookingId: b.id, code: b.code, bookerName: b.bookerName, seats: b.seats, hint: b.hint, zoneId: b.zoneId, createdAt: new Date(b.createdAt).toISOString() })),
    stale,
    defaults: {
      stops: proposeStops({ departTime: e.departTime, meetingPoint, zones, bookings: bookings.map((b) => ({ bookingId: b.id, code: b.code, zoneId: b.zoneId, hint: b.hint })) }),
      self: selfDefaultOf({ departTime: e.departTime, meetingPoint, zones }),
    },
    reminder: reminderOf(e, now),
    bookings: Object.fromEntries(
      bookings.map((b) => [b.id, { code: b.code, bookerName: b.bookerName, seats: b.seats, pax: b.pax, zoneId: b.zoneId, zoneLabel: b.zoneId ? (zoneOf.get(b.zoneId)?.name.th ?? null) : null, hint: b.hint }]),
    ),
  };
  return { ok: true, vm };
}

// ═══════════════ บันทึกทั้งแผน (ใบ §2.1 + MJ-1 MJ-2 MJ-3 MJ-5 · B-m5 B-m6 B-m7 · มติรอบ 3) ═══════════════
export type VehiclePlanWarnings = { SEAT_OVER: { runId: string; people: number; seats: number }[]; DROPPED_STALE: number; AFTER_REMINDER?: { changed: number } };
export type VehiclePlanSaved = { ok: true; version: number; replayed: boolean; warnings: VehiclePlanWarnings };
const EMPTY_WARN = (): VehiclePlanWarnings => ({ SEAT_OVER: [], DROPPED_STALE: 0 });
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const newRunId = () => `tvr_${randomBytes(12).toString("hex")}`;
const newPlanId = () => `tpp_${randomBytes(12).toString("hex")}`;

export async function saveVehiclePlan(ctx: TripsScreenCtx, input: unknown, opts?: Opts): Promise<VehiclePlanSaved | VehiclePlanFail> {
  const p = saveVehiclePlanSchema.safeParse(input);
  if (!p.success) return fail("INVALID_INPUT", { path: pathText(p.error.issues[0]?.path ?? []) });
  const v: VehiclePlanParsed = p.data;
  const now = nowOf(opts);
  if (!now) return fail("INVALID_INPUT");
  const e = await enter(ctx, v.unitId, v.departureId, [DEP_VIEW, PAX_VIEW, DEP_EDIT]);
  if (isFail(e)) return e;
  const { g } = e;
  const hash = sha(planRequestCanon(v));

  // ── ตรวจที่ไม่ต้องอ่านฐาน: รถซ้ำในแผน (DUPLICATE_RUN) · การจองซ้ำ (DUPLICATE_STOP) ──
  const seenRes = new Set<string>();
  for (const r of v.runs) {
    if (seenRes.has(r.resourceId)) return fail("DUPLICATE_RUN");
    seenRes.add(r.resourceId);
  }
  const seenB = new Set<string>();
  const allStops: { bookingId: string; time: string; path: string }[] = [];
  v.runs.forEach((r, i) => r.stops.forEach((s, j) => allStops.push({ bookingId: s.bookingId, time: s.time, path: `runs[${i}].stops[${j}]` })));
  v.self.forEach((s, j) => allStops.push({ bookingId: s.bookingId, time: s.time, path: `self[${j}]` }));
  for (const s of allStops) {
    if (seenB.has(s.bookingId)) return invalid("DUPLICATE_STOP", `${s.path}.bookingId`);
    seenB.add(s.bookingId);
  }

  const r = await runTx(g, async (tx): Promise<VehiclePlanSaved> => {
    // ① advisory ของแผนรถของรอบ (ก่อนแถวรอบเสมอ)
    await lockRunsTx(tx, e.dep.id);
    // ② แถวแผน → คีย์กันซ้ำ → CAS
    const planRows = await tx.$queryRaw<{ id: string; version: number; lastIdemKey: string | null; lastIdemHash: string | null }[]>`
      SELECT "id", "version", "lastIdemKey", "lastIdemHash" FROM "TripPickupPlan" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ${e.dep.id} LIMIT 1`;
    const plan = planRows[0] ?? null;
    if (plan && plan.lastIdemKey === v.idempotencyKey) {
      if (plan.lastIdemHash === hash) return { ok: true, version: plan.version, replayed: true, warnings: EMPTY_WARN() };
      return abort(invalid("IDEMPOTENCY_MISMATCH", "idempotencyKey"));
    }
    if ((plan?.version ?? 0) !== v.expectedVersion) return abort(fail("STALE"));
    // ③ แถวรอบ (ล็อกทุกครั้ง · ตัดสินสถานะจากแถวที่ล็อก · MJ-3)
    const dep = await lockDeparture(tx, g, e.dep.id);
    if (!dep) return abort(fail("NOT_FOUND"));
    if (dep.status === "CANCELLED") return abort(fail("BAD_STATE"));
    if (await closedTripOf(tx, g, dep.id)) return abort(fail("BAD_STATE"));
    const departTime = hhmm(utcToLocal(g.tz, new Date(dep.startsAt)).minutes);
    // ④ รถเดิมของรอบ: id ต้องเป็นรถของรอบนี้ · ห้ามเปลี่ยนรถบน id เดิม · รถที่มีแถวแล้วต้องส่ง id (มติรอบ 3 ข้อ 3)
    const existing = await tx.$queryRaw<{ id: string; resourceId: string; stops: unknown; createdAt: Date }[]>`
      SELECT "id", "resourceId", "stops", "createdAt" FROM "TripVehicleRun" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ${dep.id} ORDER BY "createdAt", "id"`;
    const exById = new Map(existing.map((x) => [x.id, x]));
    const keptIds = new Set<string>();
    for (const [i, run] of v.runs.entries()) {
      if (run.id === undefined) continue;
      const ex = exById.get(run.id);
      if (!ex || keptIds.has(run.id)) return abort(invalid("UNKNOWN_RUN", `runs[${i}].id`));
      if (ex.resourceId !== run.resourceId) return abort(invalid("RUN_RESOURCE_CHANGED", `runs[${i}].resourceId`));
      keptIds.add(run.id);
    }
    for (const run of v.runs) if (run.id === undefined && existing.some((x) => x.resourceId === run.resourceId)) return abort(fail("DUPLICATE_RUN", { resourceId: run.resourceId }));
    // ⑤ รถ = ทรัพยากรของหน่วย ชนิด VAN|OTHER ที่เปิดใช้ (ล็อก FOR SHARE เรียง id — กันปิดใช้แทรก)
    const resIds = [...seenRes].sort();
    const res = resIds.length
      ? await tx.$queryRaw<{ id: string; kind: string; active: boolean; seats: number | null }[]>`
          SELECT "id", "kind", "active", "seats" FROM "TripResource" WHERE "id" = ANY(${resIds}::text[]) AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} ORDER BY "id" FOR SHARE`
      : [];
    const resOf = new Map(res.map((x) => [x.id, x]));
    for (const [i, run] of v.runs.entries()) {
      const x = resOf.get(run.resourceId);
      if (!x) return abort(fail("NOT_FOUND", { path: `runs[${i}].resourceId` }, "ไม่พบรถคันนี้ในหน่วย"));
      if (!VAN_KINDS.includes(x.kind)) return abort(fail("RESOURCE_KIND", { path: `runs[${i}].resourceId` }));
      if (!x.active) return abort(fail("RESOURCE_INACTIVE", { path: `runs[${i}].resourceId`, resourceId: x.id }));
    }
    // ⑥ การจอง: ไม่อยู่ใน (ร้าน, หน่วย) ⇒ UNKNOWN_BOOKING · รอบอื่น/สถานะไม่ขึ้นรถ ⇒ ทิ้ง + นับ (MJ-2) · เวลารับหลังเวลาออก ⇒ PICKUP_AFTER_DEPART (B-m7)
    const bIds = [...seenB];
    const bk = bIds.length
      ? await tx.$queryRaw<{ id: string; departureId: string; status: string }[]>`
          SELECT "id", "departureId", "status" FROM "TripBooking" WHERE "id" = ANY(${bIds}::text[]) AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`
      : [];
    const bkOf = new Map(bk.map((x) => [x.id, x]));
    for (const s of allStops) if (!bkOf.has(s.bookingId)) return abort(invalid("UNKNOWN_BOOKING", `${s.path}.bookingId`));
    for (const s of allStops) if (s.time > departTime) return abort(invalid("PICKUP_AFTER_DEPART", `${s.path}.time`));
    const live = (id: string) => {
      const x = bkOf.get(id);
      return !!x && x.departureId === dep.id && M_STATUSES.includes(x.status);
    };
    const dropped = allStops.filter((s) => !live(s.bookingId)).length;
    const runsOut = v.runs.map((run) => ({ ...run, stops: run.stops.map(stopOut).filter((s) => live(s.bookingId)) }));
    const selfOut = v.self.map(stopOut).filter((s) => live(s.bookingId));
    // ⑦ มอบรถที่ยังไม่ถูกมอบให้รอบ (ชน ⇒ RESOURCE_CLASH + รอบที่ชน · ไม่เขียนอะไร) + audit trips.resource.assign ต่อคัน (B-m6)
    const usesNow = resIds.length
      ? await tx.$queryRaw<{ resourceId: string }[]>`
          SELECT DISTINCT "resourceId" FROM "TripResourceUse" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ${dep.id} AND "active" AND "resourceId" = ANY(${resIds}::text[])`
      : [];
    const usedSet = new Set(usesNow.map((u) => u.resourceId));
    for (const rid of resIds) {
      if (usedSet.has(rid)) continue;
      const a = await assignUseTx(tx, g, dep, rid);
      if (!a.ok) {
        if (a.code === "RESOURCE_CLASH") {
          const c = await findClash(tx, g, rid, dep.startsAt, dep.endsAt, dep.id);
          return abort(fail("RESOURCE_CLASH", { resourceId: rid, ...(c ? { clash: { localDate: c.localDate, productTitle: c.title ?? "", timeText: timeTextOf(g.tz, c.startsAt, c.endsAt) } } : {}) }));
        }
        return abort(fail(a.code === "NOT_FOUND" || a.code === "RESOURCE_INACTIVE" ? (a.code as VehiclePlanErrorCode) : "BUSY"));
      }
      await auditTx(tx, g, A_ASSIGN, "TripDeparture", dep.id, { resourceId: rid, useId: a.useId, via: "RUNS" });
    }
    // ⑧ เขียนรถ: ลบคันที่หาย → แก้คันที่มี id (id/createdAt เดิม) → เพิ่มคันใหม่
    const removed = existing.filter((x) => !keptIds.has(x.id)).map((x) => x.id);
    if (removed.length) {
      const n = await tx.$executeRaw`DELETE FROM "TripVehicleRun" WHERE "id" = ANY(${removed}::text[]) AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ${dep.id}`;
      if (n !== removed.length) return abort(fail("STALE"));
    }
    const nowIso = now.toISOString();
    const createdIds: string[] = [];
    for (const run of runsOut) {
      const stops = JSON.stringify(run.stops);
      if (run.id) {
        const n = await tx.$executeRaw`
          UPDATE "TripVehicleRun" SET "stops" = ${stops}::jsonb, "driverName" = ${run.driverName ?? null}, "endPlace" = ${run.endPlace ?? null}, "endTime" = ${run.endTime ?? null}, "updatedAt" = ${nowIso}::timestamp
          WHERE "id" = ${run.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ${dep.id} AND "resourceId" = ${run.resourceId}`;
        if (n !== 1) return abort(fail("STALE"));
        createdIds.push(run.id);
      } else {
        const id = newRunId();
        await tx.$executeRaw`
          INSERT INTO "TripVehicleRun" ("id", "tenantId", "unitId", "departureId", "resourceId", "stops", "driverName", "endPlace", "endTime", "createdAt", "updatedAt")
          VALUES (${id}, ${g.tenantId}, ${g.unitId}, ${dep.id}, ${run.resourceId}, ${stops}::jsonb, ${run.driverName ?? null}, ${run.endPlace ?? null}, ${run.endTime ?? null}, ${nowIso}::timestamp, ${nowIso}::timestamp)`;
        createdIds.push(id);
      }
    }
    // ⑨ แถวแผน: version + 1 (CAS ซ้ำใต้ advisory)
    const version = (plan?.version ?? 0) + 1;
    const selfJson = JSON.stringify(selfOut);
    if (plan) {
      const n = await tx.$executeRaw`
        UPDATE "TripPickupPlan" SET "version" = ${version}, "selfStops" = ${selfJson}::jsonb, "lastIdemKey" = ${v.idempotencyKey}, "lastIdemHash" = ${hash}, "updatedById" = ${g.actorId ?? ""}, "updatedAt" = ${nowIso}::timestamp
        WHERE "id" = ${plan.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "version" = ${plan.version}`;
      if (n !== 1) return abort(fail("STALE"));
    } else {
      await tx.$executeRaw`
        INSERT INTO "TripPickupPlan" ("id", "tenantId", "unitId", "departureId", "version", "selfStops", "lastIdemKey", "lastIdemHash", "updatedById", "createdAt", "updatedAt")
        VALUES (${newPlanId()}, ${g.tenantId}, ${g.unitId}, ${dep.id}, ${version}, ${selfJson}::jsonb, ${v.idempotencyKey}, ${hash}, ${g.actorId ?? ""}, ${nowIso}::timestamp, ${nowIso}::timestamp)`;
    }
    // ⑩ คำเตือน: ที่นั่งเกิน (รถที่ไม่ตั้งที่นั่ง ⇒ ไม่เตือน) · จุดค้างที่ทิ้ง · แก้หลังข้อความเตือนออกแล้ว (MJ-5 · มติรอบ 3 ข้อ 4)
    const liveIds = [...new Set([...runsOut.flatMap((x) => x.stops.map((s) => s.bookingId)), ...selfOut.map((s) => s.bookingId)])];
    const seatRows = liveIds.length
      ? await tx.$queryRaw<{ bookingId: string; n: number }[]>`
          SELECT "bookingId", sum("qty")::int AS "n" FROM "TripBookingItem" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "bookingId" = ANY(${liveIds}::text[]) AND "active" AND "kind" = 'SEAT' GROUP BY "bookingId"`
      : [];
    const seatsOf = new Map(seatRows.map((x) => [x.bookingId, x.n]));
    const warnings = EMPTY_WARN();
    runsOut.forEach((run, i) => {
      const seats = resOf.get(run.resourceId)?.seats ?? null;
      const people = run.stops.reduce((n, s) => n + (seatsOf.get(s.bookingId) ?? 0), 0);
      if (seats !== null && people > seats) warnings.SEAT_OVER.push({ runId: createdIds[i], people, seats });
    });
    warnings.DROPPED_STALE = dropped;
    const rem = reminderWindow(dep.localDate, g.tz).from;
    let afterReminder: number | null = null;
    if (now.getTime() >= rem.getTime()) {
      const before = factsOfRuns(existing.map((x) => ({ id: x.id, createdAt: new Date(x.createdAt), stops: parseRunStops(x.stops) })));
      const after = factsOfRuns(runsOut.map((x, i) => ({ id: createdIds[i], createdAt: exById.get(createdIds[i])?.createdAt ?? now, stops: x.stops })));
      const valid = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "TripBooking" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ${dep.id} AND "status" = ANY(${M_STATUSES}::text[])`;
      afterReminder = changedFacts(before, after, new Set(valid.map((x) => x.id)));
      warnings.AFTER_REMINDER = { changed: afterReminder };
    }
    // ⑪ audit 1 แถว — จำนวน/id เท่านั้น (ไม่มีสถานที่ · หมายเหตุ · ชื่อคนขับ · ชื่อผู้จอง)
    await auditTx(tx, g, A_SAVED, "TripDeparture", dep.id, {
      departureId: dep.id,
      version,
      runs: runsOut.length,
      stops: runsOut.reduce((n, x) => n + x.stops.length, 0),
      self: selfOut.length,
      removedRuns: removed.length,
      droppedStale: dropped,
      afterReminder,
    });
    return { ok: true, version, replayed: false, warnings };
  });
  return r;
}

/** ปิดทริปแล้ว (ตาราง TripDepartureClose ของ T1.5 — ยังไม่มีตารางในฐาน ⇒ ไม่ปิด) · อ่านใต้ล็อกแถวรอบ (B-m11) */
async function closedTripOf(tx: Tx, g: Gate, departureId: string): Promise<boolean> {
  const t = await tx.$queryRaw<{ ok: boolean }[]>`SELECT to_regclass('"TripDepartureClose"') IS NOT NULL AS "ok"`;
  if (!t[0]?.ok) return false;
  const rows = await tx.$queryRawUnsafe<{ n: number }[]>(`SELECT count(*)::int AS "n" FROM "TripDepartureClose" WHERE "tenantId" = $1 AND "unitId" = $2 AND "departureId" = $3`, g.tenantId, g.unitId, departureId);
  return (rows[0]?.n ?? 0) > 0;
}

// ═══════════════ ใบคนขับต่อคัน (N-6 · ใบ §4) ═══════════════
export type DriverSheetVM = {
  version: number;
  departure: { localDate: string; departTime: string; titleTh: string };
  run: { vehicleName: string | null; driverName: string | null; endPlace: string | null; endTime: string | null };
  /** ลำดับตามแผน — ไม่มีเลขจอง · เบอร์ · เอกสาร · สุขภาพ · เงิน */
  stops: { time: string; place: string; note: string | null; bookerName: string | null; pax: { label: string; qty: number }[] }[];
};
const SHEET_IN = z.strictObject({ unitId: ID, departureId: ID, runId: ID });
export async function loadDriverSheetVM(ctx: TripsScreenCtx, input: unknown, _opts?: Opts): Promise<{ ok: true; vm: DriverSheetVM } | VehiclePlanFail> {
  const p = SHEET_IN.safeParse(input);
  if (!p.success) return fail("INVALID_INPUT", { path: pathText(p.error.issues[0]?.path ?? []) });
  const e = await enter(ctx, p.data.unitId, p.data.departureId, [DEP_VIEW, PAX_VIEW]);
  if (isFail(e)) return e;
  const { ug, dep } = e;
  const snap = await planSnapOf(ug.db, ug.tenantId, ug.unitId, dep.id);
  const run = snap.runs.find((r) => r.id === p.data.runId);
  if (!run) return fail("NOT_FOUND");
  const [bookings, res, product] = await Promise.all([
    bookingsOfM(ug, dep.id, dep.productId),
    ug.db.tripResource.findFirst({ where: { tenantId: ug.tenantId, unitId: ug.unitId, id: run.resourceId }, select: { name: true } }),
    ug.db.tripProduct.findFirst({ where: { tenantId: ug.tenantId, unitId: ug.unitId, id: dep.productId }, select: { title: true } }),
  ]);
  const bOf = new Map(bookings.map((b) => [b.id, b]));
  // จุดของรถคันนี้ที่ยังใช้ได้ — การจองที่อยู่รถคันก่อนหน้าแล้ว (ตามลำดับสร้าง) ไม่นับซ้ำ
  const earlier = new Set(snap.runs.slice(0, snap.runs.indexOf(run)).flatMap((r) => parseRunStops(r.stops).map((s) => s.bookingId)));
  const stops = parseRunStops(run.stops)
    .filter((s) => bOf.has(s.bookingId) && !earlier.has(s.bookingId))
    .map((s) => {
      const b = bOf.get(s.bookingId);
      return { time: s.time, place: s.place, note: s.note, bookerName: b?.bookerName ?? null, pax: b?.pax ?? [] };
    });
  const title = isRec(product?.title) && typeof product.title.th === "string" ? product.title.th : "";
  return {
    ok: true,
    vm: {
      version: snap.plan?.version ?? 0,
      departure: { localDate: dep.localDate, departTime: e.departTime, titleTh: title },
      run: { vehicleName: res?.name ?? null, driverName: run.driverName, endPlace: run.endPlace, endTime: run.endTime },
      stops,
    },
  };
}

// ═══════════════ ลบตาม PDPA (MJ-8) ═══════════════
/**
 * ในธุรกรรมของงานลบ (ผู้เดินทางทุกคนของการจองถูกลบทั้งคน หรือผู้จองถูกลบ): ล้าง place → "—" และ note → null ของ stop ของการจองนี้
 * ในทุก TripVehicleRun/TripPickupPlan.selfStops ของหน่วย (ไม่ลบ stop · bookingId/time คงเดิม) · แผนที่ถูกแก้ version + 1 (จอที่เปิดค้างบันทึกทับไม่ได้)
 * ล็อก: advisory 'trips.runs' ของทุกรอบที่เกี่ยว (เรียง id) ก่อนแตะ — เส้น PDPA ไม่ถือแถวรอบ ⇒ ไม่มีวงกับ saveVehiclePlan · คืนจำนวนแถวที่แก้
 */
export async function scrubPickupStopsOfBookingInTx(tx: Prisma.TransactionClient, scope: { tenantId: string; unitId: string }, bookingId: string): Promise<number> {
  const probe = JSON.stringify([{ bookingId }]);
  const deps = await tx.$queryRaw<{ departureId: string }[]>`
    SELECT "departureId" FROM "TripVehicleRun" WHERE "tenantId" = ${scope.tenantId} AND "unitId" = ${scope.unitId} AND "stops" @> ${probe}::jsonb
    UNION SELECT "departureId" FROM "TripPickupPlan" WHERE "tenantId" = ${scope.tenantId} AND "unitId" = ${scope.unitId} AND "selfStops" @> ${probe}::jsonb`;
  if (!deps.length) return 0;
  const ids = [...new Set(deps.map((d) => d.departureId))].sort();
  for (const d of ids) await lockRunsTx(tx as unknown as Tx, d);
  const runs = await tx.$queryRaw<{ departureId: string }[]>`
    UPDATE "TripVehicleRun" SET "stops" = (
        SELECT COALESCE(jsonb_agg(CASE WHEN jsonb_typeof(x.e) = 'object' AND x.e->>'bookingId' = ${bookingId} THEN x.e || '{"place":"—","note":null}'::jsonb ELSE x.e END ORDER BY x.o), '[]'::jsonb)
        FROM jsonb_array_elements("stops") WITH ORDINALITY AS x(e, o)), "updatedAt" = now()
    WHERE "tenantId" = ${scope.tenantId} AND "unitId" = ${scope.unitId} AND "departureId" = ANY(${ids}::text[]) AND jsonb_typeof("stops") = 'array' AND "stops" @> ${probe}::jsonb
    RETURNING "departureId"`;
  const self = await tx.$queryRaw<{ departureId: string }[]>`
    UPDATE "TripPickupPlan" SET "selfStops" = (
        SELECT COALESCE(jsonb_agg(CASE WHEN jsonb_typeof(x.e) = 'object' AND x.e->>'bookingId' = ${bookingId} THEN x.e || '{"place":"—","note":null}'::jsonb ELSE x.e END ORDER BY x.o), '[]'::jsonb)
        FROM jsonb_array_elements("selfStops") WITH ORDINALITY AS x(e, o)), "version" = "version" + 1, "lastIdemKey" = NULL, "lastIdemHash" = NULL, "updatedAt" = now()
    WHERE "tenantId" = ${scope.tenantId} AND "unitId" = ${scope.unitId} AND "departureId" = ANY(${ids}::text[]) AND jsonb_typeof("selfStops") = 'array' AND "selfStops" @> ${probe}::jsonb
    RETURNING "departureId"`;
  const bumped = new Set(self.map((x) => x.departureId));
  const rest = [...new Set(runs.map((x) => x.departureId))].filter((d) => !bumped.has(d));
  if (rest.length)
    await tx.$executeRaw`UPDATE "TripPickupPlan" SET "version" = "version" + 1, "lastIdemKey" = NULL, "lastIdemHash" = NULL, "updatedAt" = now()
      WHERE "tenantId" = ${scope.tenantId} AND "unitId" = ${scope.unitId} AND "departureId" = ANY(${rest}::text[])`;
  return runs.length + self.length;
}
