// ─────────────────────────────────────────────────────────────
// trips/agency-booking.ts — เอเจนซี่ยืนยัน hold ของตัวเองเป็นการจอง (CREDIT · WALLET · PAY_NOW) + ร้านรับยอดส่ง PAY_NOW · RUN TRIPS A1.5a3
// ใบสั่ง ledger/trips-briefs/A1.5.md "A1.5a3 — ใบสรุปปัจจุบัน" + มติต่อท้าย (8 ข้อ) · §1.6 §4.1 §4.4
//
// 🔴 เจ้าของคำสั่ง (§5.1): INSERT "AgentCommission" (ไฟล์นี้ + agency-cancel.ts ของ a4) · SellBasket ของเอเจนซี่ (ผ่าน insertBasket ของ booking.ts) ·
//    สมุดเขียนผ่าน postBookingLedgerInTx (trips/agent-ledger.ts ตัวเขียนเดียว · ctx SYSTEM job agency.confirm) · ไม่ใช้ prisma ดิบ (tenantDb เท่านั้น)
// 🔴 ลำดับล็อกยืนยัน (§4.1): 0 ตะกร้า INSERT ON CONFLICT → 0′ agentGateTx → สินค้า FOR SHARE → 1a รอบ → หยุดขายรายเอเจนซี่ → 1b โควตาของ hold →
//    2a ผูก basket → finalizeCoreInTx (ผู้จอง · เลขจอง · การจอง/บรรทัด · event · ตะกร้า) → แปลงที่นั่ง (1a/1b ถืออยู่แล้ว) → 2e คอมฯ → 2f สมุด → 2h event (audit ของการยืนยัน = ทางเข้าเอเจนซี่ · R-b)
// 🔴 ลำดับล็อกรับยอดส่ง: 0 advisory pay:<bookingId> → อ่านการจอง → convertCoreTx (1a → 1b ภายใน) → 2b CAS HOLD→CONFIRMED → 2e คอมฯ → 2f สมุด → 2h
// 🔴 A13/A14 + ค้างเกินกำหนด + ราคา/ยอด อ่าน ณ prepare (นอก tx) — ค่า ณ prepare คือค่าที่ใช้ (ใบสรุป) · ไม่ลงบัญชี V2 (§3) · ไม่มี any
// 🔴 นาฬิกาในธุรกรรมยืนยัน (r2 m-1): ทุกเงื่อนไขเวลา (hold หมด/ผูก · cutoffAt · หยุดขาย · finalize/แปลง) ใช้นาฬิกาสด = now ของ prepare + เวลาจริงที่ผ่านไป
//    (คิดหลังได้ล็อก 1a) — ไม่ใช้ ctx.now ที่จับไว้ตอน prepare
// 🔴 สัญญาก้อนเตรียม: prepare กับ confirm ต้องอยู่ในคำขอ/โพรเซสเดียวกัน — ก้อนลงทะเบียนในหน่วยความจำ (WeakSet) · สำเนาที่ serialise/ข้ามโพรเซส ⇒
//    VALIDATION PREPARED_REQUIRED · ผู้เรียกต้อง prepare ใหม่ ห้ามเก็บก้อนเตรียมไว้ใช้ภายหลัง
// 🔴 ยืนยันซ้ำ (ตะกร้าคีย์เดิม · duplicated true) คืน creditLeftSatang null และ warning null (ไม่คำนวณซ้ำ) · ข้อความไทยของทุกเหตุมาจาก LEDGER_REASON_TH
// ─────────────────────────────────────────────────────────────
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import { emitOutboxMany } from "@/lib/core/outbox";
import type { SellCtx, SellResult } from "@/lib/core/sellable";
import { resolveSettings } from "@/lib/core/settings";
import { AGENCY_CONFIRM_ENABLED, LEDGER_REASON_TH, chargeEntriesOf, creditDecision, initialAgencyBookingStatus, referenceOk, splitSeatItems, type CreditDecision, type PayMethod } from "./agent-ledger-core";
import { agentOverdueOfTx, postBookingLedgerInTx, referenceSeenTx } from "./agent-ledger";
import { BookingAbort, basketByKey, casStatus, finalizeCoreInTx, insertBasket, lockProductsInTx, prepareCore, seal, type AgencyDecide, type PreparedConfirm } from "./booking";
import { bookingColumnsFromSnapshot, type SnapshotShape } from "./booking-core";
import { CapacityAbort, convertCoreTx, gateOfTx, readDepartureTx, holdRequestHash, parseAgentCtx, parseCtx, sellFail, type Ctx, type Failure, type Gate, type Tx } from "./capacity";
import { gateOf, loadCapacityPolicies, runTx } from "./capacity-service";
import { lockMoneyKey } from "./money";
import { quoteTrips } from "./pricing";
import { agentGateTx, agentStopSellsTx, lockAllotsOfHoldsTx, lockDeparturesInTx } from "./quota";
import { snapshotValue, type TripsBookingSnapshot } from "./snapshot";

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
const fail = (code: Failure["code"], reason?: string, extra: Rec = {}): Failure => sellFail(code, reason ? { reason, ...extra } : undefined, reason ? LEDGER_REASON_TH[reason] : undefined);
/** โยนพร้อมข้อความไทยของเหตุ (r2 m-3) — ผู้เรียกที่จับเองเห็น message/messageTh · ตัวห่อ runTx ถูกเติมข้อความใน withText */
function abort(code: Failure["code"], reason?: string, extra: Rec = {}): never {
  const e = new BookingAbort(code, reason ? { reason, ...extra } : undefined);
  const text = reason ? LEDGER_REASON_TH[reason] : undefined;
  if (text) Object.defineProperty(e, "message", { value: text });
  Object.assign(e, { messageTh: text ?? e.message });
  throw e;
}
/** ผลล้มที่มีเหตุใน LEDGER_REASON_TH ⇒ messageTh เป็นข้อความของเหตุ */
function withText<T>(r: SellResult<T>): SellResult<T> {
  if (r.ok) return r;
  const reason = typeof r.details?.reason === "string" ? r.details.reason : undefined;
  const text = reason ? LEDGER_REASON_TH[reason] : undefined;
  return text ? { ...r, messageTh: text } : r;
}
const SYS_JOB = "agency.confirm";
const sysCtx = (c: Ctx): Ctx => ({ tenantId: c.tenantId, unitId: c.unitId, channel: c.channel, actor: { kind: "SYSTEM", job: SYS_JOB }, clock: c.clock, offerFailures: [] });
const sysSell = (c: Ctx): SellCtx => ({ tenantId: c.tenantId, unitId: c.unitId, channel: c.channel, actor: { kind: "SYSTEM", job: SYS_JOB }, now: c.clock.now });
const sellOf = (c: Ctx): SellCtx => ({ tenantId: c.tenantId, unitId: c.unitId, channel: c.channel, actor: c.actor, now: c.clock.now });
const snapOpt = (s: unknown, key: string): unknown => { try { return snapshotValue(s, "agency", key); } catch { return undefined; } };

