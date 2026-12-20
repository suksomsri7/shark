// ─────────────────────────────────────────────────────────────
// ticket/sellable-impl.ts — `ticketSellable: Sellable` (CC §C) + ตัวอ่าน sellView / sessionCounters · RUN TRIPS K1.1
// ใบ ledger/trips-briefs/K1.1-current.md §3.1 §3.3 + มติผู้คุม รอบ 2 (ข้อ 3 4 6 7 12 13 ชนะเนื้อใบ)
//
// 🔴 ช่องทาง (มติ 2.4): hold/confirm/cancel เฉพาะผู้กระทำ STAFF · PUBLIC ⇒ FORBIDDEN (PUBLIC_NOT_ENABLED · K1.3 รับช่วง) · AGENT/SYSTEM ⇒ FORBIDDEN
//    K1.3 a1 ▸ PUBLIC hold/confirm ได้เมื่อช่องทาง WEB/LIFF/EMBED + สวิตช์ ticket.sell.onlineEnabled (sellerGate + onlineGate) · cancel/ตะกร้า PUBLIC ยัง FORBIDDEN ·
//    PUBLIC ใช้เวลาเซิร์ฟเวอร์ · คีย์ pu:<sha(clientKey)>: · เพดาน 20 ใบ/hold + hold ACTIVE 1 ต่อ (เครื่อง, รอบ) · ไม่ผูก Party ตอน confirm ◂
//    PUBLIC อ่านได้ (availability/quote/sellView) เฉพาะอีเวนต์ PUBLISHED + archivedAt NULL — อื่น ⇒ NOT_FOUND / null
// 🔴 confirm รับเฉพาะ pay.method PAY_NOW (มติ 2.12) · ออเดอร์ PENDING ถือที่ไว้ใน held (hold ACTIVE ผูก orderId) จนรับเงิน (OQ-K5)
// 🔴 ไม่ปล่อย outbox ticket.* ใหม่ (มติ 2.3 · K1.3 เป็นเจ้าของ) · ไม่มีเพดานถือ (capKey STAFF = st:<userId> ไม่นับ)
// 🔴 ผลปฏิเสธคืนเป็น SellResult (ไม่ throw · CC §C กติกา 5) · ใน reserveInTx/finalizeInTx ความล้มหลังเขียนตัวนับ = throw CapacityAbort (ผู้เรียก rollback)
// 🔴 ไม่ import prisma ดิบ (tenantDb เท่านั้น) · ไม่ import trips/pos · ค่าตั้งอ่านก่อนเปิดธุรกรรม
// ─────────────────────────────────────────────────────────────
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import {
  SELL_CHANNELS,
  type AvailabilityQuery,
  type AvailabilityRow,
  type BookingRef,
  type CancelRequest,
  type CancelResult,
  type CapacityRowRef,
  type ConfirmRequest,
  type DueSpec,
  type Hold,
  type HoldRequest,
  type LineRequest,
  type Quote,
  type QuoteRequest,
  type ReserveIntent,
  type Reservation,
  type SellActor,
  type SellChannel,
  type SellErrorCode,
  type SellResult,
  type Sellable,
} from "@/lib/core/sellable";
import { resolveSettings, snapshotPolicy } from "@/lib/core/settings";
import { normalizePartyPhone, safeFindOrCreate } from "@/lib/modules/party";
import {
  CapacityAbort,
  applyHoldLinesTx,
  applySaleTx,
  ensureStarRowsTx,
  lockTypesTx,
  cancelOrderInTx,
  OPEN_DATED_KEY,
  SALE_MODE_OPEN_DATED,
  effectiveCutoffOf,
  eventSaleStateTx,
  eventSellableBySellable,
  isLockTimeoutError,
  openDatedOf,
  windowLastDayOf,
  groupOfHoldChannel,
  holdLinesOf,
  lockForSaleTx,
  lockQuotaRowsTx,
  lockSessionsTx,
  newId,
  orderChannelOf,
  quotaChannelOf,
  quotaRowsOfSessionsTx,
  readTypesTx,
  sessionLeftTx,
  sessionsOfEventTx,
  typesOfEventTx,
  type Gate,
  type LineRows,
  type LockedSale,
  type QuotaRow,
  type SessionRow,
  type Tx,
  type TypeRow,
} from "./quota";
import { insertAdmissionsTx, nextTicketCodeInTx } from "./numbering";
import { validityOf } from "./validity"; // K1.2 a3-1 ▸ สูตรวันที่เดียว ◂
import { K5_KEY, K7_KEY, TICKET_SNAPSHOT_KIND, buildTicketSnapshot, cancelComputed, taxKindOf, type SnapshotLine } from "./snapshot";

// ═══════════════════════ ผลพลาด ═══════════════════════
const MESSAGES: Record<SellErrorCode, string> = {
  VALIDATION: "ข้อมูลไม่ถูกต้อง",
  NOT_FOUND: "ไม่พบรายการที่ขอ",
  FORBIDDEN: "ไม่มีสิทธิ์ทำรายการนี้",
  KIND_NOT_SUPPORTED: "ยังไม่รองรับรายการชนิดนี้",
  CURRENCY_NOT_ALLOWED: "ตั๋วขายเป็นเงินบาทเท่านั้น",
  SOLD_OUT: "ตั๋วไม่พอสำหรับจำนวนที่ขอ",
  INSUFFICIENT_ALLOTMENT: "โควตาของช่องทางนี้ไม่พอสำหรับจำนวนที่ขอ",
  BERTH_TAKEN: "ที่นี้ถูกจองแล้ว",
  SLOT_CLOSED: "รอบนี้ไม่เปิดขาย",
  CUTOFF_PASSED: "เลยเวลาปิดขายของรอบนี้แล้ว",
  PRICE_CHANGED: "ราคาเปลี่ยนแล้ว กรุณาดูราคาใหม่",
  BELOW_MIN_SELL_PRICE: "ราคาต่ำกว่าราคาขายขั้นต่ำ",
  DISCOUNT_OVER_CAP: "ส่วนลดเกินเพดาน",
  HOLD_EXPIRED: "ที่ถือไว้หมดเวลาหรือถูกปล่อยแล้ว",
  HOLD_NOT_FOUND: "ไม่พบที่ถือไว้",
  HOLD_LIMIT: "ถือที่พร้อมกันครบจำนวนที่กำหนดแล้ว",
  AGENT_SUSPENDED: "บัญชีเอเจนซี่ถูกระงับ",
  CREDIT_LIMIT: "เกินวงเงินเครดิต",
  REQUIRES_APPROVAL: "ออเดอร์นี้ชำระเงินแล้ว ต้องให้ร้านอนุมัติการคืนเงินก่อน",
  IDEMPOTENCY_CONFLICT: "รหัสกันซ้ำนี้ถูกใช้กับคำขออื่นแล้ว",
  RATE_LIMITED: "ทำรายการถี่เกินไป กรุณารอสักครู่แล้วลองใหม่",
  BUSY: "ระบบกำลังทำรายการเดียวกันอยู่ กรุณาลองใหม่อีกครั้ง",
  STATE_CONFLICT: "สถานะของรายการเปลี่ยนไปแล้ว ทำรายการนี้ไม่ได้",
};
const REASON_TH: Record<string, string> = {
  PUBLIC_NOT_ENABLED: "ยังเปิดซื้อตั๋วออนไลน์ด้วยตัวเองไม่ได้ กรุณาติดต่อร้าน",
  STAFF_ONLY: "รายการนี้ทำได้เฉพาะพนักงานร้าน",
  MOVE_NOT_ENABLED: "ยังเปลี่ยนรอบตั๋วไม่ได้ในรุ่นนี้",
  ALLOTMENT_NOT_ENABLED: "ยังไม่รองรับโควตาของเอเจนซี่สำหรับตั๋ว",
  PAY_NOW_ONLY: "ตอนนี้รับเฉพาะการจ่ายทันที (จ่ายทีหลังให้ขายที่หน้าร้าน)",
  EXTRAS_NOT_SUPPORTED: "ตั๋วยังไม่มีของเสริม",
  TYPE_INACTIVE: "ประเภทตั๋วนี้ปิดขายแล้ว",
  TYPE_NOT_IN_EVENT: "ประเภทตั๋วไม่ใช่ของงานนี้",
  ONE_LINE_ONLY: "ถือที่ได้ครั้งละหนึ่งรอบ",
  EVENT_CLOSED: "อีเวนต์นี้ปิดการขายแล้ว",
  EVENT_NOT_PUBLISHED: "อีเวนต์นี้ยังไม่เปิดขาย",
  OPEN_DATED_NOT_ENABLED: "ร้านยังไม่เปิดขายตั๋วไม่ระบุวัน", // K1.2 a3-1 ⚖️ OQ261
};
const RETRYABLE: ReadonlySet<SellErrorCode> = new Set<SellErrorCode>(["RATE_LIMITED", "BUSY"]);
type Fail = { ok: false; code: SellErrorCode; messageTh: string; retryable: boolean; details?: Record<string, unknown> };
function fail(code: SellErrorCode, details?: Record<string, unknown>): Fail {
  const reason = typeof details?.reason === "string" ? REASON_TH[details.reason] : undefined;
  return { ok: false, code, messageTh: reason ?? MESSAGES[code], retryable: RETRYABLE.has(code), ...(details ? { details } : {}) };
}
const okv = <T,>(value: T): { ok: true; value: T } => ({ ok: true, value });
const isFail = (x: unknown): x is Fail => !!x && typeof x === "object" && (x as { ok?: unknown }).ok === false;

