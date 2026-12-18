// ─────────────────────────────────────────────────────────────
// trips/liveaboard/vessel.ts — บริการเรือ Liveaboard · ประเภทเคบิน · หน้าตาเคบิน · RUN TRIPS L1.2 a1 (ใบ §2.1 §2.4 §5 · มติผู้คุม รอบ 1–2 · SN-3)
//   + ตัวช่วยร่วมของ deckplan.ts (ด่าน · ธุรกรรม · ล็อกเรือ · ตรวจรูป · อ่าน/เขียนแถวผัง)
// ด่าน: zod strict (INVALID_INPUT) → Membership สด → หน่วยของร้าน + canAccessUnit (NOT_FOUND) → TRIPS (UNIT_NOT_TRIPS) → สิทธิ์ (FORBIDDEN) → แถวของหน่วย (NOT_FOUND)
//   ดู = trips.vessel.edit ∨ trips.vessel.publish ∨ trips.product.view ∨ trips.departure.view (OQ8) · แก้ = trips.vessel.edit · เผยแพร่ = trips.vessel.publish
// 🔴 tenantDb เท่านั้น (F5 +0) · SQL ดิบใส่ "tenantId" + "unitId" เองทุกคำสั่ง · ไม่ใช้ nested write (ใบ §5) · audit ในธุรกรรมเดียวกับการเขียน
// 🔴 ลำดับล็อก (MJ-3 · มติรอบ 2 ข้อ 7): แก้เรือ = Vessel FOR UPDATE ก่อนอย่างอื่น · แก้หน้าตาเคบิน = Vessel FOR SHARE → โปรไฟล์ FOR UPDATE
//    ผูกทรัพยากร (XH-6) = TripResource FOR SHARE ในธุรกรรมที่ไม่แตะรอบ (MN-2) · ไม่มีเส้นใดในไฟล์นี้ล็อก TripDeparture/TripUnit (อ่านเฉย ๆ)
// 🔴 ไม่ส่ง isolationLevel (ตัวกันเผยแพร่ต้อง read committed) · ไม่มีฟังก์ชันลบประเภท/เรือ (เลิกใช้ = ARCHIVED)
// ─────────────────────────────────────────────────────────────
import { createHash, randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { tenantDb } from "@/lib/core/db";
import { canAccessUnit, evaluate, type MembershipCtx } from "@/lib/core/rbac";
import { isPrivateFileUrl, isPrivateStoragePath } from "@/lib/storage/service";
import { normalizeTimezone } from "../departures-core";
import { auditTx, pgCodeOf, unitDb, type Gate, type Tx } from "../resources";
import {
  VESSEL_ERROR_CODES,
  copyVesselInput,
  createCabinTypeInput,
  createVesselInput,
  getVesselInput,
  isVesselFail,
  listCabinTypesInput,
  listVesselsInput,
  mapDbError,
  setCabinTypeStatusInput,
  setVesselStatusInput,
  updateCabinProfileInput,
  updateCabinTypeInput,
  updateVesselInput,
  vesselFail,
  zodFail,
  VESSEL_LIST_CAP,
  REPOINT_MAX,
  departureImpact,
  effectiveVersionOf,
  pinnedEntriesOf,
  type ResourceChoice,
  type VesselErrorCode,
  type VesselFail,
} from "./deckplan-core";

// ═══════════════════════ ด่าน ═══════════════════════
export type VCtx = { tenantId: string; actorUserId: string };
export type VOpts = { now?: Date };
export const VESSEL_PERM = { edit: "trips.vessel.edit", publish: "trips.vessel.publish" } as const;
const RESOURCE_EDIT = "trips.resource.edit";
const VIEW_KEYS = [VESSEL_PERM.edit, VESSEL_PERM.publish, "trips.product.view", "trips.departure.view"] as const;
export type VNeed = "view" | "edit" | "publish";
const NEEDS: Record<VNeed, readonly string[]> = { view: VIEW_KEYS, edit: [VESSEL_PERM.edit], publish: [VESSEL_PERM.publish] };
/** Gate ของ trips (ใช้กับ auditTx/unitDb เดิม) + ตัวถามสิทธิ์เพิ่ม (resource.edit · ดู internalNote) */
export type VGate = Gate & { can: (action: string) => boolean };

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export async function vesselGate(ctx: VCtx, unitId: string, need: VNeed): Promise<VGate | VesselFail> {
  if (!isRec(ctx) || typeof ctx.tenantId !== "string" || !ctx.tenantId || typeof ctx.actorUserId !== "string" || !ctx.actorUserId) return vesselFail("NOT_FOUND");
  const db = tenantDb({ tenantId: ctx.tenantId });
  const mem = await db.membership.findFirst({
    where: { tenantId: ctx.tenantId, userId: ctx.actorUserId, acceptedAt: { not: null } },
    select: { role: true, unitAccess: true, permissions: true },
  });
  if (!mem) return vesselFail("NOT_FOUND");
  const m: MembershipCtx = {
    role: mem.role,
    unitAccess: Array.isArray(mem.unitAccess) ? mem.unitAccess.filter((x): x is string => typeof x === "string") : [],
    permissions: isRec(mem.permissions) ? mem.permissions : {},
  };
  const unit = await db.businessUnit.findFirst({ where: { id: unitId }, select: { id: true, type: true, settings: true } });
  if (!unit || !canAccessUnit(m, unit.id)) return vesselFail("NOT_FOUND");
  if (unit.type !== "TRIPS") return vesselFail("UNIT_NOT_TRIPS");
  const can = (action: string) => evaluate(m, { module: "trips", action, unitId: unit.id });
  if (!NEEDS[need].some(can)) return vesselFail("FORBIDDEN");
  const tz = normalizeTimezone(isRec(unit.settings) ? unit.settings.timezone : null);
  return { tenantId: ctx.tenantId, unitId: unit.id, tz, actorId: ctx.actorUserId, actorType: "USER", can };
}

// ═══════════════════════ ธุรกรรม ═══════════════════════
class VAbort extends Error {
  constructor(readonly fail: VesselFail) {
    super(fail.code);
  }
}
export function abortV(fail: VesselFail): never {
  throw new VAbort(fail);
}
const TX_OPTS = { maxWait: 10_000, timeout: 60_000 } as const;
const isCode = (c: string): c is VesselErrorCode => (VESSEL_ERROR_CODES as readonly string[]).includes(c);
/**
 * ธุรกรรมของหน่วย (read committed ค่าเริ่ม · ห้ามส่ง isolation) · ผลพลาดที่ fn คืน ⇒ ย้อนทั้งธุรกรรมแล้วคืนผลนั้น
 * deadlock/serialization ⇒ ลองใหม่ 1 ครั้ง แล้ว BUSY · ข้อผิดฐานที่รู้จัก (mapDbError) ⇒ รหัสบริการ · อื่น ⇒ throw (บั๊ก)
 */
export async function vtx<T>(g: Gate, fn: (tx: Tx) => Promise<T | VesselFail>): Promise<T | VesselFail> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await unitDb(g).$transaction(async (t) => {
        const r = await fn(t as unknown as Tx);
        if (isVesselFail(r)) throw new VAbort(r);
        return r;
      }, TX_OPTS);
    } catch (e) {
      if (e instanceof VAbort) return e.fail;
      const pc = pgCodeOf(e);
      if (pc === "40P01" || pc === "40001") {
        if (attempt === 0) continue;
        return vesselFail("BUSY");
      }
      if (pc === "TX_TIMEOUT") return vesselFail("BUSY");
      if (pc === "23514") return vesselFail("BUSY"); // TRIPS L1.4a2 ▸ A2-M4: CHECK ของ TripUnit (แถวดิบอาจมีเพศของเตียง) ⇒ ไม่โยนข้อความดิบต่อ ◂
      const m = mapDbError(e);
      if (m === "DRAFT_EXISTS") return vesselFail("BUSY");
      if (m && isCode(m)) return vesselFail(m);
      throw e;
    }
  }
}

