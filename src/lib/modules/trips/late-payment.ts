// ─────────────────────────────────────────────────────────────
// trips/late-payment.ts — ร้านรับเงินที่ลูกค้าโอนหลังถือที่หมดเวลา (RUN TRIPS W1.4b1 · ใบสั่ง ledger/trips-briefs/W1.4b.md §3–§12 · มติ P1–P12 Q-R1)
//   acceptLatePayment — ธุรกรรมเดียว ตัดสินใต้ล็อก (สินค้า → รอบ) ด้วยเพรดิเคตเดียวกับตัวถือ (P8): ฟื้นการจองเดิม (EXPIRED → HOLD → PART_PAID/PAID)
//     หรือบันทึกใบรับไม่ผูกงวด + คำขอคืนเต็มป้าย LATE_PAYMENT (QUOTED เสมอ · P6) · quoteLatePayment (อ่าน) · lateStateOf (ให้หน้า/จอ b2)
// 🔴 ลำดับล็อก (D.5): 0 advisory เลขอ้างอิงของร้าน → 0 pay:<booking> → สินค้า FOR SHARE → 1a รอบ → [รอบเตียง: 1c เตียงเดิม (L1.4a3)] → [ฟื้น: (เตียง FREE→HELD) 2a INSERT/CAS hold] → 2b การจอง → [โค้ด] → 2d → [2b′ คำขอ] → 2h
// 🔴 สิทธิ์ตรวจในบริการจาก membership สด (gateAll ของ T1.6a1) · เงินสตางค์จำนวนเต็ม · payload/audit ไม่มีข้อมูลบุคคล (เลขอ้างอิงอยู่ใน audit เท่านั้น)
// ─────────────────────────────────────────────────────────────
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import { BookingAbort, runTripsTx, transitionBookingInTx } from "./booking";
import { contactKeyOf, seatsOfSnapshot, type SnapshotShape } from "./booking-core";
import { berthReviveFactsTx, blockOf, CapacityAbort, convertHoldForBookingInTx, departurePolicyOf, holdBerthsForBasketInTx, insertHoldInTx, lockDepartureWithPlan, parseCtx, readDepartureTx, readDepartureWithPlanTx, reserveInTx, type BerthDepRow, type CapacityPolicies, type Ctx, type DeparturePolicy, type Gate as CGate, type Tx } from "./capacity";
import { publicLeftOf } from "./capacity-core";
import { loadCapacityPolicies } from "./capacity-service";
import { gateAll, type CancelFail } from "./cancel-departure";
import { dueNowOf, lateDecisionOf, LATE_PAYMENT_JOB, LATE_PAYMENT_PATH, type LateOutcome, type LateReason } from "./late-payment-core";
import { currentDues, departureCancelKindOf, emitMoney, graceHoursOf, LATE_RECEIPT_PREFIX, lockLateRefInTx, lockMoneyBookingInTx, lockMoneyKey, moneyBookingGate, moneySellCtx, payableOfSnapshot, readMoneyBooking, receiveInTx, referenceUsedOf, slipGate, slipUsedOf, writeLateReceiptInTx, type MoneyBooking, type PayInput } from "./money";
import { MONEY_REFERENCE, dueDraftsFromSnapshot, lateSplitOf, receiptVatCtxOf, type DueDraft, type ReceiptVatCtx } from "./money-core";
import { PricingAbort, tripLocalYmd } from "./pricing-core";
import { assertProductSellableInTx, TripProductNotSellableError } from "./products";
import { redeemPromoInTx } from "./promo";
import { fileRefundRequestInTx, withdrawRefundInTx } from "./refund";
import { auditTx, type Gate, type TripCtx, type TripOpts } from "./resources";

const INT4 = 2_147_483_647;
const sha256hex = (s: string) => createHash("sha256").update(s).digest("hex");
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const PERMS = ["trips.payment.record", "trips.booking.create"] as const;
const BANK_TENDERS: ReadonlySet<string> = new Set(["TRANSFER", "PROMPTPAY"]);
const ALIVE = ["HOLD", "PENDING", "CONFIRMED", "PART_PAID", "PAID"];
const OPEN_REFUND = ["REQUESTED", "QUOTED", "APPROVED", "EXECUTING", "FAILED"];
/** ข้อความในคำขอคืนเงิน/การถอนของทางนี้ (แสดงผล · ไม่ใช่ค่าธุรกิจ) */
const REFUND_REASON = "รับเงินที่โอนหลังถือที่หมดเวลา — คืนเงินเต็มจำนวน";
const WITHDRAW_REASON = "รับเงินที่โอนหลังหมดเวลาเพิ่ม — ยื่นคำขอใหม่ด้วยยอดใหม่";
const SYSTEM_ACTOR = { kind: "SYSTEM" as const, job: LATE_PAYMENT_JOB };