// ═══════════════════════ ctx · input ═══════════════════════
const ID = z.string().trim().min(1).max(128);
const IDEM_KEY = z.string().regex(/^[A-Za-z0-9_-]{8,100}$/);
const YMD = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const ACTOR = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("STAFF"), userId: ID }),
  z.object({ kind: z.literal("AGENT"), agentAccountId: ID, agentUserId: ID }),
  z.object({ kind: z.literal("PUBLIC"), clientKey: z.string().min(1).max(256) }),
  z.object({ kind: z.literal("SYSTEM"), job: z.string().min(1).max(64) }),
]);
const CTX = z.object({ tenantId: ID, unitId: ID, channel: z.enum(SELL_CHANNELS), actor: ACTOR, now: z.date().optional(), locale: z.enum(["th", "en"]).optional() });
type C = { g: Gate; channel: SellChannel; actor: SellActor; now: Date };

function parseCtx(raw: unknown): C | Fail {
  const p = CTX.safeParse(raw);
  if (!p.success) return fail("VALIDATION", { fields: ["ctx"] });
  // K1.3 a1 (M3) ▸ PUBLIC ใช้เวลาเซิร์ฟเวอร์เสมอ (ไม่สน ctx.now ของผู้เรียก) · STAFF/อื่นเดิม ◂
  const now = p.data.actor.kind === "PUBLIC" ? new Date() : (p.data.now ?? new Date());
  if (!Number.isFinite(now.getTime())) return fail("VALIDATION", { fields: ["ctx.now"] });
  return { g: { tenantId: p.data.tenantId, unitId: p.data.unitId }, channel: p.data.channel, actor: p.data.actor, now };
}
/** งานเขียน (hold/confirm/cancel/reserve/finalize) — STAFF เท่านั้น (มติ 2.4) */
function staffOnly(c: C): Fail | null {
  if (c.actor.kind === "STAFF") return null;
  if (c.actor.kind === "PUBLIC") return fail("FORBIDDEN", { reason: "PUBLIC_NOT_ENABLED" });
  return fail("FORBIDDEN", { reason: "STAFF_ONLY" });
}
const isPublic = (c: C) => c.actor.kind === "PUBLIC";

// ═══════════════════════ K1.3 a1: PUBLIC ถือ/ยืนยันเอง (ใบ K1.3-current §2 · K1.3.md §3.2) ═══════════════════════
/** ⚖️ OQ279 Q7 สวิตช์ขายออนไลน์ (UNIT + PRODUCT · ค่าเริ่มปิด) */
export const ONLINE_KEY = "ticket.sell.onlineEnabled";
/** ช่องทางที่ PUBLIC ถือ/ยืนยันได้ */
export const PUBLIC_SELL_CHANNELS: readonly SellChannel[] = ["WEB", "LIFF", "EMBED"];
/** เพดานตั๋วต่อ hold ของ PUBLIC (Q8) */
export const PUBLIC_MAX_QTY = 20;
/** ชื่อแทนเมื่อ PUBLIC ไม่กรอกชื่อ (M2) */
export const PUBLIC_DEFAULT_NAME = "ผู้ซื้อออนไลน์";
/** D-1 (คำตัดสินผู้คุม r1) ▸ PUBLIC confirm สำเร็จ ⇒ ยืด hold เป็น confirm + 30 นาที (ร้านรับเงินด้วยมือ) · ไม่ใช่ค่าตั้ง · STAFF ไม่ยืด */
export const PUBLIC_PAY_WINDOW_MIN = 30;
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
/** capKeyHash ของเครื่อง PUBLIC (B3 · clientKey ทึบจากผู้เรียก ไม่ใช่ IP) — ตัวเดียวกับ public-buy.releasePublicHold */
export const publicCapKeyHash = (clientKey: string) => sha256(`ticket-holdcap:pu:${clientKey}`);
/**
 * ด่านงานเขียนของ hold/confirm (แทน staffOnly ที่สองเส้นนี้): STAFF เดิม · PUBLIC ผ่านเฉพาะ op ∈ {hold, confirm} ∧ ช่องทาง ∈ {WEB, LIFF, EMBED}
 * (สวิตช์ตรวจต่อด้วย onlineGate เมื่อรู้อีเวนต์ — อ่านก่อนเปิดธุรกรรม) · อื่น ⇒ ผลเดิมของ staffOnly
 */
function sellerGate(c: C, op: "hold" | "confirm"): Fail | null {
  if (c.actor.kind !== "PUBLIC") return staffOnly(c);
  if ((op === "hold" || op === "confirm") && PUBLIC_SELL_CHANNELS.includes(c.channel)) return null;
  return fail("FORBIDDEN", { reason: "PUBLIC_NOT_ENABLED" });
}
/** สวิตช์ ticket.sell.onlineEnabled ของ (หน่วย, อีเวนต์) — ไม่ใช่ true ⇒ FORBIDDEN PUBLIC_NOT_ENABLED · STAFF ไม่อ่าน */
async function onlineGate(c: C, eventId: string | undefined): Promise<Fail | null> {
  if (!isPublic(c)) return null;
  const r = await resolveSettings({ tenantId: c.g.tenantId }, [ONLINE_KEY], { unitId: c.g.unitId, ...(eventId ? { productId: eventId } : {}) });
  return r[ONLINE_KEY]?.value === true ? null : fail("FORBIDDEN", { reason: "PUBLIC_NOT_ENABLED" });
}
const db = (g: Gate) => tenantDb(g);
const raw = (g: Gate) => db(g) as unknown as Tx;
const TX_OPTS = { maxWait: 20_000, timeout: 60_000 } as const;
/** ธุรกรรมของเส้น sellable: lock_timeout 5s ต่อธุรกรรม (รอบแก้ MINOR-3) · ไม่ส่ง isolationLevel */
async function inTx<T>(g: Gate, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db(g).$transaction(async (tx) => {
    await (tx as unknown as Tx).$executeRaw`SET LOCAL lock_timeout = '5s'`;
    return fn(tx as unknown as Tx);
  }, TX_OPTS);
}
/** 55P03 (รอล็อกเกิน lock_timeout) ⇒ BUSY (ลองใหม่ได้ · CC §D.5) */
const isLockTimeout = isLockTimeoutError; // ตัวตรวจกลางใน quota.ts (K1.2 a2)
function abortToFail(e: unknown): Fail | null {
  if (e instanceof CapacityAbort) return fail(e.code, e.details);
  if (isLockTimeout(e)) return fail("BUSY");
  return null;
}
function canonical(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonical);
  if (v !== null && typeof v === "object" && !(v instanceof Date)) {
    const o = v as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(o)
        .filter((k) => o[k] !== undefined)
        .sort()
        .map((k) => [k, canonical(o[k])]),
    );
  }
  return v;
}
const hashOf = (v: unknown) => createHash("sha256").update(JSON.stringify(canonical(v))).digest("hex");
const addMin = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);

// ═══════════════════════ หน่วย · อีเวนต์ · รอบ ═══════════════════════
type EventRow = { id: string; name: string; nameEn: string | null; venue: string | null; coverImageUrl: string | null; status: string; archivedAt: Date | null; startAt: Date; saleMode: string };
async function unitIsTicket(g: Gate): Promise<boolean> {
  const rows = await raw(g).$queryRaw<{ type: string }[]>`SELECT "type"::text AS "type" FROM "BusinessUnit" WHERE "id" = ${g.unitId} AND "tenantId" = ${g.tenantId}`;
  return rows[0]?.type === "TICKET";
}
async function readEvent(g: Gate, eventId: string): Promise<EventRow | null> {
  const rows = await raw(g).$queryRaw<EventRow[]>`
    SELECT "id", "name", "nameEn", "venue", "coverImageUrl", "status"::text AS "status", "archivedAt", "startAt", "saleMode"
      FROM "TicketEvent" WHERE "id" = ${eventId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`;
  return rows[0] ?? null;
}
/** อีเวนต์ที่ผู้กระทำนี้อ่านได้ (PUBLIC: PUBLISHED + ไม่เก็บถาวร · M-8 · มติ 2.4) */
async function visibleEvent(c: C, eventId: string): Promise<EventRow | null> {
  if (!(await unitIsTicket(c.g))) return null;
  const e = await readEvent(c.g, eventId);
  if (!e) return null;
  if (isPublic(c) && (e.status !== "PUBLISHED" || e.archivedAt !== null)) return null;
  return e;
}

// ═══════════════════════ ค่าตั้ง (อ่านก่อนเปิดธุรกรรม) ═══════════════════════
const K1 = "ticket.sell.holdMinutes";
const K2 = "ticket.sell.cutoffMinutes";
const X4 = "ticket.sell.orderPrefix";
type Policy = { holdMinutes: number; cutoffMinutes: number; refund: string; vatMode: string; prefix: string; openDated: boolean };
/** ค่าตั้งของบรรทัด (คำสั่งชุดเดียว · K1.2 a3-1: สวิตช์ OQ261 ขอร่วมในชุดเดิม ไม่เพิ่ม SQL · อ่านก่อนขอ 1a) */
async function policyOf(g: Gate, eventId: string, sessionId: string, at: Date): Promise<Policy> {
  const r = await resolveSettings({ tenantId: g.tenantId }, [K1, K2, K5_KEY, K7_KEY, X4, OPEN_DATED_KEY], { unitId: g.unitId, productId: eventId, departureId: sessionId }, at);
  const num = (k: string, d: number) => (typeof r[k]?.value === "number" ? (r[k].value as number) : d);
  const str = (k: string, d: string) => (typeof r[k]?.value === "string" ? (r[k].value as string) : d);
  return { holdMinutes: num(K1, 10), cutoffMinutes: num(K2, 0), refund: str(K5_KEY, "NO_REFUND"), vatMode: str(K7_KEY, "STANDARD"), prefix: str(X4, "TK"), openDated: openDatedOf(r) };
}
/** เวลาปิดขายของรอบ (ตัวช่วยกลาง q.effectiveCutoffOf): SESSION = cutoffAt ?? startsAt − K2 · OPEN_DATED = cutoffAt ?? endsAt */
const cutoffOf = (s: Pick<SessionRow, "startsAt" | "endsAt" | "cutoffAt">, pol: Policy, saleMode: string) => effectiveCutoffOf(s, saleMode, pol.cutoffMinutes);
function slotStatus(s: SessionRow, pol: Policy, now: Date, saleMode: string): string {
  if (s.status !== "OPEN") return s.status;
  return cutoffOf(s, pol, saleMode).getTime() <= now.getTime() ? "CUTOFF" : "OPEN";
}
/** วันไทย YYYY-MM-DD ของเวลา (งวดเลขออเดอร์ OPEN_DATED = เดือนที่ขาย · CC §K) */
const thaiYmdOf = (d: Date) => new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);

