// ─────────────────────────────────────────────────────────────
// trips/liveaboard/deckplan-core.ts — ตัวคิดบริสุทธิ์ของบริการเรือ/ผังเรือ · RUN TRIPS L1.2 a1 (ใบ §2 · มติผู้คุม รอบ 1–2 · สัญญาชื่อ SN-1…SN-11 ของ qc-trips-l1.2a1)
//   รหัส/ข้อความผิดพลาด · zod อินพุต (strict ทุกตัว) · แม่แบบ 6/8/10/12 · รูปผังที่ส่งให้ saveDraft (OC-2) · ข้อผิดที่บล็อกบันทึก vs บล็อกเผยแพร่
//   · ตัวแปลงข้อผิดฐาน mapDbError (OC-3) · hash ของคำขอ (คีย์กันซ้ำ)
// 🔴 pure ล้วน: ไม่ import ฐาน/เครือข่าย/โมดูลแอป (นอกจาก zod · schema JSON เดิม · plan-core)
// ─────────────────────────────────────────────────────────────
import { z } from "zod";
import { vesselCabinFeaturesSchema, vesselCabinLayoutSchema, vesselDeckAreasSchema, vesselDeckCanvasSchema } from "../json-schemas";
import { berthSortKey, diffPlans, type Plan, type PlanDiffRow, type PlanIssue, type PlanIssueCode } from "./plan-core";

// ═══════════════════════ รหัสผิดพลาด (ใบ §2.3 รหัสรวม · SN-6) ═══════════════════════
export const VESSEL_ERROR_CODES = [
  "INVALID_INPUT",
  "NOT_FOUND",
  "UNIT_NOT_TRIPS",
  "FORBIDDEN",
  "STALE",
  "IDEMPOTENCY_MISMATCH",
  "BUSY",
  "DUPLICATE_CODE",
  "PLAN_INVALID",
  "PLAN_LOCKED",
  "NOT_DRAFT",
  "DRAFT_NOT_EMPTY",
  "EFFECTIVE_IN_PAST",
  "EFFECTIVE_NOT_AFTER",
  "REPOINT_NOT_READY",
  "VESSEL_IN_USE",
  "VESSEL_ARCHIVED",
  "OVER_MAX_GUESTS",
  "RESOURCE_INVALID",
  "RESOURCE_TAKEN",
  "FILE_INVALID",
  "CABIN_TYPE_IN_USE",
  "CABIN_TYPE_OTHER_VESSEL",
  "IN_USE",
  // a2 (ใบ §2.3 รหัสรวม · SN-A1)
  "IMPACT_UNRESOLVED",
  "IMPACT_CHANGED",
  "REPOINT_TOO_MANY",
  "VERSION_STILL_CURRENT",
  "RETIRE_BLOCKED",
] as const;
export type VesselErrorCode = (typeof VESSEL_ERROR_CODES)[number];
export type VesselFail = { ok: false; code: VesselErrorCode; message: string; details?: Record<string, unknown> };

export const VESSEL_MESSAGES: Record<VesselErrorCode, string> = {
  INVALID_INPUT: "ข้อมูลไม่ถูกต้อง",
  NOT_FOUND: "ไม่พบรายการ",
  UNIT_NOT_TRIPS: "หน่วยนี้ไม่ใช่หน่วยทัวร์",
  FORBIDDEN: "ไม่มีสิทธิ์ทำรายการนี้",
  STALE: "มีคนแก้รายการนี้ไปก่อนแล้ว — โหลดใหม่แล้วลองอีกครั้ง",
  IDEMPOTENCY_MISMATCH: "คำขอนี้ใช้รหัสกันซ้ำเดิมแต่เนื้อหาต่างไป — ส่งใหม่ด้วยรหัสใหม่",
  BUSY: "ระบบกำลังทำรายการเดียวกันอยู่ ลองใหม่อีกครั้ง",
  DUPLICATE_CODE: "รหัสนี้ถูกใช้แล้ว",
  PLAN_INVALID: "ผังเรือยังมีข้อผิดพลาด — แก้ตามรายการแล้วลองอีกครั้ง",
  PLAN_LOCKED: "ผังที่เผยแพร่แล้วแก้โครงไม่ได้ — เปิดร่างใหม่แทน",
  NOT_DRAFT: "เวอร์ชันนี้ไม่ใช่ร่างแล้ว (เผยแพร่ไปแล้ว)",
  DRAFT_NOT_EMPTY: "ร่างนี้มีดาดฟ้า/เคบินอยู่แล้ว ใช้แม่แบบได้เฉพาะร่างว่าง",
  EFFECTIVE_IN_PAST: "วันเริ่มใช้ต้องไม่ก่อนวันนี้",
  EFFECTIVE_NOT_AFTER: "วันเริ่มใช้ต้องหลังวันเริ่มใช้ของผังที่เผยแพร่ล่าสุด",
  REPOINT_NOT_READY: "มีทริปที่ต้องย้ายไปผังใหม่ — การย้ายทริปยังไม่เปิดใช้ (เลือกวันเริ่มใช้หลังทริปที่มีอยู่)",
  VESSEL_IN_USE: "เรือลำนี้ยังมีทริปที่ยังไม่ถึง",
  VESSEL_ARCHIVED: "เรือลำนี้ถูกเก็บแล้ว",
  OVER_MAX_GUESTS: "จำนวนแขกสูงสุดน้อยกว่าเตียงที่ขายได้ของผังที่เผยแพร่แล้ว",
  RESOURCE_INVALID: "ทรัพยากรที่เลือกต้องเป็นเรือ (BOAT) ที่เปิดใช้ของหน่วยนี้",
  RESOURCE_TAKEN: "ทรัพยากรเรือนี้ผูกกับเรือลำอื่นแล้ว",
  FILE_INVALID: "รูปที่เลือกใช้ไม่ได้ (ต้องเป็นรูปภาพไฟล์แนบของร้าน ที่ไม่ใช่ไฟล์ส่วนตัว)",
  CABIN_TYPE_IN_USE: "มีเคบินใช้ประเภทนี้อยู่ — เปลี่ยนเรือของประเภทไม่ได้ (สร้างประเภทใหม่แทน)",
  CABIN_TYPE_OTHER_VESSEL: "ประเภทเคบินนี้เป็นของเรือลำอื่น",
  IN_USE: "รายการนี้ยังถูกใช้อยู่ ลบไม่ได้",
  IMPACT_UNRESOLVED: "มีทริปที่การจอง/ที่ถือไว้อยู่บนเตียงที่ผังใหม่เปลี่ยนหรือลบ — ตรึงทริปเหล่านั้นไว้กับผังเดิม (หรือย้ายแขกก่อน) แล้วเผยแพร่อีกครั้ง",
  IMPACT_CHANGED: "มีการจอง/ถือที่เปลี่ยนไประหว่างที่คุณตรวจผลกระทบ — ดูรายการผลกระทบล่าสุดแล้วยืนยันอีกครั้ง",
  REPOINT_TOO_MANY: "มีทริปที่ต้องย้ายไปผังใหม่มากเกินกว่าที่ทำได้ในครั้งเดียว — เลือกวันเริ่มใช้ที่ช้ากว่านี้ (ให้มีทริปที่ต้องย้ายน้อยลง)",
  VERSION_STILL_CURRENT: "ผังเวอร์ชันนี้เป็นผังที่ใช้อยู่วันนี้ เลิกใช้ไม่ได้",
  RETIRE_BLOCKED: "เลิกใช้ผังนี้ไม่ได้ — ยังมีทริปที่ย้ายกลับไปผังก่อนหน้าไม่ได้ (มีการจองบนเตียงที่ผังก่อนหน้าไม่มี หรือไม่มีผังก่อนหน้าให้ใช้)",
};