/** เวลาเขียน (UTC · มิลลิวินาที) — คอลัมน์ timestamp(3) ไม่มีเขตเวลาเก็บ UTC แบบ Prisma */
export const NOW_SQL = Prisma.raw(`date_trunc('milliseconds', now() AT TIME ZONE 'UTC')`);
/** updatedAt ใหม่ที่ต่างจากเดิมเสมอ (CAS ด้วย expectedUpdatedAt ต้องเห็นการเปลี่ยน) */
export const BUMP_UA_SQL = Prisma.raw(`GREATEST(date_trunc('milliseconds', now() AT TIME ZONE 'UTC'), "updatedAt" + interval '1 millisecond')`);
export const UA_TEXT = (col = `"updatedAt"`) => Prisma.raw(`to_char(${col}, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`);
/** expectedUpdatedAt จากผู้เรียก → รูปเดียวกับ UA_TEXT */
export function normStamp(s: string): string {
  const d = new Date(s);
  return Number.isFinite(d.getTime()) ? d.toISOString() : "";
}
export const newId = (prefix: string) => `${prefix}${randomBytes(12).toString("hex")}`;
/** กุญแจเคบิน/เตียง (cuid-like · ผู้ใช้ไม่เห็น · ไม่มาจาก code) */
export const newKey = () => `c${randomBytes(12).toString("hex")}`;
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export function nowOfV(opts?: VOpts): Date | null {
  const n = opts?.now;
  if (n === undefined) return new Date();
  return n instanceof Date && Number.isFinite(n.getTime()) ? n : null;
}

// ═══════════════════════ ล็อก/อ่านเรือ ═══════════════════════
export type VesselRow = {
  id: string;
  code: string;
  name: unknown;
  status: string;
  maxGuests: number;
  licenceCapacity: number | null;
  grossTonnage: number | null;
  lengthM: string | null;
  homePort: string | null;
  photoFileIds: string[];
  resourceId: string | null;
  ua: string;
};
type Q = Pick<Tx, "$queryRaw">;
const VESSEL_COLS = Prisma.raw(
  `"id", "code", "name", "status", "maxGuests", "licenceCapacity", "grossTonnage", "lengthM"::text AS "lengthM", "homePort", "photoFileIds", "resourceId", to_char("updatedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "ua"`,
);
/** ล็อกแถวเรือของหน่วยนี้ (ชั้น V) — ไม่พบ ⇒ null */
export async function lockVessel(tx: Q, g: Gate, vesselId: string, mode: "UPDATE" | "SHARE" | "NONE"): Promise<VesselRow | null> {
  const lock = Prisma.raw(mode === "UPDATE" ? "FOR UPDATE" : mode === "SHARE" ? "FOR SHARE" : "");
  const rows = await tx.$queryRaw<VesselRow[]>`
    SELECT ${VESSEL_COLS} FROM "Vessel" WHERE "id" = ${vesselId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} ${lock}`;
  return rows[0] ?? null;
}

/** รอบที่ยังไม่ถึงของเรือ (ไม่ CANCELLED) — อ่านเฉย ๆ (ไม่ล็อกชั้น 1a) */
async function futureDepartureIds(tx: Q, g: Gate, vesselId: string, now: Date): Promise<string[]> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "TripDeparture"
    WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "vesselId" = ${vesselId}
      AND "status" <> 'CANCELLED' AND "startsAt" > ${now.toISOString()}::timestamp
    ORDER BY "startsAt", "id" LIMIT 200`;
  return rows.map((r) => r.id);
}

/**
 * a2 ตัวช่วยร่วม: เงื่อนไข "รอบค้าง" ของเรือ (ใบ §4.1 + MJ-2) — นิพจน์ WHERE บนตาราง "TripDeparture" d + ข้อต่อ LATERAL e (= E(localDate) ไม่นับ exclude)
 * มีผัง · ยังไม่เริ่ม · ไม่ CANCELLED (รวม CLOSED) · ยังไม่ปิดทริป · deckPlanVersionId ≠ E(localDate) (E ต้องมี) · ใช้ร่วม getVessel.staleDepartureCount / repointDepartures
 */
export function staleDepartureFromSql(g: Gate, vesselId: string, now: Date): Prisma.Sql {
  return Prisma.sql`"TripDeparture" d
    JOIN LATERAL (SELECT v."id" FROM "VesselDeckPlanVersion" v
      WHERE v."tenantId" = d."tenantId" AND v."unitId" = d."unitId" AND v."vesselId" = d."vesselId" AND v."status" = 'PUBLISHED' AND v."effectiveFrom" <= d."localDate"
      ORDER BY v."effectiveFrom" DESC LIMIT 1) e ON true
    WHERE d."tenantId" = ${g.tenantId} AND d."unitId" = ${g.unitId} AND d."vesselId" = ${vesselId}
      AND d."deckPlanVersionId" IS NOT NULL AND d."deckPlanVersionId" <> e."id"
      AND d."startsAt" > ${now.toISOString()}::timestamp AND d."status" <> 'CANCELLED'
      AND NOT EXISTS (SELECT 1 FROM "TripDepartureClose" c WHERE c."tenantId" = d."tenantId" AND c."departureId" = d."id")`;
}

// ═══════════════════════ รูป (m11 · MN-8) ═══════════════════════
/** ไฟล์ที่ใช้ไม่ได้: ไม่ใช่ของร้าน · ไม่ใช่ ATTACHMENT · ไฟล์ส่วนตัว (path/URL) · ไม่ใช่ image/* — คืน id ที่ผิด (เรียงตามที่ส่ง) */
export async function badFileIds(tx: Q, g: Gate, ids: readonly string[]): Promise<string[]> {
  const uniq = [...new Set(ids)];
  if (!uniq.length) return [];
  const rows = await tx.$queryRaw<{ id: string; kind: string; path: string; cdnUrl: string; contentType: string }[]>`
    SELECT "id", "kind"::text AS "kind", "path", "cdnUrl", "contentType" FROM "FileAsset" WHERE "tenantId" = ${g.tenantId} AND "id" = ANY(${uniq}::text[])`;
  const ok = new Set(
    rows.filter((r) => r.kind === "ATTACHMENT" && !isPrivateStoragePath(r.path) && !isPrivateFileUrl(r.cdnUrl) && /^image\//i.test(r.contentType ?? "")).map((r) => r.id),
  );
  return uniq.filter((id) => !ok.has(id));
}
export async function checkFiles(tx: Q, g: Gate, ids: readonly string[]): Promise<VesselFail | null> {
  const bad = await badFileIds(tx, g, ids);
  return bad.length ? vesselFail("FILE_INVALID", undefined, { fileIds: bad }) : null;
}

// ═══════════════════════ ทรัพยากร BOAT (XH-6) ═══════════════════════
/** ทรัพยากรที่จะผูก: หน่วยเดียวกัน · BOAT · active · ยังไม่ผูกเรือลำอื่น — ล็อก FOR SHARE ก่อนตรวจ (ชน FOR UPDATE ของ setResourceActive) */
async function checkLinkResource(tx: Q, g: Gate, resourceId: string, selfVesselId: string | null): Promise<VesselFail | null> {
  const r = await tx.$queryRaw<{ id: string; kind: string; active: boolean }[]>`
    SELECT "id", "kind", "active" FROM "TripResource" WHERE "id" = ${resourceId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} FOR SHARE`;
  const row = r[0];
  if (!row || row.kind !== "BOAT" || !row.active) return vesselFail("RESOURCE_INVALID");
  const taken = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Vessel" WHERE "tenantId" = ${g.tenantId} AND "resourceId" = ${resourceId} AND "id" <> ${selfVesselId ?? ""} LIMIT 1`;
  return taken.length ? vesselFail("RESOURCE_TAKEN") : null;
}
async function createBoatResource(tx: Tx, g: Gate, name: string): Promise<string> {
  const id = newId("trs_");
  await tx.$executeRaw`INSERT INTO "TripResource" ("id", "tenantId", "unitId", "kind", "name", "active", "createdAt", "updatedAt")
    VALUES (${id}, ${g.tenantId}, ${g.unitId}, 'BOAT', ${name.slice(0, 80)}, true, ${NOW_SQL}, ${NOW_SQL})`;
  await auditTx(tx, g, "trips.resource.create", "TripResource", id, { kind: "BOAT", name: name.slice(0, 80), via: "vessel" });
  return id;
}
/** ตัดสินการผูกทรัพยากรตามที่เลือก → resourceId ใหม่ (null = ไม่ผูก) */
async function resolveResource(tx: Tx, g: VGate, choice: ResourceChoice, name: { th: string; en: string }, selfVesselId: string | null): Promise<string | null | VesselFail> {
  if (choice.mode === "NONE") return null;
  if (choice.mode === "NEW") return createBoatResource(tx, g, name.th);
  const bad = await checkLinkResource(tx, g, choice.resourceId, selfVesselId);
  return bad ?? choice.resourceId;
}