// ═══════════════════════ quote ═══════════════════════
const PAX = z.object({ paxTypeId: ID, qty: z.number().int().min(1).max(100) }).strict();
const LINE = z
  .object({
    productKind: z.literal("TICKET"),
    unitId: ID,
    productId: ID,
    slotId: ID,
    optionId: z.string().optional(),
    pax: z.array(PAX).min(1).max(20),
    unitIds: z.array(z.string()).optional(),
    wholeCabinIds: z.array(z.string()).optional(),
    extras: z.array(z.object({ extraId: z.string(), qty: z.number() })).optional(),
    pickupZoneId: z.string().optional(),
    promoCode: z.string().optional(),
    currency: z.string().optional(),
  })
  .strict();
const QUOTE_REQ = z
  .object({ lines: z.array(LINE).min(1).max(10), attribution: z.record(z.string(), z.unknown()).optional(), agentDiscountSatang: z.number().optional() })
  .strict();

type PricedLine = { line: LineRequest; event: EventRow; session: SessionRow; types: TypeRow[]; pol: Policy; items: SnapshotLine[]; publicLeft: number };
type Built = { quote: Quote; priced: PricedLine[] };

/** quote ภายใน (ไม่เขียนฐาน) — ใช้ซ้ำโดย hold/confirm/finalize เพื่อคำนวณ fingerprint ใหม่ (CC §C กติกา 2) */
async function buildQuote(c: C, rawReq: unknown): Promise<Built | Fail> {
  const p = QUOTE_REQ.safeParse(rawReq);
  if (!p.success) return fail("VALIDATION", { fields: [...new Set(p.error.issues.map((i) => i.path.join(".") || "(root)"))].slice(0, 10) });
  const req = p.data;
  if (req.agentDiscountSatang) return fail("VALIDATION", { fields: ["agentDiscountSatang"] });
  const priced: PricedLine[] = [];
  for (const [i, line] of req.lines.entries()) {
    if ((line.extras?.length ?? 0) > 0) return fail("VALIDATION", { reason: "EXTRAS_NOT_SUPPORTED", line: i }); // OQ-K8
    if (line.optionId || (line.unitIds?.length ?? 0) > 0 || (line.wholeCabinIds?.length ?? 0) > 0 || line.pickupZoneId || line.promoCode) return fail("VALIDATION", { line: i });
    if (line.currency !== undefined && line.currency !== "THB") return fail("CURRENCY_NOT_ALLOWED", { line: i });
    if (line.unitId !== c.g.unitId) return fail("NOT_FOUND", { line: i });
    const ids = line.pax.map((x) => x.paxTypeId);
    if (new Set(ids).size !== ids.length) return fail("VALIDATION", { line: i, fields: ["pax"] });
    const event = await visibleEvent(c, line.productId);
    if (!event) return fail("NOT_FOUND", { line: i });
    const sessions = await sessionsOfEventTx(raw(c.g), c.g, event.id);
    const session = sessions.find((x) => x.id === line.slotId);
    if (!session) return fail("NOT_FOUND", { line: i, fields: ["slotId"] });
    const types = await readTypesTx(raw(c.g), c.g, ids);
    for (const id of ids) {
      const t = types.get(id);
      if (!t || t.eventId !== event.id) return fail("VALIDATION", { reason: "TYPE_NOT_IN_EVENT", line: i });
      if (!t.active) return fail("VALIDATION", { reason: "TYPE_INACTIVE", line: i });
    }
    const pol = await policyOf(c.g, event.id, session.id, c.now);
    // K1.2 a3-1 ⚖️ OQ261: สวิตช์ปิด ⇒ ไม่เสนอราคา/ถือ/ยืนยันบนอีเวนต์ OPEN_DATED (OC-10 · ค่าตั้งมาในชุดเดิม ไม่เพิ่ม SQL บนเส้น SESSION)
    if (event.saleMode === SALE_MODE_OPEN_DATED && !pol.openDated) return fail("FORBIDDEN", { reason: "OPEN_DATED_NOT_ENABLED", line: i });
    const activeTypes = (await typesOfEventTx(raw(c.g), c.g, event.id)).filter((t) => t.active);
    const rows = await quotaRowsOfSessionsTx(raw(c.g), c.g, [session.id]);
    const { publicLeft } = await sessionLeftTx(raw(c.g), c.g, session, rows, activeTypes, quotaChannelOf(c.channel)); // K1.2 a1: ที่ว่างตามกลุ่ม = ที่ตัดจริง
    const tax = taxKindOf(pol.vatMode);
    const items: SnapshotLine[] = line.pax.map((x, j) => {
      const t = types.get(x.paxTypeId) as TypeRow;
      return { itemRef: `${i}.${j}`, ticketTypeId: t.id, label: t.name, qty: x.qty, unitSatang: t.priceSatang, amountSatang: t.priceSatang * x.qty, taxKind: tax };
    });
    priced.push({ line: line as LineRequest, event, session, types: line.pax.map((x) => types.get(x.paxTypeId) as TypeRow), pol, items, publicLeft });
  }
  const gross = priced.reduce((s, l) => s + l.items.reduce((a, it) => a + it.amountSatang, 0), 0);
  const money = (satang: number) => ({ satang, currency: "THB" });
  const pol0 = priced[0].pol;
  const warnings = priced.some((l) => l.pol.refund === "LADDER") ? [{ code: "TICKET_LADDER_NOT_SUPPORTED", messageTh: "ตั๋วยังไม่รองรับการคืนเงินแบบขั้นบันได — ตอนนี้ไม่คืนเงินเมื่อลูกค้ายกเลิก" }] : [];
  const quoteId = hashOf({
    v: 1,
    tenantId: c.g.tenantId,
    unitId: c.g.unitId,
    lines: priced.map((l) => ({ productId: l.event.id, slotId: l.session.id, items: l.items.map((it) => [it.ticketTypeId, it.qty, it.unitSatang, it.taxKind]) })),
    currency: "THB",
  });
  const holdMinutes = pol0.holdMinutes;
  const quote: Quote = {
    quoteId,
    lines: priced.map((l, i) => ({
      ref: String(i),
      items: l.items.map((it) => ({
        kind: "TICKET",
        label: it.label,
        qty: it.qty,
        unit: money(it.unitSatang),
        amount: money(it.amountSatang),
        commissionable: true,
        discountable: true,
        passThrough: false,
        taxKind: it.taxKind,
        priceSource: "RETAIL",
      })),
      available: { publicLeft: l.publicLeft },
      cutoffAt: cutoffOf(l.session, l.pol, l.event.saleMode).toISOString(),
    })),
    totals: { gross: money(gross), discount: money(0), passThrough: money(0), payable: money(gross) },
    cancelLadder: [], // NO_REFUND = [] · LADDER ยังไม่รองรับ ⇒ [] + คำเตือน (มติ 2.6)
    paymentSchedule: [{ seq: 1, kind: "FULL", amount: money(gross), dueAt: addMin(c.now, holdMinutes).toISOString() }],
    holdMinutes,
    fx: null,
    warnings,
    expiresAt: addMin(c.now, holdMinutes).toISOString(),
  };
  return { quote, priced };
}

// ═══════════════════════ hold ═══════════════════════
const HOLD_REQ = z.object({ quote: z.unknown(), quoteId: z.string().min(1).max(200), idempotencyKey: z.string(), basketId: z.string().optional(), holdMinutes: z.number().optional() }).strict();
// K1.3 a1 (B3) ▸ PUBLIC: คีย์/เพดานผูก clientKey ของเครื่อง · STAFF เดิมทุกไบต์ ◂
const storedKey = (c: C, key: string) =>
  c.actor.kind === "PUBLIC" ? `pu:${sha256(c.actor.clientKey)}:${key}` : `st:${(c.actor as { userId: string }).userId}:${key}`;
const capKeyHash = (c: C) =>
  c.actor.kind === "PUBLIC" ? publicCapKeyHash(c.actor.clientKey) : createHash("sha256").update(`ticket-holdcap:st:${(c.actor as { userId: string }).userId}`).digest("hex");
type HoldRowLite = { id: string; requestHash: string; basketId: string | null; expiresAt: Date; status: string; sessionId: string; orderId: string | null; lines: unknown; channel: string; capKeyHash: string };
async function holdByKey(g: Gate, key: string): Promise<HoldRowLite | null> {
  const rows = await raw(g).$queryRaw<HoldRowLite[]>`
    SELECT "id", "requestHash", "basketId", "expiresAt", "status", "sessionId", "orderId", "lines", "channel", "capKeyHash" FROM "TicketHold"
     WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "idempotencyKey" = ${key}`;
  return rows[0] ?? null;
}
async function holdById(g: Gate, id: string): Promise<HoldRowLite | null> {
  const rows = await raw(g).$queryRaw<HoldRowLite[]>`
    SELECT "id", "requestHash", "basketId", "expiresAt", "status", "sessionId", "orderId", "lines", "channel", "capKeyHash" FROM "TicketHold"
     WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`;
  return rows[0] ?? null;
}
const holdOut = (h: Pick<HoldRowLite, "id" | "basketId" | "expiresAt">): Hold => ({ holdIds: [h.id], basketId: h.basketId, expiresAt: h.expiresAt.toISOString() });
function dupOrConflict(h: HoldRowLite, requestHash: string): SellResult<Hold> {
  return h.requestHash === requestHash ? okv(holdOut(h)) : fail("IDEMPOTENCY_CONFLICT");
}
const isUniqueViolation = (e: unknown) => !!e && typeof e === "object" && ((e as { code?: unknown }).code === "P2002" || /23505|Unique constraint/i.test(String((e as { message?: unknown }).message ?? "")));

