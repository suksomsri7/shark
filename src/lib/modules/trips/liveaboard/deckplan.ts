// ─────────────────────────────────────────────────────────────
// trips/liveaboard/deckplan.ts — ร่างผังเรือ · แม่แบบ · บันทึก/ทิ้งร่าง · เผยแพร่ · RUN TRIPS L1.2 a1 + a2 (ใบ §2.2 §2.3 §3 §4 · มติผู้คุม รอบ 1–4 · SN-4 SN-5 · SN-A1…A10)
//   loadDeckPlanVM · openDraft · saveDraft · applyTemplate · discardDraft · publishVersion
//   a2: previewImpact · publishVersion ที่มีรอบให้ย้าย (ตรึง B-1 · ย้ายแบบชุด) · repointDepartures (+ ทาง SYSTEM ของ L1.3) · retireVersion
// 🔴 ลำดับล็อก (MJ-3 · มติรอบ 2 ข้อ 7 · หนี้ mn-2): publish/discard = Vessel FOR UPDATE ก่อนอย่างอื่น → แถวเวอร์ชัน FOR UPDATE
//    openDraft/saveDraft/applyTemplate = Vessel FOR SHARE → แถวเวอร์ชัน FOR UPDATE ก่อนแตะลูก (ตัวกันขอ FOR SHARE ของแม่ซ้ำ = ถืออยู่แล้ว)
//    publish/retire/repoint (a2) = Vessel FOR UPDATE → (เวอร์ชัน FOR UPDATE) → 1a TripDeparture เรียง id → 1c TripUnit (departureId, sortKey, id) → audit/outbox
// 🔴 revision/lastIdemKey/lastIdemHash เขียนเฉพาะตอนร่าง หรือใน UPDATE เดียวกับ DRAFT→PUBLISHED (หลังนั้นตัวกันแช่แข็ง · MJ-4)
// 🔴 ห้ามส่ง isolationLevel (ตัวกันเผยแพร่ต้อง read committed) · นับเตียงหลังล็อก (V3) · audit + outbox ในธุรกรรมเดียวกับการเขียน
// ─────────────────────────────────────────────────────────────
import { Prisma } from "@prisma/client";
import { emitOutbox, emitOutboxMany } from "@/lib/core/outbox";
import { departureGuaranteedAtAfterCountersSql, departureStatusAfterCountersSql } from "../departures";
import { utcToLocal } from "../departures-core";
import { auditTx, systemGate, underSavepoint, unitDb, type Gate, type Tx } from "../resources";
import {
  DEFAULT_CABIN_TYPE,
  REPOINT_MAX,
  departureImpact,
  effectiveVersionOf,
  impactTokenCanon,
  impactedUnitIds,
  pinnedEntriesOf,
  previewImpactInput,
  repointDeparturesInput,
  repointDeparturesSystemInput,
  repointPlan,
  retireVersionInput,
  type AffectedUnit,
  type DepImpact,
  type FromPlan,
  type ImpactUnit,
  type PinnedEntry,
  type RepointPlan,
  applyTemplateInput,
  canonicalJson,
  discardDraftInput,
  isDraftRaceUnique,
  isVesselFail,
  loadDeckPlanVMInput,
  newBerthSortKey,
  normalizeListLayouts,
  openDraftInput,
  payloadShapeError,
  publishBlockingIssues,
  publishVersionInput,
  requestCanon,
  saveBlockingIssues,
  saveDraftInput,
  templatePayload,
  vesselFail,
  zodFail,
  type PlanPayload,
  type VesselFail,
} from "./deckplan-core";
import { validatePlan, type Plan, type PlanIssue } from "./plan-core";
import {
  NOW_SQL,
  checkFiles,
  insertBerths,
  insertCabins,
  insertDecks,
  insertDraftVersion,
  insertProfiles,
  abortV,
  lockVessel,
  newId,
  newKey,
  nowOfV,
  readPlanRows,
  sha256,
  staleDepartureFromSql,
  unitCabinTypes,
  vesselGate,
  vtx,
  type BerthRowDb,
  type CabinRowDb,
  type DeckRowDb,
  type PlanRows,
  type VCtx,
  type VGate,
  type VOpts,
  type VesselRow,
} from "./vessel";

const EVENT_PUBLISHED = "trips.deckplan.published";
type Q = Pick<Tx, "$queryRaw">;

// ═══════════════════════ แถวเวอร์ชัน ═══════════════════════
type VerRow = {
  id: string;
  vesselId: string;
  version: number;
  status: string;
  eff: string | null;
  basedOnVersionId: string | null;
  revision: number;
  lastIdemKey: string | null;
  lastIdemHash: string | null;
  berthCount: number | null;
  sellableBerthCount: number | null;
  note: string | null;
};
const VER_COLS = Prisma.raw(
  `"id", "vesselId", "version", "status", to_char("effectiveFrom", 'YYYY-MM-DD') AS "eff", "basedOnVersionId", "revision", "lastIdemKey", "lastIdemHash", "berthCount", "sellableBerthCount", "note"`,
);
async function readVersion(tx: Q, g: Gate, id: string, lock: boolean): Promise<VerRow | null> {
  const rows = await tx.$queryRaw<VerRow[]>`
    SELECT ${VER_COLS} FROM "VesselDeckPlanVersion" WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} ${Prisma.raw(lock ? "FOR UPDATE" : "")}`;
  return rows[0] ?? null;
}
/** ชั้น V: อ่านเวอร์ชัน (ไม่ล็อก) → ล็อกเรือ → ล็อกแถวเวอร์ชัน FOR UPDATE (อ่านซ้ำ) */
async function lockVersionChain(tx: Tx, g: Gate, versionId: string, vesselMode: "UPDATE" | "SHARE"): Promise<{ vessel: VesselRow; ver: VerRow } | VesselFail> {
  const pre = await readVersion(tx, g, versionId, false);
  if (!pre) return vesselFail("NOT_FOUND");
  const vessel = await lockVessel(tx, g, pre.vesselId, vesselMode);
  if (!vessel) return vesselFail("NOT_FOUND");
  const ver = await readVersion(tx, g, versionId, true);
  if (!ver) return vesselFail("NOT_FOUND");
  return { vessel, ver };
}

// ═══════════════════════ แผน (แถวฐาน → Plan ของ plan-core) ═══════════════════════
function planOf(vesselId: string, r: PlanRows): Plan {
  return {
    vesselId,
    decks: r.decks.map((d) => ({ id: d.id, sortOrder: d.sortOrder })),
    cabins: r.cabins.map((c) => ({ id: c.id, deckId: c.deckId, cabinKey: c.cabinKey, code: c.code, cabinTypeId: c.cabinTypeId, bedType: c.bedType, sellPerBerth: c.sellPerBerth, sortOrder: c.sortOrder, layout: c.layout })),
    berths: r.berths.map((b) => ({ id: b.id, cabinId: b.cabinId, berthKey: b.berthKey, code: b.code, sortOrder: b.sortOrder, bedKind: b.bedKind, sellable: b.sellable })),
  };
}
/** กุญแจที่เรือนี้เคยใช้ "นอกเวอร์ชันนี้" (โปรไฟล์ทุกกุญแจ + เตียงทุกเวอร์ชันรวม RETIRED) — แถวเดิมของเวอร์ชันนี้ไม่นับเป็นการใช้ซ้ำ */
async function everKeys(tx: Q, g: Gate, vesselId: string, versionId: string, own: PlanRows): Promise<{ cabin: string[]; berth: string[] }> {
  const cab = await tx.$queryRaw<{ k: string }[]>`SELECT "cabinKey" AS "k" FROM "VesselCabinProfile" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "vesselId" = ${vesselId}`;
  const ber = await tx.$queryRaw<{ k: string }[]>`
    SELECT b."berthKey" AS "k" FROM "VesselBerth" b JOIN "VesselDeckPlanVersion" v ON v."id" = b."versionId" AND v."tenantId" = b."tenantId"
    WHERE v."tenantId" = ${g.tenantId} AND v."unitId" = ${g.unitId} AND v."vesselId" = ${vesselId} AND v."id" <> ${versionId}`;
  const ownC = new Set(own.cabins.map((c) => c.cabinKey));
  const ownB = new Set(own.berths.map((b) => b.berthKey));
  return { cabin: cab.map((r) => r.k).filter((k) => !ownC.has(k)), berth: ber.map((r) => r.k).filter((k) => !ownB.has(k)) };
}
async function validateRows(tx: Q, g: Gate, vessel: VesselRow, ver: VerRow, rows: PlanRows, ownForEver: PlanRows): Promise<PlanIssue[]> {
  const base = ver.basedOnVersionId ? planOf(vessel.id, await readPlanRows(tx, g, ver.basedOnVersionId)) : null;
  const ever = await everKeys(tx, g, vessel.id, ver.id, ownForEver);
  const types = await unitCabinTypes(tx, g);
  return validatePlan(planOf(vessel.id, rows), {
    base,
    everCabinKeys: ever.cabin,
    everBerthKeys: ever.berth,
    maxGuests: vessel.maxGuests,
    licenceCapacity: vessel.licenceCapacity,
    cabinTypes: types,
  });
}

// ═══════════════════════ เขียนทั้งผัง (saveDraft · applyTemplate) ═══════════════════════
const same = (a: unknown, b: unknown) => canonicalJson(a) === canonicalJson(b);

/**
 * บันทึกทั้งผังของร่างที่ล็อกแล้ว (แบบ saveVehiclePlan): แถวเดิมระบุด้วย id + กุญแจ (ไม่ตรง ⇒ INVALID_INPUT · G2) · แถวใหม่ tempId ⇒ เซิร์ฟเวอร์ออกกุญแจ + sortKey
 * ตรวจ (validatePlan) → ข้อผิดที่บล็อกบันทึก ⇒ PLAN_INVALID · ผ่าน ⇒ DELETE เตียง→เคบิน · ดาดฟ้าใหม่/แก้ · รหัสชั่วคราว (สลับรหัส) · แก้เคบิน · ลบดาดฟ้า · โปรไฟล์/เคบินใหม่ · แก้/เพิ่มเตียง
 */
