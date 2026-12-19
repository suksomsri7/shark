// ─────────────────────────────────────────────────────────────
// trips/pricing.ts — ตัวโหลดที่ป้อนตัวเลือกราคาบริสุทธิ์ + quote ของ Sellable + snapshot การจอง (RUN TRIPS T0.5)
// ใบสั่ง ledger/trips-briefs/T0.5.md §5.1 §5.5 · สัญญา CC §C (Quote) §F §E (snapshotPolicy นอก tx · L-5)
//
// 🔴 อ่านอย่างเดียว: ไม่มี INSERT/UPDATE/outbox (quote ไม่เขียนฐาน) · tenantDb({tenantId, unitId}) เท่านั้น
// 🔴 ไม่ import โมดูลอื่น — เอเจนซี่ (A1.3) และแต้ม/คูปอง (X.2) เข้ามาทาง port ที่ลงทะเบียน (registerAgencyPricingPort · registerTripPromoProvider)
// 🔴 รอบอ่านจากตาราง TripDeparture ตรง (บริการรอบของ T0.3 ยังไม่ลงทรีนี้)
// ─────────────────────────────────────────────────────────────
import { createHash } from "node:crypto";
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import type { DueSpec, LineRequest, Money, Quote, QuoteLine, QuoteRequest, SellCtx, SellResult } from "@/lib/core/sellable";
import { defaultFor, getDef, resolveSettings, snapshotPolicy, type PolicySnapshot } from "@/lib/core/settings";
import { minorToSatang, mulDivHalfUp } from "./money-math";
import {
  REASON_TH,
  TRIP_DEFAULT_TZ,
  agencyPricingInputSchema,
  tripTzValid,
  priceFingerprint,
  resolveTripPrice,
  type AgencyPricingInput,
  type CancelStepBp,
  type PricedQuote,
  type TripPricingInput,
} from "./pricing-core";
import { SnapshotKeyMissing, toTripsSnapshot, type SnapshotFlags, type TripsBookingSnapshot } from "./snapshot";
import { berthChannelOpen, berthLineChannelOpen, berthLineModeOf, hasBerthFields, resolveLineBerths, type LineBerths } from "./liveaboard/berths"; // TRIPS L1.4a1b ▸ ตัวแก้เตียงของบรรทัด (§3.2) ◂ · L1.5a1a สองขั้น

// ═══════════════ port (ฉีดได้ · คืนตัวยกเลิกลงทะเบียน) ═══════════════
export type AgencyPricingQuery = { agentAccountId?: string; linkId?: string; productId: string; departureId: string; travelDate: string; at: Date; currency?: string /* สกุลของการจอง (A1.3a Z1) */ };
export type AgencyPricingPort = { load(ctx: SellCtx, q: AgencyPricingQuery): Promise<AgencyPricingInput | null> };
export type TripPromoProvider = {
  key: string;
  evaluate(ctx: SellCtx, q: { partyId: string; discountableSatang: number; lines: { itemRef: string; amountSatang: number }[] }): Promise<{ ref: string; label: string; discountSatang: number } | null>;
  redeemInTx(tx: unknown, ctx: SellCtx, q: { ref: string; bookingId: string; discountSatang: number }): Promise<void>;
  releaseInTx(tx: unknown, ctx: SellCtx, q: { bookingId: string }): Promise<void>;
};
let agencyPort: AgencyPricingPort | null = null;
const promoProviders = new Map<string, TripPromoProvider>();

/** A1.3 ลงทะเบียนชั้นเอเจนซี่ (ระดับ/สัญญา/เงื่อนไขเงิน) — ตัวล่าสุดชนะ */
export function registerAgencyPricingPort(port: AgencyPricingPort): () => void {
  agencyPort = port;
  return () => {
    if (agencyPort === port) agencyPort = null;
  };
}
/** X.2 ลงทะเบียนแต้ม/คูปอง/บัตรของขวัญ (ต่อ key) — ไม่มี = ไม่มีส่วนลด */
export function registerTripPromoProvider(p: TripPromoProvider): () => void {
  promoProviders.set(p.key, p);
  return () => {
    if (promoProviders.get(p.key) === p) promoProviders.delete(p.key);
  };
}

// ═══════════════ ชนิด/ข้อความ ═══════════════
type Fail = Extract<SellResult<never>, { ok: false }>;
const fail = (code: Fail["code"], messageTh: string, details?: Record<string, unknown>): Fail => ({ ok: false, code, messageTh, retryable: false, ...(details ? { details } : {}) });
const NOT_FOUND_TH = "ไม่พบรายการนี้ในหน่วยที่เลือก";
const INT4 = 2_147_483_647;
const ID = z.string().min(1).max(200);
const NN = z.number().int().min(0).max(INT4);

const CTX = z.object({
  tenantId: ID,
  unitId: ID,
  channel: z.string().min(1).max(40),
  actor: z.object({ kind: z.enum(["STAFF", "AGENT", "PUBLIC", "SYSTEM"]), agentAccountId: z.string().optional() }),
  now: z.date().optional(),
  locale: z.enum(["th", "en"]).optional(),
});
const LINE = z.strictObject({
  productKind: z.string(),
  unitId: ID,
  productId: ID,
  slotId: ID,
  optionId: ID.optional(),
  pax: z.array(z.strictObject({ paxTypeId: ID, qty: NN.max(100_000) })).min(1).max(50),
  unitIds: z.array(ID).max(200).optional(),
  wholeCabinIds: z.array(ID).max(200).optional(),
  // TRIPS L1.4a2 ▸ แยกเตียง/แชร์ (§4.3) — ตัวโหลดไม่ส่งต่อทั้งสามเข้า TripPricingInput ⇒ ลายนิ้วมือ/quoteId ไม่มีเพศ ◂
  berthSex: z.array(z.strictObject({ unitId: ID, sex: z.enum(["M", "F", "X"]) })).max(200).optional(),
  confirmShare: z.literal(true).optional(),
  extraBerthPaxTypeId: ID.optional(),
  extras: z.array(z.strictObject({ extraId: ID, qty: NN.max(100_000) })).max(200).optional(),
  pickupZoneId: ID.optional(),
  promoCode: z.string().max(64).optional(),
  currency: z.string().regex(/^[A-Z]{3}$/).optional(),
});
const OPTS = z.strictObject({
  overrides: z.array(z.strictObject({ itemRef: z.string().min(1).max(200), unitMinor: NN, reason: z.string().max(500) })).max(200).optional(),
  canOverride: z.boolean().optional(),
  // TRIPS T0.6 ▸ มติผู้คุม T0.6 §16 ข้อ 3: resolvedMinor (int4) ส่งต่อถึง pricing-core (ตรวจราคาระบบ ณ ตอนอนุมัติ) · ลายนิ้วมือไม่รวมคำอนุมัติ ◂
  overrideApprovals: z.array(z.strictObject({ approvalId: ID, itemRef: z.string().min(1).max(200), unitMinor: NN, resolvedMinor: NN.optional() })).max(200).optional(),
  agentDiscountSatang: NN.optional(),
  partyId: ID.optional(),
  linkId: ID.optional(),
  flags: z.record(z.string(), z.unknown()).optional(),
});
export type QuoteLineOpts = z.input<typeof OPTS>;
/** TRIPS T0.6 ▸ ชื่อเดิมของ T0.6 (เท่ากับ QuoteLineOpts) ◂ */
export type TripQuoteOpts = QuoteLineOpts;
/**
 * ค่าตั้ง: อ่าน "ครั้งเดียว" ด้วย snapshotPolicy("trips.booking") — 35 คีย์ที่จดลง snapshot = ชุดเดียวกับที่ใช้คิดบรรทัด/ยอด/ตารางยกเลิก/งวด (มติ r2 ข้อ 6)
 * + คีย์ที่ไม่จดและไม่กระทบยอดเงิน: T11 (เพดานแก้มือ) · T12 (คำเตือนต้นทุน) · T5 (เวลาถือ → expiresAt) อ่านที่เวลาเดียวกัน
 */