/** ตรวจสถานะรอบ/อีเวนต์/ปิดขาย/ประเภท หลังได้ล็อก (D.0 ข้อ 3 · K1.2 a1 §5.2: สถานะอีเวนต์อ่านซ้ำด้วย SELECT ธรรมดาหลัง 1a) */
function assertSellable(locked: LockedSale, pl: PricedLine, now: Date, blocked: "EVENT_CLOSED" | "EVENT_NOT_PUBLISHED" | null, saleMode: string): void {
  // K1.2 a2: เหตุระดับอีเวนต์มาก่อน (ENDED/CANCELLED ปิดรอบตาม ⇒ ยังรายงาน EVENT_CLOSED · ไม่ PUBLISHED/เก็บถาวร ⇒ EVENT_NOT_PUBLISHED)
  if (blocked) throw new CapacityAbort("SLOT_CLOSED", "SESSION", null, { reason: blocked });
  if (locked.session.status !== "OPEN") throw new CapacityAbort("SLOT_CLOSED", "SESSION");
  if (cutoffOf(locked.session, pl.pol, saleMode).getTime() <= now.getTime()) throw new CapacityAbort("CUTOFF_PASSED", "SESSION");
  for (const it of pl.items) {
    const t = locked.types.get(it.ticketTypeId);
    if (!t || !t.active) throw new CapacityAbort("VALIDATION", "COPY", it.ticketTypeId, { reason: "TYPE_INACTIVE" });
    if (t.priceSatang !== it.unitSatang) throw new CapacityAbort("PRICE_CHANGED", "COPY", it.ticketTypeId);
  }
}
const saleLinesOf = (pl: PricedLine) => pl.items.map((it) => ({ ticketTypeId: it.ticketTypeId, qty: it.qty }));
const holdLinesJson = (lr: readonly LineRows[]) => lr.map((l) => ({ ticketTypeId: l.ticketTypeId, paxTypeId: l.ticketTypeId, qty: l.qty, rowIds: l.rowIds }));

async function insertHoldTx(tx: Tx, c: C, input: { id: string; sessionId: string; basketId: string | null; lines: LineRows[]; requestHash: string; key: string; expiresAt: Date }) {
  await tx.ticketHold.create({
    data: {
      id: input.id,
      tenantId: c.g.tenantId,
      unitId: c.g.unitId,
      sessionId: input.sessionId,
      basketId: input.basketId,
      channel: c.channel,
      lines: holdLinesJson(input.lines),
      qty: input.lines.reduce((s, l) => s + l.qty, 0),
      purpose: "PAYMENT",
      capKeyHash: capKeyHash(c),
      requestHash: input.requestHash,
      idempotencyKey: input.key,
      status: "ACTIVE",
      expiresAt: input.expiresAt,
    },
  });
}

/** อีเวนต์ของบรรทัดแรกในคำขอถือ (ยังไม่ตรวจรูป — ใช้อ่านสวิตช์ชั้น PRODUCT ก่อน buildQuote · บรรทัดเดียวบังคับด้วย ONE_LINE_ONLY) */
function firstProductIdOf(quote: unknown): string | undefined {
  const l0 = (quote as { lines?: unknown } | null)?.lines;
  const id = Array.isArray(l0) ? (l0[0] as { productId?: unknown } | undefined)?.productId : undefined;
  return typeof id === "string" && id.trim() ? id : undefined;
}

/**
 * K1.3 a1 (M4 · m1) ▸ ธุรกรรมถือของ PUBLIC: เพดาน hold ACTIVE ≤ 1 ต่อ (เครื่อง, รอบ) — ถือใหม่ ⇒ ปล่อยของเดิม (RELEASED public.rehold) ในธุรกรรมเดียวกัน
 *   ลำดับ: 1a → ensureStarRowsTx (ยูเนียนประเภท) → 1b (ยูเนียนประเภท × กลุ่มของเดิม+ใหม่ เรียง id ครั้งเดียว · แบบตัวกวาด q:649–656) → 1b′ (FOR SHARE) →
 *   อ่าน hold ของเครื่องซ้ำใต้ 1a (สถานะ hold ของรอบเปลี่ยนได้เฉพาะผู้ถือ 1a) → ของเดิมผูกออเดอร์ ⇒ HOLD_LIMIT → ตรวจขายได้ → 2a ปล่อยของเดิม + คืน held → ตัด held ของใหม่ → INSERT
 *   ไม่ล็อกแถวออเดอร์ · ยูเนียนจากการอ่านก่อนธุรกรรมไม่ครอบของที่พบใต้ 1a (เครื่องเดียวถือพร้อมกัน) ⇒ BUSY (ลองใหม่)
 */
async function publicHoldTx(tx: Tx, c: C, pl: PricedLine, pre: { lines: unknown; channel: string }[], ins: { id: string; requestHash: string; key: string; expiresAt: Date }): Promise<void> {
  const sid = pl.session.id;
  const group = quotaChannelOf(c.channel);
  const typeIds = [...new Set([...pl.items.map((i) => i.ticketTypeId), ...pre.flatMap((h) => holdLinesOf(h.lines).map((l) => l.ticketTypeId))])].sort();
  const groups = [...new Set([group, ...pre.map((h) => groupOfHoldChannel(h.channel))])];
  const [session] = await lockSessionsTx(tx, c.g, [sid]);
  if (!session) throw new CapacityAbort("NOT_FOUND", "SESSION");
  await ensureStarRowsTx(tx, c.g, sid, typeIds);
  const rows = await lockQuotaRowsTx(tx, c.g, sid, typeIds, groups);
  const types = await lockTypesTx(tx, c.g, typeIds);
  const cap = capKeyHash(c);
  const mine = await tx.$queryRaw<{ id: string; lines: unknown; channel: string; orderId: string | null }[]>`
    SELECT "id", "lines", "channel", "orderId" FROM "TicketHold"
     WHERE "tenantId" = ${c.g.tenantId} AND "unitId" = ${c.g.unitId} AND "sessionId" = ${sid} AND "capKeyHash" = ${cap} AND "status" = 'ACTIVE'
     ORDER BY "id"`;
  if (mine.some((h) => h.orderId !== null)) throw new CapacityAbort("HOLD_LIMIT", "HOLD");
  for (const h of mine) {
    if (!groups.includes(groupOfHoldChannel(h.channel)) || holdLinesOf(h.lines).some((l) => !typeIds.includes(l.ticketTypeId))) throw new CapacityAbort("BUSY", "HOLD");
  }
  const locked: LockedSale = { session, rows, types };
  const st = await eventSaleStateTx(tx, c.g, session.eventId);
  assertSellable(locked, pl, c.now, eventSellableBySellable(st), st?.saleMode ?? pl.event.saleMode);
  if (mine.length) {
    const ids = mine.map((h) => h.id);
    const rel = await tx.$queryRaw<{ id: string; lines: unknown; channel: string }[]>`
      UPDATE "TicketHold" SET "status" = 'RELEASED', "releasedReason" = 'public.rehold', "updatedAt" = now()
       WHERE "id" = ANY(${ids}::text[]) AND "tenantId" = ${c.g.tenantId} AND "unitId" = ${c.g.unitId} AND "status" = 'ACTIVE' AND "orderId" IS NULL
      RETURNING "id", "lines", "channel"`;
    if (rel.length !== ids.length) throw new CapacityAbort("BUSY", "HOLD");
    rel.sort((a, b) => a.id.localeCompare(b.id));
    for (const r of rel) await applyHoldLinesTx(tx, c.g, sid, rows, holdLinesOf(r.lines), "RELEASE", groupOfHoldChannel(r.channel));
  }
  const lr = await applySaleTx(tx, c.g, locked, saleLinesOf(pl), group, "HOLD");
  await insertHoldTx(tx, c, { id: ins.id, sessionId: sid, basketId: null, lines: lr, requestHash: ins.requestHash, key: ins.key, expiresAt: ins.expiresAt });
}