export type LateFail = CancelFail;
const MESSAGES: Record<string, string> = {
  NOT_FOUND: "ไม่พบรายการ",
  FORBIDDEN: "ไม่มีสิทธิ์ทำรายการนี้",
  VALIDATION: "ข้อมูลไม่ถูกต้อง",
  STATE_CONFLICT: "ข้อมูลเปลี่ยนไปแล้ว — โหลดหน้าใหม่แล้วลองอีกครั้ง",
  IDEMPOTENCY_CONFLICT: "คำขอนี้ถูกใช้กับข้อมูลอื่นไปแล้ว",
  CURRENCY_NOT_ALLOWED: "รับเงินทางนี้ได้เฉพาะการจองสกุลบาท",
  BUSY: "ระบบกำลังทำรายการเดียวกันอยู่ ลองใหม่อีกครั้ง",
};
const REASON_TH: Record<string, string> = {
  NOT_EXPIRED: "การจองนี้ยังไม่ถูกปิดเป็นหมดเวลา ลองใหม่ในหนึ่งนาที",
  REFERENCE_ALREADY_USED: "เลขอ้างอิงนี้ถูกบันทึกในร้านแล้ว",
  SIBLING_BOOKING: "ลูกค้ามีการจองใหม่ในรอบเดียวกัน — ตรวจก่อนว่าไม่ได้จ่ายซ้ำ",
  BOOKER_PURGED: "ข้อมูลผู้จองของการจองนี้ถูกลบแล้ว",
  TENDER_NOT_ALLOWED: "รับได้เฉพาะเงินโอน/พร้อมเพย์",
};
const fail = (code: string, reason?: string, extra?: Record<string, unknown>): LateFail => ({
  ok: false,
  code,
  message: (reason && REASON_TH[reason]) || MESSAGES[code] || MESSAGES.VALIDATION,
  ...(reason || extra ? { details: { ...(reason ? { reason } : {}), ...(extra ?? {}) } } : {}),
});
const fromSell = (f: { code: string; messageTh?: string; details?: Record<string, unknown> }): LateFail => ({ ok: false, code: f.code, message: f.messageTh ?? MESSAGES[f.code] ?? MESSAGES.VALIDATION, ...(f.details ? { details: f.details } : {}) });
const isFail = (x: unknown): x is LateFail => isRec(x) && x.ok === false;

const acceptInput = z.strictObject({
  unitId: z.string().trim().min(1).max(128),
  bookingId: z.string().trim().min(1).max(128),
  expectedVersion: z.number().int().min(0).max(INT4),
  amountSatang: z.number().int().min(1).max(INT4),
  tender: z.string().min(1).max(16),
  reference: MONEY_REFERENCE.transform((x) => x.trim()).pipe(z.string().min(1)), // R4-4 ค่าหลัง trim ต้องไม่ว่าง · เก็บ/เทียบ/คีย์ล็อกด้วยค่านี้
  slipId: z.string().trim().min(1).max(128).optional(),
  confirmSibling: z.boolean().optional(),
  idempotencyKey: z.string().regex(/^[A-Za-z0-9_-]{8,90}$/),
});
const quoteInput = z.strictObject({ unitId: z.string().trim().min(1).max(128), bookingId: z.string().trim().min(1).max(128), amountSatang: z.number().int().min(1).max(INT4).optional() });

export type LatePaymentValue = {
  bookingId: string;
  outcome: LateOutcome;
  reason: LateReason | null;
  status: string;
  version: number;
  paidSatang: number;
  outstandingSatang: number;
  refundRequestId: string | null;
  refundSatang: number;
  replayed: boolean;
};
export type LateQuoteValue = {
  bookingId: string;
  version: number;
  dueNowSatang: number;
  graceHours: number;
  payableSatang: number;
  outstandingSatang: number;
  seats: number;
  seatsLeftNow: number;
  predicted: { outcome: LateOutcome; reason: LateReason | null };
  sibling: { code: string } | null;
  openRequest: { id: string; status: string; amountSatang: number } | null;
};
export type LateStateValue = { paidSatang: number; refundedSatang: number; hadLateRequest: boolean; refund: { status: string; amountSatang: number } | null };

// ═══════════════════════ ข้อเท็จจริง (ใช้ร่วม: ใต้ล็อกในธุรกรรม · อ่านอย่างเดียวใน quote) ═══════════════════════
type PromoPlan = { ok: boolean; reopen: { ruleId: string; discountSatang: number; contactKey: string }[] };
/**
 * โค้ดส่วนลด (§5.5): ไม่มี redemption RELEASED ⇒ ใช้ได้ (ACTIVE คงไว้) · RELEASED ⇒ กุญแจติดต่อจากผู้จองที่ snapshot (contactKeyOf ตัวเดียวกับการยืนยัน ·
 * ป้ายลบ/ร้านเลือก Party/ไม่มีเบอร์-อีเมล ⇒ null ⇒ ใช้ไม่ได้) ต้องแฮชตรงกับของ redemption เดิม (สูตร promo.ts contactHash) + กฎยัง active · ไม่ถึงเพดาน · ในช่วงวัน · perContact
 */