const HOLD_KEY = "trips.sell.holdMinutes";
const EXTRA_KEYS = ["trips.price.manualOverrideApprovalPct", "trips.price.costWarnMarginPct", HOLD_KEY];
type Loaded = { input: TripPricingInput; tripsPolicy: PolicySnapshot; berths?: LineBerths };
// TRIPS L1.4a1b ▸ ข้อความไทยของเหตุเตียงที่ตัวคิดราคาคืน (ใบ L1.4 §3.9) ◂
const BERTH_TH: Record<string, string> = {
  BERTH_CHANNEL_CLOSED: "ทริปที่ขายเป็นเตียงเปิดจองได้เฉพาะพนักงานที่หน้าร้านในตอนนี้",
  PUBLIC_THB_ONLY: "จองออนไลน์ชำระเป็นเงินบาทเท่านั้น", // TRIPS L1.5a1a r1 ◂
  CABIN_NOT_AVAILABLE: "ห้องนี้ไม่ว่างสำหรับจองออนไลน์ — เลือกห้องอื่น", // TRIPS L1.5a1a r1 ◂
  BERTH_LINK_NOT_READY: "ลิงก์ตัวแทนยังใช้จองห้องบนเรือไม่ได้ — จองผ่านหน้าร้านหรือหน้าเว็บโดยตรง", // TRIPS L1.5a1a ▸ M5 ◂
  BERTH_REQUIRED: "ทริปนี้ขายเป็นเตียงตามผังเรือ — เลือกห้องที่จะจองก่อน",
  BERTH_PAX_MISMATCH: "จำนวนผู้เดินทาง (ไม่นับทารก) ต้องเท่ากับจำนวนเตียงของห้องที่เลือก — ขายพักเดี่ยวใช้การแก้ราคา",
  SHARE_INFANT: "เด็กเล็กเข้าพักห้องแชร์กับผู้อื่นไม่ได้ — จองทั้งห้อง", // TRIPS L1.4a2 ◂
  SEX_NOT_NEEDED: "ห้องนี้ไม่ต้องใช้ข้อมูลเพศ",
  EXTRA_PAX_INVALID: "ประเภทผู้เดินทางของเตียงเสริมไม่อยู่ในรายการ",
  MULTI_CABIN_SEPARATE_BOOKINGS: "ห้องต่างประเภทในทริปเดียวกันจะแยกเป็นการจองละประเภท — ค่าธรรมเนียมต่อการจองคิดซ้ำและส่วนลดกลุ่มอาจไม่ได้",
};

const ymdOf = (d: Date) => d.toISOString().slice(0, 10);
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
function labelOf(v: unknown, locale: "th" | "en"): string {
  if (typeof v === "string") return v;
  if (!isRec(v)) return "";
  const pick = v[locale] ?? v.th;
  return typeof pick === "string" ? pick : "";
}

// ═══════════════ ตัวโหลด ═══════════════
/**
 * อ่านทุกอย่างที่ตัวเลือกราคาต้องใช้ของบรรทัดคำขอ (ไม่เขียนฐาน)
 * ไม่ตรวจสถานะรอบ/เวลาปิดรับ/ที่ว่าง (เป็นของ T0.4 ถือที่ · T0.6 ยืนยัน) · STAFF/SYSTEM คิดราคาสินค้า DRAFT ได้ · PUBLIC/AGENT เห็นเฉพาะ ACTIVE
 */
export async function loadPricingInput(ctx: SellCtx, line: LineRequest, opts?: QuoteLineOpts): Promise<SellResult<TripPricingInput>> {
  const r = await loadAll(ctx, line, opts);
  return r.ok ? { ok: true, value: r.value.input } : r;
}