async function hold(ctx: unknown, req: HoldRequest): Promise<SellResult<Hold>> {
  const c = parseCtx(ctx);
  if (isFail(c)) return c;
  const denied = sellerGate(c, "hold"); // K1.3 a1 ▸ แทน staffOnly ◂
  if (denied) return denied;
  const p = HOLD_REQ.safeParse(req);
  if (!p.success || p.data.basketId !== undefined || p.data.holdMinutes !== undefined) return fail("VALIDATION", { fields: ["request"] });
  if (!IDEM_KEY.safeParse(p.data.idempotencyKey).success) return fail("VALIDATION", { fields: ["idempotencyKey"] });
  // K1.3 a1 ▸ สวิตช์ (หน่วย + อีเวนต์) ก่อนผลซ้ำ/ธุรกรรม · STAFF ไม่อ่าน ◂
  const gatedId = firstProductIdOf(p.data.quote);
  const off = await onlineGate(c, gatedId);
  if (off) return off;
  const key = storedKey(c, p.data.idempotencyKey);
  const requestHash = hashOf({ quote: p.data.quote, quoteId: p.data.quoteId });
  const prev = await holdByKey(c.g, key);
  if (prev) return dupOrConflict(prev, requestHash);
  const b = await buildQuote(c, p.data.quote);
  if (isFail(b)) return b;
  if (b.quote.quoteId !== p.data.quoteId) return fail("PRICE_CHANGED", { quote: b.quote });
  if (b.priced.length !== 1) return fail("VALIDATION", { reason: "ONE_LINE_ONLY" });
  // r1 ข้อ 10 ▸ อีเวนต์ที่ buildQuote ใช้จริง (productId ผ่าน trim) ต่างจากที่อ่านสวิตช์ ⇒ อ่านสวิตช์ซ้ำด้วยอีเวนต์จริง (กันเลี่ยงชั้น PRODUCT ด้วยช่องว่าง) ◂
  if (isPublic(c) && b.priced[0].event.id !== gatedId) {
    const off2 = await onlineGate(c, b.priced[0].event.id);
    if (off2) return off2;
  }
  const pl = b.priced[0];
  if (isPublic(c) && pl.items.reduce((s, i) => s + i.qty, 0) > PUBLIC_MAX_QTY) return fail("VALIDATION", { reason: "MAX_QTY" }); // K1.3 a1 (Q8) ◂
  const id = newId("tkh_");
  const expiresAt = addMin(c.now, pl.pol.holdMinutes);
  // K1.3 a1 ▸ hold ACTIVE ของเครื่องนี้ในรอบเดียวกัน (อ่านไม่ล็อก ก่อนธุรกรรม · ใช้คิดยูเนียนแถวที่ต้องล็อก · ตัดสินจริงใต้ 1a) ◂
  const pre = isPublic(c)
    ? await raw(c.g).$queryRaw<{ lines: unknown; channel: string }[]>`
        SELECT "lines", "channel" FROM "TicketHold"
         WHERE "tenantId" = ${c.g.tenantId} AND "unitId" = ${c.g.unitId} AND "sessionId" = ${pl.session.id} AND "capKeyHash" = ${capKeyHash(c)} AND "status" = 'ACTIVE'`
    : [];
  try {
    await inTx(c.g, async (tx) => {
      if (isPublic(c)) return publicHoldTx(tx, c, pl, pre, { id, requestHash, key, expiresAt });
      // 1a → 1b (กลุ่มของช่องทาง) → 1b′ → อ่านอีเวนต์ซ้ำ → ตัวนับ → 2a INSERT hold (insertHoldTx เก็บช่องทางดิบ)
      const group = quotaChannelOf(c.channel);
      const locked = await lockForSaleTx(tx, c.g, pl.session.id, pl.items.map((i) => i.ticketTypeId), group);
      if (!locked) throw new CapacityAbort("NOT_FOUND", "SESSION");
      const st = await eventSaleStateTx(tx, c.g, locked.session.eventId);
      assertSellable(locked, pl, c.now, eventSellableBySellable(st), st?.saleMode ?? pl.event.saleMode);
      const lr = await applySaleTx(tx, c.g, locked, saleLinesOf(pl), group, "HOLD");
      await insertHoldTx(tx, c, { id, sessionId: locked.session.id, basketId: null, lines: lr, requestHash, key, expiresAt });
    });
  } catch (e) {
    const f = abortToFail(e);
    if (f) return f.code === "PRICE_CHANGED" ? fail("PRICE_CHANGED", { quote: b.quote }) : f;
    if (isUniqueViolation(e)) {
      const again = await holdByKey(c.g, key);
      if (again) return dupOrConflict(again, requestHash);
    }
    throw e;
  }
  return okv({ holdIds: [id], basketId: null, expiresAt: expiresAt.toISOString() });
}

// ═══════════════════════ confirm ═══════════════════════
const BOOKER = z.object({ name: z.string().trim().min(1).max(200), phone: z.string().max(40).optional(), email: z.string().max(200).optional(), lineUserId: z.string().max(200).optional(), partyId: z.string().max(128).optional() }).strict();
/** K1.3 a2 r1 (M-3) ▸ token ของออเดอร์ PUBLIC ที่ผู้เรียกคำนวณเอง (HMAC ผูกร้าน+hold+เครื่อง · เก็บเฉพาะ hash เหมือนเดิม) ◂ */
const PUBLIC_TOKEN = z.string().regex(/^[A-Za-z0-9_-]{32,128}$/);
const CONFIRM_REQ = z
  .object({
    holdIds: z.array(ID).length(1),
    idempotencyKey: z.string(),
    quoteId: z.string().min(1).max(200),
    booker: BOOKER,
    pay: z.object({ method: z.enum(["PAY_NOW", "PAY_LATER", "WALLET", "CREDIT"]) }).strict(),
    publicToken: PUBLIC_TOKEN.optional(), // K1.3 a2 r1 (M-3) ▸ PUBLIC เท่านั้น: token กำหนดได้จากชั้นหน้าเว็บ (คำนวณซ้ำได้ตอน replay) ◂
  })
  .strict();

type OrderLite = { id: string; code: string | null; orderNo: string; status: string; totalSatang: number; holdId: string | null; policySnapshot: unknown; createdAt: Date };
async function orderById(g: Gate, id: string): Promise<OrderLite | null> {
  const rows = await raw(g).$queryRaw<OrderLite[]>`
    SELECT "id", "code", "orderNo", "status"::text AS "status", "totalSatang", "holdId", "policySnapshot", "createdAt" FROM "TicketOrder"
     WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`;
  return rows[0] ?? null;
}
function bookingRefOf(o: OrderLite, publicToken: string, dues: DueSpec[]): BookingRef {
  return { productKind: "TICKET", bookingId: o.id, code: o.code ?? o.orderNo, status: o.status, publicToken, dues };
}
function duesOfSnapshot(snapshot: unknown): DueSpec[] {
  const ps = (snapshot as { paymentSchedule?: { seq: number; kind: string; amountSatang: number; dueAt: string }[] } | null)?.paymentSchedule ?? [];
  return ps.map((d) => ({ seq: d.seq, kind: d.kind, amount: { satang: d.amountSatang, currency: "THB" }, dueAt: d.dueAt }));
}
/** ยืนยันซ้ำของ hold ที่ผูกออเดอร์แล้ว = ผลเดิม (token ดิบคืนครั้งเดียว ⇒ ผลซ้ำได้ publicToken ว่าง) */
async function replayConfirm(g: Gate, orderId: string): Promise<SellResult<BookingRef[]>> {
  const o = await orderById(g, orderId);
  if (!o) return fail("STATE_CONFLICT");
  return okv([bookingRefOf(o, "", duesOfSnapshot(o.policySnapshot))]);
}

/** K1.3 a1 (M2) ▸ PUBLIC: ชื่อว่าง/ไม่มี ⇒ "ผู้ซื้อออนไลน์" ก่อน parse (STAFF ไม่แตะ — ชื่อว่างยัง VALIDATION) ◂ */
function publicBookerFilled(req: unknown): unknown {
  if (!req || typeof req !== "object") return req;
  const r = req as { booker?: unknown };
  if (!r.booker || typeof r.booker !== "object" || Array.isArray(r.booker)) return req;
  const b = r.booker as { name?: unknown };
  const blank = b.name === undefined || b.name === null || (typeof b.name === "string" && b.name.trim() === "");
  return blank ? { ...r, booker: { ...b, name: PUBLIC_DEFAULT_NAME } } : req;
}
/** K1.3 a1 (Q5) ▸ PUBLIC: เบอร์บังคับ (เลข 9–15 ตัว) · ไม่รับ partyId/lineUserId · อีเมลไม่เก็บ ⇒ คืนเบอร์ตัวเลขล้วน หรือ Fail ◂ */
function publicPhoneOf(booker: z.infer<typeof BOOKER>): string | Fail {
  if (booker.partyId !== undefined) return fail("VALIDATION", { fields: ["booker.partyId"] });
  if (booker.lineUserId !== undefined) return fail("VALIDATION", { fields: ["booker.lineUserId"] });
  const rawPhone = (booker.phone ?? "").trim();
  const digits = rawPhone.replace(/\D/g, "");
  if (!/^[0-9+\-\s().]*$/.test(rawPhone) || digits.length < 9 || digits.length > 15) return fail("VALIDATION", { fields: ["booker.phone"] });
  return digits;
}

