// ─────────────────────────────────────────────────────────────
// trips/liveaboard/trip-views.ts — ตัวอ่านของจอ Liveaboard (RUN TRIPS L1.3 รอบ b · ช่องว่าง D1 D3–D8 ของ ledger/design-trips/09c §5)
// ใบสั่ง ledger/trips-briefs/L1.3.md §3.2 §3.4 + มติผู้คุมรอบ 4 (Q2 Q3) + มติเพิ่มของรอบ b (สิทธิ์ราคา · ช่องโหว่ถามแกน · เตียงนับจาก TripUnit)
//   สัญญาชื่อ SN-1…SN-4 ของ scripts/qc-trips-l1.3b-svc.mts
//
// 🔴 อ่านอย่างเดียว: ไม่มี INSERT/UPDATE/DELETE · ไม่ล็อกแถว · ไม่ถือ advisory lock · tenantDb + "tenantId"/"unitId" ทุกคำสั่ง
// 🔴 จำนวน SQL ไม่ขึ้นกับขนาดเรือ/จำนวนรอบ (คำสั่งแบบชุด) · ราคา = แกนคิดราคาตัวเดียวกับการขายจริง (loadPricingInput + resolveTripPrice) ไม่คิดสูตรเอง
// 🔴 สิทธิ์: ต้องมีสิทธิ์ทัวร์ฝั่งสินค้า/รอบ/ราคาอย่างใดอย่างหนึ่ง (มติ b ข้อ 1: ราคาขายไม่ใช่ความลับ) · มีแค่ trips.vessel.* หรือไม่มีเลย ⇒ FORBIDDEN (ไม่ส่งตัวเลข)
// ─────────────────────────────────────────────────────────────
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import { canAccessUnit, evaluate, type MembershipCtx } from "@/lib/core/rbac";
import { resolveSettings } from "@/lib/core/settings";
import { bookShopUrl } from "@/components/trips/trips-shared";
import { isValidPromptPayId } from "@/lib/payment/promptpay";
import { bookHoldTooShort } from "@/lib/platform/trips-book-core";
import { failOf, normalizeTimezone, stopSellBlocks, type DepartureFail } from "../departures-core";
import { PRICING_POLICY_KEYS, resolveTripPrice, type TripPricingInput } from "../pricing-core";
import { loadPricingInput } from "../pricing";
import { ID, isFail, nowOf, unitDb, type Gate, type TripCtx, type TripOpts } from "../resources";
import { effectiveVersionOf } from "./deckplan-core";

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** สิทธิ์ที่เห็นข้อมูลจอ Liveaboard (รวมตัวเลขราคา) — มติ b ข้อ 1 */
const VIEW_PERMS = ["trips.price.edit", "trips.product.view", "trips.product.edit", "trips.departure.view", "trips.departure.edit", "trips.departure.status"] as const;
type ViewGate = Gate & { canEditPrice: boolean; canEditProduct: boolean; canEditDeparture: boolean };

async function viewGate(ctx: TripCtx, unitId: unknown): Promise<ViewGate | DepartureFail> {
  if (!isRec(ctx) || typeof ctx.tenantId !== "string" || !ctx.tenantId || typeof ctx.actorUserId !== "string" || !ctx.actorUserId) return failOf("NOT_FOUND");
  if (typeof unitId !== "string" || !unitId) return failOf("INVALID_INPUT", "ต้องระบุหน่วย");
  const db = tenantDb({ tenantId: ctx.tenantId });
  const mem = await db.membership.findFirst({ where: { tenantId: ctx.tenantId, userId: ctx.actorUserId, acceptedAt: { not: null } }, select: { role: true, unitAccess: true, permissions: true } });
  if (!mem) return failOf("NOT_FOUND");
  const m: MembershipCtx = {
    role: mem.role,
    unitAccess: Array.isArray(mem.unitAccess) ? mem.unitAccess.filter((x): x is string => typeof x === "string") : [],
    permissions: isRec(mem.permissions) ? mem.permissions : {},
  };
  const unit = await db.businessUnit.findFirst({ where: { id: unitId }, select: { id: true, type: true, settings: true } });
  if (!unit || !canAccessUnit(m, unit.id)) return failOf("NOT_FOUND");
  if (unit.type !== "TRIPS") return failOf("UNIT_NOT_TRIPS");
  const can = (action: string) => evaluate(m, { module: "trips", action, unitId: unit.id });
  if (!VIEW_PERMS.some(can)) return failOf("FORBIDDEN");
  return {
    tenantId: ctx.tenantId,
    unitId: unit.id,
    tz: normalizeTimezone(isRec(unit.settings) ? unit.settings.timezone : null),
    actorId: ctx.actorUserId,
    actorType: "USER",
    canEditPrice: can("trips.price.edit"),
    canEditProduct: can("trips.product.edit"),
    canEditDeparture: can("trips.departure.edit"),
  };
}
const badInput = (e: z.ZodError) => {
  const first = e.issues[0];
  return failOf("INVALID_INPUT", first ? `ข้อมูลไม่ถูกต้อง: ${first.path.join(".") || "input"} ${first.message}` : undefined);
};
/** วันนี้ตามเขตเวลาของหน่วย (YYYY-MM-DD) */
function ymdIn(tz: string, at: Date): string {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
  return p.slice(0, 10);
}
const ymdOf = (d: Date | string | null): string | null => (d === null ? null : typeof d === "string" ? d.slice(0, 10) : d.toISOString().slice(0, 10));
const textOf = (v: unknown): { th: string; en: string } => {
  if (typeof v === "string") return { th: v, en: v };
  if (!isRec(v)) return { th: "", en: "" };
  const th = typeof v.th === "string" ? v.th : "";
  const en = typeof v.en === "string" && v.en ? v.en : th;
  return { th, en };
};
/** อัตรา fx ของสกุลมีในค่าตั้งไหม (อ่านอย่างเดียว · ไม่แก้ core) */
function hasRate(rates: unknown, currency: string): boolean {
  if (currency === "THB") return true;
  return Array.isArray(rates) && rates.some((r) => isRec(r) && r.currency === currency && typeof r.rateMicros === "number" && r.rateMicros > 0);
}
/** อัตราแทนเพื่อถามแกนเมื่อสกุลไม่มีอัตรา (unitMinor ของที่นั่งไม่ขึ้นกับอัตรา · ภาพ B7 #3) — ไม่ใช้กับยอดบาท */
const PLACEHOLDER_RATE = 1_000_000;
function withRate(policy: Record<string, unknown>, currency: string): Record<string, unknown> {
  const rates = Array.isArray(policy["trips.fx.rates"]) ? (policy["trips.fx.rates"] as unknown[]) : [];
  return { ...policy, "trips.fx.rates": [...rates, { currency, rateMicros: PLACEHOLDER_RATE }] };
}

