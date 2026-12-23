// ─────────────────────────────────────────────────────────────
// trips/booking.ts — การจองทัวร์: ถือผ่านตะกร้า · ยืนยันในธุรกรรมเดียว · อนุมัติ/ปฏิเสธ · ยกเลิกก่อนจ่าย · แก้คน/เลื่อนวัน · อ่าน · RUN TRIPS T0.6
// ใบสั่ง ledger/trips-briefs/T0.6.md §2 §5 §8 (§16 มติผู้คุมชนะ + มติรอบแก้ r1 R1–R14) · CC §C §D.4–§D.6 §F.2 §G §J.1 §K · wo-notes T0.4 r2 §(d) · T0.5 r2/r3
//
// 🔴 นอก tx เท่านั้น: quoteTrips · buildTripBookingSnapshot · capacityRowsOf · loadCapacityPolicies · resolveSettings (X1 X3) · approval
//    ในธุรกรรม = *InTx ของ T0.4/T0.5 + SQL ผ่าน tx เดียวกัน (ไม่ขอ connection ที่สอง · pool 10) · Party ผู้จอง = safeFindOrCreate(…, tx) (T0.4c)
// 🔴 ลำดับล็อก (ใบสั่ง §5.4 · r2 §d · R7 R13): ชั้น 0 (SellBasket FOR UPDATE / INSERT → advisory เพดานถือ/rekey/ผูกการแก้) → สินค้า FOR SHARE เรียง (id, ตัวเลือก) →
//    1a รอบ เรียง id → 2a hold (เรียงตามรอบ) → advisory คำอนุมัติ (เรียง id) → 2c เลขจอง (เรียง prefix, งวด) → 2b การจอง/รายการ/ผู้เดินทาง →
//    โค้ดส่วนลดทั้งตะกร้าเรียง ruleId → 2h outbox/audit → ตะกร้า CAS · ยกเลิก/ปฏิเสธ: คืนที่นั่ง (releaseHoldInTx) ก่อน releasePromoInTx เสมอ (r2 §d ข้อ 4)
// 🔴 ทุกการเปลี่ยนสถานะการจอง = CAS (status + version) + ตรวจจำนวนแถว · ไม่มีการลบแถว Trip* · ไม่ส่ง object ผู้เรียกเข้า Prisma data
// 🔴 ไม่มีค่าธุรกิจตายตัว: X1 X2 X3 X10 T5 มาจากค่าตั้ง (resolveSettings / policies ของ T0.4) · event/audit ไม่มีชื่อ/เบอร์/อีเมล/เลขจอง
// 🔴 ทุกฟังก์ชันบริการคืน SellResult — error ที่ไม่คาดคิดถูกบันทึก ops แล้วคืน BUSY (R10) · *InTx ปฏิเสธด้วย throw (ผู้เรียก rollback)
// ─────────────────────────────────────────────────────────────
import { createHash, createHmac, randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client"; // TRIPS W1.3 ▸ ค่า (Prisma.raw/empty) ของ FOR UPDATE เฉพาะในธุรกรรม ◂
import { tenantDb } from "@/lib/core/db";
import { logOps } from "@/lib/core/ops";
import { emitOutboxMany } from "@/lib/core/outbox";
import type { BookingRef, CancelResult, DueSpec, Hold, LedgerDraft, Quote, QuoteRequest, SellActor, SellCtx, SellResult } from "@/lib/core/sellable";
import { resolveSettings } from "@/lib/core/settings";
import { requestBindings } from "@/lib/modules/approval";
import { normalizePartyPhone, safeFindOrCreate } from "@/lib/modules/party";
import {
  approveRequestSchema,
  bookNowRequestSchema,
  bookingColumnsFromSnapshot,
  cancelRequestSchema,
  changeRequestSchema,
  confirmRequestSchema,
  contactKeyOf,
  dueNowOfSnapshot,
  expiredEventSchema,
  getRequestSchema,
  holdRequestSchema,
  listRequestSchema,
  seatsOfSnapshot,
  transitionRequestSchema,
  CHANGE_POLICY_REASON_MIN,
  type ApprovalInput,
  type BookingItemColumns,
  type LineInput,
  type OverrideInput,
  type QuoteRequestInput,
  type SnapshotShape,
} from "./booking-core";
import {
  CapacityAbort,
  acquireHoldCapInTx,
  assertDeparturesSellableInTx,
  berthSharePrecheck,
  convertHoldForBookingInTx,
  holdBerthsForBasketInTx,
  holdRequestHash,
  insertHoldInTx,
  invalidInput,
  linkBerthItemsTx,
  lockBerthDeparturesInTx,
  moveCoreTx,
  moveSoldInTx,
  parseCtx,
  rekeyHoldsToContactInTx,
  releaseHoldForBookingInTx,
  releaseHoldInTx,
  reserveInTx,
  returnSoldInTx,
  sellFail,
  supplierGateDetails,
  type CapacityPolicies,
  type Ctx,
  type Failure,
  type Gate,
  type HoldPre,
  type ShareSex,
  type Tx,
} from "./capacity";
import { LOCK_RETRIES, QTY_MAX, holdExpiresAt, idemKeyFor, supplierWindowFor } from "./capacity-core";
import { capacityRowsOf, gateOf, loadCapacityPolicies, runTx } from "./capacity-service";
import { bookingPeriodOf, nextBookingCodeInTx } from "./numbering";
import { buildTripBookingSnapshot, quoteTripLine, quoteTrips, quoteTripsDetailed, splitNeedsAck, type DetailedQuote, type TripQuoteLine, type TripQuoteOpts } from "./pricing";
import { berthChannelOpen, berthLineModeOf, hasBerthFields, resolveLineBerths, stripBerthSex } from "./liveaboard/berths"; // TRIPS L1.4a1b ◂ · L1.4a2 stripBerthSex (A2-M2)
import { PricingAbort } from "./pricing-core";
import { TripProductNotSellableError, assertProductSellableInTx, supplierSaleKindOk } from "./products";
import { redeemPromosInTx, releasePromoInTx } from "./promo";
import { closeSupplierRequestsInTx, hasSupplierRequest, insertSupplierRequestInTx, prepareSupplierSaleLine, supplierSaleAllows, type SupplierSaleLine, type SupplierSaleRefusal } from "./supplier-sale"; // TRIPS S1.2a2a ◂
import { findSelfReplay } from "./public-booking"; // TRIPS W1.3 ▸ ตัวอ่านผลเดิมของฟอร์มลูกค้า (K5) ◂
import { recomputeFromSnapshot, type TripsBookingSnapshot } from "./snapshot";
import { rebaseSnapshotTravel, type RebaseTarget } from "./snapshot"; // TRIPS T1.6a2 ◂
import { BOOKING_SOLD_STATUSES, canTransitionBooking, initialBookingStatus, isBookingStatus, type BookingStatus, type InitialHoldMode } from "./state";
// TRIPS T0.7 ▸ เงินฝั่ง trips: งวดในธุรกรรมยืนยัน · ยกเลิก/แก้การจองที่ขายแล้ว (ใบสั่ง T0.7 §9) ◂
import { currentDues, departureCancelKindOf, duesShapeUnchanged, ensureTripDuesInTx, openRefundOf, readMoneyBooking, replaceTripDuesInTx, retimeTripDuesInTx } from "./money";
import { requestTripRefundForCancel, tripRefundQuote } from "./refund";
import { basketAttributionOf, bindLinkCommissionInTx, holdAttributionOf, usableLinkOf, type BasketAttribution, type UsableLink } from "./agency-link"; // TRIPS A1.8a ◂

// ── T0.6 booking ──
/** อาร์กิวเมนต์ที่ 3 ของบริการ — ตั้งได้จาก booking-actions หลัง assertCan("trips.price.override") เท่านั้น */
export type BookingOpts = {
  canOverride?: boolean;
  /** TRIPS S1.2a2a ▸ ธงขายสินค้าผู้ให้บริการ (supplierSaleGrant ของ trips/supplier-sale.ts) — ต้องส่งทั้งตอนถือและตอนยืนยัน · ค่าอื่นทุกรูป = ปิด · ห้ามมาจากคำขอ ◂ */
  supplierSale?: unknown;
};
/** TRIPS S1.2a2a ▸ ธงมีผลไหม: ธงจริงตรงช่องทาง+ผู้กระทำ และไม่ใช่ลิงก์เอเจนซี่ (Q2 — ไม่เกิดคอมฯ โดยไม่รู้ทุน) / ถือหลายวันหน้าร้าน ◂ */
const supplierSaleOn = (c: Ctx, opts: BookingOpts | undefined, o: { linkId?: string | null; holdPurpose?: string } = {}): boolean =>
  supplierSaleAllows(opts?.supplierSale, c) && !o.linkId && o.holdPurpose !== "SHOP_CONFIRM";

/** ผลปฏิเสธในธุรกรรมของการจอง (rollback ทั้งก้อน) — สืบจาก CapacityAbort ⇒ runTx ของ T0.4 แปลงเป็น SellResult ให้ */
export class BookingAbort extends CapacityAbort {
  constructor(code: ConstructorParameters<typeof CapacityAbort>[0], details?: Record<string, unknown>) {
    super(code, details);
    this.name = "BookingAbort";
  }
}

const K_CONFIRM_MODE = "trips.sell.confirmMode";
const K_CODE_PREFIX = "trips.sell.codePrefix";
const CONFIRM_MODES: ReadonlySet<string> = new Set(["AUTO", "SHOP_CONFIRMS"]);
const PREFIX_RE = /^[A-Z]{1,4}$/;
const PROMO_REASONS: ReadonlySet<string> = new Set(["PROMO_EXHAUSTED", "PROMO_PER_CONTACT", "PROMO_INACTIVE", "PROMO_EXPIRED"]);
const UNPAID: ReadonlySet<string> = new Set(["HOLD", "PENDING"]);
/** TRIPS T0.7 ▸ สถานะที่ยกเลิกได้ด้วยคำขอคืนเงิน G.3 (ใบสั่ง T0.7 §8.1 · §9.1) ◂ */
const REFUNDABLE_SOLD: ReadonlySet<string> = new Set(["CONFIRMED", "PART_PAID", "PAID"]);
/** entityType ของคำขออนุมัติราคาแก้มือ (มติ R1) */
export const TRIP_PRICE_OVERRIDE_ENTITY = "trips.price_override";

const sha256hex = (s: string) => createHash("sha256").update(s).digest("hex");
const newId = (prefix: string) => `${prefix}${randomBytes(12).toString("hex")}`;
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const NF = (): Failure => sellFail("NOT_FOUND");
const ymdOf = (d: Date | string) => new Date(d).toISOString().slice(0, 10);
const dateOfYmd = (ymd: string) => new Date(`${ymd}T00:00:00.000Z`);
const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

// ═══════════════════════ token ลิงก์ลูกค้า (มติ §16 ข้อ 5 · R11) ═══════════════════════
const SECRET_MIN = 32;
/** F1: ช่วงเผื่อนาฬิกาคลาดของการค้นแถว audit กันซ้ำ (ไม่ใช่ค่าธุรกิจ) */
const IDEM_SKEW_MS = 24 * 60 * 60 * 1000;
const tokenSecret = (): string | null => {
  const s = process.env.SESSION_SECRET;
  return typeof s === "string" && s.length >= SECRET_MIN ? s : null;
};
/**
 * publicToken = base64url(HMAC-SHA256(กุญแจเซิร์ฟเวอร์ · ป้าย trips.booking.token.v1 · bookingId)) — 256 บิต · เก็บเฉพาะ sha256 ของ token
 * กุญแจ = SESSION_SECRET (≥ 32 ตัว) · ไม่มีกุญแจ ⇒ null ทุกสภาพแวดล้อม (ไม่มีสูตรสำรองที่ไม่มีกุญแจ · R11) — บริการคืน BUSY reason SERVER_KEY_MISSING
 * หนี้: เพิกถอน/ออกใหม่ต้องมีคอลัมน์รุ่น (W1.x · สัญญา J.3.2)
 */
export function bookingPublicToken(bookingId: string): string | null {
  const secret = tokenSecret();
  return secret ? createHmac("sha256", `trips.booking.token.v1:${secret}`).update(bookingId).digest("base64url") : null;
}
const keyMissing = (): Failure => sellFail("BUSY", { reason: "SERVER_KEY_MISSING" }, "ระบบยังไม่ได้ตั้งกุญแจเซิร์ฟเวอร์ — ทำรายการจองไม่ได้ชั่วคราว");

/**
 * id ของคำขออนุมัติราคาแก้มือ (entityId · มติ R1 + S3) — ผูก หน่วย · รอบ · itemRef · ราคาที่แก้ · ราคาระบบ · จำนวนของ itemRef นั้นในบรรทัด
 * คำอนุมัติหนึ่งใบ = บรรทัดเดียว · จอยื่นคำขอใช้ค่านี้ (REQUIRES_APPROVAL ของบริการการจองคืน details.entityId + qty ให้แล้ว)
 */
export function tripPriceOverrideEntityId(i: { unitId: string; departureId: string; itemRef: string; unitMinor: number; resolvedMinor: number; qty: number }): string {
  return `tpo2_${sha256hex(JSON.stringify(["trips.price_override.v2", i.unitId, i.departureId, i.itemRef, i.unitMinor, i.resolvedMinor, i.qty]))}`;
}

// ═══════════════════════ error ที่ไม่คาดคิด (R10 · S8) ═══════════════════════
let unexpectedCount = 0;
/** จำนวนผล BUSY reason UNEXPECTED ของกระบวนการนี้ (ให้ข้อสอบตรวจว่าเป็น 0 ตลอดการรัน · S8) */
export function tripsUnexpectedCount(): number {
  return unexpectedCount;
}
/** บันทึก ops: ชื่อ + ข้อความ + stack ของ error (ตัดความยาว) — ไม่มีอินพุตของผู้เรียก (ไม่มีข้อมูลบุคคล) */
/**
 * F3: ข้อความของ error จาก Prisma/driver อาจมีค่าอินพุต (เบอร์/อีเมล) ⇒ ไม่บันทึกข้อความ — เก็บชื่อ · รหัส Prisma · meta.target/constraint · เฉพาะบรรทัด stack frame
 * error อื่น: ชื่อ + ข้อความที่ลบสตริงในเครื่องหมายคำพูดออก ("…") + stack frame
 */
const isDbError = (e: Error, o: Record<string, unknown>) =>
  /^Prisma|DriverAdapterError|DatabaseError/.test(e.name) || (typeof o.code === "string" && /^P\d{4}$|^[0-9A-Z]{5}$/.test(o.code)) || "clientVersion" in o;
// TRIPS L1.4a2 ▸ A2-M4: ข้อผิด CHECK (23514) มีแถวดิบ "Failing row contains (…)" นอกเครื่องหมายคำพูด (อาจมีเพศของเตียง) ⇒ ตัดตั้งแต่วงเล็บถึงท้ายบรรทัด (ค่าในแถวอาจมี ")" เอง) ◂
const redactQuoted = (s: string) => s.replace(/(["'`])(?:\\.|(?!\1)[^\\])*\1/g, "$1…$1").replace(/Failing row contains \([^\n]*/g, "Failing row contains (…)");
async function logUnexpected(where: string, e: unknown, tenantId: string | null): Promise<void> {
  const err = e instanceof Error ? e : null;
  const o = err ? (err as unknown as Record<string, unknown>) : {};
  const name = err ? err.name || "Error" : typeof e;
  const frames = err?.stack ? err.stack.split("\n").filter((l) => /^\s+at\s/.test(l)).slice(0, 8).map((l) => l.trim().slice(0, 200)) : [];
  const meta = isRec(o.meta) ? o.meta : {};
  const detail = err && isDbError(err, o)
    ? { where, name, code: typeof o.code === "string" ? o.code : null, target: meta.target ?? null, constraint: typeof meta.constraint === "string" ? meta.constraint : null, frames }
    : { where, name, message: err ? redactQuoted(err.message).slice(0, 500) : redactQuoted(String(e)).slice(0, 200), frames };
  await logOps("ERROR", "trips.booking", `ข้อผิดพลาดที่ไม่คาดคิดใน ${where} (${name})`, { tenantId: tenantId ?? undefined, detail: JSON.stringify(detail) }).catch(() => undefined);
}
/** ห่อบริการ: CapacityAbort/PricingAbort ⇒ ผลมีชื่อ · อื่น ⇒ บันทึก ops (ไม่มีข้อมูลบุคคล) แล้ว BUSY — ไม่มี error ดิบหลุดถึงผู้เรียก */
async function safely<T>(where: string, ctx: unknown, fn: () => Promise<SellResult<T>>): Promise<SellResult<T>> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof CapacityAbort) return sellFail(e.code, e.details);
    if (e instanceof PricingAbort) return sellFail(e.code, e.details);
    unexpectedCount++;
    await logUnexpected(where, e, isRec(ctx) && typeof ctx.tenantId === "string" ? ctx.tenantId : null);
    return sellFail("BUSY", { reason: "UNEXPECTED" });
  }
}

// ═══════════════════════ ธุรกรรม ═══════════════════════
/** ชื่อ unique constraint ที่ชน (23505/P2002) ในสาย error · ไม่ใช่ unique ⇒ null */
function uniqueViolationOf(e: unknown): { name: string } | null {
  const seen = new Set<unknown>();
  const stack: unknown[] = [e];
  let depth = 0;
  let hit = false;
  const names: string[] = [];
  while (stack.length && depth++ < 64) {
    const cur = stack.pop();
    if (!cur || typeof cur !== "object" || seen.has(cur)) continue;
    seen.add(cur);
    const o = cur as Record<string, unknown>;
    if (o.code === "23505" || o.code === "P2002" || o.originalCode === "23505") hit = true;
    for (const v of Object.values(o)) {
      if (typeof v === "string") {
        if (/duplicate key value|Unique constraint failed/i.test(v)) hit = true;
        for (const m of v.matchAll(/"([A-Za-z]+_[A-Za-z_]+_key)"/g)) names.push(m[1]);
      } else if (Array.isArray(v)) names.push(v.filter((x) => typeof x === "string").join(","));
      else if (v && typeof v === "object") stack.push(v);
    }
  }
  return hit ? { name: names.join("|") } : null;
}
const IDEM_CONSTRAINTS = /SellBasket_tenantId_idempotencyKey_key|TripHold_tenantId_idempotencyKey_key|^tenantId,idempotencyKey$|\|tenantId,idempotencyKey/;
const TOKEN_CONSTRAINT = /SellBasket_publicTokenHash_key/;
/**
 * runTx ของ T0.4 (ลองใหม่เมื่อ 40P01 · CapacityAbort ⇒ SellResult) + PricingAbort ⇒ BookingAbort
 * unique ชน: คีย์กันซ้ำ ⇒ IDEMPOTENCY_CONFLICT · token ตะกร้า ⇒ VALIDATION BASKET_TOKEN_USED · อื่น ⇒ ลองใหม่ แล้ว BUSY + ops (R12)
 */
async function runBooking<T>(g: Gate, fn: (tx: Tx) => Promise<T>): Promise<SellResult<T>> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await runTx(g, async (tx) => {
        try {
          return await fn(tx);
        } catch (e) {
          if (e instanceof PricingAbort) throw new BookingAbort(e.code, e.details);
          throw e;
        }
      });
    } catch (e) {
      const u = uniqueViolationOf(e);
      if (!u) throw e;
      if (IDEM_CONSTRAINTS.test(u.name)) return sellFail("IDEMPOTENCY_CONFLICT");
      if (TOKEN_CONSTRAINT.test(u.name)) return sellFail("VALIDATION", { reason: "BASKET_TOKEN_USED" });
      if (attempt < LOCK_RETRIES) continue;
      await logOps("ERROR", "trips.booking", "unique constraint ชนซ้ำหลังลองใหม่ (ไม่ใช่คีย์กันซ้ำ)", { tenantId: g.tenantId, detail: JSON.stringify({ unitId: g.unitId, constraint: u.name.slice(0, 200) }) }).catch(() => undefined);
      return sellFail("BUSY", { reason: "UNIQUE_CONFLICT" });
    }
  }
}

// ═══════════════════════ ctx · ตัวช่วยนอก tx ═══════════════════════
/** SellCtx ที่ใช้ตลอดคำขอ (นาฬิกาเดียว = ctx.now) — เรียกราคา/snapshot/*InTx ด้วยตัวนี้ตัวเดียว */
function sellCtxOf(c: Ctx, raw: unknown): SellCtx {
  const locale = isRec(raw) && (raw.locale === "th" || raw.locale === "en") ? raw.locale : undefined;
  return { tenantId: c.tenantId, unitId: c.unitId, channel: c.channel, actor: c.actor, now: c.clock.now, ...(locale ? { locale } : {}) };
}
const isPublicActor = (a: SellActor) => a.kind === "PUBLIC";
const actorIdOf = (a: SellActor) => (a.kind === "STAFF" ? a.userId : a.kind === "PUBLIC" ? a.clientKey : a.kind === "SYSTEM" ? a.job : a.agentUserId);
/** คีย์กันซ้ำตาม namespace ของผู้เรียก (CC §C ข้อ 3) + หน่วย (R12: ผูก tenant+unit) */
const nsKey = (c: Ctx, key: string, tokenHash: string | null) => `${idemKeyFor(c.actor, key, tokenHash ?? undefined)}@${c.unitId}`;

/** บรรทัดต้องเป็น TRIP ของหน่วยนี้ (ตะกร้าข้ามหน่วย/ข้ามชนิด = K1.1) */
function linesGate(c: Ctx, lines: readonly LineInput[]): Failure | null {
  for (const l of lines) {
    if (l.productKind !== "TRIP") return sellFail("KIND_NOT_SUPPORTED");
    if (l.unitId !== c.unitId) return NF();
  }
  return null;
}
type OverrideReq = { priceOverrides?: OverrideInput[]; overrideApprovals?: ApprovalInput[] };
/** ราคาแก้มือต้องมี canOverride (จาก action) · คำอนุมัติทุกตัวต้องมี resolvedMinor (มติ §16 ข้อ 3) · คำอนุมัติโดยไม่มีราคาแก้มือ ⇒ VALIDATION */
function overrideGate(req: OverrideReq, opts: BookingOpts | undefined, actorKind: SellActor["kind"]): Failure | null {
  // S2: ราคาแก้มือเป็นงานของพนักงานเท่านั้น (ผู้กระทำอื่น ⇒ FORBIDDEN แม้ส่ง canOverride มา)
  if (req.priceOverrides?.length && (opts?.canOverride !== true || actorKind !== "STAFF")) return sellFail("FORBIDDEN");
  if (req.overrideApprovals?.length && !req.priceOverrides?.length) return sellFail("VALIDATION", { fields: ["overrideApprovals"] });
  if (req.overrideApprovals?.some((a) => a.resolvedMinor === undefined)) return sellFail("VALIDATION", { reason: "APPROVAL_RESOLVED_REQUIRED" });
  return null;
}
/** ตัวเลือกราคา (บริบทเดียวกับตอนเสนอราคา · เลือกฟิลด์เอง) */
function quoteOptsOf(req: OverrideReq, opts: BookingOpts | undefined): TripQuoteOpts {
  return {
    ...(req.priceOverrides?.length ? { overrides: req.priceOverrides.map((o) => ({ itemRef: o.itemRef, unitMinor: o.unitMinor, reason: o.reason })) } : {}),
    ...(opts?.canOverride === true ? { canOverride: true } : {}),
    ...(req.overrideApprovals?.length
      ? { overrideApprovals: req.overrideApprovals.map((a) => ({ approvalId: a.approvalId, itemRef: a.itemRef, unitMinor: a.unitMinor, ...(a.resolvedMinor !== undefined ? { resolvedMinor: a.resolvedMinor } : {}) })) }
      : {}),
  };
}
/** ตัวเลือกต่อบรรทัดแบบเดียวกับ quoteTrips (agentDiscount · linkId ของคำขอ) */
function lineOptsOf(q: QuoteRequestInput, base: TripQuoteOpts): TripQuoteOpts {
  return { ...base, ...(q.agentDiscountSatang ? { agentDiscountSatang: q.agentDiscountSatang } : {}), ...(q.attribution?.linkId ? { linkId: q.attribution.linkId } : {}) };
}
/** TRIPS A1.8a ▸ คำขอมี attribution ที่มีผล (ลิงก์/พนักงานขาย) — รับจากผู้กระทำ PUBLIC เท่านั้น (OQ155) ◂ */
function attributionOfReq(q: QuoteRequestInput): boolean {
  return Boolean(q.attribution?.linkId || q.attribution?.staffCode);
}
/** รายการที่คิดราคาแล้วของบรรทัด (ราคาตั้งต้น ไม่มีราคาแก้มือ) — จำนวนของ itemRef ไม่ขึ้นกับราคาที่แก้ */
async function baseItemsOf(sc: SellCtx, line: LineInput): Promise<{ itemRef: string; qty: number }[] | null> {
  const r = await quoteTripLine(sc, { ...line, productKind: "TRIP" }, {});
  return r.ok ? r.value.items.map((x) => ({ itemRef: x.itemRef, qty: x.qty })) : null;
}
/**
 * คำอนุมัติราคาแก้มือ (มติ R1 + S3 · นอก tx): ราคาแก้มือใช้กับทุกบรรทัดที่มี itemRef นั้น ⇒ itemRef ที่มีคำอนุมัติต้องอยู่ในบรรทัดเดียวของคำขอ
 * (มากกว่าหนึ่ง ⇒ VALIDATION APPROVAL_MULTI_LINE · ไม่มีเลย ⇒ VALIDATION) · ทุกตัวต้อง APPROVED · entityType trips.price_override · หน่วยเดียวกัน (ถ้าระบุ) ·
 * entityId = tripPriceOverrideEntityId(หน่วย, รอบของบรรทัด, itemRef, unitMinor, resolvedMinor, qty ของ itemRef ในบรรทัด) · ยอด (amountSatang) ถ้ามี = unitMinor × qty
 * การใช้ครั้งเดียว: ตรวจใน tx (consumeApprovalsInTx) · ไม่ผ่าน ⇒ FORBIDDEN APPROVAL_NOT_APPROVED
 */