// ═══════════════════════ แถวผัง (อ่าน/เขียน · ใช้ร่วม deckplan.ts) ═══════════════════════
export type DeckRowDb = { id: string; name: unknown; sortOrder: number; canvas: unknown; areas: unknown; backgroundFileId: string | null };
export type CabinRowDb = { id: string; deckId: string; cabinKey: string; code: string; cabinTypeId: string; bedType: string; sellPerBerth: boolean; sortOrder: number; layout: unknown };
export type BerthRowDb = { id: string; cabinId: string; berthKey: string; code: string; sortOrder: number; sortKey: string; bedKind: string; sellable: boolean };
export type PlanRows = { decks: DeckRowDb[]; cabins: CabinRowDb[]; berths: BerthRowDb[] };
export async function readPlanRows(tx: Q, g: Gate, versionId: string): Promise<PlanRows> {
  const decks = await tx.$queryRaw<DeckRowDb[]>`
    SELECT "id", "name", "sortOrder", "canvas", "areas", "backgroundFileId" FROM "VesselDeck"
    WHERE "versionId" = ${versionId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} ORDER BY "sortOrder", "id"`;
  const cabins = await tx.$queryRaw<CabinRowDb[]>`
    SELECT "id", "deckId", "cabinKey", "code", "cabinTypeId", "bedType", "sellPerBerth", "sortOrder", "layout" FROM "VesselCabin"
    WHERE "versionId" = ${versionId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} ORDER BY "sortOrder", "id"`;
  const berths = await tx.$queryRaw<BerthRowDb[]>`
    SELECT "id", "cabinId", "berthKey", "code", "sortOrder", "sortKey", "bedKind", "sellable" FROM "VesselBerth"
    WHERE "versionId" = ${versionId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} ORDER BY "sortKey", "id"`;
  return { decks, cabins, berths };
}
const j = (v: unknown) => JSON.stringify(v ?? null);
export async function insertDecks(tx: Tx, g: Gate, versionId: string, rows: readonly DeckRowDb[]): Promise<void> {
  if (!rows.length) return;
  await tx.$executeRaw`INSERT INTO "VesselDeck" ("id", "tenantId", "unitId", "versionId", "name", "sortOrder", "canvas", "backgroundFileId", "areas", "createdAt", "updatedAt") VALUES ${Prisma.join(
    rows.map((d) => Prisma.sql`(${d.id}, ${g.tenantId}, ${g.unitId}, ${versionId}, ${j(d.name)}::jsonb, ${d.sortOrder}, ${j(d.canvas)}::jsonb, ${d.backgroundFileId}, ${j(d.areas)}::jsonb, ${NOW_SQL}, ${NOW_SQL})`),
  )}`;
}
export type ProfileSeed = { cabinKey: string; photoFileIds: string[]; features: unknown; ensuite: boolean; internalNote: string | null };
export async function insertProfiles(tx: Tx, g: Gate, vesselId: string, rows: readonly ProfileSeed[]): Promise<void> {
  if (!rows.length) return;
  await tx.$executeRaw`INSERT INTO "VesselCabinProfile" ("id", "tenantId", "unitId", "vesselId", "cabinKey", "photoFileIds", "features", "ensuite", "internalNote", "createdAt", "updatedAt") VALUES ${Prisma.join(
    rows.map(
      (p) =>
        Prisma.sql`(${newId("vcp_")}, ${g.tenantId}, ${g.unitId}, ${vesselId}, ${p.cabinKey}, ${p.photoFileIds}::text[], ${p.features === null || p.features === undefined ? null : j(p.features)}::jsonb, ${p.ensuite}, ${p.internalNote}, ${NOW_SQL}, ${NOW_SQL})`,
    ),
  )}`;
}
export async function insertCabins(tx: Tx, g: Gate, versionId: string, vesselId: string, rows: readonly CabinRowDb[]): Promise<void> {
  if (!rows.length) return;
  await tx.$executeRaw`INSERT INTO "VesselCabin" ("id", "tenantId", "unitId", "versionId", "vesselId", "deckId", "cabinKey", "code", "cabinTypeId", "bedType", "sellPerBerth", "layout", "sortOrder", "createdAt", "updatedAt") VALUES ${Prisma.join(
    rows.map(
      (c) =>
        Prisma.sql`(${c.id}, ${g.tenantId}, ${g.unitId}, ${versionId}, ${vesselId}, ${c.deckId}, ${c.cabinKey}, ${c.code}, ${c.cabinTypeId}, ${c.bedType}, ${c.sellPerBerth}, ${j(c.layout)}::jsonb, ${c.sortOrder}, ${NOW_SQL}, ${NOW_SQL})`,
    ),
  )}`;
}
export async function insertBerths(tx: Tx, g: Gate, versionId: string, rows: readonly BerthRowDb[]): Promise<void> {
  if (!rows.length) return;
  await tx.$executeRaw`INSERT INTO "VesselBerth" ("id", "tenantId", "unitId", "versionId", "cabinId", "berthKey", "code", "sortOrder", "sortKey", "bedKind", "sellable", "createdAt", "updatedAt") VALUES ${Prisma.join(
    rows.map(
      (b) => Prisma.sql`(${b.id}, ${g.tenantId}, ${g.unitId}, ${versionId}, ${b.cabinId}, ${b.berthKey}, ${b.code}, ${b.sortOrder}, ${b.sortKey}, ${b.bedKind}, ${b.sellable}, ${NOW_SQL}, ${NOW_SQL})`,
    ),
  )}`;
}
/** แทรกแถวเวอร์ชันร่าง (revision 0) */
export async function insertDraftVersion(tx: Tx, g: Gate, vesselId: string, version: number, basedOnVersionId: string | null): Promise<string> {
  const id = newId("vdv_");
  await tx.$executeRaw`INSERT INTO "VesselDeckPlanVersion" ("id", "tenantId", "unitId", "vesselId", "version", "status", "basedOnVersionId", "revision", "createdAt", "updatedAt")
    VALUES (${id}, ${g.tenantId}, ${g.unitId}, ${vesselId}, ${version}, 'DRAFT', ${basedOnVersionId}, 0, ${NOW_SQL}, ${NOW_SQL})`;
  return id;
}

// ═══════════════════════ DTO ═══════════════════════
export type VesselVersionDTO = {
  id: string;
  version: number;
  status: string;
  effectiveFrom: string | null;
  basedOnVersionId: string | null;
  berthCount: number | null;
  sellableBerthCount: number | null;
  publishedAt: string | null;
  revision: number;
};
async function versionsOf(tx: Q, g: Gate, vesselIds: readonly string[]): Promise<(VesselVersionDTO & { vesselId: string; liveBerths: number; liveSellable: number })[]> {
  if (!vesselIds.length) return [];
  return tx.$queryRaw`
    SELECT v."id", v."vesselId", v."version", v."status", to_char(v."effectiveFrom", 'YYYY-MM-DD') AS "effectiveFrom", v."basedOnVersionId",
           v."berthCount", v."sellableBerthCount", to_char(v."publishedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "publishedAt", v."revision",
           (SELECT count(*)::int FROM "VesselBerth" b WHERE b."versionId" = v."id" AND b."tenantId" = v."tenantId") AS "liveBerths",
           (SELECT count(*)::int FROM "VesselBerth" b WHERE b."versionId" = v."id" AND b."tenantId" = v."tenantId" AND b."sellable") AS "liveSellable"
    FROM "VesselDeckPlanVersion" v
    WHERE v."tenantId" = ${g.tenantId} AND v."unitId" = ${g.unitId} AND v."vesselId" = ANY(${[...vesselIds]}::text[])
    ORDER BY v."vesselId", v."version"`;
}
function vesselDTO(v: VesselRow) {
  return {
    id: v.id,
    code: v.code,
    name: v.name,
    status: v.status,
    maxGuests: v.maxGuests,
    licenceCapacity: v.licenceCapacity,
    grossTonnage: v.grossTonnage,
    lengthM: v.lengthM === null ? null : Number(v.lengthM),
    homePort: v.homePort,
    photoFileIds: v.photoFileIds ?? [],
    resourceId: v.resourceId,
    updatedAt: v.ua,
  };
}
export type VesselDTO = ReturnType<typeof vesselDTO>;