// ═══════════════ เตรียม (นอก tx) ═══════════════
const CONFIRM_IN = z.strictObject({
  holdId: z.string().trim().min(1).max(128),
  pax: z.array(z.strictObject({ paxTypeId: z.string().trim().min(1).max(128), qty: z.number().int().min(1).max(500) })).min(1).max(20),
  booker: z.strictObject({ name: z.string().trim().min(1).max(120), phone: z.string().trim().min(1).max(40).optional(), email: z.string().trim().email().max(200).optional() }),
  agentRef: z.string().trim().min(1).max(64).optional(),
  actualSaleSatang: z.number().int().min(0).max(2_147_483_647).optional(),
  expectedRemitSatang: z.number().int().min(0).max(2_147_483_647),
  idempotencyKey: z.string().regex(/^[A-Za-z0-9_:.-]{8,100}$/),
});
type Money = { payable: number; P: number; C: number; Vc: number; W: number; grossUp: boolean; base: number; rateBp: number | null; whtMode: "FLAT" | "M50_1" | "NONE"; whtRateBp: number; whtSatang: number | null };
/** ก้อนที่ prepareAgencyConfirm ออกให้ (แช่แข็ง · ลงทะเบียน) — ผู้เรียกส่งเข้า confirmAgencyHoldInTx ตรง ๆ */
export type PreparedAgency = {
  readonly kind: "trips.agency.confirm.v1";
  readonly ctx: { tenantId: string; unitId: string; channel: string; actor: { kind: "AGENT"; agentAccountId: string; agentUserId: string }; now: Date };
  /** เวลาจริง (ms) ตอน prepare — นาฬิกาสดในธุรกรรม = ctx.now + (Date.now() − wallAt) */
  readonly wallAt: number;
  readonly P: PreparedConfirm;
  readonly holdId: string;
  readonly departureId: string;
  readonly productId: string;
  readonly method: PayMethod;
  readonly limitSatang: number;
  readonly action: "BLOCK_NEW" | "WARN_ONLY";
  readonly overdue: boolean;
  readonly remitSatang: number;
  readonly money: Money;
};
const ISSUED = new WeakSet<object>();
/** duplicated true (ยืนยันซ้ำ) ⇒ creditLeftSatang null · warning null */
export type AgencyConfirmValue = {
  bookingId: string; code: string; status: "CONFIRMED" | "HOLD"; payMethod: PayMethod; remitSatang: number; creditLeftSatang: number | null;
  warning: "CREDIT_LIMIT_EXCEEDED" | "OVERDUE" | null; holdExpiresAt: string | null; duplicated: boolean;
};