async function confirm(ctx: unknown, req: ConfirmRequest): Promise<SellResult<BookingRef[]>> {
  const c = parseCtx(ctx);
  if (isFail(c)) return c;
  const denied = sellerGate(c, "confirm"); // K1.3 a1 ▸ แทน staffOnly ◂
  if (denied) return denied;
  const p = CONFIRM_REQ.safeParse(isPublic(c) ? publicBookerFilled(req) : req);
  if (!p.success) return fail("VALIDATION", { fields: [...new Set(p.error.issues.map((i) => i.path.join(".") || "(root)"))].slice(0, 10) });
  if (p.data.pay.method !== "PAY_NOW") return fail("VALIDATION", { reason: "PAY_NOW_ONLY" }); // มติ 2.12
  if (!IDEM_KEY.safeParse(p.data.idempotencyKey).success) return fail("VALIDATION", { fields: ["idempotencyKey"] });
  if (p.data.publicToken !== undefined && !isPublic(c)) return fail("VALIDATION", { fields: ["publicToken"] }); // K1.3 a2 r1 ▸ ช่องนี้ของ PUBLIC เท่านั้น ◂
  let publicPhone: string | null = null;
  if (isPublic(c)) {
    const ph = publicPhoneOf(p.data.booker);
    if (isFail(ph)) return ph;
    publicPhone = ph;
  }
  if (!(await unitIsTicket(c.g))) return fail("HOLD_NOT_FOUND");
  const h = await holdById(c.g, p.data.holdIds[0]);
  if (!h) return fail("HOLD_NOT_FOUND");
  if (isPublic(c)) {
    // K1.3 a1 (M1) ▸ เจ้าของ hold (capKey ของเครื่อง) + กลุ่มช่องทางตรง ก่อนผลซ้ำ — ไม่ตรง ⇒ HOLD_NOT_FOUND (ไม่บอกว่ามีอยู่) ◂
    if (h.capKeyHash !== capKeyHash(c) || groupOfHoldChannel(h.channel) !== quotaChannelOf(c.channel)) return fail("HOLD_NOT_FOUND");
    const [hs] = await raw(c.g).$queryRaw<{ eventId: string }[]>`
      SELECT "eventId" FROM "TicketSession" WHERE "id" = ${h.sessionId} AND "tenantId" = ${c.g.tenantId} AND "unitId" = ${c.g.unitId}`;
    if (!hs) return fail("HOLD_NOT_FOUND");
    const off = await onlineGate(c, hs.eventId);
    if (off) return off;
  }
  if (h.orderId) return replayConfirm(c.g, h.orderId);
  if (h.status !== "ACTIVE" || h.expiresAt.getTime() <= c.now.getTime()) return fail("HOLD_EXPIRED");
  const [session] = await raw(c.g).$queryRaw<{ eventId: string }[]>`
    SELECT "eventId" FROM "TicketSession" WHERE "id" = ${h.sessionId} AND "tenantId" = ${c.g.tenantId} AND "unitId" = ${c.g.unitId}`;
  if (!session) return fail("HOLD_NOT_FOUND");
  const lines = holdLinesOf(h.lines);
  const qreq: QuoteRequest = { lines: [{ productKind: "TICKET", unitId: c.g.unitId, productId: session.eventId, slotId: h.sessionId, pax: lines.map((l) => ({ paxTypeId: l.ticketTypeId, qty: l.qty })) }] };
  const b = await buildQuote(c, qreq);
  if (isFail(b)) return b;
  if (b.quote.quoteId !== p.data.quoteId) return fail("PRICE_CHANGED", { quote: b.quote });
  const pl = b.priced[0];
  const total = b.quote.totals.payable.satang;
  // OQ257 (K1.2 a1 §5.4): วันครบจ่าย = เวลาหมดของ hold จริง (ห้ามเลยเวลาที่ตัวกวาดยกเลิก)
  const payBy = isPublic(c) ? addMin(c.now, PUBLIC_PAY_WINDOW_MIN) : null; // D-1 ▸ PUBLIC: ยืด hold ใน CAS เดียวกับ confirm ◂
  const dues: DueSpec[] = [{ seq: 1, kind: "FULL", amount: { satang: total, currency: "THB" }, dueAt: (payBy && payBy > h.expiresAt ? payBy : h.expiresAt).toISOString() }];
  const refs = { unitId: c.g.unitId, productId: pl.event.id, slotId: pl.session.id };
  const policy = await snapshotPolicy({ tenantId: c.g.tenantId }, TICKET_SNAPSHOT_KIND, { unitId: c.g.unitId, productId: pl.event.id, departureId: pl.session.id }, c.now);
  const snapshot = buildTicketSnapshot({ at: c.now, refs, policy, lines: pl.items, dues, warnings: b.quote.warnings.map((w) => w.code) });
  const token = p.data.publicToken ?? randomBytes(24).toString("base64url"); // K1.3 a2 r1 (M-3) ▸ PUBLIC ส่ง token กำหนดได้ · อื่นสุ่มเดิม ◂
  const orderId = newId("tko_");
  const booker = p.data.booker;
  let code = "";
  try {
    code = await inTx(c.g, async (tx) => {
      // 1a → อ่านอีเวนต์ซ้ำ (SELECT ธรรมดา) → 1b (กลุ่มของ hold · ล็อกอย่างเดียว · ที่อยู่ใน held แล้ว) → 2a CAS hold → 2c เลข → 2b ออเดอร์ + ตั๋ว
      const [s] = await lockSessionsTx(tx, c.g, [h.sessionId]);
      if (!s) throw new CapacityAbort("HOLD_NOT_FOUND", "SESSION");
      const st = await eventSaleStateTx(tx, c.g, s.eventId);
      const blocked = eventSellableBySellable(st); // K1.2 a2 (หนี้ a1 ก · เหตุระดับอีเวนต์มาก่อน)
      if (blocked) throw new CapacityAbort("SLOT_CLOSED", "SESSION", null, { reason: blocked });
      const openDated = st?.saleMode === SALE_MODE_OPEN_DATED;
      if (s.status !== "OPEN") throw new CapacityAbort("SLOT_CLOSED", "SESSION");
      await lockQuotaRowsTx(tx, c.g, s.id, lines.map((l) => l.ticketTypeId), [groupOfHoldChannel(h.channel)]);
      const iso = c.now.toISOString();
      const cas = await tx.$queryRaw<{ id: string }[]>`
        UPDATE "TicketHold" SET "orderId" = ${orderId}, "expiresAt" = GREATEST("expiresAt", COALESCE(${payBy ? payBy.toISOString() : null}::timestamp, "expiresAt")), "updatedAt" = now()
         WHERE "id" = ${h.id} AND "tenantId" = ${c.g.tenantId} AND "unitId" = ${c.g.unitId} AND "status" = 'ACTIVE' AND "orderId" IS NULL AND "expiresAt" > ${iso}::timestamp
        RETURNING "id"`;
      if (!cas.length) throw new CapacityAbort("HOLD_EXPIRED", "HOLD");
      // K1.2 a3-1 ▸ OPEN_DATED: ตั๋วได้ช่วงใช้ได้จาก validityOf (ctx.now · OC-4) · ขายหลังช่วงจบ ⇒ CUTOFF_PASSED · งวดเลข = เดือนไทยที่ขาย (CC §K) ◂
      const extraOf = new Map<string, { validFrom: Date; validTo: Date; maxEntries: number }>();
      if (openDated) {
        for (const t of pl.types) {
          const v = validityOf({ now: c.now, startsAt: s.startsAt, endsAt: s.endsAt, validDays: t.validDays });
          if (!v) throw new CapacityAbort("CUTOFF_PASSED", "SESSION");
          extraOf.set(t.id, { validFrom: v.validFrom, validTo: v.validTo, maxEntries: t.maxEntries });
        }
      }
      const no = await nextTicketCodeInTx(tx, { tenantId: c.g.tenantId, prefix: pl.pol.prefix, localDate: openDated ? thaiYmdOf(c.now) : s.localDate });
      await tx.ticketOrder.create({
        data: {
          id: orderId,
          tenantId: c.g.tenantId,
          unitId: c.g.unitId,
          eventId: pl.event.id,
          orderNo: no,
          code: no,
          publicToken: null,
          publicTokenHash: createHash("sha256").update(token).digest("hex"),
          buyerName: booker.name.trim(),
          buyerPhone: publicPhone ?? (booker.phone?.trim() || null),
          status: "PENDING",
          totalSatang: total,
          channel: orderChannelOf(c.channel),
          sessionId: s.id,
          holdId: h.id,
          currency: "THB",
          policySnapshot: snapshot as unknown as object,
        },
      });
      await insertAdmissionsTx(
        tx,
        { tenantId: c.g.tenantId, unitId: c.g.unitId, eventId: pl.event.id, orderId, sessionId: s.id },
        pl.items.flatMap((it) => Array.from({ length: it.qty }, () => ({ ticketTypeId: it.ticketTypeId, priceSatang: it.unitSatang, ...(extraOf.get(it.ticketTypeId) ?? {}) }))),
      );
      return no;
    });
  } catch (e) {
    const f = abortToFail(e);
    if (f) {
      const again = await holdById(c.g, h.id);
      if (again?.orderId) return replayConfirm(c.g, again.orderId);
      return f;
    }
    throw e;
  }
  if (!isPublic(c)) await linkPartyAfterCommit(c.g, orderId, booker.name, booker.phone); // K1.3 a1 (m3) ▸ PUBLIC ผูก Party หลัง PAID (service.markPaid) ◂
  return okv([{ productKind: "TICKET", bookingId: orderId, code, status: "PENDING", publicToken: token, dues }]);
}

/** ผูก Party หลัง commit (แบบ service.linkPartyAfterCommit · เบอร์ ≥ 9 หลัก · ไม่ throw) */
async function linkPartyAfterCommit(g: Gate, orderId: string, name: string, phone: string | undefined): Promise<void> {
  try {
    if (normalizePartyPhone(phone).length < 9) return;
    const partyId = await safeFindOrCreate(g.tenantId, { name: name.trim() || "ลูกค้าไม่ระบุชื่อ", phone: phone ?? null });
    if (partyId) await db(g).ticketOrder.updateMany({ where: { id: orderId, tenantId: g.tenantId, unitId: g.unitId, partyId: null }, data: { partyId } });
  } catch {
    console.warn(`[party-link] TicketOrder tenant=${g.tenantId}: ผูก Party ไม่สำเร็จ — ปล่อยว่าง`);
  }
}

// ═══════════════════════ cancel ═══════════════════════
const CANCEL_REQ = z
  .object({
    bookingId: ID,
    mode: z.enum(["QUOTE", "EXECUTE"]),
    reason: z.string().trim().min(1).max(500),
    reasonKind: z.enum(["CUSTOMER", "EXTERNAL", "MIN_NOT_MET", "SHOP_FAULT"]).optional(),
    choice: z.enum(["MONEY", "CREDIT", "MOVE_DATE"]).optional(),
    moveToSlotId: z.string().optional(),
    idempotencyKey: z.string(),
  })
  .strict();