async function writePlan(tx: Tx, g: Gate, vessel: VesselRow, ver: VerRow, input: PlanPayload): Promise<{ issues: PlanIssue[]; berths: number } | VesselFail> {
  const shape = payloadShapeError(input);
  if (shape) return vesselFail("INVALID_INPUT", shape);
  const p = normalizeListLayouts(input);
  const cur = await readPlanRows(tx, g, ver.id);
  const curDeck = new Map(cur.decks.map((d) => [d.id, d] as [string, DeckRowDb]));
  const curCabin = new Map(cur.cabins.map((c) => [c.id, c] as [string, CabinRowDb]));
  const curBerth = new Map(cur.berths.map((b) => [b.id, b] as [string, BerthRowDb]));
  for (const d of p.decks) if (d.id !== undefined && !curDeck.has(d.id)) return vesselFail("INVALID_INPUT", `ไม่พบดาดฟ้า ${d.id} ในร่างนี้`);
  for (const c of p.cabins) {
    if (c.id === undefined) continue;
    const old = curCabin.get(c.id);
    if (!old) return vesselFail("INVALID_INPUT", `ไม่พบเคบิน ${c.code} ในร่างนี้`);
    if (old.cabinKey !== c.cabinKey) return vesselFail("INVALID_INPUT", `กุญแจของเคบิน ${c.code} ไม่ตรงของเดิม (แก้กุญแจไม่ได้)`);
  }
  for (const b of p.berths) {
    if (b.id === undefined) continue;
    const old = curBerth.get(b.id);
    if (!old) return vesselFail("INVALID_INPUT", `ไม่พบเตียง ${b.code} ในร่างนี้`);
    if (old.berthKey !== b.berthKey || old.sortKey !== b.sortKey) return vesselFail("INVALID_INPUT", `กุญแจ/ลำดับของเตียง ${b.code} ไม่ตรงของเดิม (แก้ไม่ได้)`);
  }
  // อ้างอิงในผัง: id ของแถวเดิม หรือ tempId ของแถวใหม่ → id จริง (ไม่พบ = คงค่าเดิม ⇒ ORPHAN_ROW จาก validatePlan)
  const deckRef = new Map<string, string>();
  for (const d of p.decks) deckRef.set(d.id ?? d.tempId ?? "", d.id ?? newId("vdk_"));
  const cabinRef = new Map<string, { id: string; key: string }>();
  for (const c of p.cabins) cabinRef.set(c.id ?? c.tempId ?? "", { id: c.id ?? newId("vcb_"), key: c.cabinKey ?? newKey() });
  const decks: (DeckRowDb & { isNew: boolean })[] = p.decks.map((d) => ({
    id: deckRef.get(d.id ?? d.tempId ?? "") ?? "",
    name: d.name,
    sortOrder: d.sortOrder,
    canvas: d.canvas,
    areas: d.areas,
    backgroundFileId: d.backgroundFileId ?? null,
    isNew: d.id === undefined,
  }));
  const deckSort = new Map(decks.map((d) => [d.id, d.sortOrder] as [string, number]));
  const cabins: (CabinRowDb & { isNew: boolean })[] = p.cabins.map((c) => {
    const ref = cabinRef.get(c.id ?? c.tempId ?? "");
    return {
      id: ref?.id ?? "",
      deckId: deckRef.get(c.deckId) ?? c.deckId,
      cabinKey: ref?.key ?? "",
      code: c.code,
      cabinTypeId: c.cabinTypeId,
      bedType: c.bedType,
      sellPerBerth: c.sellPerBerth,
      sortOrder: c.sortOrder,
      layout: c.layout,
      isNew: c.id === undefined,
    };
  });
  const cabinById = new Map(cabins.map((c) => [c.id, c] as [string, CabinRowDb]));
  const moved: PlanIssue[] = [];
  const berths: (BerthRowDb & { isNew: boolean })[] = p.berths.map((b) => {
    const cabinId = cabinRef.get(b.cabinId)?.id ?? b.cabinId;
    if (b.id !== undefined) {
      const old = curBerth.get(b.id);
      if (old && old.cabinId !== cabinId)
        moved.push({ level: "ERROR", code: "BERTH_KEY_MOVED", messageTh: `เตียง ${b.code} ถูกย้ายข้ามเคบิน — ให้ลบเตียงเดิมแล้วเพิ่มเตียงใหม่`, berthId: b.id, berthKey: old.berthKey });
      return { id: b.id, cabinId, berthKey: old?.berthKey ?? "", code: b.code, sortOrder: b.sortOrder, sortKey: old?.sortKey ?? "", bedKind: b.bedKind, sellable: b.sellable, isNew: false };
    }
    const cab = cabinById.get(cabinId);
    let sortKey = "000|0000|00";
    if (cab) {
      try {
        sortKey = newBerthSortKey(deckSort.get(cab.deckId) ?? 0, cab.sortOrder, b.sortOrder);
      } catch {
        /* ช่วงถูกจำกัดด้วย zod แล้ว */
      }
    }
    return { id: newId("vbt_"), cabinId, berthKey: newKey(), code: b.code, sortOrder: b.sortOrder, sortKey, bedKind: b.bedKind, sellable: b.sellable, isNew: true };
  });
  const rows: PlanRows = { decks, cabins, berths };
  const issues = [...(await validateRows(tx, g, vessel, ver, rows, cur)), ...moved];
  const blocking = saveBlockingIssues(issues);
  if (blocking.length) return vesselFail("PLAN_INVALID", undefined, { issues: blocking });
  // รูปพื้นหลังดาดฟ้า (m11) — เฉพาะที่ใหม่/เปลี่ยน
  const bg = decks.filter((d) => d.backgroundFileId && (d.isNew || curDeck.get(d.id)?.backgroundFileId !== d.backgroundFileId)).map((d) => d.backgroundFileId as string);
  const badBg = await checkFiles(tx, g, bg);
  if (badBg) return badBg;

  const T = Prisma.sql`"tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "versionId" = ${ver.id}`;
  const keepB = new Set(berths.map((b) => b.id));
  const keepC = new Set(cabins.map((c) => c.id));
  const keepD = new Set(decks.map((d) => d.id));
  const delB = cur.berths.filter((b) => !keepB.has(b.id)).map((b) => b.id);
  const delC = cur.cabins.filter((c) => !keepC.has(c.id)).map((c) => c.id);
  const delD = cur.decks.filter((d) => !keepD.has(d.id)).map((d) => d.id);
  if (delB.length) await tx.$executeRaw`DELETE FROM "VesselBerth" WHERE ${T} AND "id" = ANY(${delB}::text[])`;
  if (delC.length) await tx.$executeRaw`DELETE FROM "VesselCabin" WHERE ${T} AND "id" = ANY(${delC}::text[])`;
  await insertDecks(tx, g, ver.id, decks.filter((d) => d.isNew));
  for (const d of decks) {
    const o = curDeck.get(d.id);
    if (!o || d.isNew) continue;
    if (o.sortOrder === d.sortOrder && same(o.name, d.name) && same(o.canvas, d.canvas) && same(o.areas, d.areas) && o.backgroundFileId === d.backgroundFileId) continue;
    await tx.$executeRaw`UPDATE "VesselDeck" SET "name" = ${JSON.stringify(d.name)}::jsonb, "sortOrder" = ${d.sortOrder}, "canvas" = ${JSON.stringify(d.canvas)}::jsonb,
      "areas" = ${JSON.stringify(d.areas)}::jsonb, "backgroundFileId" = ${d.backgroundFileId}, "updatedAt" = ${NOW_SQL} WHERE ${T} AND "id" = ${d.id}`;
  }
  // เคบินเดิมที่เปลี่ยนรหัส ⇒ รหัสชั่วคราวก่อน (สลับ D1↔D2 ไม่ชน unique (versionId, code) กลางคำสั่ง)
  const keptC = cabins.filter((c) => !c.isNew && curCabin.has(c.id));
  const renC = keptC.filter((c) => curCabin.get(c.id)?.code !== c.code);
  for (const [i, c] of renC.entries()) await tx.$executeRaw`UPDATE "VesselCabin" SET "code" = ${`~${i}~${c.id}`} WHERE ${T} AND "id" = ${c.id}`;
  for (const c of keptC) {
    const o = curCabin.get(c.id);
    if (!o) continue;
    const changed =
      o.code !== c.code || o.deckId !== c.deckId || o.cabinTypeId !== c.cabinTypeId || o.bedType !== c.bedType || o.sellPerBerth !== c.sellPerBerth || o.sortOrder !== c.sortOrder || !same(o.layout, c.layout);
    if (!changed) continue;
    await tx.$executeRaw`UPDATE "VesselCabin" SET "deckId" = ${c.deckId}, "code" = ${c.code}, "cabinTypeId" = ${c.cabinTypeId}, "bedType" = ${c.bedType}, "sellPerBerth" = ${c.sellPerBerth},
      "sortOrder" = ${c.sortOrder}, "layout" = ${JSON.stringify(c.layout)}::jsonb, "updatedAt" = ${NOW_SQL} WHERE ${T} AND "id" = ${c.id}`;
  }
  if (delD.length) await tx.$executeRaw`DELETE FROM "VesselDeck" WHERE ${T} AND "id" = ANY(${delD}::text[])`;
  const newC = cabins.filter((c) => c.isNew);
  await insertProfiles(tx, g, vessel.id, newC.map((c) => ({ cabinKey: c.cabinKey, photoFileIds: [], features: null, ensuite: false, internalNote: null })));
  await insertCabins(tx, g, ver.id, vessel.id, newC);
  const keptB = berths.filter((b) => !b.isNew);
  const renB = keptB.filter((b) => curBerth.get(b.id)?.code !== b.code);
  for (const [i, b] of renB.entries()) await tx.$executeRaw`UPDATE "VesselBerth" SET "code" = ${`~${i}~${b.id}`} WHERE ${T} AND "id" = ${b.id}`;
  for (const b of keptB) {
    const o = curBerth.get(b.id);
    if (!o) continue;
    if (o.code === b.code && o.sortOrder === b.sortOrder && o.bedKind === b.bedKind && o.sellable === b.sellable) continue;
    await tx.$executeRaw`UPDATE "VesselBerth" SET "code" = ${b.code}, "sortOrder" = ${b.sortOrder}, "bedKind" = ${b.bedKind}, "sellable" = ${b.sellable}, "updatedAt" = ${NOW_SQL} WHERE ${T} AND "id" = ${b.id}`;
  }
  await insertBerths(tx, g, ver.id, berths.filter((b) => b.isNew));
  return { issues, berths: berths.length };
}

/** ก่อนเขียนร่าง: สถานะ → คีย์กันซ้ำ → revision (ลำดับเดียวกับ publish · มติรอบ 2 ข้อ 2) */
function draftGuards(ver: VerRow, key: string, hash: string, expectedRevision: number): { replay: true } | VesselFail | null {
  if (ver.status !== "DRAFT") return vesselFail("NOT_DRAFT");
  if (ver.lastIdemKey === key) return ver.lastIdemHash === hash ? { replay: true } : vesselFail("IDEMPOTENCY_MISMATCH");
  if (ver.revision !== expectedRevision) return vesselFail("STALE");
  return null;
}
async function bumpDraft(tx: Tx, g: Gate, ver: VerRow, key: string, hash: string, extra: Prisma.Sql[] = []): Promise<number> {
  const sets = [Prisma.sql`"revision" = "revision" + 1`, Prisma.sql`"lastIdemKey" = ${key}`, Prisma.sql`"lastIdemHash" = ${hash}`, ...extra, Prisma.sql`"updatedAt" = ${NOW_SQL}`];
  const out = await tx.$queryRaw<{ revision: number }[]>`
    UPDATE "VesselDeckPlanVersion" SET ${Prisma.join(sets, ", ")}
    WHERE "id" = ${ver.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" = 'DRAFT' RETURNING "revision"`;
  const row = out[0];
  if (!row) abortV(vesselFail("NOT_DRAFT")); // mn-6: 0 แถว (ร่างหลุดสถานะระหว่างธุรกรรม) ⇒ NOT_DRAFT · ย้อนทั้งธุรกรรม
  return Number(row.revision);
}

// ═══════════════════════ บริการ ═══════════════════════
export type DeckPlanVM = {
  vessel: { id: string; code: string; name: unknown; status: string; maxGuests: number; licenceCapacity: number | null };
  version: { id: string; version: number; status: string; effectiveFrom: string | null; basedOnVersionId: string | null; revision: number; berthCount: number; sellableBerthCount: number; note: string | null } | null;
  decks: DeckRowDb[];
  cabins: (CabinRowDb & { profile: { photoFileIds: string[]; features: unknown; ensuite: boolean; internalNote?: string | null; updatedAt: string } | null })[];
  berths: BerthRowDb[];
  cabinTypes: { id: string; code: string; vesselId: string | null; status: string; name: unknown; basePriceMinor: number | null; currency: string | null }[];
  issues: PlanIssue[];
  checklist: { planErrors: number; codesUnique: boolean; withinMaxGuests: boolean; w28: boolean; repointReady: boolean | null };
  canEdit: boolean;
  canPublish: boolean;
};