/** prepareAgencyConfirm (ctx AGENT · นอก tx): hold ของเอเจนซี่นี้ → ราคา (port เอเจนซี่) → prepareCore (ตัดสินผ่าน decide) → ยอดส่งร้านต้องตรง → แยกบรรทัด → ค่าวงเงิน ณ ตอนนี้ */
export async function prepareAgencyConfirm(ctx: unknown, input: unknown): Promise<SellResult<PreparedAgency>> {
  return withText(await prepareImpl(ctx, input));
}
async function prepareImpl(ctx: unknown, input: unknown): Promise<SellResult<PreparedAgency>> {
  if (!AGENCY_CONFIRM_ENABLED) return fail("FORBIDDEN", "AGENCY_NOT_ENABLED");
  const pa = parseAgentCtx(ctx);
  if (!pa.ok) return pa;
  const { c, agentAccountId, agentUserId } = pa;
  const p = CONFIRM_IN.safeParse(input);
  if (!p.success) return sellFail("VALIDATION", { fields: [...new Set(p.error.issues.map((i) => i.path.join(".")))].slice(0, 5) });
  const v = p.data;
  const g = await gateOf(c);
  if (!g) return sellFail("HOLD_NOT_FOUND");
  const db = tenantDb({ tenantId: c.tenantId, unitId: c.unitId }) as unknown as Tx;
  const h = (await db.$queryRaw<{ id: string; departureId: string; qtyPublic: number; qtyAllot: number; allotmentId: string | null; expiresAt: Date; productId: string; optionId: string | null }[]>`
    SELECT h."id", h."departureId", h."qtyPublic", h."qtyAllot", h."allotmentId", h."expiresAt", d."productId", d."optionId"
    FROM "TripHold" h JOIN "TripDeparture" d ON d."id" = h."departureId" AND d."tenantId" = h."tenantId"
    WHERE h."id" = ${v.holdId} AND h."tenantId" = ${c.tenantId} AND h."unitId" = ${c.unitId} AND h."agentAccountId" = ${agentAccountId}
      AND h."status" = 'ACTIVE' AND h."purpose" = 'AGENT_HOLD' AND h."bookingId" IS NULL AND h."expiresAt" > ${c.clock.iso}::timestamp`)[0];
  if (!h) return sellFail("HOLD_NOT_FOUND");
  const acc = (await db.$queryRaw<{ tierId: string | null }[]>`SELECT "tierId" FROM "AgentAccount" WHERE "id" = ${agentAccountId} AND "tenantId" = ${c.tenantId}`)[0];
  if (!acc) return sellFail("HOLD_NOT_FOUND");
  const approved = (await db.$queryRaw<{ x: number }[]>`SELECT 1 AS "x" FROM "AgentRequest" WHERE "holdId" = ${h.id} AND "tenantId" = ${c.tenantId} AND "agentAccountId" = ${agentAccountId} AND "status" = 'APPROVED' LIMIT 1`).length > 0;
  const sc = sellOf(c);
  const line = { productKind: "TRIP", unitId: c.unitId, productId: h.productId, slotId: h.departureId, ...(h.optionId ? { optionId: h.optionId } : {}), pax: v.pax, extras: [] };
  const quote = { lines: [line] };
  const q0 = await quoteTrips(sc, quote as unknown as Parameters<typeof quoteTrips>[1]);
  if (!q0.ok) return q0;
  const pol = await loadCapacityPolicies(sysSell(c), { departureIds: [h.departureId] }); // ตัวโหลดปฏิเสธผู้กระทำ AGENT — ค่าตั้งของรอบไม่ขึ้นกับผู้กระทำ
  if (!pol.ok) return pol;
  const decide: AgencyDecide = (s, o) => {
    const cm = s.commission;
    if (!cm) return fail("FORBIDDEN", "AGENCY_NOT_ENABLED");
    if (cm.collectMode !== "AGENT_COLLECTS") return fail("FORBIDDEN", "SHOP_COLLECTS_A18");
    const cols = bookingColumnsFromSnapshot(s as unknown as SnapshotShape);
    if (!cols || cols.booking.currency !== "THB") return sellFail("CURRENCY_NOT_ALLOWED");
    if (o.confirmMode === "SHOP_CONFIRMS" && !approved) return sellFail("REQUIRES_APPROVAL");
    const st = initialAgencyBookingStatus(snapOpt(s, "agency.money.paymentMethod"));
    if (!st.ok) return fail("VALIDATION", "PAY_METHOD");
    return { ok: true, status: st.status, payMethod: st.status === "HOLD" ? "PAY_NOW" : (snapOpt(s, "agency.money.paymentMethod") as "CREDIT" | "WALLET") };
  };
  const core = await prepareCore(c, sc, g, { quote, quoteId: q0.value.quoteId, booker: v.booker, pay: { method: "PAY_NOW" } }, undefined, { policies: pol.value, refs: [{ productId: h.productId, optionId: h.optionId }], agency: { decide } });
  if (!core.ok) return core;
  const l0 = core.lines[0];
  if (!l0 || l0.seats !== h.qtyPublic + h.qtyAllot) return fail("VALIDATION", "HOLD_MISMATCH");
  const s = l0.snapshot as TripsBookingSnapshot;
  const cols = bookingColumnsFromSnapshot(s as unknown as SnapshotShape);
  const cm = s.commission;
  if (!cols || !cm) return fail("FORBIDDEN", "AGENCY_NOT_ENABLED");
  if (cols.booking.netToShopSatang !== v.expectedRemitSatang) return sellFail("PRICE_CHANGED", { remitSatang: cols.booking.netToShopSatang });
  const W = cm.wht.whtSatang ?? 0;
  const money: Money = {
    payable: s.totals.payableSatang, P: cols.booking.passThroughSatang, C: cm.commissionSatang, Vc: cm.commissionVatSatang, W, grossUp: cm.wht.grossUp, base: cm.baseSatang, rateBp: cm.rateBp,
    whtMode: cm.wht.mode === "RATE" ? "FLAT" : cm.wht.mode === "PROGRESSIVE_50_1" ? "M50_1" : "NONE", whtRateBp: cm.wht.rateBp ?? 0, whtSatang: cm.wht.mode === "PROGRESSIVE_50_1" ? cm.wht.whtSatang : W,
  };
  const set = await resolveSettings({ tenantId: c.tenantId }, ["agency.money.creditLimit", "agency.money.overLimitAction"], { unitId: c.unitId, agentId: agentAccountId, ...(acc.tierId ? { agentTierId: acc.tierId } : {}) }, c.clock.now);
  const lim = set["agency.money.creditLimit"]?.value;
  const overdue = await agentOverdueOfTx(db, c.tenantId, agentAccountId, c.clock.now);
  const items = { 0: splitSeatItems(cols.items, h.qtyAllot, h.allotmentId ?? "") };
  const requestHash = holdRequestHash({ op: "trips.agency.confirm.v1", holdId: v.holdId, pax: v.pax, booker: v.booker, agentRef: v.agentRef ?? null, actualSaleSatang: v.actualSaleSatang ?? null, expectedRemitSatang: v.expectedRemitSatang });
  const P = seal({
    kind: "trips.confirm.v1", tenantId: c.tenantId, unitId: c.unitId, channel: c.channel, actorKind: "AGENT", actorId: agentUserId,
    basketId: `bk${randomUUID().replace(/-/g, "")}`, basketKey: `ag:${agentAccountId}:${v.idempotencyKey}`, requestHash, tokenHash: null, contactKey: core.contactKey, booker: core.booker,
    payMethod: core.payMethod, approvalIds: [], onExpired: "FAIL", lines: core.lines.map((l) => ({ ...l, holdId: h.id })), policies: pol.value,
    agency: {
      agentAccountId, agentUserId, agentRef: v.agentRef ?? null,
      contactRoute: snapOpt(s, "agency.crm.customerContactRoute") === "DIRECT" ? "DIRECT" : "VIA_AGENT",
      marketingEligible: snapOpt(s, "agency.crm.addToShopMarketing") === true,
      items,
    },
  });
  const out: PreparedAgency = Object.freeze({
    kind: "trips.agency.confirm.v1" as const,
    ctx: Object.freeze({ tenantId: c.tenantId, unitId: c.unitId, channel: c.channel, actor: Object.freeze({ kind: "AGENT" as const, agentAccountId, agentUserId }), now: c.clock.now }),
    wallAt: Date.now(),
    P, holdId: h.id, departureId: h.departureId, productId: h.productId,
    method: core.payMethod as PayMethod,
    limitSatang: typeof lim === "number" && Number.isSafeInteger(lim) && lim >= 0 ? lim : 0,
    action: set["agency.money.overLimitAction"]?.value === "WARN_ONLY" ? ("WARN_ONLY" as const) : ("BLOCK_NEW" as const),
    overdue, remitSatang: cols.booking.netToShopSatang, money: Object.freeze(money),
  });
  ISSUED.add(out);
  return { ok: true, value: out };
}

