// ─────────────────────────────────────────────────────────────
// trips/liveaboard/berths.ts — ตัวแก้เตียงของบรรทัดขาย (RUN TRIPS L1.4 รอบ a1b · ใบ ledger/trips-briefs/L1.4-current.md §3.2)
//
// resolveLineBerths: บรรทัดที่มีฟิลด์เตียง (wholeCabinIds = id VesselCabin ของผังที่รอบชี้ · unitIds = id TripUnit ของเตียงเสริม)
//   ⇒ ชุดเตียง (TripUnit) ที่บรรทัดจะถือ + ประเภทเคบินที่ใช้คิดราคา
// 🔴 อ่านอย่างเดียว · ไม่ล็อก · นอก tx (ผู้เรียกตรวจซ้ำใต้ล็อก 1a/1c ตอนถือ — holdBerthsCoreTx) · tenantDb + "tenantId"/"unitId" ทุกคำสั่ง
// 🔴 เรียกเฉพาะบรรทัดที่มีฟิลด์เตียง — บรรทัดทัวร์ไม่ผ่านที่นี่ (ไม่มีคำสั่งเพิ่มบนทางทัวร์ · a1b-m1)
// 🔴 ขายเหมาเคบิน (MJ-6): ชุดของเคบิน = เตียงหลัก (bedKind ≠ EXTRA) ที่ sellable ในผัง · เตียงเสริมเลือกเพิ่มได้เฉพาะของเคบินที่เหมาในบรรทัดเดียวกัน (m-5 · §3.7)
// 🔴 L1.4a2 ขายแยกเตียง (§4.3): unitIds = เตียงหลักขายได้ของเคบิน sellPerBerth=true (mode BERTH) · กติกาแชร์/เพศตัดสินใต้ 1c ตอนถือ (capacity.ts) ไม่ใช่ที่นี่
// 🔴 L1.4a2 stripBerthSex: ที่เดียวที่ตัดเพศออกจากใบเสนอก่อนแฮชคำขอ (A2-M2 · OQ-A3)
// ─────────────────────────────────────────────────────────────
import { tenantDb } from "@/lib/core/db";

export type LineBerths = {
  /** TripUnit ทั้งหมดที่บรรทัดถือ (เตียงหลักของเคบินที่เหมา + เตียงเสริมที่เลือก) เรียง id */
  tripUnitIds: string[];
  /** VesselCabin ที่เหมา (เรียง) */
  cabinIds: string[];
  /** ประเภทเคบินที่คิดราคา (เดียวเสมอ — หลายประเภท ⇒ MIXED_CABIN_TYPES) */
  cabinTypeId: string;
  nBeds: number;
  /** TRIPS L1.4a2 ▸ WHOLE = เหมาเคบิน (wholeCabinIds) · BERTH = แยกเตียง (unitIds เตียงหลักของเคบิน sellPerBerth) ◂ */
  mode: "WHOLE" | "BERTH";
  /** เตียงเสริมที่เลือก (WHOLE เท่านั้น · เรียง id) */
  extraUnitIds: string[];
  /** TRIPS L1.5a1a r1 ▸ เตียงหลักทุกเตียงของเคบินที่เหมาเปิดขาย (ร้านไม่ได้ปิดเตียงใด) — BERTH = true · ช่องที่เปิดเฉพาะ WHOLE ต้อง true ◂ */
  allMainSellable: boolean;
};
export type BerthLineFail = { ok: false; code: "VALIDATION" | "NOT_FOUND"; messageTh: string; details?: Record<string, unknown> };
export type BerthLineResult = { ok: true; value: LineBerths } | BerthLineFail;