// ═══════════════════════ บริการเรือ ═══════════════════════
export type VesselListItem = {
  id: string;
  code: string;
  name: unknown;
  status: string;
  maxGuests: number;
  publishedVersion: { id: string; version: number; effectiveFrom: string | null; berthCount: number | null; sellableBerthCount: number | null } | null;
  draftVersionId: string | null;
  photoFileId: string | null;
};
export async function listVessels(ctx: VCtx, input: unknown): Promise<{ ok: true; items: VesselListItem[] } | VesselFail> {
  const p = listVesselsInput.safeParse(input);
  if (!p.success) return zodFail(p.error);
  const g = await vesselGate(ctx, p.data.unitId, "view");
  if (isVesselFail(g)) return g;
  const db = unitDb(g);
  const rows = await db.$queryRaw<VesselRow[]>`
    SELECT ${VESSEL_COLS} FROM "Vessel" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}
      ${p.data.includeArchived ? Prisma.empty : Prisma.sql`AND "status" = 'ACTIVE'`}
    ORDER BY "code", "id" LIMIT ${VESSEL_LIST_CAP}`;
  const vers = await versionsOf(db, g, rows.map((r) => r.id));
  const items = rows.map((v) => {
    const mine = vers.filter((x) => x.vesselId === v.id);
    const pub = mine.filter((x) => x.status === "PUBLISHED").sort((a, b) => String(b.effectiveFrom).localeCompare(String(a.effectiveFrom)))[0];
    return {
      id: v.id,
      code: v.code,
      name: v.name,
      status: v.status,
      maxGuests: v.maxGuests,
      publishedVersion: pub ? { id: pub.id, version: pub.version, effectiveFrom: pub.effectiveFrom, berthCount: pub.berthCount, sellableBerthCount: pub.sellableBerthCount } : null,
      draftVersionId: mine.find((x) => x.status === "DRAFT")?.id ?? null,
      photoFileId: v.photoFileIds?.[0] ?? null,
    };
  });
  return { ok: true, items };
}

/** งานเสริมหลังจอ b1: ทริปที่ตรึงไว้ (อ่านไม่ล็อก · ไม่มีเลขจอง/ข้อมูลบุคคล) */
export type PinnedDepartureDTO = {
  departureId: string;
  localDate: string;
  startsAt: string;
  status: string;
  /** เวอร์ชันที่บันทึกการตรึง (impactReport ของเวอร์ชันนี้) */
  versionId: string;
  /** ผังที่ทริปถูกตรึงไว้ (ทริปยังชี้ผังนี้) */
  fromVersionId: string;
  reason: "IMPACT" | "INTEGRITY" | "SHOP";
  blockedUnitCount: number;
  /** true = ยังย้ายไปผังที่มีผลไม่ได้ (ยังกระทบ/ข้อมูลไม่สอดคล้อง) · false = กด "ย้ายไปผังใหม่" ได้ */
  stillImpacted: boolean;
};
type PinDepRow = { id: string; localDate: string; startsAt: string; status: string; v: string; capacity: number; sold: number; held: number; reserved: number };
/**
 * รายการตรึงใน impactReport ของเวอร์ชัน PUBLISHED ที่ทริปยังชี้ fromVersionId · อนาคต · ไม่ CANCELLED · ไม่ปิดทริป · เรียง (localDate, id) ≤ REPOINT_MAX
 * stillImpacted = departureImpact (core เดิม) จากผังที่ทริปชี้ไป E(localDate) มี integrity/affected · ทริปเดียวถูกตรึงหลายครั้ง ⇒ ใช้รายการของ E(localDate) ก่อน แล้ววันเริ่มใช้ล่าสุด
 */
async function pinnedDeparturesOf(tx: Q, g: Gate, vesselId: string, statusOf: Map<string, string>, now: Date): Promise<PinnedDepartureDTO[]> {
  const pubs = await tx.$queryRaw<{ id: string; eff: string | null; report: unknown }[]>`
    SELECT "id", to_char("effectiveFrom", 'YYYY-MM-DD') AS "eff", "impactReport" AS "report" FROM "VesselDeckPlanVersion"
    WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "vesselId" = ${vesselId} AND "status" = 'PUBLISHED' ORDER BY "effectiveFrom" DESC`;
  const entries = pubs.flatMap((p) => pinnedEntriesOf(p.report).filter((e) => e.fromVersionId !== null).map((e) => ({ ...e, versionId: p.id, eff: p.eff ?? "" })));
  if (!entries.length) return [];
  const deps = await tx.$queryRaw<PinDepRow[]>`
    SELECT d."id", to_char(d."localDate", 'YYYY-MM-DD') AS "localDate", to_char(d."startsAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "startsAt", d."status", d."deckPlanVersionId" AS "v",
           d."capacity", d."sold", d."held", d."reserved"
    FROM "TripDeparture" d
    WHERE d."tenantId" = ${g.tenantId} AND d."unitId" = ${g.unitId} AND d."vesselId" = ${vesselId} AND d."id" = ANY(${[...new Set(entries.map((e) => e.departureId))]}::text[])
      AND d."deckPlanVersionId" IS NOT NULL AND d."startsAt" > ${now.toISOString()}::timestamp AND d."status" <> 'CANCELLED'
      AND NOT EXISTS (SELECT 1 FROM "TripDepartureClose" c WHERE c."tenantId" = d."tenantId" AND c."departureId" = d."id")
    ORDER BY d."localDate", d."id"`;
  const picked: { dep: PinDepRow; e: (typeof entries)[number]; target: string | null }[] = [];
  for (const d of deps) {
    const mine = entries.filter((e) => e.departureId === d.id && e.fromVersionId === d.v);
    if (!mine.length) continue;
    const target = effectiveVersionOf(pubs, d.localDate);
    const e = mine.find((x) => x.versionId === target) ?? [...mine].sort((a, b) => (a.eff < b.eff ? 1 : a.eff > b.eff ? -1 : 0))[0];
    picked.push({ dep: d, e, target });
    if (picked.length >= REPOINT_MAX) break;
  }
  if (!picked.length) return [];
  const units = await tx.$queryRaw<{ id: string; departureId: string; berthId: string; cabinId: string; sortKey: string; status: string; holdId: string | null; bookingItemId: string | null; allotmentId: string | null }[]>`
    SELECT "id", "departureId", "berthId", "cabinId", "sortKey", "status", "holdId", "bookingItemId", "allotmentId" FROM "TripUnit"
    WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ANY(${picked.map((x) => x.dep.id)}::text[]) ORDER BY "departureId", "sortKey", "id"`;
  const plans = new Map<string, PlanRows>();
  for (const id of new Set(picked.flatMap((x) => [x.dep.v, x.target ?? ""]).filter(Boolean))) plans.set(id, await readPlanRows(tx, g, id));
  return picked.map(({ dep, e, target }) => {
    let stillImpacted = true; // รอบแก้ b (m7): ไม่มีเวอร์ชันเป้าหมายของวันนั้น (target null) ⇒ ย้ายไม่ได้ = ยังกระทบ
    if (target && target !== dep.v) {
      const from = plans.get(dep.v);
      const to = plans.get(target);
      if (from && to) {
        const imp = departureImpact({ rows: from, vesselOk: true, status: statusOf.get(dep.v) ?? "PUBLISHED" }, to, units.filter((u) => u.departureId === dep.id), dep);
        stillImpacted = imp.integrity !== null || imp.affected.length > 0;
      }
    } else if (target) stillImpacted = false; // ทริปชี้ผังที่มีผลอยู่แล้ว (ไม่ต้องย้าย)
    const reason = e.reason === "IMPACT" || e.reason === "INTEGRITY" ? e.reason : "SHOP";
    return { departureId: dep.id, localDate: dep.localDate, startsAt: dep.startsAt, status: dep.status, versionId: e.versionId, fromVersionId: dep.v, reason, blockedUnitCount: e.blockedUnitIds.length, stillImpacted };
  });
}

