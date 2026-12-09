// ─────────────────────────────────────────────────────────────
// trips/liveaboard/deckplan.ts — ร่างผังเรือ · แม่แบบ · บันทึก/ทิ้งร่าง · เผยแพร่ (เฉพาะเมื่อไม่มีรอบให้ย้าย) · RUN TRIPS L1.2 a1 (ใบ §2.2 §2.3 §3 · มติผู้คุม รอบ 1–2 · SN-4 SN-5)
//   loadDeckPlanVM · openDraft · saveDraft · applyTemplate · discardDraft · publishVersion
//   a2 (ยังไม่มีในไฟล์นี้): previewImpact · repointDepartures · retireVersion · เผยแพร่ที่มีรอบให้ย้าย (a1 ⇒ REPOINT_NOT_READY)
// 🔴 ลำดับล็อก (MJ-3 · มติรอบ 2 ข้อ 7 · หนี้ mn-2): publish/discard = Vessel FOR UPDATE ก่อนอย่างอื่น → แถวเวอร์ชัน FOR UPDATE
//    openDraft/saveDraft/applyTemplate = Vessel FOR SHARE → แถวเวอร์ชัน FOR UPDATE ก่อนแตะลูก (ตัวกันขอ FOR SHARE ของแม่ซ้ำ = ถืออยู่แล้ว)
//    ไม่มีเส้นใดล็อก TripDeparture/TripUnit (a1 อ่านรอบเฉย ๆ เพื่อตัดสิน REPOINT_NOT_READY)
// 🔴 revision/lastIdemKey/lastIdemHash เขียนเฉพาะตอนร่าง หรือใน UPDATE เดียวกับ DRAFT→PUBLISHED (หลังนั้นตัวกันแช่แข็ง · MJ-4)
// 🔴 ห้ามส่ง isolationLevel (ตัวกันเผยแพร่ต้อง read committed) · นับเตียงหลังล็อก (V3) · audit + outbox ในธุรกรรมเดียวกับการเขียน
// ─────────────────────────────────────────────────────────────
import { Prisma } from "@prisma/client";
import { emitOutbox } from "@/lib/core/outbox";
import { utcToLocal } from "../departures-core";
import { auditTx, underSavepoint, unitDb, type Gate, type Tx } from "../resources";
import {
  DEFAULT_CABIN_TYPE,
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
      repointReady: null, // a2: สรุปผลกระทบโดยประมาณ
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

/** รอบที่ต้องย้ายเมื่อเผยแพร่ (ใบ §4.1 + MJ-2): เรือตรง · มีผัง · ไม่ใช่เวอร์ชันนี้ · localDate ≥ วันเริ่มใช้ · ยังไม่เริ่ม · ไม่ CANCELLED (รวม CLOSED) · ยังไม่ปิดทริป */
async function departuresToRepoint(tx: Q, g: Gate, vesselId: string, versionId: string, eff: string, now: Date): Promise<string[]> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT d."id" FROM "TripDeparture" d
    WHERE d."tenantId" = ${g.tenantId} AND d."unitId" = ${g.unitId} AND d."vesselId" = ${vesselId}
      AND d."deckPlanVersionId" IS NOT NULL AND d."deckPlanVersionId" <> ${versionId}
      AND d."localDate" >= ${eff}::date AND d."startsAt" > ${now.toISOString()}::timestamp AND d."status" <> 'CANCELLED'
      AND NOT EXISTS (SELECT 1 FROM "TripDepartureClose" c WHERE c."tenantId" = d."tenantId" AND c."departureId" = d."id")
    ORDER BY d."id" LIMIT 301`;
  return rows.map((r) => r.id);
}

/**
 * เผยแพร่ร่าง (ใบ §2.3 · a1 = เฉพาะเมื่อไม่มีรอบให้ย้าย) — ลำดับ: Vessel FOR UPDATE → เวอร์ชัน FOR UPDATE → คีย์กันซ้ำ (ตอบซ้ำได้แม้เผยแพร่แล้ว) → NOT_DRAFT → STALE
 *   → เรือ ACTIVE → วันเริ่มใช้ ≥ วันนี้ (เขตเวลาหน่วย) และ > PUBLISHED ล่าสุด → validatePlan ไม่มี ERROR → รอบให้ย้าย ⇒ REPOINT_NOT_READY → นับเตียง (หลังล็อก)
 *   → UPDATE เดียว DRAFT→PUBLISHED (+ revision/คีย์ — แช่แข็งหลังนี้) → audit → outbox trips.deckplan.published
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
  return vtx(g, async (tx) => {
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
    const pubs = await tx.$queryRaw<{ id: string; eff: string }[]>`
      SELECT "id", to_char("effectiveFrom", 'YYYY-MM-DD') AS "eff" FROM "VesselDeckPlanVersion"
      WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "vesselId" = ${vessel.id} AND "status" = 'PUBLISHED' ORDER BY "effectiveFrom" DESC`;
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
    const toMove = await departuresToRepoint(tx, g, vessel.id, ver.id, v.effectiveFrom, now);
    if (toMove.length) return vesselFail("REPOINT_NOT_READY", undefined, { departureIds: toMove.slice(0, 300) });
    if ((v.pin ?? []).length) return vesselFail("INVALID_INPUT", "ไม่มีรอบให้ตรึง (ไม่มีทริปที่ต้องย้ายไปผังนี้)");
    // นับเตียงหลังล็อก (V3 · ตัวกันนับซ้ำใน UPDATE เดียวกัน)
    const cnt = (
      await tx.$queryRaw<{ n: number; s: number }[]>`
      SELECT count(*)::int AS "n", (count(*) FILTER (WHERE "sellable"))::int AS "s" FROM "VesselBerth" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "versionId" = ${ver.id}`
    )[0] ?? { n: 0, s: 0 };
    const before = await tx.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS "n" FROM "TripDeparture" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "vesselId" = ${vessel.id}
        AND "localDate" < ${v.effectiveFrom}::date AND "startsAt" > ${now.toISOString()}::timestamp AND "status" <> 'CANCELLED'`;
    // ImpactReport (ใบ §4.1 · ไม่มีข้อมูลบุคคล) — a1: ไม่มีรอบให้ย้าย ⇒ departures ว่าง · การนับการจองต่อรอบ = a2
    const impactReport = {
      fromVersionIds: pubs.map((x) => x.id),
      toVersionId: ver.id,
      effectiveFrom: v.effectiveFrom,
      computedAt: now.toISOString(),
      before: { departures: Number(before[0]?.n ?? 0) },
      after: { departures: 0 },
      departures: [] as unknown[],
      warnings: issues.filter((i) => i.level === "WARN").map((i) => ({ code: i.code, messageTh: i.messageTh })),
    };
    const out = await tx.$queryRaw<{ id: string }[]>`
      UPDATE "VesselDeckPlanVersion" SET "status" = 'PUBLISHED', "publishedAt" = ${NOW_SQL}, "publishedById" = ${g.actorId}, "effectiveFrom" = ${v.effectiveFrom}::date,
        "berthCount" = ${Number(cnt.n)}, "sellableBerthCount" = ${Number(cnt.s)}, "impactReport" = ${JSON.stringify(impactReport)}::jsonb,
        "lastIdemKey" = ${v.idempotencyKey}, "lastIdemHash" = ${hash}, "revision" = "revision" + 1, "updatedAt" = ${NOW_SQL}
      WHERE "id" = ${ver.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" = 'DRAFT' RETURNING "id"`;
    if (!out.length) return vesselFail("NOT_DRAFT");
    await auditTx(tx, g, "trips.deckplan.publish", "VesselDeckPlanVersion", ver.id, {
      vesselId: vessel.id,
      version: ver.version,
      effectiveFrom: v.effectiveFrom,
      berthCount: Number(cnt.n),
      sellableBerthCount: Number(cnt.s),
      repointed: 0,
      pinned: 0,
    });
    await emitOutbox(tx, {
      tenantId: g.tenantId,
      unitId: g.unitId,
      type: EVENT_PUBLISHED,
      idempotencyKey: `${EVENT_PUBLISHED}:${ver.id}`,
      payload: { vesselId: vessel.id, versionId: ver.id, effectiveFrom: v.effectiveFrom, unitId: g.unitId },
    });
    return { ok: true as const, versionId: ver.id, version: ver.version, effectiveFrom: v.effectiveFrom, repointed: [], pinned: [], replayed: false };
  });
}