// ═══════════════ ชุด CHARGE + คอมฯ (ใช้ทั้งยืนยันและรับยอดส่ง) ═══════════════
async function insertCommissionTx(t: Tx, tenantId: string, agentAccountId: string, bookingId: string, unitId: string, m: Money): Promise<string> {
  const id = `acm_${randomUUID().replace(/-/g, "")}`;
  await t.$executeRaw`
    INSERT INTO "AgentCommission" ("id", "tenantId", "agentAccountId", "bookingKind", "bookingId", "bookingUnitId", "baseSatang", "rateBp", "commissionSatang", "vatSatang", "whtMode", "whtRateBp", "whtSatang", "settleMode", "status", "createdAt", "updatedAt")
    VALUES (${id}, ${tenantId}, ${agentAccountId}, 'TRIP', ${bookingId}, ${unitId}, ${m.base}, ${m.rateBp}, ${m.C}, ${m.Vc}, ${m.whtMode}, ${m.whtRateBp}, ${m.whtSatang}, 'NETTED', 'PENDING', now(), now())`;
  return id;
}
function chargeSet(bookingId: string, unitId: string, commissionId: string, m: Money) {
  return chargeEntriesOf({ bookingId, unitId, commissionId, payableSatang: m.payable, passThroughSatang: m.P, commissionSatang: m.C, commissionVatSatang: m.Vc, whtSatang: m.W, whtGrossUp: m.grossUp });
}
const DECISION_REASONS = new Set(["CREDIT_LIMIT", "WALLET_INSUFFICIENT", "OVERDUE"]);

/**
 * TRIPS A1.5a3b r2 m-1 ▸ ข้อความไทยของผลพลาด (รวมที่โยนในธุรกรรม: BookingAbort/CapacityAbort) — เหตุ (details.reason) ก่อน:
 * LEDGER_REASON_TH → REASON_TH/ข้อความของรหัส (sellFail) · รหัสที่ไม่รู้จัก ⇒ "" (ผู้เรียกใช้ข้อความของตัวเอง)
 */