async function approvalsGate(c: Ctx, sc: SellCtx, req: OverrideReq, lines: readonly LineInput[]): Promise<Failure | null> {
  const aps = req.overrideApprovals ?? [];
  if (!aps.length) return null;
  const itemsOf: ({ itemRef: string; qty: number }[] | null)[] = [];
  for (const l of lines) itemsOf.push(await baseItemsOf(sc, l));
  const b = await requestBindings({ tenantId: c.tenantId }, aps.map((a) => a.approvalId));
  for (const a of aps) {
    const hits = lines.map((l, i) => ({ l, it: itemsOf[i]?.find((x) => x.itemRef === a.itemRef) })).filter((x) => x.it);
    if (hits.length > 1) return sellFail("VALIDATION", { fields: ["overrideApprovals"], reason: "APPROVAL_MULTI_LINE" });
    const hit = hits[0];
    if (!hit?.it) return sellFail("VALIDATION", { fields: ["overrideApprovals"] });
    const qty = hit.it.qty;
    const x = b[a.approvalId];
    const want = tripPriceOverrideEntityId({ unitId: c.unitId, departureId: hit.l.slotId, itemRef: a.itemRef, unitMinor: a.unitMinor, resolvedMinor: a.resolvedMinor ?? -1, qty });
    if (
      !x ||
      x.status !== "APPROVED" ||
      x.entityType !== TRIP_PRICE_OVERRIDE_ENTITY ||
      x.entityId !== want ||
      (x.unitId !== null && x.unitId !== c.unitId) ||
      (x.amountSatang !== null && x.amountSatang !== a.unitMinor * qty)
    ) {
      return sellFail("FORBIDDEN", { reason: "APPROVAL_NOT_APPROVED" });
    }
  }
  return null;
}
/**
 * REQUIRES_APPROVAL ของ T0.5 + entityId/qty/departureId/unitMinor ที่จอต้องยื่น (S3) — หาบรรทัดที่ต้องอนุมัติ แล้วคิดจำนวนของ itemRef จากราคาตั้งต้น
 * (REQUIRES_APPROVAL ที่ได้จาก quoteTrips ของ T0.5 โดยตรงยังไม่มีช่องเหล่านี้ — จอต้องเรียกผ่านบริการการจอง หรือ tripPriceOverrideEntityId)
 */
async function withApprovalTarget(r: Failure, c: Ctx, sc: SellCtx, lines: readonly LineInput[], qopts: TripQuoteOpts): Promise<Failure> {
  if (r.code !== "REQUIRES_APPROVAL" || !r.details) return r;
  const d = r.details;
  if (typeof d.itemRef !== "string" || typeof d.resolvedMinor !== "number" || typeof d.requestedMinor !== "number") return r;
  for (const l of lines) {
    const one = await quoteTripLine(sc, { ...l, productKind: "TRIP" }, qopts);
    if (one.ok || one.code !== "REQUIRES_APPROVAL" || one.details?.itemRef !== d.itemRef) continue;
    const qty = (await baseItemsOf(sc, l))?.find((x) => x.itemRef === d.itemRef)?.qty;
    if (qty === undefined) return r;
    const entityId = tripPriceOverrideEntityId({ unitId: c.unitId, departureId: l.slotId, itemRef: d.itemRef, unitMinor: d.requestedMinor, resolvedMinor: d.resolvedMinor, qty });
    return { ...r, details: { ...d, entityId, qty, departureId: l.slotId, unitMinor: d.requestedMinor, amountSatang: d.requestedMinor * qty } };
  }
  return r;
}
const priceChanged = (quote: Quote, reason?: string): Failure => sellFail("PRICE_CHANGED", { ...(reason ? { reason } : {}), quote });
/** ตัดสิทธิ์โค้ดไม่ผ่าน ⇒ PRICE_CHANGED + ใบเสนอราคาใหม่ของคำขอเดิม "ไม่มีโค้ด" (ใบสั่ง §5.4) */
async function promoFailure(sc: SellCtx, q: QuoteRequestInput, qopts: TripQuoteOpts, reason: string): Promise<Failure> {
  const lines = q.lines.map((l) => {
    const { promoCode: _drop, ...rest } = l;
    return rest;
  });
  const fresh = await quoteTrips(sc, { ...q, lines } as QuoteRequest, qopts);
  return sellFail("PRICE_CHANGED", { reason, ...(fresh.ok ? { quote: fresh.value } : {}) });
}