async function loadAll(ctx: SellCtx, line: LineRequest, opts?: QuoteLineOpts): Promise<SellResult<Loaded>> {
  const c = CTX.safeParse(ctx);
  if (!c.success) return fail("NOT_FOUND", NOT_FOUND_TH);
  const kind = isRec(line) ? line.productKind : undefined;
  if (kind !== "TRIP") return fail("KIND_NOT_SUPPORTED", "สินค้าชนิดนี้ไม่ได้ขายผ่านโมดูลทัวร์");
  const l = LINE.safeParse(line);
  if (!l.success) return fail("VALIDATION", "ข้อมูลการจองยังไม่ครบหรือรูปแบบยังไม่ตรง", { issues: l.error.issues.slice(0, 5).map((i) => ({ path: i.path.join("."), message: i.message })) });
  const o = OPTS.safeParse(opts ?? {});
  if (!o.success) return fail("VALIDATION", "ตัวเลือกการคิดราคาไม่ถูกต้อง");
  const { tenantId, unitId } = c.data;
  const now = c.data.now ?? new Date();
  const locale = c.data.locale ?? "th";
  const actor = c.data.actor.kind;
  const L = l.data;
  if (L.unitId !== unitId) return fail("NOT_FOUND", NOT_FOUND_TH);
  const db = tenantDb({ tenantId, unitId });
  const unit = await tenantDb({ tenantId }).businessUnit.findFirst({ where: { id: unitId, tenantId, status: "ACTIVE" }, select: { id: true, type: true, settings: true } });
  if (!unit || unit.type !== "TRIPS") return fail("NOT_FOUND", NOT_FOUND_TH);
  const product = await db.tripProduct.findFirst({ where: { id: L.productId, tenantId, unitId }, select: { id: true, productType: true, currency: true, status: true } });
  if (!product || product.status === "ARCHIVED" || (product.status !== "ACTIVE" && actor !== "STAFF" && actor !== "SYSTEM")) return fail("NOT_FOUND", NOT_FOUND_TH);
  const productType = product.productType === "LIVEABOARD" ? "LIVEABOARD" : product.productType === "ATTRACTION" ? "ATTRACTION" : "TOUR";
  const currency = L.currency ?? product.currency;
  if (currency !== product.currency && productType !== "LIVEABOARD") return fail("CURRENCY_NOT_ALLOWED", "ทัวร์และสถานที่ขายเป็นเงินบาทเท่านั้น");
  const dep = await db.tripDeparture.findFirst({
    where: { id: L.slotId, tenantId, unitId, productId: product.id },
    select: { id: true, localDate: true, startsAt: true, optionId: true, capacity: true, sold: true, held: true, reserved: true, minPax: true, deckPlanVersionId: true },
  });
  if (!dep) return fail("NOT_FOUND", NOT_FOUND_TH);
  // TRIPS L1.4a1b ▸ บรรทัดเตียง (§3.2 · a1b-m1): หลังด่านสินค้า (DRAFT ของผู้ไม่ใช่พนักงาน ⇒ NOT_FOUND ก่อน) → ช่องทาง STAFF+COUNTER → ตัวแก้เตียง ◂
  let berths: LineBerths | undefined;
  if (hasBerthFields(L)) {
    // TRIPS L1.5a1a ▸ ขั้น 1 ก่อนตัวแก้เตียง (ไม่มีคำสั่ง · mode จากรูปบรรทัด M3 ⇒ PUBLIC รูป BERTH ปิดก่อนตรวจ id) → สกุลเงิน PUBLIC → ตัวแก้เตียง →
    //   ขั้น 2 (mode ของตัวแก้เตียง + M4) → เคบินที่ร้านปิดบางเตียง (ช่องที่เปิดเฉพาะ WHOLE) → M5 ลิงก์ (ก่อนอ่านลิงก์ที่ port) ◂
    if (!berthChannelOpen(actor, c.data.channel, berthLineModeOf(L))) return fail("SLOT_CLOSED", BERTH_TH.BERTH_CHANNEL_CLOSED, { reason: "BERTH_CHANNEL_CLOSED" });
    if (actor === "PUBLIC" && currency !== "THB") return fail("CURRENCY_NOT_ALLOWED", BERTH_TH.PUBLIC_THB_ONLY); // r1 ข้อ 1: ลูกค้าออนไลน์จ่ายได้เฉพาะบาท
    const rb = await resolveLineBerths({ tenantId, unitId }, { id: dep.id, deckPlanVersionId: dep.deckPlanVersionId }, L);
    if (!rb.ok) return fail(rb.code, rb.messageTh, rb.details);
    if (!berthLineChannelOpen(actor, c.data.channel, rb.value, L)) return fail("SLOT_CLOSED", BERTH_TH.BERTH_CHANNEL_CLOSED, { reason: "BERTH_CHANNEL_CLOSED" });
    if (!berthChannelOpen(actor, c.data.channel, "BERTH") && !rb.value.allMainSellable) return fail("BERTH_TAKEN", BERTH_TH.CABIN_NOT_AVAILABLE); // r1 ข้อ 4: ไม่เผยเหตุ (ไม่มี details)
    if (actor === "PUBLIC" && o.data.linkId) return fail("VALIDATION", BERTH_TH.BERTH_LINK_NOT_READY, { reason: "BERTH_LINK_NOT_READY" });
    berths = rb.value;
  }
  if (L.optionId !== undefined && dep.optionId !== null && L.optionId !== dep.optionId) return fail("VALIDATION", "ตัวเลือกไม่ตรงกับรอบที่เลือก");
  const option = dep.optionId ? await db.tripOption.findFirst({ where: { id: dep.optionId, productId: product.id }, select: { nights: true } }) : null;
  const nights = option?.nights ?? 0;
  const travelDate = ymdOf(dep.localDate);

  // เอเจนซี่ (port)
  // TRIPS A1.8a ▸ ส่วนลดจากคอมฯ ของผู้กระทำ PUBLIC มาจากลิงก์เท่านั้น (§3.5 (2)) · ทางลิงก์เฉพาะ PUBLIC (OQ155 · m-5: AGENT ไม่ส่ง linkId ให้ port) ◂
  if (actor === "PUBLIC" && (o.data.agentDiscountSatang ?? 0) > 0) return fail("VALIDATION", REASON_TH.AGENT_DISCOUNT_NOT_ALLOWED, { reason: "AGENT_DISCOUNT_NOT_ALLOWED" });
  let agency: AgencyPricingInput | null = null;
  const agentAccountId = c.data.actor.kind === "AGENT" ? c.data.actor.agentAccountId : undefined;
  const linkId = actor === "PUBLIC" && o.data.linkId ? o.data.linkId : undefined;
  if (actor === "AGENT" || linkId) {
    const port = agencyPort;
    if (!port) {
      if (actor === "AGENT") return fail("FORBIDDEN", "ยังไม่ได้เปิดขายผ่านเอเจนซี่สำหรับร้านนี้", { reason: "AGENCY_NOT_ENABLED" });
    } else {
      const got = await port.load(ctx, { ...(agentAccountId ? { agentAccountId } : {}), ...(linkId ? { linkId } : {}), productId: product.id, departureId: dep.id, travelDate, at: now, currency });
      if (got) {
        const v = agencyPricingInputSchema.safeParse(got);
        if (!v.success) return fail("VALIDATION", "ข้อมูลสัญญาเอเจนซี่ไม่ครบ");
        agency = { ...v.data, policySnapshot: got.policySnapshot ?? null };
      } else if (actor === "AGENT") return fail("FORBIDDEN", "ยังไม่ได้เปิดขายผ่านเอเจนซี่สำหรับร้านนี้", { reason: "AGENCY_NOT_ENABLED" });
    }
  }

  const refs = { unitId, productId: product.id, departureId: dep.id, ...(agency ? { agentId: agency.agentAccountId } : {}), ...(agency?.agentTierId ? { agentTierId: agency.agentTierId } : {}) };
  const [paxTypes, extras, zone, prices, seasons, rules, costs, resolved] = await Promise.all([
    db.tripPaxType.findMany({ where: { tenantId, unitId, productId: product.id }, select: { id: true, code: true, countsCapacity: true, active: true } }),
    // รายการเสริมของสินค้า + ของหน่วย (productId null · มติ r2 ข้อ 7) — แยกหน่วยด้วย tenantDb + unitId
    db.tripExtra.findMany({
      where: { tenantId, unitId, active: true, OR: [{ productId: product.id }, { productId: null }] },
      select: { id: true, productId: true, kind: true, basis: true, mandatory: true, priceMinor: true, paxPrices: true, currency: true, commissionable: true, discountable: true, passThrough: true, taxKind: true, name: true },
    }),
    L.pickupZoneId ? db.tripPickupZone.findFirst({ where: { id: L.pickupZoneId, tenantId, unitId }, select: { id: true, name: true, surchargeSatang: true } }) : Promise.resolve(null),
    db.tripPrice.findMany({ where: { tenantId, unitId, productId: product.id } }),
    db.tripSeason.findMany({ where: { tenantId, unitId, status: "ACTIVE" }, select: { id: true, dateStart: true, dateEnd: true, priority: true, status: true } }),
    db.tripPriceRule.findMany({ where: { tenantId, unitId, active: true } }),
    db.tripCost.findMany({ where: { tenantId, unitId, departureId: dep.id }, select: { amountSatang: true } }),
    resolveSettings({ tenantId }, EXTRA_KEYS, refs, now),
  ]);
  if (L.pickupZoneId && !zone) return fail("NOT_FOUND", NOT_FOUND_TH);
  // TRIPS L1.4a1b ▸ nPax (ประเภทคน countsCapacity ของสินค้า · ทารกไม่กินเตียง) ต้อง = nBeds (ไม่มีพักเดี่ยว · มติ 2) ◂
  // TRIPS L1.4a2 ▸ รูปฟิลด์แชร์ของบรรทัด (§4.3 §4.5 · ไม่อ่านฐานเพิ่ม): เพศเฉพาะบรรทัดแยกเตียง (เตียงของบรรทัด) · ทารกในบรรทัดแยกเตียง ⇒ SHARE_INFANT (มติรอบ 6) ·
  //   extraBerthPaxTypeId = ประเภทนับที่ที่อยู่ใน pax ของบรรทัดเหมาเคบินที่มีเตียงเสริม · กติกาแชร์/เพศตัดสินใต้ 1c ตอนถือ ◂
  // r1 MINOR 1: บรรทัดที่ไม่มีเตียง (ทัวร์) ส่งฟิลด์แชร์ใด ๆ ⇒ VALIDATION fields (แบบ holdShapeError) · confirmShare บนบรรทัดที่ไม่ใช่ BERTH ⇒ VALIDATION fields
  if (!berths && (L.berthSex !== undefined || L.confirmShare !== undefined || L.extraBerthPaxTypeId !== undefined)) {
    return fail("VALIDATION", "บรรทัดนี้ไม่ได้เลือกเตียง — ไม่รับข้อมูลแชร์ห้อง/เพศ/เตียงเสริม", { fields: (["berthSex", "confirmShare", "extraBerthPaxTypeId"] as const).filter((k) => L[k] !== undefined) });
  }
  if (L.confirmShare && berths?.mode !== "BERTH") return fail("VALIDATION", "ยืนยันการแชร์ห้องใช้ได้เฉพาะรายการแยกเตียง", { fields: ["confirmShare"] });
  if (L.berthSex?.length && berths?.mode !== "BERTH") return fail("VALIDATION", BERTH_TH.SEX_NOT_NEEDED, { reason: "SEX_NOT_NEEDED" });
  if (L.berthSex?.length && berths && (new Set(L.berthSex.map((x) => x.unitId)).size !== L.berthSex.length || L.berthSex.some((x) => !berths?.tripUnitIds.includes(x.unitId)))) return fail("VALIDATION", "ข้อมูลเพศของเตียงไม่ตรงกับเตียงที่เลือก", { fields: ["berthSex"] });
  if (L.extraBerthPaxTypeId) {
    const pt = paxTypes.find((p) => p.id === L.extraBerthPaxTypeId);
    if (!berths || berths.mode !== "WHOLE" || !berths.extraUnitIds.length || !pt?.countsCapacity || !L.pax.some((x) => x.paxTypeId === pt.id && x.qty > 0)) return fail("VALIDATION", BERTH_TH.EXTRA_PAX_INVALID, { reason: "EXTRA_PAX_INVALID" });
  }
  if (berths?.mode === "BERTH") {
    const nonCounting = new Set(paxTypes.filter((p) => !p.countsCapacity).map((p) => p.id));
    if (L.pax.some((x) => nonCounting.has(x.paxTypeId) && x.qty > 0)) return fail("VALIDATION", BERTH_TH.SHARE_INFANT, { reason: "SHARE_INFANT" });
  }
  if (berths) {
    const counts = new Set(paxTypes.filter((p) => p.countsCapacity).map((p) => p.id));
    const nPax = L.pax.reduce((n, x) => n + (counts.has(x.paxTypeId) ? x.qty : 0), 0);
    if (nPax !== berths.nBeds) return fail("VALIDATION", BERTH_TH.BERTH_PAX_MISMATCH, { reason: "BERTH_PAX_MISMATCH", nBeds: berths.nBeds, nPax });
  }
  let tripsPolicy: PolicySnapshot;
  try {
    tripsPolicy = await snapshotPolicy({ tenantId }, "trips.booking", refs, now);
  } catch {
    return fail("VALIDATION", REASON_TH.SETTINGS_INVALID, { reason: "SETTINGS_INVALID" });
  }
  const policy: Record<string, unknown> = { ...tripsPolicy.values };
  for (const k of EXTRA_KEYS) if (resolved[k]) policy[k] = resolved[k].value;
  const tzRaw = isRec(unit.settings) ? unit.settings.timezone : undefined;
  const tz = typeof tzRaw === "string" && tzRaw.trim() ? tzRaw.trim() : TRIP_DEFAULT_TZ;
  if (!tripTzValid(tz)) return fail("VALIDATION", REASON_TH.SETTINGS_INVALID, { reason: "SETTINGS_INVALID", key: "timezone" });
  const ov = o.data;
  const input: TripPricingInput = {
    now: now.toISOString(),
    tz,
    unitId,
    channel: c.data.channel,
    actor,
    currency,
    product: { id: product.id, productType, currency: product.currency },
    departure: {
      id: dep.id,
      localDate: travelDate,
      startsAt: dep.startsAt.toISOString(),
      optionId: dep.optionId,
      capacity: dep.capacity,
      sold: dep.sold,
      held: dep.held,
      reserved: dep.reserved,
      minPax: dep.minPax,
      days: nights + 1,
      nights,
      costSatang: costs.reduce((s, x) => s + x.amountSatang, 0),
      deckPlanVersionId: dep.deckPlanVersionId,
    },
    paxTypes: paxTypes.map((p) => ({ id: p.id, code: p.code, countsCapacity: p.countsCapacity, active: p.active })),
    pax: L.pax,
    // รายการเสริมของหน่วยชนิดเดียวกับที่สินค้ามีเอง ⇒ ของสินค้าชนะ ไม่โหลดของหน่วย (ไม่คิดซ้ำ · มติ r3 ข้อ 2)
    extras: extras.filter((e) => e.productId !== null || !extras.some((x) => x.productId !== null && x.kind === e.kind)).map((e) => ({
      id: e.id,
      kind: e.kind,
      basis: e.basis as TripPricingInput["extras"][number]["basis"],
      mandatory: e.mandatory,
      priceMinor: e.priceMinor,
      paxPrices: isRec(e.paxPrices) ? (Object.fromEntries(Object.entries(e.paxPrices).filter(([, v]) => typeof v === "number")) as Record<string, number>) : null,
      currency: e.currency,
      commissionable: e.commissionable,
      discountable: e.discountable,
      passThrough: e.passThrough,
      taxKind: e.taxKind as TripPricingInput["extras"][number]["taxKind"],
      label: labelOf(e.name, locale),
      ...(e.productId === null ? { unitLevel: true } : {}),
    })),
    requestedExtras: L.extras ?? [],
    pickup: zone ? { zoneId: zone.id, label: zone.name, surchargeSatang: zone.surchargeSatang } : null,
    prices: prices.map((p) => ({
      id: p.id,
      optionId: p.optionId,
      paxTypeId: p.paxTypeId,
      cabinTypeId: p.cabinTypeId,
      seasonId: p.seasonId,
      departureId: p.departureId,
      currency: p.currency,
      amountMinor: p.amountMinor,
      weekdayMask: p.weekdayMask,
      bookFrom: p.bookFrom ? ymdOf(p.bookFrom) : null,
      bookTo: p.bookTo ? ymdOf(p.bookTo) : null,
      travelFrom: p.travelFrom ? ymdOf(p.travelFrom) : null,
      travelTo: p.travelTo ? ymdOf(p.travelTo) : null,
      priority: p.priority,
    })),
    seasons: seasons.map((s) => ({ id: s.id, dateStart: ymdOf(s.dateStart), dateEnd: ymdOf(s.dateEnd), priority: s.priority, status: s.status })),
    rules: rules.map((r) => ({
      id: r.id,
      productId: r.productId,
      kind: r.kind,
      params: r.params,
      dateFrom: r.dateFrom ? ymdOf(r.dateFrom) : null,
      dateTo: r.dateTo ? ymdOf(r.dateTo) : null,
      bookFrom: r.bookFrom ? ymdOf(r.bookFrom) : null,
      bookTo: r.bookTo ? ymdOf(r.bookTo) : null,
      priority: r.priority,
      active: r.active,
      usedCount: r.usedCount,
    })),
    promoCode: L.promoCode ?? null,
    promoProviders: [],
    ...(berths ? { cabinTypeId: berths.cabinTypeId } : {}), // TRIPS L1.4a1b ▸ ราคาเคบินจากเตียง (§3.3 · ไม่มีเตียง ⇒ ไม่มีคีย์) ◂
    agency,
    agentDiscountSatang: ov.agentDiscountSatang ?? 0,
    overrides: ov.overrides ?? [],
    overrideGrant: { canOverride: ov.canOverride === true, approvals: ov.overrideApprovals ?? [] },
    policy,
  };

  // แต้ม/คูปอง (X.2) — ประเมินบนยอดลดได้หลังขั้น 1–7 ของรอบแรก
  if (promoProviders.size && ov.partyId && currency === "THB") {
    const first = resolveTripPrice(input);
    if (first.ok) {
      const lines = first.value.items.filter((i) => i.discountable && !i.passThrough).map((i) => ({ itemRef: i.itemRef, amountSatang: i.amountSatang }));
      const discountableSatang = lines.reduce((s, x) => s + x.amountSatang, 0);
      for (const key of [...promoProviders.keys()].sort()) {
        const p = promoProviders.get(key);
        const got = p ? await p.evaluate(ctx, { partyId: ov.partyId, discountableSatang, lines }) : null;
        if (got && Number.isSafeInteger(got.discountSatang) && got.discountSatang > 0) input.promoProviders.push({ key, ref: got.ref, label: got.label, discountSatang: got.discountSatang });
      }
    }
  }
  return { ok: true, value: { input, tripsPolicy, ...(berths ? { berths } : {}) } };
}