async function promoPlanOf(db: Tx, g: CGate, b: MoneyBooking, now: Date): Promise<PromoPlan> {
  const reds = await db.$queryRaw<{ ruleId: string; status: string; contactKeyHash: string; discountSatang: number }[]>`
    SELECT "ruleId", "status", "contactKeyHash", "discountSatang" FROM "TripPromoRedemption" WHERE "bookingId" = ${b.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} ORDER BY "ruleId"`;
  const released = reds.filter((r) => r.status === "RELEASED");
  if (!released.length) return { ok: true, reopen: [] };
  const bk = isRec(b.policySnapshot) && isRec(b.policySnapshot.booker) && b.policySnapshot.booker.erased !== true ? b.policySnapshot.booker : null;
  const key = bk ? contactKeyOf({ phone: typeof bk.phone === "string" ? bk.phone : undefined, email: typeof bk.email === "string" ? bk.email : undefined }) : null;
  if (!key) return { ok: false, reopen: [] };
  const hash = sha256hex(`${g.tenantId}:${key.trim().toLowerCase()}`);
  const today = tripLocalYmd(g.tz, now);
  const reopen: PromoPlan["reopen"] = [];
  for (const r of released) {
    if (r.contactKeyHash !== hash) return { ok: false, reopen: [] };
    const rule = (await db.$queryRaw<{ active: boolean; kind: string; usedCount: number; maxUses: number | null; perContact: number | null; validFrom: string | null; validTo: string | null }[]>`
      SELECT "active", "kind", "usedCount", LEAST(("params"->>'maxUses')::bigint, 2147483647)::int AS "maxUses", LEAST(("params"->>'perContact')::bigint, 2147483647)::int AS "perContact",
        "params"->>'validFrom' AS "validFrom", "params"->>'validTo' AS "validTo"
      FROM "TripPriceRule" WHERE "id" = ${r.ruleId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`)[0];
    if (!rule || !rule.active || rule.kind !== "PROMO_CODE" || (rule.maxUses !== null && rule.usedCount >= rule.maxUses)) return { ok: false, reopen: [] };
    if ((rule.validTo !== null && rule.validTo < today) || (rule.validFrom !== null && rule.validFrom > today)) return { ok: false, reopen: [] };
    if (rule.perContact !== null) {
      const n = (await db.$queryRaw<{ n: number }[]>`
        SELECT count(*)::int AS "n" FROM "TripPromoRedemption" WHERE "ruleId" = ${r.ruleId} AND "contactKeyHash" = ${hash} AND "status" = 'ACTIVE' AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`)[0];
      if ((n?.n ?? 0) >= rule.perContact) return { ok: false, reopen: [] };
    }
    reopen.push({ ruleId: r.ruleId, discountSatang: Number(r.discountSatang), contactKey: key });
  }
  return { ok: true, reopen };
}
type Snap = { drafts: DueDraft[]; vatCtx: ReceiptVatCtx; payable: number; grace: number; seats: number };
function snapOf(b: MoneyBooking): Snap | null {
  const drafts = dueDraftsFromSnapshot(b.policySnapshot);
  const vatCtx = receiptVatCtxOf(b.policySnapshot);
  const payable = payableOfSnapshot(b.policySnapshot);
  if (!drafts.ok || !vatCtx || payable === null) return null;
  return { drafts: drafts.value, vatCtx, payable, grace: graceHoursOf(b.policySnapshot) ?? 0, seats: seatsOfSnapshot(b.policySnapshot as SnapshotShape) };
}
/** TRIPS L1.4a3 ▸ ข้อเท็จจริงเตียงเดิม (รอบเตียงเท่านั้น · §5.2): berthReviveFactsTx + ชุด unitIds ของ hold ล่าสุดของการจอง ◂ */
type BerthFacts = { reviveable: boolean; free: boolean; cabinTypeId: string | null; unitIds: string[] };
/** hold ล่าสุดของการจอง (ตัวเดียวกับ rowGate) ⇒ unitIds (คงหลังหมดเวลา) → ข้อเท็จจริงเตียงเดิม · lock ⇒ 1c (ผู้เรียกถือ 1a แล้ว) · เรียกเฉพาะรอบเตียง (A3-m1) */
async function berthFactsOf(db: Tx, g: CGate, bookingId: string, d: BerthDepRow, lock: boolean): Promise<BerthFacts> {
  const h = (await db.$queryRaw<{ unitIds: string[] | null }[]>`
    SELECT "unitIds" FROM "TripHold" WHERE "bookingId" = ${bookingId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} ORDER BY "createdAt" DESC, "id" DESC LIMIT 1`)[0];
  const unitIds = [...(h?.unitIds ?? [])];
  return { ...(await berthReviveFactsTx(db, g, d, unitIds, { lock })), unitIds };
}
/** ตัดสิน D1–D8 จากแถวที่อ่าน (ในธุรกรรม = ใต้ล็อกสินค้า + รอบ) — ไม่ throw · L1.4a3: bf (รอบเตียง) แปลง sellable/publicLeft ก่อนเข้า lateDecisionOf (ไม่แก้ core) */
async function decideOf(db: Tx, g: CGate, b: MoneyBooking, d: BerthDepRow, sellable: boolean, policy: DeparturePolicy, s: Snap, amount: number, now: Date, bf?: BerthFacts) {
  const hadLate = (await db.$queryRaw<{ x: number }[]>`
    SELECT 1 AS "x" FROM "TripRefundRequest" WHERE "bookingId" = ${b.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "computed"->>'path' = ${LATE_PAYMENT_PATH} LIMIT 1`).length > 0;
  const dues = await currentDues(db, g, b.id);
  const dueNow = dueNowOf(dues.length ? dues : s.drafts.map((x) => ({ status: "OPEN", amountSatang: x.amountSatang, paidSatang: 0, dueAt: x.dueAt })), now, s.grace) ?? INT4;
  // D5 + เงื่อนไขของ D.1(1) holdSeatsSql: คอลัมน์ cutoffAt เลยแล้ว ⇒ CUTOFF (ตัดสินแล้วถือต้องไม่ล้ม · P8)
  const block = blockOf(d, policy, g.tz, "COUNTER", now, false) ?? (d.cutoffAt && new Date(d.cutoffAt).getTime() <= now.getTime() ? "CUTOFF" : null);
  // L1.4a3 §5.2: ฟื้นได้ = ผังไม่เปลี่ยนรุ่นตั้งแต่คิดราคา (A3-m2) ∧ ชุดเดิมเหมาเคบิน ∧ |unitIds| = ที่นั่งของ snapshot · publicLeft = เตียงเดิมว่างครบ (s.seats) / ไม่ครบ (0 ⇒ SOLD_OUT · A3-m4)
  //   r1 m1: + ตัวนับของรอบต้องรับได้ (เพรดิเคตเดียวกับ holdBerthCountersSql · P8) — ตัวนับเพี้ยน ⇒ REFUND SOLD_OUT (บันทึกเงินได้) ไม่ใช่ INTEGRITY
  const snapPlan = isRec(b.policySnapshot) ? (b.policySnapshot.deckPlanVersionId ?? null) : null;
  const revive = !bf || (bf.reviveable && snapPlan === d.deckPlanVersionId && bf.unitIds.length === s.seats);
  const facts = { clean: b.paidSatang === 0 && b.refundedSatang === 0 && !hadLate, amountSatang: amount, payableSatang: s.payable, sellable: sellable && revive, cancelKind: await departureCancelKindOf(db, g, d.id), block, depStatus: d.status, publicLeft: bf ? (bf.free && publicLeftOf(d) >= s.seats ? s.seats : 0) : publicLeftOf(d), seats: s.seats, dueNowSatang: dueNow };
  // D8 อ่านเฉพาะเมื่อ D1–D7 ผ่าน (ลำดับตาราง)
  const pre = lateDecisionOf({ ...facts, promoOk: true });
  const promo = pre.ok && pre.outcome === "REVIVED" ? await promoPlanOf(db, g, b, now) : { ok: true, reopen: [] };
  const decision = lateDecisionOf({ ...facts, promoOk: promo.ok });
  return { decision, dueNow, promo, publicLeft: facts.publicLeft };
}
async function sellableOf(db: Tx, g: CGate, d: { productId: string; optionId: string | null }): Promise<boolean> {
  try {
    await assertProductSellableInTx(db, { tenantId: g.tenantId, unitId: g.unitId, productId: d.productId, optionId: d.optionId }, { forSale: true }); // S1.1a1 ถือซ้ำ · FOR SHARE (ตัวเดียวกับ productGateInTx · พนักงานถือ DRAFT ได้)
    return true;
  } catch (e) {
    if (e instanceof TripProductNotSellableError) return false;
    throw e;
  }
}
async function siblingOf(db: Tx, g: CGate, bookingId: string): Promise<string | null> {
  const rows = await db.$queryRaw<{ code: string }[]>`
    SELECT s."code" FROM "TripBooking" s JOIN "TripBooking" b ON b."id" = ${bookingId} AND b."tenantId" = s."tenantId" AND b."unitId" = s."unitId"
    WHERE s."tenantId" = ${g.tenantId} AND s."unitId" = ${g.unitId} AND s."departureId" = b."departureId" AND s."bookerPartyId" = b."bookerPartyId" AND s."id" <> b."id"
      AND s."createdAt" > b."createdAt" AND s."status" = ANY(${ALIVE}::text[]) ORDER BY s."createdAt", s."id" LIMIT 1`;
  return rows[0]?.code ?? null;
}
/** ขั้น G ที่ตรวจจากแถว (G4–G8) — ตรวจนอก tx แล้วตรวจซ้ำใต้ล็อก 2b */
async function rowGate(db: Tx, g: CGate, b: MoneyBooking, expectedVersion: number | null): Promise<LateFail | null> {
  const mg = moneyBookingGate(b);
  if (mg) return fromSell(mg);
  if (b.status !== "EXPIRED") return fail("STATE_CONFLICT", "NOT_EXPIRED", { status: b.status });
  const h = (await db.$queryRaw<{ purpose: string }[]>`
    SELECT "purpose" FROM "TripHold" WHERE "bookingId" = ${b.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} ORDER BY "createdAt" DESC, "id" DESC LIMIT 1`)[0];
  if (h?.purpose !== "PAYMENT") return fail("VALIDATION", "NOT_LATE_PAYMENT_CASE");
  if (b.piiPurgedAt !== null) return fail("STATE_CONFLICT", "BOOKER_PURGED");
  if (expectedVersion !== null && b.version !== expectedVersion) return fail("STATE_CONFLICT");
  return null;
}
type Entered = { g: Gate; cg: CGate; db: Tx; b: MoneyBooking; now: Date; staff: Ctx };
async function enter(ctx: TripCtx, input: unknown, opts: TripOpts | undefined): Promise<Entered | LateFail> {
  if (!isRec(ctx) || typeof ctx.tenantId !== "string" || typeof ctx.actorUserId !== "string" || !ctx.actorUserId) return fail("FORBIDDEN");
  const g = await gateAll(ctx, isRec(input) ? input.unitId : undefined, PERMS);
  if ("ok" in g) return g;
  const now = opts?.now ?? new Date();
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) return fail("VALIDATION", undefined, { fields: ["now"] });
  const pc = parseCtx({ tenantId: g.tenantId, unitId: g.unitId, channel: "COUNTER", actor: { kind: "STAFF", userId: ctx.actorUserId }, now });
  if (!pc.ok) return fromSell(pc);
  const cg: CGate = { tenantId: g.tenantId, unitId: g.unitId, tz: g.tz };
  const db = tenantDb({ tenantId: g.tenantId, unitId: g.unitId }) as unknown as Tx;
  const b = isRec(input) && typeof input.bookingId === "string" ? await readMoneyBooking(db, cg, input.bookingId) : null;
  if (!b) return isRec(input) && typeof input.bookingId === "string" ? fail("NOT_FOUND") : fail("VALIDATION", undefined, { fields: ["bookingId"] });
  return { g, cg, db, b, now, staff: pc.c };
}
async function policyOf(c: Ctx, cg: CGate, departureId: string): Promise<{ policies: CapacityPolicies; policy: DeparturePolicy } | LateFail> {
  const pol = await loadCapacityPolicies(moneySellCtx(c), { departureIds: [departureId] });
  if (!pol.ok) return fromSell(pol);
  const policy = departurePolicyOf(pol.value, cg, departureId);
  return policy ? { policies: pol.value, policy } : fail("VALIDATION", "POLICIES_REQUIRED");
}