// TRIPS L1.5a1c ▸ หน้าจองออนไลน์ของเรือ (F7 · มติ Q3 · r1 M-1 hM-7)
/** ด่านเดียวกับหน้าลูกค้า (bookSaleState · holdTimeGate) + สิ่งที่ร้านควรตั้งก่อนส่งลิงก์ */
const ONLINE_KEYS = ["trips.public.bookingEnabled", "trips.sell.confirmMode", "trips.sell.holdMinutes", "trips.public.shopContact", "trips.pay.depositPct", "payments.receiver"] as const;
export type LvbOnlineReason = "DRAFT" | "ARCHIVED" | "CURRENCY" | "NO_TRIP" | "NO_PRICE" | "FULL" | "HOLD_TOO_SHORT" | "BOOKING_OFF" | "SHOP_CONFIRMS";
export type LvbOnlineNote = "NO_RECEIVER" | "NO_CONTACT" | "DEPOSIT_ZERO";
/**
 * url = ลิงก์ให้ร้านส่งลูกค้า (ไม่มีวัน/เดือน) เมื่อเผยแพร่ + ผูกเรือ + THB · reason ว่าง ⇔ มีอย่างน้อยหนึ่งรอบที่ลูกค้าถือเคบินได้
 * notes = จองได้แต่ร้านยังตั้งไม่ครบ (ลูกค้าไม่ได้ QR · ไม่มีเบอร์/LINE · เคบินขายทันทีโดยยังไม่จ่าย)
 */
export type LvbOnline = { url: string | null; reason: LvbOnlineReason | null; notes: LvbOnlineNote[] };
/** เพดานรอบที่ไล่หา (เท่า findFirstBerthMonth) */
const OPEN_TRIP_SCAN = 400;
/** origin ของแอป — ตรรกะเดียวกับ channels.ts (APP_URL → NEXT_PUBLIC_APP_URL · ไม่อ่าน Host ของคำขอ) */
function appOrigin(): string {
  for (const raw of [process.env.APP_URL, process.env.NEXT_PUBLIC_APP_URL]) {
    if (typeof raw !== "string" || !raw.trim()) continue;
    try {
      const u = new URL(raw.trim());
      if (u.protocol === "https:" || u.protocol === "http:") return u.origin;
    } catch {
      /* ค่าเพี้ยน — ลองตัวถัดไป */
    }
  }
  return "";
}
type OnlineFacts = { status: string; currency: string; vesselId: string | null; slug: string; shopSlug: string | null; openTrips: unknown; profilePromptpay: string | null };
/** มีผู้รับพร้อมเพย์ไหม — กติกาเดียวกับ payment/receiver.receiverFor (ค่าตั้งของสาขา → โปรไฟล์ของร้าน) · คืนเฉพาะมี/ไม่มี */
function hasReceiver(setting: unknown, p: OnlineFacts): boolean {
  const profile = p.profilePromptpay !== null && isValidPromptPayId(p.profilePromptpay);
  if (!isRec(setting)) return profile;
  if (typeof setting.paymentProfileId === "string") return profile; // ร้านมีโปรไฟล์เดียว: ชี้โปรไฟล์นั้นหรือไม่ถูกต้อง ⇒ ตกไปโปรไฟล์ของร้านเหมือนกัน
  return (typeof setting.promptpayId === "string" && isValidPromptPayId(setting.promptpayId.trim())) || profile;
}
function onlineOf(p: OnlineFacts, value: (key: (typeof ONLINE_KEYS)[number]) => unknown, hasPrice: boolean, now: Date): LvbOnline | null {
  if (!p.vesselId) return null;
  if (p.status !== "ACTIVE") return { url: null, reason: p.status === "ARCHIVED" ? "ARCHIVED" : "DRAFT", notes: [] };
  if (p.currency !== "THB") return { url: null, reason: "CURRENCY", notes: [] };
  const origin = appOrigin();
  const url = origin && p.shopSlug ? `${bookShopUrl(origin, p.shopSlug)}/l/${encodeURIComponent(p.slug)}` : null;
  const trips = (Array.isArray(p.openTrips) ? p.openTrips : []).filter((x) => isRec(x) && !stopSellBlocks(x.stopSell, "WEB", null, now));
  const contact = value("trips.public.shopContact");
  const has = (k: string) => isRec(contact) && typeof contact[k] === "string" && contact[k].trim() !== "";
  const notes: LvbOnlineNote[] = [];
  if (!hasReceiver(value("payments.receiver"), p)) notes.push("NO_RECEIVER");
  if (!has("phone") && !has("line")) notes.push("NO_CONTACT");
  if (value("trips.pay.depositPct") === 0) notes.push("DEPOSIT_ZERO");
  const reason: LvbOnlineReason | null =
    value("trips.public.bookingEnabled") !== true ? "BOOKING_OFF"
    : value("trips.sell.confirmMode") !== "AUTO" ? "SHOP_CONFIRMS"
    : bookHoldTooShort(value("trips.sell.holdMinutes")) ? "HOLD_TOO_SHORT"
    : !trips.length ? "NO_TRIP"
    : !hasPrice ? "NO_PRICE"
    : !trips.some((x) => x.free === true) ? "FULL"
    : null;
  return { url, reason, notes };
}
// ◂