/** ผังแบน + โปรไฟล์ + ประเภท + ผลตรวจ — versionId ไม่ระบุ = ร่าง ถ้าไม่มี = PUBLISHED ล่าสุด · internalNote ออกเฉพาะผู้มี vessel.edit (MN-7) */
export async function loadDeckPlanVM(ctx: VCtx, input: unknown): Promise<({ ok: true } & DeckPlanVM) | VesselFail> {
  const p = loadDeckPlanVMInput.safeParse(input);
  if (!p.success) return zodFail(p.error);
  const g = await vesselGate(ctx, p.data.unitId, "view");
  if (isVesselFail(g)) return g;
  const db = unitDb(g);
  const vessel = await lockVessel(db, g, p.data.vesselId, "NONE");
  if (!vessel) return vesselFail("NOT_FOUND");
  const vers = await db.$queryRaw<VerRow[]>`SELECT ${VER_COLS} FROM "VesselDeckPlanVersion" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "vesselId" = ${vessel.id} ORDER BY "version"`;
  let ver: VerRow | undefined;
  if (p.data.versionId) {
    ver = vers.find((x) => x.id === p.data.versionId);
    if (!ver) return vesselFail("NOT_FOUND");
  } else {
    ver = vers.find((x) => x.status === "DRAFT") ?? vers.filter((x) => x.status === "PUBLISHED").sort((a, b) => String(b.eff).localeCompare(String(a.eff)))[0];
  }
  const canEdit = g.can("trips.vessel.edit");
  const canPublish = g.can("trips.vessel.publish");
  const typesFull = await db.$queryRaw<DeckPlanVM["cabinTypes"]>`
    SELECT "id", "code", "vesselId", "status", "name", "basePriceMinor", "currency" FROM "VesselCabinType"
    WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND ("vesselId" IS NULL OR "vesselId" = ${vessel.id}) ORDER BY "vesselId" NULLS FIRST, "sortOrder", "code"`;
  const vesselOut = { id: vessel.id, code: vessel.code, name: vessel.name, status: vessel.status, maxGuests: vessel.maxGuests, licenceCapacity: vessel.licenceCapacity };
  if (!ver) {
    return {
      ok: true,
      vessel: vesselOut,
      version: null,
      decks: [],
      cabins: [],
      berths: [],
      cabinTypes: typesFull,
      issues: [],
      checklist: { planErrors: 0, codesUnique: true, withinMaxGuests: true, w28: false, repointReady: null },
      canEdit,
      canPublish,
    };
  }
  const rows = await readPlanRows(db, g, ver.id);
  const profs = await db.$queryRaw<{ cabinKey: string; photoFileIds: string[]; features: unknown; ensuite: boolean; internalNote: string | null; ua: string }[]>`
    SELECT "cabinKey", "photoFileIds", "features", "ensuite", "internalNote", to_char("updatedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "ua" FROM "VesselCabinProfile"
    WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "vesselId" = ${vessel.id} AND "cabinKey" = ANY(${rows.cabins.map((c) => c.cabinKey)}::text[])`;
  const profOf = new Map(profs.map((x) => [x.cabinKey, x] as [string, (typeof profs)[number]]));
  const issues = await validateRows(db, g, vessel, ver, rows, rows);
  const errs = publishBlockingIssues(issues);
  return {
    ok: true,
    vessel: vesselOut,
    version: {
      id: ver.id,
      version: ver.version,
      status: ver.status,
      effectiveFrom: ver.eff,
      basedOnVersionId: ver.basedOnVersionId,
      revision: ver.revision,
      berthCount: rows.berths.length,
      sellableBerthCount: rows.berths.filter((b) => b.sellable).length,
      note: ver.note,
    },
    decks: rows.decks,
    cabins: rows.cabins.map((c) => {
      const pr = profOf.get(c.cabinKey);
      return {
        ...c,
        profile: pr ? { photoFileIds: pr.photoFileIds ?? [], features: pr.features, ensuite: pr.ensuite, ...(canEdit ? { internalNote: pr.internalNote } : {}), updatedAt: pr.ua } : null,
      };
    }),
    berths: rows.berths,
    cabinTypes: typesFull,
    issues,
    checklist: {
      planErrors: errs.length,
      codesUnique: !issues.some((i) => i.code === "DUP_CABIN_CODE" || i.code === "DUP_BERTH_CODE"),
      withinMaxGuests: !issues.some((i) => i.code === "OVER_MAX_GUESTS"),
      w28: issues.some((i) => i.code === "W28"),
      // a2 (SN-A10 · OC-8): ร่างที่ตั้งวันเริ่มใช้ ⇒ true = ไม่มีรอบต้องตรึง · false = มี (หรือเกิน 300) · null = ร่างยังไม่ตั้งวัน/ไม่ใช่ร่าง (อ่านไม่ล็อก)
      repointReady: ver.status === "DRAFT" && ver.eff ? (await previewCore(db, g, vessel.id, ver.id, ver.eff, new Date(), false)).ready : null,
    },
    canEdit,
    canPublish,
  };
}

/** เปิดร่าง (คัดลอกทั้งชุดจาก fromVersionId · ค่าเริ่ม PUBLISHED ล่าสุด · ไม่มี = ว่าง) · มีร่างอยู่แล้ว / ชนร่างพร้อมกัน ⇒ คืนร่างเดิม created:false */
export async function openDraft(ctx: VCtx, input: unknown): Promise<{ ok: true; versionId: string; revision: number; created: boolean } | VesselFail> {
  const p = openDraftInput.safeParse(input);
  if (!p.success) return zodFail(p.error);
  const v = p.data;
  const g = await vesselGate(ctx, v.unitId, "edit");
  if (isVesselFail(g)) return g;
  return vtx(g, async (tx) => {
    const vessel = await lockVessel(tx, g, v.vesselId, "SHARE");
    if (!vessel) return vesselFail("NOT_FOUND");
    const findDraft = async () =>
      (
        await tx.$queryRaw<{ id: string; revision: number }[]>`
        SELECT "id", "revision" FROM "VesselDeckPlanVersion" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "vesselId" = ${vessel.id} AND "status" = 'DRAFT' LIMIT 1`
      )[0] ?? null;
    if (vessel.status !== "ACTIVE") return vesselFail("VESSEL_ARCHIVED"); // มติรอบ 3 ข้อ 1: ทั้งกรณีมีและไม่มีร่างเดิม
    const existing = await findDraft();
    if (existing) return { ok: true as const, versionId: existing.id, revision: Number(existing.revision), created: false };
    const vers = await tx.$queryRaw<{ id: string; version: number; status: string; eff: string | null }[]>`
      SELECT "id", "version", "status", to_char("effectiveFrom", 'YYYY-MM-DD') AS "eff" FROM "VesselDeckPlanVersion"
      WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "vesselId" = ${vessel.id}`;
    let fromId: string | null = null;
    if (v.fromVersionId) {
      const f = vers.find((x) => x.id === v.fromVersionId); // XH-2: ต้องเป็นของเรือลำนี้
      if (!f) return vesselFail("NOT_FOUND", "ไม่พบเวอร์ชันผังนี้ของเรือลำนี้");
      fromId = f.id;
    } else {
      fromId = vers.filter((x) => x.status === "PUBLISHED").sort((a, b) => String(b.eff).localeCompare(String(a.eff)))[0]?.id ?? null;
    }
    const nextVersion = Math.max(0, ...vers.map((x) => Number(x.version))) + 1;
    const ins = await underSavepoint(tx, () => insertDraftVersion(tx, g, vessel.id, nextVersion, fromId));
    if (!ins.ok) {
      // ชน `_draft_key` หรือ `_vesselId_version_key` (สองคนคิด max+1 เดียวกัน) ⇒ คืนร่างเดิม · 23505 ชื่ออื่น = บั๊ก ⇒ throw (mn-5)
      if (!isDraftRaceUnique(ins.error)) throw ins.error;
      const other = await findDraft(); // ชน unique ร่างต่อเรือ (MN-9) ⇒ คืนร่างที่อีกธุรกรรมเพิ่ง commit
      if (other) return { ok: true as const, versionId: other.id, revision: Number(other.revision), created: false };
      return vesselFail("BUSY");
    }
    const versionId = ins.value;
    if (fromId) {
      const rows = await readPlanRows(tx, g, fromId);
      const deckMap = new Map(rows.decks.map((d) => [d.id, newId("vdk_")] as [string, string]));
      const cabinMap = new Map(rows.cabins.map((c) => [c.id, newId("vcb_")] as [string, string]));
      await insertDecks(tx, g, versionId, rows.decks.map((d) => ({ ...d, id: deckMap.get(d.id) ?? "" })));
      await insertCabins(tx, g, versionId, vessel.id, rows.cabins.map((c) => ({ ...c, id: cabinMap.get(c.id) ?? "", deckId: deckMap.get(c.deckId) ?? "" })));
      await insertBerths(tx, g, versionId, rows.berths.map((b) => ({ ...b, id: newId("vbt_"), cabinId: cabinMap.get(b.cabinId) ?? "" })));
    }
    await auditTx(tx, g, "trips.deckplan.open", "VesselDeckPlanVersion", versionId, { vesselId: vessel.id, version: nextVersion, basedOnVersionId: fromId });
    return { ok: true as const, versionId, revision: 0, created: true };
  });
}

/** บันทึกทั้งผังของร่าง (CAS revision · คีย์กันซ้ำ) · effectiveFrom/note ของร่างตั้งได้ (ตอนเผยแพร่ค่าที่ส่งให้ publish ชนะ · MN-11) */
export async function saveDraft(ctx: VCtx, input: unknown): Promise<{ ok: true; versionId: string; revision: number; issues: PlanIssue[]; replayed: boolean } | VesselFail> {
  const p = saveDraftInput.safeParse(input);
  if (!p.success) return zodFail(p.error);
  const v = p.data;
  const g = await vesselGate(ctx, v.unitId, "edit");
  if (isVesselFail(g)) return g;
  const hash = sha256(requestCanon("saveDraft", v));
  return vtx(g, async (tx) => {
    const ch = await lockVersionChain(tx, g, v.versionId, "SHARE");
    if (isVesselFail(ch)) return ch;
    const { vessel, ver } = ch;
    const guard = draftGuards(ver, v.idempotencyKey, hash, v.expectedRevision);
    if (isVesselFail(guard)) return guard;
    if (guard?.replay) {
      const rows = await readPlanRows(tx, g, ver.id);
      return { ok: true as const, versionId: ver.id, revision: ver.revision, issues: await validateRows(tx, g, vessel, ver, rows, rows), replayed: true };
    }
    if (vessel.status !== "ACTIVE") return vesselFail("VESSEL_ARCHIVED"); // หลังด่านคำขอซ้ำ (replay ยังตอบได้ · มติรอบ 3 ข้อ 1)
    const w = await writePlan(tx, g, vessel, ver, v.plan);
    if (isVesselFail(w)) return w;
    const extra: Prisma.Sql[] = [];
    if (v.effectiveFrom !== undefined) extra.push(Prisma.sql`"effectiveFrom" = ${v.effectiveFrom}::date`);
    if (v.note !== undefined) extra.push(Prisma.sql`"note" = ${v.note}`);
    const revision = await bumpDraft(tx, g, ver, v.idempotencyKey, hash, extra);
    await auditTx(tx, g, "trips.deckplan.save", "VesselDeckPlanVersion", ver.id, { vesselId: vessel.id, revision, berths: w.berths, issues: w.issues.map((i) => i.code) });
    return { ok: true as const, versionId: ver.id, revision, issues: w.issues, replayed: false };
  });
}

/**
 * แม่แบบ 6/8/10/12 บนร่างว่าง (OQ5 · SN-11) — ไม่ว่าง ⇒ DRAFT_NOT_EMPTY
 * ประเภท: ส่ง cabinTypeId ⇒ ใช้ตัวนั้น (ต้อง ACTIVE · ใช้ร่วมหรือของลำนี้) · ไม่ส่ง + เรือยังไม่มีประเภทของตัวเอง ⇒ สร้าง STD ผูกลำนั้นในธุรกรรมเดียว (MN-12 · มติรอบ 2 ข้อ 9)
 *   ไม่ส่ง + เรือมีประเภทของตัวเอง ACTIVE ตัวเดียว ⇒ ใช้ตัวนั้น · หลายตัว ⇒ INVALID_INPUT (ให้เลือก)
 */
export async function applyTemplate(ctx: VCtx, input: unknown): Promise<{ ok: true; versionId: string; revision: number; issues: PlanIssue[]; replayed: boolean; cabinTypeId: string } | VesselFail> {
  const p = applyTemplateInput.safeParse(input);
  if (!p.success) return zodFail(p.error);
  const v = p.data;
  const g = await vesselGate(ctx, v.unitId, "edit");
  if (isVesselFail(g)) return g;
  const hash = sha256(requestCanon("applyTemplate", v));
  return vtx(g, async (tx) => {
    const ch = await lockVersionChain(tx, g, v.versionId, "SHARE");
    if (isVesselFail(ch)) return ch;
    const { vessel, ver } = ch;
    const guard = draftGuards(ver, v.idempotencyKey, hash, v.expectedRevision);
    if (isVesselFail(guard)) return guard;
    if (guard?.replay) {
      const rows = await readPlanRows(tx, g, ver.id);
      return { ok: true as const, versionId: ver.id, revision: ver.revision, issues: await validateRows(tx, g, vessel, ver, rows, rows), replayed: true, cabinTypeId: rows.cabins[0]?.cabinTypeId ?? v.cabinTypeId ?? "" };
    }
    if (vessel.status !== "ACTIVE") return vesselFail("VESSEL_ARCHIVED"); // หลังด่านคำขอซ้ำ (มติรอบ 3 ข้อ 1)
    const cur = await readPlanRows(tx, g, ver.id);
    if (cur.decks.length || cur.cabins.length || cur.berths.length) return vesselFail("DRAFT_NOT_EMPTY");
    const types = await tx.$queryRaw<{ id: string; code: string; vesselId: string | null; status: string }[]>`
      SELECT "id", "code", "vesselId", "status" FROM "VesselCabinType" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND ("vesselId" IS NULL OR "vesselId" = ${vessel.id}) FOR KEY SHARE`;
    let typeId: string;
    if (v.cabinTypeId) {
      const t = types.find((x) => x.id === v.cabinTypeId);
      if (t && t.status !== "ACTIVE") return vesselFail("INVALID_INPUT", `ประเภท ${t.code} เลิกใช้แล้ว — เลือกประเภทที่ใช้อยู่`);
      typeId = v.cabinTypeId; // ไม่พบ/ของลำอื่น ⇒ validatePlan (CABIN_TYPE_UNKNOWN / CABIN_TYPE_OTHER_VESSEL ⇒ PLAN_INVALID)
    } else {
      const own = types.filter((x) => x.vesselId === vessel.id);
      const ownActive = own.filter((x) => x.status === "ACTIVE");
      if (ownActive.length === 1) typeId = ownActive[0].id;
      else if (ownActive.length > 1) return vesselFail("INVALID_INPUT", "เรือลำนี้มีประเภทเคบินหลายแบบ — เลือกประเภทสำหรับแม่แบบ");
      else if (own.some((x) => x.code === DEFAULT_CABIN_TYPE.code)) return vesselFail("INVALID_INPUT", `ประเภท ${DEFAULT_CABIN_TYPE.code} ของเรือลำนี้เลิกใช้แล้ว — เลือกประเภทสำหรับแม่แบบ`);
      else {
        typeId = newId("vct_");
        await tx.$executeRaw`INSERT INTO "VesselCabinType" ("id", "tenantId", "unitId", "vesselId", "code", "name", "description", "basePriceMinor", "currency", "photoFileIds", "sortOrder", "status", "createdAt", "updatedAt")
          VALUES (${typeId}, ${g.tenantId}, ${g.unitId}, ${vessel.id}, ${DEFAULT_CABIN_TYPE.code}, ${JSON.stringify(DEFAULT_CABIN_TYPE.name)}::jsonb, NULL, NULL, NULL, '{}'::text[], ${DEFAULT_CABIN_TYPE.sortOrder}, 'ACTIVE', ${NOW_SQL}, ${NOW_SQL})`;
        await auditTx(tx, g, "trips.cabintype.create", "VesselCabinType", typeId, { code: DEFAULT_CABIN_TYPE.code, vesselId: vessel.id, via: "template" });
      }
    }
    const w = await writePlan(tx, g, vessel, ver, templatePayload(v.template, typeId));
    if (isVesselFail(w)) return w;
    const revision = await bumpDraft(tx, g, ver, v.idempotencyKey, hash);
    await auditTx(tx, g, "trips.deckplan.template", "VesselDeckPlanVersion", ver.id, { vesselId: vessel.id, template: v.template, cabinTypeId: typeId, revision });
    return { ok: true as const, versionId: ver.id, revision, issues: w.issues, replayed: false, cabinTypeId: typeId };
  });
}