/** ขั้นต่ำตามประกาศ ณ วันจอง = T20 ของแม่แบบ DIVE_SHOP (ใช้แสดง W01 · ไม่ใช่ตารางที่ใช้คืนเงิน) */
function minimumLadder(): CancelStepBp[] | null {
  const def = getDef("trips.cancel.ladder");
  const v = def ? defaultFor(def, "DIVE_SHOP") : null;
  if (!Array.isArray(v)) return null;
  const out: CancelStepBp[] = [];
  for (const s of v) if (isRec(s) && typeof s.fromDaysBefore === "number" && typeof s.refundPct === "number") out.push({ daysBefore: s.fromDaysBefore, refundBp: s.refundPct * 100 });
  return out.sort((a, b) => b.daysBefore - a.daysBefore);
}

/** กฎราคาที่ params เสีย: ข้ามแต่เตือนในผล (RULE_INVALID + ruleIds) — การคิดราคาไม่เขียนฐาน (ไม่บันทึก ops ที่นี่ · มติ r3 ข้อ 3) */

async function priceOf(ctx: SellCtx, line: LineRequest, opts?: QuoteLineOpts): Promise<SellResult<Loaded & { priced: PricedQuote }>> {
  const li = await loadAll(ctx, line, opts);
  if (!li.ok) return li;
  // TRIPS L1.4a1b ▸ รอบเตียง + บรรทัดไม่มีเตียง ⇒ BERTH_REQUIRED (แถวรอบที่โหลดแล้ว · ไม่มีคำสั่งเพิ่ม · ไม่อยู่ใน loadPricingInput — แผงราคารอบ) ◂
  if (li.value.input.departure.deckPlanVersionId && li.value.input.cabinTypeId === undefined) return fail("VALIDATION", BERTH_TH.BERTH_REQUIRED, { reason: "BERTH_REQUIRED" });
  const r = resolveTripPrice(li.value.input);
  if (!r.ok) return r;
  return { ok: true, value: { ...li.value, priced: { ...r.value, cancelMinimumLadder: minimumLadder() } } };
}