async function cancel(ctx: unknown, req: CancelRequest): Promise<SellResult<CancelResult>> {
  const c = parseCtx(ctx);
  if (isFail(c)) return c;
  const denied = staffOnly(c);
  if (denied) return denied;
  const p = CANCEL_REQ.safeParse(req);
  if (!p.success || !IDEM_KEY.safeParse(p.data.idempotencyKey).success) return fail("VALIDATION", { fields: ["request"] });
  if (p.data.moveToSlotId !== undefined || p.data.choice === "MOVE_DATE") return fail("FORBIDDEN", { reason: "MOVE_NOT_ENABLED" }); // K1.4
  if (p.data.choice !== undefined && p.data.choice !== "MONEY") return fail("VALIDATION", { fields: ["choice"] });
  if (!(await unitIsTicket(c.g))) return fail("NOT_FOUND");
  const o = await orderById(c.g, p.data.bookingId);
  if (!o) return fail("NOT_FOUND");
  const computed = cancelComputed(o.policySnapshot, o.status === "PAID" ? o.totalSatang : 0);
  if (p.data.mode === "QUOTE") return okv({ computed });
  if (o.status === "CANCELLED") return okv({ computed, status: "CANCELLED" }); // กันซ้ำด้วยสถานะ (OC-10)
  if (o.status !== "PENDING") return fail("REQUIRES_APPROVAL");
  try {
    const r = await inTx(c.g, (tx) => cancelOrderInTx(tx, c.g, o.id, { now: c.now, onlyPending: true, reason: "CANCELLED" }));
    if (!r.cancelled && r.status === "PAID") return fail("REQUIRES_APPROVAL");
  } catch (e) {
    const f = abortToFail(e);
    if (f) return f;
    throw e;
  }
  return okv({ computed, status: "CANCELLED" });
}

// ═══════════════════════ availability ═══════════════════════
const AVAIL_Q = z.object({ productId: ID, from: YMD, to: YMD, optionId: z.string().optional(), paxTotal: z.number().int().optional() }).strict();
async function availability(ctx: unknown, q: AvailabilityQuery): Promise<SellResult<AvailabilityRow[]>> {
  const c = parseCtx(ctx);
  if (isFail(c)) return c;
  const p = AVAIL_Q.safeParse(q);
  if (!p.success || p.data.optionId !== undefined || p.data.from > p.data.to) return fail("VALIDATION", { fields: ["query"] });
  const v = await sessionsView(c, p.data.productId, p.data.from, p.data.to);
  if (!v) return fail("NOT_FOUND");
  return okv(v.sessions.map((s) => ({ slotId: s.slotId, startsAt: s.startsAt, localDate: s.localDate, status: s.status, publicLeft: s.publicLeft })));
}

type ViewSession = { slotId: string; startsAt: string; localDate: string; status: string; publicLeft: number; left: Record<string, number> };
async function sessionsView(c: C, eventId: string, from: string, to: string): Promise<{ event: EventRow; types: TypeRow[]; sessions: ViewSession[] } | null> {
  const event = await visibleEvent(c, eventId);
  if (!event) return null;
  const types = (await typesOfEventTx(raw(c.g), c.g, event.id)).filter((t) => t.active);
  // K1.2 a3-1 ▸ OPEN_DATED: ช่วงที่ [localDate(startsAt), วันสุดท้าย] ทับ [from, to] · SESSION เดิม (localDate อยู่ในช่วง) ◂
  const od = event.saleMode === SALE_MODE_OPEN_DATED;
  const all = (await sessionsOfEventTx(raw(c.g), c.g, event.id)).filter((s) => (od ? s.localDate <= to && windowLastDayOf(s) >= from : s.localDate >= from && s.localDate <= to));
  const rows = await quotaRowsOfSessionsTx(raw(c.g), c.g, all.map((s) => s.id));
  const sessions: ViewSession[] = [];
  for (const s of all) {
    const pol = await policyOf(c.g, event.id, s.id, c.now);
    const v = await sessionLeftTx(raw(c.g), c.g, s, rows, types, quotaChannelOf(c.channel));
    sessions.push({ slotId: s.id, startsAt: s.startsAt.toISOString(), localDate: s.localDate, status: slotStatus(s, pol, c.now, event.saleMode), publicLeft: v.publicLeft, left: v.left });
  }
  return { event, types, sessions };
}

// ═══════════════════════ ตะกร้า (capacityRowsOf · reserveInTx · finalizeInTx) ═══════════════════════
const refsOf = (session: string, rows: readonly QuotaRow[]): CapacityRowRef[] => [
  { layer: "1a", table: "TicketSession", id: session, sortKey: session },
  ...[...rows].sort((a, b) => a.id.localeCompare(b.id)).map((r) => ({ layer: "1b" as const, table: "TicketChannelQuota", id: r.id, sortKey: r.id })),
];