export const BERTH_LINE_TH: Record<string, string> = {
  NOT_BERTH_MODE: "ทริปนี้ขายแบบนับที่นั่ง เลือกเตียงไม่ได้",
  BERTH_LINE_SHAPE: "รายการเตียงไม่ถูกรูปแบบ — เลือกทั้งห้อง และเลือกเตียงเสริมได้เฉพาะของห้องที่เลือก",
  EXTRA_WITHOUT_CABIN: "เลือกเตียงเสริมได้เฉพาะห้องที่จองทั้งห้องในรายการเดียวกัน",
  MIXED_CABIN_TYPES: "หนึ่งรายการเลือกห้องได้ประเภทเดียว — แยกรายการต่อประเภทห้อง",
  BERTH_DUPLICATE_ID: "เลือกห้องหรือเตียงเดียวกันซ้ำ",
  CABIN_WHOLE_ONLY: "ห้องนี้ขายเฉพาะทั้งห้อง", // TRIPS L1.4a2 ▸ บรรทัดแยกเตียงบนเคบิน sellPerBerth=false ◂
  NOT_FOUND: "ไม่พบห้องหรือเตียงนี้ในทริปที่เลือก",
};
const vfail = (reason: string, extra?: Record<string, unknown>): BerthLineFail => ({ ok: false, code: "VALIDATION", messageTh: BERTH_LINE_TH[reason] ?? BERTH_LINE_TH.BERTH_LINE_SHAPE, details: { reason, ...(extra ?? {}) } });
const nf = (): BerthLineFail => ({ ok: false, code: "NOT_FOUND", messageTh: BERTH_LINE_TH.NOT_FOUND });

/** บรรทัดมีฟิลด์เตียง (อาร์เรย์ไม่ว่าง) — ใช้ตัดสินทางเตียงทุกที่ (ราคา · ตะกร้า · capacityRowsOf) */
export function hasBerthFields(line: unknown): boolean {
  if (line === null || typeof line !== "object") return false;
  const l = line as { wholeCabinIds?: unknown; unitIds?: unknown };
  return (Array.isArray(l.wholeCabinIds) && l.wholeCabinIds.length > 0) || (Array.isArray(l.unitIds) && l.unitIds.length > 0);
}
/** รูปบรรทัดเตียง: WHOLE = เหมาเคบิน · BERTH = แยกเตียง */
export type BerthMode = "WHOLE" | "BERTH";
/**
 * TRIPS L1.5a1a ▸ ตัวตัดสินช่องทางขายเตียงตัวเดียวของทุกด่าน (SN-1 · M1 M2): STAFF+COUNTER ⇒ ทุก mode · PUBLIC+WEB ⇒ เฉพาะ WHOLE · อื่น ⇒ false
 * 🔴 3 พารามิเตอร์ ไม่มีค่าเริ่ม (ผู้เรียกต้องส่ง mode ที่ตัดสินแล้ว) · ไม่มีคำสั่งฐาน ◂
 */
export function berthChannelOpen(actorKind: string, channel: string, mode: BerthMode): boolean {
  if (actorKind === "STAFF" && channel === "COUNTER") return true;
  return actorKind === "PUBLIC" && channel === "WEB" && mode === "WHOLE";
}
/** TRIPS L1.5a1a ▸ ขั้น 1 (ก่อนตัวแก้เตียง · ไม่มีคำสั่ง): ผู้กระทำ/ช่องนี้ขายเตียงได้สักรูปไหม — false ⇒ ปิดทันที (ผลและจำนวน SQL เท่าเดิม) ◂ */
export function berthChannelAny(actorKind: string, channel: string): boolean {
  return berthChannelOpen(actorKind, channel, "WHOLE") || berthChannelOpen(actorKind, channel, "BERTH");
}
/** TRIPS L1.5a1a ▸ M3: mode จากรูปบรรทัด (ก่อนตัวแก้เตียง) — มี wholeCabinIds ⇒ WHOLE · ไม่มี ⇒ BERTH (ไม่ใช่จากการนับเตียง/ค่าที่ผู้เรียกส่ง) ◂ */
export function berthLineModeOf(line: { wholeCabinIds?: unknown }): BerthMode {
  return Array.isArray(line.wholeCabinIds) && line.wholeCabinIds.length > 0 ? "WHOLE" : "BERTH";
}
/**
 * TRIPS L1.5a1a ▸ ขั้น 2 (หลังตัวแก้เตียง): mode ของผลตัวแก้เตียงต้องเปิด · ช่องที่เปิดเฉพาะ WHOLE (PUBLIC+WEB) ⇒ ไม่มีเตียงเสริม
 * และไม่มี extraBerthPaxTypeId/berthSex/confirmShare (M4) · ช่องที่เปิดทุก mode (STAFF+COUNTER) ⇒ กติกาเดิมทุกบิต ◂
 */