/** ราคาของบรรทัดคำขอเดียว (ไม่เขียนฐาน · นาฬิกา = `ctx.now ?? new Date()` สำหรับทั้งวันจองและการอ่านค่าตั้ง) */
export async function quoteTripLine(ctx: SellCtx, line: LineRequest, opts?: QuoteLineOpts): Promise<SellResult<PricedQuote>> {
  const r = await priceOf(ctx, line, opts);
  return r.ok ? { ok: true, value: r.value.priced } : r;
}

// ═══════════════ quote ของ Sellable (CC §C) ═══════════════
const REQ = z.object({
  lines: z.array(z.unknown()).min(1).max(20),
  attribution: z.object({ agentCode: z.string().optional(), staffCode: z.string().optional(), linkId: z.string().optional(), source: z.string().optional() }).optional(),
  agentDiscountSatang: NN.optional(),
});
const moneyOf = (satang: number, currency: string, minor?: number): Money => (currency === "THB" || minor === undefined ? { satang, currency } : { satang, minor, currency });
const thb = (satang: number): Money => ({ satang, currency: "THB" });
/** บรรทัดของ Quote + เงื่อนไขของบรรทัดนั้นเอง (ตารางยกเลิก · งวด · เวลานโยบาย) — มติ r2 ข้อ 11 */
export type TripQuoteLine = QuoteLine & { cancelLadder: CancelStepBp[]; paymentSchedule: DueSpec[]; policyAt: string; fingerprint: string };