/** ทิ้งร่าง: ลบลูกแล้วลบเวอร์ชัน (V5 ยอมร่าง) · ลบโปรไฟล์ของกุญแจที่ไม่มีเคบินใดอ้างแล้ว (= ไม่เคยอยู่ในเวอร์ชันอื่น) */
export async function discardDraft(ctx: VCtx, input: unknown): Promise<{ ok: true; versionId: string } | VesselFail> {
  const p = discardDraftInput.safeParse(input);
  if (!p.success) return zodFail(p.error);
  const v = p.data;
  const g = await vesselGate(ctx, v.unitId, "edit");
  if (isVesselFail(g)) return g;
  return vtx(g, async (tx) => {
    const ch = await lockVersionChain(tx, g, v.versionId, "UPDATE");
    if (isVesselFail(ch)) return ch;
    const { vessel, ver } = ch;
    if (ver.status !== "DRAFT") return vesselFail("NOT_DRAFT");
    if (ver.revision !== v.expectedRevision) return vesselFail("STALE");
    const T = Prisma.sql`"tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "versionId" = ${ver.id}`;
    await tx.$executeRaw`DELETE FROM "VesselBerth" WHERE ${T}`;
    await tx.$executeRaw`DELETE FROM "VesselCabin" WHERE ${T}`;
    await tx.$executeRaw`DELETE FROM "VesselDeck" WHERE ${T}`;
    await tx.$executeRaw`DELETE FROM "VesselDeckPlanVersion" WHERE "id" = ${ver.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" = 'DRAFT'`;
    const gone = await tx.$executeRaw`
      DELETE FROM "VesselCabinProfile" p WHERE p."tenantId" = ${g.tenantId} AND p."unitId" = ${g.unitId} AND p."vesselId" = ${vessel.id}
        AND NOT EXISTS (SELECT 1 FROM "VesselCabin" c WHERE c."vesselId" = p."vesselId" AND c."cabinKey" = p."cabinKey")`;
    await auditTx(tx, g, "trips.deckplan.discard", "VesselDeckPlanVersion", ver.id, { vesselId: vessel.id, version: ver.version, revision: ver.revision, profilesRemoved: gone });
    return { ok: true as const, versionId: ver.id };
  });
}

// ═══════════════════════ a2: รอบ · แถวเตียง · ผลกระทบ (ใบ §4 · มติรอบ 1–4 · SN-A3…A8) ═══════════════════════
// 🔴 ลำดับล็อก: Vessel FOR UPDATE → แถวเวอร์ชัน FOR UPDATE (publish/retire) → 1a TripDeparture (เรียง id) → อ่านซ้ำชุดรอบ (≤ 3 ครั้ง แล้ว BUSY)
//    → 1c TripUnit (departureId, sortKey, id) → คำนวณผลกระทบใต้ล็อก → เขียนแบบชุด → audit/outbox · ถือ 1a แล้วไม่ล็อก/เขียนตาราง Vessel* (อ่านเฉย ๆ เท่านั้น · MN-3)
// 🔴 SQL แบบชุดเท่านั้น (MJ-7) · ใส่ tenantId + unitId ทุกคำสั่ง · ตัวนับ/สถานะด้วยรูปคำสั่ง (8) + ตัวช่วยเดิมของ departures.ts (MN-4) · ไม่แตะ TripBookingItem/snapshot
type DepRow = {
  id: string;
  localDate: string;
  status: string;
  capacity: number;
  sold: number;
  held: number;
  reserved: number;
  version: number;
  v: string | null;
  vesselId: string | null;
  productId: string;
  minPax: number | null;
};
type StaleRow = DepRow & { target: string };
type UnitDb = ImpactUnit & { departureId: string };
type PubRow = { id: string; eff: string | null; report: unknown };
type VerMeta = { id: string; vesselId: string; status: string };
const DEP_COLS = Prisma.raw(
  `d."id", to_char(d."localDate", 'YYYY-MM-DD') AS "localDate", d."status", d."capacity", d."sold", d."held", d."reserved", d."version", d."deckPlanVersionId" AS "v", d."vesselId", d."productId", d."minPax"`,
);
const EVENT_STATUS = "trips.departure.status_changed";
const PERM_BOOKING_VIEW = "trips.booking.view";
const byLocalDate = (a: { localDate: string; id: string }, b: { localDate: string; id: string }) =>
  a.localDate < b.localDate ? -1 : a.localDate > b.localDate ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

/** รอบที่ต้องย้ายเมื่อเผยแพร่ (ใบ §4.1 + MJ-2): เรือตรง · มีผัง · ไม่ใช่เวอร์ชันนี้ · localDate ≥ วันเริ่มใช้ · ยังไม่เริ่ม · ไม่ CANCELLED (รวม CLOSED) · ยังไม่ปิดทริป — ≤ REPOINT_MAX+1 แถว + total */
async function departuresToRepoint(tx: Q, g: Gate, vesselId: string, versionId: string, eff: string, now: Date): Promise<{ rows: DepRow[]; total: number }> {
  const rows = await tx.$queryRaw<(DepRow & { total: number })[]>`
    SELECT ${DEP_COLS}, (count(*) OVER ())::int AS "total" FROM "TripDeparture" d
    WHERE d."tenantId" = ${g.tenantId} AND d."unitId" = ${g.unitId} AND d."vesselId" = ${vesselId}
      AND d."deckPlanVersionId" IS NOT NULL AND d."deckPlanVersionId" <> ${versionId}
      AND d."localDate" >= ${eff}::date AND d."startsAt" > ${now.toISOString()}::timestamp AND d."status" <> 'CANCELLED'
      AND NOT EXISTS (SELECT 1 FROM "TripDepartureClose" c WHERE c."tenantId" = d."tenantId" AND c."departureId" = d."id")
    ORDER BY d."localDate", d."id" LIMIT ${REPOINT_MAX + 1}`;
  return { rows, total: Number(rows[0]?.total ?? 0) };
}
/** รอบค้างของเรือ (deckPlanVersionId ≠ E(localDate)) + เป้า E(localDate) · เรียง (localDate, id) */
async function staleRows(tx: Q, g: Gate, vesselId: string, now: Date, onlyIds?: readonly string[]): Promise<StaleRow[]> {
  return tx.$queryRaw<StaleRow[]>`
    SELECT ${DEP_COLS}, e."id" AS "target" FROM ${staleDepartureFromSql(g, vesselId, now)}
      ${onlyIds ? Prisma.sql`AND d."id" = ANY(${[...onlyIds]}::text[])` : Prisma.empty}
    ORDER BY d."localDate", d."id" LIMIT 10000`;
}
const LOCK_RETRY = "lockRetry";
const BUSY_DEPS = "ทริปของเรือลำนี้เปลี่ยนระหว่างทำรายการ — ลองใหม่อีกครั้ง";
/**
 * ล็อก 1a ชุดรอบครั้งเดียว (เรียง id) → อ่านซ้ำ · ชุดใหม่มีรอบที่ไม่ได้ล็อก ⇒ ไม่ล็อกต่อท้าย (ลำดับ id จะเสีย)
 * คืนผลพลาดชนิด "ลองใหม่" ⇒ vtx ย้อนทั้งธุรกรรม แล้ว vtxLockRetry เริ่มใหม่ทั้งชุด (รอบแก้เดียว MINOR-1 · CC §D.5)
 */
async function lockDepartureSet<T extends { id: string }>(tx: Q, g: Gate, first: readonly T[], reread: () => Promise<T[]>): Promise<T[] | VesselFail> {
  const ids = first.map((d) => d.id);
  if (ids.length) await tx.$queryRaw`SELECT "id" FROM "TripDeparture" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "id" = ANY(${ids}::text[]) ORDER BY "id" FOR UPDATE`;
  const locked = new Set(ids);
  const again = await reread();
  if (again.every((d) => locked.has(d.id))) return again;
  return vesselFail("BUSY", BUSY_DEPS, { [LOCK_RETRY]: true });
}
/** ธุรกรรมที่ล็อกชุดรอบ: ชุดเปลี่ยนหลังล็อก ⇒ ย้อนแล้วเริ่มใหม่ทั้งธุรกรรม สูงสุด 3 ครั้ง แล้ว BUSY */
async function vtxLockRetry<T>(g: Gate, fn: (tx: Tx) => Promise<T | VesselFail>): Promise<T | VesselFail> {
  for (let i = 0; i < 3; i++) {
    const r = await vtx(g, fn);
    if (isVesselFail(r) && r.details?.[LOCK_RETRY] === true) continue;
    return r;
  }
  return vesselFail("BUSY", BUSY_DEPS);
}
/** 1c: แถวเตียงของรอบ เรียง (departureId, sortKey, id) */
async function unitsOf(tx: Q, g: Gate, depIds: readonly string[], lock: boolean): Promise<UnitDb[]> {
  if (!depIds.length) return [];
  return tx.$queryRaw<UnitDb[]>`
    SELECT "id", "departureId", "berthId", "cabinId", "sortKey", "status", "holdId", "bookingItemId", "allotmentId" FROM "TripUnit"
    WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ANY(${[...depIds]}::text[])
    ORDER BY "departureId", "sortKey", "id" ${Prisma.raw(lock ? "FOR UPDATE" : "")}`;
}
async function versionMetas(tx: Q, g: Gate, ids: readonly string[]): Promise<Map<string, VerMeta>> {
  if (!ids.length) return new Map();
  const rows = await tx.$queryRaw<VerMeta[]>`
    SELECT "id", "vesselId", "status" FROM "VesselDeckPlanVersion" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "id" = ANY(${[...ids]}::text[])`;
  return new Map(rows.map((r) => [r.id, r] as [string, VerMeta]));
}
/** TRIPS L1.3a1 ▸ ส่งออกให้ทางสร้างรอบ Liveaboard (ใบ L1.3 §2.2 · SN-8) — ผู้เรียกถือ Vessel FOR SHARE ก่อนอ่าน ◂ */
export async function publishedOf(tx: Q, g: Gate, vesselId: string): Promise<PubRow[]> {
  return tx.$queryRaw<PubRow[]>`
    SELECT "id", to_char("effectiveFrom", 'YYYY-MM-DD') AS "eff", "impactReport" AS "report" FROM "VesselDeckPlanVersion"
    WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "vesselId" = ${vesselId} AND "status" = 'PUBLISHED' ORDER BY "effectiveFrom" DESC`;
}
/** ผังหลายเวอร์ชันในคำสั่งชุด (3 คำสั่ง) */
async function readPlansMany(tx: Q, g: Gate, ids: readonly string[]): Promise<Map<string, PlanRows>> {
  const out = new Map<string, PlanRows>();
  const want = [...new Set(ids)];
  if (!want.length) return out;
  for (const id of want) out.set(id, { decks: [], cabins: [], berths: [] });
  const decks = await tx.$queryRaw<(DeckRowDb & { versionId: string })[]>`
    SELECT "id", "versionId", "name", "sortOrder", "canvas", "areas", "backgroundFileId" FROM "VesselDeck"
    WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "versionId" = ANY(${want}::text[]) ORDER BY "sortOrder", "id"`;
  const cabins = await tx.$queryRaw<(CabinRowDb & { versionId: string })[]>`
    SELECT "id", "versionId", "deckId", "cabinKey", "code", "cabinTypeId", "bedType", "sellPerBerth", "sortOrder", "layout" FROM "VesselCabin"
    WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "versionId" = ANY(${want}::text[]) ORDER BY "sortOrder", "id"`;
  const berths = await tx.$queryRaw<(BerthRowDb & { versionId: string })[]>`
    SELECT "id", "versionId", "cabinId", "berthKey", "code", "sortOrder", "sortKey", "bedKind", "sellable" FROM "VesselBerth"
    WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "versionId" = ANY(${want}::text[]) ORDER BY "sortKey", "id"`;
  for (const d of decks) out.get(d.versionId)?.decks.push(d);
  for (const c of cabins) out.get(c.versionId)?.cabins.push(c);
  for (const b of berths) out.get(b.versionId)?.berths.push(b);
  return out;
}
/** blockedUnitIds ของรอบจากรายการตรึงของทุกเวอร์ชัน PUBLISHED (B-1 = บันทึกเหตุผลการปิด) */
function reopenMapOf(pubs: readonly PubRow[]): Map<string, PinnedEntry[]> {
  const m = new Map<string, PinnedEntry[]>();
  for (const p of pubs) for (const e of pinnedEntriesOf(p.report)) (m.get(e.departureId) ?? m.set(e.departureId, []).get(e.departureId)!).push(e);
  return m;
}
/** รอบแก้เดียว MINOR-2: ใช้ blockedUnitIds เฉพาะรายการตรึงที่ fromVersionId = ผังที่รอบชี้อยู่ตอนนี้ (รอบที่ย้ายไปแล้ว id ในรายการเก่าหมดความหมาย) */
function reopenIdsFor(m: Map<string, PinnedEntry[]>, dep: DepRow): Set<string> {
  return new Set((m.get(dep.id) ?? []).filter((e) => e.fromVersionId !== null && e.fromVersionId === dep.v).flatMap((e) => e.blockedUnitIds));
}