export async function getVessel(
  ctx: VCtx,
  input: unknown,
): Promise<({ ok: true; versions: VesselVersionDTO[]; staleDepartureCount: number | null; pinnedDepartures: PinnedDepartureDTO[] } & VesselDTO) | VesselFail> {
  const p = getVesselInput.safeParse(input);
  if (!p.success) return zodFail(p.error);
  const g = await vesselGate(ctx, p.data.unitId, "view");
  if (isVesselFail(g)) return g;
  const db = unitDb(g);
  const v = await lockVessel(db, g, p.data.vesselId, "NONE");
  if (!v) return vesselFail("NOT_FOUND");
  const versions = (await versionsOf(db, g, [v.id])).map((x) => ({
    id: x.id,
    version: x.version,
    status: x.status,
    effectiveFrom: x.effectiveFrom,
    basedOnVersionId: x.basedOnVersionId,
    berthCount: x.status === "DRAFT" ? x.liveBerths : x.berthCount,
    sellableBerthCount: x.status === "DRAFT" ? x.liveSellable : x.sellableBerthCount,
    publishedAt: x.publishedAt,
    revision: x.revision,
  }));
  // a2 (SN-A10): รอบที่ deckPlanVersionId ≠ E(localDate) — รวมรอบที่ตรึงไว้ (อ่านไม่ล็อก)
  const stale = await db.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS "n" FROM ${staleDepartureFromSql(g, v.id, new Date())}`;
  const statusOf = new Map(versions.map((x) => [x.id, x.status] as [string, string]));
  const pinnedDepartures = await pinnedDeparturesOf(db, g, v.id, statusOf, new Date());
  return { ok: true, ...vesselDTO(v), versions, staleDepartureCount: Number(stale[0]?.n ?? 0), pinnedDepartures };
}

export async function createVessel(ctx: VCtx, input: unknown): Promise<{ ok: true; id: string; draftVersionId: string } | VesselFail> {
  const p = createVesselInput.safeParse(input);
  if (!p.success) return zodFail(p.error);
  const v = p.data;
  const g = await vesselGate(ctx, v.unitId, "edit");
  if (isVesselFail(g)) return g;
  const resource: ResourceChoice = v.resource ?? { mode: "NONE" };
  if (resource.mode === "NEW" && !g.can(RESOURCE_EDIT)) return vesselFail("FORBIDDEN", "สร้างทรัพยากรเรือใหม่ต้องมีสิทธิ์จัดการเรือ รถ ไกด์ด้วย");
  const photos = v.photoFileIds ?? [];
  return vtx(g, async (tx) => {
    const bad = await checkFiles(tx, g, photos);
    if (bad) return bad;
    const dup = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Vessel" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "code" = ${v.code} LIMIT 1`;
    if (dup.length) return vesselFail("DUPLICATE_CODE", `รหัสเรือ ${v.code} ถูกใช้แล้วในหน่วยนี้`);
    const resourceId = await resolveResource(tx, g, resource, v.name, null);
    if (isVesselFail(resourceId)) return resourceId;
    const id = newId("ves_");
    await tx.$executeRaw`INSERT INTO "Vessel" ("id", "tenantId", "unitId", "code", "name", "status", "maxGuests", "licenceCapacity", "grossTonnage", "lengthM", "homePort", "photoFileIds", "resourceId", "createdAt", "updatedAt")
      VALUES (${id}, ${g.tenantId}, ${g.unitId}, ${v.code}, ${j(v.name)}::jsonb, 'ACTIVE', ${v.maxGuests}, ${v.licenceCapacity ?? null}, ${v.grossTonnage ?? null}, ${v.lengthM ?? null}::numeric,
              ${v.homePort ?? null}, ${photos}::text[], ${resourceId}, ${NOW_SQL}, ${NOW_SQL})`;
    const draftVersionId = await insertDraftVersion(tx, g, id, 1, null);
    await auditTx(tx, g, "trips.vessel.create", "Vessel", id, { code: v.code, maxGuests: v.maxGuests, resourceId, draftVersionId });
    return { ok: true as const, id, draftVersionId };
  });
}

export async function updateVessel(
  ctx: VCtx,
  input: unknown,
  opts?: VOpts,
): Promise<{ ok: true; id: string; updatedAt: string; warnings: { code: string; message: string }[] } | VesselFail> {
  const p = updateVesselInput.safeParse(input);
  if (!p.success) return zodFail(p.error);
  const v = p.data;
  const now = nowOfV(opts);
  if (!now) return vesselFail("INVALID_INPUT", "เวลาไม่ถูกต้อง");
  const g = await vesselGate(ctx, v.unitId, "edit");
  if (isVesselFail(g)) return g;
  if (v.resource?.mode === "NEW" && !g.can(RESOURCE_EDIT)) return vesselFail("FORBIDDEN", "สร้างทรัพยากรเรือใหม่ต้องมีสิทธิ์จัดการเรือ รถ ไกด์ด้วย");
  return vtx(g, async (tx) => {
    const cur = await lockVessel(tx, g, v.vesselId, "UPDATE");
    if (!cur) return vesselFail("NOT_FOUND");
    if (cur.ua !== normStamp(v.expectedUpdatedAt)) return vesselFail("STALE");
    if (v.photoFileIds) {
      const bad = await checkFiles(tx, g, v.photoFileIds);
      if (bad) return bad;
    }
    const pubs = await tx.$queryRaw<{ version: number; sellable: number }[]>`
      SELECT "version", "sellableBerthCount" AS "sellable" FROM "VesselDeckPlanVersion"
      WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "vesselId" = ${cur.id} AND "status" = 'PUBLISHED' ORDER BY "version"`;
    // m4: แขกสูงสุดต่ำกว่าเตียงขายได้ของผังที่เผยแพร่ ⇒ ปฏิเสธ · ร่างเกิน = เตือนตอนเผยแพร่ (MN-10 การเบี่ยงที่ตั้งใจ)
    if (v.maxGuests !== undefined) {
      const over = pubs.filter((x) => Number(x.sellable) > v.maxGuests!).map((x) => x.version);
      if (over.length) return vesselFail("OVER_MAX_GUESTS", `แขกสูงสุด ${v.maxGuests} น้อยกว่าเตียงที่ขายได้ของผังเวอร์ชัน ${over.join(", ")}`, { versions: over });
    }
    let resourceId = cur.resourceId;
    if (v.resource) {
      const want = v.resource;
      const same = (want.mode === "NONE" && cur.resourceId === null) || (want.mode === "LINK" && want.resourceId === cur.resourceId);
      if (!same) {
        const deps = await futureDepartureIds(tx, g, cur.id, now);
        if (deps.length) return vesselFail("VESSEL_IN_USE", "เรือลำนี้มีทริปที่ยังไม่ถึง — เปลี่ยน/ปลดทรัพยากรเรือไม่ได้", { departureIds: deps });
        const name = (isRec(cur.name) ? cur.name : {}) as { th?: string; en?: string };
        const r = await resolveResource(tx, g, want, { th: v.name?.th ?? name.th ?? cur.code, en: v.name?.en ?? name.en ?? cur.code }, cur.id);
        if (isVesselFail(r)) return r;
        resourceId = r;
      }
    }
    const sets: Prisma.Sql[] = [];
    if (v.name !== undefined) sets.push(Prisma.sql`"name" = ${j(v.name)}::jsonb`);
    if (v.maxGuests !== undefined) sets.push(Prisma.sql`"maxGuests" = ${v.maxGuests}`);
    if (v.licenceCapacity !== undefined) sets.push(Prisma.sql`"licenceCapacity" = ${v.licenceCapacity}`);
    if (v.grossTonnage !== undefined) sets.push(Prisma.sql`"grossTonnage" = ${v.grossTonnage}`);
    if (v.lengthM !== undefined) sets.push(Prisma.sql`"lengthM" = ${v.lengthM}::numeric`);
    if (v.homePort !== undefined) sets.push(Prisma.sql`"homePort" = ${v.homePort}`);
    if (v.photoFileIds !== undefined) sets.push(Prisma.sql`"photoFileIds" = ${v.photoFileIds}::text[]`);
    if (resourceId !== cur.resourceId) sets.push(Prisma.sql`"resourceId" = ${resourceId}`);
    sets.push(Prisma.sql`"updatedAt" = ${BUMP_UA_SQL}`);
    const out = await tx.$queryRaw<{ ua: string; lic: number | null }[]>`
      UPDATE "Vessel" SET ${Prisma.join(sets, ", ")}
      WHERE "id" = ${cur.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}
      RETURNING ${UA_TEXT()} AS "ua", "licenceCapacity" AS "lic"`;
    const row = out[0];
    if (!row) return vesselFail("NOT_FOUND");
    // ⚖️ W28 (TRIPS-DEFAULTS :277): ความจุตามใบอนุญาตต่ำกว่าเตียงขายได้ = เตือน ไม่บล็อก
    const warnings: { code: string; message: string }[] = [];
    const maxSell = Math.max(0, ...pubs.map((x) => Number(x.sellable)));
    if (row.lic !== null && maxSell > row.lic) warnings.push({ code: "W28", message: `เตียงที่ขายได้ ${maxSell} เกินความจุตามใบอนุญาต ${row.lic} (เตือน · ไม่บล็อก)` });
    await auditTx(tx, g, "trips.vessel.update", "Vessel", cur.id, {
      fields: Object.keys(v).filter((k) => !["unitId", "vesselId", "expectedUpdatedAt"].includes(k)),
      resourceId,
      warnings: warnings.map((w) => w.code),
    });
    return { ok: true as const, id: cur.id, updatedAt: row.ua, warnings };
  });
}