export function vesselFail(code: VesselErrorCode, message?: string, details?: Record<string, unknown>): VesselFail {
  return details ? { ok: false, code, message: message ?? VESSEL_MESSAGES[code], details } : { ok: false, code, message: message ?? VESSEL_MESSAGES[code] };
}
export function isVesselFail(x: unknown): x is VesselFail {
  return typeof x === "object" && x !== null && !Array.isArray(x) && (x as { ok?: unknown }).ok === false;
}
export function zodFail(e: z.ZodError): VesselFail {
  const i = e.issues[0];
  const path = i?.path?.length ? ` (${i.path.join(".")})` : "";
  return vesselFail("INVALID_INPUT", i?.message ? `ข้อมูลไม่ถูกต้อง: ${i.message}${path}` : undefined);
}

// ═══════════════════════ เพดานทางเทคนิค (ใบ §5 · ไม่ใช่ค่าธุรกิจ) ═══════════════════════
export const VESSEL_PHOTOS_MAX = 20;
export const PLAN_DECKS_MAX = 20;
export const PLAN_CABINS_MAX = 300;
export const PLAN_BERTHS_MAX = 1200;
export const VESSEL_LIST_CAP = 500;
export const TEMPLATE_SIZES = [6, 8, 10, 12] as const;

// ═══════════════════════ zod อินพุต ═══════════════════════
const ID = z.string().trim().min(1).max(128);
const I18N = z.strictObject({ th: z.string().trim().min(1).max(80), en: z.string().trim().min(1).max(80) });
const I18N_LONG = z.strictObject({ th: z.string().max(2000), en: z.string().max(2000) });
const PHOTOS = z.array(ID).max(VESSEL_PHOTOS_MAX);
const STAMP = z.string().trim().min(1).max(40).refine((s) => Number.isFinite(Date.parse(s)), "เวลาไม่ถูกต้อง");
const YMD = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "วันที่ต้องเป็น YYYY-MM-DD")
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }, "วันที่ไม่มีจริง");
const IDEM = z.string().trim().min(8).max(128);
const REV = z.number().int().min(0).max(2_147_483_647);
export const VESSEL_CODE = z.string().regex(/^[A-Z0-9-]{1,12}$/, "รหัสเรือใช้ A–Z 0–9 - ไม่เกิน 12 ตัว");
export const CABIN_TYPE_CODE = z.string().regex(/^[A-Z0-9-]{1,4}$/, "รหัสประเภทใช้ A–Z 0–9 - ไม่เกิน 4 ตัว");
const MAX_GUESTS = z.number().int().min(1).max(200);
const OPT_POS_INT = z.number().int().min(1).max(100_000).nullable().optional();
const LENGTH_M = z
  .number()
  .positive()
  .max(999.99)
  .refine((n) => Math.abs(Math.round(n * 100) - n * 100) < 1e-6, "ความยาวเรือทศนิยมไม่เกิน 2 หลัก") // mn-4 (คอลัมน์ numeric(5,2) ไม่ปัดเงียบ)
  .nullable()
  .optional();
const HOME_PORT = z.string().trim().min(1).max(80).nullable().optional();
const RESOURCE = z.discriminatedUnion("mode", [
  z.strictObject({ mode: z.literal("LINK"), resourceId: ID }),
  z.strictObject({ mode: z.literal("NEW") }),
  z.strictObject({ mode: z.literal("NONE") }),
]);
export type ResourceChoice = z.infer<typeof RESOURCE>;

export const listVesselsInput = z.strictObject({ unitId: ID, includeArchived: z.boolean().optional() });
export const getVesselInput = z.strictObject({ unitId: ID, vesselId: ID });
export const createVesselInput = z.strictObject({
  unitId: ID,
  code: VESSEL_CODE,
  name: I18N,
  maxGuests: MAX_GUESTS,
  licenceCapacity: OPT_POS_INT,
  grossTonnage: OPT_POS_INT,
  lengthM: LENGTH_M,
  homePort: HOME_PORT,
  photoFileIds: PHOTOS.optional(),
  resource: RESOURCE.optional(),
});
/** OQ11: แก้ code ไม่ได้ (ส่ง code = คีย์เกิน ⇒ INVALID_INPUT) */
export const updateVesselInput = z.strictObject({
  unitId: ID,
  vesselId: ID,
  expectedUpdatedAt: STAMP,
  name: I18N.optional(),
  maxGuests: MAX_GUESTS.optional(),
  licenceCapacity: OPT_POS_INT,
  grossTonnage: OPT_POS_INT,
  lengthM: LENGTH_M,
  homePort: HOME_PORT,
  photoFileIds: PHOTOS.optional(),
  resource: RESOURCE.optional(),
});
export const setVesselStatusInput = z.strictObject({ unitId: ID, vesselId: ID, status: z.enum(["ACTIVE", "ARCHIVED"]), expectedUpdatedAt: STAMP });
export const copyVesselInput = z.strictObject({ unitId: ID, sourceVesselId: ID, fromVersionId: ID.optional(), code: VESSEL_CODE, name: I18N });
export const listCabinTypesInput = z.strictObject({ unitId: ID, vesselId: ID.optional(), includeArchived: z.boolean().optional() });
const PRICE = z.number().int().min(0).max(2_147_483_647).nullable().optional();
const CURRENCY = z.string().regex(/^[A-Z]{3}$/, "สกุลเงิน 3 ตัวอักษร").nullable().optional();
export const createCabinTypeInput = z.strictObject({
  unitId: ID,
  vesselId: ID.nullable(),
  code: CABIN_TYPE_CODE,
  name: I18N,
  description: I18N_LONG.nullable().optional(),
  basePriceMinor: PRICE,
  currency: CURRENCY,
  photoFileIds: PHOTOS.optional(),
  sortOrder: z.number().int().min(0).max(9999),
});
export const updateCabinTypeInput = z.strictObject({
  unitId: ID,
  cabinTypeId: ID,
  expectedUpdatedAt: STAMP,
  vesselId: ID.nullable().optional(),
  code: CABIN_TYPE_CODE.optional(),
  name: I18N.optional(),
  description: I18N_LONG.nullable().optional(),
  basePriceMinor: PRICE,
  currency: CURRENCY,
  photoFileIds: PHOTOS.optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
});
export const setCabinTypeStatusInput = z.strictObject({ unitId: ID, cabinTypeId: ID, status: z.enum(["ACTIVE", "ARCHIVED"]), expectedUpdatedAt: STAMP });
export const updateCabinProfileInput = z.strictObject({
  unitId: ID,
  vesselId: ID,
  cabinKey: ID,
  photoFileIds: PHOTOS,
  features: vesselCabinFeaturesSchema.nullable(),
  ensuite: z.boolean(),
  internalNote: z.string().max(2000).nullable(),
  expectedUpdatedAt: STAMP,
});