/**
 * quote ของ Sellable (CC §C) — ไม่เขียนฐาน · นาฬิกา = `ctx.now ?? new Date()` (วันจองของร้าน · expiresAt = นาฬิกานี้ + T5)
 * แต่ละบรรทัดคืน `fingerprint` (sha256) — T0.6 ส่งค่านี้ให้ buildTripBookingSnapshot ตอนยืนยัน
 */
export async function quoteTrips(ctx: SellCtx, req: QuoteRequest, opts?: QuoteLineOpts): Promise<SellResult<Quote>> {
  const r = await quoteTripsDetailed(ctx, req, opts);
  return r.ok ? { ok: true, value: r.value.quote } : r;
}

// ═══════════════ TRIPS L1.4a1b ▸ หลายประเภทเคบินในรอบเดียว (§3.8 · A1B-M1) ◂ ═══════════════
/** ผลกระทบของการแยกเป็นหลายการจอง (SN-2 ของ qc-trips-l1.4a1b) — ยอดจากบรรทัดของใบเสนอที่คิดแล้ว · กฎกลุ่มที่หาย = ประมาณ (estimated) */
export type SplitImpacts = {
  bookings: number;
  repeatedFees: { extraId: string; name: string; basis: string; perBookingMinor: number; extraBookings: number; repeatedMinor: number }[];
  groupRulesLost: { ruleId: string; kind: string; estimatedLostMinor: number; estimated: true }[];
  promoSingleBooking: boolean;
};
/** บรรทัดของใบเสนอพร้อมผลตัวแก้เตียง (ให้บริการการจองใช้ชุดเตียง/ประเภทเคบินที่คิดราคาจริง · A1B-B1) */
export type DetailedLine = { berths: LineBerths | null; payableSatang: number };
export type DetailedQuote = { quote: Quote & { splitImpacts?: SplitImpacts }; lines: DetailedLine[]; splitImpacts: SplitImpacts | null };
type PricedLine = { line: LineRequest; input: TripPricingInput; priced: PricedQuote; berths: LineBerths | null };
const REPEAT_BASES: ReadonlySet<string> = new Set(["PER_BOOKING", "PER_DAY", "PER_BOAT_NIGHT"]);
const GROUP_KINDS: ReadonlySet<string> = new Set(["GROUP_TIER", "FREE_LEADER"]);
const seatSum = (p: PricedQuote) => p.items.filter((i) => i.kind === "SEAT").reduce((n, i) => n + i.amountSatang, 0);
const paxSum = (pax: readonly { qty: number }[]) => pax.reduce((n, x) => n + x.qty, 0);
const priceSeats = (input: TripPricingInput): number | null => {
  const r = resolveTripPrice(input);
  return r.ok ? seatSum(r.value) : null;
};
/**
 * รอบที่มีบรรทัดเตียง > 1 ประเภทเคบิน ⇒ ผลกระทบ (ไม่มี ⇒ null) — ไม่อ่านฐาน · ไม่มีสูตรเงินใหม่:
 * repeatedFees = บรรทัด EXTRA ของเสริมบังคับฐานต่อการจอง (ไม่ใช่ราคาต่อประเภทคน) ที่คิดแล้วในใบเสนอ · groupRulesLost = เรียก resolveTripPrice เดิมบนอินพุตสมมติ
 * (จำนวนคน = Σ ของรอบ) เทียบส่วนลดต่อคนของที่นั่ง × จำนวนคนของบรรทัด (ป้าย estimated · มติรอบ 4 "จุดที่ทำตามถ้อยคำไม่ได้")
 */
function splitImpactsOf(rows: readonly PricedLine[]): SplitImpacts | null {
  const byDep = new Map<string, PricedLine[]>();
  for (const x of rows) if (x.berths) byDep.set(x.input.departure.id, [...(byDep.get(x.input.departure.id) ?? []), x]);
  const flagged = [...byDep.entries()].filter(([, ls]) => new Set(ls.map((l) => l.berths?.cabinTypeId)).size > 1).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  if (!flagged.length) return null;
  const fees = new Map<string, SplitImpacts["repeatedFees"][number]>();
  const lost = new Map<string, SplitImpacts["groupRulesLost"][number]>();
  let bookings = 0;
  let promo = false;
  for (const [, ls] of flagged) {
    bookings += ls.length;
    if (ls.some((l) => typeof (l.line as { promoCode?: unknown }).promoCode === "string")) promo = true;
    for (const e of ls[0].input.extras) {
      if (!e.mandatory || !REPEAT_BASES.has(e.basis) || e.paxPrices) continue;
      const amounts = ls.map((l) => l.priced.items.find((i) => i.itemRef === `extra:${e.id}`)?.amountSatang).filter((a): a is number => typeof a === "number");
      if (amounts.length < 2) continue;
      const cur = fees.get(e.id);
      const rep = amounts.slice(1).reduce((n, a) => n + a, 0);
      if (cur) fees.set(e.id, { ...cur, extraBookings: cur.extraBookings + amounts.length - 1, repeatedMinor: cur.repeatedMinor + rep });
      else fees.set(e.id, { extraId: e.id, name: e.label, basis: e.basis, perBookingMinor: amounts[0], extraBookings: amounts.length - 1, repeatedMinor: rep });
    }
    // Σ คนของรอบ (ตามประเภทคน) — อินพุตสมมติของทุกบรรทัด
    const merged = new Map<string, number>();
    for (const l of ls) for (const x of l.input.pax) merged.set(x.paxTypeId, (merged.get(x.paxTypeId) ?? 0) + x.qty);
    const mergedPax = [...merged.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([paxTypeId, qty]) => ({ paxTypeId, qty }));
    const total = paxSum(mergedPax);
    const groupRules = ls[0].input.rules.filter((r) => GROUP_KINDS.has(r.kind) && r.active);
    for (const rule of groupRules) {
      const others = (inp: TripPricingInput) => inp.rules.filter((r) => !GROUP_KINDS.has(r.kind));
      // MJ-1 (รอบแก้): คิดต่อบรรทัด = max(0, ส่วนลดถ้ารวมทั้งรอบ (ปันตามจำนวนคนของบรรทัด) − ส่วนลดจริงของบรรทัด) — resolveTripPrice เดิมบนอินพุตสมมติ
      let est = 0;
      for (const l of ls) {
        const base = priceSeats({ ...l.input, pax: mergedPax, rules: others(l.input) });
        const hyp = priceSeats({ ...l.input, pax: mergedPax, rules: [...others(l.input), rule] });
        const without = priceSeats({ ...l.input, rules: others(l.input) });
        const withR = priceSeats({ ...l.input, rules: [...others(l.input), rule] });
        if (base === null || hyp === null || without === null || withR === null || total <= 0) continue;
        const hypLine = mulDivHalfUp(base - hyp, paxSum(l.input.pax), total); // ปัดครึ่งขึ้นแบบแกน (money-math · t0.5 S-6)
        est += Math.max(0, hypLine - (without - withR));
      }
      if (est <= 0) continue;
      const cur = lost.get(rule.id);
      lost.set(rule.id, { ruleId: rule.id, kind: rule.kind, estimatedLostMinor: (cur?.estimatedLostMinor ?? 0) + est, estimated: true });
    }
  }
  const cmpS = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  return {
    bookings,
    repeatedFees: [...fees.values()].sort((a, b) => cmpS(a.extraId, b.extraId)),
    groupRulesLost: [...lost.values()].sort((a, b) => cmpS(a.ruleId, b.ruleId)),
    promoSingleBooking: promo,
  };
}
/** ผลกระทบที่ต้องให้ผู้เรียกรับทราบ (acceptSplit) — มีสิ่งที่คิดซ้ำ/หาย/ใช้ได้ครั้งเดียวจริง */
export function splitNeedsAck(s: SplitImpacts | null | undefined): s is SplitImpacts {
  return !!s && (s.repeatedFees.length > 0 || s.groupRulesLost.length > 0 || s.promoSingleBooking);
}