export function berthLineChannelOpen(
  actorKind: string,
  channel: string,
  b: { mode: BerthMode; extraUnitIds: readonly string[] },
  line: { extraBerthPaxTypeId?: unknown; berthSex?: unknown; confirmShare?: unknown },
): boolean {
  if (!berthChannelOpen(actorKind, channel, b.mode)) return false;
  if (berthChannelOpen(actorKind, channel, "BERTH")) return true;
  return b.extraUnitIds.length === 0 && line.extraBerthPaxTypeId === undefined && line.berthSex === undefined && line.confirmShare === undefined;
}

type CabinRow = { id: string; cabinTypeId: string };
type UnitRow = { id: string; cabinId: string; bedKind: string; sellable: boolean; cabinTypeId: string; sellPerBerth: boolean };

/**
 * ตัวแก้เตียงของบรรทัด (§3.2): รอบไม่ใช่เตียง ⇒ NOT_BERTH_MODE · id ซ้ำ ⇒ BERTH_DUPLICATE_ID · เคบิน/เตียงไม่ใช่ของรอบ/ร้าน/หน่วย ⇒ NOT_FOUND ·
 * ประเภทเคบิน > 1 ⇒ MIXED_CABIN_TYPES · unitIds ที่เป็นเตียงหลัก ⇒ BERTH_LINE_SHAPE · เตียงเสริมนอกเคบินที่เหมา ⇒ EXTRA_WITHOUT_CABIN
 * departure.deckPlanVersionId ไม่ส่ง (undefined) ⇒ อ่านจากแถวรอบ (คำสั่งเดียว)
 */
export async function resolveLineBerths(
  g: { tenantId: string; unitId: string },
  departure: { id: string; deckPlanVersionId?: string | null },
  line: { wholeCabinIds?: readonly string[]; unitIds?: readonly string[] },
): Promise<BerthLineResult> {
  const db = tenantDb({ tenantId: g.tenantId, unitId: g.unitId });
  let versionId = departure.deckPlanVersionId;
  if (versionId === undefined) {
    const d = await db.$queryRaw<{ v: string | null }[]>`
      SELECT "deckPlanVersionId" AS "v" FROM "TripDeparture" WHERE "id" = ${departure.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`;
    if (!d.length) return nf();
    versionId = d[0].v;
  }
  if (!versionId) return vfail("NOT_BERTH_MODE");
  const whole = [...(line.wholeCabinIds ?? [])];
  const extra = [...(line.unitIds ?? [])];
  if (new Set(whole).size !== whole.length || new Set(extra).size !== extra.length) return vfail("BERTH_DUPLICATE_ID");
  if (!whole.length) {
    // ไม่เหมาเคบิน: เตียงเสริมเลือกเดี่ยวไม่ได้ · TRIPS L1.4a2 ▸ เตียงหลักทั้งหมด = ขายแยกเตียง (mode BERTH · §4.3) ◂
    const rows = await unitsOf(db, g, departure.id, versionId, [], extra);
    if (rows.length !== extra.length) return nf();
    if (rows.some((r) => r.bedKind === "EXTRA")) return rows.every((r) => r.bedKind === "EXTRA") ? vfail("EXTRA_WITHOUT_CABIN") : vfail("BERTH_LINE_SHAPE");
    const btypes = [...new Set(rows.map((r) => r.cabinTypeId))];
    if (btypes.length !== 1) return vfail("MIXED_CABIN_TYPES");
    if (rows.some((r) => !r.sellPerBerth)) return vfail("CABIN_WHOLE_ONLY");
    const ids = rows.map((r) => r.id).sort();
    return { ok: true, value: { tripUnitIds: ids, cabinIds: [...new Set(rows.map((r) => r.cabinId))].sort(), cabinTypeId: btypes[0], nBeds: ids.length, mode: "BERTH", extraUnitIds: [], allMainSellable: true } };
  }
  const cabins = await db.$queryRaw<CabinRow[]>`
    SELECT "id", "cabinTypeId" FROM "VesselCabin" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "versionId" = ${versionId} AND "id" = ANY(${whole}::text[])`;
  if (cabins.length !== whole.length) return nf();
  const types = [...new Set(cabins.map((c) => c.cabinTypeId))];
  if (types.length !== 1) return vfail("MIXED_CABIN_TYPES");
  const rows = await unitsOf(db, g, departure.id, versionId, whole, extra);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const wholeSet = new Set(whole);
  for (const id of extra) {
    const r = byId.get(id);
    if (!r) return nf();
    if (r.bedKind !== "EXTRA") return vfail("BERTH_LINE_SHAPE");
    if (!wholeSet.has(r.cabinId)) return vfail("EXTRA_WITHOUT_CABIN");
  }
  const main = rows.filter((r) => wholeSet.has(r.cabinId) && r.bedKind !== "EXTRA" && r.sellable).map((r) => r.id);
  const allMainSellable = rows.every((r) => !wholeSet.has(r.cabinId) || r.bedKind === "EXTRA" || r.sellable); // L1.5a1a r1 (แถวเดิม · ไม่มีคำสั่งเพิ่ม)
  const tripUnitIds = [...new Set([...main, ...extra])].sort();
  return { ok: true, value: { tripUnitIds, cabinIds: [...whole].sort(), cabinTypeId: types[0], nBeds: tripUnitIds.length, mode: "WHOLE", extraUnitIds: [...extra].sort(), allMainSellable } };
}