// ── ผัง (OC-2 · SN-5) ──
const REF = z.string().trim().min(1).max(128);
const ROW_CODE = z.string().trim().min(1).max(16);
export const BED_TYPES = ["DOUBLE", "TWIN", "TWIN_OR_DOUBLE", "BUNK", "MIXED"] as const;
export const BED_KINDS = ["SINGLE", "DOUBLE_HALF", "BUNK_UPPER", "BUNK_LOWER", "EXTRA"] as const;
const deckRow = z.strictObject({
  id: REF.optional(),
  tempId: REF.optional(),
  name: I18N,
  sortOrder: z.number().int().min(0).max(999),
  canvas: vesselDeckCanvasSchema,
  areas: vesselDeckAreasSchema,
  backgroundFileId: ID.nullable().optional(),
});
const cabinRow = z.strictObject({
  id: REF.optional(),
  cabinKey: REF.optional(),
  tempId: REF.optional(),
  deckId: REF,
  code: ROW_CODE,
  cabinTypeId: REF,
  bedType: z.enum(BED_TYPES),
  sellPerBerth: z.boolean(),
  sortOrder: z.number().int().min(0).max(9999),
  layout: vesselCabinLayoutSchema,
});
const berthRow = z.strictObject({
  id: REF.optional(),
  berthKey: REF.optional(),
  sortKey: z.string().max(16).optional(),
  tempId: REF.optional(),
  cabinId: REF,
  code: ROW_CODE,
  sortOrder: z.number().int().min(0).max(99),
  bedKind: z.enum(BED_KINDS),
  sellable: z.boolean(),
});
export const planPayloadSchema = z.strictObject({
  decks: z.array(deckRow).max(PLAN_DECKS_MAX),
  cabins: z.array(cabinRow).max(PLAN_CABINS_MAX),
  berths: z.array(berthRow).max(PLAN_BERTHS_MAX),
});
export type PlanPayload = z.infer<typeof planPayloadSchema>;
export type DeckIn = z.infer<typeof deckRow>;
export type CabinIn = z.infer<typeof cabinRow>;
export type BerthIn = z.infer<typeof berthRow>;

export const loadDeckPlanVMInput = z.strictObject({ unitId: ID, vesselId: ID, versionId: ID.optional() });
export const openDraftInput = z.strictObject({ unitId: ID, vesselId: ID, fromVersionId: ID.optional() });
export const saveDraftInput = z.strictObject({
  unitId: ID,
  versionId: ID,
  expectedRevision: REV,
  idempotencyKey: IDEM,
  plan: planPayloadSchema,
  effectiveFrom: YMD.nullable().optional(),
  note: z.string().max(2000).nullable().optional(),
});
export const applyTemplateInput = z.strictObject({
  unitId: ID,
  versionId: ID,
  expectedRevision: REV,
  idempotencyKey: IDEM,
  template: z.union([z.literal(6), z.literal(8), z.literal(10), z.literal(12)]),
  cabinTypeId: ID.optional(),
});
export const discardDraftInput = z.strictObject({ unitId: ID, versionId: ID, expectedRevision: REV });
export const publishVersionInput = z.strictObject({
  unitId: ID,
  versionId: ID,
  expectedRevision: REV,
  idempotencyKey: IDEM,
  effectiveFrom: YMD,
  impactToken: z.string().trim().min(1).max(128).optional(),
  pin: z.array(z.strictObject({ departureId: ID })).max(300).optional(),
});
// a2 (SN-A3 SN-A6 SN-A7) — departureIds รับเกิน REPOINT_MAX ได้ที่ zod (บริการตอบ REPOINT_TOO_MANY {total} เอง)
export const previewImpactInput = z.strictObject({ unitId: ID, versionId: ID, effectiveFrom: YMD });
const DEP_IDS = z.array(ID).min(1).max(5000);
export const repointDeparturesInput = z.strictObject({ unitId: ID, vesselId: ID, departureIds: DEP_IDS.optional() });
export const repointDeparturesSystemInput = z.strictObject({ vesselId: ID, departureIds: DEP_IDS.optional() });
export const retireVersionInput = z.strictObject({ unitId: ID, versionId: ID, idempotencyKey: IDEM });