// ═══════════════════════ §6.1 รับเงินหลังหมดเวลา ═══════════════════════
type TxOut = { replay: Record<string, unknown> } | { value: LatePaymentValue };
/**
 * ร้านรับเงินที่ลูกค้าโอนหลังถือที่หมดเวลา (§6.1): สิทธิ์ payment.record ∧ booking.create · โอน/พร้อมเพย์ + เลขอ้างอิงบังคับ (ไม่ซ้ำทั้งร้าน) ·
 * ผล REVIVED (การจองเดิมเดินต่อ) หรือ REFUND (ใบรับ dueId null + คำขอคืนเต็ม QUOTED) · คีย์เดิมเนื้อหาเดิม ⇒ ผลตามสถานะปัจจุบัน
 */
export async function acceptLatePayment(ctx: TripCtx, input: unknown, opts?: TripOpts): Promise<{ ok: true; value: LatePaymentValue } | LateFail> {
  const e = await enter(ctx, input, opts);
  if (isFail(e)) return e;
  const { g, cg, db, b, now, staff } = e;
  const p = acceptInput.safeParse(input);
  if (!p.success) return fail("VALIDATION", undefined, { fields: [...new Set(p.error.issues.map((i) => i.path.join(".")))].slice(0, 8) });
  const v = p.data;
  if (!BANK_TENDERS.has(v.tender)) return fail("VALIDATION", "TENDER_NOT_ALLOWED");
  const sha = sha256hex(`late:${g.unitId}:${b.id}:${v.idempotencyKey}`);
  const sha40 = sha.slice(0, 40);
  const bodyHash = sha256hex(JSON.stringify(["trips.late.v1", b.id, v.expectedVersion, v.amountSatang, v.tender, v.reference, v.slipId ?? null, v.confirmSibling === true]));
  const auditOf = async (dbx: Tx) => (await dbx.$queryRaw<{ after: unknown }[]>`
    SELECT "after" FROM "AuditLog" WHERE "tenantId" = ${g.tenantId} AND "action" = 'trips.booking.late_payment' AND "targetId" = ${b.id} AND "after"->>'idemKeyHash' = ${sha} LIMIT 1`)[0]?.after;
  const replay = async (a: unknown): Promise<{ ok: true; value: LatePaymentValue } | LateFail> => {
    if (!isRec(a) || a.bodyHash !== bodyHash) return fail("IDEMPOTENCY_CONFLICT");
    const cur = await readMoneyBooking(db, cg, b.id);
    if (!cur) return fail("NOT_FOUND");
    const open = a.outcome === "REFUND" ? (await db.$queryRaw<{ id: string; amountSatang: number }[]>`
      SELECT "id", "amountSatang" FROM "TripRefundRequest" WHERE "bookingId" = ${b.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" IN ('QUOTED', 'APPROVED')
        AND "computed"->>'path' = ${LATE_PAYMENT_PATH} ORDER BY "createdAt" DESC, "id" DESC LIMIT 1`)[0] : undefined;
    if (a.outcome === "REFUND" && !open) return fail("STATE_CONFLICT", "REFUND_REQUEST_CLOSED");
    const payable = payableOfSnapshot(cur.policySnapshot) ?? 0;
    return { ok: true, value: { bookingId: b.id, outcome: a.outcome === "REVIVED" ? "REVIVED" : "REFUND", reason: typeof a.reason === "string" ? (a.reason as LateReason) : null, status: cur.status, version: cur.version, paidSatang: cur.paidSatang,
      outstandingSatang: a.outcome === "REVIVED" ? Math.max(0, payable - cur.paidSatang) : 0, refundRequestId: open?.id ?? null, refundSatang: Number(open?.amountSatang ?? 0), replayed: true } };
  };
  const prior = await auditOf(db);
  if (prior) return replay(prior);
  // ขั้น G นอก tx (อ่านไม่ล็อก) — ตรวจซ้ำใต้ล็อก
  const rg = await rowGate(db, cg, b, v.expectedVersion);
  if (rg) return rg;
  if (await referenceUsedOf(db, g.tenantId, v.reference)) return fail("IDEMPOTENCY_CONFLICT", "REFERENCE_ALREADY_USED");
  const pay: PayInput = { bookingId: b.id, amountSatang: v.amountSatang, tender: v.tender as PayInput["tender"], idempotencyKey: v.idempotencyKey, reference: v.reference, ...(v.slipId ? { slipId: v.slipId } : {}) };
  if (v.slipId) {
    const sg = await slipGate(db, cg, pay);
    if (sg) return fromSell(sg);
    if (await slipUsedOf(db, g.tenantId, v.slipId)) return fail("IDEMPOTENCY_CONFLICT", "SLIP_ALREADY_USED");
  }
  const sib = await siblingOf(db, cg, b.id);
  if (sib && v.confirmSibling !== true) return fail("STATE_CONFLICT", "SIBLING_BOOKING", { siblingCode: sib });
  const s = snapOf(b);
  if (!s) return fail("VALIDATION", "SNAPSHOT_INVALID");
  const pol = await policyOf(staff, cg, b.departureId);
  if (isFail(pol)) return pol;
  const sys = parseCtx({ tenantId: g.tenantId, unitId: g.unitId, channel: "COUNTER", actor: SYSTEM_ACTOR, now });
  if (!sys.ok) return fromSell(sys);
  const sc = moneySellCtx(staff);
  const base = `${LATE_RECEIPT_PREFIX}${sha40}`;
  const abort = (code: Parameters<typeof sellAbort>[0], reason?: string, extra?: Record<string, unknown>): never => sellAbort(code, reason, extra);

  const r = await runTripsTx(cg, async (tx): Promise<TxOut> => {
    // 0: เลขอ้างอิงของร้าน (กันสองการจองใช้เลขเดียวกันพร้อมกัน) → pay:<booking> (ตัวเดียวกับ payTx)
    await lockLateRefInTx(tx, g.tenantId, v.reference); // ชั้นก่อน 0 — ไม่มีทางได้ล็อกนี้หลัง pay:<booking>
    await lockMoneyKey(tx, "pay", b.id);
    const again = await auditOf(tx);
    if (again) return { replay: again as Record<string, unknown> };
    if (await referenceUsedOf(tx, g.tenantId, v.reference)) abort("IDEMPOTENCY_CONFLICT", "REFERENCE_ALREADY_USED");
    if (v.slipId && (await slipUsedOf(tx, g.tenantId, v.slipId))) abort("IDEMPOTENCY_CONFLICT", "SLIP_ALREADY_USED"); // R4-3 ใต้ pay:<booking>
    const pre = await readMoneyBooking(tx, cg, b.id);
    if (!pre) return abort("NOT_FOUND");
    const d0 = await readDepartureTx(tx, cg, pre.departureId);
    if (!d0) return abort("NOT_FOUND");
    const sellable = await sellableOf(tx, cg, d0); // สินค้า FOR SHARE (ก่อนรอบ · D.5)
    const d = await lockDepartureWithPlan(tx, cg, d0.id); // 1a (+ ผังเรือ ในคำสั่งเดิม)
    if (!d) return abort("NOT_FOUND");
    // TRIPS L1.4a3 ▸ §5.2 (แทน MJ-4 ของ a1a): รอบเตียง ⇒ 1c เตียงเดิม (ทั้งเคบินที่แตะ) ก่อนตัดสิน — ตัดสินกับถือจริงใต้ 1a + 1c ชุดเดียวกัน (P8) ◂
    const bf = d.deckPlanVersionId ? await berthFactsOf(tx, cg, pre.id, d, true) : undefined;
    const dec = await decideOf(tx, cg, pre, d, sellable, pol.policy, s, v.amountSatang, now, bf);
    if (!dec.decision.ok) return abort("VALIDATION", "SNAPSHOT_INVALID");
    const { outcome, reason } = dec.decision as Extract<typeof dec.decision, { ok: true }>;
    let holdId: string | null = null;
    if (outcome === "REVIVED") {
      // 2a: ถือแบบพนักงาน (STAFF/COUNTER · ไม่นับเพดานลูกค้า) แปลงเป็นขายทันที — ตัดสินแล้วถือล้ม = ข้อมูลไม่คงที่ ⇒ INTEGRITY ทั้งก้อน (P8)
      try {
        // L1.4a3: รอบเตียง ⇒ ถือชุดเตียงเดิมแบบเหมา (1a/1c ซ้ำของ tx เดียว = ไม่รอ · FREE→HELD + held+n) แล้ว INSERT hold ด้วย id/unitIds เดิม (แบบ REHOLD) · ทัวร์ทางเดิม
        let berth: { holdId: string; unitIds: string[]; cabinTypeId: string | null } | undefined;
        if (bf) {
          const hb = await holdBerthsForBasketInTx(tx, sc, { departureId: d.id, unitIds: bf.unitIds, holdId: `th_${randomBytes(16).toString("hex")}`, mode: "WHOLE", policy: pol.policy, expectCabinTypeId: bf.cabinTypeId });
          if (!hb.ok) throw new CapacityAbort(hb.code, hb.details);
          berth = { holdId: hb.value.holdId, unitIds: bf.unitIds, cabinTypeId: hb.value.cabinTypeId };
        } else await reserveInTx(tx, sc, [{ layer: "1a", table: "TripDeparture", id: d.id, sortKey: d.id }], { op: "HOLD", qtyPublic: s.seats, qtyAllot: 0, policies: pol.policies });
        const h = await insertHoldInTx(tx, sc, { departureId: d.id, qty: s.seats, idempotencyKey: `late_${sha40}`, purpose: "PAYMENT", bookingId: pre.id }, pol.policies, berth);
        if (!h.ok) throw new CapacityAbort(h.code, h.details);
        holdId = h.value.holdId;
        await convertHoldForBookingInTx(tx, sc, { holdId }, pre.id);
      } catch (err) {
        if (err instanceof CapacityAbort) throw new CapacityAbort("STATE_CONFLICT", { reason: "INTEGRITY", cause: err.code }, "LATE_REVIVE_HOLD_FAILED");
        throw err;
      }
    }
    // 2b + ตรวจซ้ำใต้ล็อก
    const lb = await lockMoneyBookingInTx(tx, cg, b.id);
    if (!lb) return abort("NOT_FOUND");
    const lg = await rowGate(tx, cg, lb, v.expectedVersion);
    if (lg) return abort(lg.code as Parameters<typeof sellAbort>[0], String(lg.details?.reason ?? "") || undefined);
    if (lb.departureId !== pre.departureId || (outcome === "REVIVED" && (lb.paidSatang !== 0 || lb.refundedSatang !== 0))) abort("STATE_CONFLICT");
    const sib2 = await siblingOf(tx, cg, lb.id);
    if (sib2 && v.confirmSibling !== true) abort("STATE_CONFLICT", "SIBLING_BOOKING", { siblingCode: sib2 });
    let value: LatePaymentValue;
    let receiptIds: string;
    let withdrawn: string | null = null;
    if (outcome === "REVIVED") {
      const tv = await transitionBookingInTx(tx, sc, { bookingId: lb.id, from: "EXPIRED", to: "HOLD", expectedVersion: lb.version });
      if (!tv.ok) return abort("STATE_CONFLICT");
      for (const x of dec.promo.reopen) {
        try {
          await redeemPromoInTx(tx, sc, { ruleId: x.ruleId, contactKey: x.contactKey, bookingId: lb.id, discountSatang: x.discountSatang }); // เปิดแถวเดิมใต้ล็อกกฎ
        } catch (err) {
          if (err instanceof PricingAbort) abort("BUSY", "PROMO_CHANGED"); // แข่งกับผู้ใช้โค้ด ⇒ ไม่มีเงินถูกบันทึก · กดใหม่ได้ผล PROMO_UNAVAILABLE
          throw err;
        }
      }
      const pv = (await receiveInTx(tx, staff, cg, { ...lb, status: "HOLD", version: tv.value.version }, pay, base, sha, bodyHash, { audit: { late: true } })).value;
      receiptIds = pv.events.map((x) => x.id).join(",");
      value = { bookingId: lb.id, outcome, reason: null, status: pv.status, version: pv.version, paidSatang: pv.paidSatang, outstandingSatang: pv.outstandingSatang, refundRequestId: null, refundSatang: 0, replayed: false };
    } else {
      const open = await tx.$queryRaw<{ id: string; status: string; path: string | null }[]>`
        SELECT "id", "status", "computed"->>'path' AS "path" FROM "TripRefundRequest" WHERE "bookingId" = ${lb.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" = ANY(${OPEN_REFUND}::text[]) ORDER BY "id" FOR UPDATE`;
      for (const q of open) {
        if (q.path !== LATE_PAYMENT_PATH || (q.status !== "QUOTED" && q.status !== "APPROVED")) abort("STATE_CONFLICT", "REFUND_IN_PROGRESS");
        await withdrawRefundInTx(tx, cg, q, WITHDRAW_REASON, SYSTEM_ACTOR);
        withdrawn = q.id;
      }
      const net = (await tx.$queryRaw<{ n: number }[]>`
        SELECT COALESCE(sum(CASE WHEN "kind" = 'RECEIVED' THEN "amountSatang" WHEN "kind" = 'REFUNDED' THEN -"amountSatang" ELSE 0 END), 0)::int AS "n" FROM "TripMoneyEvent"
        WHERE "bookingId" = ${lb.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`)[0]?.n ?? 0;
      const split = lateSplitOf(s.drafts, Number(net), v.amountSatang, s.vatCtx);
      if (!split) return abort("VALIDATION", "SNAPSHOT_INVALID");
      const w = await writeLateReceiptInTx(tx, staff, cg, lb, pay, base, split); // 2d · dueId null · CAS EXPIRED
      receiptIds = w.receiptId;
      const f = await fileRefundRequestInTx(tx, sys.c, cg, { ...lb, paidSatang: w.paidSatang, version: w.version }, {
        reasonKind: "EXTERNAL",
        reason: REFUND_REASON,
        deductions: [],
        deductionsSatang: 0,
        key: `late:${lb.id}:${sha40}`,
        requestHash: sha256hex(JSON.stringify(["trips.late.refund.v1", lb.id, sha40])),
        autoApproveUpTo: 0,
        fullPath: LATE_PAYMENT_PATH,
        late: { reason: reason ?? "LATE_HISTORY" },
      }); // 2b′ · QUOTED เสมอ (กฎกลาง P6)
      if (f.status !== "QUOTED") abort("STATE_CONFLICT", "INTEGRITY");
      value = { bookingId: lb.id, outcome, reason, status: "EXPIRED", version: w.version, paidSatang: w.paidSatang, outstandingSatang: 0, refundRequestId: f.requestId, refundSatang: f.amountSatang, replayed: false };
    }
    // 2h
    await emitMoney(tx, cg, [{
      type: "trips.booking.paid_after_expiry",
      key: `${lb.id}:${sha40}`,
      payload: { bookingId: lb.id, unitId: g.unitId, departureId: lb.departureId, status: value.status, channel: lb.channel, amountSatang: v.amountSatang, outcome, ...(reason ? { reason } : {}), ...(value.refundRequestId ? { refundRequestId: value.refundRequestId } : {}) },
    }]);
    await auditTx(tx, g, "trips.booking.late_payment", "TripBooking", lb.id, {
      outcome, reason, amountSatang: v.amountSatang, tender: v.tender, reference: v.reference, slipId: v.slipId ?? null, receiptIds, holdId, refundRequestId: value.refundRequestId,
      withdrawnRequestId: withdrawn, siblingCode: sib2, version: value.version, idemKeyHash: sha, bodyHash,
    }, { status: lb.status, version: lb.version, paidSatang: lb.paidSatang, refundedSatang: lb.refundedSatang });
    return { value };
  });
  if (!r.ok) {
    if (r.code === "IDEMPOTENCY_CONFLICT" || r.code === "BUSY") {
      const late = await auditOf(db);
      if (late) return replay(late);
    }
    return fromSell(r);
  }
  return "replay" in r.value ? replay(r.value.replay) : { ok: true, value: r.value.value };
}
/** ผลพลาดในธุรกรรม — BookingAbort (runTripsTx แปลงเป็น SellResult · rollback ทั้งก้อน) */
function sellAbort(code: ConstructorParameters<typeof BookingAbort>[0], reason?: string, extra?: Record<string, unknown>): never {
  throw new BookingAbort(code, reason || extra ? { ...(reason ? { reason } : {}), ...(extra ?? {}) } : undefined);
}