async function capacityRowsOf(ctx: unknown, line: LineRequest | { holdId: string }): Promise<CapacityRowRef[]> {
  // หน้าสัมผัสรับบรรทัดเดียว (core/sellable.ts:147) — อาร์เรย์ = ผู้เรียกผิดสัญญา ⇒ throw (ไม่คืนผลเงียบ · K1.2 a1 รอบแก้ MAJOR-1)
  if (Array.isArray(line)) throw new Error("[ticket] capacityRowsOf รับบรรทัดเดียว (ได้อาร์เรย์)");
  const c = parseCtx(ctx);
  if (isFail(c)) return [];
  if ("holdId" in line) {
    const h = await holdById(c.g, line.holdId);
    if (!h) return [];
    const hl = holdLinesOf(h.lines);
    const hg = groupOfHoldChannel(h.channel);
    const rows = (await quotaRowsOfSessionsTx(raw(c.g), c.g, [h.sessionId])).filter(
      (r) => (r.ticketTypeId !== null && hl.some((l) => l.ticketTypeId === r.ticketTypeId) && (r.channel === "*" || r.channel === hg)) || (r.ticketTypeId === null && r.channel === hg),
    );
    return refsOf(h.sessionId, rows);
  }
  const p = LINE.safeParse(line);
  if (!p.success || p.data.unitId !== c.g.unitId) return [];
  const [s] = await raw(c.g).$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "TicketSession" WHERE "id" = ${p.data.slotId} AND "eventId" = ${p.data.productId} AND "tenantId" = ${c.g.tenantId} AND "unitId" = ${c.g.unitId}`;
  if (!s) return [];
  const typeIds = p.data.pax.map((x) => x.paxTypeId);
  const grp = quotaChannelOf(c.channel);
  const rows = (await quotaRowsOfSessionsTx(raw(c.g), c.g, [s.id])).filter(
    (r) => (r.ticketTypeId !== null && typeIds.includes(r.ticketTypeId) && (r.channel === "*" || r.channel === grp)) || (r.ticketTypeId === null && r.channel === grp),
  );
  return refsOf(s.id, rows);
}

const INTENT = z
  .object({
    op: z.enum(["HOLD", "CONVERT", "RELEASE", "MOVE"]),
    qtyPublic: z.number().int().min(0).max(1000),
    qtyAllot: z.number().int().min(0).max(1000),
    allotmentId: z.string().optional(),
    unitIds: z.array(z.string()).optional(),
    pax: z.array(PAX).min(1).max(20).optional(),
  })
  .strict();

async function reserveInTx(txIn: unknown, ctx: unknown, rows: CapacityRowRef[], intent: ReserveIntent): Promise<SellResult<Reservation>> {
  const c = parseCtx(ctx);
  if (isFail(c)) return c;
  const denied = staffOnly(c);
  if (denied) return denied;
  const p = INTENT.safeParse(intent);
  if (!p.success) return fail("VALIDATION", { fields: ["intent"] });
  const it = p.data;
  if (it.op === "MOVE") return fail("FORBIDDEN", { reason: "MOVE_NOT_ENABLED" }); // K1.4
  if (it.qtyAllot !== 0 || it.allotmentId !== undefined) return fail("FORBIDDEN", { reason: "ALLOTMENT_NOT_ENABLED" }); // K1.6
  if ((it.unitIds?.length ?? 0) > 0) return fail("VALIDATION", { fields: ["unitIds"] });
  const s1a = rows.filter((r) => r.layer === "1a" && r.table === "TicketSession");
  const r1b = rows.filter((r) => r.layer === "1b");
  if (s1a.length !== 1 || rows.some((r) => r.layer === "1c" || (r.layer === "1b" && r.table !== "TicketChannelQuota"))) return fail("VALIDATION", { fields: ["rows"] });
  if (r1b.length > 0 && !it.pax) return fail("VALIDATION", { fields: ["pax"] }); // มติ 2.7
  const pax = it.pax ?? [];
  const n = pax.reduce((s, x) => s + x.qty, 0);
  if (n !== it.qtyPublic || new Set(pax.map((x) => x.paxTypeId)).size !== pax.length) return fail("VALIDATION", { fields: ["pax"] });
  const tx = txIn as Tx;
  const sessionId = s1a[0].id;
  const typeIds = pax.map((x) => x.paxTypeId);
  const reservation: Reservation = { kind: "TICKET", slotId: sessionId, qtyPublic: n, qtyAllot: 0, unitIds: [] };
  if (it.op !== "HOLD") {
    // CONVERT/RELEASE = ล็อกอย่างเดียว (ตัวนับเปลี่ยนที่ finalize ของใบที่ใช้ · มติ 2.7)
    // K1.2 a2 (หนี้ a1 ข): ล็อกแถวของทุกกลุ่มใน rows ที่ผู้เรียกส่ง (เช่นกลุ่มของ hold) ∪ กลุ่มของ ctx · rows ⊄ แถวที่ล็อก ⇒ VALIDATION rows (ตะกร้าลองใหม่)
    const [s] = await lockSessionsTx(tx, c.g, [sessionId]);
    if (!s) return fail("NOT_FOUND");
    const given = r1b.map((r) => r.id);
    const chs = given.length
      ? await tx.$queryRaw<{ channel: string }[]>`
          SELECT DISTINCT "channel" FROM "TicketChannelQuota" WHERE "id" = ANY(${given}::text[]) AND "sessionId" = ${sessionId} AND "tenantId" = ${c.g.tenantId} AND "unitId" = ${c.g.unitId}`
      : [];
    const groups = [...new Set([quotaChannelOf(c.channel), ...chs.map((x) => x.channel).filter((ch) => ch !== "*")])];
    const lockedRows = await lockQuotaRowsTx(tx, c.g, sessionId, typeIds, groups);
    if (given.some((id) => !lockedRows.some((x) => x.id === id))) return fail("VALIDATION", { fields: ["rows"] });
    return okv(reservation);
  }
  if (!n) return fail("VALIDATION", { fields: ["qtyPublic"] });
  // K1.2 a3-1 ▸ saleMode มาในคำสั่งเดิม (JOIN) · สวิตช์มากับ policyOf ชุดเดิม — ทั้งคู่ก่อนขอล็อกชั้นแรก (ลำดับล็อกเดิม · ไม่มีชั้นใหม่ · มติผู้คุม 19 ธ.ค. ต่อ OC-10) ◂
  const [head] = await raw(c.g).$queryRaw<{ eventId: string; saleMode: string }[]>`
    SELECT s."eventId", e."saleMode" FROM "TicketSession" s JOIN "TicketEvent" e ON e."id" = s."eventId" AND e."tenantId" = s."tenantId"
     WHERE s."id" = ${sessionId} AND s."tenantId" = ${c.g.tenantId} AND s."unitId" = ${c.g.unitId}`;
  if (!head) return fail("NOT_FOUND");
  const pol = await policyOf(c.g, head.eventId, sessionId, c.now);
  if (head.saleMode === SALE_MODE_OPEN_DATED && !pol.openDated) return fail("FORBIDDEN", { reason: "OPEN_DATED_NOT_ENABLED" });
  const group = quotaChannelOf(c.channel);
  const locked = await lockForSaleTx(tx, c.g, sessionId, typeIds, group);
  if (!locked) return fail("NOT_FOUND");
  if (r1b.some((r) => !locked.rows.some((x) => x.id === r.id))) return fail("VALIDATION", { fields: ["rows"] });
  const st = await eventSaleStateTx(tx, c.g, locked.session.eventId);
  const blocked = eventSellableBySellable(st); // K1.2 a1 §5.2 · a2 (ไม่เผยแพร่ · เหตุระดับอีเวนต์มาก่อน)
  if (blocked) return fail("SLOT_CLOSED", { reason: blocked });
  if (locked.session.status !== "OPEN") return fail("SLOT_CLOSED");
  if (cutoffOf(locked.session, pol, st?.saleMode ?? head.saleMode).getTime() <= c.now.getTime()) return fail("CUTOFF_PASSED");
  for (const t of typeIds) {
    const ty = locked.types.get(t);
    if (!ty || ty.eventId !== locked.session.eventId || !ty.active) return fail("VALIDATION", { reason: "TYPE_INACTIVE" });
  }
  await applySaleTx(tx, c.g, locked, pax.map((x) => ({ ticketTypeId: x.paxTypeId, qty: x.qty })), group, "HOLD"); // ล้ม ⇒ throw CapacityAbort (ผู้เรียก rollback)
  return okv(reservation);
}

async function finalizeInTx(
  txIn: unknown,
  ctx: unknown,
  reservations: Reservation[],
  req: (HoldRequest | ConfirmRequest) & { basketId: string },
): Promise<SellResult<{ holds?: Hold; bookings?: BookingRef[]; ledger: [] }>> {
  const c = parseCtx(ctx);
  if (isFail(c)) return c;
  const denied = staffOnly(c);
  if (denied) return denied;
  if (!("quote" in req) || typeof req.basketId !== "string" || !req.basketId) return fail("VALIDATION", { fields: ["request"] }); // K1.1: ตะกร้าถือที่เท่านั้น
  if (!IDEM_KEY.safeParse(req.idempotencyKey).success) return fail("VALIDATION", { fields: ["idempotencyKey"] });
  const key = storedKey(c, req.idempotencyKey);
  const requestHash = hashOf({ quote: req.quote, quoteId: req.quoteId, basketId: req.basketId });
  const prev = await holdByKey(c.g, key);
  if (prev) {
    const d = dupOrConflict(prev, requestHash);
    return d.ok ? okv({ holds: d.value, ledger: [] }) : d;
  }
  const b = await buildQuote(c, req.quote);
  if (isFail(b)) return b;
  if (b.quote.quoteId !== req.quoteId) return fail("PRICE_CHANGED", { quote: b.quote });
  if (b.priced.length !== 1 || reservations.length !== 1) return fail("VALIDATION", { reason: "ONE_LINE_ONLY" });
  const pl = b.priced[0];
  const r = reservations[0];
  const qty = pl.items.reduce((s, i) => s + i.qty, 0);
  if (r.kind !== "TICKET" || r.slotId !== pl.session.id || r.qtyPublic !== qty || r.qtyAllot !== 0) return fail("VALIDATION", { fields: ["reservations"] });
  const tx = txIn as Tx;
  // แถวถูกล็อกแล้วใน reserveInTx (ธุรกรรมเดียวกัน) — อ่านซ้ำเพื่อจดแถวที่ตัวนับแตะลง TicketHold.lines
  const grp = quotaChannelOf(c.channel);
  const rows = await lockQuotaRowsTx(tx, c.g, pl.session.id, pl.items.map((i) => i.ticketTypeId), [grp]);
  const all = rows.find((x) => x.ticketTypeId === null && x.channel === grp);
  const lr: LineRows[] = pl.items.map((i) => {
    const star = rows.find((x) => x.ticketTypeId === i.ticketTypeId && x.channel === "*");
    const ch = rows.find((x) => x.ticketTypeId === i.ticketTypeId && x.channel === grp);
    return { ticketTypeId: i.ticketTypeId, qty: i.qty, rowIds: [...(star ? [star.id] : []), ...(ch ? [ch.id] : []), ...(all ? [all.id] : [])] };
  });
  const id = newId("tkh_");
  const expiresAt = addMin(c.now, pl.pol.holdMinutes);
  await insertHoldTx(tx, c, { id, sessionId: pl.session.id, basketId: req.basketId, lines: lr, requestHash, key, expiresAt });
  return okv({ holds: { holdIds: [id], basketId: req.basketId, expiresAt: expiresAt.toISOString() }, ledger: [] });
}

// ═══════════════════════ quote (สาธารณะของหน้าสัมผัส) ═══════════════════════
async function quote(ctx: unknown, req: QuoteRequest): Promise<SellResult<Quote>> {
  const c = parseCtx(ctx);
  if (isFail(c)) return c;
  const b = await buildQuote(c, req);
  return isFail(b) ? b : okv(b.quote);
}

export const ticketSellable: Sellable = {
  kind: "TICKET",
  availability: (ctx, q) => availability(ctx, q),
  quote: (ctx, req) => quote(ctx, req),
  hold: (ctx, req) => hold(ctx, req),
  confirm: (ctx, req) => confirm(ctx, req),
  cancel: (ctx, req) => cancel(ctx, req),
  capacityRowsOf: (ctx, line) => capacityRowsOf(ctx, line),
  reserveInTx: (tx, ctx, rows, intent) => reserveInTx(tx, ctx, rows, intent),
  finalizeInTx: (tx, ctx, reservations, req) => finalizeInTx(tx, ctx, reservations, req),
};

// ═══════════════════════ ตัวอ่านให้จอถัดไป (มติ 2.7 · ใบ §7) ═══════════════════════
export type TicketSellView = {
  event: { id: string; name: string; nameEn: string | null; venue: string | null; cover: string | null };
  types: { id: string; name: string; nameEn: string | null; description: string | null; priceSatang: number }[];
  sessions: ViewSession[];
};
/** หน้าซื้อ K1.3: อีเวนต์ + ประเภท active (เรียง sortOrder) + รอบในช่วง (YYYY-MM-DD รวมปลาย) พร้อมที่ว่างต่อประเภท · ไม่พบ/ร้านอื่น/PUBLIC บนอีเวนต์ไม่เผยแพร่ ⇒ null */
export async function sellView(ctx: unknown, eventId: string, from: string, to: string): Promise<TicketSellView | null> {
  const c = parseCtx(ctx);
  if (isFail(c) || !YMD.safeParse(from).success || !YMD.safeParse(to).success) return null;
  const v = await sessionsView(c, eventId, from, to);
  if (!v) return null;
  return {
    event: { id: v.event.id, name: v.event.name, nameEn: v.event.nameEn, venue: v.event.venue, cover: v.event.coverImageUrl },
    types: v.types.map((t) => ({ id: t.id, name: t.name, nameEn: t.nameEn, description: t.description, priceSatang: t.priceSatang })),
    sessions: v.sessions,
  };
}

export type TicketSessionCounters = {
  sessionId: string;
  startsAt: string;
  localDate: string;
  status: string;
  capacity: number | null;
  sold: number;
  held: number;
  reserved: number;
  quotas: { id: string; ticketTypeId: string | null; channel: string; quota: number; sold: number; held: number }[];
};
/** จอร้าน K1.2: ตัวนับต่อรอบ + แถวโควตาทุกชั้น (เรียง startsAt) · ไม่พบ/ร้านอื่น ⇒ [] */
export async function sessionCounters(ctx: Gate, eventId: string): Promise<TicketSessionCounters[]> {
  const g = { tenantId: ctx.tenantId, unitId: ctx.unitId };
  const ss = await sessionsOfEventTx(raw(g), g, eventId);
  const rows = await quotaRowsOfSessionsTx(raw(g), g, ss.map((s) => s.id));
  return ss.map((s) => ({
    sessionId: s.id,
    startsAt: s.startsAt.toISOString(),
    localDate: s.localDate,
    status: s.status,
    capacity: s.capacity,
    sold: s.sold,
    held: s.held,
    reserved: s.reserved,
    quotas: rows.filter((r) => r.sessionId === s.id).map((r) => ({ id: r.id, ticketTypeId: r.ticketTypeId, channel: r.channel, quota: r.quota, sold: r.sold, held: r.held })),
  }));
}