// ═══════════════════════ ผังที่ส่งมา → แถวจริง (ตรวจรูปที่ zod ทำไม่ได้) ═══════════════════════
/** แถวต้องมี id (แถวเดิม) หรือ tempId (แถวใหม่) อย่างใดอย่างหนึ่ง · แถวใหม่ห้ามถือกุญแจ/sortKey · id/tempId ไม่ซ้ำ — ผิด ⇒ ข้อความ (ผู้เรียกคืน INVALID_INPUT) */
export function payloadShapeError(p: PlanPayload): string | null {
  const refs = new Set<string>();
  const seen = (r: string, what: string): string | null => {
    if (refs.has(`${what}:${r}`)) return `${what} อ้างซ้ำ (${r})`;
    refs.add(`${what}:${r}`);
    return null;
  };
  for (const d of p.decks) {
    if ((d.id === undefined) === (d.tempId === undefined)) return "ดาดฟ้าต้องมี id หรือ tempId อย่างใดอย่างหนึ่ง";
    const e = seen(d.id ?? d.tempId ?? "", "ดาดฟ้า");
    if (e) return e;
  }
  for (const c of p.cabins) {
    if ((c.id === undefined) === (c.tempId === undefined)) return "เคบินต้องมี id หรือ tempId อย่างใดอย่างหนึ่ง";
    if (c.id !== undefined && c.cabinKey === undefined) return "เคบินเดิมต้องส่ง cabinKey เดิม";
    if (c.tempId !== undefined && c.cabinKey !== undefined) return "เคบินใหม่ห้ามกำหนด cabinKey เอง (เซิร์ฟเวอร์ออกให้)";
    const e = seen(c.id ?? c.tempId ?? "", "เคบิน");
    if (e) return e;
  }
  for (const b of p.berths) {
    if ((b.id === undefined) === (b.tempId === undefined)) return "เตียงต้องมี id หรือ tempId อย่างใดอย่างหนึ่ง";
    if (b.id !== undefined && (b.berthKey === undefined || b.sortKey === undefined)) return "เตียงเดิมต้องส่ง berthKey และ sortKey เดิม";
    if (b.tempId !== undefined && (b.berthKey !== undefined || b.sortKey !== undefined)) return "เตียงใหม่ห้ามกำหนด berthKey/sortKey เอง (เซิร์ฟเวอร์ออกให้)";
    const e = seen(b.id ?? b.tempId ?? "", "เตียง");
    if (e) return e;
  }
  // ตำแหน่งโหมด IMAGE = ต่อพันของภาพ — กล่องต้องอยู่ในภาพ
  const imageDecks = new Set(p.decks.filter((d) => d.canvas.mode === "IMAGE").map((d) => d.id ?? d.tempId ?? ""));
  for (const c of p.cabins) if (imageDecks.has(c.deckId) && (c.layout.x + c.layout.w > 1000 || c.layout.y + c.layout.h > 1000)) return `ตำแหน่งเคบิน ${c.code} เกินขอบภาพผัง (ต่อพัน)`;
  for (const d of p.decks) if (d.canvas.mode === "IMAGE") for (const a of d.areas) if (a.layout.x + a.layout.w > 1000 || a.layout.y + a.layout.h > 1000) return `ตำแหน่งพื้นที่ ${a.key} เกินขอบภาพผัง (ต่อพัน)`;
  return null;
}

/** โหมด LIST: เซิร์ฟเวอร์จัด layout เป็นแถวเรียงตาม sortOrder เอง (ใบ §2.2) — คืน payload ใหม่ (ไม่แก้ตัวเดิม) */
export function normalizeListLayouts(p: PlanPayload): PlanPayload {
  const listDecks = new Set(p.decks.filter((d) => d.canvas.mode === "LIST").map((d) => d.id ?? d.tempId ?? ""));
  if (!listDecks.size) return p;
  const rank = new Map<string, number>();
  for (const deck of listDecks) {
    const cs = p.cabins.filter((c) => c.deckId === deck).sort((a, b) => a.sortOrder - b.sortOrder || a.code.localeCompare(b.code));
    cs.forEach((c, i) => rank.set(c.id ?? c.tempId ?? "", i));
  }
  return { ...p, cabins: p.cabins.map((c) => (listDecks.has(c.deckId) ? { ...c, layout: { x: 0, y: Math.min(rank.get(c.id ?? c.tempId ?? "") ?? 0, 999), w: 1, h: 1 } } : c)) };
}

// ═══════════════════════ ข้อผิดที่บล็อกบันทึก vs บล็อกเผยแพร่ (ใบ §2.2 · มติรอบ 2 ข้อ 4) ═══════════════════════
export const SAVE_BLOCKING: ReadonlySet<PlanIssueCode> = new Set<PlanIssueCode>([
  "DUP_CABIN_CODE",
  "DUP_CABIN_KEY",
  "DUP_BERTH_KEY",
  "DUP_BERTH_CODE",
  "ORPHAN_ROW",
  "BERTH_KEY_MOVED",
  "KEY_REUSED",
  "CABIN_TYPE_UNKNOWN",
  "CABIN_TYPE_OTHER_VESSEL",
]);
export function saveBlockingIssues(issues: readonly PlanIssue[]): PlanIssue[] {
  return issues.filter((i) => i.level === "ERROR" && SAVE_BLOCKING.has(i.code));
}
export function publishBlockingIssues(issues: readonly PlanIssue[]): PlanIssue[] {
  return issues.filter((i) => i.level === "ERROR");
}

// ═══════════════════════ แม่แบบ (OQ5 · SN-11 · TA :416) ═══════════════════════
export type TemplateSize = (typeof TEMPLATE_SIZES)[number];
/** 1 ดาดฟ้า "ดาดฟ้าหลัก" (GRID) · N เคบิน C1…CN TWIN_OR_DOUBLE ขายทั้งห้อง · เตียง SINGLE ×2 ขายได้ · ประเภทเดียว — รูปที่ saveDraft รับ (tempId ทั้งหมด) */
export function templatePayload(n: TemplateSize, cabinTypeId: string): PlanPayload {
  const perRow = 6;
  const deckTemp = "tpl-deck";
  const cabins: CabinIn[] = [];
  const berths: BerthIn[] = [];
  for (let i = 0; i < n; i++) {
    const tempId = `tpl-c${i + 1}`;
    cabins.push({ tempId, deckId: deckTemp, code: `C${i + 1}`, cabinTypeId, bedType: "TWIN_OR_DOUBLE", sellPerBerth: false, sortOrder: i, layout: { x: (i % perRow) * 2, y: Math.floor(i / perRow), w: 2, h: 1 } });
    for (let b = 0; b < 2; b++) berths.push({ tempId: `${tempId}-b${b + 1}`, cabinId: tempId, code: String(b + 1), sortOrder: b, bedKind: "SINGLE", sellable: true });
  }
  return {
    decks: [{ tempId: deckTemp, name: { th: "ดาดฟ้าหลัก", en: "Main deck" }, sortOrder: 0, canvas: { mode: "GRID", cols: perRow * 2, rows: Math.ceil(n / perRow) }, areas: [] }],
    cabins,
    berths,
  };
}
/** ประเภทเริ่มต้นที่ applyTemplate สร้างเมื่อเรือยังไม่มีประเภทใช้ได้และไม่ส่ง cabinTypeId (MN-12 · มติรอบ 2 ข้อ 9) */
export const DEFAULT_CABIN_TYPE = { code: "STD", name: { th: "มาตรฐาน", en: "Standard" }, sortOrder: 0 } as const;