export function tripsFailTextOf(code: string, details?: unknown): string {
  const reason = isRec(details) && typeof details.reason === "string" ? details.reason : undefined;
  const byReason = reason ? LEDGER_REASON_TH[reason] : undefined;
  if (byReason) return byReason;
  return sellFail(code as Failure["code"], isRec(details) ? details : undefined).messageTh ?? "";
}
/** ผลเดิมของตะกร้าที่มีการจองแล้ว (duplicated) · null = ตะกร้ายังไม่มีการจอง */
async function replayOfBasketTx(t: Tx, tenantId: string, basketId: string): Promise<AgencyConfirmValue | null> {
  const bk = (await t.$queryRaw<{ id: string; code: string; status: string; payMethod: string; netToShopSatang: number }[]>`
    SELECT "id", "code", "status", "payMethod", "netToShopSatang" FROM "TripBooking" WHERE "basketId" = ${basketId} AND "tenantId" = ${tenantId} ORDER BY "id" LIMIT 1`)[0];
  if (!bk) return null;
  const hx = bk.status === "HOLD" ? (await t.$queryRaw<{ expiresAt: Date }[]>`SELECT "expiresAt" FROM "TripHold" WHERE "bookingId" = ${bk.id} AND "tenantId" = ${tenantId} LIMIT 1`)[0] : undefined;
  return { bookingId: bk.id, code: bk.code, status: bk.status as "CONFIRMED" | "HOLD", payMethod: bk.payMethod as PayMethod, remitSatang: bk.netToShopSatang, creditLeftSatang: null, warning: null, holdExpiresAt: hx ? hx.expiresAt.toISOString() : null, duplicated: true };
}
/**
 * TRIPS A1.5a3b ▸ กันซ้ำก่อนเตรียม (R-c: คีย์เดิมเนื้อเดิม "เตรียมใหม่ทุกครั้ง" — hold ถูกแปลงแล้ว prepare จะไม่พบ):
 * ตะกร้าคีย์ ag:<agent>:<key> มีการจองแล้ว + แฮชเดิม ⇒ ผลเดิม duplicated · แฮชต่าง ⇒ IDEMPOTENCY_CONFLICT · ไม่มี/ยังไม่มีการจอง ⇒ null (ไปทางเตรียมตามปกติ) · อ่านอย่างเดียว
 */
export async function agencyConfirmReplayOf(ctx: unknown, input: unknown): Promise<SellResult<AgencyConfirmValue | null>> {
  const pa = parseAgentCtx(ctx);
  if (!pa.ok) return pa;
  const p = CONFIRM_IN.safeParse(input);
  if (!p.success) return sellFail("VALIDATION", { fields: [...new Set(p.error.issues.map((i) => i.path.join(".")))].slice(0, 5) });
  const v = p.data;
  const db = tenantDb({ tenantId: pa.c.tenantId, unitId: pa.c.unitId }) as unknown as Tx;
  const b = await basketByKey(db, pa.c.tenantId, `ag:${pa.agentAccountId}:${v.idempotencyKey}`);
  if (!b) return { ok: true, value: null };
  const requestHash = holdRequestHash({ op: "trips.agency.confirm.v1", holdId: v.holdId, pax: v.pax, booker: v.booker, agentRef: v.agentRef ?? null, actualSaleSatang: v.actualSaleSatang ?? null, expectedRemitSatang: v.expectedRemitSatang });
  if (b.requestHash !== requestHash) return sellFail("IDEMPOTENCY_CONFLICT");
  return { ok: true, value: await replayOfBasketTx(db, pa.c.tenantId, b.id) };
}