const EMPTY_ROWS: PlanRows = { decks: [], cabins: [], berths: [] };
type Analyzed = { dep: DepRow; to: string; toRows: PlanRows; fromVersionId: string | null; fromRows: PlanRows | null; units: UnitDb[]; impact: DepImpact };
/** ผลกระทบของแต่ละรอบ (ผังเดิมของรอบ → ผัง to) — ผังของเรือลำอื่น/ไม่พบ ⇒ integrity */
async function analyzeDeps(tx: Q, g: Gate, vesselId: string, deps: readonly (DepRow & { to: string })[], units: readonly UnitDb[], known?: Map<string, PlanRows>): Promise<Analyzed[]> {
  const fromIds = [...new Set(deps.map((d) => d.v).filter((x): x is string => !!x))];
  const metas = await versionMetas(tx, g, fromIds);
  const own = fromIds.filter((id) => metas.get(id)?.vesselId === vesselId);
  const need = [...new Set([...own, ...deps.map((d) => d.to)])].filter((id) => !known?.has(id));
  const plans = await readPlansMany(tx, g, need);
  for (const [k, v] of known ?? []) plans.set(k, v);
  const byDep = new Map<string, UnitDb[]>();
  for (const u of units) (byDep.get(u.departureId) ?? byDep.set(u.departureId, []).get(u.departureId)!).push(u);
  return deps.map((d) => {
    const meta = d.v ? metas.get(d.v) : undefined;
    const vesselOk = !!meta && meta.vesselId === vesselId && d.vesselId === vesselId;
    const fromRows = meta && vesselOk ? (plans.get(meta.id) ?? null) : null;
    const from: FromPlan = meta ? { rows: fromRows ?? EMPTY_ROWS, vesselOk, status: meta.status } : null;
    const us = byDep.get(d.id) ?? [];
    const toRows = plans.get(d.to) ?? EMPTY_ROWS;
    const impact = departureImpact(from, toRows, us, d);
    return { dep: d, to: d.to, toRows, fromVersionId: d.v, fromRows, units: us, impact };
  });
}
const needsPin = (a: Analyzed) => a.impact.integrity !== null || a.impact.affected.length > 0;

// ── รายงาน (ImpactReport · ไม่มีข้อมูลบุคคล · เลขจองเฉพาะผู้มี trips.booking.view · MN-7) ──
type BookingRef = { bookingId: string; code: string };
async function bookingRefs(tx: Q, g: VGate, analyzed: readonly Analyzed[]): Promise<Map<string, BookingRef> | null> {
  if (!g.can(PERM_BOOKING_VIEW)) return null;
  const items = [...new Set(analyzed.flatMap((a) => a.impact.affected.map((x) => x.bookingItemId).filter((x): x is string => !!x)))];
  if (!items.length) return new Map();
  const rows = await tx.$queryRaw<{ itemId: string; bookingId: string; code: string }[]>`
    SELECT i."id" AS "itemId", b."id" AS "bookingId", b."code" FROM "TripBookingItem" i
    JOIN "TripBooking" b ON b."id" = i."bookingId" AND b."tenantId" = i."tenantId" AND b."unitId" = i."unitId"
    WHERE i."tenantId" = ${g.tenantId} AND i."unitId" = ${g.unitId} AND i."id" = ANY(${items}::text[])`;
  return new Map(rows.map((r) => [r.itemId, { bookingId: r.bookingId, code: r.code }] as [string, BookingRef]));
}
function affectedOut(a: AffectedUnit, refs: Map<string, BookingRef> | null): Record<string, unknown> {
  const ref = refs && a.bookingItemId ? refs.get(a.bookingItemId) : undefined;
  return {
    tripUnitId: a.tripUnitId,
    berthKey: a.berthKey,
    cabinCode: a.cabinCode,
    status: a.status,
    kind: a.kind,
    changed: a.changed,
    ...(ref ? { bookingId: ref.bookingId, bookingNo: ref.code } : {}),
    ...(a.holdId ? { holdId: a.holdId } : {}),
    ...(a.allotmentId ? { allotmentId: a.allotmentId } : {}),
  };
}
type Reason = "IMPACT" | "INTEGRITY" | "SHOP";
type WillBlock = { tripUnitId: string; cabinCode: string; berthCode: string };
type EntryOut = {
  departureId: string;
  localDate: string;
  fromVersionId: string | null;
  action: "REPOINT" | "PIN";
  reason: Reason | null;
  affected: Record<string, unknown>[];
  blockedUnitIds: string[];
  /** งานเสริมหลังจอ b1: แถว FREE ที่จะถูกปิดขายถ้าตรึงรอบนี้ (เฉพาะตัวอย่าง/details · ไม่อยู่ใน impactReport ที่เก็บ) */
  willBlock?: WillBlock[];
};
/** ชุดแถวที่ปิดเมื่อตรึง (B-1 · INTEGRITY ไม่ปิด · มติรอบ 4 ข้อ 4) — ตัวเดียวที่ publish ใช้ปิดจริงและตัวอย่างใช้แสดง */
const pinBlockOf = (a: Analyzed): string[] => (a.impact.integrity ? [] : a.impact.pinBlockIds);
function willBlockOf(a: Analyzed): WillBlock[] {
  const rows = a.fromRows;
  const unit = new Map(a.units.map((u) => [u.id, u] as [string, UnitDb]));
  const berth = new Map((rows?.berths ?? []).map((b) => [b.id, b] as [string, BerthRowDb]));
  const cabin = new Map((rows?.cabins ?? []).map((c) => [c.id, c] as [string, CabinRowDb]));
  return pinBlockOf(a).map((id) => {
    const b = berth.get(unit.get(id)?.berthId ?? "");
    return { tripUnitId: id, cabinCode: (b ? cabin.get(b.cabinId)?.code : undefined) ?? "", berthCode: b?.code ?? "" };
  });
}
/** แถวรายรอบ — pinned (ผลจริง) หรือ ไม่ระบุ (ตัวอย่าง: PIN เมื่อกระทบ/integrity) */
function entryOf(a: Analyzed, refs: Map<string, BookingRef> | null, pinned?: { blocked: string[] }): EntryOut {
  const reason: Reason | null = a.impact.integrity ? "INTEGRITY" : a.impact.affected.length ? "IMPACT" : pinned ? "SHOP" : null;
  return {
    departureId: a.dep.id,
    localDate: a.dep.localDate,
    fromVersionId: a.fromVersionId,
    action: pinned || reason ? "PIN" : "REPOINT",
    reason,
    affected: a.impact.affected.map((x) => affectedOut(x, refs)),
    blockedUnitIds: pinned?.blocked ?? [],
    ...(pinned ? {} : { willBlock: willBlockOf(a) }),
  };
}
function impactWarnings(analyzed: readonly Analyzed[]): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  for (const a of analyzed) {
    if (a.impact.integrity)
      out.push({ code: "DEPARTURE_INTEGRITY", departureId: a.dep.id, localDate: a.dep.localDate, messageTh: `ทริปวันที่ ${a.dep.localDate}: ข้อมูลเตียงไม่สอดคล้อง (${a.impact.integrity.why}) — ต้องตรึงไว้กับผังเดิมจนกว่าจะแก้ข้อมูล` });
    for (const c of a.impact.cabinCodeChanges)
      out.push({ code: "CABIN_CODE_CHANGED", departureId: a.dep.id, localDate: a.dep.localDate, cabinKey: c.cabinKey, from: c.from, to: c.to, messageTh: `ทริปวันที่ ${a.dep.localDate}: รหัสเคบิน ${c.from} จะเปลี่ยนเป็น ${c.to} (มีการจองในเคบินนี้ — แจ้งแขก/ออกเอกสารใหม่)` });
  }
  return out;
}
async function bookingCount(tx: Q, g: Gate, depIds: readonly string[]): Promise<number> {
  if (!depIds.length) return 0;
  const r = await tx.$queryRaw<{ n: number }[]>`
    SELECT count(DISTINCT "bookingId")::int AS "n" FROM "TripBookingItem" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ANY(${[...depIds]}::text[]) AND "active"`;
  return Number(r[0]?.n ?? 0);
}
/** before = รอบอนาคตไม่ CANCELLED ก่อนวันเริ่มใช้ (+ จำนวนการจอง · OC-4) */
async function beforeSummary(tx: Q, g: Gate, vesselId: string, eff: string, now: Date): Promise<{ departures: number; bookings: number }> {
  const r = await tx.$queryRaw<{ deps: number; bookings: number }[]>`
    WITH b AS (SELECT "id" FROM "TripDeparture" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "vesselId" = ${vesselId}
      AND "localDate" < ${eff}::date AND "startsAt" > ${now.toISOString()}::timestamp AND "status" <> 'CANCELLED')
    SELECT (SELECT count(*) FROM b)::int AS "deps",
      (SELECT count(DISTINCT i."bookingId") FROM "TripBookingItem" i WHERE i."tenantId" = ${g.tenantId} AND i."unitId" = ${g.unitId} AND i."departureId" IN (SELECT "id" FROM b) AND i."active")::int AS "bookings"`;
  return { departures: Number(r[0]?.deps ?? 0), bookings: Number(r[0]?.bookings ?? 0) };
}

// ── เขียนแบบชุด (§4.3 · B-1 · มติรอบ 4 ข้อ 3) ──
type Move = { dep: DepRow; to: string; plan: RepointPlan };
type CapChange = { dep: DepRow; ids: string[] };
/**
 * ทุกคำสั่งเป็นชุด: ปิด (FREE→BLOCKED) · เปิดคืน (BLOCKED→FREE) · UPDATE แถวที่ย้าย · DELETE · INSERT · UPDATE รอบ (รูปคำสั่ง (8) + สถานะด้วยตัวช่วยเดิม setFull:true)
 * จำนวนแถวต้องตรงทุกคำสั่ง (ถือ 1a+1c อยู่ — ไม่ตรง = ข้อมูลเปลี่ยนใต้ล็อก ⇒ ย้อนทั้งธุรกรรม) · สถานะเปลี่ยน ⇒ outbox trips.departure.status_changed
 */