/** sortKey ของเตียงใหม่ = berthSortKey(ดาดฟ้า, เคบิน, เตียง) ณ ตอนสร้าง (L1.1 §3.1 ข้อ 4) */
export function newBerthSortKey(deckSort: number, cabinSort: number, berthSort: number): string {
  return berthSortKey(deckSort, cabinSort, berthSort);
}

// ═══════════════════════ hash ของคำขอ (คีย์กันซ้ำ) ═══════════════════════
/** JSON เรียงคีย์ (ค่า undefined ตัดทิ้ง) — เนื้อเดียวกัน = สตริงเดียวกัน */
export function canonicalJson(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v ?? null);
  if (Array.isArray(v)) return `[${v.map((x) => canonicalJson(x === undefined ? null : x)).join(",")}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o)
    .filter((k) => o[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`)
    .join(",")}}`;
}
/** เนื้อคำขอที่ใช้ทำ hash: ทุกช่องยกเว้น unitId/idempotencyKey (ผู้เรียก sha256 เอง) */
export function requestCanon(kind: string, input: Record<string, unknown>): string {
  const rest: Record<string, unknown> = { ...input };
  delete rest.unitId;
  delete rest.idempotencyKey;
  return `${kind}|${canonicalJson(rest)}`;
}

// ═══════════════════════ ตัวแปลงข้อผิดฐาน (SN-7 · OC-3 · ใบ §2.3 · MN-9) ═══════════════════════
/** ข้อความตัวกัน → รหัสบริการ · null = บั๊กของบริการ (ผู้เรียก throw) */
const GUARD_MAP: Record<string, string | null> = {
  VESSEL_PLAN_LOCKED: "PLAN_LOCKED",
  VESSEL_PLAN_COUNT_MISMATCH: "STALE",
  VESSEL_PLAN_EFFECTIVE_NOT_AFTER: "EFFECTIVE_NOT_AFTER",
  VESSEL_CABIN_TYPE_IN_USE: "CABIN_TYPE_IN_USE",
  VESSEL_CABIN_TYPE_OTHER_VESSEL: "CABIN_TYPE_OTHER_VESSEL",
  VESSEL_PLAN_BASE_OTHER_VESSEL: null,
  VESSEL_PLAN_PUBLISH_ISOLATION: null,
  VESSEL_CABIN_TYPE_LOCKED: null,
  VESSEL_CABIN_TYPE_NO_DELETE: null,
};
/** 23505 ตามชื่อ index (ยาวก่อน · ชื่อไม่เป็นสตริงย่อยของกัน) */
const UNIQUE_MAP: readonly [string, string][] = [
  ["VesselDeckPlanVersion_vesselId_effectiveFrom_published_key", "EFFECTIVE_NOT_AFTER"],
  ["VesselDeckPlanVersion_vesselId_draft_key", "DRAFT_EXISTS"],
  ["VesselCabinType_unitId_vesselId_code_key", "DUPLICATE_CODE"],
  ["Vessel_unitId_code_key", "DUPLICATE_CODE"],
  ["Vessel_resourceId_key", "RESOURCE_TAKEN"],
];
const CODE_KEYS = ["originalCode", "code", "sqlState", "sqlstate"];

/** เก็บสตริงทั้งหมดในสาย error (Prisma → driver adapter → pg) + รหัส SQLSTATE ที่พบ */
function walkError(e: unknown): { texts: string[]; codes: Set<string>; primaries: string[] } {
  const texts: string[] = [];
  const codes = new Set<string>();
  /** ข้อความหลักของข้อผิดฐาน (pg `message` ที่มี SQLSTATE คู่ · adapter `originalMessage` · "Message: `…`" ของ Prisma) — mn-1 */
  const primaries: string[] = [];
  const seen = new Set<unknown>();
  const stack: unknown[] = [e];
  let steps = 0;
  while (stack.length && steps++ < 400) {
    const cur = stack.pop();
    if (typeof cur === "string") {
      texts.push(cur);
      continue;
    }
    if (!cur || typeof cur !== "object" || seen.has(cur)) continue;
    seen.add(cur);
    const o = cur as Record<string, unknown>;
    if (cur instanceof Error) texts.push(cur.message);
    let hasState = false;
    for (const k of CODE_KEYS) {
      const v = o[k];
      if (typeof v === "string" && /^[0-9A-Z]{5}$/.test(v)) {
        codes.add(v);
        hasState = true;
      }
    }
    if (typeof o.originalMessage === "string") primaries.push(o.originalMessage);
    if (hasState && typeof o.message === "string") primaries.push(o.message);
    for (const v of Object.values(o)) stack.push(v);
    const cause = (cur as { cause?: unknown }).cause;
    if (cause) stack.push(cause);
  }
  for (const t of texts) for (const m of t.matchAll(/Message: `([^`]*)/g)) primaries.push(m[1] ?? "");
  return { texts, codes, primaries };
}

/** ชน unique ที่เกิดได้จากเปิดร่างพร้อมกัน (`_draft_key` · `_vesselId_version_key`) — นอกนั้น = บั๊ก (mn-5) */
const DRAFT_RACE_INDEXES = ["VesselDeckPlanVersion_vesselId_draft_key", "VesselDeckPlanVersion_vesselId_version_key"] as const;
export function isDraftRaceUnique(e: unknown): boolean {
  const { texts, codes } = walkError(e);
  const all = texts.join("\n");
  if (!codes.has("23505") && !/\b23505\b/.test(all) && !/duplicate key value|unique constraint/i.test(all)) return false;
  return DRAFT_RACE_INDEXES.some((n) => all.includes(n));
}

/**
 * error ที่ Prisma โยน → รหัสบริการ (string) · null = ไม่รู้จัก/บั๊กของบริการ (ผู้เรียก throw ต่อ)
 * 🔴 PG 18 รายงานทั้งตัวกันและ FK RESTRICT ด้วย 23001 ⇒ ตัวกัน = ข้อความขึ้นต้น VESSEL_* · RESTRICT = ชื่อ constraint/ข้อความ "violates RESTRICT setting"
 * "DRAFT_EXISTS" = ชนร่างต่อเรือ (บริการคืนร่างเดิม)
 */
export function mapDbError(e: unknown): string | null {
  const { texts, codes, primaries } = walkError(e);
  const all = texts.join("\n");
  // mn-1: ตัวกัน = ต้นข้อความหลักขึ้นต้น VESSEL_* เท่านั้น (ไม่จับคำนี้กลางข้อความ/ค่าข้อมูล)
  for (const pm of primaries) {
    const guard = /^\s*(VESSEL_[A-Z_]+)\b/.exec(pm)?.[1];
    if (guard) return guard in GUARD_MAP ? (GUARD_MAP[guard] ?? null) : null;
  }
  const has = (c: string) => codes.has(c) || new RegExp(`\\b${c}\\b`).test(all);
  if (/violates RESTRICT setting of foreign key/i.test(all) || (has("23001") && /_fkey\b/.test(all))) return "IN_USE";
  // mn-2: 23503 — ลบ/แก้แถวที่ถูกอ้าง ⇒ IN_USE · อ้างแถวที่ไม่มีผ่าน constraint ที่รู้จัก (Vessel*_fkey) ⇒ NOT_FOUND · นอกนั้น = บั๊ก (null)
  if (has("23503") || /violates foreign key constraint/i.test(all)) {
    if (/update or delete on table/i.test(all)) return "IN_USE";
    if (/\bVessel[A-Za-z]*_[A-Za-z_]+_fkey\b/.test(all)) return "NOT_FOUND";
    return null;
  }
  if (has("23505") || /duplicate key value|unique constraint/i.test(all)) {
    for (const [name, code] of UNIQUE_MAP) if (all.includes(name)) return code;
    return null;
  }
  return null;
}

// ═══════════════════════ a2: ผลกระทบ · แผนย้ายรอบ · แถวเตียงของรอบ (ใบ §4 · B-1 · MJ-1 · MJ-5 · MJ-8 · มติรอบ 4) ═══════════════════════
// 🔴 คิดล้วน (ไม่แตะฐาน) · จับคู่เตียงข้ามเวอร์ชันด้วย berthKey เท่านั้น (sortKey ซ้ำได้ในเวอร์ชันเดียวกัน)
/** เพดานรอบต่อคำขอ (ใบ §5 เพดานทางเทคนิค · ไม่ใช่ค่าธุรกิจ) — publish ที่ต้องย้ายเกินนี้ ⇒ REPOINT_TOO_MANY (มติรอบ 4 ข้อ 1) */
export const REPOINT_MAX = 300;

export type CoreDeck = { id: string; sortOrder: number };
export type CoreCabin = { id: string; deckId: string; cabinKey: string; code: string; cabinTypeId: string; bedType: string; sellPerBerth: boolean; sortOrder: number; layout?: unknown };
export type CoreBerth = { id: string; cabinId: string; berthKey: string; code: string; sortOrder: number; sortKey: string; bedKind: string; sellable: boolean };
/** รูปเดียวกับ readPlanRows (vessel.ts) */
export type CorePlanRows = { decks: readonly CoreDeck[]; cabins: readonly CoreCabin[]; berths: readonly CoreBerth[] };
export type UnitStatus = "FREE" | "HELD" | "SOLD" | "BLOCKED" | "ALLOTTED";
export type NewUnitRow = { id: string; berthId: string; cabinId: string; sortKey: string; status: "FREE" | "BLOCKED" };

/** id ของแถว TripUnit ใหม่ (สุ่ม · ไม่ใช้ฐาน) */
export function newUnitId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  const raw = c?.randomUUID ? c.randomUUID().replace(/-/g, "") : `${Date.now().toString(16)}${Math.random().toString(16).slice(2)}${Math.random().toString(16).slice(2)}`;
  return `tu${raw.slice(0, 30)}`;
}

/**
 * MJ-8: แถว TripUnit ชุดแรกของรอบจากผังหนึ่งเวอร์ชัน (ตัวเดียวกับที่ L1.3 ใช้) — หนึ่งแถวต่อเตียง · sellable ⇒ FREE · ไม่ ⇒ BLOCKED
 * ผู้เรียกเติม tenantId/unitId/departureId · capacity = จำนวน FREE · ไม่แก้อินพุต
 */
export function unitsForVersion(rows: CorePlanRows, newId: () => string = newUnitId): NewUnitRow[] {
  return rows.berths.map((b) => ({ id: newId(), berthId: b.id, cabinId: b.cabinId, sortKey: b.sortKey, status: b.sellable ? "FREE" : "BLOCKED" }));
}

export type ImpactUnit = { id: string; berthId: string; cabinId: string; sortKey: string; status: string; holdId: string | null; bookingItemId: string | null; allotmentId: string | null };
export type DepCounters = { sold: number; held: number; reserved: number; capacity: number };
export type AffectedUnit = {
  tripUnitId: string;
  berthKey: string;
  cabinCode: string;
  status: string;
  kind: "REMOVED" | "STRUCT_CHANGED" | "UNCHANGED";
  changed: string[];
  holdId: string | null;
  bookingItemId: string | null;
  allotmentId: string | null;
};
export type CabinCodeChange = { cabinKey: string; from: string; to: string };
export type DepImpact = {
  /** MJ-5: ข้อคงที่ของรอบเสีย ⇒ ต้องตรึง (publish) / skipped (repoint) · OTHER_VESSEL = รอบชี้ผังของเรือลำอื่น */
  integrity: { reason: "INTEGRITY" | "OTHER_VESSEL"; why: string } | null;
  affected: AffectedUnit[];
  /** B-1: แถว FREE ของเตียงกระทบ (REMOVED/STRUCT_CHANGED + ทุกเตียงของเคบินที่มีแถว diff ≠ UNCHANGED) — ปิดเมื่อรอบถูกตรึง */
  pinBlockIds: string[];
  cabinCodeChanges: CabinCodeChange[];
};
export type FromPlan = { rows: CorePlanRows; vesselOk: boolean; status: string } | null;

const NON_FREE = new Set(["HELD", "SOLD", "ALLOTTED"]);
const KNOWN_STATUS = new Set(["FREE", "HELD", "SOLD", "BLOCKED", "ALLOTTED"]);
const asPlan = (r: CorePlanRows): Plan => ({ vesselId: "", decks: r.decks, cabins: r.cabins, berths: r.berths });

/** ตรวจข้อคงที่ของรอบเทียบผังที่รอบชี้ (MJ-5) — null = ผ่าน */
export function departureIntegrity(from: FromPlan, units: readonly ImpactUnit[], c: DepCounters): DepImpact["integrity"] {
  if (!from) return { reason: "INTEGRITY", why: "ไม่พบผังที่ทริปชี้อยู่" };
  if (!from.vesselOk) return { reason: "OTHER_VESSEL", why: "ทริปชี้ผังของเรือลำอื่น" };
  if (from.status === "DRAFT") return { reason: "INTEGRITY", why: "ทริปชี้ผังที่ยังเป็นร่าง" };
  const byId = new Map(from.rows.berths.map((b) => [b.id, b] as [string, CoreBerth]));
  const seen = new Set<string>();
  let sold = 0, held = 0, allot = 0, open = 0;
  for (const u of units) {
    if (!KNOWN_STATUS.has(u.status)) return { reason: "INTEGRITY", why: "สถานะเตียงไม่รู้จัก" };
    const b = byId.get(u.berthId);
    if (!b) return { reason: "INTEGRITY", why: "มีเตียงของทริปที่ไม่อยู่ในผังที่ทริปชี้" };
    if (seen.has(u.berthId)) return { reason: "INTEGRITY", why: "เตียงซ้ำในทริป" };
    seen.add(u.berthId);
    if (b.cabinId !== u.cabinId || b.sortKey !== u.sortKey) return { reason: "INTEGRITY", why: "เคบิน/ลำดับของเตียงไม่ตรงผัง" };
    if (!NON_FREE.has(u.status) && (u.holdId !== null || u.bookingItemId !== null || u.allotmentId !== null)) return { reason: "INTEGRITY", why: "เตียงว่างแต่ยังผูกการจอง/การถือ/โควตา" };
    if (u.status === "SOLD") sold++;
    else if (u.status === "HELD") held++;
    else if (u.status === "ALLOTTED") allot++;
    if (u.status !== "BLOCKED") open++;
  }
  if (seen.size !== byId.size) return { reason: "INTEGRITY", why: "จำนวนเตียงของทริปไม่ตรงผัง" };
  if (sold !== c.sold || held !== c.held || allot !== c.reserved) return { reason: "INTEGRITY", why: "ตัวนับขาย/ถือ/โควตาของทริปไม่ตรงเตียง" };
  if (open !== c.capacity) return { reason: "INTEGRITY", why: "ความจุของทริปไม่ตรงจำนวนเตียงที่เปิด" };
  return null;
}

type DiffCtx = { diff: Map<string, PlanDiffRow>; changedCabins: Set<string>; fromBerth: Map<string, CoreBerth>; fromCabin: Map<string, CoreCabin>; toBerth: Map<string, CoreBerth>; toCabinByKey: Map<string, CoreCabin> };
function diffCtx(from: CorePlanRows, to: CorePlanRows): DiffCtx {
  const rows = diffPlans(asPlan(from), asPlan(to));
  const diff = new Map(rows.map((r) => [r.berthKey, r] as [string, PlanDiffRow]));
  const fromBerth = new Map(from.berths.map((b) => [b.id, b] as [string, CoreBerth]));
  const fromCabin = new Map(from.cabins.map((c) => [c.id, c] as [string, CoreCabin]));
  const fromByKey = new Map(from.berths.map((b) => [b.berthKey, b] as [string, CoreBerth]));
  const changedCabins = new Set<string>();
  for (const r of rows) {
    if (r.kind === "UNCHANGED") continue;
    if (r.cabinKey) changedCabins.add(r.cabinKey);
    const fb = fromByKey.get(r.berthKey);
    const fc = fb ? fromCabin.get(fb.cabinId) : undefined;
    if (fc) changedCabins.add(fc.cabinKey);
  }
  return {
    diff,
    changedCabins,
    fromBerth,
    fromCabin,
    toBerth: new Map(to.berths.map((b) => [b.berthKey, b] as [string, CoreBerth])),
    toCabinByKey: new Map(to.cabins.map((c) => [c.cabinKey, c] as [string, CoreCabin])),
  };
}

/**
 * ผลกระทบของรอบหนึ่งเมื่อย้ายจากผังที่ชี้อยู่ไปผัง to (ใบ §4.1 + MJ-1 + MJ-5):
 *   เตียงกระทบ = แถวไม่ว่าง (HELD/SOLD/ALLOTTED) ที่ (ก) เตียงเป็น REMOVED/STRUCT_CHANGED หรือ (ข) อยู่ในเคบินที่มีแถว diff ≠ UNCHANGED ("cabinBerths")
 *   ข้อคงที่เสีย ⇒ integrity (ไม่คิด affected / ไม่ปิดแถว — มติรอบ 4 ข้อ 4)
 */
export function departureImpact(from: FromPlan, to: CorePlanRows, units: readonly ImpactUnit[], c: DepCounters): DepImpact {
  const integrity = departureIntegrity(from, units, c);
  if (integrity || !from) return { integrity, affected: [], pinBlockIds: [], cabinCodeChanges: [] };
  const x = diffCtx(from.rows, to);
  const affected: AffectedUnit[] = [];
  const pinBlockIds: string[] = [];
  const busyCabins = new Set<string>();
  for (const u of units) {
    const b = x.fromBerth.get(u.berthId);
    if (!b) continue;
    const cab = x.fromCabin.get(b.cabinId);
    const d = x.diff.get(b.berthKey);
    const kind = d?.kind ?? "UNCHANGED";
    const direct = kind === "REMOVED" || kind === "STRUCT_CHANGED";
    const inCabin = cab ? x.changedCabins.has(cab.cabinKey) : false;
    if (NON_FREE.has(u.status) && cab) busyCabins.add(cab.cabinKey);
    if (!direct && !inCabin) continue;
    if (u.status === "FREE") pinBlockIds.push(u.id);
    if (!NON_FREE.has(u.status)) continue;
    affected.push({
      tripUnitId: u.id,
      berthKey: b.berthKey,
      cabinCode: cab?.code ?? "",
      status: u.status,
      kind: kind === "ADDED" ? "UNCHANGED" : kind,
      changed: [...(d?.changed ?? []), ...(inCabin ? ["cabinBerths"] : [])],
      holdId: u.holdId,
      bookingItemId: u.bookingItemId,
      allotmentId: u.allotmentId,
    });
  }
  // OC-3: รหัสเคบินที่มีคนจอง/ถือเปลี่ยน ⇒ เตือน (ไม่ใช่ผลกระทบ)
  const cabinCodeChanges: CabinCodeChange[] = [];
  for (const fc of from.rows.cabins) {
    const tc = x.toCabinByKey.get(fc.cabinKey);
    if (tc && tc.code !== fc.code && busyCabins.has(fc.cabinKey)) cabinCodeChanges.push({ cabinKey: fc.cabinKey, from: fc.code, to: tc.code });
  }
  return { integrity: null, affected, pinBlockIds, cabinCodeChanges };
}

export type RepointPlan = {
  updates: { id: string; berthId: string; cabinId: string; sortKey: string; status: string }[];
  deletes: string[];
  inserts: NewUnitRow[];
  capacity: number;
  /** แถว BLOCKED ที่เตียงผังใหม่ขายได้แต่คงปิด (ไม่รู้เหตุผลการปิด — ร้านเปิดขายเองที่หน้าทริป · OQ3) */
  keptBlocked: string[];
};
/**
 * แผนย้ายหนึ่งรอบ (ใบ §4.3 · ผู้เรียกต้องตรวจแล้วว่าไม่มี integrity/affected):
 *   UNCHANGED/STRUCT ⇒ UPDATE แถวเดิม (berthId cabinId sortKey ของผังใหม่) · FREE + ไม่ขาย ⇒ BLOCKED · BLOCKED: ปิดด้วย B-1 (reopen) หรือเตียงเดิมไม่ขาย (MN-5) + ผังใหม่ขายได้ ⇒ FREE · อื่นคง BLOCKED
 *   REMOVED (ว่าง) ⇒ DELETE · ADDED ⇒ INSERT FREE/BLOCKED · capacity = แถวไม่ BLOCKED
 */
export function repointPlan(from: CorePlanRows, to: CorePlanRows, units: readonly ImpactUnit[], reopen: ReadonlySet<string>, newId: () => string = newUnitId): RepointPlan {
  const x = diffCtx(from, to);
  const out: RepointPlan = { updates: [], deletes: [], inserts: [], capacity: 0, keptBlocked: [] };
  for (const u of units) {
    const b = x.fromBerth.get(u.berthId);
    const nb = b ? x.toBerth.get(b.berthKey) : undefined;
    if (!b || !nb) {
      out.deletes.push(u.id);
      continue;
    }
    let status = u.status;
    if (u.status === "FREE" && !nb.sellable) status = "BLOCKED";
    else if (u.status === "BLOCKED" && nb.sellable) {
      if (reopen.has(u.id) || !b.sellable) status = "FREE";
      else out.keptBlocked.push(u.id);
    }
    out.updates.push({ id: u.id, berthId: nb.id, cabinId: nb.cabinId, sortKey: nb.sortKey, status });
  }
  const fromKeys = new Set(from.berths.map((b) => b.berthKey));
  for (const nb of to.berths) if (!fromKeys.has(nb.berthKey)) out.inserts.push({ id: newId(), berthId: nb.id, cabinId: nb.cabinId, sortKey: nb.sortKey, status: nb.sellable ? "FREE" : "BLOCKED" });
  out.capacity = out.updates.filter((r) => r.status !== "BLOCKED").length + out.inserts.filter((r) => r.status !== "BLOCKED").length;
  return out;
}

/** เนื้อของ impactToken (ผู้เรียก sha256) — ชุดรอบที่ต้องย้าย + แถวที่กระทบ + สถานะ (MN-6) · ไม่ขึ้นกับสิทธิ์ผู้ดู (ไม่มีเลขจอง) */
export function impactTokenCanon(
  toVersionId: string,
  effectiveFrom: string,
  deps: readonly { departureId: string; fromVersionId: string | null; impact: DepImpact }[],
): string {
  const rows = [...deps]
    .sort((a, b) => (a.departureId < b.departureId ? -1 : a.departureId > b.departureId ? 1 : 0))
    .map((d) => [
      d.departureId,
      d.fromVersionId,
      d.impact.integrity?.reason ?? null,
      [...d.impact.affected]
        .sort((a, b) => (a.tripUnitId < b.tripUnitId ? -1 : 1))
        .map((a) => [a.tripUnitId, a.status, a.kind, [...a.changed].sort(), a.holdId, a.bookingItemId, a.allotmentId]),
    ]);
  return `impact|${canonicalJson({ toVersionId, effectiveFrom, rows })}`;
}

/** E(d) = เวอร์ชัน PUBLISHED ที่ effectiveFrom ≤ d ล่าสุด (ใบ §4.1) · exclude = ไม่นับเวอร์ชันนี้ (E' ของ retire) */
export function effectiveVersionOf(pubs: readonly { id: string; eff: string | null }[], ymd: string, exclude?: string): string | null {
  let best: { id: string; eff: string } | null = null;
  for (const p of pubs) {
    if (!p.eff || p.id === exclude || p.eff > ymd) continue;
    if (!best || p.eff > best.eff) best = { id: p.id, eff: p.eff };
  }
  return best?.id ?? null;
}

/** รายการตรึงใน impactReport ของเวอร์ชัน (อ่านแบบทน — report ของ a1 ไม่มีรายรอบ) */
export type PinnedEntry = { departureId: string; fromVersionId: string | null; reason: string | null; blockedUnitIds: string[] };
/** รอบแก้เดียว MINOR-2: คืน fromVersionId (ผังที่รอบถูกตรึงไว้) — blockedUnitIds มีความหมายเฉพาะเมื่อรอบยังชี้ผังนั้น */
export function pinnedEntriesOf(report: unknown): PinnedEntry[] {
  const deps = typeof report === "object" && report !== null && Array.isArray((report as { departures?: unknown }).departures) ? (report as { departures: unknown[] }).departures : [];
  const out: PinnedEntry[] = [];
  for (const d of deps) {
    if (typeof d !== "object" || d === null) continue;
    const o = d as Record<string, unknown>;
    if (o.action !== "PIN" || typeof o.departureId !== "string") continue;
    out.push({ departureId: o.departureId, fromVersionId: typeof o.fromVersionId === "string" ? o.fromVersionId : null, reason: typeof o.reason === "string" ? o.reason : null, blockedUnitIds: Array.isArray(o.blockedUnitIds) ? o.blockedUnitIds.filter((x): x is string => typeof x === "string") : [] });
  }
  return out;
}

/**
 * รอบแก้เดียว MINOR-3: id แถว (ทุกสถานะ) บน "เตียงที่กระทบ" เมื่อย้ายจาก from ไป to — เกณฑ์เดียวกับ departureImpact/pinBlockIds
 * (เตียง REMOVED/STRUCT_CHANGED หรืออยู่ในเคบินที่มีแถว diff ≠ UNCHANGED) · ใช้ตัดชุดเปิดคืนของ retireVersion
 */
export function impactedUnitIds(from: CorePlanRows, to: CorePlanRows, units: readonly ImpactUnit[]): Set<string> {
  const x = diffCtx(from, to);
  const out = new Set<string>();
  for (const u of units) {
    const b = x.fromBerth.get(u.berthId);
    if (!b) continue;
    const cab = x.fromCabin.get(b.cabinId);
    const kind = x.diff.get(b.berthKey)?.kind ?? "UNCHANGED";
    if (kind === "REMOVED" || kind === "STRUCT_CHANGED" || (cab ? x.changedCabins.has(cab.cabinKey) : false)) out.add(u.id);
  }
  return out;
}