// ═══════════════════════ อ่าน (กล่องยืนยันของ b2 · หน้าลูกค้า) ═══════════════════════
/** ผลที่คาด (อ่านไม่ล็อก · ไม่เขียน) — ยอดเริ่ม = dueNow · ขั้น G ไม่ผ่าน ⇒ ผลพลาดรหัสเดียวกับ acceptLatePayment */
export async function quoteLatePayment(ctx: TripCtx, input: unknown, opts?: TripOpts): Promise<{ ok: true; value: LateQuoteValue } | LateFail> {
  const e = await enter(ctx, input, opts);
  if (isFail(e)) return e;
  const { cg, db, b, now, staff } = e;
  const p = quoteInput.safeParse(input);
  if (!p.success) return fail("VALIDATION", undefined, { fields: [...new Set(p.error.issues.map((i) => i.path.join(".")))].slice(0, 8) });
  const rg = await rowGate(db, cg, b, null);
  if (rg) return rg;
  const s = snapOf(b);
  if (!s) return fail("VALIDATION", "SNAPSHOT_INVALID");
  const pol = await policyOf(staff, cg, b.departureId);
  if (isFail(pol)) return pol;
  const d = await readDepartureWithPlanTx(db, cg, b.departureId); // L1.4a1a: อ่านผังในคำสั่งเดิม
  if (!d) return fail("NOT_FOUND");
  const sellable = await sellableOf(db, cg, d);
  const bf = d.deckPlanVersionId ? await berthFactsOf(db, cg, b.id, d, false) : undefined; // L1.4a3: ไม่ล็อก · ชุดเดียวใช้ทั้ง probe และรอบจริง (A3-m5)
  const probe = await decideOf(db, cg, b, d, sellable, pol.policy, s, 1, now, bf);
  const amount = p.data.amountSatang ?? Math.max(1, Math.min(probe.dueNow, INT4));
  const dec = p.data.amountSatang === undefined && amount === 1 ? probe : await decideOf(db, cg, b, d, sellable, pol.policy, s, amount, now, bf);
  if (!dec.decision.ok) return fail("VALIDATION", "SNAPSHOT_INVALID");
  const open = (await db.$queryRaw<{ id: string; status: string; amountSatang: number }[]>`
    SELECT "id", "status", "amountSatang" FROM "TripRefundRequest" WHERE "bookingId" = ${b.id} AND "tenantId" = ${cg.tenantId} AND "unitId" = ${cg.unitId} AND "status" = ANY(${OPEN_REFUND}::text[]) ORDER BY "createdAt" DESC LIMIT 1`)[0];
  const sib = await siblingOf(db, cg, b.id);
  return {
    ok: true,
    value: {
      bookingId: b.id, version: b.version, dueNowSatang: probe.dueNow, graceHours: s.grace, payableSatang: s.payable, outstandingSatang: Math.max(0, s.payable - b.paidSatang), seats: s.seats, seatsLeftNow: Math.max(0, probe.publicLeft),
      predicted: { outcome: dec.decision.outcome as LateOutcome, reason: dec.decision.reason }, sibling: sib ? { code: sib } : null, openRequest: open ? { id: open.id, status: open.status, amountSatang: Number(open.amountSatang) } : null,
    },
  };
}
/** 🔴 ตัวช่วยฝั่งเซิร์ฟเวอร์ (ไม่ตรวจสิทธิ์เอง — ผู้เรียกต้องตรวจสิทธิ์/ร้าน/หน่วยก่อน · R4-6) · สถานะเงินหลังหมดเวลาของการจอง — คำขอป้าย LATE ล่าสุดที่ไม่ถูกถอน · ไม่มี id/เลขอ้างอิง */
export async function lateStateOf(g: { tenantId: string; unitId: string }, bookingId: string): Promise<LateStateValue | null> {
  const db = tenantDb({ tenantId: g.tenantId, unitId: g.unitId }) as unknown as Tx;
  const b = (await db.$queryRaw<{ paidSatang: number; refundedSatang: number }[]>`
    SELECT "paidSatang", "refundedSatang" FROM "TripBooking" WHERE "id" = ${bookingId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`)[0];
  if (!b) return null;
  const reqs = await db.$queryRaw<{ status: string; amountSatang: number }[]>`
    SELECT "status", "amountSatang" FROM "TripRefundRequest" WHERE "bookingId" = ${bookingId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "computed"->>'path' = ${LATE_PAYMENT_PATH}
    ORDER BY "createdAt" DESC, "id" DESC`;
  const cur = reqs.find((x) => x.status !== "WITHDRAWN");
  return { paidSatang: Number(b.paidSatang), refundedSatang: Number(b.refundedSatang), hadLateRequest: reqs.length > 0, refund: cur ? { status: cur.status, amountSatang: Number(cur.amountSatang) } : null };
}