async function applyChanges(tx: Tx, g: Gate, moves: readonly Move[], blocks: readonly CapChange[], reopens: readonly CapChange[], now: Date): Promise<void> {
  const busy = () => abortV(vesselFail("BUSY", "ข้อมูลเตียงของทริปเปลี่ยนระหว่างทำรายการ — ลองใหม่อีกครั้ง"));
  const T = Prisma.sql`"tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`;
  const blockIds = blocks.flatMap((b) => b.ids);
  if (blockIds.length) {
    const n = await tx.$executeRaw`UPDATE "TripUnit" SET "status" = 'BLOCKED', "version" = "version" + 1, "updatedAt" = ${NOW_SQL} WHERE ${T} AND "id" = ANY(${blockIds}::text[]) AND "status" = 'FREE'`;
    if (n !== blockIds.length) busy();
  }
  const reopenIds = reopens.flatMap((b) => b.ids);
  if (reopenIds.length) {
    const n = await tx.$executeRaw`UPDATE "TripUnit" SET "status" = 'FREE', "version" = "version" + 1, "updatedAt" = ${NOW_SQL}
      WHERE ${T} AND "id" = ANY(${reopenIds}::text[]) AND "status" = 'BLOCKED' AND "holdId" IS NULL AND "bookingItemId" IS NULL AND "allotmentId" IS NULL`;
    if (n !== reopenIds.length) busy();
  }
  const ups = moves.flatMap((m) => m.plan.updates);
  if (ups.length) {
    const n = await tx.$executeRaw`UPDATE "TripUnit" AS u SET "berthId" = x."b", "cabinId" = x."c", "sortKey" = x."s", "status" = x."st", "version" = u."version" + 1, "updatedAt" = ${NOW_SQL}
      FROM unnest(${ups.map((r) => r.id)}::text[], ${ups.map((r) => r.berthId)}::text[], ${ups.map((r) => r.cabinId)}::text[], ${ups.map((r) => r.sortKey)}::text[], ${ups.map((r) => r.status)}::text[]) AS x("uid", "b", "c", "s", "st")
      WHERE u."id" = x."uid" AND u."tenantId" = ${g.tenantId} AND u."unitId" = ${g.unitId}`;
    if (n !== ups.length) busy();
  }
  const dels = moves.flatMap((m) => m.plan.deletes);
  if (dels.length) {
    const n = await tx.$executeRaw`DELETE FROM "TripUnit" WHERE ${T} AND "id" = ANY(${dels}::text[]) AND "status" IN ('FREE', 'BLOCKED') AND "holdId" IS NULL AND "bookingItemId" IS NULL AND "allotmentId" IS NULL`;
    if (n !== dels.length) busy();
  }
  const ins = moves.flatMap((m) => m.plan.inserts.map((r) => ({ ...r, dep: m.dep.id })));
  if (ins.length) {
    await tx.$executeRaw`INSERT INTO "TripUnit" ("id", "tenantId", "unitId", "departureId", "berthId", "cabinId", "sortKey", "status", "version", "createdAt", "updatedAt")
      SELECT x."id", ${g.tenantId}, ${g.unitId}, x."d", x."b", x."c", x."s", x."st", 0, ${NOW_SQL}, ${NOW_SQL}
      FROM unnest(${ins.map((r) => r.id)}::text[], ${ins.map((r) => r.dep)}::text[], ${ins.map((r) => r.berthId)}::text[], ${ins.map((r) => r.cabinId)}::text[], ${ins.map((r) => r.sortKey)}::text[], ${ins.map((r) => r.status)}::text[]) AS x("id", "d", "b", "c", "s", "st")`;
  }
  const deps: { dep: DepRow; cap: number; ver: string | null }[] = [
    ...moves.map((m) => ({ dep: m.dep, cap: m.plan.capacity, ver: m.to as string | null })),
    ...blocks.filter((b) => b.ids.length).map((b) => ({ dep: b.dep, cap: b.dep.capacity - b.ids.length, ver: b.dep.v })),
    ...reopens.filter((b) => b.ids.length).map((b) => ({ dep: b.dep, cap: b.dep.capacity + b.ids.length, ver: b.dep.v })),
  ];
  if (!deps.length) return;
  if (new Set(deps.map((d) => d.dep.id)).size !== deps.length) busy(); // ชุดย้าย/ปิด/เปิดคืนต้องไม่ซ้อนกัน (ไม่ควรเกิด)
  const c = { capacity: Prisma.sql`x."cap"`, used: Prisma.sql`(d."sold" + d."held")`, sold: Prisma.sql`d."sold"` };
  const nowIso = now.toISOString();
  // รูปคำสั่ง (8): WHERE sold + held + reserved <= ความจุใหม่ · 0 แถว ⇒ ย้อนทั้งธุรกรรม (ไม่ควรเกิด) · สถานะ/guaranteedAt ด้วยตัวช่วยเดิม (MN-4 · setFull)
  const out = await tx.$queryRaw<{ id: string; status: string; version: number; sold: number; minPax: number | null; productId: string }[]>`
    UPDATE "TripDeparture" AS d SET "capacity" = x."cap", "deckPlanVersionId" = x."ver",
      "status" = ${departureStatusAfterCountersSql(c, { setFull: true })}, "guaranteedAt" = ${departureGuaranteedAtAfterCountersSql(c, { setFull: true, nowIso })},
      "version" = d."version" + 1, "updatedAt" = ${NOW_SQL}
    FROM unnest(${deps.map((x) => x.dep.id)}::text[], ${deps.map((x) => x.cap)}::int[], ${deps.map((x) => x.ver)}::text[]) AS x("did", "cap", "ver")
    WHERE d."id" = x."did" AND d."tenantId" = ${g.tenantId} AND d."unitId" = ${g.unitId} AND d."sold" + d."held" + d."reserved" <= x."cap"
    RETURNING d."id", d."status", d."version", d."sold", d."minPax", d."productId"`;
  if (out.length !== deps.length) busy();
  const old = new Map(deps.map((x) => [x.dep.id, x.dep.status] as [string, string]));
  const events = out
    .filter((r) => old.get(r.id) !== r.status)
    .map((r) => ({
      tenantId: g.tenantId,
      unitId: g.unitId,
      type: EVENT_STATUS,
      idempotencyKey: `${EVENT_STATUS}:${r.id}:${r.version}`,
      // รูป payload เดียวกับ departures.ts (emitDeparture)
      payload: { departureId: r.id, productId: r.productId, unitId: g.unitId, status: r.status, paxSold: r.sold, minPax: r.minPax },
    }));
  if (events.length) await emitOutboxMany(tx, events);
}
async function auditMany(tx: Tx, g: Gate, rows: readonly { action: string; targetType: string; targetId: string; after: Prisma.InputJsonValue }[]): Promise<void> {
  if (!rows.length) return;
  await tx.auditLog.createMany({
    data: rows.map((r) => ({ tenantId: g.tenantId, unitId: g.unitId, actorType: g.actorType, actorId: g.actorId, action: r.action, targetType: r.targetType, targetId: r.targetId, after: r.after })),
  });
}
const moveAudit = (vesselId: string, m: Move, via: string) => ({
  action: "trips.deckplan.repoint",
  targetType: "TripDeparture",
  targetId: m.dep.id,
  after: { vesselId, fromVersionId: m.dep.v, toVersionId: m.to, capacity: m.plan.capacity, updated: m.plan.updates.length, deleted: m.plan.deletes.length, inserted: m.plan.inserts.length, via },
});