/** ที่นั่งที่นับความจุต่อบรรทัดใหม่ (Σ qty ของประเภทคน countsCapacity · ทารกไม่นับ) — 0 หรือเกิน QTY_MAX ⇒ VALIDATION */
async function seatsOfLines(g: Gate, lines: readonly LineInput[]): Promise<number[] | Failure> {
  const ids = [...new Set(lines.flatMap((l) => l.pax.map((p) => p.paxTypeId)))];
  const rows = await tenantDb({ tenantId: g.tenantId, unitId: g.unitId }).tripPaxType.findMany({
    where: { tenantId: g.tenantId, unitId: g.unitId, id: { in: ids } },
    select: { id: true, productId: true, countsCapacity: true },
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  const out: number[] = [];
  for (const l of lines) {
    let n = 0;
    for (const p of l.pax) {
      const pt = byId.get(p.paxTypeId);
      if (!pt || pt.productId !== l.productId) return NF();
      if (pt.countsCapacity) n += p.qty;
    }
    if (n < 1 || n > QTY_MAX) return sellFail("VALIDATION", { fields: ["pax"] });
    out.push(n);
  }
  return out;
}
/** TRIPS S1.2a2a ▸ ผู้ขายของสินค้า ณ ตอนเตรียม (เทียบซ้ำใต้ล็อกเมื่อมีธงขาย) ◂ */
export type ProductSource = { readonly kind: string; readonly supplierId: string | null };
export type ProductRef = { productId: string; optionId: string | null; source?: ProductSource & { saleKindOk: boolean } }; // TRIPS A1.5a3 ▸ export ◂
/** ตัวเลือกของแต่ละบรรทัด = ตัวเลือกของรอบ (หรือของบรรทัดเมื่อรอบไม่ระบุ) — ใช้ตรวจตัวเลือกเปิดในธุรกรรม (R8) */
async function productRefsOf(g: Gate, lines: readonly { productId: string; slotId: string; optionId?: string }[]): Promise<ProductRef[] | Failure> {
  const ids = [...new Set(lines.map((l) => l.slotId))];
  const rows = await unitDb(g).$queryRaw<{ id: string; productId: string; optionId: string | null; sourceKind: string | null; supplierId: string | null; productType: string | null; currency: string | null }[]>`
    SELECT d."id", d."productId", d."optionId", p."sourceKind", p."supplierId", p."productType", p."currency"
    FROM "TripDeparture" d LEFT JOIN "TripProduct" p ON p."id" = d."productId" AND p."tenantId" = d."tenantId" AND p."unitId" = d."unitId"
    WHERE d."id" = ANY(${ids}::text[]) AND d."tenantId" = ${g.tenantId} AND d."unitId" = ${g.unitId}`;
  const byId = new Map(rows.map((r) => [r.id, r]));
  const out: ProductRef[] = [];
  for (const l of lines) {
    const d = byId.get(l.slotId);
    if (!d || d.productId !== l.productId) return NF();
    out.push({
      productId: l.productId,
      optionId: d.optionId ?? l.optionId ?? null,
      ...(d.sourceKind !== null ? { source: { kind: d.sourceKind, supplierId: d.supplierId, saleKindOk: supplierSaleKindOk({ productType: d.productType ?? "", currency: d.currency ?? "" }) } } : {}),
    });
  }
  return out;
}
/** แถวเฟส 1 + ค่าตั้งของรอบทุกบรรทัด (นอก tx) */
async function policiesOfLines(sc: SellCtx, lines: readonly LineInput[]): Promise<CapacityPolicies | Failure> {
  for (const l of lines) {
    const rows = await capacityRowsOf(sc, { ...l, productKind: "TRIP" });
    if (!rows.length) return NF();
  }
  const pol = await loadCapacityPolicies(sc, { departureIds: [...new Set(lines.map((l) => l.slotId))] });
  if (!pol.ok) return pol;
  for (const l of lines) if (!pol.value.departures[l.slotId]) return NF();
  return pol.value;
}
function holdExpiry(policies: CapacityPolicies, departureId: string, purpose: "PAYMENT" | "SHOP_CONFIRM", now: Date): Date {
  const d = policies.departures[departureId];
  const exp = d ? holdExpiresAt(purpose, d.durations, now) : null;
  if (!exp) throw new BookingAbort("VALIDATION", { reason: "SETTINGS_INVALID" });
  return exp;
}

// ═══════════════════════ ตะกร้า (SellBasket) ═══════════════════════
type BasketRow = { id: string; status: string; channel: string; publicTokenHash: string | null; idempotencyKey: string; requestHash: string | null; expiresAt: Date; unitIds: string[] };
export async function basketByKey(db: Tx, tenantId: string, key: string): Promise<BasketRow | null> {
  const rows = await db.$queryRaw<BasketRow[]>`
    SELECT "id", "status", "channel", "publicTokenHash", "idempotencyKey", "requestHash", "expiresAt", "unitIds" FROM "SellBasket" WHERE "tenantId" = ${tenantId} AND "idempotencyKey" = ${key}`;
  return rows[0] ?? null;
}
async function basketById(db: Tx, tenantId: string, id: string, lock: boolean): Promise<BasketRow | null> {
  const rows = lock
    ? await db.$queryRaw<BasketRow[]>`
        SELECT "id", "status", "channel", "publicTokenHash", "idempotencyKey", "requestHash", "expiresAt", "unitIds" FROM "SellBasket" WHERE "id" = ${id} AND "tenantId" = ${tenantId} FOR UPDATE`
    : await db.$queryRaw<BasketRow[]>`
        SELECT "id", "status", "channel", "publicTokenHash", "idempotencyKey", "requestHash", "expiresAt", "unitIds" FROM "SellBasket" WHERE "id" = ${id} AND "tenantId" = ${tenantId}`;
  return rows[0] ?? null;
}
async function basketTokenUsed(db: Tx, tokenHash: string): Promise<boolean> {
  const rows = await db.$queryRaw<{ id: string }[]>`SELECT "id" FROM "SellBasket" WHERE "publicTokenHash" = ${tokenHash}`;
  return rows.length > 0;
}
/** ชั้น 0: INSERT ตะกร้า OPEN · ชนคีย์/ token ⇒ false (ผู้เรียกตัดสิน) */
export async function insertBasket(tx: Tx, b: { id: string; tenantId: string; channel: string; expiresAt: Date; tokenHash: string | null; key: string; requestHash: string; unitId: string; attribution?: BasketAttribution | null }): Promise<boolean> {
  const attribution = b.attribution ? JSON.stringify(b.attribution) : null; // TRIPS A1.8a ▸ ตรึง attribution ตอนถือ (§3.3 · OE-11) ◂
  const rows = await tx.$queryRaw<{ id: string }[]>`
    INSERT INTO "SellBasket" ("id", "tenantId", "channel", "status", "expiresAt", "publicTokenHash", "idempotencyKey", "requestHash", "unitIds", "attribution", "createdAt", "updatedAt")
    VALUES (${b.id}, ${b.tenantId}, ${b.channel}, 'OPEN', ${b.expiresAt.toISOString()}::timestamp, ${b.tokenHash}::text, ${b.key}, ${b.requestHash}, ${[b.unitId]}::text[], ${attribution}::jsonb, now(), now())
    ON CONFLICT DO NOTHING
    RETURNING "id"`;
  return rows.length === 1;
}
const unitDb = (g: Gate) => tenantDb({ tenantId: g.tenantId, unitId: g.unitId }) as unknown as Tx;

/** Hold ของตะกร้า (holdIds เรียงตามบรรทัดจากส่วนท้ายคีย์ `_<i>`) */
async function holdValueOf(g: Gate, b: BasketRow): Promise<Hold> {
  const rows = await unitDb(g).$queryRaw<{ id: string; idempotencyKey: string; expiresAt: Date; status: string }[]>`
    SELECT "id", "idempotencyKey", "expiresAt", "status" FROM "TripHold" WHERE "basketId" = ${b.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`;
  const idx = (k: string) => Number(/_(\d+)@[^@]*$/.exec(k)?.[1] ?? "9999");
  const holdIds = rows.sort((a, z) => idx(a.idempotencyKey) - idx(z.idempotencyKey) || byStr(a.id, z.id)).map((r) => r.id);
  // TRIPS L1.4a1b ▸ SN-5 · A1B-M4: เวลาหมด = min ของ hold ในตะกร้า (ไม่ใช่ SellBasket.expiresAt ที่เป็นค่าแสดงผล · ต่ออายุแล้วเห็นค่าใหม่) ◂
  // TRIPS L1.4a2 ▸ m-1 (code review a1b): นับเฉพาะ hold ACTIVE (ที่ปล่อย/หมดแล้วไม่ใช่เวลาของตะกร้า) · ไม่มี ACTIVE ⇒ ค่าของตะกร้า ◂
  const live = rows.filter((r) => r.status === "ACTIVE");
  const exp = live.length ? Math.min(...live.map((r) => new Date(r.expiresAt).getTime())) : new Date(b.expiresAt).getTime();
  return { holdIds, basketId: b.id, expiresAt: new Date(exp).toISOString() };
}

// ═══════════════════════ ล็อกชั้นสินค้า/รอบ ═══════════════════════
/** สินค้า (+ ตัวเลือกของบรรทัด · R8) FOR SHARE เรียง (สินค้า, ตัวเลือก) — หลังชั้น 0 ก่อนแตะรอบ (r2 §d ข้อ 2)
 *  TRIPS S1.2a2a ▸ `supplierSale` (ผลตัดสินธง · ค่าเริ่มปิด): สินค้าผู้ให้บริการผ่านได้ และผู้ขายใต้ล็อกต้องเป็นรายเดียวกับตอนเตรียม (ทั้ง ร้าน→ผู้ให้บริการ · ก→ข · กลับ)
 *  ⇒ ไม่งั้น STATE_CONFLICT PRODUCT_SOURCE_CHANGED (ไม่มีการจองไร้คำขอ/คำขอผิดราย) ◂ */
export async function lockProductsInTx(tx: Tx, sc: SellCtx, refs: readonly ProductRef[], supplierSale = false): Promise<void> {
  const pub = isPublicActor(sc.actor);
  const uniq = new Map<string, ProductRef>();
  for (const r of refs) uniq.set(`${r.productId}\u0001${r.optionId ?? ""}`, r);
  for (const r of [...uniq.values()].sort((a, b) => byStr(a.productId, b.productId) || byStr(a.optionId ?? "", b.optionId ?? ""))) {
    try {
      const p = await assertProductSellableInTx(tx, { tenantId: sc.tenantId, unitId: sc.unitId, productId: r.productId, optionId: r.optionId }, { forSale: true, supplierSale }); // S1.1a1 ทางขาย
      if (pub && p.status !== "ACTIVE") throw new BookingAbort("NOT_FOUND");
      if (supplierSale && (!r.source || r.source.kind !== p.sourceKind || r.source.supplierId !== p.supplierId)) throw new BookingAbort("STATE_CONFLICT", { reason: "PRODUCT_SOURCE_CHANGED" });
    } catch (e) {
      if (e instanceof TripProductNotSellableError) throw new BookingAbort(pub || e.code === "NOT_FOUND" ? "NOT_FOUND" : "SLOT_CLOSED", supplierGateDetails(sc, e.code)); // S1.1c m2: เหตุเฉพาะ STAFF
      throw e;
    }
  }
}
/** 1a ล็อกรอบทั้งหมดเรียง id (reserveInTx op CONVERT = SELECT … FOR UPDATE อย่างเดียว) */
async function lockDeparturesInTx(tx: Tx, sc: SellCtx, departureIds: readonly string[]): Promise<void> {
  const ids = [...new Set(departureIds)].sort();
  if (!ids.length) return;
  await reserveInTx(tx, sc, ids.map((id) => ({ layer: "1a", table: "TripDeparture", id, sortKey: id })), { op: "CONVERT", qtyPublic: 0, qtyAllot: 0 });
}
/**
 * เฟส 1 ถือ: reserveInTx(HOLD) ครั้งเดียวต่อรอบ (เรียง id) ด้วยจำนวนรวมของทุกบรรทัดของรอบนั้น (T0.4c: เพดาน PUBLIC นับตะกร้าหลายบรรทัดรวมกัน)
 * รวมเกิน QTY_MAX ⇒ แบ่งก้อน ≤ QTY_MAX (ขอบเขตของ intent) · insertHoldsInTx คงแถวละบรรทัด ⇒ held = Σ hold ACTIVE
 */
async function reserveHoldsInTx(tx: Tx, sc: SellCtx, lines: readonly { departureId: string; qty: number }[], policies: CapacityPolicies, capKey: string | null, supplierSale?: unknown): Promise<void> {
  const sum = new Map<string, number>();
  for (const l of lines) sum.set(l.departureId, (sum.get(l.departureId) ?? 0) + l.qty);
  for (const id of [...sum.keys()].sort(byStr)) {
    // T0.4d D4: ก้อนหลังนับก้อนก่อนของตะกร้านี้ (prior) เข้าเพดาน PUBLIC — ล้มก้อนใด ⇒ ทั้งธุรกรรม rollback (ไม่มีที่ถือของตะกร้าเหลือ)
    for (let left = sum.get(id) ?? 0, prior = 0; left > 0; left -= QTY_MAX) {
      const qty = Math.min(left, QTY_MAX);
      await reserveInTx(tx, sc, [{ layer: "1a", table: "TripDeparture", id, sortKey: id }], { op: "HOLD", qtyPublic: qty, qtyAllot: 0, ...(capKey ? { capKey } : {}), policies, prior, ...(supplierSale ? { supplierSale } : {}) });
      prior += qty;
    }
  }
}
/** 2a INSERT hold ต่อบรรทัด (ตามหลัง reserveInTx(HOLD) ของรอบ/จำนวนเดียวกันใน tx นี้เท่านั้น) */
async function insertHoldsInTx(
  tx: Tx,
  sc: SellCtx,
  lines: readonly { departureId: string; qty: number; key: string; pre?: HoldPre }[],
  basketId: string,
  policies: CapacityPolicies,
  capKey: string | null,
  purpose: "PAYMENT" | "SHOP_CONFIRM" = "PAYMENT",
): Promise<string[]> {
  const ids: string[] = [];
  for (const l of lines) {
    // TRIPS L1.4a1b ▸ บรรทัดเตียง: hold id สร้างก่อน + unitIds (requestHash รวมเตียงเรียงแล้ว · planHold) · ทัวร์ = ก้อนเดิมทุกคีย์ ◂
    const r = await insertHoldInTx(tx, sc, { departureId: l.departureId, qty: l.qty, idempotencyKey: l.key, purpose, basketId, ...(capKey ? { capKey } : {}), ...(l.pre ? { unitIds: [...l.pre.unitIds] } : {}) }, policies, l.pre);
    if (!r.ok) throw new BookingAbort(r.code, r.details);
    ids.push(r.value.holdId);
  }
  return ids;
}
/** TRIPS L1.4a1b ▸ เตียงของบรรทัดตะกร้า (จากตัวแก้เตียงของใบเสนอที่คิดราคาจริง · A1B-B1) + ข้อมูล audit (A1B-M2) ◂ */
export type BerthPick = {
  readonly unitIds: readonly string[]; readonly cabinTypeId: string; readonly pax: readonly (readonly [string, number])[]; readonly payableSatang: number;
  /** TRIPS L1.4a2 ▸ รูปบรรทัด + ข้อมูลแชร์ของคำขอ (ตัดสินใต้ 1c · เพศไม่ลง audit/แฮช) ◂ */
  readonly mode: "WHOLE" | "BERTH"; readonly berthSex?: readonly { unitId: string; sex: ShareSex }[]; readonly confirmShare?: true; readonly extraPaxTypeId?: string;
};
function berthPickOf(dl: DetailedQuote["lines"][number] | undefined, line: LineInput): BerthPick | undefined {
  if (!dl?.berths) return undefined;
  return {
    unitIds: [...dl.berths.tripUnitIds], cabinTypeId: dl.berths.cabinTypeId, pax: line.pax.map((p) => [p.paxTypeId, p.qty] as const), payableSatang: dl.payableSatang, mode: dl.berths.mode,
    ...(line.berthSex ? { berthSex: line.berthSex.map((x) => ({ unitId: x.unitId, sex: x.sex })) } : {}), ...(line.confirmShare ? { confirmShare: true as const } : {}), ...(line.extraBerthPaxTypeId ? { extraPaxTypeId: line.extraBerthPaxTypeId } : {}),
  };
}
/** TRIPS L1.4a2 ▸ ข้อมูลแชร์ของบรรทัดเตียงที่ส่งเข้า holdBerthsForBasketInTx (A2-M1) ◂ */
const shareOf = (b: BerthPick) => ({ mode: b.mode, ...(b.berthSex ? { berthSex: b.berthSex } : {}), ...(b.confirmShare ? { confirmShare: true } : {}), ...(b.extraPaxTypeId ? { extraPaxTypeId: b.extraPaxTypeId } : {}) });
/**
 * TRIPS L1.4a2 ▸ ด่านแชร์ของบรรทัดแยกเตียงก่อนเปิดธุรกรรม (อ่านไม่ล็อก · ไม่มีการเขียน · ตัดสินซ้ำใต้ 1c ตอนถือเสมอ) —
 * คำขอที่แชร์ไม่ได้ได้เหตุแชร์ก่อนเหตุใบเสนอ · ไม่มีบรรทัด BERTH ⇒ ไม่มีคำสั่งเพิ่ม · policies ไม่ส่ง ⇒ โหลดเฉพาะรอบของบรรทัด BERTH ◂
 */
async function berthShareGate(g: Gate, sc: SellCtx, picks: readonly (BerthPick | undefined)[], lines: readonly LineInput[], policies?: CapacityPolicies): Promise<Failure | null> {
  const idx = picks.flatMap((b, i) => (b?.mode === "BERTH" ? [{ b, i }] : []));
  if (!idx.length) return null;
  let pol = policies;
  if (!pol) {
    const r = await loadCapacityPolicies(sc, { departureIds: [...new Set(idx.map((x) => lines[x.i].slotId))] });
    if (!r.ok) return r;
    pol = r.value;
  }
  for (const { b, i } of idx) {
    const dp = pol.departures[lines[i].slotId];
    if (!dp) return NF();
    const f = await berthSharePrecheck(unitDb(g), g, lines[i].slotId, b.unitIds, dp, shareOf(b));
    if (f) return f;
  }
  return null;
}
/** เตียงเดียวกันในสองบรรทัดของตะกร้า ⇒ VALIDATION (ก่อน tx · ไม่มีการเขียน) */
function berthOverlap(picks: readonly (BerthPick | undefined)[], lines: readonly LineInput[]): Failure | null {
  const seen = new Set<string>();
  for (let i = 0; i < picks.length; i++) {
    for (const u of picks[i]?.unitIds ?? []) {
      const k = `${lines[i]?.slotId ?? ""}\u0001${u}`;
      if (seen.has(k)) return sellFail("VALIDATION", { reason: "BERTH_DUPLICATE_ID" });
      seen.add(k);
    }
  }
  return null;
}
/**
 * TRIPS L1.4a1b ▸ เฟส 1 ของตะกร้าที่มีบรรทัดเตียง (§3.5): 1a ทุกรอบเรียง id (ทัวร์ = reserveHoldsInTx เดิมต่อรอบ · เตียง = ล็อก+ด่าน ไม่แตะตัวนับ) →
 * ต่อบรรทัดเตียงเรียง (departureId, index): 1c ของเคบินที่แตะ + FREE→HELD + ตัวนับ (holdBerthsForBasketInTx · ประเภทเคบิน ≠ ที่คิดราคา ⇒ PRICE_CHANGED CABIN_CHANGED)
 * ไม่มีบรรทัดเตียง ⇒ reserveHoldsInTx เดิมทุกบิต (a1b-m1) · คืน pre ต่อ index ให้ insertHoldsInTx (2a หลังเฟส 1 ทั้งตะกร้า) ◂
 */
async function reserveBasketInTx(tx: Tx, sc: SellCtx, lines: readonly { departureId: string; qty: number; berth?: BerthPick }[], policies: CapacityPolicies, capKey: string | null, supplierSale?: unknown): Promise<Map<number, HoldPre>> {
  const pre = new Map<number, HoldPre>();
  if (!lines.some((l) => l.berth)) {
    await reserveHoldsInTx(tx, sc, lines, policies, capKey, supplierSale);
    return pre;
  }
  // TRIPS L1.5a1a ▸ mode ของรอบ = ผลตัวแก้เตียงของทุกบรรทัดเตียงบนรอบนั้น (ทั้งหมด WHOLE ⇒ WHOLE · มี BERTH ⇒ BERTH) ส่งเข้า lockBerthDeparturesInTx ◂
  const depMode = new Map<string, "WHOLE" | "BERTH">();
  for (const l of lines) if (l.berth) depMode.set(l.departureId, depMode.get(l.departureId) === "BERTH" || l.berth.mode === "BERTH" ? "BERTH" : "WHOLE");
  for (const id of [...new Set(lines.map((l) => l.departureId))].sort(byStr)) {
    const m = depMode.get(id);
    if (m) await lockBerthDeparturesInTx(tx, sc, [id], policies, m);
    else await reserveHoldsInTx(tx, sc, lines.filter((l) => l.departureId === id), policies, capKey, supplierSale);
  }
  const order = lines.map((l, i) => ({ l, i })).filter((x) => x.l.berth).sort((a, b) => byStr(a.l.departureId, b.l.departureId) || a.i - b.i);
  // TRIPS L1.5a1a ▸ B1: prior = เตียงของบรรทัดก่อนหน้าบนรอบเดียวกันในตะกร้านี้ (เพดาน PUBLIC นับใต้ 1a · ทางทัวร์ = reserveHoldsInTx เดิม) ◂
  const priorOf = new Map<string, number>();
  for (const { l, i } of order) {
    const b = l.berth as BerthPick;
    const holdId = newId("th_");
    const prior = priorOf.get(l.departureId) ?? 0;
    const r = await holdBerthsForBasketInTx(tx, sc, { departureId: l.departureId, unitIds: b.unitIds, holdId, expectCabinTypeId: b.cabinTypeId, policy: policies.departures[l.departureId], prior, ...shareOf(b) }); // L1.4a2 A2-M1
    if (!r.ok) throw new BookingAbort(r.code, r.details);
    priorOf.set(l.departureId, prior + b.unitIds.length);
    pre.set(i, { holdId, unitIds: [...b.unitIds], cabinTypeId: r.value.cabinTypeId, pax: b.pax, payableSatang: b.payableSatang });
  }
  return pre;
}
/**
 * advisory lock ของ trips ในรูปสองอาร์กิวเมนต์ (int4, int4) — ไม่มีโมดูลใดใช้รูปนี้ (ทั้ง repo ใช้รูป bigint หนึ่งอาร์กิวเมนต์) ⇒ ไม่ชนกับคีย์ของโมดูลอื่น (S9)
 * classid = hashtext('trips.booking.v1') · objid = hashtext('<ชนิด>:<id>')
 */
const lockTripsKey = (tx: Tx, kind: "approval" | "change", id: string) =>
  tx.$queryRaw`SELECT 1 AS "locked" FROM pg_advisory_xact_lock(hashtext('trips.booking.v1'), hashtext(${`${kind}:${id}`}))`;
/** T0.4d D2/G3: ล็อกผู้จอง (ก่อนหา/สร้าง Party) — คลาส trips.booker.v1 ของตัวเอง ไม่ปนกับ pay/change/refund/approval */
const lockBookerKey = (tx: Tx, key: string) => tx.$queryRaw`SELECT 1 AS "locked" FROM pg_advisory_xact_lock(hashtext('trips.booker.v1'), hashtext(${key}))`;
/** แถวบันทึกการใช้คำอนุมัติ (S4): action นี้ + targetId = approvalId — ค้นผ่าน index "AuditLog_action_idx" (action เป็นของการใช้คำอนุมัติอย่างเดียว) */
const APPROVAL_CONSUMED = "trips.approval.consumed";
/**
 * คำอนุมัติราคาแก้มือใช้ได้ครั้งเดียว (มติ R1 · S4): advisory ต่อ id (เรียง) แล้วหาแถว trips.approval.consumed ของ id นี้ — มี ⇒ FORBIDDEN APPROVAL_USED
 * แล้วเขียนแถวนั้นทันที (ทุกผู้กระทำ · ไม่ผ่าน auditBooking ที่ข้าม PUBLIC/AGENT · S2) — ล็อกอยู่ถึงจบ tx ⇒ สองการจองพร้อมกันได้ตัวเดียว
 */
async function consumeApprovalsInTx(tx: Tx, a: AuditActor, approvalIds: readonly string[], bookingIds: readonly string[]): Promise<void> {
  for (const id of [...new Set(approvalIds)].sort()) {
    await lockTripsKey(tx, "approval", id);
    const used = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "AuditLog" WHERE "action" = ${APPROVAL_CONSUMED} AND "tenantId" = ${a.tenantId} AND "targetId" = ${id} LIMIT 1`;
    if (used.length) throw new BookingAbort("FORBIDDEN", { reason: "APPROVAL_USED" });
    await tx.auditLog.create({
      data: {
        tenantId: a.tenantId,
        unitId: a.unitId,
        actorType: a.actor.kind === "STAFF" ? "USER" : "SYSTEM",
        actorId: a.actor.kind === "STAFF" ? a.actor.userId : null,
        action: APPROVAL_CONSUMED,
        targetType: "ApprovalRequest",
        targetId: id,
        after: { bookingIds: [...bookingIds].sort().join(",") },
      },
    });
  }
}

// ═══════════════════════ ถือผ่านตะกร้า (ใบสั่ง §5.3) ═══════════════════════
/**
 * tripSellable.hold — นอก tx: ตรวจรูป → กันซ้ำ → ราคาเดิม (quoteId · เวลาหมดของใบเสนอราคา) → แถวเฟส 1 + ค่าตั้ง
 * tx: ชั้น 0 INSERT SellBasket → (PUBLIC) acquireHoldCapInTx ของตะกร้า → สินค้า+ตัวเลือกเรียง → reserveInTx(HOLD) ตามรอบ → insertHoldInTx ต่อบรรทัด
 * หมายเหตุ (R12): คีย์ของการถือถูกแทนด้วยคีย์ยืนยันตอน CHECKED_OUT (ไม่มีคอลัมน์เก็บคู่) ⇒ ถือซ้ำหลังยืนยันแล้ว: PUBLIC = VALIDATION BASKET_TOKEN_USED · STAFF = IDEMPOTENCY_CONFLICT
 */
export async function holdTrips(ctx: unknown, input: unknown, opts?: BookingOpts): Promise<SellResult<Hold>> {
  return safely("holdTrips", ctx, () => holdTripsImpl(ctx, input, opts));
}
async function holdTripsImpl(ctx: unknown, input: unknown, opts?: BookingOpts): Promise<SellResult<Hold>> {
  const pc = parseCtx(ctx);
  if (!pc.ok) return pc;
  const c = pc.c;
  if (c.actor.kind === "SYSTEM") return sellFail("FORBIDDEN");
  const p = holdRequestSchema.safeParse(input);
  if (!p.success) return invalidInput(p.error);
  const req = p.data;
  if (req.holdPurpose && c.actor.kind !== "STAFF") return sellFail("VALIDATION", { reason: "HOLD_PURPOSE_STAFF_ONLY" }); // TRIPS L1.4a1b ▸ §3.6 ◂
  const pub = c.actor.kind === "PUBLIC";
  if (pub && !req.basketToken) return sellFail("VALIDATION", { fields: ["basketToken"] });
  if (!pub && attributionOfReq(req.quote)) return sellFail("VALIDATION", { reason: "ATTRIBUTION_PUBLIC_ONLY" }); // TRIPS A1.8a ▸ OQ155 ◂
  const lg = linesGate(c, req.quote.lines) ?? overrideGate(req, opts, c.actor.kind);
  if (lg) return lg;
  if (!tokenSecret()) return keyMissing();
  const g = await gateOf(c);
  if (!g) return NF();
  const tokenHash = pub && req.basketToken ? sha256hex(req.basketToken) : null;
  const key = nsKey(c, req.idempotencyKey, tokenHash);
  const requestHash = holdRequestHash({
    op: "trips.hold.v1",
    quote: stripBerthSex(req.quote), // TRIPS L1.4a2 ▸ A2-M2 ◂
    quoteId: req.quoteId,
    priceOverrides: req.priceOverrides ?? null,
    overrideApprovals: req.overrideApprovals ?? null,
    ...(req.holdPurpose ? { holdPurpose: req.holdPurpose } : {}), // TRIPS L1.4a1b ▸ มีเฉพาะเมื่อส่ง (แฮชทัวร์เดิมทุกไบต์) ◂
    ...(req.acceptSplit ? { acceptSplit: true } : {}),
  });
  const db = unitDb(g);
  const prior = await basketByKey(db, g.tenantId, key);
  if (prior) return prior.requestHash === requestHash ? { ok: true, value: await holdValueOf(g, prior) } : sellFail("IDEMPOTENCY_CONFLICT");
  if (tokenHash && (await basketTokenUsed(db, tokenHash))) return sellFail("VALIDATION", { reason: "BASKET_TOKEN_USED" });

  const sc = sellCtxOf(c, ctx);
  const qopts = quoteOptsOf(req, opts);
  const det = await quoteTripsDetailed(sc, req.quote as QuoteRequest, qopts);
  if (!det.ok) return withApprovalTarget(det, c, sc, req.quote.lines, qopts);
  const fresh = { ok: true as const, value: det.value.quote };
  // TRIPS L1.4a1b ▸ §3.8: หลายประเภทเคบินในรอบเดียวที่มีผลกระทบ ⇒ ต้อง acceptSplit (ก่อนเปิด tx · ไม่มีการเขียน) ◂
  if (splitNeedsAck(det.value.splitImpacts) && !req.acceptSplit) return sellFail("VALIDATION", { reason: "MULTI_CABIN_SPLIT_REQUIRED", impacts: det.value.splitImpacts });
  const picks = req.quote.lines.map((l, i) => berthPickOf(det.value.lines[i], l));
  const sg = await berthShareGate(g, sc, picks, req.quote.lines); // TRIPS L1.4a2 ▸ เหตุแชร์ก่อนเหตุใบเสนอ ◂
  if (sg) return sg;
  if (c.clock.now.getTime() > Date.parse(req.quoteExpiresAt)) return priceChanged(fresh.value, "QUOTE_EXPIRED");
  if (fresh.value.quoteId !== req.quoteId) return priceChanged(fresh.value);
  const ov = berthOverlap(picks, req.quote.lines);
  if (ov) return ov;
  const ag = await approvalsGate(c, sc, req, req.quote.lines);
  if (ag) return ag;
  // TRIPS A1.8a ▸ attribution ของตะกร้า (PUBLIC): ลิงก์เฉพาะเมื่อใบเสนอราคามีชั้นเอเจนซี่จริง (ลิงก์ใช้ได้ + โหมดคอมฯ · OE-13) · ?s = สมาชิกของร้าน ◂
  const attribution = pub ? await holdAttributionOf({ tenantId: g.tenantId, linkId: fresh.value.agent ? (req.quote.attribution?.linkId ?? null) : null, staffUserId: req.quote.attribution?.staffCode ?? null, now: c.clock.now }) : null;
  const seats = await seatsOfLines(g, req.quote.lines);
  if (!Array.isArray(seats)) return seats;
  const refs = await productRefsOf(g, req.quote.lines);
  if (!Array.isArray(refs)) return refs;
  const policies = await policiesOfLines(sc, req.quote.lines);
  if ("ok" in policies) return policies;
  const purpose = req.holdPurpose ?? "PAYMENT"; // TRIPS L1.4a1b ▸ SHOP_CONFIRM = ถือหลายวันหน้าร้าน (T X2) ◂
  const lines = req.quote.lines.map((l, i) => ({ departureId: l.slotId, qty: seats[i], key: `${req.idempotencyKey}_${i}`, ...(picks[i] ? { berth: picks[i] } : {}) }));
  const exps = lines.map((l) => holdExpiry(policies, l.departureId, purpose, c.clock.now).getTime());
  const expiresAt = new Date(Math.max(...exps));
  const holdsExpireAt = new Date(Math.min(...exps)).toISOString(); // SN-5: เวลาของ hold (min) ไม่ใช่ของตะกร้า
  const capKey = tokenHash ? `basket:${tokenHash}` : null;
  const basketId = newId("sb_");
  const sale = supplierSaleOn(c, opts, { linkId: req.quote.attribution?.linkId, holdPurpose: purpose }); // TRIPS S1.2a2a ◂
  const r = await runBooking(g, async (tx): Promise<{ dup: BasketRow } | { value: Hold }> => {
    // ชั้น 0
    if (!(await insertBasket(tx, { id: basketId, tenantId: g.tenantId, channel: c.channel, expiresAt, tokenHash, key, requestHash, unitId: g.unitId, attribution }))) {
      const b = await basketByKey(tx, g.tenantId, key);
      if (b) return { dup: b };
      throw new BookingAbort("VALIDATION", { reason: "BASKET_TOKEN_USED" });
    }
    if (capKey) await acquireHoldCapInTx(tx, sc, { capKey, mode: "HOLDS", add: lines.length, limit: policies.holdCap });
    await lockProductsInTx(tx, sc, refs, sale);
    const pre = await reserveBasketInTx(tx, sc, lines, policies, capKey, sale ? opts?.supplierSale : undefined);
    const holdIds = await insertHoldsInTx(tx, sc, lines.map((l, i) => ({ departureId: l.departureId, qty: l.qty, key: l.key, ...(pre.has(i) ? { pre: pre.get(i) } : {}) })), basketId, policies, capKey, purpose);
    return { value: { holdIds, basketId, expiresAt: holdsExpireAt } };
  });
  if (!r.ok) return r;
  if ("dup" in r.value) return r.value.dup.requestHash === requestHash ? { ok: true, value: await holdValueOf(g, r.value.dup) } : sellFail("IDEMPOTENCY_CONFLICT");
  return { ok: true, value: r.value.value };
}

// ═══════════════════════ เตรียมยืนยัน (นอก tx · ใบสั่ง §5.4 ข้อ 1) ═══════════════════════
export type PreparedLine = {
  readonly index: number;
  readonly bookingId: string;
  readonly productId: string;
  readonly optionId: string | null;
  readonly departureId: string;
  readonly seats: number;
  readonly snapshot: TripsBookingSnapshot;
  readonly status: BookingStatus;
  readonly holdMode: InitialHoldMode | "AGENCY"; // TRIPS A1.5a3 ▸ AGENCY = ผูก hold อย่างเดียว (agency-booking แปลงเอง) ◂
  readonly prefix: string;
  readonly passengers: readonly { name: string; paxTypeId: string }[];
  readonly promo: { ruleId: string; discountSatang: number } | null;
  readonly holdId: string | null;
  readonly pickupZoneId: string | null; // TRIPS T1.4b ▸ โซนที่เลือก (เก็บบนการจองเท่านั้น · ไม่ใช่ข้อมูลราคา) ◂
  /** TRIPS L1.4a1b ▸ บรรทัดเตียง: ชุดเตียง + ประเภทเคบินที่ใบเสนอคิดราคาจริง (A1B-B1 · ตรวจซ้ำใต้ล็อกตอนผูก hold) ◂ */
  readonly berth?: BerthPick;
  /** TRIPS S1.2a2a ▸ ผู้ขายที่อ่านตอนเตรียม (มีเฉพาะเมื่อธงขายมีผล · เทียบซ้ำใต้ล็อก) + ข้อมูลคำขอของบรรทัดผู้ให้บริการ (ทุนอยู่ใน snapshot) ◂ */
  readonly source?: ProductRef["source"];
  readonly supplier?: SupplierSaleLine;
};
/** ผลของการเตรียมยืนยัน — ออกโดยโมดูลนี้เท่านั้น (WeakSet · แช่แข็ง · R4) · finalizeTripsInTx ไม่รับก้อนที่สร้างเอง */
export type PreparedConfirm = {
  readonly kind: "trips.confirm.v1";
  readonly tenantId: string;
  readonly unitId: string;
  readonly channel: string;
  readonly actorKind: SellActor["kind"];
  readonly actorId: string;
  readonly basketId: string;
  readonly basketKey: string;
  readonly requestHash: string;
  readonly tokenHash: string | null;
  readonly contactKey: string | null;
  /** ผู้จอง (T0.4c): Party ที่พนักงานเลือก (ตรวจนอก tx แล้ว) หรือข้อมูลให้หา/สร้าง Party ในธุรกรรมยืนยัน (rollback ⇒ ไม่มี Party ค้าง) */
  readonly booker: BookerRef;
  readonly payMethod: "PAY_NOW" | "PAY_LATER" | "WALLET" | "CREDIT";
  readonly approvalIds: readonly string[];
  readonly onExpired: "FAIL" | "REHOLD";
  readonly lines: readonly PreparedLine[];
  readonly policies: CapacityPolicies;
  /** TRIPS A1.5a3 ▸ การจองของเอเจนซี่ (agency-booking.ts) — บรรทัดแยกตามแหล่งที่นั่งแล้ว ต่อ index ◂ */
  readonly agency?: AgencyPrepared;
  /** TRIPS A1.8a ▸ ลิงก์ขายของตะกร้า (ตรวจ "ใช้ได้" ตอนเตรียม · ตรวจซ้ำใต้ล็อกตอนยืนยัน) + พนักงานขายจาก ?s (PUBLIC เท่านั้น) ◂ */
  readonly link?: UsableLink | null;
  readonly staffUserId?: string | null;
  /** TRIPS S1.2a2a ▸ ธงขายสินค้าผู้ให้บริการที่ตัดสินแล้วตอนเตรียม (ตัวธงไม่อยู่ในก้อน — structuredClone ทำให้ไม่ใช่ธง) · finalizeTripsInTx อ่านจากที่นี่เท่านั้น ◂ */
  readonly supplierSale?: true;
};
export type AgencyPrepared = {
  readonly agentAccountId: string;
  readonly agentUserId: string;
  readonly agentRef: string | null;
  readonly contactRoute: "DIRECT" | "VIA_AGENT";
  readonly marketingEligible: boolean;
  readonly items: Readonly<Record<number, readonly (BookingItemColumns & { allotmentId: string | null })[]>>;
};
/** TRIPS A1.5a3 ▸ ตัวตัดสินสถานะ/วิธีจ่ายของการจองเอเจนซี่ (แทน initialBookingStatus · ไม่แตะ state.ts) ◂ */
export type AgencyDecide = (s: TripsBookingSnapshot, o: { confirmMode: string }) => { ok: true; status: "CONFIRMED" | "HOLD"; payMethod: "CREDIT" | "WALLET" | "PAY_NOW" } | Failure;
const SEALED = new WeakSet<object>();
function deepFreeze<T>(v: T): T {
  if (v && typeof v === "object" && !Object.isFrozen(v)) {
    Object.freeze(v);
    for (const x of Object.values(v as Record<string, unknown>)) deepFreeze(x);
  }
  return v;
}
export function seal(P: PreparedConfirm): PreparedConfirm {
  const frozen = deepFreeze(structuredClone(P));
  SEALED.add(frozen);
  return frozen;
}

type CoreReq = OverrideReq & {
  acceptSplit?: true; // TRIPS L1.4a1b ▸ §3.8 ◂
  quote: QuoteRequestInput;
  quoteId: string;
  booker: { name: string; phone?: string; email?: string; lineUserId?: string; partyId?: string };
  passengers?: { name: string; paxTypeId: string }[];
  pay: { method: "PAY_NOW" | "PAY_LATER" | "WALLET" | "CREDIT" };
};
export type BookerRef = { readonly partyId: string } | { readonly name: string; readonly phone: string | null; readonly email: string | null };
type CoreOut = { ok: true; lines: Omit<PreparedLine, "holdId">[]; contactKey: string | null; booker: BookerRef; payMethod: "PAY_NOW" | "PAY_LATER" | "WALLET" | "CREDIT" };

/** TRIPS S1.2a2a ▸ เหตุของ prepareSupplierSaleLine → รูปปฏิเสธตามผู้กระทำ (เรื่องของร้าน/ทุนบอกเฉพาะพนักงาน) ◂ */
function supplierRefusal(reason: SupplierSaleRefusal, staff: boolean): Failure {
  if (reason === "PRODUCT_SOURCE_CHANGED") return sellFail("STATE_CONFLICT", { reason });
  if (reason === "SUPPLIER_ARCHIVED") return staff ? sellFail("SLOT_CLOSED", { reason }) : NF();
  if (reason === "SUPPLIER_TOO_LATE") return sellFail("CUTOFF_PASSED", { reason });
  return staff ? sellFail("VALIDATION", { reason }) : sellFail("VALIDATION");
}
/** TRIPS S1.2a2a ▸ เวลาของคำขอ ณ ctx.now (ค่าตั้งของรอบ · เวลาออกจาก snapshot) — null = รับคำขอไม่ได้ ◂ */
const supplierWindowOfLine = (c: Ctx, policies: CapacityPolicies, departureId: string, s: TripsBookingSnapshot) =>
  supplierWindowFor(policies.departures[departureId]?.durations ?? {}, { public: isPublicActor(c.actor), now: c.clock.now, startsAt: new Date(s.travel.startsAt) });

/** ส่วนร่วมของ confirm/bookNow นอก tx: ราคา (quoteId) → คำอนุมัติ → snapshot ต่อบรรทัด → ค่าตั้ง X1/X3 → สถานะแรก → ผู้เดินทาง → ผู้จอง (Party) */
export async function prepareCore(
  c: Ctx,
  sc: SellCtx,
  g: Gate,
  req: CoreReq,
  opts: BookingOpts | undefined,
  extra: { quoteExpiresAt?: string; policies: CapacityPolicies; refs: readonly ProductRef[]; agency?: { decide: AgencyDecide }; fresh?: DetailedQuote; /** S1.2a2a: ผลตัดสินธงขาย (supplierSaleOn) */ supplierSale?: boolean },
): Promise<CoreOut | Failure> {
  const lg = linesGate(c, req.quote.lines) ?? overrideGate(req, opts, c.actor.kind);
  if (lg) return lg;
  const contactKey = contactKeyOf(req.booker);
  const pub = c.actor.kind === "PUBLIC";
  if (!contactKey && (pub || req.quote.lines.some((l) => l.promoCode))) return sellFail("VALIDATION", { reason: "CONTACT_REQUIRED" });
  const qopts = quoteOptsOf(req, opts);
  // TRIPS L1.4a1b ▸ ใบเสนอพร้อมผลตัวแก้เตียง (bookTripsNow ที่มีบรรทัดเตียงคิดไว้แล้วก่อนอ่านแถวเฟส 1 ⇒ ส่งเข้ามา · ไม่คิดซ้ำ) ◂
  const det = extra.fresh ? { ok: true as const, value: extra.fresh } : await quoteTripsDetailed(sc, req.quote as QuoteRequest, qopts);
  if (!det.ok) return withApprovalTarget(det, c, sc, req.quote.lines, qopts);
  const fresh = { ok: true as const, value: det.value.quote };
  if (splitNeedsAck(det.value.splitImpacts) && !req.acceptSplit) return sellFail("VALIDATION", { reason: "MULTI_CABIN_SPLIT_REQUIRED", impacts: det.value.splitImpacts }); // §3.8
  if (extra.quoteExpiresAt !== undefined && c.clock.now.getTime() > Date.parse(extra.quoteExpiresAt)) return priceChanged(fresh.value, "QUOTE_EXPIRED");
  if (fresh.value.quoteId !== req.quoteId) return priceChanged(fresh.value);
  const picks = req.quote.lines.map((l, i) => berthPickOf(det.value.lines[i], l));
  const ov = berthOverlap(picks, req.quote.lines);
  if (ov) return ov;
  const ag = await approvalsGate(c, sc, req, req.quote.lines);
  if (ag) return ag;
  // snapshot ต่อบรรทัด (ยอดที่จด/ตัดโค้ด มาจากที่นี่เท่านั้น)
  const qLines = fresh.value.lines as TripQuoteLine[];
  const snaps: TripsBookingSnapshot[] = [];
  const supLines = new Map<number, SupplierSaleLine>(); // TRIPS S1.2a2a ◂
  for (let i = 0; i < req.quote.lines.length; i++) {
    const ql = qLines[i];
    if (!ql) return priceChanged(fresh.value);
    const s = await buildTripBookingSnapshot(sc, { ...req.quote.lines[i], productKind: "TRIP" }, { quotedFingerprint: ql.fingerprint, policyAt: ql.policyAt }, lineOptsOf(req.quote, qopts));
    if (!s.ok) return s.code === "PRICE_CHANGED" ? priceChanged(fresh.value) : s;
    // แต้ม/คูปองของผู้ให้บริการ (X.2) ยังไม่ต่อสาย — ห้ามให้ส่วนลดที่ไม่ได้ตัดจริง (review m13)
    if ((s.value.providers ?? []).length > 0) return sellFail("VALIDATION", { reason: "PROVIDERS_NOT_WIRED" });
    // TRIPS S1.2a2a ▸ บรรทัดผู้ให้บริการที่ธงขายมีผล: ทุน + ข้อมูลคำขอ (นอก tx) · ไม่ใช่เดย์ทริปบาท ⇒ รูปปฏิเสธเดิม · ของร้าน/ไม่มีธง ⇒ ไม่มีคำสั่งเพิ่ม (ด่านใต้ล็อกปิดให้) ◂
    const src = extra.supplierSale === true ? extra.refs[i]?.source : undefined;
    if (src?.kind === "SUPPLIER") {
      if (!src.saleKindOk) return sellFail(pub ? "NOT_FOUND" : "SLOT_CLOSED", supplierGateDetails(c, "SUPPLIER_NOT_WIRED"));
      const l = req.quote.lines[i];
      const p = await prepareSupplierSaleLine(unitDb(g), {
        tenantId: c.tenantId, unitId: c.unitId, productId: l.productId, departureId: l.slotId, optionId: extra.refs[i].optionId, supplierId: src.supplierId, pickupZoneId: l.pickupZoneId ?? null,
        inTime: supplierWindowOfLine(c, extra.policies, l.slotId, s.value) !== null, payHours: extra.policies.departures[l.slotId]?.durations.supplierPayHours ?? 0,
        seats: seatsOfSnapshot(s.value as unknown as SnapshotShape), snapshot: s.value,
      });
      if (!p.ok) return supplierRefusal(p.reason, c.actor.kind === "STAFF");
      supLines.set(i, p.line);
      snaps.push(p.snapshot);
      continue;
    }
    snaps.push(s.value);
  }
  // ค่าตั้ง X1 (ชั้นสินค้า) · X3 (ชั้นหน่วย)
  const settingsOf = new Map<string, { confirmMode: string; prefix: string }>();
  for (const productId of [...new Set(req.quote.lines.map((l) => l.productId))]) {
    const r = await resolveSettings({ tenantId: c.tenantId }, [K_CONFIRM_MODE, K_CODE_PREFIX], { unitId: c.unitId, productId }, c.clock.now);
    const confirmMode = r[K_CONFIRM_MODE]?.value;
    const prefix = r[K_CODE_PREFIX]?.value;
    if (typeof confirmMode !== "string" || !CONFIRM_MODES.has(confirmMode) || typeof prefix !== "string" || !PREFIX_RE.test(prefix)) return sellFail("VALIDATION", { reason: "SETTINGS_INVALID" });
    settingsOf.set(productId, { confirmMode, prefix });
  }
  // ผู้เดินทาง: จับคู่ตามประเภทคนกับที่นั่งของบรรทัด (ตามลำดับบรรทัด) · เกิน ⇒ TOO_MANY_PASSENGERS
  const seatLeft = snaps.map((s) => seatsByPaxType(s));
  const paxOf: { name: string; paxTypeId: string }[][] = snaps.map(() => []);
  for (const p of req.passengers ?? []) {
    const i = seatLeft.findIndex((m) => (m[p.paxTypeId] ?? 0) > 0);
    if (i < 0) return sellFail("VALIDATION", { reason: "TOO_MANY_PASSENGERS" });
    seatLeft[i][p.paxTypeId] -= 1;
    paxOf[i].push({ name: p.name, paxTypeId: p.paxTypeId });
  }
  const bookingPrefix = `tb${randomBytes(10).toString("hex")}`;
  const lines: Omit<PreparedLine, "holdId">[] = [];
  let agencyPay: "PAY_NOW" | "WALLET" | "CREDIT" | null = null; // TRIPS A1.5a3 ◂
  for (let i = 0; i < snaps.length; i++) {
    const s = snaps[i];
    if (!bookingColumnsFromSnapshot(s as unknown as SnapshotShape)) return sellFail("VALIDATION", { reason: "SNAPSHOT_INVALID" });
    const set = settingsOf.get(req.quote.lines[i].productId);
    if (!set) return sellFail("VALIDATION", { reason: "SETTINGS_INVALID" });
    // TRIPS A1.5a3 ▸ การจองเอเจนซี่: ตัวตัดสินของ agency-booking แทน initialBookingStatus (ทางเดิมไม่เปลี่ยน) ◂
    const ad = extra.agency ? extra.agency.decide(s, { confirmMode: set.confirmMode }) : null;
    if (ad && !ad.ok) return ad;
    if (ad) agencyPay = ad.payMethod;
    const st = ad ? { ok: true as const, status: ad.status as BookingStatus, hold: "AGENCY" as const } : initialBookingStatus({ actorKind: c.actor.kind, payMethod: req.pay.method, confirmMode: set.confirmMode, dueNowSatang: dueNowOfSnapshot(s as unknown as SnapshotShape), supplier: supLines.has(i) });
    if (!st.ok) return sellFail(st.code, { reason: st.reason });
    lines.push({
      index: i,
      bookingId: `${bookingPrefix}${String(i).padStart(2, "0")}`,
      productId: req.quote.lines[i].productId,
      optionId: extra.refs[i]?.optionId ?? null,
      departureId: req.quote.lines[i].slotId,
      seats: seatsOfSnapshot(s as unknown as SnapshotShape),
      snapshot: s,
      status: st.status,
      holdMode: st.hold,
      prefix: set.prefix,
      passengers: paxOf[i],
      promo: s.promo && s.promo.discountSatang > 0 ? { ruleId: s.promo.ruleId, discountSatang: s.promo.discountSatang } : null,
      pickupZoneId: req.quote.lines[i].pickupZoneId ?? null, // TRIPS T1.4b ◂
      ...(picks[i] ? { berth: picks[i] } : {}), // TRIPS L1.4a1b ◂
      ...(extra.supplierSale === true && extra.refs[i]?.source ? { source: extra.refs[i].source } : {}), // TRIPS S1.2a2a ◂
      ...(supLines.has(i) ? { supplier: supLines.get(i) } : {}),
    });
  }
  for (const l of lines) if (!extra.policies.departures[l.departureId]) return NF();
  // ผู้จอง = Party ของร้าน — STAFF ส่ง partyId ของร้านตัวเองได้ (ตรวจนอก tx · อ่านอย่างเดียว) · อื่น ๆ หา/สร้างใน tx ยืนยัน (T0.4c · finalizeCoreInTx)
  let booker: BookerRef;
  if (c.actor.kind === "STAFF" && req.booker.partyId) {
    const party = await tenantDb({ tenantId: c.tenantId }).party.findFirst({ where: { id: req.booker.partyId, tenantId: c.tenantId }, select: { id: true } });
    if (!party) return NF();
    booker = { partyId: party.id };
  } else {
    booker = { name: req.booker.name, phone: req.booker.phone ?? null, email: req.booker.email ?? null };
  }
  return { ok: true, lines, contactKey, booker, payMethod: agencyPay ?? (req.pay.method === "PAY_LATER" ? "PAY_LATER" : "PAY_NOW") };
}
/** ที่นั่งต่อประเภทคนของ snapshot (SEAT ทุกประเภท — ผู้เดินทางทารกผูกที่นั่งทารกได้) */
function seatsByPaxType(s: TripsBookingSnapshot): Record<string, number> {
  const m: Record<string, number> = {};
  for (const l of s.lines) {
    const pt = (l as { paxTypeId?: unknown }).paxTypeId;
    if (l.kind === "SEAT" && typeof pt === "string") m[pt] = (m[pt] ?? 0) + l.qty;
  }
  return m;
}

type ConfirmPrep = { replay: BookingRef[] } | { prepared: PreparedConfirm; c: Ctx; sc: SellCtx; g: Gate; quote: QuoteRequestInput; qopts: TripQuoteOpts };

/** ตะกร้าของคีย์นี้มีอยู่แล้ว: CHECKED_OUT + แฮชเดิม = ผลเดิม · แฮชต่าง/ตะกร้ายัง OPEN (คีย์ถูกใช้กับคำขออื่น) = IDEMPOTENCY_CONFLICT (R12) */
async function replayByKey(g: Gate, b: BasketRow, requestHash: string): Promise<SellResult<BookingRef[]>> {
  if (b.status === "CHECKED_OUT" && b.requestHash === requestHash) return refsOfBasket(g, b.id);
  return sellFail("IDEMPOTENCY_CONFLICT");
}

/** TRIPS L1.4a1b ▸ ยอดตอนถือของ hold เตียงในตะกร้า (audit trips.hold.place · after.payableSatang · SN-3) — เรียงตาม holdIds ที่ส่ง ◂ */
async function previousPayables(db: Tx, g: Gate, holdIds: readonly string[]): Promise<{ holdId: string; payableSatang: number }[]> {
  if (!holdIds.length) return [];
  const rows = await db.$queryRaw<{ targetId: string; p: unknown }[]>`
    SELECT "targetId", "after"->'payableSatang' AS "p" FROM "AuditLog"
    WHERE "tenantId" = ${g.tenantId} AND "action" = 'trips.hold.place' AND "targetId" = ANY(${[...holdIds]}::text[])`;
  const by = new Map(rows.filter((r) => typeof r.p === "number").map((r) => [r.targetId, r.p as number]));
  return holdIds.filter((h) => by.has(h)).map((h) => ({ holdId: h, payableSatang: by.get(h) as number }));
}
/**
 * ส่วนนอก tx ของการยืนยัน (ให้ K1.1 ประกอบตะกร้าข้ามชนิดได้) — คืน `prepared` (แช่แข็ง · ลงทะเบียนในโมดูล) ที่ finalizeTripsInTx ใช้ หรือผลเดิม (กันซ้ำ)
 * ตะกร้า/ token ผิด ⇒ HOLD_NOT_FOUND · บรรทัดไม่ตรง hold ⇒ VALIDATION HOLD_MISMATCH · ราคาไม่ตรง ⇒ PRICE_CHANGED + ใบใหม่
 */
export async function prepareTripConfirm(ctx: unknown, input: unknown, opts?: BookingOpts): Promise<SellResult<ConfirmPrep>> {
  return safely("prepareTripConfirm", ctx, () => prepareTripConfirmImpl(ctx, input, opts));
}
async function prepareTripConfirmImpl(ctx: unknown, input: unknown, opts?: BookingOpts): Promise<SellResult<ConfirmPrep>> {
  const pc = parseCtx(ctx);
  if (!pc.ok) return pc;
  const c = pc.c;
  if (c.actor.kind === "SYSTEM") return sellFail("FORBIDDEN");
  const p = confirmRequestSchema.safeParse(input);
  if (!p.success) return invalidInput(p.error);
  const req = p.data;
  const pub = c.actor.kind === "PUBLIC";
  if (pub && !req.basketToken) return sellFail("VALIDATION", { fields: ["basketToken"] });
  if (pub && req.onExpired === "REHOLD") return sellFail("VALIDATION", { fields: ["onExpired"] });
  if (!pub && attributionOfReq(req.quote)) return sellFail("VALIDATION", { reason: "ATTRIBUTION_PUBLIC_ONLY" }); // TRIPS A1.8a ▸ OQ155 ◂
  if (!tokenSecret()) return keyMissing();
  const g = await gateOf(c);
  if (!g) return sellFail("HOLD_NOT_FOUND");
  const db = unitDb(g);
  const b = await basketById(db, g.tenantId, req.basketId, false);
  const tokenHash = pub && req.basketToken ? sha256hex(req.basketToken) : null;
  if (!b || !b.unitIds.includes(c.unitId) || (pub && b.publicTokenHash !== tokenHash)) return sellFail("HOLD_NOT_FOUND");
  const key = nsKey(c, req.idempotencyKey, tokenHash);
  const requestHash = holdRequestHash({
    op: "trips.confirm.v1",
    basketId: req.basketId,
    holdIds: req.holdIds,
    quoteId: req.quoteId,
    quote: stripBerthSex(req.quote), // TRIPS L1.4a2 ▸ A2-M2 ◂
    booker: req.booker,
    passengers: req.passengers ?? null,
    pay: req.pay,
    onExpired: req.onExpired ?? "FAIL",
    priceOverrides: req.priceOverrides ?? null,
    overrideApprovals: req.overrideApprovals ?? null,
    ...(req.acceptSplit ? { acceptSplit: true } : {}), // TRIPS L1.4a1b ▸ มีเฉพาะเมื่อส่ง ◂
  });
  if (b.status !== "OPEN") {
    if (b.status === "CHECKED_OUT" && b.idempotencyKey === key) {
      const r = await replayByKey(g, b, requestHash);
      return r.ok ? { ok: true, value: { replay: r.value } } : r;
    }
    return sellFail("STATE_CONFLICT", { reason: "BASKET_CHECKED_OUT" });
  }
  const lg = linesGate(c, req.quote.lines);
  if (lg) return lg;
  // TRIPS A1.8a ▸ L2 (M-1): attribution ของ PUBLIC มาจากตะกร้าเท่านั้น — ส่ง linkId ไม่ตรงตะกร้า ⇒ ATTRIBUTION_MISMATCH · ลิงก์ใช้ไม่ได้แล้ว ⇒ STATE_CONFLICT LINK_INVALID
  //   (หน้ายืนยันคิดราคาใหม่แบบตรงแล้วให้ลูกค้ากดอีกครั้ง · ห้ามยืนยันเงียบ ๆ) · ใบเสนอราคาที่คิดซ้ำ = บรรทัดของคำขอ + ลิงก์ของตะกร้า ◂
  let quote = req.quote;
  let link: UsableLink | null = null;
  let staffUserId: string | null = null;
  if (pub) {
    const att = await basketAttributionOf(g.tenantId, b.id, db);
    const sent = req.quote.attribution?.linkId;
    if (sent !== undefined && sent !== (att?.linkId ?? null)) return sellFail("VALIDATION", { reason: "ATTRIBUTION_MISMATCH" });
    if (att?.linkId) {
      link = await usableLinkOf(db, { tenantId: g.tenantId, unitId: c.unitId, linkId: att.linkId, productIds: req.quote.lines.map((l) => l.productId), now: c.clock.now });
      if (!link || link.agentAccountId !== att.agentAccountId) return sellFail("STATE_CONFLICT", { reason: "LINK_INVALID" });
    }
    staffUserId = att?.staffUserId ?? null;
    quote = { lines: req.quote.lines, ...(req.quote.agentDiscountSatang !== undefined ? { agentDiscountSatang: req.quote.agentDiscountSatang } : {}), ...(link ? { attribution: { linkId: link.linkId } } : {}) };
  }
  // hold ของตะกร้า ↔ บรรทัด (รอบ + จำนวน)
  const holds = await db.$queryRaw<{ id: string; departureId: string; qtyPublic: number; qtyAllot: number; unitIds: string[] }[]>`
    SELECT "id", "departureId", "qtyPublic", "qtyAllot", "unitIds" FROM "TripHold"
    WHERE "id" = ANY(${req.holdIds}::text[]) AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "basketId" = ${b.id}`;
  if (holds.length !== new Set(req.holdIds).size || holds.length !== req.holdIds.length) return sellFail("HOLD_NOT_FOUND");
  if (req.quote.lines.length !== req.holdIds.length) return sellFail("VALIDATION", { reason: "HOLD_MISMATCH" });
  const seats = await seatsOfLines(g, req.quote.lines);
  if (!Array.isArray(seats)) return seats;
  const byId = new Map(holds.map((h) => [h.id, h]));
  for (let i = 0; i < req.holdIds.length; i++) {
    const h = byId.get(req.holdIds[i]);
    if (!h || h.departureId !== req.quote.lines[i].slotId || h.qtyPublic + h.qtyAllot !== seats[i]) return sellFail("VALIDATION", { reason: "HOLD_MISMATCH" });
  }
  // TRIPS L1.4a1b ▸ A1B-B1 (ตอนเตรียม): เตียงของบรรทัด (ตัวแก้เตียง · เรียง) ต้อง = TripHold.unitIds (เรียง) ⇒ ไม่งั้น HOLD_MISMATCH field berths ·
  //   ผู้ที่ไม่ใช่ STAFF+COUNTER ไม่แก้เตียงที่นี่ (ใบเสนอใน prepareCore คืนเหตุตามลำดับด่านสินค้า → ช่องทาง) · ทัวร์ไม่มีคำสั่งเพิ่ม ◂
  const holdUnits = req.holdIds.map((id) => [...(byId.get(id)?.unitIds ?? [])].sort());
  const sameSet = (a: readonly string[], z: readonly string[]) => a.length === z.length && [...a].sort().join("|") === [...z].sort().join("|");
  const berthMismatch = () => sellFail("VALIDATION", { reason: "HOLD_MISMATCH", field: "berths" });
  const holdType: (string | null)[] = req.quote.lines.map(() => null);
  for (let i = 0; i < req.quote.lines.length; i++) {
    const line = req.quote.lines[i];
    if (hasBerthFields(line) !== holdUnits[i].length > 0) return berthMismatch();
    if (!holdUnits[i].length || !berthChannelOpen(c.actor.kind, c.channel, berthLineModeOf(line))) continue; // TRIPS L1.5a1a ▸ M3 mode จากรูปบรรทัด ◂
    const rb = await resolveLineBerths(g, { id: line.slotId }, line);
    if (!rb.ok) return { ok: false, code: rb.code, messageTh: rb.messageTh, retryable: false, ...(rb.details ? { details: rb.details } : {}) };
    if (!sameSet(rb.value.tripUnitIds, holdUnits[i])) return berthMismatch();
    holdType[i] = rb.value.cabinTypeId;
  }
  const refs = await productRefsOf(g, req.quote.lines);
  if (!Array.isArray(refs)) return refs;
  const sc = sellCtxOf(c, ctx);
  const policies = await loadCapacityPolicies(sc, { departureIds: [...new Set(req.quote.lines.map((l) => l.slotId))] });
  if (!policies.ok) return policies;
  const sale = supplierSaleOn(c, opts, { linkId: link?.linkId ?? req.quote.attribution?.linkId }); // TRIPS S1.2a2a ▸ ต้องมีธงซ้ำตอนยืนยัน (ถือด้วยธงอย่างเดียวไม่พอ) ◂
  const core = await prepareCore(c, sc, g, { ...req, quote }, opts, { policies: policies.value, refs, supplierSale: sale });
  // TRIPS A1.8a ▸ ลิงก์ถูกเพิกถอน/หมดอายุ/ระงับระหว่างตรวจกับคิดราคา ⇒ เหตุเดียวกัน LINK_INVALID (M5) ◂
  if (!core.ok && link && core.code === "PRICE_CHANGED" && !(await usableLinkOf(db, { tenantId: g.tenantId, unitId: c.unitId, linkId: link.linkId, productIds: req.quote.lines.map((l) => l.productId), now: c.clock.now }))) {
    return sellFail("STATE_CONFLICT", { reason: "LINK_INVALID" });
  }
  // TRIPS L1.4a1b ▸ A1B-M3: ราคาเปลี่ยนบนตะกร้าที่ถือเตียง ⇒ ยอดเดิมจาก audit ตอนถือ (คำสั่งเดียว · นอก tx · ทางล้มของบรรทัดเตียงเท่านั้น) ◂
  if (!core.ok && core.code === "PRICE_CHANGED" && holdUnits.some((u) => u.length)) return { ...core, details: { ...(core.details ?? {}), previous: await previousPayables(db, g, req.holdIds.filter((_, i) => holdUnits[i].length)) } };
  if (!core.ok) return core;
  for (const l of core.lines) if (l.seats !== seats[l.index]) return sellFail("VALIDATION", { reason: "HOLD_MISMATCH" });
  // TRIPS L1.4a1b ▸ A1B-B1: เตียง/ประเภทเคบินที่ใบเสนอคิดราคาจริง = ของ hold (ประเภทต่าง ⇒ PRICE_CHANGED CABIN_CHANGED) ◂
  for (const l of core.lines) {
    if (!l.berth) continue;
    if (!sameSet(l.berth.unitIds, holdUnits[l.index])) return berthMismatch();
    const ht = holdType[l.index];
    if (ht !== null && ht !== l.berth.cabinTypeId) return sellFail("PRICE_CHANGED", { reason: "CABIN_CHANGED" });
  }
  const prepared = seal({
    kind: "trips.confirm.v1",
    tenantId: c.tenantId,
    unitId: c.unitId,
    channel: c.channel,
    actorKind: c.actor.kind,
    actorId: actorIdOf(c.actor),
    basketId: b.id,
    basketKey: key,
    requestHash,
    tokenHash,
    contactKey: core.contactKey,
    booker: core.booker,
    payMethod: core.payMethod,
    approvalIds: (req.overrideApprovals ?? []).map((a) => a.approvalId),
    onExpired: req.onExpired ?? "FAIL",
    lines: core.lines.map((l) => ({ ...l, holdId: req.holdIds[l.index] })),
    policies: policies.value,
    ...(link ? { link } : {}),
    ...(staffUserId ? { staffUserId } : {}),
    ...(sale ? { supplierSale: true as const } : {}), // TRIPS S1.2a2a ◂
  });
  return { ok: true, value: { prepared, c, sc, g, quote, qopts: quoteOptsOf(req, opts) } };
}

// ═══════════════════════ ยืนยัน (ใบสั่ง §5.4) ═══════════════════════
/** TRIPS S1.2a2a ▸ สินค้าของบรรทัดที่ผนึก (พร้อมผู้ขายตอนเตรียม) สำหรับล็อก/เทียบใต้ล็อก ◂ */
const refsOfPrepared = (P: PreparedConfirm): ProductRef[] => P.lines.map((l) => ({ productId: l.productId, optionId: l.optionId, ...(l.source ? { source: l.source } : {}) }));
type TxOut = { replay: true } | { refs: BookingRef[] };
/** ชั้น 0 ของการยืนยัน: ตะกร้า FOR UPDATE (ไม่ OPEN ⇒ กันซ้ำ §5.5) */
async function lockOpenBasket(tx: Tx, P: PreparedConfirm): Promise<{ replay: true } | null> {
  const b = await basketById(tx, P.tenantId, P.basketId, true);
  if (!b || !b.unitIds.includes(P.unitId) || (P.tokenHash !== null && b.publicTokenHash !== P.tokenHash)) throw new BookingAbort("HOLD_NOT_FOUND");
  if (b.status === "OPEN") return null;
  if (b.status === "CHECKED_OUT" && b.idempotencyKey === P.basketKey) {
    if (b.requestHash === P.requestHash) return { replay: true };
    throw new BookingAbort("IDEMPOTENCY_CONFLICT");
  }
  throw new BookingAbort("STATE_CONFLICT", { reason: "BASKET_CHECKED_OUT" });
}
async function confirmTx(tx: Tx, c: Ctx, sc: SellCtx, P: PreparedConfirm, mode: "FAIL" | "REHOLD", supplierSale?: unknown): Promise<TxOut> {
  if (await lockOpenBasket(tx, P)) return { replay: true };
  const pub = isPublicActor(sc.actor);
  const refs = refsOfPrepared(P);
  const sale = P.supplierSale === true;
  let holdIds = P.lines.map((l) => l.holdId ?? "");
  if (mode === "FAIL") {
    if (pub) {
      if (!P.contactKey) throw new BookingAbort("VALIDATION", { reason: "CONTACT_REQUIRED" });
      // ชั้น 0 (มติ: rekey ก่อนแปลงเสมอ · r2 §d ข้อ 3) — ⚠️ T0.7: rekey UPDATE แถว TripHold ก่อนล็อกรอบ 1a ขณะที่ตัวกวาด (sweepDeparturesTx)
      //   ล็อกรอบก่อนแล้วจึง UPDATE hold เดียวกัน ⇒ ลำดับสลับทางทฤษฎี (ยืนยันสาธารณะ ณ เวลาหมด ∥ runExpireHolds) — ผู้ล่ายิง 600 ครั้งไม่พบ 40P01
      //   (review m1 / hunt S1) · ถ้าเกิด runTx ลองใหม่ (ไม่ใช่ข้อมูลเสีย) — ใบที่แก้ลำดับต้องย้าย rekey ไปหลัง 1a พร้อมมติผู้คุม
      await rekeyHoldsToContactInTx(tx, sc, { holdIds, contactKey: `contact:${P.contactKey}` }, P.policies);
    }
    await lockProductsInTx(tx, sc, refs, sale);
    await lockDeparturesInTx(tx, sc, P.lines.map((l) => l.departureId));
  } else {
    // REHOLD (ธุรกรรมใหม่ · STAFF): สินค้า → 1a → ปล่อย hold เก่าที่ยัง ACTIVE → reserveInTx(HOLD) → insertHoldInTx (rh_<holdIdเดิม>)
    await lockProductsInTx(tx, sc, refs, sale);
    await lockDeparturesInTx(tx, sc, P.lines.map((l) => l.departureId));
    // TRIPS L1.4a1a ▸ MJ-2: บรรทัดเตียงถือ "ชุดเตียงเดิม" ของ hold เก่า (unitIds) — ไม่ครบ ⇒ BERTH_TAKEN ไม่เลือกเตียงใหม่ ◂
    const berthOf = new Map<string, string[]>();
    for (const l of [...P.lines].sort((a, b) => byStr(a.departureId, b.departureId))) {
      const cur = await tx.$queryRaw<{ status: string; unitIds: string[] }[]>`SELECT "status", "unitIds" FROM "TripHold" WHERE "id" = ${l.holdId ?? ""} AND "tenantId" = ${P.tenantId} AND "unitId" = ${P.unitId}`;
      if (cur[0]?.unitIds?.length) berthOf.set(l.holdId ?? "", cur[0].unitIds);
      if (cur[0]?.status === "ACTIVE") await releaseHoldInTx(tx, sc, { holdId: l.holdId ?? "", reason: "REHOLD" }, P.policies); // เตียงกลับ FREE (1c หลัง 1a)
    }
    const isBerth = (l: (typeof P.lines)[number]) => berthOf.has(l.holdId ?? "");
    await reserveHoldsInTx(tx, sc, P.lines.filter((l) => !isBerth(l)).map((l) => ({ departureId: l.departureId, qty: l.seats })), P.policies, null, sale ? supplierSale : undefined);
    const pre = new Map<string, { holdId: string; unitIds: string[]; cabinTypeId: string | null }>();
    for (const l of P.lines.filter(isBerth).sort((a, b) => byStr(a.departureId, b.departureId))) {
      const unitIds = berthOf.get(l.holdId ?? "") ?? [];
      const hid = newId("th_");
      // L1.4a1b A1B-B1 · L1.4a2 A2-M1: ค่าตั้งของรอบ + เพศ/ยืนยันแชร์จากคำขอยืนยัน (P.lines) ⇒ ตัดสินแชร์ใหม่ใต้ 1c (คนเพศอื่นเข้าห้องแล้ว ⇒ SHARE_GENDER)
      const r = await holdBerthsForBasketInTx(tx, sc, { departureId: l.departureId, unitIds, holdId: hid, expectCabinTypeId: l.berth?.cabinTypeId ?? null, policy: P.policies.departures[l.departureId], ...(l.berth ? shareOf(l.berth) : {}) });
      if (!r.ok) throw new BookingAbort(r.code, r.details);
      pre.set(l.holdId ?? "", { holdId: hid, unitIds, cabinTypeId: r.value.cabinTypeId });
    }
    holdIds = [];
    for (const l of P.lines) {
      const key = `rh_${l.holdId ?? ""}`.slice(0, 100);
      const b = pre.get(l.holdId ?? "");
      if (!b) {
        holdIds.push(...(await insertHoldsInTx(tx, sc, [{ departureId: l.departureId, qty: l.seats, key }], P.basketId, P.policies, null)));
        continue;
      }
      const r = await insertHoldInTx(tx, sc, { departureId: l.departureId, qty: b.unitIds.length, idempotencyKey: key, purpose: "PAYMENT", basketId: P.basketId }, P.policies, b);
      if (!r.ok) throw new BookingAbort(r.code, r.details);
      holdIds.push(r.value.holdId);
    }
  }
  return { refs: await finalizeCoreInTx(tx, c, P, holdIds) };
}

/** ผลของธุรกรรมยืนยัน → SellResult (replay อ่านผลเดิม · โค้ดตัดสิทธิ์ไม่ผ่าน ⇒ PRICE_CHANGED + ใบใหม่ไม่มีโค้ด) */
async function finishConfirm(r: SellResult<TxOut>, g: Gate, basketId: string, sc: SellCtx, quote: QuoteRequestInput, qopts: TripQuoteOpts): Promise<SellResult<BookingRef[]>> {
  if (!r.ok) {
    const reason = typeof r.details?.reason === "string" ? r.details.reason : "";
    if (PROMO_REASONS.has(reason)) return promoFailure(sc, quote, qopts, reason);
    return r;
  }
  if ("replay" in r.value) return refsOfBasket(g, basketId);
  return { ok: true, value: r.value.refs };
}

/** tripSellable.confirm — ยืนยันการจองจากตะกร้าที่ถือไว้ในธุรกรรมเดียว (ลำดับ §5.4) */
export async function confirmTrips(ctx: unknown, input: unknown, opts?: BookingOpts): Promise<SellResult<BookingRef[]>> {
  return safely("confirmTrips", ctx, async () => {
    const prep = await prepareTripConfirmImpl(ctx, input, opts);
    if (!prep.ok) return prep;
    if ("replay" in prep.value) return { ok: true, value: prep.value.replay };
    const { prepared: P, c, sc, g, quote, qopts } = prep.value;
    let r = await runBooking(g, (tx) => confirmTx(tx, c, sc, P, "FAIL"));
    if (!r.ok && r.code === "HOLD_EXPIRED" && P.onExpired === "REHOLD" && c.actor.kind === "STAFF") r = await runBooking(g, (tx) => confirmTx(tx, c, sc, P, "REHOLD", opts?.supplierSale));
    return finishConfirm(r, g, P.basketId, sc, quote, qopts);
  });
}

// ═══════════════════════ แกนในธุรกรรม (ข้อ 4–7 ของ §5.4) ═══════════════════════
type InsertedBooking = { line: PreparedLine; code: string; token: string; items: BookingItemColumns[] };
function duesOf(snap: { currency?: unknown; paymentSchedule?: unknown }): DueSpec[] {
  const cur = typeof snap.currency === "string" ? snap.currency : "THB";
  const rows = Array.isArray(snap.paymentSchedule) ? snap.paymentSchedule : [];
  return rows.filter(isRec).map((r) => ({
    seq: Number(r.seq),
    kind: String(r.kind),
    amount: { satang: Number(r.amountSatang), currency: cur },
    dueAt: String(r.dueAt),
  }));
}
const eventPayload = (b: { id: string; unitId: string; departureId: string; status: string; channel: string; amountSatang: number }) => ({
  bookingId: b.id,
  unitId: b.unitId,
  departureId: b.departureId,
  status: b.status,
  channel: b.channel,
  amountSatang: b.amountSatang,
});
type AuditActor = { tenantId: string; unitId: string; actor: SellActor };
type AuditVal = Record<string, string | number | boolean | null>;
/** audit ใน tx เดียวกัน (STAFF/SYSTEM · ไม่มีข้อมูลบุคคล) */
export async function auditBooking(tx: Tx, a: AuditActor, action: string, targetId: string, after: AuditVal, before?: AuditVal) {
  if (a.actor.kind !== "STAFF" && a.actor.kind !== "SYSTEM") return;
  await tx.auditLog.create({
    data: {
      tenantId: a.tenantId,
      unitId: a.unitId,
      actorType: a.actor.kind === "STAFF" ? "USER" : "SYSTEM",
      actorId: a.actor.kind === "STAFF" ? a.actor.userId : null,
      action,
      targetType: "TripBooking",
      targetId,
      ...(before ? { before: { ...before } } : {}),
      after: { ...after },
      ...(a.actor.kind === "SYSTEM" && a.actor.job === TRIPS_PUBLIC_SELF_ACTOR ? { actorId: TRIPS_PUBLIC_SELF_ACTOR, after: { ...after, by: "PUBLIC" } } : {}), // TRIPS W1.3 ▸ K3 ◂
    },
  });
}

/**
 * แกนข้อ 4–7 ของ §5.4 ในธุรกรรมของผู้เรียก (ให้ K1.1 ประกอบตะกร้าข้ามชนิด) — ผู้เรียกทำชั้น 0 (ตะกร้า · rekey) + สินค้า + 1a มาแล้ว
 * `req.prepared` ต้องเป็นก้อนที่ prepareTripConfirm ของกระบวนการนี้ออกให้ (แช่แข็ง · ลงทะเบียน · R4) และผู้กระทำ/ร้าน/หน่วย/ตะกร้าตรงกับ ctx
 * ปฏิเสธ ⇒ throw BookingAbort/CapacityAbort/PricingAbort
 */
export async function finalizeTripsInTx(tx: unknown, ctx: unknown, reservations: unknown, req: unknown): Promise<SellResult<{ holds?: Hold; bookings: BookingRef[]; ledger: LedgerDraft[] }>> {
  const pc = parseCtx(ctx);
  if (!pc.ok) throw new BookingAbort(pc.code, pc.details);
  const c = pc.c;
  const P = isRec(req) ? req.prepared : undefined;
  if (!isRec(P) || !SEALED.has(P) || !Array.isArray(reservations)) throw new BookingAbort("VALIDATION", { reason: "PREPARED_REQUIRED" });
  const prepared = P as unknown as PreparedConfirm;
  if (prepared.tenantId !== c.tenantId || prepared.unitId !== c.unitId || prepared.actorKind !== c.actor.kind || prepared.actorId !== actorIdOf(c.actor) || (isRec(req) ? req.basketId : undefined) !== prepared.basketId) {
    throw new BookingAbort("VALIDATION", { reason: "PREPARED_REQUIRED" });
  }
  const holdIds = prepared.lines.map((l) => l.holdId ?? "");
  if (holdIds.some((h) => !h)) throw new BookingAbort("VALIDATION", { reason: "PREPARED_REQUIRED" });
  // S5: ผู้เรียกตรงต้องไม่จองบนสินค้า/ตัวเลือกที่ปิดแล้ว — ตรวจ (และล็อก FOR SHARE ซ้ำ ซึ่งไม่รอเมื่อถืออยู่แล้ว) ที่นี่เอง
  const sc: SellCtx = { tenantId: c.tenantId, unitId: c.unitId, channel: c.channel, actor: c.actor, now: c.clock.now };
  await lockProductsInTx(tx as Tx, sc, refsOfPrepared(prepared), prepared.supplierSale === true); // S1.2a2a: ธงจากก้อนที่ผนึกเท่านั้น
  return { ok: true, value: { bookings: await finalizeCoreInTx(tx as Tx, c, prepared, holdIds), ledger: [] } };
}

/** แกนของ finalize (ภายในโมดูล) — holdIds ตามบรรทัด (REHOLD/จองหน้าร้านส่ง hold ที่เพิ่งสร้างใน tx นี้) · คอลัมน์เงินคำนวณใหม่จาก snapshot เสมอ */
export async function finalizeCoreInTx(t: Tx, c: Ctx, P: PreparedConfirm, holdIds: readonly string[]): Promise<BookingRef[]> {
  const sc: SellCtx = { tenantId: c.tenantId, unitId: c.unitId, channel: c.channel, actor: c.actor, now: c.clock.now };
  const nowIso = c.clock.iso;
  const pub = c.actor.kind === "PUBLIC";
  // 1a′ (T0.4c): รอบยังขายได้สำหรับช่องทางของผู้กระทำ — ในธุรกรรมเดียวกับล็อกรอบ (ซ้ำแถวที่ถืออยู่ = ไม่รอ) ก่อนผูก/แปลง hold
  const startsAt = await assertDeparturesSellableInTx(t, c, P.policies, P.lines.map((l) => l.departureId));
  // TRIPS S1.2a2b ▸ m1: เวลาออกใต้ล็อกต้องเป็นเวลาเดียวกับที่ใส่ในคำขอ (ร้านเลื่อนเวลาแทรกหลังเตรียม ⇒ เวลาตอบ/ที่ถือยาวเกินเวลาออกจริง) · เฉพาะบรรทัดผู้ให้บริการ ◂
  if (P.lines.some((l) => l.supplier && startsAt.get(l.departureId)?.getTime() !== Date.parse(l.snapshot.travel.startsAt))) throw new BookingAbort("STATE_CONFLICT", { reason: "DEPARTURE_TIME_CHANGED" });
  const lines = P.lines.map((l, i) => ({ l, holdId: holdIds[i] ?? "" }));
  const respondBy = new Map<string, Date>(); // TRIPS S1.2a2a ▸ การจอง → เวลาตอบของผู้ให้บริการ ◂
  const berthHolds = new Set<string>(); // TRIPS L1.4a1a ▸ hold เตียงที่แปลงแล้ว (ผูกบรรทัดหลัง insertItems) ◂
  // 2a: ผูก hold กับการจอง ตามรอบเรียง id
  for (const { l, holdId } of [...lines].sort((a, b) => byStr(a.l.departureId, b.l.departureId) || byStr(a.holdId, b.holdId))) {
    const bound = await t.$queryRaw<{ id: string; unitIds: string[]; purpose: string }[]>`
      UPDATE "TripHold" SET "bookingId" = ${l.bookingId}, "updatedAt" = now()
      WHERE "id" = ${holdId} AND "tenantId" = ${c.tenantId} AND "unitId" = ${c.unitId} AND "basketId" = ${P.basketId} AND "departureId" = ${l.departureId}
        AND "status" = 'ACTIVE' AND "expiresAt" > ${nowIso}::timestamp AND ("bookingId" IS NULL OR "bookingId" = ${l.bookingId})
      RETURNING "id", "unitIds", "purpose"`;
    if (bound.length !== 1) {
      const cur = await t.$queryRaw<{ id: string }[]>`SELECT "id" FROM "TripHold" WHERE "id" = ${holdId} AND "tenantId" = ${c.tenantId} AND "unitId" = ${c.unitId}`;
      throw new BookingAbort(cur.length ? "HOLD_EXPIRED" : "HOLD_NOT_FOUND");
    }
    // TRIPS L1.4a1b ▸ A1B-B1 ใต้ล็อก (1a ของรอบถืออยู่): เตียงของ hold ที่ผูก = เตียงของบรรทัดที่เตรียม ⇒ ไม่งั้น HOLD_MISMATCH ก่อนแปลง (ทัวร์: ว่างทั้งคู่) ◂
    const boundUnits = [...(bound[0].unitIds ?? [])].sort().join("|");
    if (boundUnits !== [...(l.berth?.unitIds ?? [])].sort().join("|")) throw new BookingAbort("VALIDATION", { reason: "HOLD_MISMATCH", field: "berths" });
    // TRIPS L1.4a1b ▸ A1B-M4: ยืนยันแบบยังไม่จ่าย (holdMode KEEP · การจอง HOLD) บน hold ถือหลายวันหน้าร้าน ⇒ PAYMENT + เวลาจ่ายเริ่มใหม่จากตอนยืนยัน (ทาง PAYMENT ปกติไม่มีคำสั่งเพิ่ม) ◂
    if (l.holdMode === "KEEP" && bound[0].purpose === "SHOP_CONFIRM") {
      const exp = holdExpiry(P.policies, l.departureId, "PAYMENT", c.clock.now);
      const s2 = await t.$queryRaw<{ id: string }[]>`
        UPDATE "TripHold" SET "purpose" = 'PAYMENT', "expiresAt" = ${exp.toISOString()}::timestamp, "updatedAt" = now()
        WHERE "id" = ${holdId} AND "tenantId" = ${c.tenantId} AND "unitId" = ${c.unitId} AND "status" = 'ACTIVE' AND "purpose" = 'SHOP_CONFIRM'
        RETURNING "id"`;
      if (s2.length !== 1) throw new BookingAbort("HOLD_EXPIRED");
    }
    if (l.holdMode === "CONVERT") {
      const r = await convertHoldForBookingInTx(t, sc, { holdId, ...(pub && P.contactKey ? { capKey: `contact:${P.contactKey}` } : {}) }, l.bookingId);
      if (!r.ok) throw new BookingAbort(r.code, r.details);
      if (r.value.unitIds?.length) berthHolds.add(holdId);
    } else if (l.holdMode === "SHOP_CONFIRM") {
      const exp = holdExpiry(P.policies, l.departureId, "SHOP_CONFIRM", c.clock.now);
      const s = await t.$queryRaw<{ id: string }[]>`
        UPDATE "TripHold" SET "purpose" = 'SHOP_CONFIRM', "expiresAt" = ${exp.toISOString()}::timestamp, "updatedAt" = now()
        WHERE "id" = ${holdId} AND "tenantId" = ${c.tenantId} AND "unitId" = ${c.unitId} AND "status" = 'ACTIVE' AND "expiresAt" > ${nowIso}::timestamp
        RETURNING "id"`;
      if (s.length !== 1) throw new BookingAbort("HOLD_EXPIRED");
    } else if (l.holdMode === "SUPPLIER_REQUEST") {
      // TRIPS S1.2a2a ▸ ที่ถือรอชำระ → รอผู้ให้บริการ (ถึงเวลาตัดสินของร้าน) · เวลาคิด ณ ธุรกรรมนี้ด้วยสูตรเดียวกับตอนเตรียม ◂
      const w = supplierWindowOfLine(c, P.policies, l.departureId, l.snapshot);
      if (!w) throw new BookingAbort("CUTOFF_PASSED", { reason: "SUPPLIER_TOO_LATE" });
      const s = await t.$queryRaw<{ id: string }[]>`
        UPDATE "TripHold" SET "purpose" = 'SUPPLIER_REQUEST', "expiresAt" = ${w.holdUntil.toISOString()}::timestamp, "updatedAt" = now()
        WHERE "id" = ${holdId} AND "tenantId" = ${c.tenantId} AND "unitId" = ${c.unitId} AND "status" = 'ACTIVE' AND "purpose" = 'PAYMENT' AND "expiresAt" > ${nowIso}::timestamp
        RETURNING "id"`;
      if (s.length !== 1) throw new BookingAbort("HOLD_EXPIRED");
      respondBy.set(l.bookingId, w.respondBy);
    }
  }
  // คำอนุมัติราคาแก้มือ: ใช้ได้ครั้งเดียว (R1)
  if (P.approvalIds.length) await consumeApprovalsInTx(t, { tenantId: c.tenantId, unitId: c.unitId, actor: c.actor }, P.approvalIds, P.lines.map((l) => l.bookingId));
  // ผู้จอง (T0.4c): หา/สร้าง Party ผ่าน client ของ tx นี้ (ไม่มี connection ที่สอง · Party ไม่มี unique ⇒ ไม่รอใคร) — ล้ม/rollback ⇒ ไม่มี Party ค้าง
  // T0.4d D2: ผู้จองใหม่คนเดียวกันยืนยันพร้อมกัน ⇒ เรียงคิวต่อ (ร้าน + เบอร์ normalize · ไม่มีเบอร์ ⇒ อีเมลตัวเล็ก) ก่อนหา/สร้าง Party ทุกผู้กระทำ
  // (มติ E2: ล็อกที่ตามมา = เลขจอง · promo · CAS ตะกร้า ขอหลังล็อกนี้เสมอ) — ไม่มีทั้งคู่ ⇒ ไม่ล็อก
  if (!("partyId" in P.booker)) {
    // G1: ตรงกับการจับคู่ของ Party (เบอร์ ≥ 8 หลัก · ชื่อ+อีเมล) — p ก่อน e เสมอ · G3: คลาสของตัวเอง
    const ph = normalizePartyPhone(P.booker.phone), em = P.booker.email?.trim().toLowerCase() ?? "";
    if (ph.length >= 8) await lockBookerKey(t, `p:${c.tenantId}:${ph}`);
    if (em) await lockBookerKey(t, `e:${c.tenantId}:${em}`);
  }
  const bookerPartyId = "partyId" in P.booker ? P.booker.partyId : await safeFindOrCreate(c.tenantId, { name: P.booker.name, phone: P.booker.phone, email: P.booker.email }, t);
  if (!bookerPartyId) throw new BookingAbort("BUSY", { reason: "BOOKER_UNAVAILABLE" });
  // 2c เลขจอง: จองเลขเรียง (prefix, งวด) ก่อน แล้วจึงคืนให้บรรทัด (R7 — แถว SellCounter ล็อกตามลำดับเดียวกันทุกตะกร้า)
  const codeOf = new Map<number, string>();
  const keyOf = (l: PreparedLine) => `${l.prefix}\u0001${bookingPeriodOf(l.snapshot.travel.localDate)}`;
  for (const l of [...P.lines].sort((a, b) => byStr(keyOf(a), keyOf(b)) || a.index - b.index)) {
    codeOf.set(l.index, await nextBookingCodeInTx(t, { tenantId: c.tenantId, prefix: l.prefix, localDate: l.snapshot.travel.localDate }));
  }
  // 2b การจอง + รายการ + ผู้เดินทาง (ตามลำดับบรรทัด) — คอลัมน์เงินคำนวณใหม่จาก snapshot (R4)
  const done: InsertedBooking[] = [];
  const staffId = c.actor.kind === "STAFF" ? c.actor.userId : null;
  // TRIPS W1.2b ▸ ผู้จองตามที่บริการได้รับ (ใบสั่ง W1.2b §3.2) เก็บกับการจอง — ร้านเลือก partyId ⇒ ไม่มีคีย์ · ลบพร้อมผู้จองตาม T0.8 ◂
  const typed = "partyId" in P.booker ? null : { v: 1, name: P.booker.name.trim(), phone: P.booker.phone?.trim() || null, email: P.booker.email?.trim() || null };
  for (const l of P.lines) {
    const cols = bookingColumnsFromSnapshot(l.snapshot as unknown as SnapshotShape);
    if (!cols) throw new BookingAbort("VALIDATION", { reason: "SNAPSHOT_INVALID" });
    const code = codeOf.get(l.index) ?? "";
    const token = bookingPublicToken(l.bookingId);
    if (!token) throw new BookingAbort("BUSY", { reason: "SERVER_KEY_MISSING" });
    const k = cols.booking;
    await t.tripBooking.create({
      data: {
        id: l.bookingId,
        tenantId: c.tenantId,
        unitId: c.unitId,
        code,
        publicTokenHash: P.agency ? sha256hex(randomBytes(32).toString("hex")) : sha256hex(token), // TRIPS A1.5a3 ▸ การจองเอเจนซี่ไม่มี token หน้าลูกค้า (L12) ◂
        status: l.status,
        productId: l.productId,
        departureId: l.departureId,
        travelDate: dateOfYmd(k.travelDate),
        basketId: P.basketId,
        channel: c.channel,
        salesStaffId: staffId ?? (pub ? (P.staffUserId ?? null) : null), // TRIPS A1.8a ▸ ?s ของการจองสาธารณะ (บันทึกอย่างเดียว) ◂
        collectMode: k.collectMode,
        payMethod: P.payMethod,
        bookerPartyId,
        marketingEligible: k.marketingEligible,
        contactRoute: k.contactRoute,
        currency: k.currency,
        fxRateMicros: k.fxRateMicros,
        grossSatang: k.grossSatang,
        discountSatang: k.discountSatang,
        agentDiscountSatang: k.agentDiscountSatang,
        passThroughSatang: k.passThroughSatang,
        vatSatang: k.vatSatang,
        commissionSatang: k.commissionSatang,
        commissionVatSatang: k.commissionVatSatang,
        whtSatang: k.whtSatang,
        netToShopSatang: k.netToShopSatang,
        paidSatang: k.paidSatang,
        refundedSatang: k.refundedSatang,
        accountingState: k.accountingState,
        policySnapshot: (typed ? { ...l.snapshot, booker: typed } : l.snapshot) as unknown as Prisma.InputJsonValue,
        version: 0,
        createdById: staffId,
        pickupZoneId: l.pickupZoneId, // TRIPS T1.4b ▸ โซนรับส่งที่เลือก (มติรอบ 3 ข้อ 2 · ราคา/snapshot ไม่เปลี่ยน) ◂
        // TRIPS A1.5a3 ▸ การจองเอเจนซี่ (ทับค่าตายตัวของ booking-core: SHOP · DIRECT · true) · ติดต่อ/การตลาดจาก snapshot A31/A30 ◂
        ...(P.agency ? { collectMode: "AGENT", agentAccountId: P.agency.agentAccountId, agentUserId: P.agency.agentUserId, agentRef: P.agency.agentRef, contactRoute: P.agency.contactRoute, marketingEligible: P.agency.marketingEligible } : {}),
        // TRIPS A1.8a ▸ การจองผ่านลิงก์: ร้านเก็บ (agentAccountId null · SHOP · DIRECT) + ลิงก์ + ผู้ขายของเอเจนซี่ · การตลาด = A31 ชั้น AGENT (OQ154) ◂
        ...(P.link && !P.agency ? { linkId: P.link.linkId, agentUserId: P.link.salesUserId, marketingEligible: linkMarketingOf(l.snapshot) } : {}),
      },
    });
    const itemIds = await insertItems(t, c.tenantId, c.unitId, l.bookingId, l.departureId, P.agency ? (P.agency.items[l.index] ?? cols.items) : cols.items);
    // TRIPS L1.4a1a ▸ บรรทัด CONVERT ที่ถือเตียง (SOLD แล้วจากการแปลงข้างบน) ⇒ ผูกเตียงกับบรรทัด SEAT · HOLD/SHOP_CONFIRM ไม่ผูก (เตียงยัง HELD · B-1) ◂
    const bh = holdIds[P.lines.indexOf(l)] ?? "";
    if (l.holdMode === "CONVERT" && berthHolds.has(bh)) await linkBerthItemsTx(t, { tenantId: c.tenantId, unitId: c.unitId, tz: "" }, l.departureId, bh, l.bookingId);
    if (l.passengers.length) {
      await t.tripPassenger.createMany({
        data: l.passengers.map((p) => ({
          id: newId("tp_"),
          tenantId: c.tenantId,
          unitId: c.unitId,
          bookingId: l.bookingId,
          itemId: itemIds.find((x) => x.kind === "SEAT" && x.paxTypeId === p.paxTypeId)?.id ?? null,
          fullName: p.name,
          answers: {},
          formStatus: "PENDING",
        })),
      });
    }
    done.push({ line: l, code, token, items: cols.items });
  }
  // TRIPS T0.7 ▸ 2d งวดจ่ายของทุกการจองในธุรกรรมยืนยัน (ใบสั่ง T0.7 §5 · ทุกเส้นทาง confirm · bookNow · REHOLD) ◂
  if (!P.agency) for (const d of done) await ensureTripDuesInTx(t, sc, { bookingId: d.line.bookingId }); // TRIPS A1.5a3 ▸ การจองเอเจนซี่ไม่มีงวดของลูกค้า ◂
  // โค้ดส่วนลดทั้งตะกร้าเรียง ruleId (แล้ว id การจอง) — ยอดจาก snapshot (R13)
  const redeems = done.filter((d) => d.line.promo).map((d) => ({ ruleId: d.line.promo?.ruleId ?? "", bookingId: d.line.bookingId, discountSatang: d.line.promo?.discountSatang ?? 0 }));
  if (redeems.length && !P.contactKey) throw new BookingAbort("VALIDATION", { reason: "CONTACT_REQUIRED" });
  for (const x of redeems.sort((a, b) => byStr(a.ruleId, b.ruleId) || byStr(a.bookingId, b.bookingId))) {
    await redeemPromosInTx(t, sc, { contactKey: P.contactKey ?? "", bookingId: x.bookingId, items: [{ ruleId: x.ruleId, discountSatang: x.discountSatang }] });
  }
  // TRIPS S1.2a2a ▸ 2g คำขอไปผู้ให้บริการ (แถวใหม่ ไม่รอใคร · หลังโค้ดส่วนลด ก่อน outbox) — เขียนไม่ได้ ⇒ ไม่มีการจอง ◂
  for (const d of done) {
    const sup = d.line.supplier, by = respondBy.get(d.line.bookingId);
    if ((sup !== undefined) !== (by !== undefined)) throw new BookingAbort("VALIDATION", { reason: "PREPARED_REQUIRED" });
    if (!sup || !by) continue;
    const e = await insertSupplierRequestInTx(t, { tenantId: c.tenantId, unitId: c.unitId }, { bookingId: d.line.bookingId, bookingCode: d.code, line: sup, respondBy: by, now: c.clock.now });
    if (e === "SERVER_KEY_MISSING") throw new BookingAbort("BUSY", { reason: e });
    if (e) throw new BookingAbort(e === "INVALID" ? "VALIDATION" : "STATE_CONFLICT", { reason: "SUPPLIER_REQUEST_FAILED" });
  }
  // 2h outbox + audit
  const evts: { tenantId: string; unitId: string; type: string; idempotencyKey: string; payload: Record<string, unknown> }[] = [];
  const a: AuditActor = { tenantId: c.tenantId, unitId: c.unitId, actor: c.actor };
  for (const d of done) {
    const payload = eventPayload({ id: d.line.bookingId, unitId: c.unitId, departureId: d.line.departureId, status: d.line.status, channel: c.channel, amountSatang: d.line.snapshot.totals.payableSatang });
    evts.push({ tenantId: c.tenantId, unitId: c.unitId, type: "trips.booking.created", idempotencyKey: `trips.booking.created:${d.line.bookingId}`, payload });
    if (d.line.status === "CONFIRMED") evts.push({ tenantId: c.tenantId, unitId: c.unitId, type: "trips.booking.confirmed", idempotencyKey: `trips.booking.confirmed:${d.line.bookingId}`, payload });
    await auditBooking(t, a, "trips.booking.create", d.line.bookingId, { status: d.line.status, departureId: d.line.departureId, seats: d.line.seats, grossSatang: d.line.snapshot.totals.grossSatang, payableSatang: d.line.snapshot.totals.payableSatang });
    if (P.approvalIds.length) {
      await auditBooking(t, a, "trips.booking.price_override", d.line.bookingId, { grossSatang: d.line.snapshot.totals.grossSatang, discountSatang: d.line.snapshot.totals.discountSatang, approvalIds: [...P.approvalIds].sort().join(",") });
    }
  }
  await emitOutboxMany(t, evts);
  // ตะกร้า OPEN → CHECKED_OUT (คีย์/แฮชของการยืนยันแทนของการถือ · §5.5)
  const co = await t.$queryRaw<{ id: string }[]>`
    UPDATE "SellBasket" SET "status" = 'CHECKED_OUT', "idempotencyKey" = ${P.basketKey}, "requestHash" = ${P.requestHash}, "updatedAt" = now()
    WHERE "id" = ${P.basketId} AND "tenantId" = ${c.tenantId} AND "status" = 'OPEN'
    RETURNING "id"`;
  if (co.length !== 1) throw new BookingAbort("STATE_CONFLICT", { reason: "BASKET_CHECKED_OUT" });
  // TRIPS A1.8a ▸ ล็อกสุดท้าย: AgentLink + AgentAccount FOR SHARE → ใช้ได้ + ตรง snapshot ⇒ แถวคอมฯ PAYOUT PENDING · ไม่ ⇒ ยกเลิกทั้งธุรกรรม (M5: ได้ครบหรือไม่ได้เลย) ◂
  if (P.link && !P.agency) {
    for (const d of done) {
      const ok = await bindLinkCommissionInTx(t, { tenantId: c.tenantId, unitId: c.unitId, bookingId: d.line.bookingId, productId: d.line.productId, now: c.clock.now, expect: P.link, commission: d.line.snapshot.commission, currency: d.line.snapshot.currency });
      if (!ok) throw new BookingAbort("STATE_CONFLICT", { reason: "LINK_INVALID" });
    }
  }
  return done.map((d) => ({ productKind: "TRIP", bookingId: d.line.bookingId, code: d.code, status: d.line.status, publicToken: d.token, dues: duesOf(d.line.snapshot) }));
}

/** TRIPS A1.8a ▸ A31 «agency.crm.addToShopMarketing» ของ snapshot ชั้นเอเจนซี่ (ค่าเริ่ม false) ◂ */
function linkMarketingOf(s: TripsBookingSnapshot): boolean {
  const v = s.policy.agency?.values as Record<string, unknown> | undefined;
  return v?.["agency.crm.addToShopMarketing"] === true;
}
/** INSERT รายการของการจอง (id ฝั่งแอป · คืน id ต่อรายการให้ผูกผู้เดินทาง) */
async function insertItems(tx: Tx, tenantId: string, unitId: string, bookingId: string, departureId: string, items: readonly (BookingItemColumns & { allotmentId?: string | null })[]): Promise<{ id: string; kind: string; paxTypeId: string | null }[]> {
  const rows = items.map((it) => ({
    id: newId("ti_"),
    tenantId,
    unitId,
    bookingId,
    departureId,
    kind: it.kind,
    paxTypeId: it.paxTypeId,
    extraId: it.extraId,
    qty: it.qty,
    unitPriceMinor: it.unitPriceMinor,
    amountMinor: it.amountMinor,
    amountSatang: it.amountSatang,
    vatSatang: it.vatSatang,
    commissionable: it.commissionable,
    discountable: it.discountable,
    passThrough: it.passThrough,
    taxKind: it.taxKind,
    priceSource: it.priceSource,
    active: true,
    ...(it.allotmentId !== undefined ? { allotmentId: it.allotmentId } : {}), // TRIPS A1.5a3 ▸ แหล่งที่นั่งของการจองเอเจนซี่ (I5) ◂
  }));
  if (rows.length) await tx.tripBookingItem.createMany({ data: rows });
  return rows.map((r) => ({ id: r.id, kind: r.kind, paxTypeId: r.paxTypeId }));
}

/** BookingRef ของตะกร้า (ผลเดิมของการยืนยันซ้ำ · token สร้างซ้ำได้จาก HMAC) — เรียง id = ลำดับบรรทัด */
async function refsOfBasket(g: Gate, basketId: string): Promise<SellResult<BookingRef[]>> {
  const rows = await unitDb(g).$queryRaw<{ id: string; code: string; status: string; policySnapshot: unknown }[]>`
    SELECT "id", "code", "status", "policySnapshot" FROM "TripBooking" WHERE "basketId" = ${basketId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} ORDER BY "id"`;
  const out: BookingRef[] = [];
  for (const r of rows) {
    const publicToken = bookingPublicToken(r.id);
    if (!publicToken) return keyMissing();
    out.push({ productKind: "TRIP", bookingId: r.id, code: r.code, status: r.status, publicToken, dues: isRec(r.policySnapshot) ? duesOf(r.policySnapshot) : [] });
  }
  return { ok: true, value: out };
}

// ═══════════════════════ จองหน้าร้านทีเดียว (ใบสั่ง §5.6) ═══════════════════════
/** STAFF เท่านั้น: ตะกร้า + hold + ยืนยัน ในธุรกรรมเดียว (ลำดับ §5.3 แล้ว §5.4 ข้อ 4–7 · ไม่มี rekey) · คีย์ซ้ำ = ผลเดิม */
export async function bookTripsNow(ctx: unknown, input: unknown, opts?: BookingOpts): Promise<SellResult<BookingRef[]>> {
  return safely("bookTripsNow", ctx, () => bookTripsNowImpl(ctx, input, opts));
}
async function bookTripsNowImpl(ctx: unknown, input: unknown, opts?: BookingOpts): Promise<SellResult<BookingRef[]>> {
  const pc = parseCtx(ctx);
  if (!pc.ok) return pc;
  const c = pc.c;
  if (c.actor.kind !== "STAFF") return sellFail("FORBIDDEN");
  const p = bookNowRequestSchema.safeParse(input);
  if (!p.success) return invalidInput(p.error);
  const req = p.data;
  if (attributionOfReq(req.quote)) return sellFail("VALIDATION", { reason: "ATTRIBUTION_PUBLIC_ONLY" }); // TRIPS A1.8a ▸ OQ155 ◂
  const lg = linesGate(c, req.quote.lines) ?? overrideGate(req, opts, c.actor.kind);
  if (lg) return lg;
  if (!tokenSecret()) return keyMissing();
  const g = await gateOf(c);
  if (!g) return NF();
  const key = nsKey(c, req.idempotencyKey, null);
  const requestHash = holdRequestHash({
    op: "trips.booknow.v1",
    quote: stripBerthSex(req.quote), // TRIPS L1.4a2 ▸ A2-M2 ◂
    quoteId: req.quoteId,
    booker: req.booker,
    passengers: req.passengers ?? null,
    pay: req.pay,
    priceOverrides: req.priceOverrides ?? null,
    overrideApprovals: req.overrideApprovals ?? null,
    ...(req.acceptSplit ? { acceptSplit: true } : {}), // TRIPS L1.4a1b ▸ มีเฉพาะเมื่อส่ง ◂
  });
  const prior = await basketByKey(unitDb(g), g.tenantId, key);
  if (prior) return replayByKey(g, prior, requestHash);
  const sc = sellCtxOf(c, ctx);
  // TRIPS L1.4a1b ▸ ตะกร้าที่มีบรรทัดเตียง: ใบเสนอก่อนอ่านแถวเฟส 1 (ช่องทาง · BERTH_REQUIRED · ราคาเคบิน · §3.5) · ทัวร์ = ทางเดิม (ใบเสนอใน prepareCore) ◂
  let fresh: DetailedQuote | undefined;
  if (req.quote.lines.some(hasBerthFields)) {
    const qopts = quoteOptsOf(req, opts);
    const det = await quoteTripsDetailed(sc, req.quote as QuoteRequest, qopts);
    if (!det.ok) return withApprovalTarget(det, c, sc, req.quote.lines, qopts);
    fresh = det.value;
  }
  const seats = await seatsOfLines(g, req.quote.lines);
  if (!Array.isArray(seats)) return seats;
  const refs = await productRefsOf(g, req.quote.lines);
  if (!Array.isArray(refs)) return refs;
  const policies = await policiesOfLines(sc, req.quote.lines);
  if ("ok" in policies) return policies;
  if (fresh) {
    const sg = await berthShareGate(g, sc, req.quote.lines.map((l, i) => berthPickOf(fresh?.lines[i], l)), req.quote.lines, policies); // TRIPS L1.4a2 ▸ เหตุแชร์ก่อนเหตุใบเสนอ ◂
    if (sg) return sg;
  }
  const sale = supplierSaleOn(c, opts); // TRIPS S1.2a2a ◂ (attribution ถูกปฏิเสธข้างบนแล้ว)
  const core = await prepareCore(c, sc, g, req, opts, { quoteExpiresAt: req.quoteExpiresAt, policies, refs, supplierSale: sale, ...(fresh ? { fresh } : {}) });
  if (!core.ok) return core;
  for (const l of core.lines) if (l.seats !== seats[l.index]) return sellFail("VALIDATION", { fields: ["pax"] });
  const expiresAt = new Date(Math.max(...core.lines.map((l) => holdExpiry(policies, l.departureId, "PAYMENT", c.clock.now).getTime())));
  const basketId = newId("sb_");
  const P = seal({
    kind: "trips.confirm.v1",
    tenantId: c.tenantId,
    unitId: c.unitId,
    channel: c.channel,
    actorKind: c.actor.kind,
    actorId: actorIdOf(c.actor),
    basketId,
    basketKey: key,
    requestHash,
    tokenHash: null,
    contactKey: core.contactKey,
    booker: core.booker,
    payMethod: core.payMethod,
    approvalIds: (req.overrideApprovals ?? []).map((a) => a.approvalId),
    onExpired: "FAIL",
    lines: core.lines.map((l) => ({ ...l, holdId: null })),
    policies,
    ...(sale ? { supplierSale: true as const } : {}), // TRIPS S1.2a2a ◂
  });
  const r = await runBooking(g, async (tx): Promise<TxOut> => {
    if (!(await insertBasket(tx, { id: basketId, tenantId: g.tenantId, channel: c.channel, expiresAt, tokenHash: null, key, requestHash, unitId: g.unitId }))) {
      const b = await basketByKey(tx, g.tenantId, key);
      if (b && b.status === "CHECKED_OUT" && b.requestHash === requestHash) return { replay: true };
      throw new BookingAbort("IDEMPOTENCY_CONFLICT");
    }
    await lockProductsInTx(tx, sc, refs, sale);
    const pre = await reserveBasketInTx(tx, sc, P.lines.map((l) => ({ departureId: l.departureId, qty: l.seats, ...(l.berth ? { berth: l.berth } : {}) })), policies, null, sale ? opts?.supplierSale : undefined);
    const ids = await insertHoldsInTx(tx, sc, P.lines.map((l, i) => ({ departureId: l.departureId, qty: l.seats, key: `${req.idempotencyKey}_${l.index}`, ...(pre.has(i) ? { pre: pre.get(i) } : {}) })), basketId, policies, null);
    return { refs: await finalizeCoreInTx(tx, c, P, ids) };
  });
  if (r.ok && "replay" in r.value) {
    const b = await basketByKey(unitDb(g), g.tenantId, key);
    return b ? refsOfBasket(g, b.id) : sellFail("STATE_CONFLICT");
  }
  return finishConfirm(r, g, basketId, sc, req.quote, quoteOptsOf(req, opts));
}

// ═══════════════════════ อ่านการจอง ═══════════════════════
type BookingRow = {
  id: string;
  code: string;
  status: string;
  version: number;
  productId: string;
  departureId: string;
  travelDate: Date;
  basketId: string | null;
  channel: string;
  payMethod: string;
  bookerPartyId: string | null;
  currency: string;
  grossSatang: number;
  discountSatang: number;
  passThroughSatang: number;
  vatSatang: number;
  netToShopSatang: number;
  paidSatang: number;
  refundedSatang: number;
  cancelReason: string | null;
  cancelledAt: Date | null;
  createdAt: Date;
  policySnapshot: unknown;
};
async function readBooking(db: Tx, g: Gate, id: string): Promise<BookingRow | null> {
  const rows = await db.$queryRaw<BookingRow[]>`
    SELECT "id", "code", "status", "version", "productId", "departureId", "travelDate", "basketId", "channel", "payMethod", "bookerPartyId", "currency",
      "grossSatang", "discountSatang", "passThroughSatang", "vatSatang", "netToShopSatang", "paidSatang", "refundedSatang", "cancelReason", "cancelledAt", "createdAt", "policySnapshot"
    FROM "TripBooking" WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`;
  return rows[0] ?? null;
}
export type TripBookingDTO = Omit<BookingRow, "travelDate" | "cancelledAt" | "createdAt" | "policySnapshot"> & { travelDate: string; cancelledAt: string | null; createdAt: string; payableSatang: number };
function dtoOf(b: BookingRow): TripBookingDTO {
  const totals = isRec(b.policySnapshot) && isRec(b.policySnapshot.totals) ? b.policySnapshot.totals : {};
  return {
    id: b.id,
    code: b.code,
    status: b.status,
    version: b.version,
    productId: b.productId,
    departureId: b.departureId,
    travelDate: ymdOf(b.travelDate),
    basketId: b.basketId,
    channel: b.channel,
    payMethod: b.payMethod,
    bookerPartyId: b.bookerPartyId,
    currency: b.currency,
    grossSatang: b.grossSatang,
    discountSatang: b.discountSatang,
    passThroughSatang: b.passThroughSatang,
    vatSatang: b.vatSatang,
    netToShopSatang: b.netToShopSatang,
    paidSatang: b.paidSatang,
    refundedSatang: b.refundedSatang,
    payableSatang: typeof totals.payableSatang === "number" ? totals.payableSatang : b.grossSatang,
    cancelReason: b.cancelReason,
    cancelledAt: b.cancelledAt ? new Date(b.cancelledAt).toISOString() : null,
    createdAt: new Date(b.createdAt).toISOString(),
  };
}
/** ร้าน/ระบบเท่านั้น (หน้า my/[token] ของลูกค้า = W1.3) */
function readerGate(c: Ctx): Failure | null {
  return c.actor.kind === "STAFF" || c.actor.kind === "SYSTEM" ? null : sellFail("FORBIDDEN");
}
export async function getTripBooking(ctx: unknown, input: unknown): Promise<SellResult<TripBookingDTO>> {
  return safely("getTripBooking", ctx, async () => {
    const pc = parseCtx(ctx);
    if (!pc.ok) return pc;
    const rg = readerGate(pc.c);
    if (rg) return rg;
    const p = getRequestSchema.safeParse(input);
    if (!p.success) return invalidInput(p.error);
    const g = await gateOf(pc.c);
    if (!g) return NF();
    const b = await readBooking(unitDb(g), g, p.data.bookingId);
    return b ? { ok: true, value: dtoOf(b) } : NF();
  });
}
export async function listTripBookings(ctx: unknown, input: unknown): Promise<SellResult<{ items: TripBookingDTO[] }>> {
  return safely("listTripBookings", ctx, async () => {
    const pc = parseCtx(ctx);
    if (!pc.ok) return pc;
    const rg = readerGate(pc.c);
    if (rg) return rg;
    const p = listRequestSchema.safeParse(input);
    if (!p.success) return invalidInput(p.error);
    const v = p.data;
    if (v.status !== undefined && !isBookingStatus(v.status)) return sellFail("VALIDATION", { fields: ["status"] });
    const g = await gateOf(pc.c);
    if (!g) return NF();
    const rows = await tenantDb({ tenantId: g.tenantId, unitId: g.unitId }).tripBooking.findMany({
      where: {
        tenantId: g.tenantId,
        unitId: g.unitId,
        ...(v.departureId ? { departureId: v.departureId } : {}),
        ...(v.status ? { status: v.status } : {}),
        ...(v.from || v.to ? { travelDate: { ...(v.from ? { gte: dateOfYmd(v.from) } : {}), ...(v.to ? { lte: dateOfYmd(v.to) } : {}) } } : {}),
      },
      orderBy: [{ travelDate: "asc" }, { id: "asc" }],
      take: v.limit ?? 50,
      select: {
        id: true, code: true, status: true, version: true, productId: true, departureId: true, travelDate: true, basketId: true, channel: true, payMethod: true, bookerPartyId: true, currency: true,
        grossSatang: true, discountSatang: true, passThroughSatang: true, vatSatang: true, netToShopSatang: true, paidSatang: true, refundedSatang: true, cancelReason: true, cancelledAt: true, createdAt: true, policySnapshot: true,
      },
    });
    return { ok: true, value: { items: rows.map((r) => dtoOf(r)) } };
  });
}

// ═══════════════════════ CAS สถานะ (ตัวช่วยให้ใบถัดไป · ใบสั่ง §3) ═══════════════════════
/** CAS เดียวของการเปลี่ยนสถานะ (status + version) — 0 แถว ⇒ STATE_CONFLICT · cancelReason/cancelledAt/travelledAt ตามปลายทาง */
export async function casStatus(tx: Tx, a: { tenantId: string; unitId: string }, id: string, from: string, to: string, version: number, nowIso: string, reason: string | null): Promise<number> {
  const rows = await tx.$queryRaw<{ version: number }[]>`
    UPDATE "TripBooking" SET "status" = ${to}, "version" = "version" + 1, "updatedAt" = now(),
      "cancelReason" = CASE WHEN ${to} = 'CANCELLED' THEN COALESCE(${reason}::text, "cancelReason") ELSE "cancelReason" END,
      "cancelledAt" = CASE WHEN ${to} = 'CANCELLED' THEN ${nowIso}::timestamp ELSE "cancelledAt" END,
      "travelledAt" = CASE WHEN ${to} = 'TRAVELLED' THEN ${nowIso}::timestamp ELSE "travelledAt" END
    WHERE "id" = ${id} AND "tenantId" = ${a.tenantId} AND "unitId" = ${a.unitId} AND "status" = ${from} AND "version" = ${version}
    RETURNING "version"`;
  const r = rows[0];
  if (!r) throw new BookingAbort("STATE_CONFLICT");
  return r.version;
}
/**
 * เปลี่ยนสถานะในธุรกรรมของผู้เรียก: ตรวจผัง (PUBLIC/AGENT ไม่ได้ ⇒ FORBIDDEN · อื่น STATE_CONFLICT TRANSITION_NOT_ALLOWED) แล้ว CAS
 * 🔴 ไม่แตะตัวนับที่นั่ง — ผู้เรียกทำคำสั่งที่นั่งของ T0.4 ใน tx เดียวกันก่อน · ปฏิเสธ ⇒ throw BookingAbort
 */
export async function transitionBookingInTx(tx: unknown, ctx: unknown, input: unknown): Promise<SellResult<{ version: number }>> {
  const t = tx as Tx;
  const pc = parseCtx(ctx);
  if (!pc.ok) throw new BookingAbort(pc.code, pc.details);
  const c = pc.c;
  const p = transitionRequestSchema.safeParse(input);
  if (!p.success) throw new BookingAbort("VALIDATION", { fields: p.error.issues.map((i) => i.path.join(".")).slice(0, 5) });
  const v = p.data;
  if (!canTransitionBooking(v.from, v.to, c.actor.kind)) {
    if (c.actor.kind === "PUBLIC" || c.actor.kind === "AGENT") throw new BookingAbort("FORBIDDEN");
    throw new BookingAbort("STATE_CONFLICT", { reason: "TRANSITION_NOT_ALLOWED" });
  }
  // TRIPS A1.5a3 ▸ ยกเลิกการจองเอเจนซี่ที่ขายแล้วต้องผ่าน agency-cancel (a4) — แถวที่ผู้เรียกล็อกแล้ว ◂
  if (v.to === "CANCELLED" && (BOOKING_SOLD_STATUSES as readonly string[]).includes(v.from)) {
    const ag = await t.$queryRaw<{ x: number }[]>`SELECT 1 AS "x" FROM "TripBooking" WHERE "id" = ${v.bookingId} AND "tenantId" = ${c.tenantId} AND ("agentAccountId" IS NOT NULL OR "collectMode" = 'AGENT')`;
    if (ag.length) throw new BookingAbort("FORBIDDEN", { reason: "AGENCY_NOT_ENABLED" });
  }
  const version = await casStatus(t, c, v.bookingId, v.from, v.to, v.expectedVersion, c.clock.iso, v.reason ?? null);
  return { ok: true, value: { version } };
}

// ═══════════════════════ ปล่อย hold ของการจอง → ยกเลิก → คืนโค้ด (r2 §d ข้อ 4) ═══════════════════════
/** คืนที่นั่ง (releaseHoldInTx · ระบุว่าเป็นการจองนี้ — R9) ก่อน CAS การจอง แล้วจึง releasePromoInTx — ลำดับเดียวกับยืนยัน (รอบ → hold → การจอง → กฎโค้ด) */
async function cancelUnpaidInTx(tx: Tx, sc: SellCtx, b: { id: string; status: string; version: number; policySnapshot: unknown }, reason: string, policies: CapacityPolicies | undefined): Promise<number> {
  const a = { tenantId: sc.tenantId, unitId: sc.unitId };
  const holds = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "TripHold" WHERE "bookingId" = ${b.id} AND "tenantId" = ${a.tenantId} AND "unitId" = ${a.unitId} AND "status" = 'ACTIVE' ORDER BY "departureId", "id"`;
  for (const h of holds) {
    const r = await releaseHoldForBookingInTx(tx, sc, { holdId: h.id, reason: "BOOKING_CANCELLED" }, policies, b.id);
    if (!r.ok) throw new BookingAbort(r.code, r.details);
  }
  const version = await casStatus(tx, a, b.id, b.status, "CANCELLED", b.version, (sc.now ?? new Date()).toISOString(), reason);
  await closeSupplierRequestsInTx(tx, a, hasSupplierRequest(b.policySnapshot) ? [b.id] : [], "CANCELLED", sc.now ?? new Date()); // TRIPS S1.2a2b ▸ 2g ◂
  await releasePromoInTx(tx, sc, { bookingId: b.id });
  return version;
}
export async function optionalPolicies(sc: SellCtx, departureId: string): Promise<CapacityPolicies | undefined> {
  const r = await loadCapacityPolicies(sc, { departureIds: [departureId] });
  return r.ok ? r.value : undefined;
}
export async function emitBooking(tx: Tx, a: { tenantId: string; unitId: string }, type: string, key: string, b: { id: string; departureId: string; status: string; channel: string; amountSatang: number }) {
  await emitOutboxMany(tx, [{ tenantId: a.tenantId, unitId: a.unitId, type, idempotencyKey: `${type}:${key}`, payload: eventPayload({ ...b, unitId: a.unitId }) }]);
}
const payableOf = (b: BookingRow) => {
  const t = isRec(b.policySnapshot) && isRec(b.policySnapshot.totals) ? b.policySnapshot.totals.payableSatang : undefined;
  return typeof t === "number" ? t : b.grossSatang;
};
/** แถว audit ที่จดคีย์กันซ้ำนี้ไว้ (ยกเลิก/แก้ไข) — idemKeyHash + bodyHash ใน after */
type IdemAudit = { after: Record<string, unknown> };
/**
 * แถว audit ที่จดคีย์กันซ้ำนี้ (ยกเลิก/แก้ไข) — ค้นด้วย tenantId + createdAt ≥ เวลาสร้างการจอง (index "AuditLog_tenantId_createdAt_idx") แล้วกรอง
 * targetId = bookingId · action · idemKeyHash (S4: ไม่สแกนตาม action ทั้งแพลตฟอร์ม · ไม่มี index ของ targetId ในฐาน — หนี้: (tenantId, targetId) ต้อง migration)
 */
async function idemAudits(db: Tx, tenantId: string, action: string, b: { id: string; createdAt: Date }, keyHash: string): Promise<IdemAudit[]> {
  // F1: เผื่อนาฬิกาเครื่องแอปคลาดกัน 24 ชม. (แถว audit เขียนโดยเครื่องอื่นอาจมี createdAt ก่อนการจอง) — ยังอยู่ใน index tenantId+createdAt
  const since = new Date(new Date(b.createdAt).getTime() - IDEM_SKEW_MS).toISOString();
  const rows = await db.$queryRaw<{ after: unknown }[]>`
    SELECT "after" FROM "AuditLog" WHERE "tenantId" = ${tenantId} AND "createdAt" >= ${since}::timestamp AND "targetId" = ${b.id} AND "action" = ${action} AND "after"->>'idemKeyHash' = ${keyHash} LIMIT 1`;
  return rows.filter((r) => isRec(r.after)).map((r) => ({ after: r.after as Record<string, unknown> }));
}

// TRIPS W1.3 ▸ รั้วลูกค้า (ใบสั่ง W1.3 §3.3 · K2–K5 K16 · L1 L9): PUBLIC ผ่านเมื่อ opts.publicSelf = { bookingId, tokenHash, expectedVersion } ตรงคำขอ + แถว (ตรวจซ้ำใต้ล็อก) ·
//   เหตุ CUSTOMER + ข้อความคงที่ · MONEY · ไม่มี deductions · ไม่ใช่ PENDING/เอเจนซี่ · รุ่นไม่ตรง ⇒ STATE_CONFLICT · audit SYSTEM/trips.public.self/by PUBLIC (K3) · ส่งซ้ำ ⇒ ผลเดิม (K5)
export const TRIPS_PUBLIC_SELF_REASON = "ลูกค้ายกเลิกเองผ่านลิงก์การจอง";
export const TRIPS_PUBLIC_SELF_ACTOR = "trips.public.self";
export const PUBLIC_SELF_AUDITOR: SellActor = { kind: "SYSTEM", job: TRIPS_PUBLIC_SELF_ACTOR };
export type PublicSelf = { bookingId: string; tokenHash: string; expectedVersion: number; expectedRefundSatang?: number }; // P2: ยอดที่ลูกค้าเห็น (เทียบใต้ล็อก)
/** ไม่ใช่ PUBLIC ⇒ null · PUBLIC ผ่านรั้ว ⇒ publicSelf · ไม่มี publicSelf ⇒ FORBIDDEN OTP_REQUIRED (เดิม) · เกินสิทธิ์ ⇒ FORBIDDEN */
export function publicSelfGate(c: Ctx, opts: unknown, req: unknown): Failure | PublicSelf | null {
  if (c.actor.kind !== "PUBLIC") return null;
  const ps = isRec(opts) && isRec(opts.publicSelf) ? opts.publicSelf : null;
  if (!ps) return sellFail("FORBIDDEN", { reason: "OTP_REQUIRED" });
  const r = isRec(req) ? req : {};
  const ok = typeof ps.bookingId === "string" && ps.bookingId === r.bookingId && typeof ps.tokenHash === "string" && /^[0-9a-f]{64}$/.test(ps.tokenHash) && Number.isSafeInteger(ps.expectedVersion) &&
    r.reasonKind === "CUSTOMER" && r.reason === TRIPS_PUBLIC_SELF_REASON && (r.choice === undefined || r.choice === "MONEY") && r.deductions === undefined && r.moveToSlotId === undefined;
  const er = Number.isSafeInteger(ps.expectedRefundSatang) && Number(ps.expectedRefundSatang) >= 0 ? { expectedRefundSatang: Number(ps.expectedRefundSatang) } : {};
  return ok ? { bookingId: String(ps.bookingId), tokenHash: String(ps.tokenHash), expectedVersion: Number(ps.expectedVersion), ...er } : sellFail("FORBIDDEN");
}
/** แถว (`lock` = FOR UPDATE ในธุรกรรมของผู้เรียกเท่านั้น · นอกธุรกรรมอ่านเฉย ๆ · P3): token ไม่ตรง/PENDING/เอเจนซี่ ⇒ FORBIDDEN · `version` และรุ่นไม่ตรงที่หน้าเห็น ⇒ STATE_CONFLICT */
export async function publicSelfRowFail(db: Tx, g: { tenantId: string; unitId: string }, id: string, ps: PublicSelf, version: boolean, lock = true): Promise<Failure | null> {
  const r = (await db.$queryRaw<{ h: string | null; s: string; v: number; ch: string; cm: string; ag: string | null }[]>`
    SELECT "publicTokenHash" AS "h", "status" AS "s", "version" AS "v", "channel" AS "ch", "collectMode" AS "cm", "agentAccountId" AS "ag" FROM "TripBooking" WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} ${lock ? Prisma.raw("FOR UPDATE") : Prisma.empty}`)[0];
  if (!r || r.h !== ps.tokenHash || r.s === "PENDING" || String(r.ch).startsWith("AGENT_") || r.cm === "AGENT" || r.ag) return sellFail("FORBIDDEN");
  return version && r.v !== ps.expectedVersion ? sellFail("STATE_CONFLICT") : null;
}
/** ผลเดิมของคีย์ (คีย์อย่างเดียว · ไม่ดูสถานะ · ตัวอ่านใน public-booking) */
async function replaySelf(g: Gate, c: Ctx, b: { id: string; createdAt: Date }, idem: string): Promise<CancelResult | null> {
  const key = `cancel:${b.id}:${nsKey(c, idem, null)}`;
  const r = await findSelfReplay(g, b, key, sha256hex(key));
  const q = r?.request;
  return !r ? null : q ? { computed: { refundSatang: q.amountSatang, feeSatang: q.keptSatang, ladderStep: q.step, source: "SNAPSHOT" }, requestId: q.id, status: q.status } : { computed: { refundSatang: 0, feeSatang: 0, ladderStep: null, source: "SNAPSHOT" }, status: "CANCELLED" };
}
/** อ่านผลเดิมของฟอร์มเดิม (PUBLIC + publicSelf · ไม่เขียน) — null = ยังไม่เคยทำ */
export async function selfReplayOf(ctx: unknown, input: unknown, opts?: CancelOpts): Promise<SellResult<CancelResult | null>> {
  return safely("selfReplayOf", ctx, async () => {
    const pc = parseCtx(ctx);
    if (!pc.ok) return pc;
    const i = isRec(input) ? input : {};
    const pub = publicSelfGate(pc.c, opts, { bookingId: i.bookingId, reasonKind: "CUSTOMER", reason: TRIPS_PUBLIC_SELF_REASON });
    if (!pub || "ok" in pub) return pub ?? sellFail("FORBIDDEN");
    const g = await gateOf(pc.c);
    const b = g && typeof i.idempotencyKey === "string" && /^[A-Za-z0-9_-]{8,90}$/.test(i.idempotencyKey) ? await readBooking(unitDb(g), g, pub.bookingId) : null;
    if (!g || !b || (await publicSelfRowFail(unitDb(g), g, b.id, pub, false, false))) return sellFail("FORBIDDEN");
    return { ok: true, value: await replaySelf(g, pc.c, b, String(i.idempotencyKey)) };
  });
}
// ◂ TRIPS W1.3

// ═══════════════════════ ยกเลิกก่อนจ่าย (ใบสั่ง §5.6) ═══════════════════════
/**
 * tripSellable.cancel — QUOTE = คำนวณจาก snapshot (ไม่เขียน) · EXECUTE (STAFF/SYSTEM) บน HOLD/PENDING:
 * releaseHoldInTx → CAS →CANCELLED → releasePromoInTx → outbox · ขายแล้ว ⇒ STATE_CONFLICT REFUND_REQUIRED (T0.7) · PUBLIC ⇒ FORBIDDEN OTP_REQUIRED (W1.3)
 * คีย์ซ้ำ + คำขอเดิม = ผลเดิม · คีย์ซ้ำ + คำขอต่าง = IDEMPOTENCY_CONFLICT (R12 · audit จด idemKeyHash + bodyHash)
 */
/**
 * TRIPS T0.7 ▸ สิทธิ์ของผู้เรียกผ่าน server action (มติ r1 V2): ยกเลิกการจองที่ขายแล้ว = ยื่นคำขอคืนเงิน ⇒ ต้องมี trips.refund.request (canRequest) ·
 * เหตุที่ไม่ใช่ลูกค้าต้องมี trips.refund.approve (canDecide) · ไม่ส่ง = ผู้เรียกในระบบที่ไว้ใจ (tripSellable ของแพลตฟอร์ม · SYSTEM) ◂
 */
export type CancelOpts = { refund?: { canRequest: boolean; canDecide: boolean }; publicSelf?: PublicSelf }; // TRIPS W1.3 ▸ publicSelf = รั้วลูกค้า (K2) ◂
export async function cancelTripBooking(ctx: unknown, input: unknown, opts?: CancelOpts): Promise<SellResult<CancelResult>> {
  return safely("cancelTripBooking", ctx, () => cancelImpl(ctx, input, opts));
}
async function cancelImpl(ctx: unknown, input: unknown, opts?: CancelOpts): Promise<SellResult<CancelResult>> {
  const pc = parseCtx(ctx);
  if (!pc.ok) return pc;
  const c = pc.c;
  const pub = publicSelfGate(c, opts, input); // TRIPS W1.3 ▸ PUBLIC ไม่มี publicSelf ⇒ FORBIDDEN OTP_REQUIRED เดิม · มี ⇒ ตรวจรั้ว (K2) ◂
  if (pub && "ok" in pub) return pub;
  const p = cancelRequestSchema.safeParse(input);
  if (!p.success) return invalidInput(p.error);
  const v = p.data;
  // TRIPS T0.7 ▸ เลื่อนวัน = changeTripBooking (§9.1) · ทุกกรณี ◂
  if (v.moveToSlotId !== undefined) return sellFail("VALIDATION", { reason: "MOVE_DATE_VIA_CHANGE" });
  const g = await gateOf(c);
  if (!g) return NF();
  const b = await readBooking(unitDb(g), g, v.bookingId);
  if (!b) return NF();
  // TRIPS W1.3 ▸ แถวผ่านรั้ว (token · PENDING · เอเจนซี่) → ฟอร์มเดิม ⇒ ผลเดิมก่อนด่านสถานะ (K5) → รุ่นที่หน้าเห็น (L1) ◂
  const pf = pub ? await publicSelfRowFail(unitDb(g), g, b.id, pub, false, false) : null;
  if (pf) return pf;
  const rp = pub && v.mode === "EXECUTE" ? await replaySelf(g, c, b, v.idempotencyKey) : null;
  if (rp) return { ok: true, value: rp };
  if (pub && b.version !== pub.expectedVersion) return sellFail("STATE_CONFLICT");
  const sc = sellCtxOf(c, ctx);
  // TRIPS T0.7 ▸ การจองที่ขายแล้ว: QUOTE = ใบเสนอคืนเงินจาก snapshot (รวมหลักฐานเก็บแทน · ไม่เขียน) · EXECUTE = ยื่นคำขอคืนเงิน G.3 (คีย์ cancel:<bookingId>:…) ◂
  if (REFUNDABLE_SOLD.has(b.status)) {
    // TRIPS T1.6a1 B3 ▸ การจองที่ขายแล้วบนรอบที่ร้านยกเลิก: ใบเสนอ/คำขอทางทั่วไปปิด (QUOTE ของลูกค้าด้วย) · EXECUTE ตรวจซ้ำใต้ล็อกใน requestCore ◂
    if (await departureCancelKindOf(unitDb(g), g, b.departureId)) return sellFail("STATE_CONFLICT", { reason: "DEPARTURE_CANCELLED_USE_RESOLVE" });
    if (v.mode === "QUOTE") {
      const mb = await readMoneyBooking(unitDb(g), g, b.id);
      if (!mb) return NF();
      const q = await tripRefundQuote(unitDb(g), g, mb, c.clock.iso, v.reasonKind ?? "CUSTOMER", 0);
      if (!q.ok) return q;
      const computed = { refundSatang: q.value.refundSatang, feeSatang: q.value.keptSatang, ladderStep: q.value.step, source: "SNAPSHOT" as const, ...(pub ? { passThroughSatang: q.value.refundPassThroughSatang } : {}) }; // TRIPS W1.3 ▸ L7 เงินเก็บแทน (เส้นลูกค้าเท่านั้น) ◂
      return { ok: true, value: { computed, status: b.status } };
    }
    if (opts?.refund && !opts.refund.canRequest) return sellFail("FORBIDDEN");
    const rq = await requestTripRefundForCancel(
      c,
      { bookingId: b.id, expectedVersion: b.version, reasonKind: v.reasonKind ?? "CUSTOMER", choice: v.choice ?? "MONEY", reason: v.reason, idempotencyKey: v.idempotencyKey },
      opts?.refund || pub ? { ...(opts?.refund ? { canDecide: opts.refund.canDecide } : {}), ...(pub ? { publicSelf: pub } : {}) } : undefined, // TRIPS W1.3 ▸ K2 ◂
    );
    if (!rq.ok) return rq;
    const step = isRec(rq.value.computed.step) ? { daysBefore: Number(rq.value.computed.step.daysBefore), refundBp: Number(rq.value.computed.step.refundBp) } : null;
    const kept = Number(rq.value.computed.keptSatang ?? 0);
    return { ok: true, value: { computed: { refundSatang: rq.value.amountSatang, feeSatang: kept, ladderStep: step, source: "SNAPSHOT" }, requestId: rq.value.requestId, status: rq.value.status } };
  }
  if (v.mode === "QUOTE") {
    try {
      const r = recomputeFromSnapshot(b.policySnapshot, { kind: "CANCEL", at: c.clock.iso, reasonKind: v.reasonKind ?? "CUSTOMER", paidSatang: b.paidSatang });
      if (!r.ok || !("refundSatang" in r.value) || !("keptSatang" in r.value)) return sellFail("VALIDATION", { reason: "SNAPSHOT_INVALID" });
      return { ok: true, value: { computed: { refundSatang: r.value.refundSatang, feeSatang: r.value.keptSatang, ladderStep: r.value.step, source: "SNAPSHOT" }, status: b.status } };
    } catch {
      return sellFail("VALIDATION", { reason: "SNAPSHOT_INVALID" });
    }
  }
  const keyHash = sha256hex(`cancel:${b.id}:${nsKey(c, v.idempotencyKey, null)}`);
  const bodyHash = holdRequestHash({ op: "trips.cancel.v1", reason: v.reason, reasonKind: v.reasonKind ?? null });
  const zero: CancelResult["computed"] = { refundSatang: 0, feeSatang: 0, ladderStep: null, source: "SNAPSHOT" };
  const replay = (rows: IdemAudit[]): SellResult<CancelResult> | null => {
    const hit = rows[0];
    if (!hit) return null;
    return hit.after.bodyHash === bodyHash ? { ok: true, value: { computed: zero, status: "CANCELLED" } } : sellFail("IDEMPOTENCY_CONFLICT");
  };
  const pre = replay(await idemAudits(unitDb(g), g.tenantId, "trips.booking.cancel", b, keyHash));
  if (pre) return pre;
  if (!UNPAID.has(b.status)) return sellFail("STATE_CONFLICT"); // TRIPS T0.7 ▸ ขายแล้ว = คำขอคืนเงิน (ข้างบน) · TRAVELLED/NO_SHOW = T1.5 ◂
  const policies = await optionalPolicies(sc, b.departureId);
  const r = await runBooking(g, async (tx): Promise<SellResult<CancelResult> | "DONE"> => {
    let version: number;
    try {
      version = await cancelUnpaidInTx(tx, pub ? { ...sc, actor: PUBLIC_SELF_AUDITOR } : sc, b, v.reason, policies); // TRIPS W1.3 ▸ ที่ถือของการจองปล่อยด้วยสิทธิ์ของรั้ว (ลูกค้าไม่มี capKey ตะกร้า) ◂
    } catch (e) {
      if (e instanceof BookingAbort && e.code === "STATE_CONFLICT" && !e.details) {
        const rr = replay(await idemAudits(tx, g.tenantId, "trips.booking.cancel", b, keyHash));
        if (rr) return rr;
      }
      throw e;
    }
    const tf = pub ? await publicSelfRowFail(tx, g, b.id, pub, false) : null; // TRIPS W1.3 ▸ ใต้ล็อกแถว (CAS ถือแถวแล้ว) ◂
    if (tf) throw new BookingAbort(tf.code);
    await emitBooking(tx, g, "trips.booking.cancelled", b.id, { id: b.id, departureId: b.departureId, status: "CANCELLED", channel: b.channel, amountSatang: payableOf(b) });
    await auditBooking(tx, { tenantId: g.tenantId, unitId: g.unitId, actor: pub ? PUBLIC_SELF_AUDITOR : c.actor }, "trips.booking.cancel", b.id, { status: "CANCELLED", version, idemKeyHash: keyHash, bodyHash }, { status: b.status, version: b.version });
    return "DONE";
  });
  if (!r.ok) return r;
  if (r.value !== "DONE") return r.value;
  return { ok: true, value: { computed: zero, status: "CANCELLED" } };
}

// ═══════════════════════ อนุมัติ/ปฏิเสธคำขอ PENDING (ใบสั่ง §5.6 · R5) ═══════════════════════
/**
 * APPROVE: ยอดตอนจอง > 0 ⇒ PENDING→HOLD (hold CAS purpose PAYMENT · expiresAt = now + T5) · = 0 ⇒ แปลง hold เป็นขาย + PENDING→CONFIRMED + event confirmed (R5)
 * REJECT = ปล่อย hold → PENDING→CANCELLED → releasePromoInTx · สินค้า/ตัวเลือกปิดแล้ว ⇒ อนุมัติไม่ได้ (R8)
 */
export async function approveTripBooking(ctx: unknown, input: unknown): Promise<SellResult<{ bookingId: string; status: string; version: number }>> {
  return safely("approveTripBooking", ctx, () => approveImpl(ctx, input));
}
async function approveImpl(ctx: unknown, input: unknown): Promise<SellResult<{ bookingId: string; status: string; version: number }>> {
  const pc = parseCtx(ctx);
  if (!pc.ok) return pc;
  const c = pc.c;
  if (c.actor.kind !== "STAFF" && c.actor.kind !== "SYSTEM") return sellFail("FORBIDDEN");
  const p = approveRequestSchema.safeParse(input);
  if (!p.success) return invalidInput(p.error);
  const v = p.data;
  const g = await gateOf(c);
  if (!g) return NF();
  const b = await readBooking(unitDb(g), g, v.bookingId);
  if (!b) return NF();
  // TRIPS S1.2a2b ▸ การจองที่มีคำขอไปผู้ให้บริการตัดสินด้วยคำตอบของผู้ให้บริการเท่านั้น (trips/supplier-booking.ts) — ทั้งอนุมัติและปฏิเสธ ทุกสถานะ ◂
  if (hasSupplierRequest(b.policySnapshot)) return sellFail("STATE_CONFLICT", { reason: "SUPPLIER_REQUEST_USE_RESPOND" });
  if (b.status !== "PENDING" || b.version !== v.expectedVersion) return sellFail("STATE_CONFLICT");
  const sc = sellCtxOf(c, ctx);
  const a = { tenantId: g.tenantId, unitId: g.unitId, actor: c.actor };
  if (v.decision === "APPROVE") {
    const pol = await loadCapacityPolicies(sc, { departureIds: [b.departureId] });
    if (!pol.ok) return pol;
    const refs = await productRefsOf(g, [{ productId: b.productId, slotId: b.departureId }]);
    if (!Array.isArray(refs)) return refs;
    const snap = isRec(b.policySnapshot) ? (b.policySnapshot as unknown as SnapshotShape) : null;
    if (!snap || !Array.isArray(snap.paymentSchedule)) return sellFail("VALIDATION", { reason: "SNAPSHOT_INVALID" });
    const confirmNow = dueNowOfSnapshot(snap) === 0;
    const to: BookingStatus = confirmNow ? "CONFIRMED" : "HOLD";
    const r = await runBooking(g, async (tx) => {
      await lockProductsInTx(tx, sc, refs);
      await lockDeparturesInTx(tx, sc, [b.departureId]);
      const exp = holdExpiry(pol.value, b.departureId, "PAYMENT", c.clock.now);
      const h = await tx.$queryRaw<{ id: string }[]>`
        UPDATE "TripHold" SET "purpose" = 'PAYMENT', "expiresAt" = ${exp.toISOString()}::timestamp, "updatedAt" = now()
        WHERE "bookingId" = ${b.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" = 'ACTIVE' AND "purpose" = 'SHOP_CONFIRM' AND "expiresAt" > ${c.clock.iso}::timestamp
        RETURNING "id"`;
      if (!h.length) throw new BookingAbort("STATE_CONFLICT");
      if (confirmNow) {
        for (const x of h) {
          const cv = await convertHoldForBookingInTx(tx, sc, { holdId: x.id }, b.id);
          if (!cv.ok) throw new BookingAbort(cv.code, cv.details);
        }
      }
      const tr = await transitionBookingInTx(tx, sc, { bookingId: b.id, from: "PENDING", to, expectedVersion: v.expectedVersion });
      if (!tr.ok) throw new BookingAbort(tr.code, tr.details);
      await ensureTripDuesInTx(tx, sc, { bookingId: b.id }); // TRIPS T0.7 ▸ งวด (ซ้ำ = ไม่เขียน · การจองก่อน T0.7 ได้งวดที่นี่) ◂
      if (confirmNow) await emitBooking(tx, g, "trips.booking.confirmed", b.id, { id: b.id, departureId: b.departureId, status: "CONFIRMED", channel: b.channel, amountSatang: payableOf(b) });
      await auditBooking(tx, a, "trips.booking.approve", b.id, { status: to, version: tr.value.version }, { status: b.status, version: b.version });
      return tr.value.version;
    });
    return r.ok ? { ok: true, value: { bookingId: b.id, status: to, version: r.value } } : r;
  }
  const policies = await optionalPolicies(sc, b.departureId);
  const r = await runBooking(g, async (tx) => {
    const version = await cancelUnpaidInTx(tx, sc, { id: b.id, status: "PENDING", version: v.expectedVersion, policySnapshot: b.policySnapshot }, v.reason ?? "REJECTED", policies);
    await emitBooking(tx, g, "trips.booking.cancelled", b.id, { id: b.id, departureId: b.departureId, status: "CANCELLED", channel: b.channel, amountSatang: payableOf(b) });
    await auditBooking(tx, a, "trips.booking.reject", b.id, { status: "CANCELLED", version }, { status: b.status, version: b.version });
    return version;
  });
  return r.ok ? { ok: true, value: { bookingId: b.id, status: "CANCELLED", version: r.value } } : r;
}

// ═══════════════════════ แก้คน/เลื่อนวัน (ใบสั่ง §5.6 · R2 R3 R6 R12 R14) ═══════════════════════
type ChangeValue = { bookingId: string; version: number; departureId: string };
/**
 * STAFF · การจอง CONFIRMED (PART_PAID/PAID = T0.7 ⇒ STATE_CONFLICT NOT_SUPPORTED) · snapshot ใหม่ทั้งก้อนนอก tx —
 * นโยบาย (policy) ใหม่ทั้งหมด · คงเฉพาะตารางยกเลิก (cancelLadder · cancelMinimumLadder · shopCancelRefundBpByReason) เว้น useCurrentPolicy + เหตุผล ≥ 10 ตัว (R2)
 * การจองมีโค้ดส่วนลด ⇒ ต้อง dropPromo: true (คืนสิทธิ์ในธุรกรรมเดียวกัน · R3) · ที่นั่งเดิมนับจาก snapshot เดิม (R6) · คีย์กันซ้ำ = ผลเดิม (R12)
 * tx: advisory ต่อการจอง → สินค้า+ตัวเลือก → 1a รอบเก่า/ใหม่ min→max → ที่นั่ง → CAS การจอง (สถานะเดิม · version+1) → รายการเดิม active=false + ใหม่
 *     → คืนโค้ด (กฎโค้ดล็อกท้ายสุด) → audit before/after (sha256 ของ snapshot เดิม) → event · เลขจองเดิม
 */
export async function changeTripBooking(ctx: unknown, input: unknown, opts?: BookingOpts): Promise<SellResult<ChangeValue>> {
  return safely("changeTripBooking", ctx, () => changeImpl(ctx, input, opts));
}
async function changeImpl(ctx: unknown, input: unknown, opts?: BookingOpts): Promise<SellResult<ChangeValue>> {
  const pc = parseCtx(ctx);
  if (!pc.ok) return pc;
  const c = pc.c;
  if (c.actor.kind !== "STAFF") return sellFail("FORBIDDEN");
  const p = changeRequestSchema.safeParse(input);
  if (!p.success) return invalidInput(p.error);
  const v = p.data;
  if (v.useCurrentPolicy && (v.reason ?? "").trim().length < CHANGE_POLICY_REASON_MIN) return sellFail("VALIDATION", { fields: ["reason"] });
  if (v.line.promoCode) return sellFail("VALIDATION", { fields: ["line.promoCode"] });
  const lg = linesGate(c, [v.line]) ?? overrideGate(v, opts, c.actor.kind);
  if (lg) return lg;
  const g = await gateOf(c);
  if (!g) return NF();
  const db = unitDb(g);
  const b = await readBooking(db, g, v.bookingId);
  if (!b) return NF();
  // TRIPS S1.2a2a ▸ การจองที่มีก้อนผู้ให้บริการ (= มีคำขอ) แก้/เลื่อนไม่ได้ทุกสถานะ: snapshot ใหม่ไม่มีก้อนทุน ⇒ ทุนหายเงียบ และผู้ให้บริการไม่รู้จำนวน/วันใหม่ · ก่อนกันซ้ำ/สถานะ (แถวที่อ่านแล้ว +0) ◂
  if (hasSupplierRequest(b.policySnapshot)) return sellFail("STATE_CONFLICT", { reason: "SUPPLIER_CHANGE_NOT_READY" });
  // TRIPS A1.5a3 ▸ การจองเอเจนซี่แก้/เลื่อนผ่านทางนี้ไม่ได้ (คิดราคาแบบการจองตรง) ◂
  if ((await db.$queryRaw<{ x: number }[]>`SELECT 1 AS "x" FROM "TripBooking" WHERE "id" = ${b.id} AND "tenantId" = ${g.tenantId} AND ("agentAccountId" IS NOT NULL OR "collectMode" = 'AGENT')`).length) return sellFail("FORBIDDEN", { reason: "AGENCY_NOT_ENABLED" });
  // TRIPS A1.8a ▸ การจองผ่านลิงก์เลื่อน/เปลี่ยนจำนวนไม่ได้ (L3 · OQ153 — คิดราคาใหม่จะทิ้งคอมฯ/ส่วนลด) · ย้ายรอบตอนร้านยกเลิกรอบไม่กัน ◂
  if ((await db.$queryRaw<{ x: number }[]>`SELECT 1 AS "x" FROM "TripBooking" WHERE "id" = ${b.id} AND "tenantId" = ${g.tenantId} AND "linkId" IS NOT NULL`).length) return sellFail("FORBIDDEN", { reason: "LINK_BOOKING_CHANGE" });
  // TRIPS L1.4a1a ▸ MJ-1: การจองบนรอบเตียงแก้ไม่ได้ทุกรูป (จำนวนคน · วัน · รายการเสริม · รับส่ง · นโยบายปัจจุบัน) จน L1.7 · deckPlanVersionId ไม่เปลี่ยน NULL↔ไม่ NULL หลังสร้าง (หลัก 1.5) ◂
  if ((await db.$queryRaw<{ x: number }[]>`SELECT 1 AS "x" FROM "TripBooking" b JOIN "TripDeparture" d ON d."id" = b."departureId" AND d."tenantId" = b."tenantId" WHERE b."id" = ${b.id} AND b."tenantId" = ${g.tenantId} AND d."deckPlanVersionId" IS NOT NULL`).length) return sellFail("VALIDATION", { reason: "BERTH_CHANGE_NOT_READY" });
  // กันซ้ำ (R12): คีย์เดิม + คำขอเดิม = ผลเดิม · คำขอต่าง = IDEMPOTENCY_CONFLICT
  const keyHash = sha256hex(`change:${b.id}:${nsKey(c, v.idempotencyKey, null)}`);
  const { idempotencyKey: _k, ...body } = v;
  const bodyHash = holdRequestHash({ op: "trips.change.v1", ...body });
  const replay = (rows: IdemAudit[]): SellResult<ChangeValue> | null => {
    const hit = rows[0];
    if (!hit) return null;
    if (hit.after.bodyHash !== bodyHash) return sellFail("IDEMPOTENCY_CONFLICT");
    return { ok: true, value: { bookingId: b.id, version: Number(hit.after.version), departureId: String(hit.after.departureId) } };
  };
  const pre = replay(await idemAudits(db, g.tenantId, "trips.booking.change", b, keyHash));
  if (pre) return pre;
  if (UNPAID.has(b.status)) return sellFail("STATE_CONFLICT", { reason: "CHANGE_BEFORE_CONFIRM" });
  // TRIPS T0.7 ▸ PART_PAID/PAID แก้ได้เมื่อยอดและงวดไม่เปลี่ยน (เลื่อนวัน · §9.2) · มีคำขอคืนเงินเปิด ⇒ REFUND_IN_PROGRESS ◂
  if (!REFUNDABLE_SOLD.has(b.status)) return sellFail("STATE_CONFLICT");
  if (b.version !== v.expectedVersion) return sellFail("STATE_CONFLICT");
  if (await openRefundOf(db, g, b.id)) return sellFail("STATE_CONFLICT", { reason: "REFUND_IN_PROGRESS" });
  if (v.line.productId !== b.productId) return sellFail("VALIDATION", { fields: ["line.productId"] });
  const old = isRec(b.policySnapshot) ? (b.policySnapshot as unknown as TripsBookingSnapshot) : null;
  if (!old || !Array.isArray(old.lines)) return sellFail("VALIDATION", { reason: "SNAPSHOT_INVALID" });
  // โค้ดส่วนลดของการจองนี้ (R3)
  const promos = await db.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "TripPromoRedemption" WHERE "bookingId" = ${b.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" = 'ACTIVE' LIMIT 1`;
  if (promos.length && v.dropPromo !== true) return sellFail("VALIDATION", { reason: "PROMO_ON_CHANGE" });
  const sc = sellCtxOf(c, ctx);
  const quote: QuoteRequestInput = { lines: [v.line] };
  const qopts = quoteOptsOf(v, opts);
  const fresh = await quoteTrips(sc, quote as QuoteRequest, qopts);
  if (!fresh.ok) return withApprovalTarget(fresh, c, sc, [v.line], qopts);
  if (c.clock.now.getTime() > Date.parse(v.quoteExpiresAt)) return priceChanged(fresh.value, "QUOTE_EXPIRED");
  if (fresh.value.quoteId !== v.quoteId) return priceChanged(fresh.value);
  const ag = await approvalsGate(c, sc, v, [v.line]);
  if (ag) return ag;
  const ql = (fresh.value.lines as TripQuoteLine[])[0];
  if (!ql) return priceChanged(fresh.value);
  const built = await buildTripBookingSnapshot(sc, { ...v.line, productKind: "TRIP" }, { quotedFingerprint: ql.fingerprint, policyAt: ql.policyAt }, qopts);
  if (!built.ok) return built.code === "PRICE_CHANGED" ? priceChanged(fresh.value) : built;
  if ((built.value.providers ?? []).length > 0) return sellFail("VALIDATION", { reason: "PROVIDERS_NOT_WIRED" });
  const snap: TripsBookingSnapshot = v.useCurrentPolicy
    ? built.value
    : { ...built.value, cancelLadder: old.cancelLadder, cancelMinimumLadder: old.cancelMinimumLadder, shopCancelRefundBpByReason: old.shopCancelRefundBpByReason };
  const cols = bookingColumnsFromSnapshot(snap as unknown as SnapshotShape);
  if (!cols) return sellFail("VALIDATION", { reason: "SNAPSHOT_INVALID" });
  // TRIPS T0.7 ▸ การจองที่มีเงินแล้ว: payable ใหม่ = เดิม และงวดใหม่ตรงงวดเดิมทุกแถว (ต่างได้เฉพาะ dueAt) ไม่งั้นไม่เขียน ◂
  const paidChange = b.status !== "CONFIRMED";
  if (paidChange && (snap.totals.payableSatang !== payableOf(b) || !duesShapeUnchanged(await currentDues(db, g, b.id), snap))) {
    return sellFail("STATE_CONFLICT", { reason: "PRICE_CHANGED_AFTER_PAYMENT" });
  }
  const newSeats = seatsOfSnapshot(snap as unknown as SnapshotShape);
  const oldSeats = seatsOfSnapshot(old as unknown as SnapshotShape);
  if (newSeats < 1 || newSeats > QTY_MAX) return sellFail("VALIDATION", { fields: ["line.pax"] });
  // ผู้เดินทางที่มีอยู่ต้องไม่เกินที่นั่งใหม่ต่อประเภทคน (R14)
  const paxRows = await db.$queryRaw<{ paxTypeId: string | null; n: number }[]>`
    SELECT i."paxTypeId", count(*)::int AS "n" FROM "TripPassenger" p LEFT JOIN "TripBookingItem" i ON i."id" = p."itemId" AND i."tenantId" = p."tenantId"
    WHERE p."bookingId" = ${b.id} AND p."tenantId" = ${g.tenantId} AND p."unitId" = ${g.unitId} GROUP BY i."paxTypeId"`;
  const newByPax = seatsByPaxType(snap);
  const totalNew = Object.values(newByPax).reduce((s, n) => s + n, 0);
  if (paxRows.some((r) => (r.paxTypeId ? r.n > (newByPax[r.paxTypeId] ?? 0) : false)) || paxRows.reduce((s, r) => s + r.n, 0) > totalNew) {
    return sellFail("VALIDATION", { reason: "TOO_MANY_PASSENGERS" });
  }
  const from = b.departureId;
  const to = v.line.slotId;
  const refs = await productRefsOf(g, [v.line]);
  if (!Array.isArray(refs)) return refs;
  const policies = await loadCapacityPolicies(sc, { departureIds: [...new Set([from, to])] });
  if (!policies.ok) return policies;
  if (!policies.value.departures[to]) return NF();
  const a = { tenantId: g.tenantId, unitId: g.unitId, actor: c.actor };
  const keptBooker = isRec(b.policySnapshot) && "booker" in b.policySnapshot ? { booker: b.policySnapshot.booker } : null; // TRIPS W1.2b ▸ ผู้จองที่พิมพ์ (หรือป้ายลบ) ของแถวที่อ่าน ◂
  const oldSha = sha256hex(JSON.stringify(keptBooker && isRec(b.policySnapshot) ? { ...b.policySnapshot, booker: undefined } : b.policySnapshot)); // TRIPS W1.2b ▸ แฮชจากสำเนาที่ตัด booker (มติ E4 G3 · ไม่มีคีย์ = แฮชเดิม) ◂
  const approvalIds = (v.overrideApprovals ?? []).map((x) => x.approvalId);
  const r = await runBooking(g, async (tx): Promise<ChangeValue> => {
    // ชั้น 0: การแก้ของการจองเดียวกันทีละคำขอ (คีย์ซ้ำที่ยิงพร้อมกันได้ผลเดิม)
    await lockTripsKey(tx, "change", b.id);
    const again = replay(await idemAudits(tx, g.tenantId, "trips.booking.change", b, keyHash));
    if (again) {
      if (!again.ok) throw new BookingAbort(again.code, again.details);
      return again.value;
    }
    // S7: ตรวจเวอร์ชันใต้ล็อกของการจองนี้ก่อนสร้าง hold เพิ่ม (คีย์ cg_<เวอร์ชัน> ของผู้ชนะจะชน) ⇒ เวอร์ชันเก่า = STATE_CONFLICT
    const cur = await tx.$queryRaw<{ version: number; status: string }[]>`SELECT "version", "status" FROM "TripBooking" WHERE "id" = ${b.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`;
    if (cur[0]?.version !== v.expectedVersion || cur[0]?.status !== b.status) throw new BookingAbort("STATE_CONFLICT");
    await lockProductsInTx(tx, sc, refs);
    await lockDeparturesInTx(tx, sc, [from, to]);
    const addOn = async (dep: string, qty: number) => {
      await reserveHoldsInTx(tx, sc, [{ departureId: dep, qty }], policies.value, null);
      const h = await insertHoldInTx(tx, sc, { departureId: dep, qty, idempotencyKey: `cg_${v.expectedVersion}_${b.id}`.slice(0, 100), purpose: "PAYMENT", bookingId: b.id }, policies.value);
      if (!h.ok) throw new BookingAbort(h.code, h.details);
      const cv = await convertHoldForBookingInTx(tx, sc, { holdId: h.value.holdId }, b.id);
      if (!cv.ok) throw new BookingAbort(cv.code, cv.details);
    };
    const giveBack = async (dep: string, qty: number) => {
      const rr = await returnSoldInTx(tx, sc, { departureId: dep, qty }, policies.value);
      if (!rr.ok) throw new BookingAbort(rr.code, rr.details);
    };
    if (from === to) {
      if (newSeats > oldSeats) await addOn(to, newSeats - oldSeats);
      else if (newSeats < oldSeats) await giveBack(from, oldSeats - newSeats);
    } else {
      const moveQty = Math.min(oldSeats, newSeats);
      if (moveQty > 0) {
        const mv = await moveSoldInTx(tx, sc, { fromDepartureId: from, toDepartureId: to, qty: moveQty }, policies.value);
        if (!mv.ok) throw new BookingAbort(mv.code, mv.details);
      }
      if (newSeats > moveQty) await addOn(to, newSeats - moveQty);
      if (oldSeats > moveQty) await giveBack(from, oldSeats - moveQty);
    }
    if (approvalIds.length) await consumeApprovalsInTx(tx, a, approvalIds, [b.id]);
    if (keptBooker) Object.assign(snap, keptBooker); // TRIPS W1.2b ▸ พกผู้จองที่พิมพ์ (หรือป้ายลบ) ต่อทั้งก้อน (§3.3 · UPDATE ด้านล่าง CAS เวอร์ชัน = แถวเดียวกับที่อ่าน) ◂
    const k = cols.booking;
    // TRIPS T1.4b ▸ + pickupZoneId = โซนของบรรทัดใหม่ (มติรอบ 3 ข้อ 2 · ราคา/snapshot ไม่อ่านคอลัมน์นี้) ◂
    const upd = await tx.$queryRaw<{ version: number }[]>`
      UPDATE "TripBooking" SET "version" = "version" + 1, "departureId" = ${to}, "travelDate" = ${k.travelDate}::date, /* TRIPS T1.5 MJ-1 ▸ ย้ายรอบ ⇒ ล้างเช็กอิน + epoch+1 ◂ */ "checkedInPax" = CASE WHEN "departureId" = ${to} THEN "checkedInPax" ELSE 0 END, "checkinAt" = CASE WHEN "departureId" = ${to} THEN "checkinAt" ELSE NULL END, "checkinEpoch" = CASE WHEN "departureId" = ${to} THEN "checkinEpoch" ELSE "checkinEpoch" + 1 END,
        "grossSatang" = ${k.grossSatang}, "discountSatang" = ${k.discountSatang}, "agentDiscountSatang" = ${k.agentDiscountSatang}, "passThroughSatang" = ${k.passThroughSatang},
        "vatSatang" = ${k.vatSatang}, "commissionSatang" = ${k.commissionSatang}, "commissionVatSatang" = ${k.commissionVatSatang}, "whtSatang" = ${k.whtSatang},
        "netToShopSatang" = ${k.netToShopSatang}, "fxRateMicros" = ${k.fxRateMicros}::int, "policySnapshot" = ${JSON.stringify(snap)}::jsonb, "updatedAt" = now(),
        "pickupZoneId" = ${v.line.pickupZoneId ?? null}
      WHERE "id" = ${b.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" = ${b.status} AND "version" = ${v.expectedVersion}
      RETURNING "version"`;
    const nv = upd[0]?.version;
    if (nv === undefined) throw new BookingAbort("STATE_CONFLICT");
    // TRIPS T0.7 ▸ 2b′ คำขอคืนเงินเปิด (อ่านใต้ล็อกแถวการจองของ UPDATE) → 2d งวด: CONFIRMED แทนงวดใหม่ (seq ต่อ) · จ่ายแล้ว = ย้าย dueAt เท่านั้น ◂
    if (await openRefundOf(tx, g, b.id)) throw new BookingAbort("STATE_CONFLICT", { reason: "REFUND_IN_PROGRESS" });
    // TRIPS T1.6a1 §6 ▸ ออกจาก/เข้าสู่รอบที่ร้านยกเลิก ⇒ ปฏิเสธ (ทางเดียวคือ resolveCancelledBooking) · อ่านใต้ล็อกแถวการจอง ◂
    if ((await departureCancelKindOf(tx, g, from)) || (await departureCancelKindOf(tx, g, to))) throw new BookingAbort("STATE_CONFLICT", { reason: "DEPARTURE_CANCELLED_USE_RESOLVE" });
    if (paidChange) await retimeTripDuesInTx(tx, g, b.id, snap, c.clock.now);
    else await replaceTripDuesInTx(tx, g, b.id, snap, c.clock.now);
    await tx.$queryRaw`UPDATE "TripBookingItem" SET "active" = false, "updatedAt" = now() WHERE "bookingId" = ${b.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "active" RETURNING "id"`;
    const items = await insertItems(tx, g.tenantId, g.unitId, b.id, to, cols.items);
    for (const pt of [...new Set(items.filter((x) => x.kind === "SEAT" && x.paxTypeId).map((x) => x.paxTypeId as string))]) {
      const itemId = items.find((x) => x.kind === "SEAT" && x.paxTypeId === pt)?.id ?? null;
      await tx.$queryRaw`
        UPDATE "TripPassenger" p SET "itemId" = ${itemId}, "updatedAt" = now() FROM "TripBookingItem" i
        WHERE p."bookingId" = ${b.id} AND p."tenantId" = ${g.tenantId} AND p."unitId" = ${g.unitId} AND i."id" = p."itemId" AND i."paxTypeId" = ${pt}
        RETURNING p."id"`;
    }
    // คืนสิทธิ์โค้ด (หลังที่นั่งและการจอง · กฎโค้ดล็อกท้ายสุด · R3)
    if (v.dropPromo === true) await releasePromoInTx(tx, sc, { bookingId: b.id });
    await auditBooking(
      tx,
      a,
      "trips.booking.change",
      b.id,
      { departureId: to, version: nv, seats: newSeats, grossSatang: k.grossSatang, payableSatang: snap.totals.payableSatang, useCurrentPolicy: v.useCurrentPolicy === true, dropPromo: v.dropPromo === true, idemKeyHash: keyHash, bodyHash },
      { departureId: from, version: b.version, seats: oldSeats, grossSatang: b.grossSatang, payableSatang: payableOf(b), snapshotSha256: oldSha },
    );
    if (approvalIds.length) await auditBooking(tx, a, "trips.booking.price_override", b.id, { grossSatang: k.grossSatang, discountSatang: k.discountSatang, version: nv, approvalIds: [...approvalIds].sort().join(",") });
    await emitBooking(tx, g, "trips.booking.changed", `${b.id}:${nv}`, { id: b.id, departureId: to, status: b.status, channel: b.channel, amountSatang: snap.totals.payableSatang });
    return { bookingId: b.id, version: nv, departureId: to };
  });
  return r;
}

// TRIPS T1.6a2 ▸ ย้ายการจองออกจากรอบที่ร้านยกเลิก (ลูกผสม N6 · มติ A1 A2 A7 · ผู้เรียก = resolveCancelledBooking MOVE ในธุรกรรมของตัวเอง หลังด่านความยินยอม/ปลายทาง) ◂
export type MoveCancelledResult = { version: number; status: string; dueAt: string; snapshotSha256Before: string };
export type MoveCancelledInput = { bookingId: string; expectedVersion: number; fromDepartureId: string; to: RebaseTarget; seats: number; balanceDueAt: Date | null };
/**
 * ลำดับล็อก: advisory การจอง (คลาสเดียวกับ change) → สินค้า + สองรอบเรียง id (moveCoreTx · ctx ช่องทาง COUNTER) → การจอง FOR UPDATE (รุ่น/สถานะ/รอบต้นทาง) →
 * snapshot ลูกผสม (rebaseSnapshotTravel) → การจอง/รายการ active → งวด (retimeTripDuesInTx · ยอดเดิม · dueAt ใหม่) · ไม่แตะเงิน/โปรโมชัน/ตารางยกเลิก · ผิด ⇒ throw BookingAbort
 */
export async function moveCancelledBookingInTx(tx: Tx, c: Ctx, g: Gate, policies: CapacityPolicies, v: MoveCancelledInput): Promise<MoveCancelledResult> {
  await lockTripsKey(tx, "change", v.bookingId);
  if (v.seats > 0) await moveCoreTx(tx, g, c, { fromDepartureId: v.fromDepartureId, toDepartureId: v.to.id, qty: v.seats }, policies);
  const b = (await tx.$queryRaw<{ status: string; version: number; departureId: string; policySnapshot: unknown; agency: boolean }[]>`
    SELECT "status", "version", "departureId", "policySnapshot", ("agentAccountId" IS NOT NULL OR "collectMode" = 'AGENT') AS "agency" FROM "TripBooking" WHERE "id" = ${v.bookingId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} FOR UPDATE`)[0];
  if (b?.agency) throw new BookingAbort("FORBIDDEN", { reason: "AGENCY_NOT_ENABLED" }); // TRIPS A1.5a3 ▸ เข็มขัด (T1.6 กันที่แถวผลแล้ว) ◂
  if (!b || b.version !== v.expectedVersion || b.departureId !== v.fromDepartureId || !REFUNDABLE_SOLD.has(b.status)) throw new BookingAbort("STATE_CONFLICT");
  // D5 ▸ งวดในตาราง (เรียง seq) ↔ แถว paymentSchedule ของ snapshot (เรียง seq) — seq ของตารางต่อจากของเดิมได้หลังแก้การจอง (replaceTripDuesInTx) ◂
  const schSeqs = (isRec(b.policySnapshot) && Array.isArray(b.policySnapshot.paymentSchedule) ? b.policySnapshot.paymentSchedule : []).map((s) => Number(isRec(s) ? s.seq : NaN)).sort((x, y) => x - y);
  const paidSeqs = new Set((await currentDues(tx, g, v.bookingId)).flatMap((d, i) => (d.status === "PAID" && schSeqs[i] !== undefined ? [schSeqs[i]] : [])));
  const rb = rebaseSnapshotTravel(b.policySnapshot, v.to, c.clock.now, v.balanceDueAt, paidSeqs);
  if (!rb.ok) throw new BookingAbort("VALIDATION", { reason: rb.reason });
  const upd = await tx.$queryRaw<{ version: number }[]>`
    UPDATE "TripBooking" SET "version" = "version" + 1, "departureId" = ${v.to.id}, "travelDate" = ${v.to.localDate}::date, "policySnapshot" = ${JSON.stringify(rb.snap)}::jsonb, "updatedAt" = now(),
      "checkedInPax" = 0, "checkinAt" = NULL, "checkinEpoch" = "checkinEpoch" + 1 -- TRIPS T1.5 MJ-1 ▸ ย้ายรอบ ⇒ ค่าเช็กอินของรอบเก่าไม่ติดไป · คิวเก่า (epoch เดิม) ⇒ STALE_EPOCH ◂
    WHERE "id" = ${v.bookingId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "version" = ${v.expectedVersion} RETURNING "version"`;
  const nv = upd[0]?.version;
  if (nv === undefined) throw new BookingAbort("STATE_CONFLICT");
  await tx.$queryRaw`
    UPDATE "TripBookingItem" SET "departureId" = ${v.to.id}, "updatedAt" = now()
    WHERE "bookingId" = ${v.bookingId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "active" AND "departureId" = ${v.fromDepartureId} RETURNING "id"`;
  await retimeTripDuesInTx(tx, g, v.bookingId, rb.snap, c.clock.now);
  const sha = sha256hex(JSON.stringify(isRec(b.policySnapshot) && "booker" in b.policySnapshot ? { ...b.policySnapshot, booker: undefined } : b.policySnapshot)); // แฮชแบบเดียวกับ change (ตัด booker · W1.2b)
  return { version: nv, status: b.status, dueAt: rb.dueAt.toISOString(), snapshotSha256Before: sha };
}

// ═══════════════════════ consumer ของ trips.booking.expired (ใบสั่ง §11 ข้อ 6) ═══════════════════════
/** การจองหมดเวลาโดยตัวกวาด T0.4 ⇒ คืนสิทธิ์โค้ดส่วนลดในธุรกรรมใหม่ (ซ้ำ = ไม่ลดอีก · การจองไม่ EXPIRED ⇒ ไม่ทำอะไร) — รับ {tenantId, unitId, bookingId} หรือ event outbox */
export async function onTripBookingExpired(input: unknown): Promise<SellResult<{ released: number }>> {
  return safely("onTripBookingExpired", input, async () => {
    const raw = isRec(input) && isRec(input.payload) ? { tenantId: input.tenantId, unitId: input.payload.unitId ?? input.unitId, bookingId: input.payload.bookingId } : input;
    const p = expiredEventSchema.safeParse(raw);
    if (!p.success) return invalidInput(p.error);
    const v = p.data;
    const g = await gateOf(v);
    if (!g) return NF();
    const b = await readBooking(unitDb(g), g, v.bookingId);
    if (!b) return NF();
    if (b.status !== "EXPIRED") return { ok: true, value: { released: 0 } };
    const sc: SellCtx = { tenantId: g.tenantId, unitId: g.unitId, channel: "WEB", actor: { kind: "SYSTEM", job: "trips.booking.expired" }, now: new Date() };
    const r = await runBooking(g, async (tx) => {
      // TRIPS W1.4b ▸ ล็อกการจอง (2b) แล้วตรวจ EXPIRED ใต้ล็อกก่อนคืนโค้ด — ร้านฟื้นการจองไปก่อน (late-payment.ts) ⇒ ไม่คืน (C-W14b-10) ◂
      const lk = await tx.$queryRaw<{ status: string }[]>`SELECT "status" FROM "TripBooking" WHERE "id" = ${b.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} FOR UPDATE`;
      if (lk[0]?.status !== "EXPIRED") return 0;
      const rel = await releasePromoInTx(tx, sc, { bookingId: b.id });
      return rel.ok ? rel.value.released : 0;
    });
    return r.ok ? { ok: true, value: { released: r.value } } : r;
  });
}
// ── /T0.6 booking ──

// TRIPS T0.7 ▸ ตัวห่อของ T0.6 ที่บริการเงิน (money.ts · refund.ts) ใช้ร่วม — safely (ผลมีชื่อ · ข้อผิดพลาดอื่น ⇒ BUSY UNEXPECTED + log ตัดข้อความ) ·
//   runBooking (40P01 ลองใหม่ · unique ชน ⇒ ลองใหม่/IDEMPOTENCY_CONFLICT) — ไม่ส่งออกทาง trips/index.ts ◂
export const tripsSafely = safely;
export const runTripsTx = runBooking;