// ═══════════════════════ SN-1 loadLiveaboardProductVM ═══════════════════════
export type LvbVersion = { versionId: string; version: number; effectiveFrom: string; cabinCount: number; berthCount: number; sellableBerthCount: number };
export type LvbVessel = { id: string; code: string; name: { th: string; en: string }; status: string; hasResource: boolean; resourceId: string | null; current: LvbVersion | null; next: LvbVersion | null; published: LvbVersion[] };
export type LvbCabinType = {
  cabinTypeId: string;
  code: string;
  name: { th: string; en: string };
  vesselId: string | null;
  status: string;
  basePriceMinor: number | null;
  currency: string | null;
  sortOrder: number;
  inCurrent: { cabins: number; berths: number };
  inNext: { cabins: number; berths: number };
};
/** แถวราคาของสินค้า · conditional = มีเงื่อนไข (ตัวเลือก/วันในสัปดาห์/ช่วงจอง/ช่วงเดินทาง) — ตาราง B2 แสดง/แก้เฉพาะแถวไม่มีเงื่อนไข (MJ-2) */
export type LvbPrice = { id: string; cabinTypeId: string | null; paxTypeId: string | null; seasonId: string | null; departureId: string | null; currency: string; amountMinor: number; conditional: boolean };
/** ราคาที่ใช้จริงของช่อง (ระดับ base หรือ seasonId × ประเภทเคบิน × ประเภทผู้เดินทาง) — คิดด้วยแกนคิดราคาตัวเดียวกับการขาย (MJ-1) · ไม่มี = ไม่มีราคา */
export type LvbEffective = { level: string; cabinTypeId: string; paxTypeId: string; unitMinor: number; refId: string; note: string | null };
export type LvbWarning = { code: "CABIN_PRICES_OTHER_VESSEL" | "NO_PUBLISHED_PLAN" | "VESSEL_NO_RESOURCE"; n?: number };
export type LiveaboardProductVM = {
  product: { id: string; productType: string; status: string; currency: string; sourceKind: string; vesselId: string | null };
  vessel: LvbVessel | null;
  cabinTypes: LvbCabinType[];
  paxTypes: { id: string; code: string; label: { th: string; en: string }; active: boolean }[];
  prices: LvbPrice[];
  seasons: { id: string; name: string; dateStart: string; dateEnd: string }[];
  priceGaps: { cabinTypeId: string; paxTypeId: string }[];
  /** แกนล้มด้วยเหตุอื่นที่ไม่ใช่ "ไม่มีราคา" (เช่นสกุลถูกปิดในค่าตั้ง) ⇒ ขายไม่ได้ทั้งตาราง (mn-5) */
  gapError: string | null;
  effective: LvbEffective[];
  fxMissing: boolean;
  warnings: LvbWarning[];
  vesselChoices: LvbVessel[];
  today: string;
  /** L1.5a1c: หน้าจองออนไลน์ของเรือ · null = ยังไม่ผูกเรือ */
  online: LvbOnline | null;
  flags: { canEditPrice: boolean; canEditProduct: boolean };
};
export type LiveaboardProductVMResult = ({ ok: true } & LiveaboardProductVM) | DepartureFail;

const vmInput = z.strictObject({ unitId: ID, productId: ID });
type VesselRowQ = { id: string; code: string; name: unknown; status: string; resourceId: string | null };
type VerRowQ = { id: string; vesselId: string; version: number; eff: Date | string | null; berthCount: number | null; sellableBerthCount: number | null; cabins: number };

function versionsOf(rows: readonly VerRowQ[], today: string): { current: LvbVersion | null; next: LvbVersion | null; published: LvbVersion[] } {
  const all: LvbVersion[] = rows
    .map((r) => ({ versionId: r.id, version: Number(r.version), effectiveFrom: ymdOf(r.eff) ?? "", cabinCount: Number(r.cabins), berthCount: Number(r.berthCount ?? 0), sellableBerthCount: Number(r.sellableBerthCount ?? 0) }))
    .filter((v) => v.effectiveFrom)
    .sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? -1 : a.effectiveFrom > b.effectiveFrom ? 1 : a.version - b.version));
  const curId = effectiveVersionOf(all.map((v) => ({ id: v.versionId, eff: v.effectiveFrom })), today);
  const current = all.find((v) => v.versionId === curId) ?? null;
  const next = all.find((v) => v.effectiveFrom > today) ?? null;
  return { current, next, published: all };
}

/**
 * VM ของแท็บ "เรือและเคบิน" (SN-1 · D3–D8): สินค้า + เรือที่ผูก (ผังใช้อยู่/รอเริ่ม) + ประเภทเคบินในผัง + ราคาเคบิน + ช่องโหว่ราคา + fx + คำเตือน + ตัวเลือกเรือ
 * สินค้าไม่ใช่ Liveaboard ⇒ BAD_STATE (OC-2) · ร้าน/หน่วยอื่น ⇒ NOT_FOUND
 */