/** quoteTrips + ผลตัวแก้เตียงต่อบรรทัด + ยอดต่อบรรทัด (ทางเดียวกันทุกคำสั่ง · บรรทัดทัวร์ไม่มีคำสั่งเพิ่ม) */
export async function quoteTripsDetailed(ctx: SellCtx, req: QuoteRequest, opts?: QuoteLineOpts): Promise<SellResult<DetailedQuote>> {
  const r = REQ.safeParse(req);
  if (!r.success) return fail("VALIDATION", "คำขอราคาต้องมีอย่างน้อย 1 บรรทัด", { reason: "INVALID_INPUT" });
  if (r.data.agentDiscountSatang && r.data.lines.length > 1) return fail("VALIDATION", REASON_TH.AGENT_DISCOUNT_SINGLE_LINE, { reason: "AGENT_DISCOUNT_SINGLE_LINE" });
  const now = ctx.now ?? new Date();
  const qLines: TripQuoteLine[] = [];
  const prints: string[] = [];
  const dues: DueSpec[] = [];
  const warnings: Quote["warnings"] = [];
  const t = { gross: 0, discount: 0, passThrough: 0, payable: 0 };
  const ag = { collect: 0, remit: 0, earns: 0, wht: 0, shop: 0, toAgent: 0, any: false };
  let hold = 0;
  let fx: Quote["fx"] = null;
  let currency = "THB";
  const pricedLines: PricedLine[] = [];
  for (let i = 0; i < r.data.lines.length; i++) {
    const lineOpts: QuoteLineOpts = {
      ...(opts ?? {}),
      ...(r.data.agentDiscountSatang ? { agentDiscountSatang: r.data.agentDiscountSatang } : {}),
      ...(r.data.attribution?.linkId ? { linkId: r.data.attribution.linkId } : {}),
    };
    const pr = await priceOf(ctx, r.data.lines[i] as LineRequest, lineOpts);
    if (!pr.ok) return pr;
    const { input: inp, priced: v } = pr.value;
    pricedLines.push({ line: r.data.lines[i] as LineRequest, input: inp, priced: v, berths: pr.value.berths ?? null });
    if (i === 0) {
      currency = v.currency;
      const hm = inp.policy[HOLD_KEY];
      hold = typeof hm === "number" && Number.isInteger(hm) && hm > 0 ? hm : 1;
      fx = v.fx ? { rateMicros: v.fx.rateMicros, at: inp.now } : null;
    } else if (v.currency !== currency) return fail("CURRENCY_NOT_ALLOWED", "ตะกร้าเดียวต้องใช้สกุลเงินเดียวกัน");
    const fp = priceFingerprint(inp, v);
    prints.push(fp);
    const rate = v.fx?.rateMicros;
    const lineDues: DueSpec[] = v.paymentSchedule.map((s) => ({ seq: s.seq, kind: s.kind, amount: moneyOf(s.amountSatang, v.currency, s.amountMinor), dueAt: s.dueAt }));
    qLines.push({
      ref: String(i),
      items: v.items.map((it) => ({
        kind: it.kind,
        label: it.label,
        qty: it.qty,
        unit: moneyOf(rate ? minorToSatang(it.unitMinor, rate) : it.unitMinor, v.currency, rate ? it.unitMinor : undefined),
        amount: moneyOf(it.amountSatang, v.currency, rate ? it.amountMinor : undefined),
        commissionable: it.commissionable,
        discountable: it.discountable,
        passThrough: it.passThrough,
        taxKind: it.taxKind,
        priceSource: it.priceSource,
      })),
      available: { publicLeft: Math.max(0, inp.departure.capacity - inp.departure.sold - inp.departure.held - inp.departure.reserved) },
      cancelLadder: v.cancelLadder,
      paymentSchedule: lineDues,
      policyAt: inp.now,
      fingerprint: sha(fp),
    });
    t.gross += v.totals.grossSatang;
    t.discount += v.totals.discountSatang + v.totals.agentDiscountSatang;
    t.passThrough += v.totals.passThroughSatang;
    t.payable += v.totals.payableSatang;
    if (v.commission) {
      ag.any = true;
      ag.collect += v.commission.collectFromCustomerSatang;
      ag.remit += v.commission.remitToShopSatang;
      ag.shop += v.commission.shopCollectsSatang;
      ag.toAgent += v.commission.payToAgentSatang;
      ag.earns += v.commission.agentEarnsSatang;
      ag.wht += v.commission.collectMode === "AGENT_COLLECTS" && v.commission.wht.grossUp ? (v.commission.wht.whtSatang ?? 0) : 0;
    }
    for (const d of lineDues) dues.push({ ...d, seq: dues.length + 1 });
    for (const w of v.warnings) if (!warnings.some((x) => x.code === w.code)) warnings.push({ code: w.code, messageTh: w.messageTh });
  }
  // ตารางยกเลิกระดับคำขอ: ทุกบรรทัดเหมือนกัน = ตารางนั้น · ต่างกัน = ดูที่บรรทัด (ไม่ใช้ของบรรทัดแรกแทนทุกบรรทัด)
  const ladders = new Set(qLines.map((l) => JSON.stringify(l.cancelLadder)));
  const ladder = ladders.size === 1 ? qLines[0].cancelLadder : [];
  if (ladders.size > 1) warnings.push({ code: "LADDER_PER_LINE", messageTh: "แต่ละรายการมีเงื่อนไขยกเลิกต่างกัน — ดูเงื่อนไขที่แต่ละรายการ" });
  const quoteId = createHash("sha256").update(prints.join("\n")).digest("hex");
  const agent = ag.any
    ? {
        collectFromCustomer: thb(ag.collect),
        remitToShop: thb(ag.remit),
        agentEarns: thb(ag.earns),
        whtGrossUp: thb(ag.wht),
        creditLeftSatang: null,
        shopCollects: thb(ag.shop),
        payToAgent: thb(ag.toAgent),
      }
    : null;
  const quote: Quote = {
    quoteId,
    lines: qLines,
    totals: { gross: thb(t.gross), discount: thb(t.discount), passThrough: thb(t.passThrough), payable: thb(t.payable) },
    ...(agent ? { agent } : {}),
    cancelLadder: ladder,
    paymentSchedule: dues,
    holdMinutes: hold,
    fx,
    warnings,
    expiresAt: new Date(now.getTime() + hold * 60_000).toISOString(),
  };
  // TRIPS L1.4a1b ▸ หลายประเภทเคบินในรอบเดียว ⇒ คำเตือน + splitImpacts (§3.8) ◂
  const split = splitImpactsOf(pricedLines);
  if (split) warnings.push({ code: "MULTI_CABIN_SEPARATE_BOOKINGS", messageTh: BERTH_TH.MULTI_CABIN_SEPARATE_BOOKINGS });
  return {
    ok: true,
    value: {
      quote: split ? { ...quote, splitImpacts: split } : quote,
      lines: pricedLines.map((x) => ({ berths: x.berths, payableSatang: x.priced.totals.payableSatang })),
      splitImpacts: split,
    },
  };
}