// ═══════════════════════ previewImpact · publishVersion ═══════════════════════
type PublishScan = { deps: DepRow[]; total: number; analyzed: Analyzed[]; token: string };
/** ผลกระทบของการเผยแพร่ ver ด้วยวันเริ่มใช้ eff (deps = ชุดรอบที่ต้องย้าย · lock = ล็อก 1c) — ใช้ร่วม preview (ไม่ล็อก) / publish (ใต้ล็อก) / VM */
async function scanPublish(tx: Q, g: Gate, vesselId: string, verId: string, toRows: PlanRows, eff: string, deps: DepRow[], total: number, lock: boolean): Promise<PublishScan> {
  const units = await unitsOf(tx, g, deps.map((d) => d.id), lock);
  const analyzed = await analyzeDeps(tx, g, vesselId, deps.map((d) => ({ ...d, to: verId })), units, new Map([[verId, toRows]]));
  const token = sha256(impactTokenCanon(verId, eff, analyzed.map((a) => ({ departureId: a.dep.id, fromVersionId: a.fromVersionId, impact: a.impact }))));
  return { deps, total, analyzed, token };
}
function tooMany(total: number): VesselFail {
  return vesselFail("REPOINT_TOO_MANY", `มีทริปที่ต้องย้ายไปผังใหม่ ${total} ทริป เกินที่ทำได้ในครั้งเดียว (${REPOINT_MAX}) — เลือกวันเริ่มใช้ที่ช้ากว่านี้ ให้มีทริปที่ต้องย้ายน้อยลง`, { total, max: REPOINT_MAX });
}
async function reportOf(tx: Q, g: VGate, vesselId: string, verId: string, eff: string, now: Date, scan: PublishScan, entries: EntryOut[], extraWarnings: Record<string, unknown>[] = []) {
  const pubs = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "VesselDeckPlanVersion" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "vesselId" = ${vesselId} AND "status" = 'PUBLISHED' ORDER BY "effectiveFrom" DESC`;
  return {
    fromVersionIds: pubs.map((p) => p.id),
    toVersionId: verId,
    effectiveFrom: eff,
    computedAt: now.toISOString(),
    before: await beforeSummary(tx, g, vesselId, eff, now),
    after: { departures: scan.total, bookings: await bookingCount(tx, g, scan.deps.map((d) => d.id)) },
    departures: entries,
    warnings: [...extraWarnings, ...impactWarnings(scan.analyzed)],
  };
}

/**
 * ตัวอย่างผลกระทบของร่าง (SN-A3 · ใบ §2.3 · §4.1) — สิทธิ์ดู · อ่านไม่ล็อก ไม่เขียน · token = sha256 ของชุดรอบ + แถวกระทบ + สถานะ (MN-6)
 * ร่างเท่านั้น (เผยแพร่แล้ว ⇒ NOT_DRAFT · OC-1) · รอบต้องย้าย > 300 ⇒ ok + คำเตือน REPOINT_TOO_MANY (เผยแพร่จะถูกปฏิเสธ)
 */
export async function previewImpact(ctx: VCtx, input: unknown, opts?: VOpts): Promise<{ ok: true; report: Record<string, unknown>; impactToken: string } | VesselFail> {
  const p = previewImpactInput.safeParse(input);
  if (!p.success) return zodFail(p.error);
  const v = p.data;
  const now = nowOfV(opts);
  if (!now) return vesselFail("INVALID_INPUT", "เวลาไม่ถูกต้อง");
  const g = await vesselGate(ctx, v.unitId, "view");
  if (isVesselFail(g)) return g;
  const db = unitDb(g);
  const ver = await readVersion(db, g, v.versionId, false);
  if (!ver) return vesselFail("NOT_FOUND");
  if (ver.status !== "DRAFT") return vesselFail("NOT_DRAFT");
  const r = await previewCore(db, g, ver.vesselId, ver.id, v.effectiveFrom, now);
  return { ok: true, report: r.report, impactToken: r.token };
}
async function previewCore(db: Q, g: VGate, vesselId: string, verId: string, eff: string, now: Date, withRefs = true): Promise<{ report: Record<string, unknown>; token: string; ready: boolean }> {
  const found = await departuresToRepoint(db, g, vesselId, verId, eff, now);
  const toRows = await readPlanRows(db, g, verId);
  if (found.total > REPOINT_MAX) {
    const scan: PublishScan = { deps: [], total: found.total, analyzed: [], token: sha256(`too-many|${verId}|${eff}|${found.total}`) };
    const w = { code: "REPOINT_TOO_MANY", total: found.total, max: REPOINT_MAX, messageTh: tooMany(found.total).message };
    return { report: await reportOf(db, g, vesselId, verId, eff, now, scan, [], [w]), token: scan.token, ready: false };
  }
  const scan = await scanPublish(db, g, vesselId, verId, toRows, eff, found.rows, found.total, false);
  const refs = withRefs ? await bookingRefs(db, g, scan.analyzed) : null; // MINOR-6: เส้น VM ไม่ใช้เลขจอง
  const entries = scan.analyzed.map((a) => entryOf(a, refs));
  return { report: await reportOf(db, g, vesselId, verId, eff, now, scan, entries), token: scan.token, ready: !scan.analyzed.some(needsPin) };
}

/**
 * เผยแพร่ร่าง (ใบ §2.3 · §4.2 · B-1 · มติรอบ 4) — ลำดับ: Vessel FOR UPDATE → เวอร์ชัน FOR UPDATE → คีย์กันซ้ำ → NOT_DRAFT → STALE → เรือ ACTIVE → วันเริ่มใช้ → validatePlan
 *   → รอบต้องย้าย (> 300 ⇒ REPOINT_TOO_MANY · ไม่แตะอะไร) → pin/token (MN-6) → 1a (เรียง id + อ่านซ้ำ) → 1c → ผลกระทบใต้ล็อก
 *   → token ไม่ตรง ⇒ IMPACT_CHANGED · รอบกระทบ/integrity ไม่อยู่ใน pin ⇒ IMPACT_UNRESOLVED → ตรึง (ปิดแถว FREE ของเตียงกระทบ · INTEGRITY ไม่ปิด) + ย้ายที่เหลือ (คำสั่งชุด)
 *   → UPDATE เดียว DRAFT→PUBLISHED (+ impactReport แช่แข็ง) → audit (publish + repoint/pin ต่อรอบแบบชุด) → outbox trips.deckplan.published
 */
export async function publishVersion(
  ctx: VCtx,
  input: unknown,
  opts?: VOpts,
): Promise<{ ok: true; versionId: string; version: number; effectiveFrom: string; repointed: string[]; pinned: string[]; replayed: boolean } | VesselFail> {
  const p = publishVersionInput.safeParse(input);
  if (!p.success) return zodFail(p.error);
  const v = p.data;
  const now = nowOfV(opts);
  if (!now) return vesselFail("INVALID_INPUT", "เวลาไม่ถูกต้อง");
  const g: VGate | VesselFail = await vesselGate(ctx, v.unitId, "publish");
  if (isVesselFail(g)) return g;
  const hash = sha256(requestCanon("publish", { ...v, pin: v.pin ?? [] }));
  return vtxLockRetry(g, async (tx) => {
    const ch = await lockVersionChain(tx, g, v.versionId, "UPDATE");
    if (isVesselFail(ch)) return ch;
    const { vessel, ver } = ch;
    if (ver.lastIdemKey === v.idempotencyKey) {
      if (ver.lastIdemHash !== hash) return vesselFail("IDEMPOTENCY_MISMATCH");
      if (ver.status !== "DRAFT") return { ok: true as const, versionId: ver.id, version: ver.version, effectiveFrom: ver.eff ?? v.effectiveFrom, repointed: [], pinned: [], replayed: true };
    }
    if (ver.status !== "DRAFT") return vesselFail("NOT_DRAFT");
    if (ver.revision !== v.expectedRevision) return vesselFail("STALE");
    if (vessel.status !== "ACTIVE") return vesselFail("VESSEL_ARCHIVED");
    const today = utcToLocal(g.tz, now).ymd;
    if (v.effectiveFrom < today) return vesselFail("EFFECTIVE_IN_PAST", `วันเริ่มใช้ต้องไม่ก่อนวันนี้ (${today})`);
    const pubs = await publishedOf(tx, g, vessel.id);
    const last = pubs[0]?.eff ?? null;
    if (last !== null && v.effectiveFrom <= last) return vesselFail("EFFECTIVE_NOT_AFTER", `วันเริ่มใช้ต้องหลัง ${last} (วันเริ่มใช้ของผังที่เผยแพร่ล่าสุด)`);
    const rows = await readPlanRows(tx, g, ver.id);
    const issues = await validateRows(tx, g, vessel, ver, rows, rows);
    const errs = publishBlockingIssues(issues);
    if (errs.length) return vesselFail("PLAN_INVALID", undefined, { issues: errs });
    // มติรอบ 3 ข้อ 3 (mn-3): ผังที่ไม่มีเตียงขายได้ (รวมผังว่าง) เผยแพร่ไม่ได้ — ตรวจในบริการ (plan-core ไม่เปลี่ยน)
    if (!rows.berths.some((b) => b.sellable)) {
      const messageTh = "ผังนี้ไม่มีเตียงที่ขายได้ — เพิ่มเคบิน/เตียงที่ขายได้ก่อนเผยแพร่";
      return vesselFail("PLAN_INVALID", messageTh, { issues: [{ level: "ERROR", code: "NO_SELLABLE_BERTH", messageTh }] });
    }
    // ── รอบที่ต้องย้าย (§4.1 + MJ-2) · > 300 ⇒ ปฏิเสธทั้งคำขอ (มติรอบ 4 ข้อ 1) ──
    const found = await departuresToRepoint(tx, g, vessel.id, ver.id, v.effectiveFrom, now);
    if (found.total > REPOINT_MAX) return tooMany(found.total);
    const pinIds = [...new Set((v.pin ?? []).map((x) => x.departureId))];
    if (pinIds.length && !v.impactToken) return vesselFail("INVALID_INPUT", "ตรึงทริปต้องส่งรหัสผลกระทบ (impactToken) จากหน้าตรวจผลกระทบ");
    let deps: DepRow[] = [];
    let total = 0;
    if (found.rows.length) {
      const locked = await lockDepartureSet(tx, g, found.rows, async () => {
        const again = await departuresToRepoint(tx, g, vessel.id, ver.id, v.effectiveFrom, now);
        total = again.total;
        return again.rows;
      });
      if (isVesselFail(locked)) return locked;
      if (total > REPOINT_MAX) return tooMany(total);
      deps = locked;
    }
    const inSet = new Set(deps.map((d) => d.id));
    if (pinIds.some((id) => !inSet.has(id)))
      return vesselFail("INVALID_INPUT", deps.length ? "ทริปที่เลือกตรึงไม่อยู่ในรายการทริปที่ต้องย้ายไปผังนี้" : "ไม่มีรอบให้ตรึง (ไม่มีทริปที่ต้องย้ายไปผังนี้)");
    const pinSet = new Set(pinIds);
    // ── ผลกระทบใต้ล็อก 1a + 1c ──
    const scan = await scanPublish(tx, g, vessel.id, ver.id, rows, v.effectiveFrom, deps, total, true);
    if (deps.length) {
      const failReport = async () => {
        const refs = await bookingRefs(tx, g, scan.analyzed);
        return reportOf(tx, g, vessel.id, ver.id, v.effectiveFrom, now, scan, scan.analyzed.map((a) => entryOf(a, refs)));
      };
      if (v.impactToken && v.impactToken !== scan.token) return vesselFail("IMPACT_CHANGED", undefined, { report: await failReport() });
      const unresolved = scan.analyzed.filter((a) => needsPin(a) && !pinSet.has(a.dep.id));
      if (unresolved.length) return vesselFail("IMPACT_UNRESOLVED", undefined, { report: await failReport(), departureIds: unresolved.map((a) => a.dep.id) });
    }
    // ── ตรึง (B-1 · INTEGRITY ไม่ปิดแถว) + ย้ายที่เหลือ ──
    const reopen = reopenMapOf(pubs);
    const blocks: CapChange[] = [];
    const moves: Move[] = [];
    const entries: EntryOut[] = [];
    const keptBlocked: Record<string, unknown>[] = [];
    for (const a of scan.analyzed) {
      if (pinSet.has(a.dep.id)) {
        const ids = pinBlockOf(a);
        blocks.push({ dep: a.dep, ids });
        entries.push(entryOf(a, null, { blocked: ids }));
        continue;
      }
      const plan = repointPlan(a.fromRows ?? EMPTY_ROWS, rows, a.units, reopenIdsFor(reopen, a.dep));
      moves.push({ dep: a.dep, to: ver.id, plan });
      const { willBlock: _wb, ...stored } = entryOf(a, null); // impactReport ที่เก็บคงรูปเดิม (ไม่มี willBlock)
      void _wb;
      entries.push(stored);
      if (plan.keptBlocked.length)
        keptBlocked.push({ code: "BLOCKED_KEPT", departureId: a.dep.id, localDate: a.dep.localDate, count: plan.keptBlocked.length, messageTh: `ทริปวันที่ ${a.dep.localDate}: เตียงที่ปิดไว้ ${plan.keptBlocked.length} เตียงยังปิดอยู่ — เปิดขายเองที่หน้าทริปถ้าต้องการ` });
    }
    await applyChanges(tx, g, moves, blocks, [], now);
    // นับเตียงหลังล็อก (V3 · ตัวกันนับซ้ำใน UPDATE เดียวกัน)
    const cnt = (
      await tx.$queryRaw<{ n: number; s: number }[]>`
      SELECT count(*)::int AS "n", (count(*) FILTER (WHERE "sellable"))::int AS "s" FROM "VesselBerth" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "versionId" = ${ver.id}`
    )[0] ?? { n: 0, s: 0 };
    // ImpactReport ที่เก็บ (แช่แข็ง · ไม่มีเลขจอง/ข้อมูลบุคคล · MN-7) — รายการตรึงอยู่ในนี้
    const planWarnings = issues.filter((i) => i.level === "WARN").map((i) => ({ code: i.code, messageTh: i.messageTh }));
    const impactReport = await reportOf(tx, g, vessel.id, ver.id, v.effectiveFrom, now, scan, entries, [...planWarnings, ...keptBlocked]);
    const out = await tx.$queryRaw<{ id: string }[]>`
      UPDATE "VesselDeckPlanVersion" SET "status" = 'PUBLISHED', "publishedAt" = ${NOW_SQL}, "publishedById" = ${g.actorId}, "effectiveFrom" = ${v.effectiveFrom}::date,
        "berthCount" = ${Number(cnt.n)}, "sellableBerthCount" = ${Number(cnt.s)}, "impactReport" = ${JSON.stringify(impactReport)}::jsonb,
        "lastIdemKey" = ${v.idempotencyKey}, "lastIdemHash" = ${hash}, "revision" = "revision" + 1, "updatedAt" = ${NOW_SQL}
      WHERE "id" = ${ver.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" = 'DRAFT' RETURNING "id"`;
    if (!out.length) abortV(vesselFail("NOT_DRAFT"));
    const pinnedIds = blocks.map((b) => b.dep.id);
    await auditTx(tx, g, "trips.deckplan.publish", "VesselDeckPlanVersion", ver.id, {
      vesselId: vessel.id,
      version: ver.version,
      effectiveFrom: v.effectiveFrom,
      berthCount: Number(cnt.n),
      sellableBerthCount: Number(cnt.s),
      repointed: moves.length,
      pinned: pinnedIds.length,
    });
    const pinEntry = new Map(entries.map((e) => [e.departureId, e] as [string, EntryOut]));
    await auditMany(tx, g, [
      ...moves.map((m) => moveAudit(vessel.id, m, "publish")),
      ...blocks.map((b) => ({
        action: "trips.deckplan.pin",
        targetType: "TripDeparture",
        targetId: b.dep.id,
        after: { vesselId: vessel.id, versionId: ver.id, keptVersionId: b.dep.v, reason: pinEntry.get(b.dep.id)?.reason ?? null, blockedUnitIds: b.ids },
      })),
    ]);
    await emitOutbox(tx, {
      tenantId: g.tenantId,
      unitId: g.unitId,
      type: EVENT_PUBLISHED,
      idempotencyKey: `${EVENT_PUBLISHED}:${ver.id}`,
      payload: { vesselId: vessel.id, versionId: ver.id, effectiveFrom: v.effectiveFrom, unitId: g.unitId },
    });
    return { ok: true as const, versionId: ver.id, version: ver.version, effectiveFrom: v.effectiveFrom, repointed: moves.map((m) => m.dep.id), pinned: pinnedIds, replayed: false };
  });
}