export async function loadLiveaboardProductVM(ctx: TripCtx, input: unknown, opts?: TripOpts): Promise<LiveaboardProductVMResult> {
  const g = await viewGate(ctx, isRec(input) ? input.unitId : undefined);
  if (isFail(g)) return g;
  const p = vmInput.safeParse(input);
  if (!p.success) return badInput(p.error);
  const now = nowOf(opts);
  if (!now) return failOf("INVALID_INPUT", "เวลาไม่ถูกต้อง");
  const today = ymdIn(g.tz, now);
  const T = g.tenantId,
    U = g.unitId;
  const db = unitDb(g);
  const prods = await db.$queryRaw<{ id: string; productType: string; status: string; currency: string; sourceKind: string; vesselId: string | null; slug: string; shopSlug: string | null; openTrips: unknown; profilePromptpay: string | null }[]>`
    SELECT p."id", p."productType", p."status", p."currency", p."sourceKind", p."vesselId", p."slug",
      (SELECT t."slug" FROM "Tenant" t WHERE t."id" = p."tenantId") AS "shopSlug",
      (SELECT pp."promptpayId" FROM "PaymentProfile" pp WHERE pp."tenantId" = p."tenantId") AS "profilePromptpay",
      (SELECT json_agg(json_build_object('stopSell', x."stopSell", 'free', x."free")) FROM (
        SELECT d."stopSell", EXISTS (
          SELECT 1 FROM "TripUnit" u JOIN "VesselBerth" b ON b."id" = u."berthId" AND b."tenantId" = u."tenantId" AND b."versionId" = d."deckPlanVersionId"
          WHERE u."departureId" = d."id" AND u."tenantId" = d."tenantId" AND u."unitId" = d."unitId" AND b."bedKind" <> 'EXTRA'
          GROUP BY b."cabinId" HAVING bool_and(b."sellable" AND u."status" = 'FREE')) AS "free"
        FROM "TripDeparture" d LEFT JOIN "TripOption" o ON o."id" = d."optionId" AND o."tenantId" = d."tenantId"
        WHERE d."productId" = p."id" AND d."tenantId" = p."tenantId" AND d."unitId" = p."unitId" AND d."deckPlanVersionId" IS NOT NULL
          AND d."status" IN ('OPEN', 'GUARANTEED') AND (d."optionId" IS NULL OR o."active") AND d."startsAt" > ${now} AND (d."cutoffAt" IS NULL OR d."cutoffAt" > ${now})
        ORDER BY d."localDate", d."id" LIMIT ${OPEN_TRIP_SCAN}) x) AS "openTrips"
    FROM "TripProduct" p WHERE p."id" = ${p.data.productId} AND p."tenantId" = ${T} AND p."unitId" = ${U}`;
  const prod = prods[0];
  if (!prod) return failOf("NOT_FOUND", "ไม่พบสินค้าในหน่วยนี้");
  if (prod.productType !== "LIVEABOARD") return failOf("BAD_STATE", "แท็บเรือและเคบินใช้ได้เฉพาะสินค้า Liveaboard");
  const pv = prod.vesselId;
  const [vessels, vers, paxRows, priceRows, seasonRows, settings] = await Promise.all([
    db.$queryRaw<VesselRowQ[]>`
      SELECT "id", "code", "name", "status", "resourceId" FROM "Vessel"
      WHERE "tenantId" = ${T} AND "unitId" = ${U} AND ("status" = 'ACTIVE' OR "id" = ${pv}::text)
      ORDER BY "code", "id"`,
    db.$queryRaw<VerRowQ[]>`
      SELECT v."id", v."vesselId", v."version", v."effectiveFrom" AS "eff", v."berthCount", v."sellableBerthCount",
        (SELECT count(*)::int FROM "VesselCabin" c WHERE c."versionId" = v."id" AND c."tenantId" = ${T} AND c."unitId" = ${U}) AS "cabins"
      FROM "VesselDeckPlanVersion" v JOIN "Vessel" s ON s."id" = v."vesselId" AND s."tenantId" = v."tenantId" AND s."unitId" = v."unitId"
      WHERE v."tenantId" = ${T} AND v."unitId" = ${U} AND v."status" = 'PUBLISHED' AND (s."status" = 'ACTIVE' OR s."id" = ${pv}::text)`,
    db.$queryRaw<{ id: string; code: string; label: unknown; active: boolean }[]>`
      SELECT "id", "code", "label", "active" FROM "TripPaxType" WHERE "productId" = ${prod.id} AND "tenantId" = ${T} AND "unitId" = ${U} ORDER BY "sortOrder", "id"`,
    db.$queryRaw<LvbPrice[]>`
      SELECT "id", "cabinTypeId", "paxTypeId", "seasonId", "departureId", "currency", "amountMinor",
        ("optionId" IS NOT NULL OR "weekdayMask" IS NOT NULL OR "bookFrom" IS NOT NULL OR "bookTo" IS NOT NULL OR "travelFrom" IS NOT NULL OR "travelTo" IS NOT NULL) AS "conditional"
      FROM "TripPrice"
      WHERE "productId" = ${prod.id} AND "tenantId" = ${T} AND "unitId" = ${U} ORDER BY "id"`,
    db.$queryRaw<{ id: string; name: string; dateStart: Date; dateEnd: Date; priority: number }[]>`
      SELECT "id", "name", "dateStart", "dateEnd", "priority" FROM "TripSeason" WHERE "tenantId" = ${T} AND "unitId" = ${U} AND "status" = 'ACTIVE' ORDER BY "dateStart", "id"`,
    resolveSettings({ tenantId: T }, [...PRICING_POLICY_KEYS, ...ONLINE_KEYS], { unitId: U, productId: prod.id }, now),
  ]);
  const verBy = new Map<string, VerRowQ[]>();
  for (const v of vers) verBy.set(v.vesselId, [...(verBy.get(v.vesselId) ?? []), v]);
  const vesselOf = (r: VesselRowQ): LvbVessel => ({ id: r.id, code: r.code, name: textOf(r.name), status: r.status, hasResource: r.resourceId !== null, resourceId: r.resourceId, ...versionsOf(verBy.get(r.id) ?? [], today) });
  const own = pv ? (vessels.find((v) => v.id === pv) ?? null) : null;
  const vessel = own ? vesselOf(own) : null;
  const vesselChoices = vessels.filter((v) => v.status === "ACTIVE").map(vesselOf);

  // ── ประเภทเคบินในผัง current/next (D8) + ประเภทของแถวราคา (คำเตือน D6) — คำสั่งเดียวแต่ละชุด ──
  const planIds = [vessel?.current?.versionId, vessel?.next?.versionId].filter((x): x is string => !!x);
  const priceTypeIds = [...new Set(priceRows.map((r) => r.cabinTypeId).filter((x): x is string => !!x))];
  const [counts, typeRows] = await Promise.all([
    db.$queryRaw<{ versionId: string; cabinTypeId: string; cabins: number; berths: number }[]>`
      SELECT c."versionId", c."cabinTypeId", count(DISTINCT c."id")::int AS "cabins", count(b."id")::int AS "berths"
      FROM "VesselCabin" c LEFT JOIN "VesselBerth" b ON b."cabinId" = c."id" AND b."tenantId" = c."tenantId" AND b."unitId" = c."unitId"
      WHERE c."tenantId" = ${T} AND c."unitId" = ${U} AND c."versionId" = ANY(${planIds}::text[])
      GROUP BY c."versionId", c."cabinTypeId"`,
    db.$queryRaw<{ id: string; code: string; name: unknown; vesselId: string | null; status: string; basePriceMinor: number | null; currency: string | null; sortOrder: number }[]>`
      SELECT "id", "code", "name", "vesselId", "status", "basePriceMinor", "currency", "sortOrder" FROM "VesselCabinType"
      WHERE "tenantId" = ${T} AND "unitId" = ${U} AND ("id" = ANY(${priceTypeIds}::text[]) OR "id" IN (
        SELECT "cabinTypeId" FROM "VesselCabin" WHERE "tenantId" = ${T} AND "unitId" = ${U} AND "versionId" = ANY(${planIds}::text[])))`,
  ]);
  const typeById = new Map(typeRows.map((t) => [t.id, t]));
  const inPlan = (versionId: string | undefined, typeId: string) => {
    const r = versionId ? counts.find((c) => c.versionId === versionId && c.cabinTypeId === typeId) : undefined;
    return { cabins: Number(r?.cabins ?? 0), berths: Number(r?.berths ?? 0) };
  };
  const planTypeIds = [...new Set(counts.map((c) => c.cabinTypeId))];
  const cabinTypes: LvbCabinType[] = planTypeIds
    .map((id) => typeById.get(id))
    .filter((t): t is NonNullable<typeof t> => !!t)
    .map((t) => ({
      cabinTypeId: t.id,
      code: t.code,
      name: textOf(t.name),
      vesselId: t.vesselId,
      status: t.status,
      basePriceMinor: t.basePriceMinor === null ? null : Number(t.basePriceMinor),
      currency: t.currency,
      sortOrder: Number(t.sortOrder),
      inCurrent: inPlan(vessel?.current?.versionId, t.id),
      inNext: inPlan(vessel?.next?.versionId, t.id),
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));
  const paxTypes = paxRows.map((r) => ({ id: r.id, code: r.code, label: textOf(r.label), active: r.active }));
  const prices = priceRows.map((r) => ({ ...r, amountMinor: Number(r.amountMinor), conditional: r.conditional === true }));
  const policy: Record<string, unknown> = {};
  for (const k of PRICING_POLICY_KEYS) if (settings[k]) policy[k] = settings[k].value;
  const fxMissing = !hasRate(policy["trips.fx.rates"], prod.currency);

  // ── คำเตือน (D6 · รหัสชุดเดียวกับ setProductVessel) ──
  const warnings: LvbWarning[] = [];
  if (vessel && own) {
    const other = prices.filter((r) => {
      const t = r.cabinTypeId ? typeById.get(r.cabinTypeId) : undefined;
      return !!t && t.vesselId !== null && t.vesselId !== own.id;
    }).length;
    if (other > 0) warnings.push({ code: "CABIN_PRICES_OTHER_VESSEL", n: other });
    if (!(verBy.get(own.id) ?? []).length) warnings.push({ code: "NO_PUBLISHED_PLAN" });
    if (!own.resourceId) warnings.push({ code: "VESSEL_NO_RESOURCE" });
  }

  // ── ช่องโหว่ราคา (Q3 + มติ b ข้อ 3–5): ถามแกนด้วยแถวระดับฐานของเคบินนั้นในสกุลสินค้า ──
  const seasons = seasonRows.map((s) => ({ id: s.id, name: s.name, dateStart: ymdOf(s.dateStart) ?? "", dateEnd: ymdOf(s.dateEnd) ?? "", priority: Number(s.priority) }));
  const core = vessel
    ? effectiveByCore({ product: prod, unitId: U, tz: g.tz, now, today, policy, cabinTypeIds: cabinTypes.map((t) => t.cabinTypeId), paxTypes, prices, seasons })
    : { effective: [], gaps: [], gapError: null };
  const priceGaps = core.gaps;
  // ราคาเคบินที่ตารางไม่แสดง (มีเงื่อนไข/เฉพาะรอบ) ก็ขายได้ — ไม่นับว่าไม่มีราคา
  const hasOtherPrice = prices.some((r) => r.cabinTypeId !== null && r.currency === prod.currency && (r.conditional || r.departureId !== null));

  return {
    ok: true,
    product: { id: prod.id, productType: prod.productType, status: prod.status, currency: prod.currency, sourceKind: prod.sourceKind, vesselId: pv },
    vessel,
    cabinTypes,
    paxTypes,
    prices,
    seasons: seasons.map(({ id, name, dateStart, dateEnd }) => ({ id, name, dateStart, dateEnd })),
    priceGaps,
    gapError: core.gapError,
    effective: core.effective,
    fxMissing,
    warnings,
    vesselChoices,
    today,
    online: onlineOf(prod, (k) => settings[k]?.value, core.effective.length > 0 || hasOtherPrice, now),
    flags: { canEditPrice: g.canEditPrice, canEditProduct: g.canEditProduct },
  };
}

/**
 * ราคาที่ใช้จริงต่อช่อง (MJ-1) + ช่องโหว่ (Q3 · มติ b ข้อ 3–5) — ถามแกน `resolveTripPrice` ต่อ (ระดับ × ประเภทเคบิน × ประเภทผู้เดินทาง active) ไม่คิดสูตรเอง
 * ระดับฐาน: เฉพาะแถวฐาน (ไม่มีฤดู/รอบ) ของเคบินนั้นในสกุลสินค้า · ระดับฤดู S: แถวฐาน + แถวของ S โดยวันเดินทาง = วันเริ่มของ S (ลำดับ/เด็ก %/"ทุกคน" ตามแกน)
 * ใช้เฉพาะแถวไม่มีเงื่อนไข (ตรงกับตาราง B2 · MJ-2) · ช่องโหว่ = ระดับฐานที่แกนตอบ PRICE_MISSING · แกนล้มด้วยเหตุอื่น ⇒ gapError (mn-5)
 * ไม่มี SQL (บริสุทธิ์) · สกุลไม่มีอัตรา ⇒ ใส่อัตราแทน (unitMinor ของที่นั่งไม่ขึ้นกับอัตรา)
 */
function effectiveByCore(a: {
  product: { id: string; currency: string };
  unitId: string;
  tz: string;
  now: Date;
  today: string;
  policy: Record<string, unknown>;
  cabinTypeIds: string[];
  paxTypes: { id: string; code: string; active: boolean }[];
  prices: LvbPrice[];
  seasons: { id: string; dateStart: string; dateEnd: string; priority: number }[];
}): { effective: LvbEffective[]; gaps: { cabinTypeId: string; paxTypeId: string }[]; gapError: string | null } {
  const effective: LvbEffective[] = [];
  const gaps: { cabinTypeId: string; paxTypeId: string }[] = [];
  let gapError: string | null = null;
  const policy = hasRate(a.policy["trips.fx.rates"], a.product.currency) ? a.policy : withRate(a.policy, a.product.currency);
  const active = a.paxTypes.filter((p) => p.active);
  const plain = a.prices.filter((r) => !r.conditional && r.departureId === null && r.currency === a.product.currency);
  const levels: { key: string; season: (typeof a.seasons)[number] | null }[] = [{ key: "base", season: null }, ...a.seasons.map((s) => ({ key: s.id, season: s }))];
  for (const lv of levels) {
    const date = lv.season ? lv.season.dateStart : a.today;
    for (const cabinTypeId of a.cabinTypeIds) {
      const rows = plain.filter((r) => r.cabinTypeId === cabinTypeId && (r.seasonId === null || (lv.season !== null && r.seasonId === lv.season.id)));
      for (const pt of active) {
        const inp: TripPricingInput = {
          now: a.now.toISOString(),
          tz: a.tz,
          unitId: a.unitId,
          channel: "COUNTER",
          actor: "STAFF",
          currency: a.product.currency,
          product: { id: a.product.id, productType: "LIVEABOARD", currency: a.product.currency },
          cabinTypeId,
          departure: { id: "__cell__", localDate: date, startsAt: a.now.toISOString(), optionId: null, capacity: 1, sold: 0, held: 0, reserved: 0, minPax: null, days: 1, nights: 0, costSatang: 0, deckPlanVersionId: null },
          paxTypes: a.paxTypes.map((p) => ({ id: p.id, code: p.code, countsCapacity: true, active: p.active })),
          pax: [{ paxTypeId: pt.id, qty: 1 }],
          extras: [],
          requestedExtras: [],
          pickup: null,
          prices: rows.map((r) => ({ id: r.id, optionId: null, paxTypeId: r.paxTypeId, cabinTypeId: r.cabinTypeId, seasonId: r.seasonId, departureId: null, currency: r.currency, amountMinor: r.amountMinor, weekdayMask: null, bookFrom: null, bookTo: null, travelFrom: null, travelTo: null, priority: 0 })),
          seasons: lv.season ? [{ id: lv.season.id, dateStart: lv.season.dateStart, dateEnd: lv.season.dateEnd, priority: lv.season.priority, status: "ACTIVE" }] : [],
          rules: [],
          promoCode: null,
          promoProviders: [],
          agency: null,
          agentDiscountSatang: 0,
          overrides: [],
          overrideGrant: { canOverride: false, approvals: [] },
          policy,
        };
        const r = resolveTripPrice(inp);
        if (r.ok) {
          const it = r.value.items.find((x) => x.itemRef === `seat:${pt.code}`);
          const tr = it?.priceTrace ?? [];
          const last = tr[tr.length - 1];
          if (it) effective.push({ level: lv.key, cabinTypeId, paxTypeId: pt.id, unitMinor: it.unitMinor, refId: last?.refId ?? "", note: last?.note ?? null });
        } else if (isRec(r.details) && r.details.reason === "PRICE_MISSING") {
          if (lv.key === "base") gaps.push({ cabinTypeId, paxTypeId: pt.id });
        } else if (lv.key === "base" && gapError === null) gapError = isRec(r.details) && typeof r.details.reason === "string" && r.details.reason ? r.details.reason : r.code;
      }
    }
  }
  return { effective, gaps, gapError };
}

// ═══════════════════════ SN-3 previewCabinPrices ═══════════════════════
export type CabinPriceCell = { paxTypeId: string; unitMinor: number; priceSource: string; refId: string } | { paxTypeId: string; missing: true; reason?: string };
export type CabinPricePreview = {
  departureId: string;
  currency: string;
  fxMissing: boolean;
  deckPlanVersionId: string | null;
  rows: { cabinTypeId: string; code: string; name: { th: string; en: string }; cells: CabinPriceCell[] }[];
  paxTypes: { id: string; code: string; label: { th: string; en: string } }[];
  canEditPrice: boolean;
};
export type CabinPricePreviewResult = ({ ok: true } & CabinPricePreview) | DepartureFail;
const previewInput = z.strictObject({ unitId: ID, departureId: ID });

/**
 * 🔴 ตัวอ่านสำหรับจอเท่านั้น — ห้ามนำผลไปคิดราคาขาย/บันทึก (L1.4 ใช้ quote/snapshot เดิม): สกุลไม่มีอัตราใช้อัตราแทน 1.0 และผลมีแค่ unitMinor ของที่นั่ง (mn-4)
 * ราคาหน้าร้านของรอบต่อ (ประเภทเคบินในผังของรอบ × ประเภทผู้เดินทาง active) — แกนคิดราคาจริง: โหลดอินพุตครั้งเดียว (loadPricingInput · STAFF · COUNTER) แล้ว resolveTripPrice ต่อช่อง
 * PRICE_MISSING ⇒ {missing:true} · สกุลไม่มีอัตรา ⇒ fxMissing + ใส่อัตราแทน (unitMinor ไม่ขึ้นกับอัตรา) · รอบนับที่นั่ง ⇒ rows [] (OC-4) · ไม่ถือที่ ไม่เขียน
 */
export async function previewCabinPrices(ctx: TripCtx, input: unknown, opts?: TripOpts): Promise<CabinPricePreviewResult> {
  const g = await viewGate(ctx, isRec(input) ? input.unitId : undefined);
  if (isFail(g)) return g;
  const p = previewInput.safeParse(input);
  if (!p.success) return badInput(p.error);
  const now = nowOf(opts);
  if (!now) return failOf("INVALID_INPUT", "เวลาไม่ถูกต้อง");
  const T = g.tenantId,
    U = g.unitId;
  const db = unitDb(g);
  const deps = await db.$queryRaw<{ id: string; productId: string; deckPlanVersionId: string | null; currency: string }[]>`
    SELECT d."id", d."productId", d."deckPlanVersionId", p."currency" FROM "TripDeparture" d
    JOIN "TripProduct" p ON p."id" = d."productId" AND p."tenantId" = d."tenantId" AND p."unitId" = d."unitId"
    WHERE d."id" = ${p.data.departureId} AND d."tenantId" = ${T} AND d."unitId" = ${U}`;
  const dep = deps[0];
  if (!dep) return failOf("NOT_FOUND", "ไม่พบทริปนี้ในหน่วยนี้");
  const [paxRows, typeRows] = await Promise.all([
    db.$queryRaw<{ id: string; code: string; label: unknown }[]>`
      SELECT "id", "code", "label" FROM "TripPaxType" WHERE "productId" = ${dep.productId} AND "tenantId" = ${T} AND "unitId" = ${U} AND "active" ORDER BY "sortOrder", "id"`,
    db.$queryRaw<{ id: string; code: string; name: unknown; sortOrder: number }[]>`
      SELECT t."id", t."code", t."name", t."sortOrder" FROM "VesselCabinType" t
      WHERE t."tenantId" = ${T} AND t."unitId" = ${U} AND t."id" IN (
        SELECT "cabinTypeId" FROM "VesselCabin" WHERE "tenantId" = ${T} AND "unitId" = ${U} AND "versionId" = ${dep.deckPlanVersionId}::text)
      ORDER BY t."sortOrder", t."code", t."id"`,
  ]);
  const paxTypes = paxRows.map((r) => ({ id: r.id, code: r.code, label: textOf(r.label) }));
  const head = { departureId: dep.id, currency: dep.currency, deckPlanVersionId: dep.deckPlanVersionId, paxTypes, canEditPrice: g.canEditPrice };
  if (!dep.deckPlanVersionId || !typeRows.length || !paxTypes.length) return { ok: true, ...head, fxMissing: false, rows: [] };
  const sell = { tenantId: T, unitId: U, channel: "COUNTER" as const, actor: { kind: "STAFF" as const, userId: g.actorId ?? "" }, now, locale: "th" as const };
  const loaded = await loadPricingInput(sell, { productKind: "TRIP", unitId: U, productId: dep.productId, slotId: dep.id, pax: [{ paxTypeId: paxTypes[0]?.id ?? "", qty: 1 }] });
  if (!loaded.ok) return failOf(loaded.code === "NOT_FOUND" ? "NOT_FOUND" : "BAD_STATE", loaded.messageTh);
  const base = loaded.value;
  const fxMissing = !hasRate(base.policy["trips.fx.rates"], base.currency);
  const policy = fxMissing ? withRate(base.policy, base.currency) : base.policy;
  // mn-6: กรองแถวที่แกนจะไม่ใช้กับช่องเหล่านี้อยู่แล้ว (รอบอื่น · เคบินนอกผังของรอบ) ก่อนวน — ผลไม่เปลี่ยน (แกนกรองแบบเดียวกัน)
  const typeIds = new Set(typeRows.map((t) => t.id));
  const prices = base.prices.filter((r) => (r.departureId === null || r.departureId === dep.id) && r.cabinTypeId !== null && typeIds.has(r.cabinTypeId));
  const rows = typeRows.map((t) => ({
    cabinTypeId: t.id,
    code: t.code,
    name: textOf(t.name),
    cells: paxTypes.map((pt): CabinPriceCell => {
      const r = resolveTripPrice({ ...base, policy, prices, pax: [{ paxTypeId: pt.id, qty: 1 }], cabinTypeId: t.id });
      if (!r.ok) return { paxTypeId: pt.id, missing: true, reason: isRec(r.details) && typeof r.details.reason === "string" ? r.details.reason : r.code };
      const it = r.value.items.find((x) => x.itemRef === `seat:${pt.code}`);
      if (!it) return { paxTypeId: pt.id, missing: true, reason: "PRICE_MISSING" };
      const tr = it.priceTrace;
      return { paxTypeId: pt.id, unitMinor: it.unitMinor, priceSource: it.priceSource, refId: tr[tr.length - 1]?.refId ?? "" };
    }),
  }));
  return { ok: true, ...head, fxMissing, rows };
}

// ═══════════════════════ SN-4 loadDepartureBerthVM ═══════════════════════
export type DepartureBerthItem = {
  departureId: string;
  vesselId: string | null;
  deckPlanVersionId: string;
  version: number;
  /** L1.5a1c: สินค้าเผยแพร่ + THB (หน้าจองออนไลน์ของเรือเปิดให้เห็น) */
  published: boolean;
  berths: { total: number; sellable: number; blocked: number };
  byType: { cabinTypeId: string; code: string; name: { th: string; en: string }; cabins: number; berths: number; blocked: number }[];
};
export type DepartureBerthVMResult = { ok: true; items: DepartureBerthItem[] } | DepartureFail;
const berthInput = z.strictObject({ unitId: ID, departureIds: z.array(ID).min(1).max(200) });

/** ผัง/เตียงของรอบ (D1) — นับจาก TripUnit ของรอบ (ขายได้ = ทั้งหมด − BLOCKED · มติ b ข้อ 8) · รอบนับที่นั่ง/ร้านอื่น/ไม่มีจริง ไม่อยู่ในผล · 2 คำสั่งต่อชุด */
export async function loadDepartureBerthVM(ctx: TripCtx, input: unknown, opts?: TripOpts): Promise<DepartureBerthVMResult> {
  const g = await viewGate(ctx, isRec(input) ? input.unitId : undefined);
  if (isFail(g)) return g;
  const p = berthInput.safeParse(input);
  if (!p.success) return badInput(p.error);
  if (!nowOf(opts)) return failOf("INVALID_INPUT", "เวลาไม่ถูกต้อง");
  const T = g.tenantId,
    U = g.unitId;
  const ids = [...new Set(p.data.departureIds)];
  const db = unitDb(g);
  const [deps, agg] = await Promise.all([
    db.$queryRaw<{ id: string; vesselId: string | null; deckPlanVersionId: string; version: number; published: boolean }[]>`
      SELECT d."id", d."vesselId", d."deckPlanVersionId", v."version",
        EXISTS (SELECT 1 FROM "TripProduct" p WHERE p."id" = d."productId" AND p."tenantId" = d."tenantId" AND p."unitId" = d."unitId" AND p."status" = 'ACTIVE' AND p."vesselId" IS NOT NULL AND p."currency" = 'THB') AS "published"
      FROM "TripDeparture" d
      JOIN "VesselDeckPlanVersion" v ON v."id" = d."deckPlanVersionId" AND v."tenantId" = d."tenantId" AND v."unitId" = d."unitId"
      WHERE d."id" = ANY(${ids}::text[]) AND d."tenantId" = ${T} AND d."unitId" = ${U}`,
    db.$queryRaw<{ departureId: string; cabinTypeId: string; code: string; name: unknown; sortOrder: number; cabins: number; berths: number; blocked: number }[]>`
      SELECT u."departureId", c."cabinTypeId", t."code", t."name", t."sortOrder",
        count(DISTINCT u."cabinId")::int AS "cabins", count(*)::int AS "berths", (count(*) FILTER (WHERE u."status" = 'BLOCKED'))::int AS "blocked"
      FROM "TripUnit" u
      JOIN "VesselCabin" c ON c."id" = u."cabinId" AND c."tenantId" = u."tenantId" AND c."unitId" = u."unitId"
      JOIN "VesselCabinType" t ON t."id" = c."cabinTypeId" AND t."tenantId" = c."tenantId" AND t."unitId" = c."unitId"
      WHERE u."departureId" = ANY(${ids}::text[]) AND u."tenantId" = ${T} AND u."unitId" = ${U}
      GROUP BY u."departureId", c."cabinTypeId", t."code", t."name", t."sortOrder"`,
  ]);
  const items: DepartureBerthItem[] = deps.map((d) => {
    const byType = agg
      .filter((a) => a.departureId === d.id)
      .sort((a, b) => Number(a.sortOrder) - Number(b.sortOrder) || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0))
      .map((a) => ({ cabinTypeId: a.cabinTypeId, code: a.code, name: textOf(a.name), cabins: Number(a.cabins), berths: Number(a.berths), blocked: Number(a.blocked) }));
    const total = byType.reduce((s, x) => s + x.berths, 0);
    const blocked = byType.reduce((s, x) => s + x.blocked, 0);
    return { departureId: d.id, vesselId: d.vesselId, deckPlanVersionId: d.deckPlanVersionId, version: Number(d.version), published: d.published === true, berths: { total, sellable: total - blocked, blocked }, byType };
  });
  return { ok: true, items };
}