// ═══════════════ ยืนยันในธุรกรรมของผู้เรียก ═══════════════
/** confirmAgencyHoldInTx — ลำดับล็อกตามหัวไฟล์ · ปฏิเสธ ⇒ throw (rollback ทั้งก้อน) · ตะกร้าคีย์เดิม + แฮชเดิม ⇒ ผลเดิม duplicated (ก่อนประเมินนโยบาย) */
export async function confirmAgencyHoldInTx(tx: unknown, prepared: unknown): Promise<AgencyConfirmValue> {
  const t = tx as Tx;
  if (!isRec(prepared) || !ISSUED.has(prepared)) abort("VALIDATION", "PREPARED_REQUIRED");
  const A = prepared as unknown as PreparedAgency;
  const pa = parseAgentCtx(A.ctx);
  if (!pa.ok) abort(pa.code);
  let c = pa.c;
  const P = A.P;
  const agent = A.ctx.actor.agentAccountId;
  // 0 ตะกร้า (กันซ้ำทั้งร้านต่อเอเจนซี่)
  const hold0 = (await t.$queryRaw<{ expiresAt: Date }[]>`SELECT "expiresAt" FROM "TripHold" WHERE "id" = ${A.holdId} AND "tenantId" = ${c.tenantId}`)[0];
  const fresh = await insertBasket(t, { id: P.basketId, tenantId: c.tenantId, channel: c.channel, expiresAt: hold0?.expiresAt ?? c.clock.now, tokenHash: null, key: P.basketKey, requestHash: P.requestHash, unitId: c.unitId });
  if (!fresh) {
    const b = await basketByKey(t, c.tenantId, P.basketKey);
    if (!b || b.requestHash !== P.requestHash) abort("IDEMPOTENCY_CONFLICT");
    return (await replayOfBasketTx(t, c.tenantId, b.id)) ?? abort("BUSY", "BASKET_PENDING");
  }
  const g: Gate = (await gateOfTx(t, c)) ?? abort("HOLD_NOT_FOUND");
  await agentGateTx(t, g, agent); // 0′
  await lockProductsInTx(t, sysSell(c), [{ productId: A.productId, optionId: P.lines[0]?.optionId ?? null }]);
  const lk = await lockDeparturesInTx(t, sysSell(c), { departureIds: [A.departureId] }); // 1a
  if (!lk.ok) abort(lk.code, typeof lk.details?.reason === "string" ? lk.details.reason : undefined);
  // r2 m-1: นาฬิกาสดหลังได้ล็อก 1a — ทุกเงื่อนไขเวลาที่ตามมาใช้ตัวนี้
  const freshNow = new Date(A.ctx.now.getTime() + Math.max(0, Date.now() - A.wallAt));
  c = { ...c, clock: { now: freshNow, iso: freshNow.toISOString() } };
  const dep = await readDepartureTx(t, g, A.departureId); // คอลัมน์ cutoffAt ของรอบ (แบบ holdFailure ของการถือ) — T6 ตรวจซ้ำใน finalize
  if (dep?.cutoffAt && dep.cutoffAt.getTime() <= c.clock.now.getTime()) abort("CUTOFF_PASSED");
  if ((await agentStopSellsTx(t, g, { agentAccountId: agent, productId: A.productId, channel: c.channel, now: c.clock.now, slotIds: [A.departureId] })).length) abort("SLOT_CLOSED", "AGENT_STOP_SELL");
  await lockAllotsOfHoldsTx(t, g, [A.departureId], [A.holdId]); // 1b
  const bound = await t.$queryRaw<{ id: string }[]>`
    UPDATE "TripHold" SET "basketId" = ${P.basketId}, "updatedAt" = now()
    WHERE "id" = ${A.holdId} AND "tenantId" = ${c.tenantId} AND "unitId" = ${c.unitId} AND "agentAccountId" = ${agent} AND "basketId" IS NULL
      AND "status" = 'ACTIVE' AND "expiresAt" > ${c.clock.iso}::timestamp AND "purpose" = 'AGENT_HOLD' RETURNING "id"`;
  if (bound.length !== 1) abort(hold0 ? "HOLD_EXPIRED" : "HOLD_NOT_FOUND");
  const refs = await finalizeCoreInTx(t, c, P, [A.holdId]);
  const ref = refs[0];
  const bookingId = ref.bookingId;
  if (A.method === "PAY_NOW") {
    const cas = await t.$queryRaw<{ expiresAt: Date }[]>`
      UPDATE "TripHold" SET "purpose" = 'PAYMENT', "updatedAt" = now() WHERE "id" = ${A.holdId} AND "tenantId" = ${c.tenantId} AND "purpose" = 'AGENT_HOLD' AND "status" = 'ACTIVE' RETURNING "expiresAt"`;
    if (cas.length !== 1) abort("HOLD_EXPIRED");
    return { bookingId, code: ref.code, status: "HOLD", payMethod: "PAY_NOW", remitSatang: A.remitSatang, creditLeftSatang: null, warning: null, holdExpiresAt: cas[0].expiresAt.toISOString(), duplicated: false };
  }
  await convertCoreTx(t, g, c, A.holdId, undefined, bookingId, true);
  const cmId = await insertCommissionTx(t, c.tenantId, agent, bookingId, c.unitId, A.money); // 2e
  let last: CreditDecision | null = null;
  const guard = (before: { balanceSatang: bigint }) => {
    last = creditDecision({ method: A.method, balanceSatang: before.balanceSatang, remitSatang: A.remitSatang, creditLimitSatang: A.limitSatang, overLimitAction: A.action, overdue: A.overdue });
    return last.ok ? null : last.reason;
  };
  try {
    await postBookingLedgerInTx(t, sysCtx(c), agent, chargeSet(bookingId, c.unitId, cmId, A.money), guard); // 2f
  } catch (e) {
    const x = e as { code?: unknown; details?: { reason?: unknown } };
    const d = last as CreditDecision | null;
    if (e instanceof CapacityAbort && x.code === "STATE_CONFLICT" && DECISION_REASONS.has(String(x.details?.reason)) && d && !d.ok) {
      abort("CREDIT_LIMIT", d.reason, { afterSatang: Number(d.afterSatang), limitSatang: Number(d.limitSatang) });
    }
    throw e;
  }
  const d = last as CreditDecision | null;
  const ok = d && d.ok ? d : null;
  if (ok?.warnings.includes("CREDIT_LIMIT_EXCEEDED")) {
    await emitOutboxMany(t, [{ tenantId: c.tenantId, unitId: c.unitId, type: "agency.credit.exceeded", idempotencyKey: `agency.credit.exceeded:${bookingId}`,
      payload: { agentAccountId: agent, bookingId, exposureSatang: Number(ok.afterSatang), limitSatang: A.limitSatang } }]); // 2h
  }
  return { bookingId, code: ref.code, status: "CONFIRMED", payMethod: A.method, remitSatang: A.remitSatang, creditLeftSatang: ok && ok.creditLeftSatang !== null ? Number(ok.creditLeftSatang) : null, warning: ok?.warning ?? null, holdExpiresAt: null, duplicated: false };
}
/* TRIPS A1.5a3b ▸ R-b: แถว audit ของการยืนยัน = ทางเข้าเอเจนซี่ (agency/agent-book.ts · actorId = AgentAccountMember.id) — แกนไม่เขียนเอง ◂ */