/** TripUnit ของรอบ (ผังที่รอบชี้) ของเคบินที่เหมา + เตียงที่ระบุ พร้อมชนิดเตียงจากผัง (คำสั่งเดียว · ไม่ล็อก) */
async function unitsOf(db: ReturnType<typeof tenantDb>, g: { tenantId: string; unitId: string }, departureId: string, versionId: string, cabins: readonly string[], ids: readonly string[]): Promise<UnitRow[]> {
  return db.$queryRaw<UnitRow[]>`
    SELECT u."id", u."cabinId", b."bedKind", b."sellable", c."cabinTypeId", c."sellPerBerth" FROM "TripUnit" u
    JOIN "VesselBerth" b ON b."id" = u."berthId" AND b."tenantId" = u."tenantId" AND b."unitId" = u."unitId" AND b."versionId" = ${versionId}
    JOIN "VesselCabin" c ON c."id" = b."cabinId" AND c."tenantId" = b."tenantId" AND c."unitId" = b."unitId"
    WHERE u."tenantId" = ${g.tenantId} AND u."unitId" = ${g.unitId} AND u."departureId" = ${departureId}
      AND (u."cabinId" = ANY(${[...cabins]}::text[]) OR u."id" = ANY(${[...ids]}::text[]))`;
}

/**
 * TRIPS L1.4a2 ▸ A2-M2 · OQ-A3: ใบเสนอที่ตัด `berthSex` ออกจากทุกบรรทัด — ใช้ก่อนแฮชคำขอทั้งสามจุด (holdTrips · confirmTrips · bookTripsNow)
 * confirmShare / extraBerthPaxTypeId คงอยู่ · บรรทัดที่ไม่มีฟิลด์ (ทัวร์) = วัตถุเดิม ⇒ แฮชทัวร์ทุกไบต์เท่าเดิม ◂
 */
export function stripBerthSex<Q extends { lines: readonly object[] }>(quote: Q): Q {
  if (!quote.lines.some((l) => "berthSex" in l)) return quote;
  return { ...quote, lines: quote.lines.map((l) => { if (!("berthSex" in l)) return l; const { berthSex: _drop, ...rest } = l as { berthSex?: unknown }; return rest; }) };
}