// ═══════════════════════ repointDepartures (SN-A6 · ใบ §4.4 · มติรอบ 4 ข้อ 2) ═══════════════════════
type RepointOk = { ok: true; repointed: string[]; skipped: { departureId: string; reason: "IMPACT" | "INTEGRITY" | "OTHER_VESSEL" }[]; remaining: number };
function tooManyIds(total: number): VesselFail {
  return vesselFail("REPOINT_TOO_MANY", `ระบุทริป ${total} ทริป เกินที่ย้ายได้ในครั้งเดียว (${REPOINT_MAX}) — แบ่งเป็นหลายครั้ง`, { total, max: REPOINT_MAX });
}
/** ย้ายรอบค้างของเรือไป E(localDate) — ไม่ระบุ id = รอบค้างที่ไม่อยู่ในรายการตรึงของ E(localDate) ทีละ ≤ 300 (localDate, id) · ระบุ id = ย้ายได้แม้ตรึงไว้ ถ้าไม่กระทบแล้ว */
async function repointCore(tx: Tx, g: VGate, vesselId: string, ids: readonly string[] | undefined, now: Date): Promise<RepointOk | VesselFail> {
  const vessel = await lockVessel(tx, g, vesselId, "UPDATE"); // MJ-3: เปลี่ยน deckPlanVersionId ⇒ Vessel FOR UPDATE ก่อนอย่างอื่น
  if (!vessel) return vesselFail("NOT_FOUND");
  const pubs = await publishedOf(tx, g, vessel.id);
  const pinnedBy = new Map(pubs.map((p) => [p.id, new Set(pinnedEntriesOf(p.report).map((e) => e.departureId))] as [string, Set<string>]));
  let cands = await staleRows(tx, g, vessel.id, now, ids);
  if (!ids) cands = cands.filter((d) => !pinnedBy.get(d.target)?.has(d.id));
  const chosen = cands.slice(0, REPOINT_MAX);
  const remaining = cands.length - chosen.length;
  if (!chosen.length) return { ok: true, repointed: [], skipped: [], remaining };
  const chosenIds = chosen.map((d) => d.id);
  const locked = await lockDepartureSet(tx, g, chosen, () => staleRows(tx, g, vessel.id, now, chosenIds));
  if (isVesselFail(locked)) return locked;
  const units = await unitsOf(tx, g, locked.map((d) => d.id), true);
  const analyzed = await analyzeDeps(tx, g, vessel.id, locked.map((d) => ({ ...d, to: d.target })), units);
  const reopen = reopenMapOf(pubs);
  const skipped: RepointOk["skipped"] = [];
  const moves: Move[] = [];
  for (const a of analyzed) {
    if (a.impact.integrity) skipped.push({ departureId: a.dep.id, reason: a.impact.integrity.reason });
    else if (a.impact.affected.length) skipped.push({ departureId: a.dep.id, reason: "IMPACT" });
    else moves.push({ dep: a.dep, to: a.to, plan: repointPlan(a.fromRows ?? EMPTY_ROWS, a.toRows, a.units, reopenIdsFor(reopen, a.dep)) });
  }
  await applyChanges(tx, g, moves, [], [], now);
  await auditMany(tx, g, [
    ...moves.map((m) => moveAudit(vessel.id, m, "repoint")),
    ...skipped.map((s) => ({ action: "trips.deckplan.repoint_skipped", targetType: "TripDeparture", targetId: s.departureId, after: { vesselId: vessel.id, reason: s.reason } })),
  ]);
  return { ok: true, repointed: moves.map((m) => m.dep.id), skipped, remaining };
}
export async function repointDepartures(ctx: VCtx, input: unknown, opts?: VOpts): Promise<RepointOk | VesselFail> {
  const p = repointDeparturesInput.safeParse(input);
  if (!p.success) return zodFail(p.error);
  const v = p.data;
  const now = nowOfV(opts);
  if (!now) return vesselFail("INVALID_INPUT", "เวลาไม่ถูกต้อง");
  const g = await vesselGate(ctx, v.unitId, "publish");
  if (isVesselFail(g)) return g;
  const ids = v.departureIds ? [...new Set(v.departureIds)] : undefined;
  if (ids && ids.length > REPOINT_MAX) return tooManyIds(ids.length);
  return vtxLockRetry(g, (tx) => repointCore(tx, g, v.vesselId, ids, now));
}
/** ทาง SYSTEM ของ L1.3 (เรียกหลังสร้างรอบ · ธุรกรรมใหม่ · systemGate) — ผลรูปเดียวกัน · หน่วยไม่ใช่ของร้าน ⇒ NOT_FOUND (OC-6) */
export async function repointDeparturesSystem(scope: { tenantId: string; unitId: string }, input: unknown, opts?: VOpts): Promise<RepointOk | VesselFail> {
  const p = repointDeparturesSystemInput.safeParse(input);
  if (!p.success) return zodFail(p.error);
  const v = p.data;
  const now = nowOfV(opts);
  if (!now) return vesselFail("INVALID_INPUT", "เวลาไม่ถูกต้อง");
  if (typeof scope?.tenantId !== "string" || !scope.tenantId || typeof scope?.unitId !== "string" || !scope.unitId) return vesselFail("NOT_FOUND");
  const sg = await systemGate(scope.tenantId, scope.unitId);
  if (!sg) return vesselFail("NOT_FOUND");
  const g: VGate = { ...sg, can: () => false };
  const ids = v.departureIds ? [...new Set(v.departureIds)] : undefined;
  if (ids && ids.length > REPOINT_MAX) return tooManyIds(ids.length);
  return vtxLockRetry(g, (tx) => repointCore(tx, g, v.vesselId, ids, now));
}

// ═══════════════════════ retireVersion (SN-A7 · ใบ §4.4 · MJ-4 · มติรอบ 4 ข้อ 3) ═══════════════════════
/**
 * เลิกใช้ผัง V: Vessel FOR UPDATE → V FOR UPDATE → RETIRED อยู่แล้ว ⇒ replayed (ไม่เขียน · MJ-4) → V ต้อง PUBLISHED และ ≠ E(วันนี้) (VERSION_STILL_CURRENT)
 *   → 1a รอบอนาคตที่ชี้ V + รอบในรายการตรึงของ V ที่ยังชี้ผังเดิม → 1c → รอบที่ชี้ V ย้ายไป E'(localDate) (ไม่นับ V) · กระทบ/ไม่มี E' ⇒ RETIRE_BLOCKED
 *   → รอบตรึง: แถวใน blockedUnitIds ที่ยัง BLOCKED + ว่าง + เตียงขายได้ในผังที่รอบชี้ ⇒ FREE + capacity เพิ่ม → status RETIRED + retiredAt (ไม่แตะ revision/lastIdem*)
 */
export async function retireVersion(
  ctx: VCtx,
  input: unknown,
  opts?: VOpts,
): Promise<{ ok: true; versionId: string; repointedBack: string[]; reopened: { departureId: string; unitIds: string[] }[]; replayed: boolean } | VesselFail> {
  const p = retireVersionInput.safeParse(input);
  if (!p.success) return zodFail(p.error);
  const v = p.data;
  const now = nowOfV(opts);
  if (!now) return vesselFail("INVALID_INPUT", "เวลาไม่ถูกต้อง");
  const g = await vesselGate(ctx, v.unitId, "publish");
  if (isVesselFail(g)) return g;
  return vtxLockRetry(g, async (tx) => {
    const ch = await lockVersionChain(tx, g, v.versionId, "UPDATE");
    if (isVesselFail(ch)) return ch;
    const { vessel, ver } = ch;
    if (ver.status === "RETIRED") return { ok: true as const, versionId: ver.id, repointedBack: [], reopened: [], replayed: true };
    if (ver.status !== "PUBLISHED") return vesselFail("INVALID_INPUT", "เลิกใช้ได้เฉพาะผังที่เผยแพร่แล้ว (ร่างให้ทิ้งร่างแทน)");
    const pubs = await publishedOf(tx, g, vessel.id);
    const today = utcToLocal(g.tz, now).ymd;
    if (effectiveVersionOf(pubs, today) === ver.id) return vesselFail("VERSION_STILL_CURRENT");
    const pins = pinnedEntriesOf(pubs.find((x) => x.id === ver.id)?.report);
    const pinIds = pins.map((e) => e.departureId);
    const readSet = () =>
      tx.$queryRaw<DepRow[]>`
        SELECT ${DEP_COLS} FROM "TripDeparture" d
        WHERE d."tenantId" = ${g.tenantId} AND d."unitId" = ${g.unitId} AND d."vesselId" = ${vessel.id}
          AND d."startsAt" > ${now.toISOString()}::timestamp AND d."status" <> 'CANCELLED'
          AND NOT EXISTS (SELECT 1 FROM "TripDepartureClose" c WHERE c."tenantId" = d."tenantId" AND c."departureId" = d."id")
          AND (d."deckPlanVersionId" = ${ver.id} OR (d."id" = ANY(${pinIds}::text[]) AND d."deckPlanVersionId" IS NOT NULL))
        ORDER BY d."localDate", d."id"`;
    const first = await readSet();
    let deps: DepRow[] = [];
    if (first.length) {
      const locked = await lockDepartureSet(tx, g, first, readSet);
      if (isVesselFail(locked)) return locked;
      deps = locked;
    }
    const pointing = deps.filter((d) => d.v === ver.id);
    const pinnedDeps = deps.filter((d) => d.v !== ver.id);
    const noTarget = pointing.filter((d) => !effectiveVersionOf(pubs, d.localDate, ver.id)).map((d) => d.id);
    if (noTarget.length) return vesselFail("RETIRE_BLOCKED", "เลิกใช้ผังนี้ไม่ได้ — มีทริปที่ไม่มีผังก่อนหน้าให้ใช้แทน", { departureIds: noTarget });
    const units = await unitsOf(tx, g, deps.map((d) => d.id), true);
    const analyzed = await analyzeDeps(tx, g, vessel.id, pointing.map((d) => ({ ...d, to: effectiveVersionOf(pubs, d.localDate, ver.id) ?? "" })), units);
    const bad = analyzed.filter(needsPin);
    if (bad.length) {
      const refs = await bookingRefs(tx, g, bad);
      return vesselFail("RETIRE_BLOCKED", undefined, { departureIds: bad.map((a) => a.dep.id), report: { departures: bad.map((a) => ({ ...entryOf(a, refs), willBlock: undefined })), // เลิกใช้ไม่มีการตรึง ⇒ ไม่มี willBlock
        warnings: impactWarnings(bad) } });
    }
    const metas = await versionMetas(tx, g, pinnedDeps.map((d) => d.v ?? ""));
    // MINOR-3: E'(localDate) ของรอบตรึง (เวอร์ชัน PUBLISHED ที่จะมีผลโดยไม่นับ V) — ถ้าไม่ใช่ผังที่รอบชี้ ⇒ ยังต้องตรึงกับเวอร์ชันนั้น
    const pendingOf = new Map(pinnedDeps.map((d) => [d.id, effectiveVersionOf(pubs, d.localDate, ver.id)] as [string, string | null]));
    const pendingIds = pinnedDeps.map((d) => pendingOf.get(d.id)).filter((x): x is string => !!x && x !== ver.id);
    const plans = await readPlansMany(tx, g, [...[...metas.values()].filter((m) => m.vesselId === vessel.id).map((m) => m.id), ...pendingIds]);
    const reopenAll = reopenMapOf(pubs);
    const moves: Move[] = analyzed.map((a) => ({
      dep: a.dep,
      to: a.to,
      plan: repointPlan(a.fromRows ?? EMPTY_ROWS, a.toRows, a.units, reopenIdsFor(reopenAll, a.dep)),
    }));
    // มติรอบ 4 ข้อ 3: เปิดคืนแถวที่ B-1 ของ V ปิดไว้ (ยัง BLOCKED · ว่าง · เตียงขายได้ในผังที่รอบชี้)
    const reopens: CapChange[] = [];
    for (const d of pinnedDeps) {
      const meta = d.v ? metas.get(d.v) : undefined;
      const rowsOfDep = meta && meta.vesselId === vessel.id ? plans.get(meta.id) : undefined;
      if (!rowsOfDep) continue;
      const sellable = new Set(rowsOfDep.berths.filter((b) => b.sellable).map((b) => b.id));
      const want = new Set(pins.filter((e) => e.departureId === d.id && e.fromVersionId !== null && e.fromVersionId === d.v).flatMap((e) => e.blockedUnitIds)); // MINOR-2
      const depUnits = units.filter((u) => u.departureId === d.id);
      // MINOR-3: แถวที่ยังเป็นเตียงกระทบเมื่อเทียบ E' (เวอร์ชันรอใช้ที่ไม่ใช่ผังของรอบ) คงปิด — เกณฑ์เดียวกับ B-1 (impactedUnitIds ของ core)
      const pending = pendingOf.get(d.id);
      const pendingRows = pending && pending !== d.v ? plans.get(pending) : undefined;
      const keep = pendingRows ? impactedUnitIds(rowsOfDep, pendingRows, depUnits) : new Set<string>();
      const ids = depUnits
        .filter((u) => want.has(u.id) && !keep.has(u.id) && u.status === "BLOCKED" && u.holdId === null && u.bookingItemId === null && u.allotmentId === null && sellable.has(u.berthId))
        .map((u) => u.id);
      if (ids.length) reopens.push({ dep: d, ids });
    }
    await applyChanges(tx, g, moves, [], reopens, now);
    const out = await tx.$queryRaw<{ id: string }[]>`
      UPDATE "VesselDeckPlanVersion" SET "status" = 'RETIRED', "retiredAt" = ${NOW_SQL}, "updatedAt" = ${NOW_SQL}
      WHERE "id" = ${ver.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" = 'PUBLISHED' RETURNING "id"`;
    if (!out.length) abortV(vesselFail("BUSY"));
    await auditTx(tx, g, "trips.deckplan.retire", "VesselDeckPlanVersion", ver.id, {
      vesselId: vessel.id,
      version: ver.version,
      effectiveFrom: ver.eff,
      repointedBack: moves.length,
      reopened: reopens.map((r) => ({ departureId: r.dep.id, count: r.ids.length })),
    });
    await auditMany(tx, g, [
      ...moves.map((m) => moveAudit(vessel.id, m, "retire")),
      ...reopens.map((r) => ({ action: "trips.deckplan.reopen", targetType: "TripDeparture", targetId: r.dep.id, after: { vesselId: vessel.id, retiredVersionId: ver.id, unitIds: r.ids } })),
    ]);
    return { ok: true as const, versionId: ver.id, repointedBack: moves.map((m) => m.dep.id), reopened: reopens.map((r) => ({ departureId: r.dep.id, unitIds: r.ids })), replayed: false };
  });
}