// ═══════════════ รับยอดส่ง PAY_NOW (ร้าน · tx ของตัวเอง) ═══════════════
const REMIT_IN = z.strictObject({
  bookingId: z.string().trim().min(1).max(128),
  expectedVersion: z.number().int().min(0),
  amountSatang: z.number().int().min(1).max(2_147_483_647),
  tender: z.enum(["CASH", "TRANSFER", "PROMPTPAY", "CHEQUE"]),
  receivedAt: z.union([z.date(), z.string().max(40)]),
  reference: z.string().min(1).max(40).optional(),
  idempotencyKey: z.string().regex(/^[A-Za-z0-9_:.-]{8,100}$/),
});
export type AgencyRemittanceValue = { bookingId: string; status: "CONFIRMED"; version: number; ledgerSeqs: number[]; replayed: boolean; warnings: string[] };
type RemitBooking = { id: string; status: string; version: number; payMethod: string; agentAccountId: string | null; collectMode: string; netToShopSatang: number; policySnapshot: unknown; departureId: string };
/** recordAgencyRemittance (STAFF · สิทธิ์ trips.payment.record ที่ action): ยอดต้องเท่ายอดส่งร้าน · ไม่ถูกปิดด้วย AGENCY_CONFIRM_ENABLED (HOLD ที่ค้างต้องรับเงินได้) */
export async function recordAgencyRemittance(ctx: unknown, input: unknown): Promise<SellResult<AgencyRemittanceValue>> {
  const pc = parseCtx(ctx);
  if (!pc.ok) return pc;
  const c = pc.c;
  if (c.actor.kind !== "STAFF") return sellFail("FORBIDDEN");
  const p = REMIT_IN.safeParse(input);
  if (!p.success) return sellFail("VALIDATION", { fields: [...new Set(p.error.issues.map((i) => i.path.join(".")))].slice(0, 5) });
  const v = p.data;
  const at = v.receivedAt instanceof Date ? v.receivedAt : new Date(v.receivedAt);
  // r2 m-6: ขอบเดียวกับบริการ a2 (moneyInstantOf): ไม่อยู่ในอนาคต · ไม่เก่ากว่า 400 วัน
  if (!Number.isFinite(at.getTime()) || at.getTime() > c.clock.now.getTime() || at.getTime() < c.clock.now.getTime() - 400 * 86_400_000) return sellFail("VALIDATION", { fields: ["receivedAt"] });
  if (v.reference !== undefined && !referenceOk(v.reference)) return fail("VALIDATION", "REFERENCE_FORMAT", { field: "reference" });
  const g = await gateOf(c);
  if (!g) return sellFail("NOT_FOUND");
  const keyHash = holdRequestHash({ op: "trips.agency.remit.v1", key: v.idempotencyKey });
  const userId = c.actor.userId;
  return withText(await runTx(g, async (t) => {
    await lockMoneyKey(t, "pay", v.bookingId); // 0
    const b = (await t.$queryRaw<RemitBooking[]>`
      SELECT "id", "status", "version", "payMethod", "agentAccountId", "collectMode", "netToShopSatang", "policySnapshot", "departureId" FROM "TripBooking"
      WHERE "id" = ${v.bookingId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`)[0];
    if (!b) return abort("NOT_FOUND");
    if (b.agentAccountId === null || b.collectMode !== "AGENT" || b.payMethod !== "PAY_NOW") return abort("VALIDATION", "NOT_AGENCY_PAY_NOW");
    const agent = b.agentAccountId;
    // มติข้อ 3: replay / ALREADY_CONFIRMED ก่อน expectedVersion
    if (b.status !== "HOLD") {
      const prev = (await t.$queryRaw<{ after: unknown }[]>`
        SELECT "after" FROM "AuditLog" WHERE "tenantId" = ${g.tenantId} AND "action" = 'trips.booking.agency_remittance' AND "targetId" = ${b.id} ORDER BY "createdAt" DESC LIMIT 1`)[0];
      if (prev && isRec(prev.after) && prev.after.keyHash === keyHash && prev.after.amountSatang === v.amountSatang && prev.after.tender === v.tender) {
        const seqs = (await t.$queryRaw<{ seq: number }[]>`SELECT "seq" FROM "AgentLedgerEntry" WHERE "tenantId" = ${g.tenantId} AND "bookingId" = ${b.id} AND "agentAccountId" = ${agent} ORDER BY "seq"`).map((r) => r.seq);
        return { bookingId: b.id, status: "CONFIRMED" as const, version: b.version, ledgerSeqs: seqs, replayed: true, warnings: [] };
      }
      if (b.status === "CONFIRMED") return abort("STATE_CONFLICT", "ALREADY_CONFIRMED");
      return abort("HOLD_EXPIRED");
    }
    if (b.version !== v.expectedVersion) return abort("STATE_CONFLICT");
    if (v.amountSatang !== b.netToShopSatang) return abort("VALIDATION", "AMOUNT_MISMATCH");
    const s = b.policySnapshot as TripsBookingSnapshot;
    const cm = isRec(s) ? s.commission : null;
    const cols = bookingColumnsFromSnapshot(s as unknown as SnapshotShape);
    if (!cm || !cols) return abort("STATE_CONFLICT", "INTEGRITY");
    const hold = (await t.$queryRaw<{ id: string }[]>`SELECT "id" FROM "TripHold" WHERE "bookingId" = ${b.id} AND "tenantId" = ${g.tenantId} AND "status" = 'ACTIVE' AND "purpose" = 'PAYMENT' LIMIT 1`)[0];
    if (!hold) return abort("HOLD_EXPIRED");
    const warnings = (await referenceSeenTx(t, g.tenantId, agent, v.reference)) ? ["REFERENCE_SEEN"] : [];
    await convertCoreTx(t, g, c, hold.id, undefined, b.id, true); // 1a → 1b ภายใน · หมดเวลา ⇒ HOLD_EXPIRED
    const version = await casStatus(t, g, b.id, "HOLD", "CONFIRMED", b.version, c.clock.iso, null); // 2b
    const W = cm.wht.whtSatang ?? 0;
    const m: Money = {
      payable: s.totals.payableSatang, P: cols.booking.passThroughSatang, C: cm.commissionSatang, Vc: cm.commissionVatSatang, W, grossUp: cm.wht.grossUp, base: cm.baseSatang, rateBp: cm.rateBp,
      whtMode: cm.wht.mode === "RATE" ? "FLAT" : cm.wht.mode === "PROGRESSIVE_50_1" ? "M50_1" : "NONE", whtRateBp: cm.wht.rateBp ?? 0, whtSatang: cm.wht.mode === "PROGRESSIVE_50_1" ? cm.wht.whtSatang : W,
    };
    const cmId = await insertCommissionTx(t, g.tenantId, agent, b.id, g.unitId, m); // 2e
    const entries = [
      ...chargeSet(b.id, g.unitId, cmId, m),
      { kind: "PAYMENT", amountSatang: -b.netToShopSatang, idempotencyKey: `pay:rem:${b.id}`, bookingKind: "TRIP", bookingId: b.id, unitId: g.unitId, tender: v.tender, receivedAt: at, ...(v.reference ? { reference: v.reference } : {}) },
    ];
    const w = await postBookingLedgerInTx(t, sysCtx(c), agent, entries); // 2f
    const payload = { bookingId: b.id, unitId: g.unitId, departureId: b.departureId, status: "CONFIRMED", channel: c.channel, amountSatang: s.totals.payableSatang };
    await emitOutboxMany(t, [{ tenantId: g.tenantId, unitId: g.unitId, type: "trips.booking.confirmed", idempotencyKey: `trips.booking.confirmed:${b.id}`, payload }]); // 2h
    await t.auditLog.create({ data: { tenantId: g.tenantId, unitId: g.unitId, actorType: "USER", actorId: userId, action: "trips.booking.agency_remittance", targetType: "TripBooking", targetId: b.id,
      after: { keyHash, amountSatang: v.amountSatang, tender: v.tender, version, agentAccountId: agent } } });
    return { bookingId: b.id, status: "CONFIRMED" as const, version, ledgerSeqs: w.entries.map((e) => e.seq), replayed: false, warnings };
  }));
}