// ═══════════════ snapshot การจอง (T0.6 เป็นผู้เขียนลง TripBooking) ═══════════════
/** สิ่งที่ T0.6 ส่งมา: ลายนิ้วมือของบรรทัดจาก Sellable.quote (`TripQuoteLine.fingerprint`) + เวลานโยบายของ quote (ถ้ามี · จดลง snapshot) */
export type QuotedRef = { quotedFingerprint: string; policyAt?: string };
const QUOTED = z.strictObject({ quotedFingerprint: z.string().regex(/^[0-9a-f]{64}$/), policyAt: z.string().refine((x) => !Number.isNaN(Date.parse(x))).optional() });
const sha = (x: string) => createHash("sha256").update(x).digest("hex");

/**
 * ประกอบ «TripsBookingSnapshot v1» ตอนยืนยันการจอง — ทางเลือก (b) ของมติ r2 ข้อ 6 + มติ r3 ข้อ 1
 * - นาฬิกา: คิดราคาใหม่ ณ **เวลาจอง** = `ctx.now ?? new Date()` (ไม่ใช่เวลา quote) · อ่านค่าตั้งครั้งเดียวด้วย snapshotPolicy("trips.booking") ที่เวลาเดียวกัน
 *   ⇒ นโยบาย (policy.trips.values) · บรรทัด · ยอด · ตารางยกเลิก · งวด มาจากการอ่านครั้งเดียวกัน
 * - เทียบ sha256(ลายนิ้วมือใหม่) กับ `quoted.quotedFingerprint` (= `TripQuoteLine.fingerprint` ที่ Sellable.quote คืน) — ไม่ตรง ⇒ PRICE_CHANGED
 *   ลายนิ้วมือไม่ขึ้นกับนาฬิกา (งวดตอนจองทำเครื่องหมาย dueAtBooking) ⇒ ไม่มีอะไรเปลี่ยน = ผ่าน แม้ข้ามเที่ยงคืน · PRICE_CHANGED เฉพาะเมื่อสิ่งที่กระทบราคาเปลี่ยนจริง
 *   (ราคา/ฤดู/กฎ/ค่าตั้ง VAT·งวด·ตารางยกเลิก · หรือกติกาที่ผูกวันจอง เช่น EARLY_BIRD/ช่วงจอง/โค้ดหมดอายุ/งวดยุบเป็นงวดเดียว — ถูกต้องตามจริง)
 * - เข้ากันได้: ส่ง PricedQuote ทั้งก้อน (จาก quoteTripLine) แทนได้ — เทียบลายนิ้วมือของก้อนนั้น
 * - 🔴 เรียก **นอก** ธุรกรรมของผู้เรียกเสมอ (ก่อน T0.6 เปิด tx · L-5): ใช้การเชื่อมต่อของ pool เอง (tenantDb + snapshotPolicy) — ใน tx จะกินการเชื่อมต่อเพิ่มและไม่เห็นสิ่งที่ tx เขียน
 * - ไม่ตรวจเวลาหมดอายุของ quote (T0.6 ตรวจ `now ≤ quote.expiresAt` เองก่อนเรียก) · ไม่เขียนฐาน
 * - ยอดที่ T0.6 เก็บเงิน/ตัดโค้ด = จาก snapshot ที่คืนนี้ (`totals` · `promo` ในบรรทัด) ไม่ใช่จาก quote
 */
export async function buildTripBookingSnapshot(ctx: SellCtx, line: LineRequest, quoted: QuotedRef | PricedQuote, opts?: QuoteLineOpts): Promise<SellResult<TripsBookingSnapshot>> {
  const pr = await priceOf(ctx, line, opts);
  if (!pr.ok) return pr;
  const { input, tripsPolicy, priced: fresh } = pr.value;
  const current = sha(priceFingerprint(input, fresh));
  let quotedHash: string;
  let policyAt: string | null = null;
  if (isRec(quoted) && "quotedFingerprint" in quoted) {
    const q = QUOTED.safeParse(quoted);
    if (!q.success) return fail("VALIDATION", "ข้อมูลอ้างอิงใบเสนอราคาไม่ถูกต้อง", { reason: "INVALID_INPUT" });
    quotedHash = q.data.quotedFingerprint;
    policyAt = q.data.policyAt ?? null;
  } else if (isRec(quoted) && Array.isArray(quoted.items) && isRec(quoted.totals) && Array.isArray(quoted.paymentSchedule)) {
    try {
      quotedHash = sha(priceFingerprint(input, quoted));
    } catch {
      return fail("VALIDATION", "ผลราคาที่ส่งมาไม่ครบ", { reason: "INVALID_INPUT" });
    }
  } else return fail("VALIDATION", "ผลราคาที่ส่งมาไม่ครบ", { reason: "INVALID_INPUT" });
  if (quotedHash !== current) return fail("PRICE_CHANGED", "ราคาหรือเงื่อนไขเปลี่ยนตั้งแต่เสนอราคา — เสนอราคาใหม่ก่อนจอง", { quotedFingerprint: quotedHash, currentFingerprint: current });
  const flags = (opts?.flags ?? undefined) as SnapshotFlags | undefined;
  try {
    const snap = toTripsSnapshot({ input, priced: fresh, policy: { trips: tripsPolicy, agency: input.agency?.policySnapshot ?? null }, ...(flags ? { flags } : {}) });
    return { ok: true, value: { ...snap, quote: { fingerprint: current, policyAt } } };
  } catch (e) {
    if (e instanceof SnapshotKeyMissing) return fail("VALIDATION", REASON_TH.SETTINGS_INVALID, { reason: "SETTINGS_INVALID", key: e.key });
    throw e;
  }
}