export async function setVesselStatus(
  ctx: VCtx,
  input: unknown,
  opts?: VOpts,
): Promise<{ ok: true; id: string; status: string; updatedAt: string; warnings: { code: string; message: string; productIds?: string[] }[] } | VesselFail> {
  const p = setVesselStatusInput.safeParse(input);
  if (!p.success) return zodFail(p.error);
  const v = p.data;
  const now = nowOfV(opts);
  if (!now) return vesselFail("INVALID_INPUT", "เวลาไม่ถูกต้อง");
  const g = await vesselGate(ctx, v.unitId, "edit");
  if (isVesselFail(g)) return g;
  return vtx(g, async (tx) => {
    const cur = await lockVessel(tx, g, v.vesselId, "UPDATE");
    if (!cur) return vesselFail("NOT_FOUND");
    if (cur.ua !== normStamp(v.expectedUpdatedAt)) return vesselFail("STALE");
    const warnings: { code: string; message: string; productIds?: string[] }[] = [];
    if (cur.status === v.status) return { ok: true as const, id: cur.id, status: cur.status, updatedAt: cur.ua, warnings };
    if (v.status === "ARCHIVED") {
      const deps = await futureDepartureIds(tx, g, cur.id, now);
      if (deps.length) return vesselFail("VESSEL_IN_USE", `เรือลำนี้มีทริปที่ยังไม่ถึง ${deps.length} รอบ — ยกเลิก/ย้ายทริปก่อนเก็บเรือ`, { departureIds: deps });
      const prods = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "TripProduct" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "vesselId" = ${cur.id} ORDER BY "id" LIMIT 50`;
      if (prods.length) warnings.push({ code: "PRODUCT_LINKED", message: `มีสินค้า ${prods.length} รายการผูกเรือลำนี้อยู่`, productIds: prods.map((x) => x.id) });
    }
    const out = await tx.$queryRaw<{ ua: string }[]>`
      UPDATE "Vessel" SET "status" = ${v.status}, "updatedAt" = ${BUMP_UA_SQL}
      WHERE "id" = ${cur.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} RETURNING ${UA_TEXT()} AS "ua"`;
    await auditTx(tx, g, "trips.vessel.status", "Vessel", cur.id, { from: cur.status, to: v.status });
    return { ok: true as const, id: cur.id, status: v.status, updatedAt: out[0]?.ua ?? cur.ua, warnings };
  });
}

type TypeRow = { id: string; vesselId: string | null; code: string; name: unknown; description: unknown; basePriceMinor: number | null; currency: string | null; photoFileIds: string[]; sortOrder: number; status: string; ua: string };
const TYPE_COLS = Prisma.raw(
  `"id", "vesselId", "code", "name", "description", "basePriceMinor", "currency", "photoFileIds", "sortOrder", "status", to_char("updatedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "ua"`,
);

/**
 * คัดลอกเรือเป็นลำใหม่ (OQ6 · m8 · มติรอบ 2 ข้อ 5): กุญแจเคบิน/เตียงใหม่ทั้งหมด · โปรไฟล์ใหม่เฉพาะเคบินของเวอร์ชันที่คัดลอก (คัดหน้าตาตาม)
 * basedOnVersionId = null (XH-2) · ประเภทใช้ร่วม = ตัวเดิม · ประเภทเฉพาะเรือ = คัดลอกเป็นประเภทใหม่ผูกลำใหม่ (ราคาฐานไม่ตาม) · ไม่ผูกทรัพยากร
 */
export async function copyVessel(ctx: VCtx, input: unknown): Promise<{ ok: true; id: string; draftVersionId: string } | VesselFail> {
  const p = copyVesselInput.safeParse(input);
  if (!p.success) return zodFail(p.error);
  const v = p.data;
  const g = await vesselGate(ctx, v.unitId, "edit");
  if (isVesselFail(g)) return g;
  return vtx(g, async (tx) => {
    const src = await lockVessel(tx, g, v.sourceVesselId, "SHARE");
    if (!src) return vesselFail("NOT_FOUND");
    const dup = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Vessel" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "code" = ${v.code} LIMIT 1`;
    if (dup.length) return vesselFail("DUPLICATE_CODE", `รหัสเรือ ${v.code} ถูกใช้แล้วในหน่วยนี้`);
    // เวอร์ชันต้นทาง (มติรอบ 3 ข้อ 2 · ห้ามคัดลอกจากร่าง): ระบุ = ของลำนี้ และ PUBLISHED/RETIRED (ร่าง ⇒ INVALID_INPUT)
    //   ไม่ระบุ = PUBLISHED ล่าสุด · ไม่มีเวอร์ชันเผยแพร่ ⇒ เรือ + ประเภท + ร่างว่าง v1 (ไม่อ่านผังของร่างต้นทาง)
    const vers = await tx.$queryRaw<{ id: string; status: string; eff: string | null }[]>`
      SELECT "id", "status", to_char("effectiveFrom", 'YYYY-MM-DD') AS "eff" FROM "VesselDeckPlanVersion"
      WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "vesselId" = ${src.id}`;
    let fromId: string | null = null;
    if (v.fromVersionId) {
      const f = vers.find((x) => x.id === v.fromVersionId);
      if (!f) return vesselFail("NOT_FOUND", "ไม่พบเวอร์ชันผังของเรือต้นทาง");
      if (f.status !== "PUBLISHED" && f.status !== "RETIRED") return vesselFail("INVALID_INPUT", "คัดลอกได้เฉพาะผังที่เผยแพร่แล้ว (ไม่รับร่าง)");
      fromId = f.id;
    } else {
      fromId = vers.filter((x) => x.status === "PUBLISHED").sort((a, b) => String(b.eff).localeCompare(String(a.eff)))[0]?.id ?? null;
    }
    const id = newId("ves_");
    await tx.$executeRaw`INSERT INTO "Vessel" ("id", "tenantId", "unitId", "code", "name", "status", "maxGuests", "licenceCapacity", "grossTonnage", "lengthM", "homePort", "photoFileIds", "resourceId", "createdAt", "updatedAt")
      VALUES (${id}, ${g.tenantId}, ${g.unitId}, ${v.code}, ${j(v.name)}::jsonb, 'ACTIVE', ${src.maxGuests}, ${src.licenceCapacity}, ${src.grossTonnage}, ${src.lengthM}::numeric,
              ${src.homePort}, ${src.photoFileIds ?? []}::text[], NULL, ${NOW_SQL}, ${NOW_SQL})`;
    // ประเภทเฉพาะเรือของต้นทาง ⇒ ประเภทใหม่ผูกลำใหม่ (ทุกสถานะ · ราคาไม่ตาม)
    const srcTypes = await tx.$queryRaw<TypeRow[]>`
      SELECT ${TYPE_COLS} FROM "VesselCabinType" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "vesselId" = ${src.id} ORDER BY "sortOrder", "id"`;
    const typeMap = new Map<string, string>();
    for (const t of srcTypes) {
      const nid = newId("vct_");
      typeMap.set(t.id, nid);
      await tx.$executeRaw`INSERT INTO "VesselCabinType" ("id", "tenantId", "unitId", "vesselId", "code", "name", "description", "basePriceMinor", "currency", "photoFileIds", "sortOrder", "status", "createdAt", "updatedAt")
        VALUES (${nid}, ${g.tenantId}, ${g.unitId}, ${id}, ${t.code}, ${j(t.name)}::jsonb, ${t.description === null ? null : j(t.description)}::jsonb, NULL, NULL, ${t.photoFileIds ?? []}::text[], ${t.sortOrder}, ${t.status}, ${NOW_SQL}, ${NOW_SQL})`;
    }
    const draftVersionId = await insertDraftVersion(tx, g, id, 1, null);
    let berthN = 0;
    if (fromId) {
      const rows = await readPlanRows(tx, g, fromId);
      const deckMap = new Map(rows.decks.map((d) => [d.id, newId("vdk_")] as [string, string]));
      const cabinMap = new Map(rows.cabins.map((c) => [c.id, { id: newId("vcb_"), key: newKey() }] as [string, { id: string; key: string }]));
      const profs = await tx.$queryRaw<{ cabinKey: string; photoFileIds: string[]; features: unknown; ensuite: boolean; internalNote: string | null }[]>`
        SELECT "cabinKey", "photoFileIds", "features", "ensuite", "internalNote" FROM "VesselCabinProfile"
        WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "vesselId" = ${src.id} AND "cabinKey" = ANY(${rows.cabins.map((c) => c.cabinKey)}::text[])`;
      const profOf = new Map(profs.map((x) => [x.cabinKey, x] as [string, (typeof profs)[number]]));
      await insertDecks(tx, g, draftVersionId, rows.decks.map((d) => ({ ...d, id: deckMap.get(d.id) ?? newId("vdk_") })));
      await insertProfiles(
        tx,
        g,
        id,
        rows.cabins.map((c) => {
          const pr = profOf.get(c.cabinKey);
          return { cabinKey: cabinMap.get(c.id)?.key ?? newKey(), photoFileIds: pr?.photoFileIds ?? [], features: pr?.features ?? null, ensuite: pr?.ensuite ?? false, internalNote: pr?.internalNote ?? null };
        }),
      );
      await insertCabins(
        tx,
        g,
        draftVersionId,
        id,
        rows.cabins.map((c) => ({ ...c, id: cabinMap.get(c.id)?.id ?? "", cabinKey: cabinMap.get(c.id)?.key ?? "", deckId: deckMap.get(c.deckId) ?? "", cabinTypeId: typeMap.get(c.cabinTypeId) ?? c.cabinTypeId })),
      );
      await insertBerths(tx, g, draftVersionId, rows.berths.map((b) => ({ ...b, id: newId("vbt_"), berthKey: newKey(), cabinId: cabinMap.get(b.cabinId)?.id ?? "" })));
      berthN = rows.berths.length;
    }
    await auditTx(tx, g, "trips.vessel.copy", "Vessel", id, { sourceVesselId: src.id, fromVersionId: fromId, code: v.code, draftVersionId, berths: berthN, copiedTypes: typeMap.size });
    return { ok: true as const, id, draftVersionId };
  });
}

// ═══════════════════════ ประเภทเคบิน ═══════════════════════
function typeDTO(t: TypeRow) {
  return {
    id: t.id,
    vesselId: t.vesselId,
    code: t.code,
    name: t.name,
    description: t.description,
    basePriceMinor: t.basePriceMinor,
    currency: t.currency,
    photoFileIds: t.photoFileIds ?? [],
    sortOrder: t.sortOrder,
    status: t.status,
    updatedAt: t.ua,
  };
}
export type CabinTypeDTO = ReturnType<typeof typeDTO>;
/** ประเภทของหน่วย (ทุกเรือ + ใช้ร่วม) — ใช้ตรวจผัง (ประเภทหน่วยอื่น = UNKNOWN · ของลำอื่น = OTHER_VESSEL) */
export async function unitCabinTypes(tx: Q, g: Gate): Promise<{ id: string; code: string; vesselId: string | null; status: string }[]> {
  return tx.$queryRaw`SELECT "id", "code", "vesselId", "status" FROM "VesselCabinType" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} ORDER BY "id"`;
}

/** vesselId ระบุ = ประเภทของลำนั้น + ประเภทใช้ร่วมของหน่วย (มติรอบ 2 ข้อ 10) · ไม่ระบุ = ทั้งหน่วย */
export async function listCabinTypes(ctx: VCtx, input: unknown): Promise<{ ok: true; items: CabinTypeDTO[] } | VesselFail> {
  const p = listCabinTypesInput.safeParse(input);
  if (!p.success) return zodFail(p.error);
  const v = p.data;
  const g = await vesselGate(ctx, v.unitId, "view");
  if (isVesselFail(g)) return g;
  const db = unitDb(g);
  if (v.vesselId && !(await lockVessel(db, g, v.vesselId, "NONE"))) return vesselFail("NOT_FOUND");
  const rows = await db.$queryRaw<TypeRow[]>`
    SELECT ${TYPE_COLS} FROM "VesselCabinType" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}
      ${v.vesselId ? Prisma.sql`AND ("vesselId" = ${v.vesselId} OR "vesselId" IS NULL)` : Prisma.empty}
      ${v.includeArchived === false ? Prisma.sql`AND "status" = 'ACTIVE'` : Prisma.empty}
    ORDER BY "vesselId" NULLS FIRST, "sortOrder", "code", "id" LIMIT 1000`;
  return { ok: true, items: rows.map(typeDTO) };
}

const priceOf = (price: number | null | undefined, currency: string | null | undefined): { price: number | null; currency: string | null } | null => {
  if (price === undefined && currency === undefined) return null;
  if (price === null || price === undefined) return { price: null, currency: null };
  return { price, currency: currency ?? "THB" };
};

export async function createCabinType(ctx: VCtx, input: unknown): Promise<{ ok: true; id: string } | VesselFail> {
  const p = createCabinTypeInput.safeParse(input);
  if (!p.success) return zodFail(p.error);
  const v = p.data;
  const g = await vesselGate(ctx, v.unitId, "edit");
  if (isVesselFail(g)) return g;
  const pc = priceOf(v.basePriceMinor, v.currency) ?? { price: null, currency: null };
  return vtx(g, async (tx) => {
    if (v.vesselId !== null && !(await lockVessel(tx, g, v.vesselId, "SHARE"))) return vesselFail("NOT_FOUND", "ไม่พบเรือในหน่วยนี้");
    const bad = await checkFiles(tx, g, v.photoFileIds ?? []);
    if (bad) return bad;
    const dup = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "VesselCabinType" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "code" = ${v.code}
        AND ("vesselId" IS NOT DISTINCT FROM ${v.vesselId} OR "vesselId" IS NULL OR ${v.vesselId}::text IS NULL) LIMIT 1`; // mn-8 (ตรงกับ updateCabinType): เฉพาะเรือ ↔ ใช้ร่วม ห้ามรหัสซ้ำทั้งสองทาง
    if (dup.length) return vesselFail("DUPLICATE_CODE", `รหัสประเภท ${v.code} ถูกใช้แล้ว`);
    const id = newId("vct_");
    await tx.$executeRaw`INSERT INTO "VesselCabinType" ("id", "tenantId", "unitId", "vesselId", "code", "name", "description", "basePriceMinor", "currency", "photoFileIds", "sortOrder", "status", "createdAt", "updatedAt")
      VALUES (${id}, ${g.tenantId}, ${g.unitId}, ${v.vesselId}, ${v.code}, ${j(v.name)}::jsonb, ${v.description ? j(v.description) : null}::jsonb, ${pc.price}, ${pc.currency},
              ${v.photoFileIds ?? []}::text[], ${v.sortOrder}, 'ACTIVE', ${NOW_SQL}, ${NOW_SQL})`;
    await auditTx(tx, g, "trips.cabintype.create", "VesselCabinType", id, { code: v.code, vesselId: v.vesselId });
    return { ok: true as const, id };
  });
}

async function lockType(tx: Q, g: Gate, id: string): Promise<TypeRow | null> {
  const rows = await tx.$queryRaw<TypeRow[]>`SELECT ${TYPE_COLS} FROM "VesselCabinType" WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} FOR UPDATE`;
  return rows[0] ?? null;
}

export async function updateCabinType(ctx: VCtx, input: unknown): Promise<{ ok: true; id: string; updatedAt: string } | VesselFail> {
  const p = updateCabinTypeInput.safeParse(input);
  if (!p.success) return zodFail(p.error);
  const v = p.data;
  const g = await vesselGate(ctx, v.unitId, "edit");
  if (isVesselFail(g)) return g;
  return vtx(g, async (tx) => {
    if (v.vesselId) {
      // ชั้น V ก่อนแถวประเภท (เรือปลายทางต้องเป็นของหน่วยนี้)
      if (!(await lockVessel(tx, g, v.vesselId, "SHARE"))) return vesselFail("NOT_FOUND", "ไม่พบเรือในหน่วยนี้");
    }
    const cur = await lockType(tx, g, v.cabinTypeId);
    if (!cur) return vesselFail("NOT_FOUND");
    if (cur.ua !== normStamp(v.expectedUpdatedAt)) return vesselFail("STALE");
    if (v.photoFileIds) {
      const bad = await checkFiles(tx, g, v.photoFileIds);
      if (bad) return bad;
    }
    const nextVessel = v.vesselId === undefined ? cur.vesselId : v.vesselId;
    const nextCode = v.code ?? cur.code;
    if (nextVessel !== cur.vesselId) {
      const used = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "VesselCabin" WHERE "tenantId" = ${g.tenantId} AND "cabinTypeId" = ${cur.id} LIMIT 1`;
      if (used.length) return vesselFail("CABIN_TYPE_IN_USE");
      // TRIPS L1.3 a2 ▸ มติผู้คุมรอบ 3 ข้อ 1 (P1 ลำดับกลับ): ย้ายไปเป็นประเภทเฉพาะเรือ ขณะที่มีราคาเคบินของสินค้าที่ผูกเรือลำอื่น ⇒ CABIN_TYPE_IN_USE
      //   (ตรวจใต้ล็อกแถวประเภท FOR UPDATE ข้างบน · setPrice ล็อกประเภท FOR SHARE ⇒ สองทางเรียงกัน) ◂
      if (nextVessel !== null) {
        const priced = await tx.$queryRaw<{ id: string }[]>`
          SELECT pr."id" FROM "TripPrice" pr
          JOIN "TripProduct" p ON p."id" = pr."productId" AND p."tenantId" = pr."tenantId" AND p."unitId" = pr."unitId"
          WHERE pr."tenantId" = ${g.tenantId} AND pr."unitId" = ${g.unitId} AND pr."cabinTypeId" = ${cur.id}
            AND p."vesselId" IS NOT NULL AND p."vesselId" <> ${nextVessel} LIMIT 1`;
        if (priced.length) return vesselFail("CABIN_TYPE_IN_USE", "ประเภทเคบินนี้มีราคาตั้งไว้ในทริปของเรือลำอื่น — ลบราคาเคบินนั้นก่อนย้ายประเภทไปเป็นของเรือลำนี้");
      }
    }
    if (nextVessel !== cur.vesselId || nextCode !== cur.code) {
      // mn-8 + รอบแก้ b (M2): เงื่อนไขเดียวกับ createCabinType — เฉพาะเรือ ↔ ใช้ร่วม ห้ามรหัสซ้ำทั้งสองทาง (เปลี่ยนเป็นใช้ร่วมแล้วชนประเภทเฉพาะเรือใด ⇒ ซ้ำ) · ไม่นับแถวตัวเอง
      const dup = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "VesselCabinType" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "code" = ${nextCode} AND "id" <> ${cur.id}
          AND ("vesselId" IS NOT DISTINCT FROM ${nextVessel} OR "vesselId" IS NULL OR ${nextVessel}::text IS NULL) LIMIT 1`;
      if (dup.length) return vesselFail("DUPLICATE_CODE", `รหัสประเภท ${nextCode} ถูกใช้แล้ว`);
    }
    const sets: Prisma.Sql[] = [];
    if (nextVessel !== cur.vesselId) sets.push(Prisma.sql`"vesselId" = ${nextVessel}`);
    if (v.code !== undefined) sets.push(Prisma.sql`"code" = ${v.code}`);
    if (v.name !== undefined) sets.push(Prisma.sql`"name" = ${j(v.name)}::jsonb`);
    if (v.description !== undefined) sets.push(Prisma.sql`"description" = ${v.description === null ? null : j(v.description)}::jsonb`);
    const pc = priceOf(v.basePriceMinor, v.currency);
    if (pc) {
      const price = v.basePriceMinor === undefined ? cur.basePriceMinor : pc.price;
      const currency = price === null ? null : (v.currency ?? cur.currency ?? "THB");
      sets.push(Prisma.sql`"basePriceMinor" = ${price}`, Prisma.sql`"currency" = ${currency}`);
    }
    if (v.photoFileIds !== undefined) sets.push(Prisma.sql`"photoFileIds" = ${v.photoFileIds}::text[]`);
    if (v.sortOrder !== undefined) sets.push(Prisma.sql`"sortOrder" = ${v.sortOrder}`);
    sets.push(Prisma.sql`"updatedAt" = ${BUMP_UA_SQL}`);
    const out = await tx.$queryRaw<{ ua: string }[]>`
      UPDATE "VesselCabinType" SET ${Prisma.join(sets, ", ")} WHERE "id" = ${cur.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} RETURNING ${UA_TEXT()} AS "ua"`;
    await auditTx(tx, g, "trips.cabintype.update", "VesselCabinType", cur.id, {
      fields: Object.keys(v).filter((k) => !["unitId", "cabinTypeId", "expectedUpdatedAt"].includes(k)),
      vesselId: nextVessel,
    });
    return { ok: true as const, id: cur.id, updatedAt: out[0]?.ua ?? cur.ua };
  });
}

export async function setCabinTypeStatus(ctx: VCtx, input: unknown): Promise<{ ok: true; id: string; status: string; updatedAt: string } | VesselFail> {
  const p = setCabinTypeStatusInput.safeParse(input);
  if (!p.success) return zodFail(p.error);
  const v = p.data;
  const g = await vesselGate(ctx, v.unitId, "edit");
  if (isVesselFail(g)) return g;
  return vtx(g, async (tx) => {
    const cur = await lockType(tx, g, v.cabinTypeId);
    if (!cur) return vesselFail("NOT_FOUND");
    if (cur.ua !== normStamp(v.expectedUpdatedAt)) return vesselFail("STALE");
    if (cur.status === v.status) return { ok: true as const, id: cur.id, status: cur.status, updatedAt: cur.ua };
    const out = await tx.$queryRaw<{ ua: string }[]>`
      UPDATE "VesselCabinType" SET "status" = ${v.status}, "updatedAt" = ${BUMP_UA_SQL} WHERE "id" = ${cur.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} RETURNING ${UA_TEXT()} AS "ua"`;
    await auditTx(tx, g, "trips.cabintype.status", "VesselCabinType", cur.id, { from: cur.status, to: v.status });
    return { ok: true as const, id: cur.id, status: v.status, updatedAt: out[0]?.ua ?? cur.ua };
  });
}

// ═══════════════════════ หน้าตาเคบิน (M6 · มีผลทุกเวอร์ชันทันที) ═══════════════════════
export async function updateCabinProfile(ctx: VCtx, input: unknown): Promise<{ ok: true; id: string; updatedAt: string } | VesselFail> {
  const p = updateCabinProfileInput.safeParse(input);
  if (!p.success) return zodFail(p.error);
  const v = p.data;
  const g = await vesselGate(ctx, v.unitId, "edit");
  if (isVesselFail(g)) return g;
  return vtx(g, async (tx) => {
    const vessel = await lockVessel(tx, g, v.vesselId, "SHARE");
    if (!vessel) return vesselFail("NOT_FOUND");
    const rows = await tx.$queryRaw<{ id: string; ua: string }[]>`
      SELECT "id", ${UA_TEXT()} AS "ua" FROM "VesselCabinProfile"
      WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "vesselId" = ${vessel.id} AND "cabinKey" = ${v.cabinKey} FOR UPDATE`;
    const cur = rows[0];
    if (!cur) return vesselFail("NOT_FOUND");
    if (cur.ua !== normStamp(v.expectedUpdatedAt)) return vesselFail("STALE");
    const bad = await checkFiles(tx, g, v.photoFileIds);
    if (bad) return bad;
    const out = await tx.$queryRaw<{ ua: string }[]>`
      UPDATE "VesselCabinProfile" SET "photoFileIds" = ${v.photoFileIds}::text[], "features" = ${v.features === null ? null : j(v.features)}::jsonb,
        "ensuite" = ${v.ensuite}, "internalNote" = ${v.internalNote}, "updatedAt" = ${BUMP_UA_SQL}
      WHERE "id" = ${cur.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} RETURNING ${UA_TEXT()} AS "ua"`;
    await auditTx(tx, g, "trips.cabinprofile.update", "VesselCabinProfile", cur.id, { vesselId: vessel.id, cabinKey: v.cabinKey, photos: v.photoFileIds.length });
    return { ok: true as const, id: cur.id, updatedAt: out[0]?.ua ?? cur.ua };
  });
}