// ═══════════════ ตัวอ่านของเอเจนซี่ (ctx AGENT) ═══════════════
export type AgentMoneyFacts = { method: PayMethod; balanceSatang: number; creditLimitSatang: number; creditLeftSatang: number | null; overdue: boolean };
/** agentMoneyFactsOf (ctx AGENT · บัญชีของตัวเอง): วิธีจ่าย · ยอด · วงเงิน · เหลือ · ค้างเกินกำหนด */
export async function agentMoneyFactsOf(ctx: unknown): Promise<SellResult<AgentMoneyFacts>> {
  const pa = parseAgentCtx(ctx);
  if (!pa.ok) return pa;
  const { c, agentAccountId } = pa;
  const db = tenantDb({ tenantId: c.tenantId, unitId: c.unitId }) as unknown as Tx;
  const acc = (await db.$queryRaw<{ tierId: string | null }[]>`SELECT "tierId" FROM "AgentAccount" WHERE "id" = ${agentAccountId} AND "tenantId" = ${c.tenantId}`)[0];
  if (!acc) return sellFail("NOT_FOUND");
  const head = (await db.$queryRaw<{ b: string }[]>`SELECT "balanceSatang"::text AS "b" FROM "AgentBalance" WHERE "agentAccountId" = ${agentAccountId} AND "tenantId" = ${c.tenantId}`)[0];
  const r = await resolveSettings({ tenantId: c.tenantId }, ["agency.money.paymentMethod", "agency.money.creditLimit"], { unitId: c.unitId, agentId: agentAccountId, ...(acc.tierId ? { agentTierId: acc.tierId } : {}) }, c.clock.now);
  const m = r["agency.money.paymentMethod"]?.value;
  const method: PayMethod = m === "CREDIT" || m === "WALLET" ? m : "PAY_NOW";
  const lim = r["agency.money.creditLimit"]?.value;
  const limit = typeof lim === "number" && Number.isSafeInteger(lim) && lim >= 0 ? lim : 0;
  const balance = Number(head?.b ?? 0);
  const left = method === "CREDIT" ? limit - balance : method === "WALLET" ? -balance : null;
  return { ok: true, value: { method, balanceSatang: balance, creditLimitSatang: limit, creditLeftSatang: left, overdue: await agentOverdueOfTx(db, c.tenantId, agentAccountId, c.clock.now) } };
}
